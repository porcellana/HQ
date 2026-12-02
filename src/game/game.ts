/**
 * NÚCLEO DE LA PARTIDA (sin DOM)
 * ------------------------------
 * Mantiene el estado, la zona actual y los enemigos del MAPA. Cada paso o acción
 * del jugador es un turno: los enemigos deambulan y, si uno te ve, se prepara una
 * batalla (`startEncounter` → `beginBattle`). La batalla por turnos vive en
 * src/game/battle (lógica pura) y se reproduce en una escena aparte; al acabar,
 * `finishBattle` aplica el resultado (XP, mapa, muerte).
 */
import { captureInfo, foeOdds, markRecommended, runeChoices, whyNot, type CaptureInfo, type RuneChoice } from './pets/captureInfo';
import { runeSpec, runesOf, type RuneSpec } from './pets/runes';
import { attemptCapture, type CaptureOutcome } from './pets/capture';
import { mapTimeline, type MapCapPlan, type MapTimeline } from '@/gfx/world3d/mapcap';
import { stepCurve, followK } from '@/engine/motion';
import { stepSfxFor } from '@/data/music';
import { TILES, BIOMES, COMPANIONS, NPCS, PET_SPECIES, QUESTS, TRAVEL_EVENTS, SHOPS, ORES, TRAPS, getClass, getEnemy, getItem, getZoneDef, npcsInZone, setDynamicZoneResolver } from '@/data/registry';
import type { EnemyDef, CompanionDef, CompanionEvent, DamageType, DialogNode, NpcDef, QuestDef, QuestObjective, SkillDef, SkillKey, ZoneFeature } from '@/data/schema';
import { Emitter } from '@/engine/events';
import { Battle, allyStatsFor, type BattleResult } from './battle/battle';
import { actionRadius, areaMembers, castEstimate, cycleTarget, summarizeCast, type CastEstimate } from './mapcast';
import { findPath, pathNodeBudget, type Point } from '@/engine/pathfinding';
import { Rng, hashString } from '@/engine/rng';
import { BOARD_FLAG, GUILD_RANKS } from '@/data/worldgen/gremio';
import { guildStatus as guildStatusOf, repForQuest, turnsToRenew, type GuildStatus } from './guild/board';
import { AFFIXES, KIND_INFO, TIERS } from '@/data/encounters/afijos';
import { applyTier, planGroup, type PlannedMember } from './encounters/plan';
import { getActiveWeather } from '@/gfx/world3d/weather';
import { createEnemy, scaleEnemyDef, type Enemy } from './combat/entities';
import { advanceWalker, pushStep } from './combat/walk';
import { dist, hasLineOfSight, savingThrow } from './combat/rules';
import { ELEMENT_COLOR, MAP_RANGE_MAX, MELEE_REACH, actionBlocked, bindAction, defaultPreview, mapActions, reachDist, reachReport, reachTargets, type ReachEntry, type Element, type MapAction } from './ranged';
import { castBoost, fullRes, pay, planPay } from './rules/slots';
import { attributePointsAtLevel, proficiencyBonus, unlockedSkills } from './rules/character';
import { derive, type Derived } from './rules/derived';
import { alertOf, exposure, partySurprised, perceive, resolveAmbush, threatOf, type StealthCtx } from './stealth';
import { abilityModifier, roll, rollD20 } from './rules/dice';
import { levelForXp } from './rules/progression';
import { emptyParty, emptyRecord, recalcPlayer, type GameState } from './state';
import * as Pets from './pets/pets';
import * as Evo from './pets/evolution';
import { PET_CARE_PRICE } from '@/data/config/pet_team';
import { greet, questMoodFor, type Greeting } from './dialog/greeting';
import { SHINY_CHANCE, pickWildSpecies, wildEnemyDef, wildLevel, wildSpeciesIn } from './pets/wild';
import { SKILLS, skillBonus } from './rules/skills';
import {
  EMPTY_PLAN, NEAR_MAX, NEAR_MIN, RESPAWN_MIN_DIST, activeWants, areaScale, biasedWeight, encounterRates, entryPlan, groupsWithHunt, huntBias as huntBiasFor, huntLacking,
  huntPlan as huntPlanFor, huntStatus, huntTickDue, type HuntPlan,
} from './quests/hunt';
import { enemiesDropping, enemyMatches, nextHop, questGoalZone, questStep, zoneName, type GoalKind } from './quests/guide';
import { addItem, bagDiscount, cheapestStacks, countItem, equip, excessIfEquipped, removeQty, sortInventory, unequip, type SortMode } from './items/inventory';
import { displayName, itemDef, rarityOf, type ItemInstance } from './items/items';
const rarityColor = (i: number): string => ['#d8d4cc', '#5ad05a', '#4a90f0', '#b060f0', '#ff9a20'][i] ?? '#fff';
import { rollLoot } from './items/loot';
import { TRAVEL_EVENT_CHANCE, instantiateEvent, pickEvent, pickRestEvent } from './world/travelEvents';
import { CASTING, REST } from '@/data/config/descansos';
import { MAX_SHORT_RESTS, eventChance, longBlocked, longRest, longRestCost, newRestState, wakeTurn, type RestReport, recoverLevels, restPreview, restoreResource, shortBlocked, shortRest, type RestEnv, type RestPlace } from './rest/rest';
import { createItem } from './items/items';
import * as Quests from './quests/quests';
import * as Shop from './economy/shop';
import { encounterXpBonus } from './economy/curve';
import type { EquipSlot } from '@/data/schema';
import { buildZone, type Zone, type ZoneExit } from './world/zone';
import { activateGenWorld, assignQuests, createEscortQuest, emptyGen, ensureZone, genZoneDef, activeSeed, refreshBoard } from './world/procgen';
import { plannedNeighbors } from './world/procgen/plan';
import { computeVisible, decodeExplored, encodeExplored, fogApplies, visionRadius } from './fog';
import { baseZoneId, checkFastTravel, type TravelCheck } from './world/fastTravel';
import { nightAmount } from '@/gfx/viewconst';
import { dungeonZoneDef, emptyWorld, featureKey, parseDungeonZone, progressOf } from './world/dungeons';

/** Turnos que tarda en volver a crecer una veta de mineral fuera de las mazmorras. */
const ORE_REGROW_TURNS = 400;

export type MsgKind = 'info' | 'warn' | 'good' | 'combat';

/** Datos de una tirada para animarla en pantalla. */
export interface DiceEvent {
  label: string;
  natural: number;
  bonus: number;
  total: number;
  /** Contra qué (CA o CD); null si no aplica. */
  target: number | null;
  targetLabel: 'CA' | 'CD' | '';
  outcome: 'crit' | 'hit' | 'miss' | 'fumble' | 'success' | 'fail';
  small?: boolean;
}

export interface LevelUpEvent {
  level: number;
  hpGain: number;
  mpGain: number;
  points: number;
  skills: SkillDef[];
  /** Talentos por elegir tras esta subida. */
  talentChoices: number;
}

/** Compañero en el mapa (su vida y aprobación se guardan en state.party). */
export interface Ally {
  def: CompanionDef;
  x: number;
  y: number;
  rx: number;
  ry: number;
  facing: 'left' | 'right';
  bumpT: number;
  bumpDx: number;
  bumpDy: number;
  flashT: number;
  trail?: Point[];
}

/** Mascota en el mapa (sus datos se guardan en state.pets.team). */
export interface PetUnit {
  /** uid de la mascota del equipo a la que representa. */
  uid?: string;
  x: number;
  y: number;
  rx: number;
  ry: number;
  facing: 'left' | 'right';
  bumpT: number;
  bumpDx: number;
  bumpDy: number;
  flashT: number;
  trail?: Point[];
}

/** Aviso de la mascota para la interfaz (subida de nivel, movimiento nuevo, evolución). */
export interface PetEvent {
  kind: 'nivel' | 'movimiento' | 'evolucion' | 'vinculo' | 'establo';
  text: string;
}

/** Resultado de una prueba de habilidad en un diálogo. */
export interface CheckResult {
  success: boolean;
  natural: number;
  total: number;
  bonus: number;
  dc: number;
}

export interface GameEvents extends Record<string, unknown> {
  zoneChanged: { zone: Zone; firstVisit: boolean };
  turn: { turn: number };
  message: { text: string; kind?: MsgKind };
  dice: DiceEvent;
  levelUp: LevelUpEvent;
  playerDied: { cause: string };
  /** Recibió daño (para vibración). */
  playerHurt: { amount: number };
  /** El jugador habla con un PNJ (la interfaz abre el diálogo). */
  npcTalk: { npc: NpcDef };
  /** Empieza un descanso: la interfaz reproduce la escena y luego llama a `finishRest`. */
  restScene: { report: RestReport };
  /** Cambió algo de las misiones (para refrescar el HUD). */
  questsChanged: Record<string, never>;
  /** Parte del botín no cupo en la mochila y quedó en el suelo (v0.38). */
  bagFull: { items: ItemInstance[] };
  /** Se ha completado la historia principal (pantalla final). */
  victory: Record<string, never>;
  /** Sonido sugerido para la interfaz (el juego no reproduce audio). */
  sfx: { id: SfxId; delay?: number; rate?: number };
  /** Novedades de la mascota (la interfaz muestra elecciones pendientes). */
  petEvent: PetEvent;
  /** Tocaste a tu mascota en el mapa (órdenes). */
  petTapped: Record<string, never>;
  /** Un enemigo te ha visto: en un instante empieza la batalla. */
  battleSoon: Record<string, never>;
  mapCapStart: Record<string, never>;
  mapCapResult: { success: boolean };
  mapCapEnd: { success: boolean };
  /** Tocaste a un enemigo lejano: ficha rápida (nombre, nivel, grupo, amenaza). */
  enemyInspect: { enemy: Enemy };
  /** Empieza una batalla (la interfaz abre la escena). */
  battleStart: { battle: Battle };
  /** Terminó la batalla y ya se aplicó el resultado. */
  battleEnd: { result: BattleResult };
  /** Victoria directa con un hechizo/disparo desde el mapa (sin escena de batalla). */
  strikeWon: { result: BattleResult; xp: number };
}

export interface QuestGoal {
  text: string;
  ready: boolean;
  zone: string | null;
  zoneName: string;
  /** Destino de la salida que acerca al objetivo (null si ya estás en la zona). */
  exitTo: string | null;
  /** Tipo de paso (icono de la guía). */
  kind: GoalKind;
  /** Punto concreto en la zona actual: PNJ, enemigo, veta o salida a tomar. */
  point: { x: number; y: number } | null;
}

export type SfxId =
  | 'golpe' | 'critico' | 'fallo' | 'herido' | 'nivel' | 'moneda' | 'cofre' | 'muerte' | 'victoria' | 'mision'
  // Combate cinematográfico (v0.5)
  | 'whoosh' | 'imp_tajo' | 'imp_contundente' | 'imp_fuego' | 'imp_hielo' | 'imp_rayo' | 'imp_veneno' | 'imp_sagrado' | 'imp_sombra'
  | 'critico_grave' | 'turno' | 'ding' | 'victoria_acorde' | 'desintegra' | 'combate'
  // Interfaz, pasos y botín (v0.12)
  | 'ui' | 'compra' | 'loot_comun' | 'loot_raro' | 'loot_epico' | 'loot_legendario'
  | 'paso_hierba' | 'paso_piedra' | 'paso_arena' | 'paso_nieve' | 'paso_agua' | 'paso_madera' | 'fanfarria' | 'derrota'
  // Captura de bestias (v0.21.1)
  | 'cap_lanza' | 'cap_absorbe' | 'cap_tick' | 'cap_rompe' | 'cap_exito' | 'cap_exito_raro'
  // Evolución de mascotas (v0.25)
  | 'evo_inicio' | 'evo_crece' | 'evo_destello' | 'evo_final' | 'evo_epico'
  // Descansos (v0.28)
  | 'rest_fuego' | 'rest_fin';

/** Efectos visuales efímeros (el renderizador los dibuja). */
export type Fx =
  | { kind: 'text'; x: number; y: number; text: string; color: string; t: number; life: number; size?: number }
  | { kind: 'bolt'; fx: number; fy: number; tx: number; ty: number; color: string; t: number; life: number }
  | { kind: 'burst'; x: number; y: number; radius: number; color: string; t: number; life: number; style?: 'plain' | 'coin' | 'leaf' | 'rock' | 'level' | 'chest' | 'loot' | 'quest' | 'dust' };

/** Botín tirado en el suelo (no se guarda: desaparece al cambiar de zona). */
export interface GroundLoot {
  x: number;
  y: number;
  items: ItemInstance[];
  gold: number;
  /** Segundos desde que cayó (negativo: aún no se ha revelado). Anima el salto. */
  age?: number;
}

/** Estado visual del jugador (no se guarda; se reconstruye al cargar). */
export interface PlayerView {
  rx: number;
  ry: number;
  facing: 'left' | 'right';
  stepT: number;
  from: Point;
  to: Point;
  path: Point[];
  target: Point | null;
  bumpT: number;
  bumpDx: number;
  bumpDy: number;
  flashT: number;
}

/** Turnos sin ser detectado tras huir de una batalla. */
const FLEE_IMMUNITY = 8;
/** Probabilidad de que un encuentro sea una criatura salvaje (si la zona tiene). */
const WILD_PET_CHANCE = 0.4;
/** Máximo de criaturas salvajes a la vez en una zona. */
const WILD_PET_MAX = 4;
/** Distancia (casillas) a la que se avisa discretamente de una criatura salvaje. */
const WILD_NOTICE_DIST = 9;
/** Distingue partidas creadas en el mismo milisegundo (semillas distintas). */
let gameCounter = 0;

/** Captura en curso sobre el mapa (v0.27). */
export interface MapCap {
  enemy: Enemy; rune: RuneSpec; plan: MapCapPlan; tl: MapTimeline; t: number; out: CaptureOutcome;
  species: string; speciesName: string; level: number; shiny: boolean; rarity: 'comun' | 'raro' | 'epico'; type: string;
  odds: import('./pets/capture').Odds; cue: number; resolved: boolean;
  /** Segundos extra tras el resultado antes de cerrar solo. */
  extra: number;
}

export class Game {
  readonly events = new Emitter<GameEvents>();
  zone: Zone;
  readonly view: PlayerView;
  enemies: Enemy[] = [];
  /** PNJ de la zona actual (fijos en su casilla). */
  npcs: NpcDef[] = [];
  /** Casillas vistas por zona (para el mapa grande de las mazmorras; no se guarda). */
  private explored = new Map<string, Uint8Array>();
  /** Casillas visibles ahora mismo (niebla) y contador que sube cada vez que cambia la visión. */
  private visible: Uint8Array = new Uint8Array(0);
  fogVersion = 0;
  /** Ajuste «Niebla de exploración». */
  fogOn = true;
  /** PNJ al que vamos caminando para hablar. */
  private pendingTalk: string | null = null;
  /** Elemento (cofre, veta, trampa) hacia el que caminamos para usarlo. */
  private pendingFeature: string | null = null;
  /** Trampas descubiertas en esta visita a la zona (claves de casilla). */
  readonly detectedTraps = new Set<string>();
  /** Trampas que ya intentaste detectar en esta visita. */
  private checkedTraps = new Set<string>();
  /** Golpes de pico dados a cada veta (se pierde al salir de la zona). */
  private mineHits = new Map<string, number>();
  ground: GroundLoot[] = [];
  /** Compañero que te acompaña en esta zona (null si no hay). */
  ally: Ally | null = null;
  /** Mascotas del equipo que se ven en el mapa (según el ajuste), escalonadas detrás de ti. */
  mapPets: PetUnit[] = [];
  /** Cuántas mascotas del equipo te siguen por el mapa (ajuste; en batalla participan todas). */
  petsOnMap: 'ninguna' | 'una' | 'todas' = 'una';
  /** Control de las mascotas en batalla (ajuste v0.22). */
  petControl: 'manual' | 'auto' = 'manual';
  /** PNJ al que escoltas (sus datos están en state.escort). */
  escort: PetUnit | null = null;
  fx: Fx[] = [];
  heldDir: { dx: number; dy: number } | null = null;
  /** La próxima batalla empieza con el grupo sorprendido (emboscada nocturna). */
  private forceSurprise = false;
  /** Evento de un descanso largo pendiente de mostrar tras la escena de campamento. */
  private restEvent: NpcDef | null = null;
  stepDuration = 0.225;
  /** El paso en curso continúa a otro sin detenerse. */
  private stepChained = false;
  phase: 'player' | 'enemies' | 'dead' = 'player';
  rng: Rng;
  /** Batalla en curso (la escena la reproduce; mientras exista, el mapa está en pausa). */
  battle: Battle | null = null;
  /** Grupo de enemigos que ha iniciado una batalla y espera a la transición. */
  /** `battle`: lanzamiento ya resuelto en el mapa (v0.36): la batalla arranca con la vida y los estados resultantes. */
  pendingBattle: { enemies: Enemy[]; timer: number; surprise?: { foes?: number[]; party?: boolean }; battle?: Battle } | null = null;
  /** Modo apuntar (v0.21): acción elegida y enemigo marcado. */
  aim: { act: MapAction; target: Enemy | null; /** Runa elegida (uid) al vincular. */ runeUid?: string; /** La eligió el jugador (no se recalcula al cambiar de objetivo). */ manual?: boolean; /** Lanzamiento automático en N s (un solo objetivo). */ auto?: number; /** El jugador ya ha elegido el objetivo (toque o flechas): un toque más sobre él lanza. */ picked?: boolean } | null = null;
  /** Cinemática de captura sobre el mapa (v0.27): la tirada ya está hecha; esto sólo la reproduce. */
  mapCap: MapCap | null = null;
  /** Fin del anillo de pista (s) tras «Usar» una runa sin objetivo a tiro. */
  private previewT = 0;
  /** Próxima batalla sin sorpresa (la bestia se ha escapado de la runa y ya te vio). */
  private calmEncounter = false;
  /** Acción cuyo alcance se dibuja sin apuntar (desplegable de habilidades abierto). */
  preview: MapAction | null = null;
  /** Modo sigilo (agachado: más lento y más difícil de ver). */
  sneaking = false;
  /** Te has movido en este turno (para el ruido). */
  private moved = false;
  /** Último enemigo tocado (ficha rápida). */
  inspected: Enemy | null = null;
  /** Turnos de inmunidad tras huir: los enemigos no te detectan. */
  immunity = 0;
  /** Órdenes de cada mascota (por uid) para la próxima batalla (se pasan a Battle al empezar). */
  petOrders: Record<string, string> = {};
  /** Escapaste de la última batalla. */
  fled = false;

  constructor(public state: GameState) {
    state.quests ??= {};
    state.shops ??= {};
    state.world ??= emptyWorld();
    state.world.gen ??= emptyGen();
    // Los pisos de mazmorra y las zonas del mundo procedural se generan bajo demanda con la semilla de esta partida.
    activateGenWorld(state.seed, state.world.gen);
    setDynamicZoneResolver((id) => dungeonZoneDef(state.seed, state.world, id) ?? genZoneDef(id));
    recalcPlayer(state.player);
    if (state.player.hp <= 0) state.player.hp = Math.ceil(state.player.maxHp / 2);
    this.rng = new Rng(hashString(`${state.seed}:${state.turn}:${Date.now()}:${gameCounter++}`));
    this.zone = this.loadZoneOrFallback(state.player.pos.zone);
    const p = state.player.pos;
    if (!this.zone.isWalkable(p.x, p.y)) {
      const s = this.zone.spawn ?? this.zone.arrivalPoint('1');
      p.x = s.x;
      p.y = s.y;
    }
    this.view = {
      rx: p.x, ry: p.y, facing: 'right', stepT: -1, from: { x: p.x, y: p.y }, to: { x: p.x, y: p.y },
      path: [], target: null, bumpT: 0, bumpDx: 0, bumpDy: 0, flashT: 0,
    };
    state.escort ??= null;
    state.party ??= emptyParty();
    state.pets ??= Pets.emptyPets();
    this.populateZone();
    this.spawnAlly();
    this.spawnPet();
    this.spawnEscort();
    this.markExplored();
  }

  private loadZoneOrFallback(id: string): Zone {
    const def = getZoneDef(id);
    if (def) return buildZone(def);
    console.warn(`[juego] zona "${id}" no existe; volviendo a la aldea`);
    const start = buildZone(getZoneDef('aldea_brumaroja')!);
    const s = start.spawn ?? { x: 1, y: 1 };
    this.state.player.pos = { zone: start.id, x: s.x, y: s.y };
    return start;
  }

  // =================================================================== consultas
  get playerPos(): Point {
    return { x: this.state.player.pos.x, y: this.state.player.pos.y };
  }
  get isMoving(): boolean {
    return this.view.stepT >= 0;
  }
  get cls() {
    return getClass(this.state.player.classId);
  }
  get isDead(): boolean {
    return this.phase === 'dead';
  }
  /** ¿Puede el jugador actuar ahora mismo? */
  get canAct(): boolean {
    return this.phase === 'player' && !this.isMoving && !this.mapCap;
  }
  /** Hay enemigos alerta a la vista: estamos en combate. */
  get inCombat(): boolean {
    const p = this.playerPos;
    return this.enemies.some((e) => e.alerted && dist(e.x, e.y, p.x, p.y) <= e.def.sight + 2);
  }

  npcAt(x: number, y: number): NpcDef | undefined {
    return this.npcs.find((n) => n.x === x && n.y === y);
  }

  enemyAt(x: number, y: number): Enemy | undefined {
    return this.enemies.find((e) => e.x === x && e.y === y && e.hp > 0);
  }

  /** Casilla libre para el jugador (terreno + sin enemigos). */
  playerCanWalk(x: number, y: number): boolean {
    return this.zone.isWalkable(x, y) && !this.enemyAt(x, y) && !this.npcAt(x, y) && !this.isKnownTrap(x, y);
  }

  private blocksSight = (x: number, y: number) => this.zone.tileAt(x, y)?.blocksSight ?? true;

  los(a: Point, b: Point): boolean {
    return hasLineOfSight(a.x, a.y, b.x, b.y, this.blocksSight);
  }

  /** Línea de tiro de un hechizo: generosa (vale la trayectoria de ida o de vuelta) para no fallar por el trazado de casillas. */
  shotLos(a: Point, b: Point): boolean {
    return this.los(a, b) || this.los(b, a);
  }

  /** Qué tapa la vista entre dos casillas («un árbol»), o null. */
  private blockerName(a: Point, b: Point): string | null {
    let found: string | null = null;
    hasLineOfSight(a.x, a.y, b.x, b.y, (x, y) => {
      const t = this.zone.tileAt(x, y);
      if (t?.blocksSight && !found) found = t.name;
      return false;
    });
    if (!found) return null;
    const n = (found as string).toLowerCase();
    return `${/^(pared|puerta|estanter|palmera|pe[ñn]a|roca)/.test(n) ? 'una' : 'un'} ${n}`;
  }

  /** Valores derivados con equipo (CA, ataque, arma...). */
  get derived(): Derived {
    return derive(this.state.player);
  }

  playerAC(): number {
    return this.derived.ac;
  }

  // ==================================================================== mensajes
  private msg(text: string, kind: MsgKind = 'info'): void {
    this.events.emit('message', { text, kind });
  }

  /** Texto flotante sobre el mapa (XP, oro). */
  private floatText(x: number, y: number, text: string, color: string, size?: number, life = 0.9): void {
    this.fx.push({ kind: 'text', x, y, text, color, t: 0, life, ...(size ? { size } : {}) });
  }

  private pushFx(f: Fx): void {
    this.fx.push(f);
  }

  // ======================================================================= input
  /** Toque en una casilla: moverse, atacar, apuntar habilidad o informar. */
  tapTile(x: number, y: number): void {
    if (!this.zone.inBounds(x, y) || this.phase === 'dead' || this.mapCap) return;
    if (this.pendingBattle?.battle) { this.pendingBattle.timer = Math.min(this.pendingBattle.timer, 0.05); return; } // saltar la animación
    const from = this.isMoving ? this.view.to : this.playerPos;
    this.pendingTalk = null;
    if (this.aim) {
      const en = this.enemyAt(x, y);
      if (en && this.actionTargets(this.aim.act).includes(en)) {
        // v0.36: tocar a un enemigo a tiro lo SELECCIONA (no lanza); un segundo toque sobre el mismo (o «Lanzar») lanza.
        // Con un único objetivo ya está preseleccionado, así que basta un toque sobre él.
        const only = this.actionTargets(this.aim.act).length === 1;
        const confirm = this.aim.target === en && (this.aim.picked || only);
        this.aim.target = en;
        this.aim.picked = true;
        if (this.aim.act.bind) { this.aim.auto = undefined; this.reselectRune(); }
        if (confirm) {
          const err = this.castFromMap();
          if (err) this.msg(err, 'warn');
        }
      } else this.msg('Toca un enemigo marcado, o cancela.', 'info');
      return;
    }
    // Tocar a la mascota = abrir sus órdenes.
    if (this.petAt(x, y) && this.canAct) {
      this.cancelPath();
      this.events.emit('petTapped', {});
      return;
    }
    // Tocar al compañero (fuera de combate) = hablar con él.
    if (this.allyAt(x, y) && !this.inCombat && this.canAct) {
      const cn = this.companionNpc();
      if (cn) {
        this.cancelPath();
        void Quests.onTalk(this.state, cn.id);
        this.events.emit('npcTalk', { npc: cn });
        return;
      }
    }
    const npc = this.npcAt(x, y);
    if (npc && this.canAct && this.canTalk(npc)) {
      this.cancelPath();
      this.talkTo(npc);
      return;
    }
    if (npc) this.pendingTalk = npc.id;
    this.pendingFeature = null;
    const feat = this.interactiveFeatureAt(x, y);
    if (feat && !this.enemyAt(x, y)) {
      const p0 = this.playerPos;
      if (dist(p0.x, p0.y, x, y) <= 1 && this.canAct) {
        this.cancelPath();
        this.interact(feat);
        return;
      }
      this.pendingFeature = featureKey(this.zone.def, x, y);
    }
    const enemy = this.enemyAt(x, y);
    if (enemy && this.canAct && !this.inCombat) {
      const near = dist(from.x, from.y, x, y) <= 1.5;
      if (near) {
        this.cancelPath();
        this.startEncounter(enemy, 'player');
        return;
      }
      // Primer toque: ficha rápida; el segundo camina hasta él (o abre fuego si puede).
      if (this.inspected !== enemy) {
        this.inspected = enemy;
        this.cancelPath();
        this.events.emit('enemyInspect', { enemy });
        return;
      }
      if (this.ambushTarget() === enemy) {
        this.cancelPath();
        this.startEncounter(enemy, 'player');
        return;
      }
    }
    if (from.x === x && from.y === y) {
      this.cancelPath();
      return;
    }
    const path = findPath(this.zone.width, this.zone.height, from, { x, y }, (tx, ty) => this.playerCanWalk(tx, ty), {
      allowGoalBlocked: true,
      maxNodes: pathNodeBudget(this.zone.width, this.zone.height),
    });
    if (!path || path.length === 0) {
      const tile = this.zone.tileAt(x, y);
      if (!enemy && !npc && !feat) {
        if (tile && !tile.walkable && dist(from.x, from.y, x, y) <= 1) this.msg(`${tile.name}.`);
        else this.msg('No puedes llegar ahí.', 'warn');
      }
      this.cancelPath();
      return;
    }
    this.view.path = path;
    this.view.target = { x, y };
  }

  /**
   * Acción contextual («Interactuar»): lo más útil que tienes a mano (hasta 2 casillas):
   * hablar, abrir, minar o recoger. `tapTile` la ejecuta (camina y actúa si hace falta).
   */
  contextAction(): { kind: 'hablar' | 'abrir' | 'minar' | 'recoger' | 'entrar' | 'emboscar'; icon: string; label: string; x: number; y: number } | null {
    if (this.phase === 'dead' || this.inCombat || this.battle || this.pendingBattle) return null;
    const p = this.playerPos;
    const cands: Array<{ pri: number; d: number; kind: 'hablar' | 'abrir' | 'minar' | 'recoger' | 'entrar' | 'emboscar'; icon: string; label: string; x: number; y: number }> = [];
    const amb = this.ambushTarget();
    if (amb) {
      const shoot = this.derived.weapon.range > 1 && dist(p.x, p.y, amb.x, amb.y) > 1.5;
      cands.push({ pri: -1, d: dist(p.x, p.y, amb.x, amb.y), kind: 'emboscar', icon: shoot ? '🏹' : '🗡️', label: `${shoot ? 'Disparar a' : 'Emboscar'} ${amb.def.name}`, x: amb.x, y: amb.y });
    }
    for (const n of this.npcs) {
      const d = dist(p.x, p.y, n.x, n.y);
      if (d <= 2) cands.push({ pri: 0, d, kind: 'hablar', icon: '💬', label: `Hablar con ${n.name}`, x: n.x, y: n.y });
    }
    for (const f of this.zone.def.features ?? []) {
      const d = dist(p.x, p.y, f.x, f.y);
      if (d > 2 || !this.interactiveFeatureAt(f.x, f.y)) continue;
      if (f.kind === 'cofre') cands.push({ pri: 1, d, kind: 'abrir', icon: '📦', label: f.locked ? 'Abrir cofre (cerrado)' : 'Abrir cofre', x: f.x, y: f.y });
      else if (f.kind === 'mineral') cands.push({ pri: 1, d, kind: 'minar', icon: '⛏', label: `Minar ${ORES.get(f.ore)?.name.replace(/^(Veta|Geoda) de /, '') ?? 'mineral'}`, x: f.x, y: f.y });
    }
    for (const g of this.ground) {
      const d = dist(p.x, p.y, g.x, g.y);
      if (d <= 2 && d > 0) cands.push({ pri: 2, d, kind: 'recoger', icon: '✋', label: 'Recoger botín', x: g.x, y: g.y });
    }
    if (!cands.length) return null;
    cands.sort((a, b) => a.pri - b.pri || a.d - b.d);
    const c = cands[0]!;
    return { kind: c.kind, icon: c.icon, label: c.label, x: c.x, y: c.y };
  }

  cancelPath(): void {
    this.view.path = [];
    this.view.target = null;
  }

  /** Esperar un turno sin moverse. */
  waitTurn(): void {
    if (!this.canAct) return;
    this.cancelPath();
    this.moved = false;
    this.endPlayerTurn();
  }

  // ================================================================ bucle / turnos
  update(dt: number): void {
    this.state.playTimeSec += dt;
    this.updateAnimations(dt);
    if (this.previewT > 0 && (this.previewT -= dt) <= 0) this.preview = null;
    if (this.mapCap) { this.updateMapCap(dt); return; }
    if (this.aim?.auto !== undefined && this.aim.target) {
      this.aim.auto -= dt;
      if (this.aim.auto <= 0) { this.aim.auto = undefined; const err = this.castFromMap(); if (err) this.msg(err, 'warn'); }
    }
    if (this.aim && (this.heldDir || this.view.stepT >= 0 || this.phase !== 'player')) this.aim = null;
    else if (this.aim) this.refreshAim();
    // Transición de entrada en batalla: tras el «!» de quien te ha visto.
    if (this.pendingBattle) {
      this.pendingBattle.timer -= dt;
      if (this.pendingBattle.timer <= 0) {
        const pb = this.pendingBattle;
        if (pb.battle?.ended) this.finishStrikeWin(pb.battle);
        else this.beginBattle(pb.enemies);
      }
      return;
    }
    if (this.battle || this.phase !== 'player') return;
    const v = this.view;
    // Posición lógica del paso (curva con aceleración/frenado) y persecución suave de la visual.
    const sd = this.stepDuration * (this.sneaking ? 1.6 : 1);
    if (v.stepT >= 0) {
      v.stepT += dt / sd;
      let guard = 0;
      while (v.stepT >= 1 && guard++ < 3) {
        const extra = (v.stepT - 1) * sd;
        this.finishStep();
        if (this.phase !== 'player' || this.battle || this.pendingBattle) return;
        // Encadena el siguiente paso sin parón y le descuenta el tiempo sobrante.
        if (v.stepT < 0) this.tryStartStep();
        if (v.stepT >= 0) {
          this.stepChained = true;
          v.stepT = extra / sd;
        }
      }
    } else if (this.phase === 'player' && !this.pendingBattle) {
      this.stepChained = false;
      this.tryStartStep();
    }
    let lx = this.playerPos.x, ly = this.playerPos.y;
    if (v.stepT >= 0) {
      const rampOut = v.path.length === 0 && !this.heldDir;
      const f = stepCurve(v.stepT, !this.stepChained, rampOut);
      lx = v.from.x + (v.to.x - v.from.x) * f;
      ly = v.from.y + (v.to.y - v.from.y) * f;
    }
    if (Math.hypot(lx - v.rx, ly - v.ry) > 1.6) {
      v.rx = lx;
      v.ry = ly;
    } else {
      const k = followK(dt, 0.05);
      v.rx += (lx - v.rx) * k;
      v.ry += (ly - v.ry) * k;
    }
  }

  private updateAnimations(dt: number): void {
    for (const g of this.ground) if (g.age !== undefined) g.age += dt;
    const v = this.view;
    const bumpRate = 5;
    v.bumpT = Math.max(0, v.bumpT - dt * bumpRate);
    v.flashT = Math.max(0, v.flashT - dt * 4);
    if (this.ally) advanceWalker(this.ally, dt);
    for (const pu of this.mapPets) advanceWalker(pu, dt);
    if (this.escort) advanceWalker(this.escort, dt);
    for (const e of this.enemies) {
      advanceWalker(e, dt);
      e.bumpT = Math.max(0, e.bumpT - dt * bumpRate);
      e.flashT = Math.max(0, e.flashT - dt * 4);
      if (e.hurtT) e.hurtT = Math.max(0, e.hurtT - dt);
    }
    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => f.t < f.life);
  }

  private tryStartStep(): void {
    const v = this.view;
    const pos = this.playerPos;
    let next: Point | undefined;
    if (v.path.length > 0) next = v.path[0];
    else if (this.heldDir) {
      const target = { x: pos.x + this.heldDir.dx, y: pos.y + this.heldDir.dy };
      const enemy = this.enemyAt(target.x, target.y);
      if (enemy) {
        // Empujar el joystick contra un enemigo = lanzarse al combate.
        this.heldDir = null;
        this.cancelPath();
        this.startEncounter(enemy, 'player');
        return;
      }
      next = this.resolveHeldStep(pos, this.heldDir);
      if (!next) {
        if (this.isStuck()) this.unstick();
        return;
      }
      v.path = [next];
    }
    if (!next) return;
    const bumped = this.enemyAt(next.x, next.y);
    if (bumped && v.target && v.target.x === bumped.x && v.target.y === bumped.y) {
      this.cancelPath();
      this.startEncounter(bumped, 'player');
      return;
    }
    if (!this.playerCanWalk(next.x, next.y)) {
      this.cancelPath();
      if (this.isStuck()) this.unstick();
      return;
    }
    v.path.shift();
    // Si el compañero está en medio, os intercambiáis el sitio.
    const al = this.allyAt(next.x, next.y);
    if (al) {
      al.x = pos.x;
      al.y = pos.y;
    }
    const pu = this.petAt(next.x, next.y);
    if (pu) {
      pu.x = pos.x;
      pu.y = pos.y;
    }
    const eu = this.escortAt(next.x, next.y);
    if (eu) {
      eu.x = pos.x;
      eu.y = pos.y;
    }
    this.moved = true;
    v.from = pos;
    v.to = { x: next.x, y: next.y };
    if (next.x !== pos.x) v.facing = next.x > pos.x ? 'right' : 'left';
    v.stepT = 0;
  }

  /** v0.23: ¿está el jugador atrapado (ninguna casilla contigua libre, ni siquiera con un PNJ o enemigo en medio)? */
  isStuck(): boolean {
    const p = this.playerPos;
    return !([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).some(([dx, dy]) => this.zone.isWalkable(p.x + dx, p.y + dy));
  }

  /** Lleva al jugador a la casilla libre más cercana desde la que se pueda caminar (búsqueda en anillos). */
  unstick(): boolean {
    const p = this.playerPos;
    const z = this.zone;
    for (let r = 1; r <= 12; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = p.x + dx, y = p.y + dy;
          if (!this.freeForEnemy(x, y) || z.exitAt(x, y)) continue;
          if (!([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).some(([ax, ay]) => z.isWalkable(x + ax, y + ay))) continue;
          this.cancelPath();
          this.state.player.pos = { zone: z.id, x, y };
          this.view.rx = x; this.view.ry = y;
          this.view.from = { x, y }; this.view.to = { x, y };
          this.view.stepT = -1;
          this.msg('Te abres paso hasta un lugar despejado.', 'info');
          this.markExplored();
          return true;
        }
      }
    }
    return false;
  }

  private resolveHeldStep(pos: Point, d: { dx: number; dy: number }): Point | undefined {
    const ok = (x: number, y: number) => this.playerCanWalk(x, y);
    const { dx, dy } = d;
    if (dx !== 0 && dy !== 0) {
      if (ok(pos.x + dx, pos.y + dy) && ok(pos.x + dx, pos.y) && ok(pos.x, pos.y + dy)) return { x: pos.x + dx, y: pos.y + dy };
      if (ok(pos.x + dx, pos.y)) return { x: pos.x + dx, y: pos.y };
      if (ok(pos.x, pos.y + dy)) return { x: pos.x, y: pos.y + dy };
      return undefined;
    }
    return ok(pos.x + dx, pos.y + dy) ? { x: pos.x + dx, y: pos.y + dy } : undefined;
  }

  /** ¿Esta zona se explora con niebla ahora mismo? */
  get fogActive(): boolean {
    return this.fogOn && fogApplies(this.zone.def.kind, this.zone.def.fog);
  }

  /** Calcula la visión desde la casilla del jugador y la suma a lo explorado. */
  markExplored(): void {
    const z = this.zone;
    const n = z.width * z.height;
    let m = this.explored.get(z.id);
    if (!m || m.length !== n) {
      const saved = this.state.world.explored?.[z.id];
      this.explored.set(z.id, (m = saved ? decodeExplored(saved, n) : new Uint8Array(n)));
    }
    const p = this.playerPos;
    const night = z.def.kind === 'dungeon' ? 0 : nightAmount(this.state.turn);
    const radius = visionRadius({ classId: this.state.player.classId, kind: z.def.kind, night, darkness: z.def.darkness ?? 0 });
    const los = z.def.kind === 'dungeon' || (z.def.darkness ?? 0) >= 0.5 ? this.blocksSight : null;
    this.visible = computeVisible(z.width, z.height, p.x, p.y, radius, los, this.visible);
    for (let i = 0; i < n; i++) if (this.visible[i]) m[i] = 1;
    this.fogVersion++;
  }

  /** ¿Se ha visto alguna vez esta casilla? Sin niebla se ve todo. */
  isExplored(x: number, y: number): boolean {
    if (!this.fogActive) return true;
    return (this.explored.get(this.zone.id)?.[y * this.zone.width + x] ?? 0) === 1;
  }

  /** ¿Se ve ahora mismo (dentro del radio de visión)? */
  isVisible(x: number, y: number): boolean {
    if (!this.fogActive) return true;
    return this.visible[y * this.zone.width + x] === 1;
  }

  /** Datos para el shader de niebla: explorado y visible por casilla (null = sin niebla). */
  fogMaps(): { explored: Uint8Array; visible: Uint8Array } | null {
    if (!this.fogActive) return null;
    const e = this.explored.get(this.zone.id);
    return e && this.visible.length === e.length ? { explored: e, visible: this.visible } : null;
  }

  /** Vuelca lo explorado al estado (antes de guardar o cambiar de zona). */
  syncExplored(): void {
    const w = (this.state.world.explored ??= {});
    for (const [id, m] of this.explored) w[id] = encodeExplored(m);
  }

  private finishStep(): void {
    const v = this.view;
    const prevExit = this.zone.exitAt(v.from.x, v.from.y);
    this.state.player.pos.x = v.to.x;
    this.state.player.pos.y = v.to.y;
    const stepTile = this.zone.tileAt(v.to.x, v.to.y)?.id;
    this.sfx(stepSfxFor(stepTile));
    if (this.fx.length < 12) this.pushFx({ kind: 'burst', x: v.from.x, y: v.from.y, radius: 0.6, color: stepDustColor(stepTile), t: 0, life: 0.4, style: 'dust' });
    this.markExplored();
    v.stepT = -1;
    if (v.path.length === 0) v.target = null;
    if (this.stepOnTrap(v.to.x, v.to.y)) {
      if (this.isDead) return;
      this.cancelPath();
    }
    this.pickupHere();
    if (this.pendingFeature && v.path.length === 0) {
      const key = this.pendingFeature;
      this.pendingFeature = null;
      const f = this.zone.def.features?.find((ff) => featureKey(this.zone.def, ff.x, ff.y) === key);
      if (f && dist(v.to.x, v.to.y, f.x, f.y) <= 1 && this.interactiveFeatureAt(f.x, f.y)) {
        this.interact(f);
        return;
      }
    }
    if (this.pendingTalk && v.path.length === 0) {
      const npc = this.npcs.find((n) => n.id === this.pendingTalk);
      this.pendingTalk = null;
      if (npc && this.canTalk(npc)) {
        this.endPlayerTurn();
        this.talkTo(npc);
        return;
      }
    }
    const exit = this.zone.exitAt(v.to.x, v.to.y);
    if (exit && !prevExit) {
      this.state.turn++;
      this.useExit(exit);
      return;
    }
    this.endPlayerTurn();
  }

  /** Fin del turno del jugador en el mapa: los enemigos deambulan o te detectan. */
  endPlayerTurn(): void {
    if (this.phase === 'dead') return;
    this.state.turn++;
    this.events.emit('turn', { turn: this.state.turn });
    if (this.immunity > 0) this.immunity--;
    this.allyRecover();
    if (this.ally) this.follow(this.ally);
    this.followPets();
    if (this.escort) this.follow(this.escort);
    if (this.state.escort && this.state.turn % 6 === 0) this.state.escort.hp = Math.min(this.state.escort.maxHp, this.state.escort.hp + 1);
    for (const e of [...this.enemies]) {
      if (this.battle || this.pendingBattle) break;
      this.enemyMapTurn(e);
    }
    this.moved = false;
    this.startPlayerTurn();
  }

  /** Contexto de sigilo del jugador ahora mismo. */
  stealthCtx(): StealthCtx {
    const p = this.state.player;
    const chest = p.equipment.pecho;
    const md = chest ? itemDef(chest).armor?.maxDex : undefined;
    const kind = this.zone.def.kind;
    const night = kind === 'dungeon' ? 0 : nightAmount(this.state.turn) * 0.8;
    return {
      classId: p.classId, level: p.level, dexMod: abilityModifier(this.derived.stats.DES), sneaking: this.sneaking,
      motion: !this.moved ? 'quieto' : this.stepDuration < 0.2 ? 'rapida' : 'normal',
      heavyArmor: md !== undefined && md <= 2,
      dark: Math.max(night, this.zone.def.darkness ?? 0, kind === 'dungeon' ? 0.5 : 0),
    };
  }

  setSneaking(on: boolean): void {
    this.sneaking = on;
    this.msg(on ? '🥷 Sigilo: te mueves despacio y con cuidado.' : 'Sigilo desactivado.', 'info');
  }

  /** Cuánto te ven los enemigos (0 oculto … 1 expuesto). */
  exposure(): number {
    return exposure({ ...this.stealthCtx(), motion: this.moved || this.view.stepT >= 0 ? this.stepDuration < 0.2 ? 'rapida' : 'normal' : 'quieto' });
  }

  /** Turno de un enemigo en el mapa: percepción (vista/oído contra tu Sigilo) y deambular. */
  private enemyMapTurn(e: Enemy): void {
    if (e.hp <= 0) return;
    const p = this.playerPos;
    const st = alertOf(e);
    if (this.immunity <= 0 && !this.isDead) {
      const r = perceive(this.rng, e, p, this.stealthCtx(), this.los(e, p));
      if (r.detected) {
        e.dir = Math.atan2(p.y - e.y, p.x - e.x);
        if (r.how === 'vista' && st !== 'dormido') {
          e.alert = 'persecucion';
          this.startEncounter(e);
          return;
        }
        // Oído: despierta o se pone en alerta y va a ver qué pasa.
        if (st === 'dormido' || st === 'patrulla') this.floatText(e.x, e.y - 0.5, '❔', '#f0d060');
        e.alert = 'alerta';
        e.calm = 5;
        if (st !== 'dormido') this.stepEnemy(e, { x: e.x + Math.sign(p.x - e.x), y: e.y + Math.sign(p.y - e.y) });
        return;
      }
    }
    if (st === 'dormido') return;
    if (st === 'alerta') {
      e.calm = (e.calm ?? 5) - 1;
      if (e.calm <= 0) e.alert = 'patrulla';
      else if (this.rng.chance(0.5)) this.stepEnemy(e, { x: e.x + Math.sign(p.x - e.x), y: e.y + Math.sign(p.y - e.y) });
      return;
    }
    // v0.37.5: patrullas que se mueven juntas, campamentos y guaridas que vigilan su punto.
    if (e.home && dist(e.x, e.y, e.home.x, e.home.y) > 3) { this.stepEnemy(e, { x: e.x + Math.sign(e.home.x - e.x), y: e.y + Math.sign(e.home.y - e.y) }); return; }
    if (e.groupId !== undefined && !e.leader) {
      const lead = this.enemies.find((o) => o.groupId === e.groupId && o.leader && o.hp > 0);
      if (lead && dist(e.x, e.y, lead.x, lead.y) > 2 && this.rng.chance(0.75)) { this.stepEnemy(e, { x: e.x + Math.sign(lead.x - e.x), y: e.y + Math.sign(lead.y - e.y) }); return; }
    }
    if (this.rng.chance(e.home ? 0.15 : 0.3)) this.stepEnemy(e, { x: e.x + this.rng.int(-1, 1), y: e.y + this.rng.int(-1, 1) });
    else if (this.rng.chance(0.25)) e.dir = (e.dir ?? 0) + (this.rng.chance(0.5) ? 1 : -1) * (Math.PI / 4);
  }

  /** ¿Hay un enemigo al que puedas emboscar desde aquí (aún no te ha visto)? */
  ambushTarget(): Enemy | null {
    if (this.phase !== 'player' || this.battle || this.pendingBattle || this.isDead) return null;
    const p = this.playerPos;
    const ranged = this.derived.weapon.range > 1;
    const reach = ranged ? Math.min(6, this.derived.weapon.range) : 1.5;
    let best: Enemy | null = null;
    let bd = Infinity;
    for (const e of this.enemies) {
      if (e.hp <= 0 || alertOf(e) === 'persecucion' || !this.isVisible(e.x, e.y)) continue;
      const d = dist(p.x, p.y, e.x, e.y);
      if (d > reach || (d > 1.5 && !this.los(p, e))) continue;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  /** Botón «Emboscar» (o toque en la ficha): inicia la batalla tú, con sorpresa si no te notan. */
  ambushEnemy(e: Enemy): void {
    if (!this.canAct || this.inCombat || e.hp <= 0) return;
    // Con arma a distancia y el enemigo lejos, abres fuego: el disparo es la apertura.
    if (this.derived.weapon.range > 1 && dist(this.playerPos.x, this.playerPos.y, e.x, e.y) > 1.5) {
      const act = this.mapActions().find((a) => a.kind === 'attack');
      if (act) { const err = this.castStrike(e, act); if (err) this.msg(err, 'warn'); return; }
    }
    this.startEncounter(e, 'player');
  }

  // ============================================================ lanzar desde el mapa (v0.21)
  /** Acciones ofensivas disponibles desde el mapa (ataque a distancia, habilidades, arrojadizos). */
  mapActions(): MapAction[] {
    return mapActions(this.state, this.cls);
  }

  /** Estado de cada enemigo frente a una acción: a tiro o el motivo exacto por el que no. */
  actionReport(act: MapAction): ReachEntry<Enemy>[] {
    return reachReport(this.playerPos, this.enemies.filter((e) => !act.bind || !!e.def.pet), act.reach, {
      los: (a, b) => this.shotLos(a, b), visible: (x, y) => this.isVisible(x, y), blocker: (a, b) => this.blockerName(a, b),
    });
  }

  /** Enemigos a tiro de una acción: dentro del radio, vistos y con línea de visión. */
  actionTargets(act: MapAction): Enemy[] {
    return this.actionReport(act).filter((r) => r.ok).map((r) => r.e);
  }

  /** Motivo por el que la acción está apagada ahora mismo (null = se puede lanzar). Pensado para la UI. */
  actionWhy(act: MapAction): string | null {
    if (this.battle || this.pendingBattle || this.phase !== 'player') return 'Ahora no';
    const lack = this.actionResourceWhy(act);
    return actionBlocked(act, !lack, this.actionReport(act), lack ?? '');
  }

  /** Motivo por el que no se puede pagar la acción (sin ranuras, sin usos…), o null. */
  actionResourceWhy(act: MapAction): string | null {
    if (act.kind !== 'skill') return null;
    const sk = this.cls.skills.find((x) => x.id === act.id);
    return sk ? planPay(this.state.player.res ?? fullRes(this.cls, this.state.player.level), sk).reason : null;
  }

  /** ¿Hay recurso para pagar la acción? */
  actionResourceOk(act: MapAction): boolean {
    return !this.actionResourceWhy(act);
  }

  /** Entra en modo apuntar: con objetivos a tiro marca el más cercano (o el único). Devuelve un aviso si no se puede. */
  startAim(act: MapAction): string | null {
    if (!this.canAct || this.battle || this.pendingBattle) return 'Ahora no.';
    const why = this.actionWhy(act);
    if (why) return `${act.name}: ${why}.`;
    const t = this.actionTargets(act);
    this.cancelPath();
    this.heldDir = null;
    this.aim = { act, target: t[0]! };
    this.preview = null;
    if (act.bind) {
      // Vincular: se preselecciona la criatura con mejor probabilidad y la runa recomendada.
      const best = t.map((e) => ({ e, c: this.bindChoices(e).find((x) => x.recommended)?.odds.chance ?? 0 })).sort((a, b) => b.c - a.c)[0]!;
      this.aim.target = best.e;
      this.reselectRune();
    }
    return null;
  }

  /** Mantiene un objetivo válido mientras se apunta (los enemigos se mueven): si el elegido ya no está a tiro, pasa al más cercano. */
  refreshAim(): void {
    const a = this.aim;
    if (!a) return;
    const tg = this.actionTargets(a.act);
    if (!a.target || !tg.includes(a.target)) a.target = tg[0] ?? null;
    if (a.act.bind && a.target) this.reselectRune();
  }

  /** Objetivos a tiro en orden de cercanía (la lista que recorren las flechas ◀ ▶). */
  aimTargets(): Enemy[] {
    return this.aim ? this.actionTargets(this.aim.act) : [];
  }

  /** ◀ ▶ de la barra de apuntar: marca el objetivo anterior/siguiente. */
  cycleAim(dir: 1 | -1): void {
    const a = this.aim;
    if (!a) return;
    const next = cycleTarget(this.aimTargets(), a.target, dir);
    if (!next) return;
    a.target = next;
    a.picked = true;
    if (a.act.bind) { a.auto = undefined; this.reselectRune(); }
  }

  /** Datos de la ficha de apuntar: el seleccionado, su vida, daño estimado y quién cae en el área. */
  aimPreview(): { target: Enemy; est: CastEstimate; radius: number; area: Enemy[]; index: number; total: number } | null {
    const a = this.aim;
    if (!a?.target) return null;
    const list = this.aimTargets();
    const radius = actionRadius(this.state, this.cls, a.act);
    const group = this.enemies.filter((e) => e.hp > 0 && (e === a.target || dist(e.x, e.y, a.target!.x, a.target!.y) <= 3));
    return { target: a.target, est: castEstimate(this.state, this.cls, a.act, a.target), radius, area: radius > 0 ? areaMembers(a.target, group, radius) : [a.target], index: list.indexOf(a.target), total: list.length };
  }

  /** El desplegable de habilidades pide (o deja de pedir) el anillo de alcance por defecto. */
  setPreview(open: boolean): void {
    if (this.aim) return;
    this.preview = open ? defaultPreview(this.mapActions()) : null;
  }

  cancelAim(): void {
    this.aim = null;
  }


  // ============================================================ runas de vínculo (v0.27)
  /** Datos de una runa por uid del objeto. */
  runeAt(uid: string): RuneSpec | null {
    const it = this.state.player.inventory.find((x) => x.uid === uid);
    return it ? runeSpec(itemDef(it)) : null;
  }

  /** Runas que llegan hasta esta criatura, con su probabilidad real; ⭐ = la recomendada. */
  bindChoices(e: Enemy): RuneChoice[] {
    const d = reachDist(this.playerPos.x, this.playerPos.y, e.x, e.y);
    return markRecommended(runeChoices(e, this.state).filter((c) => c.spec.reach + 0.01 >= d));
  }

  /** Runa recomendada para el objetivo actual (salvo que el jugador haya elegido otra). */
  private reselectRune(): void {
    const a = this.aim;
    if (!a?.act.bind || !a.target) return;
    const ch = this.bindChoices(a.target);
    if (a.manual && a.runeUid && ch.some((c) => c.uid === a.runeUid)) return;
    a.manual = false;
    const rec = ch.find((c) => c.recommended) ?? ch[0];
    if (rec) { a.runeUid = rec.uid; a.act = { ...a.act, id: rec.uid }; }
  }

  /** Elige a mano la runa del lanzamiento (el selector del modo apuntar). */
  setAimRune(uid: string): void {
    const a = this.aim;
    if (!a?.act.bind || !a.target) return;
    if (!this.bindChoices(a.target).some((c) => c.uid === uid)) return;
    a.runeUid = uid;
    a.manual = true;
    a.auto = undefined;
    a.act = { ...a.act, id: uid };
  }

  /**
   * «Usar» una runa de vínculo fuera de batalla (Mochila u objeto del mapa): SIEMPRE pasa algo claro.
   * Con criaturas vinculables a tiro entra en modo apuntar con la mejor preseleccionada (si hay una sola
   * lanza tras un breve encuadre); si no, devuelve el motivo y dónde está la más cercana.
   */
  useRune(uid: string): { started: boolean; msg: string | null } {
    const no = (msg: string): { started: false; msg: string } => { this.msg(msg, 'warn'); return { started: false, msg }; };
    if (this.isDead || this.battle || this.pendingBattle || this.mapCap || this.phase !== 'player') return { started: false, msg: 'Ahora no.' };
    const spec = this.runeAt(uid);
    if (!spec) return { started: false, msg: 'No tienes esa runa.' };
    const p = this.playerPos;
    const live = this.enemies.filter((e) => e.hp > 0 && this.isVisible(e.x, e.y));
    const bindable = live.filter((e) => !!e.def.pet);
    const reach = Math.min(MAP_RANGE_MAX, spec.reach);
    const env = { los: (a: { x: number; y: number }, b: { x: number; y: number }) => this.los(a, b), visible: (x: number, y: number) => this.isVisible(x, y) };
    const inReach = reachTargets(p, bindable, reach, env);
    const qty = runesOf(this.state).filter((r) => r.it.id === this.state.player.inventory.find((x) => x.uid === uid)?.id).reduce((a, r) => a + r.qty, 0);
    if (inReach.length) {
      const best = inReach.map((e) => ({ e, c: foeOdds(e, e.statuses, this.state, spec)?.chance ?? 0 })).sort((a, b) => b.c - a.c)[0]!;
      this.cancelPath();
      this.heldDir = null;
      this.preview = null;
      this.aim = { act: { ...bindAction(uid, spec.name, spec.reach), qty }, target: best.e, runeUid: uid, manual: true, ...(inReach.length === 1 ? { auto: 0.9 } : {}) };
      return { started: true, msg: null };
    }
    const act = { ...bindAction(uid, spec.name, spec.reach), qty };
    if (bindable.length) {
      const e = bindable.map((x) => ({ x, d: reachDist(p.x, p.y, x.x, x.y) })).sort((a, b) => a.d - b.d)[0]!;
      const dirs = ['este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste', 'norte', 'noreste'];
      const dir = dirs[((Math.round(Math.atan2(e.x.y - p.y, e.x.x - p.x) / (Math.PI / 4)) % 8) + 8) % 8]!;
      const n = Math.round(e.d);
      this.floatText(e.x.x, e.x.y - 0.5, '🐾', '#6ff0d8');
      this.preview = act;
      this.previewT = 4;
      if (e.d <= reach + 0.01) return no(`${e.x.def.name} está a ${n} casillas al ${dir}, pero sin línea de visión: rodea el obstáculo.`);
      return no(`${e.x.def.name} está a ${n} casillas al ${dir}, fuera del alcance de la runa (${Math.round(reach)}). Acércate.`);
    }
    if (live.length) {
      const names = [...new Map(live.map((e) => [e.def.name, `${e.def.name} (${whyNot(e.def)})`])).values()].slice(0, 3);
      return no(`Estas criaturas no se pueden vincular: ${names.join(', ')}.`);
    }
    return no('No hay criaturas vinculables a tu alcance. Acércate a una bestia visible.');
  }

  /** Tirada y puesta en escena de una captura desde el mapa. La lógica ya está resuelta al empezar. */
  private startMapCapture(e: Enemy, runeUid: string): void {
    const it = this.state.player.inventory.find((x) => x.uid === runeUid);
    const spec = it ? runeSpec(itemDef(it)) : null;
    if (!it || !spec || !e.def.pet) return;
    e.bindAlert = alertOf(e);
    const sp = Pets.getSpecies(e.def.pet.species);
    const odds = foeOdds(e, e.statuses, this.state, spec)!;
    const out = attemptCapture({ pets: this.state.pets, species: sp, level: e.def.pet.level, shiny: !!e.def.pet.shiny, hpRatio: e.hp / e.maxHp, chance: odds.chance, rng: this.rng, now: Date.now() });
    if (out.success || !spec.keep) removeQty(this.state.player, runeUid, 1);
    const mode = this.captureMode;
    const plan: MapCapPlan = { mode, shakes: out.shakes, success: out.success, chance: out.chance };
    this.cancelPath();
    this.heldDir = null;
    this.preview = null;
    this.inspected = null;
    this.mapCap = {
      enemy: e, rune: spec, plan, tl: mapTimeline(out.shakes, mode), t: 0, out, species: sp.id, speciesName: sp.name, level: e.def.pet.level, shiny: !!e.def.pet.shiny,
      rarity: sp.rarity, type: sp.type, odds, cue: 0, resolved: false, extra: out.success ? 0.9 : 0.5,
    };
    this.msg(`🐾 Lanzas ${spec.name} a ${e.def.name} (${Math.round(out.chance * 100)} %).`, 'info');
    this.events.emit('mapCapStart', {});
  }

  /** Ajuste de la animación de captura (lo pone la aplicación). */
  captureMode: 'completa' | 'corta' | 'sin' = 'completa';

  private updateMapCap(dt: number): void {
    const c = this.mapCap;
    if (!c) return;
    const prev = c.t;
    c.t += dt;
    const a = c.tl.at;
    const cue = (t0: number, id: SfxId, rate?: number): void => { if (prev < t0 && c.t >= t0) this.sfx(id, rate); };
    if (c.plan.mode !== 'sin') {
      if (c.t === dt) this.sfx('cap_lanza', 0.8);
      cue(a.throwT, 'whoosh');
      cue(a.absorb, 'cap_absorbe');
      cue(a.drop, 'cap_tick', 0.7);
      for (let i = 0; i < c.plan.shakes; i++) cue(a.shake + i * (c.tl.shake + c.tl.gap) + c.tl.gap, 'cap_tick', 0.9 + i * 0.18);
    }
    if (!c.resolved && c.t >= a.result) this.resolveMapCap(c);
    if (c.t >= a.total + c.extra) this.finishMapCap();
  }

  /** Aplica el resultado visible: quita a la bestia y da XP si se capturó; si no, anuncia que se escapa. */
  private resolveMapCap(c: MapCap): void {
    c.resolved = true;
    if (c.t < c.tl.at.result) c.t = c.tl.at.result;
    const e = c.enemy;
    if (c.plan.success) {
      this.sfx(c.rarity === 'comun' && !c.shiny ? 'cap_exito' : 'cap_exito_raro');
      this.enemies = this.enemies.filter((x) => x !== e);
      const where = c.out.where!;
      this.msg(
        where === 'lleno' ? `¡Vínculo logrado! Pero la granja está llena: ${c.speciesName} vuelve a la naturaleza.` : where === 'granja' ? `Tu equipo está completo: ${c.speciesName} se queda en la granja de Tobías.` : `¡${c.speciesName} se une a ti!`,
        where === 'lleno' ? 'warn' : 'good',
      );
      void Quests.onBind(this.state, c.species);
      if (where === 'equipo') this.spawnPet();
      this.events.emit('questsChanged', {});
      this.gainXp(Math.round(e.def.xp * 0.5), 'vínculo');
    } else {
      this.sfx('cap_rompe');
      this.msg(`${c.rune.keep ? 'La red se recoge.' : 'La runa se rompe.'} ${e.def.name} se ha escapado.`, 'warn');
    }
    this.events.emit('mapCapResult', { success: c.plan.success });
  }

  /** Un toque durante la cinemática salta al resultado; con el resultado ya ≥ 1,5 s en pantalla, lo cierra. */
  skipMapCap(): void {
    const c = this.mapCap;
    if (!c) return;
    if (c.t < c.tl.at.result) { c.t = c.tl.at.result; this.resolveMapCap(c); return; }
    if (c.t - c.tl.at.result >= 1.5) this.finishMapCap();
  }

  private finishMapCap(): void {
    const c = this.mapCap;
    if (!c) return;
    this.mapCap = null;
    this.events.emit('mapCapEnd', { success: c.plan.success });
    if (c.plan.success) { this.endPlayerTurn(); return; }
    // Fallo: la bestia ya te vio → batalla con iniciativa normal y sin sorpresa.
    this.calmEncounter = true;
    this.startEncounter(c.enemy);
    this.calmEncounter = false;
  }

  /** Confirma «Lanzar»: empieza la batalla con la acción como apertura. */
  castFromMap(): string | null {
    const a = this.aim;
    if (!a) return null;
    const e = a.target;
    const tg = this.actionTargets(a.act);
    if (!e || e.hp <= 0 || !tg.includes(e)) {
      // Sin elegir (o el elegido se ha alejado): lanza al más cercano a tiro.
      if (!tg.length) return this.actionWhy(a.act) ?? 'Nadie a tiro';
      a.target = tg[0]!;
      return this.castFromMap();
    }
    const lack = this.actionResourceWhy(a.act);
    if (lack) return lack;
    if (a.act.bind) {
      // Vincular desde el mapa: cinemática sobre el mapa con la runa elegida (sin entrar antes en batalla).
      const ch = this.bindChoices(e);
      const pick = ch.find((c) => c.uid === a.runeUid) ?? ch.find((c) => c.recommended);
      if (!pick) return 'Ninguna de tus runas llega hasta ahí.';
      this.aim = null;
      this.startMapCapture(e, pick.uid);
      return null;
    }
    this.aim = null;
    return this.castStrike(e, a.act);
  }

  /** Grupo que entra en combate con `first` (los vivos a ≤3 casillas, máx. 4). */
  private encounterGroup(first: Enemy): Enemy[] {
    return this.enemies
      .filter((e) => e === first || (e.hp > 0 && (dist(e.x, e.y, first.x, first.y) <= 3 || (first.groupId !== undefined && e.groupId === first.groupId && dist(e.x, e.y, first.x, first.y) <= 8))))
      .sort((a, b) => dist(a.x, a.y, first.x, first.y) - dist(b.x, b.y, first.x, first.y))
      .slice(0, 4);
  }

  /**
   * v0.36: el hechizo/ataque a distancia SE RESUELVE YA en el mapa con las reglas reales (`Battle.castNow`):
   * daño, crítico, salvación, área, estados y coste una sola vez. Se anima (proyectil, números, destello) y,
   * si queda alguien vivo, la batalla empieza con esa vida ya reducida; si no, es una victoria directa.
   */
  private castStrike(first: Enemy, act: MapAction): string | null {
    if (this.battle || this.pendingBattle || this.isDead) return 'Ahora no.';
    const group = this.encounterGroup(first);
    this.cancelPath();
    this.heldDir = null;
    this.inspected = null;
    const amb = resolveAmbush(this.rng, group, this.stealthCtx(), first);
    const surprise = amb.surprised.length ? { foes: amb.surprised.map((e) => e.uid) } : undefined;
    const radius = actionRadius(this.state, this.cls, act);
    const boons = this.state.rest?.boons.slice();
    const b = new Battle({
      state: this.state, rng: this.rng, enemies: group, petControl: this.petControl, ...(surprise ? { surprise } : {}),
      ...(radius > 0 ? { areaIds: areaMembers(first, group, radius).map((e) => `e${e.uid}`) } : {}),
      ...(this.zone.def.dungeon ? { dungeonId: this.zone.def.dungeon.id } : {}), ...(this.zone.def.generated?.biome ? { biome: this.zone.def.generated.biome } : {}),
    });
    const cast = b.castNow({ kind: act.kind, id: act.id, targetUid: first.uid });
    if (cast.error) {
      if (this.state.rest && boons) this.state.rest.boons = boons;
      return cast.error;
    }
    for (const e of group) e.alerted = true;
    if (amb.surprised.length) this.msg(`🗡 ¡Emboscada! ${amb.surprised.length === group.length ? '' : `Sorprendes a ${amb.surprised.length} de ${group.length}. `}Golpeas primero.`, 'good');
    else this.msg(`${first.def.name} te ha notado: no hay ventaja.`, 'warn');
    this.playCastFx(first, act, cast.events);
    const alive = group.filter((e) => e.hp > 0);
    this.pendingBattle = { enemies: alive, timer: b.ended ? 1.0 : 0.95, ...(surprise ? { surprise } : {}), battle: b };
    if (!b.ended) this.events.emit('battleSoon', {});
    return null;
  }

  /** Proyectil, impacto, números de daño y destello de lo que acaba de ocurrir sobre el mapa. */
  private playCastFx(first: Enemy, act: MapAction, events: Parameters<typeof summarizeCast>[0]): void {
    const sum = summarizeCast(events);
    const color = sum.color ?? ELEMENT_COLOR[act.element];
    const p0 = this.playerPos;
    const byUid = new Map(this.enemies.map((e) => [e.uid, e] as const));
    this.sfx('whoosh');
    const targets = [...new Set([...sum.hits.map((h) => h.uid), ...sum.misses.map((m) => m.uid)])].map((u) => byUid.get(u)).filter((e): e is Enemy => !!e);
    if (!targets.includes(first)) targets.unshift(first);
    const meleeish = reachDist(p0.x, p0.y, first.x, first.y) <= MELEE_REACH && act.kind === 'attack';
    targets.forEach((e, i) => {
      const d0 = -0.08 * i;
      if (!meleeish) this.fx.push({ kind: 'bolt', fx: p0.x, fy: p0.y, tx: e.x, ty: e.y, color, t: d0, life: 0.4 });
      this.fx.push({ kind: 'burst', x: e.x, y: e.y, radius: 1.3, color, t: d0 - 0.3, life: 0.5 });
    });
    const imp: Record<Element, SfxId> = { fuego: 'imp_fuego', hielo: 'imp_hielo', rayo: 'imp_rayo', veneno: 'imp_veneno', sagrado: 'imp_sagrado', arcano: 'imp_sombra', neutro: 'imp_tajo', vinculo: 'golpe' };
    let n = 0;
    for (const h of sum.hits) {
      const e = byUid.get(h.uid);
      if (!e) continue;
      const tag = h.tag === 'resiste' ? ' (resiste)' : h.tag === 'vulnerable' ? ' (¡débil!)' : h.tag === 'mitad' ? ' (mitad)' : '';
      const col = h.crit ? '#ffd24a' : h.tag === 'vulnerable' ? '#ff9a4a' : h.tag === 'resiste' ? '#9fb0c0' : '#ff6a5a';
      this.fx.push({ kind: 'text', x: e.x, y: e.y - 0.4 - 0.1 * n, text: `${h.crit ? '¡' : ''}-${h.amount}${h.crit ? '!' : ''}${tag}`, color: col, t: -0.35 - 0.08 * n, life: 1.0, size: h.crit ? 12 : 10 });
      e.flashT = 1;
      e.hurtT = 4.5;
      e.bumpT = Math.max(e.bumpT, 0.4);
      e.bumpDx = Math.sign(e.x - p0.x) * 0.3; e.bumpDy = Math.sign(e.y - p0.y) * 0.3;
      n++;
    }
    for (const m of sum.misses) { const e = byUid.get(m.uid); if (e) this.fx.push({ kind: 'text', x: e.x, y: e.y - 0.4, text: m.text, color: '#c8c8c8', t: -0.35, life: 0.9, size: 9 }); }
    const crit = sum.hits.some((h) => h.crit);
    if (sum.hits.length) this.sfx(crit ? 'critico' : imp[act.element]); else this.sfx('fallo');
    if (sum.hits.some((h) => h.killed)) this.sfx('muerte');
  }

  /** Victoria directa: el golpe de mapa ha acabado con todo el grupo (sin escena de batalla). */
  private finishStrikeWin(b: Battle): void {
    const surprised = !!this.pendingBattle?.surprise?.foes?.length;
    this.pendingBattle = null;
    this.battle = b;
    const res = this.finishBattle();
    if (!res) return;
    const xp = this.battleXp(res);
    if (surprised && xp > 0) this.gainXp(Math.max(1, Math.round(xp * 0.25)), 'emboscada');
    this.events.emit('strikeWon', { result: res, xp });
    this.msg(`¡Victoria! +${xp} XP${res.gold ? ` · +${res.gold} ●` : ''}`, 'good');
    this.sfx('victoria');
  }

  /** Cuánto «llega» el alcance a una casilla (0..1): línea de visión desde ti y niebla de exploración. */
  rangeVis(tx: number, ty: number): number {
    if (!this.zone.inBounds(tx, ty) || this.blocksSight(tx, ty)) return 0;
    const fog = this.isVisible(tx, ty) ? 1 : this.isExplored(tx, ty) ? 0.35 : 0;
    const p = this.playerPos;
    return fog * (this.los(p, { x: tx, y: ty }) ? 1 : 0.08);
  }

  /** Datos para dibujar el alcance (anillo) y los enemigos a tiro; null si no hay nada que mostrar. */
  rangeView(): { x: number; y: number; reach: number; element: Element; color: string; targets: Enemy[]; blocked: ReachEntry<Enemy>[]; selected: Enemy | null; aiming: boolean } | null {
    if (this.battle || this.pendingBattle || this.isDead) return null;
    const act = this.aim?.act ?? this.preview;
    if (!act) return null;
    const rep = this.actionReport(act);
    const targets = rep.filter((r) => r.ok).map((r) => r.e);
    const runeReach = this.aim?.act.bind && this.aim.runeUid ? this.runeAt(this.aim.runeUid)?.reach : undefined;
    const reach = runeReach ?? act.reach;
    return { x: this.view.rx, y: this.view.ry, reach, element: act.element, color: ELEMENT_COLOR[act.element], targets, blocked: rep.filter((r) => !r.ok && r.why !== 'alcance' || !r.ok && r.dist <= act.reach + 2.5), selected: this.aim?.target ?? null, aiming: !!this.aim };
  }

  /** Datos de la ficha rápida de un enemigo. */
  enemyBrief(e: Enemy): { name: string; level: number; family: string; count: number; threat: 'baja' | 'media' | 'alta' | 'mortal'; state: string; bond: CaptureInfo } {
    const count = this.enemies.filter((o) => o.hp > 0 && (o === e || dist(o.x, o.y, e.x, e.y) <= 3)).length;
    const st = alertOf(e);
    const stateName = { dormido: 'Dormido', patrulla: 'Patrullando', alerta: 'En alerta', persecucion: 'Te ha visto' }[st];
    const tag = [e.tier ? TIERS[e.tier].icon + ' ' + TIERS[e.tier].label : '', e.affix ? AFFIXES[e.affix].icon + ' ' + AFFIXES[e.affix].name : '', e.kind && e.kind !== 'manada' ? KIND_INFO[e.kind].icon + ' ' + KIND_INFO[e.kind].label : ''].filter(Boolean).join(' · ');
    return { name: e.def.name, level: e.def.level, family: e.def.family, count, threat: threatOf(e.def.level + (e.tier === 'minijefe' ? 3 : e.tier === 'elite' ? 1 : 0), this.state.player.level, count), state: tag ? `${stateName} · ${tag}` : stateName, bond: captureInfo(e, this.state) };
  }

  /** El compañero caído se recupera solo fuera de batalla. */
  private allyRecover(): void {
    const party = this.state.party;
    if (this.ally && party.down) {
      party.down = false;
      party.hp = Math.max(1, Math.round(this.allyStats().maxHp * 0.3));
      this.msg(`${this.companionDef?.name ?? 'Tu compañero'} se levanta tambaleándose.`, 'info');
    }
  }

  /** Compañero y mascota te siguen por el mapa. */
  private follow(u: Ally | PetUnit, target: Point = this.playerPos, keep = 2): void {
    const p = target;
    const pp = this.playerPos;
    const dp = dist(u.x, u.y, p.x, p.y);
    if (dp <= keep) return;
    for (let i = 0; i < (dp > 5 ? 2 : 1); i++) {
      const path = findPath(
        this.zone.width, this.zone.height, u, p,
        (x, y) => this.zone.isWalkable(x, y) && !this.enemyAt(x, y) && !this.npcAt(x, y) && !(x === p.x && y === p.y) && !(x === pp.x && y === pp.y) && !this.zone.exitAt(x, y) && !(this.ally !== u && this.allyAt(x, y)) && !(this.petAt(x, y) && this.petAt(x, y) !== u) && !(this.escort !== u && this.escortAt(x, y)),
        { allowGoalBlocked: true, maxNodes: 800 },
      );
      const next = path?.[0];
      if (!next || (next.x === p.x && next.y === p.y) || (next.x === pp.x && next.y === pp.y)) return;
      if (next.x !== u.x) u.facing = next.x > u.x ? 'right' : 'left';
      u.x = next.x;
      u.y = next.y;
      pushStep(u, next);
    }
  }

  /** Paso aleatorio de un enemigo (si la casilla está libre). */
  private stepEnemy(e: Enemy, to: Point): boolean {
    if (to.x === e.x && to.y === e.y) return false;
    if (!this.freeForEnemy(to.x, to.y) || this.zone.exitAt(to.x, to.y)) return false;
    if (to.x !== e.x) e.facing = to.x > e.x ? 'right' : 'left';
    e.dir = Math.atan2(to.y - e.y, to.x - e.x);
    e.x = to.x;
    e.y = to.y;
    pushStep(e, to);
    return true;
  }

  /** Comienzo del turno del jugador en el mapa: regeneración y encuentros. */
  private startPlayerTurn(): void {
    if (this.phase === 'dead') return;
    this.phase = 'player';
    // v0.37.7: sin regeneración pasiva de PV: te curas con pociones, curación, descansos, posada o al subir de nivel.
    // Los enemigos heridos que no te persiguen se recuperan despacio (v0.36).
    if (this.state.turn % 3 === 0) for (const e of this.enemies) if (e.hp > 0 && e.hp < e.maxHp && alertOf(e) !== 'persecucion') e.hp = Math.min(e.maxHp, e.hp + Math.max(1, Math.round(e.maxHp * 0.04)));
    this.maybeSpawnEncounter();
    this.noteTargets();
    this.noticeWild();
    this.scanTraps();
  }

  // ============================================================ batalla (entrada y salida)
  /** Un enemigo te ha visto (o lo has embestido): se prepara la batalla con su grupo. */
  startEncounter(first: Enemy, by: 'enemy' | 'player' = 'enemy'): void {
    if (this.battle || this.pendingBattle || this.isDead) return;
    const group = this.encounterGroup(first);
    this.cancelPath();
    this.heldDir = null;
    this.inspected = null;
    let surprise: { foes?: number[]; party?: boolean } | undefined;
    let timer = 0.55;
    if (by === 'player') {
      // Emboscada: Sigilo contra la Percepción pasiva de cada uno (grupo mixto).
      const r = resolveAmbush(this.rng, group, this.stealthCtx(), first);
      for (const e of group) e.alerted = true;
      if (r.surprised.length) {
        surprise = { foes: r.surprised.map((e) => e.uid) };
        this.msg(`🗡 ¡Emboscada! ${r.surprised.length === group.length ? '' : `Sorprendes a ${r.surprised.length} de ${group.length}. `}Atacas primero.`, 'good');
      } else this.msg(`${first.def.name} te ha notado: no hay ventaja.`, 'warn');
      this.floatText(first.x, first.y - 0.5, r.surprised.length ? '⚔' : '!', r.surprised.length ? '#f0d060' : '#ff5040');
      timer = 0.25;
    } else if (this.calmEncounter) {
      // La bestia se ha escapado de la runa: ya te vio, iniciativa normal y sin sorpresa para nadie.
      this.calmEncounter = false;
      for (const e of group) { e.alerted = true; e.alert = 'persecucion'; }
      timer = 0.8;
      this.floatText(first.x, first.y - 0.5, '!', '#ff5040');
    } else {
      const ambushed = this.forceSurprise || partySurprised(this.rng, { playerLevel: this.state.player.level, classId: this.state.player.classId, enemyLevel: first.def.level, enemyVisible: this.isVisible(first.x, first.y) });
      for (const e of group) e.alerted = true;
      this.forceSurprise = false;
      if (ambushed) surprise = { party: true };
      this.floatText(first.x, first.y - 0.5, '!', '#ff5040');
      this.msg(ambushed ? `¡${first.def.name} te sorprende!` : `¡${first.def.name} te ha visto!`, 'warn');
    }
    this.pendingBattle = { enemies: group, timer, ...(surprise ? { surprise } : {}) };
    this.events.emit('battleSoon', {});
  }

  /** Crea la batalla (la escena de la interfaz la reproduce). */
  beginBattle(enemies: Enemy[], surprise = this.pendingBattle?.surprise): Battle {
    const prepared = this.pendingBattle?.battle;
    this.pendingBattle = null;
    this.aim = null;
    this.preview = null;
    const party = this.state.party;
    if (this.ally && party.down) this.msg(`${this.companionDef?.name ?? 'Tu compañero'} está caído y no lucha.`, 'warn');
    const b = prepared ?? new Battle({ state: this.state, rng: this.rng, enemies, petControl: this.petControl, ...(surprise ? { surprise } : {}), ...(this.zone.def.dungeon ? { dungeonId: this.zone.def.dungeon.id } : {}), ...(this.zone.def.generated?.biome ? { biome: this.zone.def.generated.biome } : {}) });
    b.petOrders = { ...this.petOrders };
    this.petOrders = {};
    this.battle = b;
    this.cancelPath();
    this.heldDir = null;
    this.events.emit('battleStart', { battle: b });
    return b;
  }

  /** XP que recibirá el jugador por una batalla (el compañero y la mascota se llevan parte del mérito). */
  battleXp(res: BattleResult): number {
    const petOn = Pets.fighters(this.state.pets).length > 0;
    const share = (this.state.party?.active ? 0.85 : 1) * (petOn ? 0.9 : 1);
    const bonus = encounterXpBonus(res.kills.length, res.kills.some((k) => k.def.boss));
    return res.xp > 0 ? Math.max(1, Math.round(res.xp * share * bonus)) : 0;
  }

  /** Habilidad de clase fuera de batalla: sólo las curativas tienen sentido en el mapa. */
  useMapSkill(skillId: string): string | null {
    if (!this.canAct) return 'Ahora no.';
    const sk = this.cls.skills.find((x) => x.id === skillId);
    if (!sk) return 'No conoces esa habilidad.';
    const p = this.state.player;
    if (sk.unlockLevel > p.level) return `Se desbloquea a nivel ${sk.unlockLevel}.`;
    const heal = sk.effects.find((e) => e.type === 'heal');
    if (!heal || heal.type !== 'heal') return `${sk.name}: sólo se usa en batalla.`;
    if (p.hp >= p.maxHp) return 'Ya tienes la vida completa.';
    p.res ??= fullRes(this.cls, p.level);
    const paid = pay(p.res, sk);
    if (!paid.ok) return paid.reason;
    const amount = Math.round(castBoost(sk, paid.extra ?? 0, p.level) * Math.max(1, roll(this.rng, heal.dice).total + (heal.stat ? abilityModifier(this.derived.stats[heal.stat]) : 0) + (heal.perLevel ?? 0) * p.level));
    const before = p.hp;
    p.hp = Math.min(p.maxHp, p.hp + amount);
    this.floatText(this.playerPos.x, this.playerPos.y, `+${p.hp - before}`, '#60e070');
    this.msg(`${sk.name}: recuperas ${p.hp - before} PV.`, 'good');
    this.endPlayerTurn();
    return null;
  }

  /** Aplica el resultado de la batalla a la partida (XP, mascota, mapa, muerte). */
  finishBattle(): BattleResult | null {
    const b = this.battle;
    if (!b || !b.ended) return null;
    const res = b.result;
    this.battle = null;
    this.state.turn++;
    const party = this.state.party;
    // Los enemigos vencidos o vinculados desaparecen del mapa.
    this.enemies = this.enemies.filter((e) => !res.removed.includes(e));
    for (const e of this.enemies) { e.alerted = false; e.alert = 'patrulla'; }
    // El compañero caído se levanta al acabar.
    if (party.active && party.down && res.outcome !== 'defeat') {
      party.down = false;
      party.hp = Math.max(1, Math.round(this.allyStats().maxHp * 0.3));
    }
    if (res.boundTeamPet) this.spawnPet();
    for (const pi of this.petTeam) if (Pets.isKO(pi) && b.combatants.some((c) => c.pet === pi)) this.msg(`💤 ${Pets.petName(pi)} está herida: cúrala para que vuelva a combatir.`, 'warn');
    if (this.state.escort && (res.escortDied || this.state.escort.hp <= 0)) this.escortFailed('ha caído en el combate');
    else if (this.state.escort && res.outcome === 'defeat') this.escortFailed('se ha quedado sin protección');
    if (res.outcome === 'fled') {
      this.fled = true;
      this.immunity = FLEE_IMMUNITY;
      this.msg('¡Logras escapar! Tus enemigos te pierden el rastro.', 'good');
    } else if (res.outcome === 'defeat') {
      this.phase = 'dead';
      this.msg('Has caído...', 'warn');
      this.sfx('muerte');
      this.events.emit('playerDied', { cause: b.foes()[0]?.name ?? 'el combate' });
    } else {
      this.fled = false;
      this.givePetXpSplit(res);
      if (res.left?.length) {
        this.dropLoot(this.playerPos.x, this.playerPos.y, res.left, 0);
        this.msg(`🎒 Mochila llena: dejas en el suelo ${res.left.map((x) => `${itemDef(x).name}${x.qty > 1 ? ` ×${x.qty}` : ''}`).join(', ')}. Haz sitio y vuelve a pisar la casilla (o abre la Mochila).`, 'warn');
        this.events.emit('bagFull', { items: res.left });
      }
      const dz = this.zone.def.dungeon;
      if (this.zone.def.generated && res.kills.some((k) => k.def.boss)) {
        this.state.flags[`gz_clear_${this.zone.id}`] = true;
        this.msg('El jefe ha caído. Esta guarida queda en calma.', 'info');
      }
      if (dz && res.kills.some((k) => k.def.boss)) {
        progressOf(this.state.world, dz.id).cleared = true;
        this.msg('El pasadizo a la superficie se abre. Si vuelves a entrar desde fuera, la mazmorra será distinta.', 'info');
      }
      this.events.emit('questsChanged', {});
      const xp = this.battleXp(res);
      if (xp > 0) this.gainXp(xp, 'combate');
      if (res.kills.length) this.companionSay('mata', 0.4);
      if (res.kills.some((k) => k.def.boss)) this.companionSay('victoria');
    }
    this.events.emit('battleEnd', { result: res });
    return res;
  }

  // ==================================================================== zonas
  useExit(exit: ZoneExit): void {
    if (exit.requiresFlag && !this.state.flags[exit.requiresFlag]) {
      this.cancelPath();
      this.heldDir = null;
      this.msg(exit.lockedText ?? 'Está cerrado.', 'warn');
      return;
    }
    const ref = parseDungeonZone(exit.to);
    if (ref) {
      const d = ref.dungeon;
      if (d.requiresFlag && !this.state.flags[d.requiresFlag]) {
        this.cancelPath();
        this.heldDir = null;
        this.msg(d.lockedText ?? `${d.name}: la entrada está sellada.`, 'warn');
        return;
      }
      // Entrar desde la superficie en una mazmorra ya completada: ¡una nueva!
      if (ref.floor === 1 && this.zone.def.dungeon?.id !== d.id) {
        const prog = progressOf(this.state.world, d.id);
        if (prog.cleared) {
          prog.run++;
          prog.cleared = false;
          this.msg(`${d.name} ha cambiado desde tu última visita... Nuevos pasadizos, nuevos peligros.`, 'warn');
        }
      }
    }
    const def = ensureZone(exit.to, this.state.player.level) ?? getZoneDef(exit.to);
    if (!def) {
      this.cancelPath();
      this.heldDir = null;
      this.msg(`${exit.label ?? 'Este camino'}: está bloqueado por ahora.`, 'warn');
      return;
    }
    if (this.inCombat) this.msg('Escapas de tus perseguidores.', 'good');
    this.enterZone(def.id, exit.arrive, this.zone.exitFraction(exit.digit, exit.x, exit.y));
  }

  /** ¿Se puede viajar rápido a `to` (zona visitada)? Ruta, coste y motivo si no. */
  fastTravelCheck(to: string): TravelCheck {
    return checkFastTravel({
      seed: activeSeed(), visited: this.state.visitedZones, here: this.zone.id, kind: this.zone.def.kind,
      inBattle: !!this.battle || !!this.pendingBattle, inCombat: this.inCombat, dead: this.isDead, gold: this.state.player.gold, to,
    });
  }

  /**
   * VIAJE RÁPIDO (v0.17): a una zona ya visitada. Cuesta oro y tiempo según la ruta (gratis entre aldeas,
   * pueblos y ciudades); llegas al punto seguro de la zona con compañero, mascota y escolta.
   */
  fastTravel(to: string): TravelCheck {
    const chk = this.fastTravelCheck(to);
    if (!chk.ok || !chk.cost) {
      if (chk.reason) this.msg(chk.reason, 'warn');
      return chk;
    }
    const dest = baseZoneId(to);
    const def = ensureZone(dest, this.state.player.level) ?? getZoneDef(dest);
    if (!def) return { ok: false, reason: 'Ese camino está bloqueado por ahora.' };
    this.state.player.gold -= chk.cost.gold;
    this.state.turn += chk.cost.turns;
    this.enterZone(def.id, null);
    this.msg(`Viaje rápido a ${def.name}${chk.cost.gold ? ` (−${chk.cost.gold} 🪙)` : ''}.`, 'info');
    return chk;
  }

  enterZone(zoneId: string, arrive: string | null, frac?: number): void {
    const def = getZoneDef(zoneId);
    if (!def) return;
    this.syncExplored();
    if (this.zone) (this.state.world.left ??= {})[this.zone.id] = this.state.turn;
    this.zone = buildZone(def);
    const p = arrive ? this.zone.arrivalPoint(arrive, frac) : (this.zone.spawn ?? this.zone.arrivalPoint('1'));
    this.state.player.pos = { zone: this.zone.id, x: p.x, y: p.y };
    const v = this.view;
    v.rx = p.x;
    v.ry = p.y;
    v.from = { ...p };
    v.to = { ...p };
    v.stepT = -1;
    this.cancelPath();
    this.heldDir = null;
    this.phase = 'player';
    this.pendingBattle = null;
    this.populateZone();
    this.spawnAlly();
    this.spawnPet();
    this.spawnEscort();
    this.markExplored();
    const dz = this.zone.def.dungeon;
    if (dz) {
      const prog = progressOf(this.state.world, dz.id);
      const depth = dz.floor === 'jefe' ? 99 : dz.floor;
      prog.deepest = Math.max(prog.deepest, depth);
      if (dz.floor === 'jefe' && !prog.cleared) {
        this.msg('Sientes una presencia poderosa. Prepárate.', 'warn');
        this.companionSay('jefe');
      } else if (dz.floor === 1) this.companionSay('mazmorra', 0.7);
    }
    const firstVisit = !this.state.visitedZones.includes(this.zone.id);
    if (firstVisit) this.state.visitedZones.push(this.zone.id);
    if (firstVisit && this.zone.def.generated) {
      const fresh = assignQuests(this.zone.id, this.state.player.level);
      if (fresh.length) this.msg(`${fresh.length === 1 ? 'Hay una misión' : `Hay ${fresh.length} misiones`} disponible${fresh.length === 1 ? '' : 's'} aquí.`, 'info');
    }
    this.events.emit('zoneChanged', { zone: this.zone, firstVisit });
    this.escortArrive();
    this.travelEvent();
    this.travelDialog();
    void Quests.onVisit(this.state, this.zone.id);
    this.events.emit('questsChanged', {});
    if (firstVisit && (this.zone.def.kind === 'wild' || this.zone.def.kind === 'dungeon')) {
      this.gainXp(this.zone.def.discoverXp ?? 20 * this.zone.def.level, `descubres ${this.zone.def.name}`);
    }
  }

  /**
   * EVENTOS AL VIAJAR (v0.14): un diálogo con elecciones y tiradas (data/events). Ocurre al llegar a una zona
   * salvaje generada; el nivel de la zona escala las CD y las recompensas. `id` fuerza un evento (pruebas).
   */
  travelDialog(id?: string): NpcDef | null {
    const z = this.zone.def;
    if (!id && (z.kind !== 'wild' || !z.generated || z.dungeon || z.generated.place === 'campamento' || this.battle || this.pendingBattle)) return null;
    const rng = new Rng(hashString(`${this.state.seed}:tev:${z.id}:${this.state.turn}`));
    if (!id && !rng.chance(TRAVEL_EVENT_CHANCE)) return null;
    const def = id ? TRAVEL_EVENTS.get(id) : pickEvent(rng, z.generated?.biome, z.level);
    if (!def) return null;
    const npc = instantiateEvent(def, z.level);
    this.msg(`${def.icon} ${def.name}`, 'info');
    this.events.emit('npcTalk', { npc });
    return npc;
  }

  /** Un viajero pide escolta: se crea y acepta una misión hasta el asentamiento más cercano. */
  private startEventEscort(): void {
    if (this.state.escort) {
      this.msg('Ya escoltas a alguien: no puedes con otro más.', 'warn');
      return;
    }
    const q = createEscortQuest(this.state.seed, this.zone.id, this.state.turn, Math.max(1, this.zone.def.level), this.state.player.level);
    if (!q) {
      this.msg('No hay ningún asentamiento a su alcance. Se despide con gratitud.', 'info');
      return;
    }
    const err = this.acceptQuest(q.id);
    if (err) this.msg(err, 'warn');
  }

  /**
   * EVENTOS AL VIAJAR (v0.10): al llegar a una zona salvaje generada hay un 22 % de que pase algo:
   * una bolsa olvidada, un manantial, hierbas junto al camino o una emboscada.
   */
  travelEvent(force?: 'bolsa' | 'manantial' | 'hierbas' | 'emboscada'): string | null {
    const z = this.zone.def;
    if (!force && (z.kind !== 'wild' || !z.generated || z.dungeon || z.generated.place === 'campamento')) return null;
    const rng = new Rng(hashString(`${this.state.seed}:ev:${z.id}:${this.state.turn}`));
    if (!force && !rng.chance(0.22)) return null;
    const kind = force ?? (['bolsa', 'manantial', 'hierbas', 'emboscada'] as const)[rng.int(0, 3)]!;
    const spot = this.freeSpotNear(this.playerPos, 3);
    const p = this.state.player;
    switch (kind) {
      case 'bolsa':
        if (!spot) return null;
        this.dropLoot(spot.x, spot.y, [], rng.int(5, 12) * Math.max(1, z.level));
        this.msg('💰 Junto al camino hay una bolsa olvidada.', 'good');
        break;
      case 'hierbas': {
        if (!spot) return null;
        this.dropLoot(spot.x, spot.y, [createItem('pocion_curacion', 'comun', rng, { qty: 1, level: p.level })], 0);
        this.msg('🌿 Entre la maleza encuentras un frasco abandonado.', 'good');
        break;
      }
      case 'manantial': {
        const heal = Math.max(1, Math.round(p.maxHp * 0.3));
        p.hp = Math.min(p.maxHp, p.hp + heal);
        this.floatText(this.playerPos.x, this.playerPos.y, `+${heal}`, '#60e070');
        this.msg('⛲ Un manantial de aguas claras te reconforta.', 'good');
        break;
      }
      case 'emboscada': {
        const g = this.spawnGroup();
        if (!g.length) return null;
        for (const e of g) e.alerted = true;
        this.msg('⚠ ¡Emboscada! Algo se mueve entre la maleza.', 'warn');
        break;
      }
    }
    return kind;
  }

  // =============================================================== encuentros
  /** Coloca los grupos iniciales de la zona (los enemigos no se guardan). */
  private populateZone(): void {
    this.npcs = npcsInZone(this.zone.id, this.state.flags);
    this.pendingTalk = null;
    this.enemies = [];
    this.ground = [];
    this.fx = [];
    this.detectedTraps.clear();
    this.checkedTraps = new Set();
    this.mineHits.clear();
    this.pendingFeature = null;
    // Vetas: agotadas = se pueden pisar; fuera de mazmorras vuelven a crecer.
    for (const f of this.zone.def.features ?? []) {
      if (f.kind === 'mineral') this.zone.setBlocked(f.x, f.y, !this.featureUsed(f));
    }
    const boss = this.zone.def.bossSpawn;
    const dz = this.zone.def.dungeon;
    if (boss && !(dz && progressOf(this.state.world, dz.id).cleared) && !this.state.flags[`gz_clear_${this.zone.id}`]) {
      this.spawnEnemy(boss.enemy, boss.x, boss.y, boss.level);
      for (const g of boss.guards ?? []) this.spawnEnemy(g.enemy, g.x, g.y);
    }
    const enc = this.zone.def.encounters;
    this.seenTargets.clear();
    this.lastHuntTick = this.state.turn;
    if (!enc) return;
    // v0.35: ritmos por área, reaparición por ausencia y objetivos de misión garantizados.
    const left = this.state.world.left?.[this.zone.id];
    const plan = this.huntPlan();
    const rates = encounterRates(enc, this.zone.width * this.zone.height, { plan, alive: 0 });
    const entry = entryPlan({ initial: rates.initial, maxActive: rates.maxActive, absent: left == null ? null : Math.max(0, this.state.turn - left), plan });
    for (let i = 0; i < entry.regular && this.enemies.length < rates.maxActive; i++) this.spawnGroup();
    for (let i = 0; i < entry.guaranteed * 2 && this.huntAlive() < entry.guaranteed; i++) this.spawnGroup({ hunt: true, near: i === 0 });
    // Siempre hay al menos una criatura salvaje si la zona es su hábitat.
    const wild = this.wildHere(this.zone.def.dungeon?.id ?? this.zone.id);
    if (wild.length && !this.enemies.some((e) => e.def.pet)) this.spawnWildPet(this.pickWild(wild));
    if (wild.length > 1 && this.rng.chance(0.5)) this.spawnWildPet(this.pickWild(wild));
  }

  private pickWild(ids: string[]): string {
    const night = this.zone.def.kind === 'dungeon' ? 0.8 : nightAmount(this.state.turn);
    return pickWildSpecies(ids, this.rng, night);
  }

  private maybeSpawnEncounter(): void {
    const enc = this.zone.def.encounters;
    if (!enc) return;
    const plan = this.huntPlan();
    const alive = this.huntAlive();
    const r = encounterRates(enc, this.zone.width * this.zone.height, { plan, alive });
    const lacking = huntLacking(plan, alive);
    // Reaparición por tiempo: cada pocos turnos con la zona cargada, si faltan objetivos.
    if (lacking && huntTickDue(this.state.turn - this.lastHuntTick) && this.enemies.length < r.maxActive) {
      this.lastHuntTick = this.state.turn;
      this.spawnGroup({ hunt: true, respawn: true });
      return;
    }
    if (this.enemies.length >= r.maxActive) return;
    if (this.rng.chance(r.perStepChance)) this.spawnGroup({ respawn: true, hunt: lacking && this.rng.chance(0.7) });
  }

  private huntCache: { key: string; plan: HuntPlan } | null = null;
  private lastHuntTick = 0;
  private readonly seenTargets = new Set<number>();

  /** Plan de caza de la zona actual (misiones activas cuyo objetivo está aquí); cacheado por turno y progreso. */
  huntPlan(): HuntPlan {
    const enc = this.zone.def.encounters;
    if (!enc) return EMPTY_PLAN;
    let sig = '';
    for (const [id, q] of Object.entries(this.state.quests)) if (q.status === 'activa') sig += `${id}:${q.progress.join(',')};`;
    const key = `${this.zone.id}|${this.state.turn}|${this.state.player.inventory.length}|${sig}`;
    if (this.huntCache?.key === key) return this.huntCache.plan;
    const wants = sig ? activeWants(this.state, (q) => questGoalZone(this.state, q)) : [];
    const plan = wants.length ? huntPlanFor(wants, this.zone.id, enc.groups, this.zone.def.level) : EMPTY_PLAN;
    this.huntCache = { key, plan };
    return plan;
  }

  /** Enemigos buscados por misiones que están vivos en el mapa. */
  huntAlive(): number {
    const plan = this.huntPlan();
    return plan.match.size ? this.enemies.filter((e) => plan.match.has(e.def.id)).length : 0;
  }

  /** Estado de caza para la UI: bajas pendientes, vivos y conocidos (ya vistos). */
  huntInfo(): { remaining: number; alive: number; seen: Enemy[]; hint: string | null } {
    const plan = this.huntPlan();
    const alive = this.huntAlive();
    const seen = plan.match.size ? this.enemies.filter((e) => plan.match.has(e.def.id) && this.seenTargets.has(e.uid)) : [];
    return { remaining: plan.remaining, alive, seen, hint: huntStatus(plan, alive) };
  }

  /** Marca los objetivos que el jugador ha visto (para el minimapa). */
  private noteTargets(): void {
    const plan = this.huntPlan();
    if (!plan.match.size) return;
    for (const e of this.enemies) if (plan.match.has(e.def.id) && this.isVisible(e.x, e.y)) this.seenTargets.add(e.uid);
  }

  /** Sesgo de spawn por misiones activas en esta zona (y vecinas): ver quests/hunt.ts. */
  huntBias(): Map<string, number> {
    const wants = activeWants(this.state, (q) => questGoalZone(this.state, q));
    if (!wants.length) return new Map();
    return huntBiasFor(wants, this.zone.id, (id) => { try { return plannedNeighbors(activeSeed(), id); } catch { return []; } });
  }

  /** Crea un grupo aleatorio lejos del jugador y fuera de su vista si es posible. */
  spawnGroup(opts: { hunt?: boolean; respawn?: boolean; near?: boolean } = {}): Enemy[] {
    const enc = this.zone.def.encounters;
    if (!enc) return [];
    const plan = this.huntPlan();
    const groups = groupsWithHunt(enc.groups, plan);
    if (groups.length === 0) return [];
    // A veces, en lugar de un grupo, aparece una criatura salvaje vinculable.
    const habitat = this.zone.def.dungeon?.id ?? this.zone.id;
    const wild = this.wildHere(habitat);
    if (!opts.hunt && wild.length && this.enemies.filter((e) => e.def.pet).length < WILD_PET_MAX && this.rng.chance(WILD_PET_CHANCE)) {
      const w = this.spawnWildPet(this.pickWild(wild));
      if (w) return [w];
    }
    const bias = this.huntBias();
    // Con `hunt`, el grupo es siempre de un objetivo de misión (por peso de bajas pendientes).
    const pool = opts.hunt && plan.targets.length ? groups.filter((x) => plan.targets.some((t) => t.enemy === x.enemy)) : groups;
    const use = pool.length ? pool : groups;
    // v0.37.5: grupos con sentido (patrulla, campamento, guarida, élite...) salvo cuando se busca un objetivo de misión.
    const gz = this.zone.def.generated;
    const zoneLvl = gz ? Math.min(25, Math.max(1, this.zone.def.level)) : Math.min(20, Math.max(1, this.state.player.level));
    const hp = this.state.player;
    const planned = opts.hunt ? null : planGroup({
      pool: use.map((x) => ({ ...x, weight: biasedWeight(x.weight, x.enemy, bias) })), getDef: getEnemy, level: zoneLvl,
      night: this.zone.def.kind === 'dungeon' ? 0.8 : nightAmount(this.state.turn), underground: this.zone.def.kind === 'dungeon',
      hpFrac: hp.hp / Math.max(1, hp.maxHp), respawn: !!opts.respawn, minijefeAlive: this.enemies.some((e) => e.tier === 'minijefe'),
      ...(getActiveWeather() ? { weather: String(getActiveWeather()) } : {}),
    }, this.rng);
    const g = planned ? null : this.rng.weighted(use, (x) => biasedWeight(x.weight, x.enemy, bias));
    const def = g ? getEnemy(g.enemy) : getEnemy(planned!.members[0]!.enemy);
    if (!def) {
      console.warn(`[encuentros] enemigo desconocido: ${g?.enemy ?? planned?.members[0]?.enemy}`);
      return [];
    }
    // Reaparición: más cerca (mín. 5); en zonas grandes, a 8-20 casillas y fuera de la vista.
    const minD = opts.respawn ? Math.min(enc.minDistance ?? 7, RESPAWN_MIN_DIST) : enc.minDistance ?? 7;
    const big = areaScale(this.zone.width * this.zone.height) > 1.25;
    const p = this.playerPos;
    let spot: Point | null = null;
    const ambushNear = !!planned?.ambush;
    for (let i = 0; i < 60 && !spot; i++) {
      const near = (opts.respawn || opts.near || ambushNear) && (big || ambushNear) && i < 30;
      let x = this.rng.int(0, this.zone.width - 1);
      let y = this.rng.int(0, this.zone.height - 1);
      if (near) {
        const a = this.rng.next() * Math.PI * 2;
        const r = ambushNear ? 5 + this.rng.next() * 2 : NEAR_MIN + this.rng.next() * (NEAR_MAX - NEAR_MIN);
        x = Math.round(p.x + Math.cos(a) * r);
        y = Math.round(p.y + Math.sin(a) * r);
        if (x < 0 || y < 0 || x >= this.zone.width || y >= this.zone.height) continue;
      }
      if (!this.freeForEnemy(x, y) || dist(x, y, p.x, p.y) < (ambushNear ? 4 : minD) || this.zone.exitAt(x, y)) continue;
      if (i < 40 && !ambushNear && this.los(p, { x, y })) continue;
      spot = { x, y };
    }
    if (!spot) return [];
    const members: Array<{ def: EnemyDef; m: PlannedMember | null }> = planned
      ? planned.members.map((m) => ({ def: getEnemy(m.enemy)!, m }))
      : Array.from({ length: this.rng.int(g!.min ?? 1, g!.max ?? 1) }, () => ({ def, m: null }));
    const out: Enemy[] = [];
    const gid = ++this.groupSeq;
    const campCenter = planned?.camp ? this.decorateCamp(spot) : null;
    for (let i = 0; i < members.length; i++) {
      const pos = i === 0 && !campCenter ? spot : this.freeSpotNear(campCenter ?? spot, campCenter ? 3 : 2);
      if (!pos) break;
      const { def: d0, m } = members[i]!;
      // Zonas generadas: nivel fijado al descubrirlas; el resto, nivel del jugador ±1.
      const lvl = gz ? zoneLvl : Math.min(20, Math.max(1, this.state.player.level + this.rng.int(-1, 1)));
      let sc = scaleEnemyDef(d0, lvl);
      if (m) sc = applyTier(sc.def, sc.hpMul, m);
      const e = createEnemy(sc.def, pos.x, pos.y, this.rng, sc.hpMul);
      if (m) {
        e.role = m.role; e.groupId = gid; e.kind = planned!.kind;
        if (m.tier) e.tier = m.tier;
        if (m.affix) e.affix = m.affix;
        if (m.leader) e.leader = true;
        if (planned!.camp) e.home = { x: (campCenter ?? spot).x, y: (campCenter ?? spot).y };
        if (m.sleeping) { e.alert = 'dormido'; e.alerted = false; }
        if (planned!.ambush) { e.alert = 'alerta'; e.calm = 8; }
      }
      this.enemies.push(e);
      out.push(e);
    }
    if (planned && out.length) {
      const lead = out.find((e) => e.leader) ?? out[0]!;
      const tag = lead.tier === 'minijefe' ? `☠ ${lead.def.name}` : lead.tier === 'elite' ? `⚠ ${lead.def.name}` : null;
      if (tag && !opts.respawn) this.msg(`${tag} merodea por aquí.`, 'warn');
      else if (planned.kind === 'emboscada' && opts.respawn) this.msg('⚠ Algo se mueve cerca, entre la maleza...', 'warn');
    }
    return out;
  }

  private groupSeq = 0;

  /**
   * Campamento enemigo: hoguera (y tiendas si hay sitio) en una casilla libre y un montón de botín a un lado.
   * El sitio es determinista por zona; devuelve el centro (la hoguera) o null si no cabe.
   */
  private decorateCamp(near: Point): Point | null {
    const z = this.zone;
    const fire = TILES.get('fogata');
    const tent = TILES.get('tienda_campana');
    const plain = (x: number, y: number) => {
      const t = z.tileAt(x, y);
      return !!t && t.walkable && !z.exitAt(x, y) && !z.featureAt(x, y) && !this.enemyAt(x, y) && !this.npcAt(x, y) && dist(x, y, this.playerPos.x, this.playerPos.y) > 3;
    };
    let c: Point | null = null;
    for (let r = 0; r < 6 && !c; r++) {
      for (let dy = -r; dy <= r && !c; dy++) for (let dx = -r; dx <= r && !c; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = near.x + dx, y = near.y + dy;
        if (plain(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([ox, oy]) => plain(x + ox!, y + oy!))) c = { x, y };
      }
    }
    if (!c || !fire) return null;
    z.tiles[c.y * z.width + c.x] = fire;
    if (tent) for (const [ox, oy] of [[-2, -1], [2, -1]] as const) if (plain(c.x + ox, c.y + oy) && this.rng.chance(0.7)) z.tiles[(c.y + oy) * z.width + c.x + ox] = tent;
    const lvl = Math.max(1, this.zone.def.level);
    const loot = rollLoot(this.rng, 'cofre', lvl, { playerLevel: this.state.player.level, classId: this.state.player.classId });
    const at = this.freeSpotNear(c, 2);
    if (at && (loot.items.length || loot.gold)) this.dropLoot(at.x, at.y, loot.items, loot.gold);
    return c;
  }

  /** Crea un enemigo concreto (jefes, invocaciones, tests). */
  spawnEnemy(id: string, x: number, y: number, level?: number): Enemy | null {
    const def = getEnemy(id);
    if (!def || !this.freeForEnemy(x, y)) return null;
    const sc = level ? scaleEnemyDef(def, level, true) : { def, hpMul: 1 };
    const e = createEnemy(sc.def, x, y, this.rng, sc.hpMul);
    this.enemies.push(e);
    return e;
  }

  freeForEnemy(x: number, y: number): boolean {
    const p = this.playerPos;
    return this.zone.isWalkable(x, y) && !this.enemyAt(x, y) && !this.npcAt(x, y) && !(p.x === x && p.y === y) && !this.allyAt(x, y) && !this.petAt(x, y) && !this.escortAt(x, y);
  }

  private freeSpotNear(c: Point, r: number): Point | null {
    for (let i = 0; i < 20; i++) {
      const x = c.x + this.rng.int(-r, r);
      const y = c.y + this.rng.int(-r, r);
      if (this.freeForEnemy(x, y)) return { x, y };
    }
    return null;
  }

  /** Deja botín en una casilla (se junta con lo que ya hubiera). */
  dropLoot(x: number, y: number, items: ItemInstance[], gold: number): void {
    let g = this.ground.find((l) => l.x === x && l.y === y);
    if (!g) this.ground.push((g = { x, y, items: [], gold: 0, age: 0 }));
    g.items.push(...items);
    g.gold += gold;
  }

  /** Recoge el botín de la casilla del jugador. */
  private pickupHere(): void {
    const p = this.playerPos;
    const g = this.ground.find((l) => l.x === p.x && l.y === p.y);
    if (!g) return;
    const pl = this.state.player;
    if (g.gold > 0) {
      pl.gold += g.gold;
      this.floatText(p.x, p.y - 0.3, `+${g.gold} oro`, '#f2d888', 5, 1.3);
      this.msg(`Recoges ${g.gold} de oro.`, 'good');
      this.sfx('moneda');
      g.gold = 0;
    }
    const left: ItemInstance[] = [];
    for (const it of g.items) {
      const qty = it.qty;
      const rest = addItem(pl, it);
      const def = itemDef(it);
      if (rest < qty) {
        const r = rarityOf(it);
        this.msg(`Recoges: ${displayName(it)}${qty - rest > 1 ? ` ×${qty - rest}` : ''}${r.id !== 'comun' ? ` (${r.name})` : ''}.`, r.id === 'comun' ? 'info' : 'good');
        if (def.unique || ['raro', 'epico', 'legendario'].includes(r.id)) {
          this.floatText(p.x, p.y - 0.6, `✦ ${r.name}`, r.color, 5, 1.4);
          this.pushFx({ kind: 'burst', x: p.x, y: p.y, radius: 1, color: r.color, t: 0, life: 0.6, style: 'loot' });
        }
      }
      if (rest > 0) left.push({ ...it, qty: rest });
      if (rest < qty) void Quests.collectNotes(this.state, it.id);
    }
    g.items = left;
    if (left.length) this.msg('¡La mochila está llena! Parte del botín se queda en el suelo.', 'warn');
    if (!g.items.length && !g.gold) this.ground = this.ground.filter((x) => x !== g);
  }

  // ================================================================ objetos
  /** Usa un consumible. En combate gasta el turno. Devuelve un error o null. */
  useItem(uid: string): string | null {
    if (this.isDead) return 'Ahora no.';
    if (!this.canAct) return 'Espera a tu turno.';
    const p = this.state.player;
    const it = p.inventory.find((x) => x.uid === uid);
    if (!it) return 'No tienes ese objeto.';
    const def = itemDef(it);
    const use = def.use;
    if (!use) return 'Eso no se puede usar.';
    if (use.bind) return this.useRune(uid).msg;
    if (use.damage) return 'Las bombas se lanzan en batalla.';
    if (use.petRevive !== undefined) return 'Se usa desde Mascotas → Curar, sobre una mascota herida.';
    if (use.candy) {
      const pi = Pets.leadPet(this.state.pets);
      return pi ? this.candyPet(pi.uid) : 'Necesitas una mascota en el equipo (o dáselo desde la pantalla de mascotas).';
    }
    if (use.egg) {
      const err = this.rewardPet({ egg: true, shinyChance: 0.08 });
      if (!err) removeQty(p, uid, 1);
      return err;
    }
    const pos = this.playerPos;
    if (use.heal) {
      const before = p.hp;
      p.hp = Math.min(p.maxHp, p.hp + roll(this.rng, use.heal).total);
      this.floatText(pos.x, pos.y, `+${p.hp - before}`, '#60e070');
      this.msg(`${def.name}: recuperas ${p.hp - before} PV.`, 'good');
    }
    if (use.restore) {
      const got = restoreResource(p.res ??= fullRes(this.cls, p.level), this.cls, p.level, roll(this.rng, use.restore).total);
      this.floatText(pos.x, pos.y - 0.3, got > 0 ? '+◆' : '—', '#6a9af0');
      this.msg(got > 0 ? `${def.name}: recuperas ranuras o usos.` : `${def.name}: no te faltaba nada que recuperar.`, 'good');
    }
    if (use.cleanse) this.msg('Te sientes limpio de males.', 'good');
    if (use.buff) this.msg(`${def.name}: sólo sirve en batalla.`, 'warn');
    this.pushFx({ kind: 'burst', x: pos.x, y: pos.y, radius: 0.8, color: '#60e070', t: 0, life: 0.6, style: 'leaf' });
    removeQty(p, uid, 1);
    return null;
  }

  /** Poción de curación rápida (botón 🧪): la más pequeña que tengas. */
  quickPotion(): string | null {
    const p = this.state.player;
    const potions = p.inventory.filter((x) => itemDef(x).use?.heal && !itemDef(x).use?.outOfCombatOnly);
    if (!potions.length) return 'No te quedan pociones de curación.';
    potions.sort((a, b) => itemDef(a).value - itemDef(b).value);
    return this.useItem(potions[0]!.uid);
  }

  equipItem(uid: string, slot?: EquipSlot): string | null {
    if (this.inCombat) return 'No puedes cambiarte de equipo en pleno combate.';
    const err = equip(this.state.player, uid, slot);
    if (!err) recalcPlayer(this.state.player);
    return err;
  }

  unequipSlot(slot: EquipSlot): string | null {
    if (this.inCombat) return 'No puedes cambiarte de equipo en pleno combate.';
    const err = unequip(this.state.player, slot);
    if (!err) recalcPlayer(this.state.player);
    return err;
  }

  /** Apila y ordena la mochila. Devuelve cuántos huecos se liberaron al apilar. */
  sortBag(mode: SortMode): number {
    const p = this.state.player;
    const before = p.inventory.length;
    sortInventory(p, mode);
    return before - p.inventory.length;
  }

  /** Pilas que sobrarían al cambiar a esta mochila (0 = cabe). */
  bagExcess(uid: string): number {
    return excessIfEquipped(this.state.player, uid);
  }

  /** Cambia a una mochila menor soltando en el suelo las pilas más baratas que sobran. */
  equipDroppingExcess(uid: string): string | null {
    if (this.inCombat) return 'No puedes cambiarte de equipo en pleno combate.';
    const p = this.state.player;
    const n = excessIfEquipped(p, uid);
    const drop = cheapestStacks(p, n, uid);
    if (drop.length < n) return 'No hay bastante que soltar: parte de lo que llevas es de misión.';
    for (const d of drop) this.dropItem(d.uid);
    return this.equipItem(uid);
  }

  /** Tiendas de esta zona que venden mochilas (para «Mejorar mochila»). */
  bagShopsHere(): Array<{ id: string; name: string; npc: string }> {
    const out: Array<{ id: string; name: string; npc: string }> = [];
    for (const n of this.npcs) {
      const m = JSON.stringify(n.dialog).match(/"shop":"([^"]+)"/g) ?? [];
      for (const raw of m) {
        const id = raw.slice(8, -1);
        const sh = SHOPS.get(id);
        if (sh && Shop.sellsBags(sh) && !out.some((o) => o.id === id)) out.push({ id, name: sh.name, npc: n.name });
      }
    }
    return out;
  }

  /** Suelta una pila de la mochila en el suelo. */
  dropItem(uid: string): void {
    const p = this.state.player;
    const i = p.inventory.findIndex((x) => x.uid === uid);
    if (i < 0) return;
    const [it] = p.inventory.splice(i, 1);
    this.dropLoot(this.playerPos.x, this.playerPos.y, [it!], 0);
    this.msg(`Dejas ${itemDef(it!).name} en el suelo.`);
  }

  /** Daño al jugador fuera de batalla (trampas). */
  damagePlayer(amount: number, cause: string, _crit = false, _type: DamageType | null = null): void {
    const p = this.state.player;
    p.hp = Math.max(0, p.hp - amount);
    this.view.flashT = 1;
    this.floatText(this.playerPos.x, this.playerPos.y, `-${amount}`, '#ff8080');
    this.events.emit('playerHurt', { amount });
    this.sfx('herido');
    if (p.hp <= 0) {
      this.phase = 'dead';
      this.cancelPath();
      this.heldDir = null;
      this.msg('Has caído...', 'warn');
      (this.state.record ??= emptyRecord()).deaths++;
      this.sfx('muerte');
      this.events.emit('playerDied', { cause });
    }
  }

  // =========================================================== experiencia
  /** Suma XP y sube de nivel las veces que haga falta. */
  gainXp(amount: number, reason: string): void {
    const p = this.state.player;
    p.xp += amount;
    this.floatText(this.playerPos.x, this.playerPos.y - 0.6, `+${amount} XP`, '#e8c84a', 5, 1.5);
    this.msg(`+${amount} XP (${reason}).`, 'good');
    const target = levelForXp(p.xp);
    while (p.level < target) {
      const hpBefore = p.maxHp;
      const mpBefore = p.maxMp;
      p.level++;
      const points = attributePointsAtLevel(p.level);
      p.attributePoints += points;
      p.talentChoices = (p.talentChoices ?? 0) + 1;
      recalcPlayer(p);
      p.hp = p.maxHp;
      p.mp = p.maxMp;
      const skills = unlockedSkills(this.cls, p.level).filter((s) => s.unlockLevel === p.level);
      this.pushFx({ kind: 'burst', x: this.playerPos.x, y: this.playerPos.y, radius: 1.5, color: '#f2d888', t: 0, life: 0.8 });
      this.sfx('nivel');
      if (this.state.party?.active) this.state.party.hp = this.allyStats().maxHp;
      this.companionSay('nivel', 0.5);
      this.events.emit('levelUp', { level: p.level, hpGain: p.maxHp - hpBefore, mpGain: p.maxMp - mpBefore, points, skills, talentChoices: p.talentChoices });
    }
  }

  // ================================================================= muerte
  /** Despertar en la aldea tras caer: se pierde el 10 % del oro. */
  respawn(): void {
    const p = this.state.player;
    const lost = Math.floor(p.gold * 0.1);
    p.gold -= lost;
    const where = p.respawnZone && getZoneDef(p.respawnZone) ? p.respawnZone : getZoneDef('aldea_capilla') ? 'aldea_capilla' : 'aldea_brumaroja';
    this.enterZone(where, null);
    if (this.state.party?.active) {
      this.state.party.down = false;
      this.state.party.hp = Math.ceil(this.allyStats().maxHp / 2);
    }
    p.hp = Math.max(1, Math.ceil(p.maxHp / 2));
    p.mp = Math.ceil(p.maxMp / 2);
    this.msg(`Despiertas en ${this.zone.def.name}, magullado. Has perdido ${lost} de oro.`, 'warn');
  }

  // ============================================= cofres, trampas y minería
  /** ¿Se usó ya este elemento? (las vetas fuera de mazmorras vuelven a crecer). */
  featureUsed(f: ZoneFeature): boolean {
    const t = this.state.world.features[featureKey(this.zone.def, f.x, f.y)];
    if (t === undefined) return false;
    if (f.kind === 'mineral' && !this.zone.def.dungeon) return this.state.turn - t < ORE_REGROW_TURNS;
    return true;
  }

  private markUsed(f: ZoneFeature): void {
    this.state.world.features[featureKey(this.zone.def, f.x, f.y)] = this.state.turn;
  }

  /** Trampa activa que ya conoces (no la pisas al caminar). */
  isKnownTrap(x: number, y: number): boolean {
    const f = this.zone.featureAt(x, y);
    return !!f && f.kind === 'trampa' && this.detectedTraps.has(featureKey(this.zone.def, x, y)) && !this.featureUsed(f);
  }

  /** Elemento con el que se puede interactuar en esa casilla. */
  interactiveFeatureAt(x: number, y: number): ZoneFeature | undefined {
    const f = this.zone.featureAt(x, y);
    if (!f || this.featureUsed(f)) return undefined;
    if (f.kind === 'trampa' && !this.detectedTraps.has(featureKey(this.zone.def, x, y))) return undefined;
    return f;
  }

  /** Qué dibujar para cada elemento visible (lo usa el renderizador). */
  featureSprites(): Array<{ x: number; y: number; sprite: string; dim: boolean }> {
    const out: Array<{ x: number; y: number; sprite: string; dim: boolean }> = [];
    for (const f of this.zone.def.features ?? []) {
      const used = this.featureUsed(f);
      if (f.kind === 'cofre') out.push({ x: f.x, y: f.y, sprite: used ? 'chestOpen' : f.locked ? 'chestLocked' : 'chest', dim: false });
      else if (f.kind === 'mineral') {
        if (!used) out.push({ x: f.x, y: f.y, sprite: ORES.get(f.ore)?.sprite ?? 'oreIron', dim: false });
      } else if (used || this.detectedTraps.has(featureKey(this.zone.def, f.x, f.y))) {
        out.push({ x: f.x, y: f.y, sprite: TRAPS.get(f.trap)?.sprite ?? 'trapSpikes', dim: used });
      }
    }
    return out;
  }

  /** Bonificador y modo de una prueba de habilidad (el Pícaro es experto: competencia y ventaja). */
  private skillCheck(stat: 'SAB' | 'DES' | 'FUE', expert: boolean): { bonus: number; mode: 'normal' | 'ventaja' } {
    const picaro = this.state.player.classId === 'picaro' && expert;
    return {
      bonus: abilityModifier(this.derived.stats[stat]) + (picaro ? proficiencyBonus(this.state.player.level) : 0),
      mode: picaro ? 'ventaja' : 'normal',
    };
  }

  private rollCheck(label: string, stat: 'SAB' | 'DES' | 'FUE', dc: number, expert: boolean, show = true): { success: boolean; total: number } {
    const c = this.skillCheck(stat, expert);
    const d = rollD20(this.rng, c.mode);
    const total = d.natural + c.bonus;
    const success = d.natural === 20 || (d.natural !== 1 && total >= dc);
    if (show) {
      this.events.emit('dice', {
        label, natural: d.natural, bonus: c.bonus, total, target: dc, targetLabel: 'CD', outcome: success ? 'success' : 'fail',
      });
    }
    return { success, total };
  }

  private trapDC(f: Extract<ZoneFeature, { kind: 'trampa' }>): number {
    return (TRAPS.get(f.trap)?.dc ?? 12) + Math.floor((f.level ?? this.zone.def.level) / 2);
  }

  /** Percepción pasiva: al acercarte a una trampa oculta tiras SAB una vez. */
  private scanTraps(): void {
    const p = this.playerPos;
    for (const f of this.zone.def.features ?? []) {
      if (f.kind !== 'trampa' || this.featureUsed(f)) continue;
      const key = featureKey(this.zone.def, f.x, f.y);
      if (this.detectedTraps.has(key) || this.checkedTraps.has(key)) continue;
      if (dist(p.x, p.y, f.x, f.y) > 2 || !this.los(p, f)) continue;
      this.checkedTraps.add(key);
      const r = this.rollCheck('Percepción (SAB)', 'SAB', this.trapDC(f), true, false);
      if (r.success) {
        this.detectedTraps.add(key);
        this.cancelPath();
        this.floatText(f.x, f.y, '⚠', '#ff6040');
        this.msg(`¡Detectas una ${TRAPS.get(f.trap)?.name.toLowerCase() ?? 'trampa'}! Tócala para desactivarla o rodéala.`, 'warn');
      }
    }
  }

  /** Pisar una casilla: si hay una trampa oculta, salta. Devuelve true si saltó. */
  private stepOnTrap(x: number, y: number): boolean {
    const f = this.zone.featureAt(x, y);
    if (!f || f.kind !== 'trampa' || this.featureUsed(f)) return false;
    this.triggerTrap(f);
    return true;
  }

  private triggerTrap(f: Extract<ZoneFeature, { kind: 'trampa' }>): void {
    const t = TRAPS.get(f.trap);
    this.markUsed(f);
    this.detectedTraps.add(featureKey(this.zone.def, f.x, f.y));
    if (!t) return;
    const dc = this.trapDC(f);
    const bonus = abilityModifier(this.derived.stats[t.save]);
    const s = savingThrow(this.rng, bonus, dc);
    this.events.emit('dice', {
      label: `Salvación de ${t.save}`, natural: s.natural, bonus, total: s.total, target: dc, targetLabel: 'CD', outcome: s.success ? 'success' : 'fail',
    });
    let dmg = roll(this.rng, t.damage).total;
    if (s.success) dmg = Math.max(1, Math.floor(dmg / 2));
    this.pushFx({ kind: 'burst', x: f.x, y: f.y, radius: 0.9, color: t.damageType === 'fuego' ? '#ff8030' : '#d0d0d0', t: 0, life: 0.5 });
    this.msg(`¡${t.name}!${s.success ? ' Reaccionas a tiempo y recibes la mitad.' : ''}`, 'warn');
    this.damagePlayer(dmg, t.name);
  }

  /** Usar un cofre, una veta o una trampa conocida (estando al lado). Gasta el turno. */
  interact(f: ZoneFeature): void {
    if (!this.canAct) return;
    const p = this.playerPos;
    if (f.x !== p.x) this.view.facing = f.x > p.x ? 'right' : 'left';
    if (f.kind === 'cofre') this.openChest(f);
    else if (f.kind === 'mineral') {
      if (!this.mine(f)) return;
    } else this.disarmTrap(f);
    if (!this.isDead) this.endPlayerTurn();
  }

  private openChest(f: Extract<ZoneFeature, { kind: 'cofre' }>): void {
    const level = f.level ?? this.zone.def.level;
    if (f.locked) {
      const dc = 10 + Math.floor(level / 2);
      // Ganzúa (DES, el Pícaro es experto) o forzar (FUE): se usa lo mejor que tengas.
      const des = this.skillCheck('DES', true);
      const fue = this.skillCheck('FUE', false);
      const useDes = des.bonus + (des.mode === 'ventaja' ? 3 : 0) >= fue.bonus;
      const r = this.rollCheck(useDes ? 'Abrir cerradura (DES)' : 'Forzar el cofre (FUE)', useDes ? 'DES' : 'FUE', dc, useDes);
      if (!r.success) {
        this.msg(useDes ? 'La cerradura se resiste. Puedes volver a intentarlo.' : 'El cofre no cede. Puedes volver a intentarlo.', 'warn');
        if (!useDes || this.rng.chance(0.25)) {
          this.msg('¡Un dardo oculto sale disparado del cofre!', 'warn');
          this.damagePlayer(roll(this.rng, '1d4').total, 'cofre con trampa');
        }
        return;
      }
      this.msg(useDes ? '¡Clic! Abres la cerradura.' : '¡Crac! Revientas la cerradura.', 'good');
    }
    this.markUsed(f);
    const loot = rollLoot(this.rng, f.loot ?? 'cofre', level, { playerLevel: this.state.player.level, classId: this.state.player.classId, luck: f.locked ? 2 : 0 });
    const best = loot.items.reduce((m, it) => Math.max(m, ['comun', 'poco_comun', 'raro', 'epico', 'legendario'].indexOf(it.rarity)), 0);
    this.pushFx({ kind: 'burst', x: f.x, y: f.y, radius: 0.8 + best * 0.25, color: best >= 2 ? rarityColor(best) : '#f2d888', t: 0, life: 0.9 + best * 0.1, style: 'chest' });
    if (!loot.items.length && !loot.gold) {
      this.msg('El cofre está vacío. Alguien llegó antes.', 'info');
      return;
    }
    this.msg('Abres el cofre...', 'good');
    this.sfx('cofre');
    this.dropLoot(this.playerPos.x, this.playerPos.y, loot.items, loot.gold);
    this.pickupHere();
  }

  /** Un golpe de pico. Devuelve false si no se pudo (no gasta turno). */
  private mine(f: Extract<ZoneFeature, { kind: 'mineral' }>): boolean {
    const ore = ORES.get(f.ore);
    if (!ore) return false;
    const tool = this.state.player.equipment.herramienta;
    const tier = tool ? (itemDef(tool).pickaxeTier ?? 0) : 0;
    if (tier <= 0) {
      this.msg(`${ore.name}: necesitas un pico equipado en la ranura Herramienta (se venden en la herrería).`, 'warn');
      return false;
    }
    if (tier < ore.tier) {
      this.msg(`${ore.name}: tu pico no es lo bastante duro (hace falta uno de nivel ${ore.tier}).`, 'warn');
      return false;
    }
    const key = featureKey(this.zone.def, f.x, f.y);
    const hits = (this.mineHits.get(key) ?? 0) + 1;
    this.mineHits.set(key, hits);
    this.floatText(f.x, f.y, '⛏', '#d0d8e8');
    this.pushFx({ kind: 'burst', x: f.x, y: f.y, radius: 0.4, color: '#d0d8e8', t: 0, life: 0.4, style: 'rock' });
    if (hits < ore.hits) {
      this.msg(`Picas la ${ore.name.toLowerCase()}... (${hits}/${ore.hits})`, 'info');
      return true;
    }
    this.markUsed(f);
    this.zone.setBlocked(f.x, f.y, false);
    const it = createItem(ore.item, 'comun', this.rng, { qty: this.rng.int(ore.qty[0], ore.qty[1]) });
    this.dropLoot(this.playerPos.x, this.playerPos.y, [it], 0);
    this.pickupHere();
    this.gainXp(ore.xp, 'minería');
    return true;
  }

  private disarmTrap(f: Extract<ZoneFeature, { kind: 'trampa' }>): void {
    const t = TRAPS.get(f.trap);
    const dc = this.trapDC(f);
    const r = this.rollCheck('Desactivar trampa (DES)', 'DES', dc, true);
    if (r.success) {
      this.markUsed(f);
      this.msg(`Desactivas la ${t?.name.toLowerCase() ?? 'trampa'}.`, 'good');
      this.gainXp(10 * (f.level ?? this.zone.def.level), 'trampa desactivada');
      return;
    }
    if (r.total <= dc - 5) {
      this.msg('¡Mal movimiento! La trampa salta.', 'warn');
      this.triggerTrap(f);
      return;
    }
    this.msg('No consigues desactivarla. Puedes volver a intentarlo.', 'warn');
  }

  // ======================================================== PNJ y servicios
  /** ¿Está el PNJ al alcance para hablar? (pegado, o a 2 casillas con un mostrador en medio). */
  canTalk(npc: NpcDef): boolean {
    const p = this.playerPos;
    const d = dist(p.x, p.y, npc.x, npc.y);
    return d <= 1 || (d === 2 && this.los(p, npc));
  }

  /** Habla con un PNJ: cuenta objetivos de "hablar" y avisa a la interfaz. */
  talkTo(npc: NpcDef): void {
    const p = this.playerPos;
    if (npc.x !== p.x) this.view.facing = npc.x > p.x ? 'right' : 'left';
    const qm = Quests.onTalk(this.state, npc.id);
    if (qm.length) this.events.emit('questsChanged', {});
    this.events.emit('npcTalk', { npc });
  }

  acceptQuest(id: string): string | null {
    const esc = QUESTS.get(id)?.objectives.find((o): o is Extract<QuestObjective, { type: 'escort' }> => o.type === 'escort');
    if (esc && this.state.escort) return `Ya estás escoltando a ${this.state.escort.name}.`;
    const err = Quests.accept(this.state, id);
    if (!err) {
      if (esc) this.startEscort(id, esc);
      // Los objetivos de "visitar" la zona donde ya estás cuentan al momento.
      void Quests.onVisit(this.state, this.zone.id);
      this.events.emit('questsChanged', {});
    }
    return err;
  }

  // ============================================================== escolta (v0.14)
  /** Empieza a escoltar: el protegido aparece a tu lado y te sigue. */
  startEscort(questId: string, o: Extract<QuestObjective, { type: 'escort' }>): void {
    const level = Math.max(1, this.state.player.level);
    const maxHp = 12 + 7 * level;
    this.state.escort = { quest: questId, name: o.name, look: o.look, dest: o.zone, hp: maxHp, maxHp, level };
    this.spawnEscort();
    this.msg(`${o.name} se une a tu grupo. Llévale hasta ${getZoneDef(o.zone)?.name ?? 'su destino'}.`, 'info');
  }

  escortAt(x: number, y: number): PetUnit | null {
    return this.escort && this.escort.x === x && this.escort.y === y ? this.escort : null;
  }

  private spawnEscort(): void {
    this.escort = null;
    const es = this.state.escort;
    if (!es) return;
    const p = this.playerPos;
    for (let r = 1; r <= 3; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = p.x + dx;
          const y = p.y + dy;
          if ((dx === 0 && dy === 0) || !this.zone.isWalkable(x, y) || this.enemyAt(x, y) || this.npcAt(x, y) || this.zone.exitAt(x, y) || this.allyAt(x, y) || this.petAt(x, y)) continue;
          this.escort = { x, y, rx: x, ry: y, facing: 'right', bumpT: 0, bumpDx: 0, bumpDy: 0, flashT: 0 };
          return;
        }
      }
    }
  }

  /** Al llegar a la zona de destino con el protegido vivo, cuenta el objetivo y se despide. */
  private escortArrive(): void {
    const es = this.state.escort;
    if (!es || es.dest !== this.zone.id) return;
    const msgs = Quests.onEscortArrive(this.state, this.zone.id);
    for (const m of msgs) this.msg(m, 'good');
    this.msg(`${es.name} ha llegado a salvo y te da las gracias. Cobra tu recompensa.`, 'good');
    this.state.escort = null;
    this.escort = null;
    this.sfx('mision');
    this.events.emit('questsChanged', {});
  }

  /** El protegido cae (en batalla o al caer tú): la misión falla. */
  private escortFailed(why: string): void {
    const es = this.state.escort;
    if (!es) return;
    Quests.failQuest(this.state, es.quest);
    this.state.escort = null;
    this.escort = null;
    this.msg(`💀 ${es.name} ${why}. Misión de escolta fallida.`, 'warn');
    this.events.emit('questsChanged', {});
  }

  /** Entrega una misión y aplica sus recompensas. */
  turnInQuest(id: string, npcId: string, endingId?: string): string | null {
    const res = Quests.turnIn(this.state, id, npcId, endingId);
    if ('error' in res) return res.error;
    const q = res.quest;
    const p = this.state.player;
    const end = q.endings?.find((e) => e.id === endingId);
    this.msg(`¡Misión completada: ${q.name}!`, 'good');
    this.pushFx({ kind: 'burst', x: this.playerPos.x, y: this.playerPos.y, radius: 1.1, color: '#ffd860', t: 0, life: 1, style: 'quest' });
    const gold = Math.round(q.rewards.gold * (end?.goldMult ?? 1));
    if (gold) {
      p.gold += gold;
      this.msg(`+${gold} de oro.`, 'good');
    }
    if (end) {
      if (end.attitude) this.state.flags[`actitud:${npcId}`] = Number(this.state.flags[`actitud:${npcId}`] ?? 0) + end.attitude;
      if (end.flag) this.state.flags[end.flag] = true;
      this.msg(end.text, 'info');
    }
    for (const r of [...(q.rewards.items ?? []), ...(end?.items ?? [])]) {
      const it = createItem(r.item, 'comun', this.rng, { qty: r.qty ?? 1, level: p.level });
      const left = addItem(p, it);
      if (left > 0) this.dropLoot(this.playerPos.x, this.playerPos.y, [{ ...it, qty: left }], 0);
      this.msg(`Recibes: ${itemDef(it).name}${(r.qty ?? 1) > 1 ? ` ×${r.qty}` : ''}${left > 0 ? ' (en el suelo: mochila llena)' : ''}.`, 'good');
    }
    if (q.rewards.pet) this.givePet(q.rewards.pet.species, q.rewards.pet.level, q.name);
    if (q.board) this.gainGuildRep(q);
    const xp = Math.round(q.rewards.xp * (end?.xpMult ?? 1));
    if (xp) this.gainXp(xp, q.name);
    this.events.emit('questsChanged', {});
    this.sfx('mision');
    if (q.rewards.flag === 'victoria') {
      const rec = (this.state.record ??= emptyRecord());
      if (!rec.victoryTurn) {
        rec.victoryTurn = this.state.turn;
        rec.victoryTime = Math.round(this.state.playTimeSec);
      }
      this.sfx('victoria');
      this.companionSay('victoria');
      this.events.emit('victory', {});
    }
    return null;
  }

  /** Contrato del tablón entregado: reputación y, si sube el rango, premio. */
  private gainGuildRep(q: QuestDef): void {
    const before = this.guildStatus().rank;
    const rep = Number(this.state.flags[BOARD_FLAG] ?? 0) + repForQuest(q);
    this.state.flags[BOARD_FLAG] = rep;
    this.msg(`+${repForQuest(q)} de reputación del gremio.`, 'info');
    const after = guildStatusOf(rep).rank;
    for (let r = before + 1; r <= after; r++) {
      const k = GUILD_RANKS[r]!;
      this.msg(`🏅 ¡Ascendes en el gremio! Rango ${k.letter}: ${k.title}.`, 'good');
      this.state.player.gold += k.promo.gold;
      for (const it of k.promo.items) {
        const inst = createItem(it.item, 'comun', this.rng, { qty: it.qty ?? 1, level: this.state.player.level });
        const left = addItem(this.state.player, inst);
        if (left > 0) this.dropLoot(this.playerPos.x, this.playerPos.y, [{ ...inst, qty: left }], 0);
      }
    }
  }

  private goalCache: { key: string; goal: QuestGoal | null } = { key: '', goal: null };

  /**
   * Objetivo de la misión seguida: texto, zona donde se cumple y salida de la
   * zona actual que lleva hacia allí (para destacar su flecha).
   */
  get questGoal(): QuestGoal | null {
    const tq = Quests.trackedQuest(this.state);
    const key = `${this.zone.id}|${tq?.quest.id ?? ''}|${tq?.text ?? ''}|${this.state.trackedQuestId ?? ''}`;
    if (key !== this.goalCache.key) {
      let goal: QuestGoal | null = null;
      if (tq) {
        const zone = questGoalZone(this.state, tq.quest);
        const step = questStep(this.state, tq.quest);
        goal = {
          text: tq.text, ready: tq.ready, zone, zoneName: zone ? zoneName(zone) : '',
          exitTo: zone ? nextHop(this.zone, zone) : null, kind: step?.kind ?? 'ir', point: null,
        };
      }
      this.goalCache = { key, goal };
    }
    const goal = this.goalCache.goal;
    if (!goal || !tq) return goal;
    // El punto se recalcula siempre: los enemigos se mueven.
    return { ...goal, point: this.goalPoint(tq.quest, goal) };
  }

  /** Punto de la zona actual hacia el que guiar (objetivo o salida que acerca). */
  private goalPoint(q: QuestDef, goal: QuestGoal): { x: number; y: number } | null {
    const step = questStep(this.state, q);
    const p = this.playerPos;
    const nearest = <T extends { x: number; y: number }>(list: T[]): T | null =>
      list.reduce<T | null>((best, it) => (!best || dist(it.x, it.y, p.x, p.y) < dist(best.x, best.y, p.x, p.y) ? it : best), null);
    if (step) {
      if (step.kind === 'hablar') {
        const npc = this.npcs.find((n) => n.id === step.npc);
        if (npc) return { x: npc.x, y: npc.y };
      } else if (step.kind === 'cazar') {
        const wild = step.wild;
        const e = nearest(this.enemies.filter((x) => (wild ? !!x.def.pet && (wild === true || x.def.pet.species === wild) : enemyMatches(step, x.def.id))));
        if (e) return { x: e.x, y: e.y };
      } else if (step.kind === 'recoger') {
        const ore = [...ORES.values()].find((o) => o.item === step.item);
        if (ore) {
          const veins = (this.zone.def.features ?? []).filter((f) => f.kind === 'mineral' && f.ore === ore.id && !this.featureUsed(f));
          const v = nearest(veins);
          if (v) return { x: v.x, y: v.y };
        }
        const droppers = enemiesDropping(step.item);
        const e = nearest(this.enemies.filter((x) => droppers.includes(x.def.id)));
        if (e) return { x: e.x, y: e.y };
      }
    }
    if (goal.exitTo) {
      const ex = nearest(this.zone.exits.filter((e) => e.to === goal.exitTo));
      if (ex) return { x: ex.x, y: ex.y };
    }
    return null;
  }

  private sfx(id: SfxId, rate?: number): void {
    this.events.emit('sfx', { id, ...(rate ? { rate } : {}) });
  }

  /** Stock actual de una tienda (se renueva si ha pasado el tiempo). */
  shopStock(shopId: string): Shop.ShopState {
    return Shop.ensureStock(this.state, shopId);
  }

  buyFromShop(shopId: string, uid: string, qty = 1): string | null {
    const before = this.state.player.gold;
    const err = Shop.buy(this.state, shopId, this.state.player, this.derived.stats.CAR, uid, qty, this.shopDiscount(shopId));
    if (!err) {
      this.sfx('compra');
      recalcPlayer(this.state.player);
      const k = `rep:${shopId}`;
      this.state.flags[k] = Number(this.state.flags[k] ?? 0) + Math.max(0, before - this.state.player.gold);
    }
    return err;
  }

  /** Reputación en una tienda: el oro gastado da hasta un 10 % de descuento. */
  shopRep(shopId: string): { spent: number; discount: number; next: number | null } {
    const spent = Number(this.state.flags[`rep:${shopId}`] ?? 0);
    const step = 150 + 30 * Shop.getShop(shopId).level;
    const discount = Math.min(10, Math.floor(spent / step));
    return { spent, discount, next: discount >= 10 ? null : (discount + 1) * step - spent };
  }

  buyBackFromShop(shopId: string, uid: string, qty = 1): string | null {
    const err = Shop.buyBack(this.state, shopId, this.state.player, uid, qty);
    if (!err) recalcPlayer(this.state.player);
    return err;
  }

  /** Vende toda la basura (equipo común y materiales que ninguna misión pide). */
  sellJunkToShop(shopId: string): { gold: number; count: number } {
    const needed = new Set<string>();
    for (const q of Quests.activeQuests(this.state)) for (const o of q.objectives) if (o.type === 'collect') needed.add(o.item);
    return Shop.sellJunk(this.state, shopId, this.state.player, this.derived.stats.CAR, needed);
  }

  /** Mejora un objeto de la mochila o del equipo (herrero). */
  upgradeAtShop(shopId: string, uid: string): string | null {
    const p = this.state.player;
    const it = p.inventory.find((x) => x.uid === uid) ?? Object.values(p.equipment).find((x) => x?.uid === uid);
    if (!it) return 'No tienes ese objeto.';
    const err = Shop.upgradeItem(shopId, p, it);
    if (!err) recalcPlayer(p);
    return err;
  }

  /** Bolsa misteriosa del mercado negro. */
  gambleAtShop(shopId: string): ItemInstance | string {
    return Shop.gamble(shopId, this.state.player, this.rng, this.state.player.classId);
  }

  /** Vende y devuelve el oro ganado (número) o un error (texto). */
  sellToShop(shopId: string, uid: string, qty = 1): number | string {
    return Shop.sell(this.state, shopId, this.state.player, this.derived.stats.CAR, uid, qty);
  }

  // ======================================================================= descansos (v0.28)
  /** Sitio donde se puede dormir (descanso largo): casa, posada, campamento con hoguera o campo abierto. null = no se puede aquí. */
  restPlace(): { place: RestPlace; fire: boolean } | null {
    const z = this.zone.def;
    if (z.kind === 'interior') return { place: /\.h\d+$/.test(z.id) ? 'casa' : this.npcs.some((n) => JSON.stringify(n.dialog).includes('"inn"')) ? 'posada' : 'casa', fire: false };
    if (z.kind !== 'wild' || z.dungeon || z.generated?.place === 'cueva' || z.generated?.place === 'ruinas' || z.generated?.place === 'mazmorra') return null;
    const p = this.playerPos;
    let fire = z.generated?.place === 'campamento';
    for (let dy = -3; dy <= 3 && !fire; dy++) for (let dx = -3; dx <= 3; dx++) if (this.zone.tileAt(p.x + dx, p.y + dy)?.id === 'fogata') { fire = true; break; }
    return { place: fire ? 'campamento' : 'campo', fire };
  }

  /** ¿Hay enemigos vivos cerca o en alerta? */
  hostileNear(): boolean {
    const p = this.playerPos;
    return this.enemies.some((e) => e.hp > 0 && (dist(e.x, e.y, p.x, p.y) <= REST.hostileRadius || alertOf(e) === 'persecucion'));
  }

  private restEnv(place: RestPlace): RestEnv {
    return { turn: this.state.turn, place, hostileNear: this.hostileNear(), inBattle: !!this.battle || !!this.pendingBattle, gold: this.state.player.gold, level: this.state.player.level };
  }

  /** Todo lo que la hoja «Descansar» necesita: qué se puede, qué recuperas y cuánto cuesta. */
  restInfo(): {
    short: { why: string | null; left: number; hd: number; hdMax: number; die: number; heal: string };
    long: { why: string | null; place: RestPlace | null; cost: number; risk: string };
    preview: ReturnType<typeof restPreview>;
    recoveryName: string | null;
    clock: number;
  } {
    const p = this.state.player;
    const rs = (this.state.rest ??= newRestState());
    const res = (p.res ??= fullRes(this.cls, p.level));
    const rp = this.restPlace();
    const here: RestPlace = rp?.place ?? 'campo';
    const env = this.restEnv(here);
    const shortWhy = shortBlocked(env, rs) ?? (this.zone.def.kind === 'town' && this.hostileNear() ? 'Hay enemigos cerca' : null);
    const longWhy = !rp ? (this.zone.def.dungeon || this.zone.def.kind === 'dungeon' ? 'Demasiado peligroso para dormir aquí' : 'Busca una posada, una casa o un sitio al aire libre fuera del pueblo') : longBlocked(env, rs);
    const risk = !rp ? '' : rp.place === 'campo' ? 'Sin hoguera: riesgo de emboscada nocturna' : rp.place === 'campamento' ? 'La hoguera ahuyenta a las fieras' : rp.place === 'posada' ? 'Cama segura' : 'Techo seguro';
    return {
      short: { why: shortWhy, left: MAX_SHORT_RESTS - rs.shortsSince, hd: res.hd, hdMax: p.level, die: this.cls.hitDie, heal: `1d${this.cls.hitDie}${abilityModifier(this.derived.stats.CON) >= 0 ? '+' : ''}${abilityModifier(this.derived.stats.CON)}` },
      long: { why: longWhy, place: rp?.place ?? null, cost: rp ? longRestCost(rp.place, p.level) : 0, risk },
      preview: restPreview(res, this.cls, p.level),
      recoveryName: CASTING[p.classId]?.recoveryName ?? null,
      clock: this.state.turn,
    };
  }

  /** Descanso corto (≈ 1 h): usos de descanso corto, recuperación de clase y dados de golpe. Devuelve un aviso si no se puede. */
  shortRestNow(dice: number): string | null {
    const info = this.restInfo();
    if (info.short.why) return info.short.why;
    const p = this.state.player;
    const rs = (this.state.rest ??= newRestState());
    const res = (p.res ??= fullRes(this.cls, p.level));
    const turnFrom = this.state.turn;
    const r = shortRest(this.rng, res, rs, this.cls, p.level, p.hp, p.maxHp, this.derived.stats.CON, dice);
    p.hp = r.hp;
    this.state.turn += REST.shortTurns;
    const bits = [r.healed > 0 ? `+${r.healed} PV` : '', r.usesBack.length ? `Usos: ${r.usesBack.join(', ')}` : '', ...r.notes].filter(Boolean);
    const report: RestReport = {
      kind: 'short', place: this.restPlace()?.place ?? 'campo', turnFrom, turnTo: this.state.turn, healed: r.healed, slots: r.slotBack > 0, usesBack: r.usesBack, notes: r.notes, cost: 0,
      summary: bits.length ? bits.join(' · ') : 'Te sientes algo más entero',
    };
    this.events.emit('turn', { turn: this.state.turn });
    this.events.emit('restScene', { report });
    return null;
  }

  /** Descanso largo (≈ 8 h) en este sitio. Devuelve un aviso si no se puede. `price` fuerza el precio (posadero). */
  longRestNow(price?: number): string | null {
    const info = this.restInfo();
    // Con precio (posadero) la cama está garantizada: el sitio cuenta como posada.
    const rp = price !== undefined ? { place: 'posada' as RestPlace, fire: false } : this.restPlace();
    if (!rp) return info.long.why;
    const p = this.state.player;
    const rs = (this.state.rest ??= newRestState());
    const cost = price ?? info.long.cost;
    const env = this.restEnv(rp.place);
    const why = price !== undefined
      ? (this.battle || this.pendingBattle ? 'En pleno combate no puedes descansar' : this.inCombat ? 'No puedes descansar con enemigos cerca.' : p.gold < cost ? `No tienes suficiente oro (cuesta ${cost}).` : longBlocked({ ...env, place: 'casa', hostileNear: false }, rs))
      : longBlocked(env, rs);
    if (why) return why;
    p.gold -= cost;
    const res = (p.res ??= fullRes(this.cls, p.level));
    const turnFrom = this.state.turn;
    const hp0 = p.hp;
    p.hp = p.maxHp;
    p.mp = p.maxMp;
    longRest(res, rs, this.cls, p.level, wakeTurn(turnFrom));
    this.state.turn = wakeTurn(turnFrom);
    rs.lastLongTurn = this.state.turn;
    if (this.state.party?.active) {
      this.state.party.down = false;
      this.state.party.hp = this.allyStats().maxHp;
    }
    this.healPet();
    // ¿Evento nocturno? Según lugar, bioma, nivel y azar.
    const rng = new Rng(hashString(`${this.state.seed}:rest:${turnFrom}:${this.zone.id}`));
    this.restEvent = null;
    let eventName: string | undefined;
    if (rng.chance(eventChance(rp.place))) {
      const lvl = Math.max(1, this.zone.def.level || p.level);
      const def = pickRestEvent(rng, { ...(this.zone.def.generated?.biome ? { biome: this.zone.def.generated.biome } : {}), level: lvl, place: rp.place, companion: !!this.companionDef });
      if (def) {
        this.restEvent = instantiateEvent(def, lvl);
        eventName = `${def.icon} ${def.name}`;
      }
    }
    const report: RestReport = {
      kind: 'long', place: rp.place, turnFrom, turnTo: this.state.turn, healed: p.maxHp - hp0, slots: true, usesBack: [], notes: [], cost,
      ...(eventName ? { eventName } : {}), summary: 'Ranuras y usos restaurados · PV al máximo',
    };
    this.events.emit('turn', { turn: this.state.turn });
    this.events.emit('restScene', { report });
    return null;
  }

  /** Tras la escena de descanso: si hubo un evento nocturno, lo abre. */
  finishRest(): NpcDef | null {
    const npc = this.restEvent;
    this.restEvent = null;
    if (!npc) return null;
    this.msg(`${npc.title ?? 'Algo ocurre durante la noche'}`, 'info');
    this.events.emit('npcTalk', { npc });
    return npc;
  }

  /** Fuerza el evento del próximo descanso largo (pruebas). */
  setRestEvent(id: string | null): NpcDef | null {
    const def = id ? TRAVEL_EVENTS.get(id) : null;
    this.restEvent = def ? instantiateEvent(def, Math.max(1, this.zone.def.level || this.state.player.level)) : null;
    return this.restEvent;
  }

  /** Posada: descanso largo con el precio del posadero (si no, un aviso). */
  rest(price: number): string | null {
    return this.longRestNow(price);
  }

  /** Templo: sanación completa por un donativo y punto de reaparición. */
  templeHeal(pricePerLevel: number): string | null {
    const p = this.state.player;
    const price = pricePerLevel * p.level;
    const hurt = p.hp < p.maxHp;
    p.respawnZone = this.zone.id;
    if (!hurt) {
      this.msg('No necesitas sanación. Si caes, despertarás en este templo.', 'info');
      return null;
    }
    if (p.gold < price) return `El donativo es de ${price} de oro y no te llega.`;
    p.gold -= price;
    p.hp = p.maxHp;
    this.pushFx({ kind: 'burst', x: this.playerPos.x, y: this.playerPos.y, radius: 1.2, color: '#fff0a0', t: 0, life: 0.7 });
    this.msg(`Donas ${price} de oro. La Llama Blanca cierra tus heridas. Si caes, despertarás aquí.`, 'good');
    return null;
  }

  /** Marca de misión sobre un PNJ. */
  npcMarker(npcId: string): '!' | '?' | null {
    return Quests.npcMarker(this.state, npcId);
  }

  // ================================================================ compañero
  get companionDef(): CompanionDef | null {
    const id = this.state.party?.active;
    return id ? (COMPANIONS.get(id) ?? null) : null;
  }

  /** Valores de combate del compañero (escalan con tu nivel). */
  allyStats(): { maxHp: number; toHit: number; dmgBonus: number; ac: number } {
    return allyStatsFor(this.companionDef, this.state.player.level);
  }

  allyAt(x: number, y: number): Ally | null {
    return this.ally && this.ally.x === x && this.ally.y === y ? this.ally : null;
  }

  /** Coloca al compañero junto a ti (al cargar o cambiar de zona). */
  private spawnAlly(): void {
    this.ally = null;
    const def = this.companionDef;
    if (!def) return;
    const party = this.state.party;
    party.hp = Math.min(Math.max(0, party.hp), this.allyStats().maxHp);
    const p = this.playerPos;
    for (let r = 1; r <= 3; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = p.x + dx;
          const y = p.y + dy;
          if ((dx === 0 && dy === 0) || !this.zone.isWalkable(x, y) || this.enemyAt(x, y) || this.npcAt(x, y) || this.zone.exitAt(x, y)) continue;
          this.ally = { def, x, y, rx: x, ry: y, facing: 'right', bumpT: 0, bumpDx: 0, bumpDy: 0, flashT: 0 };
          return;
        }
      }
    }
  }

  /** El compañero dice algo (si va contigo y está en pie). */
  companionSay(event: CompanionEvent, chance = 1): void {
    const def = this.companionDef;
    if (!def || this.state.party.down || !this.rng.chance(chance)) return;
    const lines = def.comments[event];
    if (!lines?.length) return;
    this.msg(`${def.name}: «${this.rng.pick(lines)}»`, 'info');
    if (this.ally) this.floatText(this.ally.x, this.ally.y - 0.5, '💬', '#f2d888');
  }

  /** Recluta a un compañero (el anterior, si lo hay, vuelve a su sitio). */
  recruitCompanion(id: string): string | null {
    const def = COMPANIONS.get(id);
    if (!def) return 'Ese compañero no existe.';
    const party = this.state.party;
    if (party.active === id) return null;
    if (party.active) this.dismissCompanion();
    party.active = id;
    party.down = false;
    this.state.flags[`reclutado_${id}`] = true;
    party.hp = this.allyStats().maxHp;
    party.approval[id] ??= 0;
    this.npcs = npcsInZone(this.zone.id, this.state.flags);
    this.spawnAlly();
    this.msg(`${def.name} se une a ti.`, 'good');
    this.companionSay('recluta');
    this.events.emit('questsChanged', {});
    return null;
  }

  /** El compañero se separa y vuelve a su sitio de siempre. */
  dismissCompanion(): void {
    const def = this.companionDef;
    if (!def) return;
    this.state.flags[`reclutado_${def.id}`] = false;
    this.state.party.active = null;
    this.ally = null;
    this.npcs = npcsInZone(this.zone.id, this.state.flags);
    this.msg(`${def.name} se separa de ti. Le encontrarás donde le conociste.`, 'info');
  }

  /** Cambia la aprobación de un compañero (sólo si va contigo y lo ve). */
  changeApproval(id: string, amount: number): void {
    const def = this.companionDef;
    if (!def || def.id !== id || amount === 0) return;
    const ap = this.state.party.approval;
    ap[id] = Math.max(-10, Math.min(10, (ap[id] ?? 0) + amount));
    this.msg(`${def.name} ${amount > 0 ? 'aprueba' : 'desaprueba'} (${amount > 0 ? '+' : ''}${amount}).`, amount > 0 ? 'good' : 'warn');
    this.companionSay(amount > 0 ? 'aprueba' : 'desaprueba');
  }

  // ================================================================ mascotas
  /** Primera del equipo (HUD y órdenes por defecto) o null. */
  get petInstance(): Pets.PetInstance | null {
    return Pets.leadPet(this.state.pets ?? Pets.emptyPets());
  }

  /** Equipo de mascotas (en orden). */
  get petTeam(): Pets.PetInstance[] {
    return this.state.pets?.team ?? [];
  }

  /** Primera mascota con una elección pendiente (movimiento o evolución). */
  pendingPet(): Pets.PetInstance | null {
    return this.petTeam.find((p) => p.pendingEvolution || p.pendingMoves.length) ?? null;
  }

  /** Mascota por uid (equipo o granja); sin uid, la que tenga algo pendiente o la primera. */
  private petByUid(uid?: string): Pets.PetInstance | null {
    return uid ? Pets.findPet(this.state.pets, uid) : (this.pendingPet() ?? this.petInstance);
  }

  petAt(x: number, y: number): PetUnit | null {
    return this.mapPets.find((u) => u.x === x && u.y === y) ?? null;
  }

  /** Mascotas que se ven en el mapa según el ajuste. */
  private shownPets(): Pets.PetInstance[] {
    const team = this.petTeam;
    return this.petsOnMap === 'ninguna' ? [] : this.petsOnMap === 'una' ? team.slice(0, 1) : team;
  }

  /** Coloca a las mascotas junto a ti (al cargar o cambiar de zona, o al cambiar el ajuste). */
  spawnPet(): void {
    this.mapPets = [];
    const p = this.playerPos;
    for (const pi of this.shownPets()) {
      Pets.markSeen(this.state.pets, pi.species);
      const spot = this.freeSpotForPet(p, 3);
      if (spot) this.mapPets.push({ uid: pi.uid, x: spot.x, y: spot.y, rx: spot.x, ry: spot.y, facing: 'right', bumpT: 0, bumpDx: 0, bumpDy: 0, flashT: 0 });
    }
  }

  /** Casilla libre cerca de un punto (sin enemigos, PNJ, salidas, compañero ni otras mascotas). */
  private freeSpotForPet(p: Point, maxR: number): Point | null {
    for (let r = 1; r <= maxR; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const x = p.x + dx;
          const y = p.y + dy;
          if ((dx === 0 && dy === 0) || !this.zone.isWalkable(x, y) || this.enemyAt(x, y) || this.npcAt(x, y) || this.zone.exitAt(x, y) || this.allyAt(x, y) || this.petAt(x, y)) continue;
          return { x, y };
        }
      }
    }
    return null;
  }

  /** Cambia cuántas te siguen por el mapa. */
  setPetsOnMap(v: 'ninguna' | 'una' | 'todas'): void {
    if (v === this.petsOnMap) return;
    this.petsOnMap = v;
    if (this.zone) this.spawnPet();
  }

  /** Las mascotas te siguen en fila (cada una detrás de la anterior), sin bloquear el paso. */
  private followPets(): void {
    let leader: Point = this.playerPos;
    this.mapPets.forEach((u, i) => {
      this.follow(u, leader, i === 0 ? 2 : 1.5);
      leader = u;
    });
  }

  /** Ordena el movimiento del siguiente turno de una mascota (null = que decida ella). */
  setPetOrder(moveId: string | null, uid?: string): void {
    const pi = uid ? Pets.findPet(this.state.pets, uid) : this.petInstance;
    if (!pi) return;
    if (moveId && pi.moves.includes(moveId)) this.petOrders[pi.uid] = moveId;
    else delete this.petOrders[pi.uid];
    this.msg(this.petOrders[pi.uid] ? `${Pets.petName(pi)} usará ${Pets.getMove(this.petOrders[pi.uid]!)?.name ?? ''} en su turno.` : `${Pets.petName(pi)} decidirá por su cuenta.`, 'info');
  }


  /** Curación completa del equipo (posada, templo, cuidador): también levanta a las heridas. */
  healPet(): void {
    for (const pi of this.petTeam) Pets.fullHeal(pi);
    for (const pi of this.state.pets.stable) Pets.fullHeal(pi);
  }

  /** El cuidador del establo cura (y levanta) a todo el equipo; por oro si PET_CARE_PRICE > 0. */
  careForPets(): string | null {
    if (this.inCombat) return 'Ahora no.';
    const price = PET_CARE_PRICE;
    const hurt = this.petTeam.some((p) => Pets.isKO(p) || p.hp < Pets.petStats(p).hp);
    if (!hurt) return 'Tu equipo ya está en perfecto estado.';
    if (this.state.player.gold < price) return `Tobías pide ${price} de oro por las hierbas.`;
    this.state.player.gold -= price;
    this.healPet();
    return null;
  }

  /** Cura PV a una mascota (no revive); muestra el aviso. */
  private healPetBy(pi: Pets.PetInstance, amount: number, source: string): string | null {
    if (Pets.isKO(pi)) return `${Pets.petName(pi)} está herida: necesita un objeto o una plegaria que la reviva.`;
    const got = Pets.healPetHp(pi, amount);
    if (got <= 0) return `${Pets.petName(pi)} ya tiene la vida completa.`;
    this.msg(`${source}: ${Pets.petName(pi)} recupera ${got} PV.`, 'good');
    return null;
  }

  /** Usa un objeto sobre una mascota (curar o revivir). Devuelve un error o null. */
  useItemOnPet(itemUid: string, petUid: string): string | null {
    if (this.inCombat) return 'Ahora no.';
    const p = this.state.player;
    const it = p.inventory.find((x) => x.uid === itemUid);
    const pi = Pets.findPet(this.state.pets, petUid);
    if (!it || !pi) return 'No encuentro eso.';
    const use = itemDef(it).use;
    if (!use?.petRevive && !use?.heal) return 'No sirve para mascotas.';
    let err: string | null;
    if (use.petRevive !== undefined) {
      if (!Pets.revivePet(pi, use.petRevive)) err = `${Pets.petName(pi)} no necesita que la revivan.`;
      else {
        this.msg(`✨ ${Pets.petName(pi)} se levanta de nuevo.`, 'good');
        err = null;
      }
    } else err = this.healPetBy(pi, roll(this.rng, use.heal!).total, itemDef(it).name);
    if (!err) removeQty(p, itemUid, 1);
    return err;
  }

  /** Mejor objeto de curación (o de revivir) de la mochila para una mascota. */
  petCureItems(pi: Pets.PetInstance): ItemInstance[] {
    const ko = Pets.isKO(pi);
    return this.state.player.inventory.filter((x) => {
      const u = itemDef(x).use;
      return ko ? u?.petRevive !== undefined : !!u?.heal && u.petRevive === undefined;
    });
  }

  /** Habilidad de curación del jugador sobre una mascota (fuera de combate). Plegarias de vida revivirán a las heridas. */
  useSkillOnPet(skillId: string, petUid: string): string | null {
    if (this.inCombat) return 'Ahora no.';
    const sk = this.cls.skills.find((x) => x.id === skillId);
    const pi = Pets.findPet(this.state.pets, petUid);
    const pl = this.state.player;
    if (!sk || !pi) return 'No encuentro eso.';
    if (sk.unlockLevel > pl.level) return `Se desbloquea a nivel ${sk.unlockLevel}.`;
    const heal = sk.effects.find((e) => e.type === 'heal');
    if (!heal || heal.type !== 'heal') return `${sk.name} no cura.`;
    pl.res ??= fullRes(this.cls, pl.level);
    const plan = planPay(pl.res, sk);
    if (!plan.ok) return plan.reason;
    const amount = Math.max(1, roll(this.rng, heal.dice).total + (heal.stat ? abilityModifier(this.derived.stats[heal.stat]) : 0) + (heal.perLevel ?? 0) * pl.level);
    let err: string | null;
    if (Pets.isKO(pi)) {
      if (heal.revive === undefined) return `${Pets.petName(pi)} está herida: hace falta una plegaria de vida o un objeto que la reviva.`;
      Pets.revivePet(pi, heal.revive);
      this.msg(`✨ ${sk.name}: ${Pets.petName(pi)} se levanta.`, 'good');
      err = null;
    } else err = this.healPetBy(pi, amount, sk.name);
    if (!err) pay(pl.res, sk);
    return err;
  }

  /** Habilidades de curación de la clase usables sobre mascotas. */
  petHealSkills(): SkillDef[] {
    const lvl = this.state.player.level;
    return this.cls.skills.filter((s) => s.unlockLevel <= lvl && s.effects.some((e) => e.type === 'heal'));
  }

  /** Experiencia para una mascota (y avisos de nivel, movimientos y evolución). */
  givePetXp(amount: number, pi: Pets.PetInstance | null = this.petInstance): void {
    if (!pi || amount <= 0) return;
    const name = Pets.petName(pi);
    pi.bond = Math.min(100, pi.bond + 1);
    const gain = Pets.gainPetXp(pi, amount, Math.max(this.state.player.level + 2, 3));
    if (gain.levels > 0) {
      this.events.emit('petEvent', { kind: 'nivel', text: `¡${name} sube al nivel ${pi.level}!` });
      this.msg(`¡${name} sube al nivel ${pi.level}!`, 'good');
      const pu = this.mapPets.find((u) => u.uid === pi.uid);
      if (pu) this.pushFx({ kind: 'burst', x: pu.x, y: pu.y, radius: 1, color: '#80c0ff', t: 0, life: 0.6 });
    }
    for (const m of gain.learned) this.msg(`${name} aprende ${Pets.getMove(m)?.name ?? m}.`, 'good');
    if (pi.pendingMoves.length) this.events.emit('petEvent', { kind: 'movimiento', text: `${name} quiere aprender un movimiento nuevo.` });
    if (gain.levels > 0 && !pi.pendingEvolution && pi.declinedEvolutionAt !== pi.level && this.evoReady(pi)) pi.pendingEvolution = true;
    if (pi.pendingEvolution) { this.events.emit('petEvent', { kind: 'evolucion', text: `🧬 ¡${name} puede evolucionar!` }); this.msg(`🧬 ¡${name} puede evolucionar!`, 'good'); }
  }

  /** Reparte la XP del combate: completa a las que lucharon, la mitad al resto del equipo. */
  givePetXpSplit(res: BattleResult): void {
    const split = Pets.splitPetXp(this.state.pets, res.petXp, res.petBenchXp);
    for (const pi of this.petTeam) this.givePetXp(split[pi.uid] ?? 0, pi);
  }

  /** Aparece una criatura salvaje lejos del jugador. */
  spawnWildPet(speciesId: string, at?: Point): Enemy | null {
    const p = this.playerPos;
    let spot: Point | null = at ?? null;
    for (let i = 0; i < 60 && !spot; i++) {
      const x = this.rng.int(0, this.zone.width - 1);
      const y = this.rng.int(0, this.zone.height - 1);
      if (!this.freeForEnemy(x, y) || dist(x, y, p.x, p.y) < 6 || this.zone.exitAt(x, y)) continue;
      spot = { x, y };
    }
    if (!spot || !this.freeForEnemy(spot.x, spot.y)) return null;
    const lvl = wildLevel(speciesId, this.zone.def.level, this.rng.next(), this.rng.int(-1, 1));
    const e = createEnemy(wildEnemyDef(speciesId, lvl, this.rng.chance(SHINY_CHANCE)), spot.x, spot.y, this.rng);
    this.enemies.push(e);
    return e;
  }

  private noticedWild = new WeakSet<Enemy>();

  /** Aviso discreto al acercarte a una criatura salvaje vinculable (una vez por criatura). */
  private noticeWild(): void {
    const p = this.playerPos;
    for (const e of this.enemies) {
      if (!e.def.pet || this.noticedWild.has(e) || dist(e.x, e.y, p.x, p.y) > WILD_NOTICE_DIST) continue;
      this.noticedWild.add(e);
      const sp = Pets.getSpecies(e.def.pet.species);
      const rare = e.def.pet.shiny ? '✨ ¡Variante rara! ' : sp.rarity !== 'comun' ? '(rara) ' : '';
      this.msg(`🐾 ${rare}${sp.name} salvaje cerca.`, e.def.pet.shiny ? 'good' : 'info');
      Pets.markSeen(this.state.pets, sp.id);
      break;
    }
  }

  /** Mascota de una criatura del lugar: cría de nivel bajo (huevo) o ya cerca de evolucionar. */
  rewardPet(opts: { egg?: boolean; nearEvo?: boolean; shinyChance?: number } = {}): string | null {
    const gen = this.zone.def.generated;
    const ids = wildSpeciesIn(this.zone.def.dungeon?.id ?? this.zone.id, gen?.biome, gen?.place, 99).filter((id) => Pets.getSpecies(id).stage === 1);
    const pool = ids.length ? ids : [...PET_SPECIES.values()].filter((s) => s.catchable && s.stage === 1).map((s) => s.id);
    const id = this.pickWild(pool);
    const sp = Pets.getSpecies(id);
    const near = Pets.nearEvolutionLevel(sp);
    const level = opts.egg ? 1 : opts.nearEvo && near ? near : Math.max(2, Math.min(this.state.player.level, 6));
    const shiny = this.rng.chance(opts.shinyChance ?? SHINY_CHANCE);
    const pet = Pets.createPet(sp.id, level, shiny);
    Pets.markSeen(this.state.pets, sp.id);
    const where = Pets.addPet(this.state.pets, pet, Date.now());
    if (where === 'lleno') return 'La granja está llena: la criatura se marcha.';
    this.announceNewPet(where, `${shiny ? '✨ ' : ''}${sp.name}`);
    return null;
  }

  /** Da un caramelo de experiencia a una mascota (activa o del establo). */
  candyPet(uid: string): string | null {
    const p = this.state.player;
    const it = p.inventory.find((x) => itemDef(x).use?.candy);
    if (!it) return 'No tienes caramelos de experiencia.';
    const pets = this.state.pets;
    const pi = Pets.findPet(pets, uid);
    if (!pi) return 'Esa mascota no está aquí.';
    const gain = Pets.candyLevel(pi);
    if (!gain) return `${Pets.petName(pi)} ya está al máximo.`;
    removeQty(p, it.uid, 1);
    const name = Pets.petName(pi);
    this.msg(`🍬 ${name} sube al nivel ${pi.level}.`, 'good');
    for (const m of gain.learned) this.msg(`${name} aprende ${Pets.getMove(m)?.name ?? m}.`, 'good');
    if (pets.team.includes(pi)) {
      if (pi.pendingMoves.length) this.events.emit('petEvent', { kind: 'movimiento', text: `${name} quiere aprender un movimiento nuevo.` });
      if (pi.pendingEvolution) this.events.emit('petEvent', { kind: 'evolucion', text: `🧬 ¡${name} puede evolucionar!` });
    }
    return null;
  }

  /** Regala una mascota (recompensa de misión): activa si no llevas ninguna; si no, al establo. */
  givePet(speciesId: string, level: number, reason: string): void {
    const sp = Pets.getSpecies(speciesId);
    const pet = Pets.createPet(sp.id, level);
    Pets.markSeen(this.state.pets, sp.id);
    const where = Pets.addPet(this.state.pets, pet, Date.now());
    if (where === 'lleno') {
      this.msg(`${reason}: ${sp.name} quería unirse a ti, pero la granja está llena.`, 'warn');
      return;
    }
    this.announceNewPet(where, sp.name);
  }

  /** Aviso al ganar una mascota: al equipo, o a la granja de Tobías si el equipo está completo. */
  private announceNewPet(where: 'equipo' | 'granja', name: string): void {
    const text = where === 'granja' ? `Tu equipo está completo: ${name} se queda en la granja de Tobías.` : `¡${name} se une a ti!`;
    this.msg(text, 'good');
    this.events.emit('petEvent', { kind: 'vinculo', text: `🐾 ${text}` });
    if (where === 'equipo') this.spawnPet();
  }

  /** Elige la mascota inicial en el establo. */
  chooseStarter(speciesId: string): string | null {
    if (this.state.pets.starterChosen) return 'Ya elegiste tu primera mascota.';
    const sp = Pets.getSpecies(speciesId);
    if (!sp.starter) return 'Esa criatura no se ofrece como inicial.';
    const pet = Pets.createPet(sp.id, 2);
    this.state.pets.starterChosen = true;
    this.state.flags['mascota_inicial'] = true;
    Pets.addPet(this.state.pets, pet, Date.now());
    this.spawnPet();
    this.msg(`¡${sp.name} será tu compañera de aventuras!`, 'good');
    // Regalo de Tobías: runas para la primera captura.
    const runes = createItem('runa_vinculo', 'comun', this.rng, { qty: 3 });
    const left = addItem(this.state.player, runes);
    if (left > 0) this.dropLoot(this.playerPos.x, this.playerPos.y, [{ ...runes, qty: left }], 0);
    this.msg('Tobías: «Toma, 3 Runas de vínculo. Debilita a una criatura salvaje y usa 🔮 cuando esté baja de vida.»', 'good');
    this.msg('Tobías: «En el Bosque Sombrío viven guijarrines. Vuelve a hablar conmigo: tengo un encargo para ti.»', 'info');
    this.events.emit('questsChanged', {});
    return null;
  }

  /** Deja una mascota del equipo en la granja (entrena allí). */
  depositPet(uid: string): string | null {
    const err = Pets.depositPet(this.state.pets, uid, Date.now());
    if (!err) this.spawnPet();
    return err;
  }

  /** Trae una mascota de la granja al equipo (con `swapUid`, cambiándola por una del equipo). */
  withdrawPet(uid: string, swapUid?: string): string | null {
    const err = Pets.withdrawPet(this.state.pets, uid, swapUid);
    if (!err) this.spawnPet();
    return err;
  }

  /** Mueve una mascota en el orden del equipo. */
  movePetInTeam(uid: string, dir: -1 | 1): void {
    if (Pets.moveInTeam(this.state.pets, uid, dir)) this.spawnPet();
  }

  /** Aplica el entrenamiento del establo por el tiempo real transcurrido. */
  trainStable(now = Date.now()): Pets.TrainingReport[] {
    return Pets.trainStable(this.state.pets, now, this.state.player.level);
  }

  resolvePetMove(move: string, forget: string | null, uid?: string): void {
    const pi = this.petByUid(uid);
    if (!pi) return;
    Pets.resolveMove(pi, move, forget);
    if (forget) this.msg(`${Pets.petName(pi)} olvida ${Pets.getMove(forget)?.name ?? forget} y aprende ${Pets.getMove(move)?.name ?? move}.`, 'good');
  }

  /** Especies salvajes de la zona actual (id, bioma y lugar procedurales, nivel de la zona). */
  private wildHere(habitat: string): string[] {
    const gen = this.zone.def.generated;
    return wildSpeciesIn(habitat, gen?.biome, gen?.place, this.zone.def.level);
  }

  /** Acaricia a la mascota activa (+3 de vínculo cada 30 min). */
  caressPet(uid?: string): string {
    const pi = uid ? Pets.findPet(this.state.pets, uid) : this.petInstance;
    if (!pi) return 'No llevas mascota.';
    if (!Pets.caress(pi, Date.now())) return `${Pets.petName(pi)} ya ha recibido cariño hace poco.`;
    return `${Pets.petName(pi)} se acurruca contigo. Vínculo ${Math.round(pi.bond)}.`;
  }

  /** Entorno de las condiciones de evolución: hora, bioma, lugar y el resto del equipo. */
  evoEnv(pi?: Pets.PetInstance | null): Pets.EvoEnv {
    const z = this.zone.def;
    const gen = z.generated;
    return {
      night: z.kind === 'dungeon' ? 0.8 : nightAmount(this.state.turn),
      biome: gen?.biome,
      place: z.dungeon ? 'mazmorra' : gen?.place,
      allies: this.petTeam.filter((x) => x !== pi),
    };
  }

  /** Contexto para `Evo.*` (objetos de la mochila + entorno). */
  evoCtx(pi?: Pets.PetInstance | null): Evo.EvoCtx {
    const pl = this.state.player;
    return { hasItem: (id) => countItem(pl, id) > 0, itemName: (id) => getItem(id)?.name ?? id, env: this.evoEnv(pi) };
  }

  /** ¿Puede evolucionar ya (alguna rama con todo cumplido)? */
  evoReady(pi: Pets.PetInstance): boolean {
    return Evo.readyBranches(pi, this.evoCtx(pi)).length > 0;
  }

  /** Aviso discreto cuando una mascota pasa a poder evolucionar (hora, lugar, objeto...). Se llama a menudo. */
  private evoSeen = new Set<string>();
  scanEvolutions(): void {
    for (const pi of this.petTeam) {
      const keys = Evo.readyBranches(pi, this.evoCtx(pi)).map((e) => `${pi.uid}:${e.species}`);
      const fresh = keys.filter((k) => !this.evoSeen.has(k));
      for (const k of [...this.evoSeen]) if (k.startsWith(`${pi.uid}:`) && !keys.includes(k)) this.evoSeen.delete(k);
      for (const k of keys) this.evoSeen.add(k);
      if (fresh.length && !pi.pendingEvolution) this.msg(`🧬 ${Pets.petName(pi)} puede evolucionar (Mascotas > Evoluciones).`, 'good');
    }
  }

  /**
   * Evoluciona (comprueba condiciones y consume el objeto). Devuelve el resultado detallado para la
   * ceremonia o un texto de error. Registra la colección y avisa de los logros.
   */
  requestEvolution(to: string, uid?: string): Pets.EvolveResult | string {
    const pi = this.petByUid(uid);
    if (!pi) return 'No llevas mascota.';
    const ctx = this.evoCtx(pi);
    const e = (Pets.getSpecies(pi.species).evolutions ?? []).find((x) => x.species === to);
    if (!e) return 'Esa evolución no existe.';
    const missing = Evo.evoMissing(pi, e, ctx);
    if (missing.length) return `Te falta: ${missing.join(', ')}.`;
    const pl = this.state.player;
    if (e.item) {
      const stack = pl.inventory.find((x) => x.id === e.item);
      if (!stack || !removeQty(pl, stack.uid, 1)) return 'Te falta el objeto.';
    }
    const before = Pets.getSpecies(pi.species).name;
    const res = Pets.evolveDetailed(pi, to, () => true, ctx.env);
    if (!res) return 'Aún no cumple las condiciones.';
    const pets = this.state.pets;
    Pets.markSeen(pets, res.to.id);
    if (!pets.caught.includes(res.to.id)) pets.caught.push(res.to.id);
    const evolved = (pets.evolved ??= []);
    const first = evolved.length === 0;
    if (!evolved.includes(res.to.id)) evolved.push(res.to.id);
    this.msg(`¡${before} ha evolucionado en ${res.to.name}!`, 'good');
    if (first) this.msg('🏆 Primera evolución registrada en tu colección.', 'good');
    else if (res.special) this.msg(`🏆 Forma especial lograda: ${res.to.name}.`, 'good');
    this.sfx('nivel');
    return res;
  }

  /** Evoluciona con un objeto (piedra): comprueba condiciones y lo consume. */
  evolvePetWithItem(to: string, uid?: string): string | null {
    const r = this.requestEvolution(to, uid);
    return typeof r === 'string' ? r : null;
  }

  /** Compra una piedra de evolución en el establo. */
  buyStone(id: string): string | null {
    const def = getItem(id);
    const pl = this.state.player;
    if (!def) return 'Objeto desconocido.';
    if (pl.gold < def.value) return 'No tienes oro suficiente.';
    const left = addItem(pl, createItem(id, 'comun', this.rng, { qty: 1 }));
    if (left > 0) return 'Mochila llena.';
    pl.gold -= def.value;
    return null;
  }

  /** Evoluciona sin comprobar condiciones externas (herramientas y pruebas). */
  evolvePet(to?: string, uid?: string): Pets.PetInstance | null {
    const pi = this.petByUid(uid);
    if (!pi) return null;
    const before = Pets.getSpecies(pi.species).name;
    const res = Pets.evolveDetailed(pi, to, undefined, this.evoEnv(pi));
    if (res) {
      Pets.markSeen(this.state.pets, res.to.id);
      if (!this.state.pets.caught.includes(res.to.id)) this.state.pets.caught.push(res.to.id);
      const ev = (this.state.pets.evolved ??= []);
      if (!ev.includes(res.to.id)) ev.push(res.to.id);
      this.msg(`¡${before} ha evolucionado en ${res.to.name}!`, 'good');
      this.sfx('nivel');
    }
    return pi;
  }

  declinePetEvolution(uid?: string): void {
    const pi = this.petByUid(uid);
    if (pi) Pets.declineEvolution(pi);
  }

  // ======================================================== diálogos y tiradas
  /** Bonificador del jugador en una habilidad. */
  skillBonusOf(skill: SkillKey): number {
    return skillBonus(this.state.player, skill);
  }

  /** Prueba de habilidad de un diálogo: d20 + bonificador contra la CD (con animación). */
  dialogCheck(skill: SkillKey, dc: number): CheckResult {
    const bonus = this.skillBonusOf(skill);
    const natural = this.rng.int(1, 20);
    const total = natural + bonus;
    const success = natural === 20 || (natural !== 1 && total >= dc);
    this.events.emit('dice', {
      label: SKILLS[skill].name, natural, bonus, total, target: dc, targetLabel: 'CD',
      outcome: natural === 20 ? 'crit' : natural === 1 ? 'fumble' : success ? 'success' : 'fail',
    });
    this.sfx(success ? 'moneda' : 'fallo');
    return { success, natural, total, bonus, dc };
  }

  /** Descuento (%) que tienes en una tienda gracias a tus diálogos. */
  shopDiscount(shopId: string): number {
    const rep = SHOPS.has(shopId) ? this.shopRep(shopId).discount : 0;
    return Math.max(0, Math.min(50, Number(this.state.flags[`descuento:${shopId}`] ?? 0) + rep + bagDiscount(this.state.player)));
  }

  /** Memoria de conversaciones con un PNJ (guardada en las banderas, sin cambiar el formato de guardado). */
  talkMemory(npcId: string): { talks: number; since: number | null } {
    const t = this.state.flags[`charla_t:${npcId}`];
    return { talks: Number(this.state.flags[`charla:${npcId}`] ?? 0), since: t === undefined ? null : this.state.turn - Number(t) };
  }

  /** Saludo del PNJ según hora, reputación, memoria, misión activa y quién eres. Anota la charla. */
  greeting(npc: { id: string; title?: string }): Greeting {
    const mem = this.talkMemory(npc.id);
    const entries = Quests.questsForNpc(this.state, npc.id).map((x) => ({ status: x.status, turnIn: x.quest.turnIn ?? x.quest.giver, giver: x.quest.giver }));
    const p = this.state.player;
    const board = this.refreshBoardFor(npc.id);
    const g = greet({
      npcId: npc.id, ...(npc.title ? { title: npc.title } : {}), night: this.zone.def.kind === 'dungeon' ? 0.8 : nightAmount(this.state.turn),
      attitude: this.attitude(npc.id), talks: mem.talks, since: mem.since, level: p.level, classId: p.classId,
      ...(p.background ? { background: p.background } : {}), quest: questMoodFor(entries, npc.id),
    }, this.state.turn);
    this.state.flags[`charla:${npc.id}`] = mem.talks + 1;
    this.state.flags[`charla_t:${npc.id}`] = this.state.turn;
    return board ? { ...g, text: `${g.text}\n${board}` } : g;
  }

  /** Reputación y rango en el gremio (v0.37.3). */
  guildStatus(): GuildStatus {
    return guildStatusOf(Number(this.state.flags[BOARD_FLAG] ?? 0));
  }

  /** Si `npcId` es un tablón del gremio, renueva su tanda de contratos y devuelve una línea de estado. */
  private refreshBoardFor(npcId: string): string | null {
    if (npcId !== 'tablon_ceniza' && !npcId.endsWith(':tablon')) return null;
    const zid = npcId === 'tablon_ceniza' ? 'puerto_ceniza' : npcId.slice(0, -':tablon'.length);
    const st = this.guildStatus();
    refreshBoard(zid, npcId, this.state.player.level, this.state.turn, st.rep, (id) => !!this.state.quests[id]);
    const left = turnsToRenew(this.state.turn);
    const next = st.next ? ` · próximo rango ${st.next.letter}: ${st.next.rep} rep.` : ' · rango máximo';
    return `Rango del gremio: ${st.letter} (${st.title}) · ${st.rep} rep.${next} Nuevos contratos en ${left} turnos.`;
  }

  /** Actitud de un PNJ hacia ti (por defecto 0). */
  attitude(npcId: string): number {
    return Number(this.state.flags[`actitud:${npcId}`] ?? 0);
  }

  /**
   * Aplica las consecuencias de un nodo de diálogo. Devuelve true si hay que
   * cerrar el diálogo (empieza una pelea).
   */
  applyDialogEffects(node: DialogNode): boolean {
    if (!node.effects?.length) return false;
    if (node.once) {
      if (this.state.flags[node.once]) return false;
      this.state.flags[node.once] = true;
    }
    const p = this.state.player;
    let close = false;
    for (const ef of node.effects) {
      switch (ef.type) {
        case 'gold':
          p.gold = Math.max(0, p.gold + ef.amount);
          this.msg(ef.amount >= 0 ? `+${ef.amount} de oro.` : `Pagas ${-ef.amount} de oro.`, ef.amount >= 0 ? 'good' : 'info');
          if (ef.amount > 0) this.sfx('moneda');
          break;
        case 'item': {
          const it = createItem(ef.item, 'comun', this.rng, { qty: ef.qty ?? 1, level: p.level });
          const left = addItem(p, it);
          if (left > 0) this.dropLoot(this.playerPos.x, this.playerPos.y, [{ ...it, qty: left }], 0);
          this.msg(`Recibes: ${itemDef(it).name}${(ef.qty ?? 1) > 1 ? ` ×${ef.qty}` : ''}.`, 'good');
          break;
        }
        case 'xp':
          this.gainXp(ef.amount, 'buena decisión');
          break;
        case 'flag':
          this.state.flags[ef.flag] = ef.value ?? true;
          break;
        case 'discount': {
          const key = `descuento:${ef.shop}`;
          this.state.flags[key] = Math.max(Number(this.state.flags[key] ?? 0), ef.pct);
          this.msg(`Descuento del ${ef.pct} % en esta tienda.`, 'good');
          break;
        }
        case 'fight': {
          const pos = this.playerPos;
          for (let i = 0; i < (ef.count ?? 1); i++) {
            const spot = this.freeSpotNear(pos, 2);
            const e = spot ? this.spawnEnemy(ef.enemy, spot.x, spot.y) : null;
            if (e) e.alerted = true;
          }
          this.msg('¡Pelea!', 'warn');
          close = true;
          break;
        }
        case 'approval':
          this.changeApproval(ef.companion, ef.amount);
          break;
        case 'attitude': {
          const key = `actitud:${ef.npc}`;
          this.state.flags[key] = Number(this.state.flags[key] ?? 0) + ef.amount;
          break;
        }
        case 'recruit':
          this.recruitCompanion(ef.companion);
          break;
        case 'heal':
          p.hp = p.maxHp;
          this.msg('Te sientes mucho mejor.', 'good');
          break;
        case 'quest':
          this.acceptQuest(ef.quest);
          break;
        case 'hurt': {
          const dmg = Math.max(1, Math.round((p.maxHp * ef.pct) / 100));
          const real = Math.min(dmg, Math.max(0, p.hp - 1));
          p.hp -= real;
          if (real > 0) this.floatText(this.playerPos.x, this.playerPos.y, `-${real}`, '#ff6050');
          this.msg(`Pierdes ${real} PV.`, 'warn');
          break;
        }
        case 'restore': {
          const hp0 = p.hp;
          p.hp = Math.min(p.maxHp, p.hp + Math.round((p.maxHp * ef.pct) / 100));
          restoreResource(p.res ??= fullRes(this.cls, p.level), this.cls, p.level, ef.pct / 4);
          if (p.hp > hp0) this.floatText(this.playerPos.x, this.playerPos.y, `+${p.hp - hp0}`, '#60e070');
          this.msg('Recuperas fuerzas.', 'good');
          break;
        }
        case 'ambush': {
          const g = this.spawnGroup();
          for (const e of g) e.alerted = true;
          if (ef.surprise) this.forceSurprise = true;
          if (g.length) { this.msg('⚠ ¡Emboscada!', 'warn'); close = true; }
          break;
        }
        case 'treasure': {
          const gz = this.zone.def;
          const table = (gz.generated && BIOMES.get(gz.generated.biome)?.chestLoot) || 'cofre';
          const spot = this.freeSpotNear(this.playerPos, 2) ?? this.playerPos;
          for (let i = 0; i < (ef.rolls ?? 1); i++) {
            const loot = rollLoot(this.rng, table, Math.max(1, gz.level), { playerLevel: p.level, classId: p.classId, luck: 1 });
            this.dropLoot(spot.x, spot.y, loot.items, loot.gold);
          }
          this.msg('💎 Hay un botín a tus pies.', 'good');
          break;
        }
        case 'pet': {
          const err = this.rewardPet({ ...(ef.egg ? { egg: true } : {}), ...(ef.nearEvo ? { nearEvo: true } : {}), ...(ef.shinyChance !== undefined ? { shinyChance: ef.shinyChance } : {}) });
          if (err) this.msg(err, 'warn');
          break;
        }
        case 'escort':
          this.startEventEscort();
          break;
        case 'slots': {
          const rs = (p.res ??= fullRes(this.cls, p.level));
          const got = recoverLevels(rs, p.classId, p.level, ef.levels) || restoreResource(rs, this.cls, p.level, ef.levels * 4);
          this.msg(got > 0 ? '✨ Recuperas energía: vuelven ranuras o usos.' : 'Te sientes con las fuerzas intactas.', 'good');
          break;
        }
        case 'boon': {
          const rs = (this.state.rest ??= newRestState());
          rs.boons = [...rs.boons.filter((b) => b.id !== ef.id), { id: ef.id, label: ef.label, stat: ef.stat, amount: ef.amount, turns: ef.turns }].slice(-3);
          this.msg(`${ef.amount >= 0 ? '✦' : '☾'} ${ef.label}: ${ef.amount >= 0 ? '+' : ''}${ef.amount} ${ef.stat === 'ca' ? 'CA' : ef.stat} en el próximo combate.`, ef.amount >= 0 ? 'good' : 'warn');
          break;
        }
        case 'bond': {
          const id = this.state.party?.active;
          if (id) this.changeApproval(id, ef.amount);
          break;
        }
      }
    }
    // Algún PNJ puede aparecer o desaparecer (p. ej. el prisionero liberado).
    this.npcs = npcsInZone(this.zone.id, this.state.flags);
    this.events.emit('questsChanged', {});
    return close;
  }

  /** PNJ que representa al compañero (para hablar con él cuando te acompaña). */
  companionNpc(): NpcDef | null {
    const def = this.companionDef;
    return def ? (NPCS.get(def.npc) ?? null) : null;
  }
}

/** Color del polvo/salpicadura al pisar según el suelo (puro). */
export function stepDustColor(id?: string): string {
  const t = id ?? '';
  if (/water|agua|river|rio|swamp/i.test(t)) return '#9ad0f0';
  if (/snow|nieve|ice/i.test(t)) return '#f0f6ff';
  if (/grass|hierba|prado|forest|bosque/i.test(t)) return '#8cc860';
  if (/sand|arena|desert/i.test(t)) return '#e0c890';
  if (/mud|barro/i.test(t)) return '#7a5a3a';
  return '#c8c0b4';
}
