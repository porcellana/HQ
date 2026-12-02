/**
 * ESCENA DE BATALLA 3D (estilo Final Fantasy, vista lateral) — capa de presentación
 * -----------------------------------------------------------------------------
 * La lógica vive en src/game/battle/battle.ts (sin DOM). Esta escena:
 *   - dibuja un diorama 3D del bioma con los combatientes como modelos animados
 *     (grupo a la DERECHA, enemigos a la IZQUIERDA), sombras, auras y partículas;
 *   - reproduce el guion de eventos de la batalla (el atacante avanza y golpea,
 *     el objetivo reacciona, proyectiles, explosiones elementales, hit-stop,
 *     números flotantes, desintegración al morir);
 *   - ofrece el menú táctil compacto: Atacar, Habilidad, Objeto, Defender, Huir.
 * Sin carteles grandes ni zoom brusco de cámara.
 */
import { PET_SPECIES } from '@/data/registry';
import type { DamageType, PetMoveDef } from '@/data/schema';
import type { SfxId } from '@/game/game';
import type { Game } from '@/game/game';
import { Battle, PET_TYPE_COLOR, SPELL_COLORS, type BattleEvent, type BattleResult, type Combatant, type TargetKind } from '@/game/battle/battle';
import { biomeOf, type Biome } from '@/game/battle/biome';
import { STATUS_INFO } from '@/game/combat/status';
import { turnBarPlan } from '@/game/battle/turnbar';
import { bondBlock } from './bondCard';
import type { ItemDef } from '@/data/schema';
import { runeSpec } from '@/game/pets/runes';
import { GOOD_CHANCE, TONE_COLOR, captureInfo, foeOdds, toneOf } from '@/game/pets/captureInfo';
import { LEVEL_COLOR, levelOf, levelTone, unitInfo } from '@/game/battle/info';
import {
  ITEM_CATS, SKILL_CATS, describeAttack, describeItem, describePetMove, describeSkill, describeStatus, fleeChance, itemCategory, skillCategory, usedCats,
  type Card,
} from '@/game/battle/describe';
import { derive } from '@/game/rules/derived';
import { tierBadge, tierOf } from '@/game/rules/slots';
import { resBar } from './slotBar';
import { attachHold, hideCard } from './propCard';
import { itemDef } from '@/game/items/items';
import * as Pets from '@/game/pets/pets';
import { crowdScale, formation } from '@/game/battle/formation';
import { compactLabels, separateLabels, type LabelBox } from '@/ui/labelLayout';
import { Battle3D, STAGE_CENTER, type BattleTheme, type Projectile, type UnitDraw } from '@/gfx/world3d/battle3d';
import { getActiveWeather, WeatherFx } from '@/gfx/world3d/weather';
import { drawWeather } from '@/gfx/world3d/weatherDraw';
import { QUALITY, type Quality } from '@/gfx/world3d/quality';
import { buildStage, stagePlans, type StagePlan } from '@/gfx/world3d/gpumem';
import { diag } from '@/game/diag/runtime';
import { gpuCode } from '@/game/diag/log';
import { StageTimer, Watchdog } from '@/game/diag/budget';
import { nightAmount } from '@/gfx/viewconst';
import { clockAt, dayClock } from '@/gfx/world3d/daycycle';
import { Fx3D, buffBurst, critBurst, dissolveDust, explosion, healBurst, impact, shockRing, statusPuff, trailPuff } from '@/gfx/world3d/fx3d';
import { beastRig, humanoidRig, type Rig } from '@/gfx/world3d/models';
import type { AnimState } from '@/gfx/world3d/anim';
import { rigPortrait, speciesPortrait } from '@/gfx/world3d/studio';
import { itemIconElement } from '@/gfx/items';
import type { HumanoidColors } from '@/gfx/look';
import { ambientPos, ambientSpec, attackKind, damageStyle, elementOf, ghostStep, healStyle, hitStop, hpColor, rankOf, numMotion, damageScale, missStyle, type AmbientSpec, type NumKind, type NumStyle } from '@/gfx/battleFx';
import { drawAura, drawCritStar, drawExplosion, drawHealLight, drawShock, drawSlash, drawThrust, makeVignette } from './battleFxDraw';
import { h } from './dom';
import './v023.css';
import { sheetDrag } from './touch';
import { CaptureDirector, type CaptureView } from './captureScene';
import type { CaptureMode } from '@/gfx/world3d/capture3d';
import { lootSummary } from './lootSummary';

export type FxLevel = 'completos' | 'reducidos' | 'minimos';
const LEVEL_DENSITY: Record<FxLevel, number> = { completos: 1, reducidos: 0.5, minimos: 0.2 };

export interface BattleSceneDeps {
  root: HTMLElement;
  game: Game;
  battle: Battle;
  heroColors: HumanoidColors;
  speed: 'normal' | 'rapida';
  fx: FxLevel;
  quality: Quality;
  /** Animaciones de captura: completa / corta / sin (v0.21.1). */
  captureMode?: CaptureMode;
  /** Señalar criaturas vinculables (v0.22.1). */
  showBindable?: boolean;
  /** Modo simple directo (modo seguro, ajuste o apertura con poca memoria) y tope de resolución/partículas (v0.35.2). */
  preferFlat?: boolean;
  maxDpr?: number;
  fxScale?: number;
  /** Segundos máximos de arranque antes de caer al modo simple. */
  watchdogS?: number;
  sfx(id: SfxId, rate?: number): void;
  vibrate(ms: number): void;
  /** Se pulsó «Continuar» tras la victoria/derrota (la partida aplica el resultado). */
  onFinish(): void;
}

const IMPACT_SFX: Record<DamageType, SfxId> = {
  cortante: 'imp_tajo', perforante: 'imp_contundente', contundente: 'imp_contundente', fuego: 'imp_fuego', frio: 'imp_hielo',
  rayo: 'imp_rayo', veneno: 'imp_veneno', sagrado: 'imp_sagrado', necrotico: 'imp_sombra', arcano: 'imp_sombra',
};

/** Variante del suelo de batalla según el bioma del mundo. */
function themeOf(b: string | undefined): BattleTheme | undefined {
  return b === 'nieve' || b === 'desierto' || b === 'pantano' || b === 'costa' ? b : undefined;
}

const tops = new WeakMap<Rig, number>();
/** Altura real del modelo (punto más alto de sus mallas): ancla de la etiqueta. */
function topOf(rig: Rig): number {
  let t = tops.get(rig);
  if (t === undefined) {
    t = 0.2;
    for (const p of rig.parts) for (let i = 1; i < p.mesh.length; i += 10) t = Math.max(t, p.mesh[i]! + p.pivot[1]);
    // Los cuernos y alas muy altos no deben alejar la etiqueta: se limita a la altura del modelo + 40 %.
    t = Math.min(t, rig.height * 1.4 + 0.1);
    tops.set(rig, t);
  }
  return t;
}

interface Unit {
  id: string;
  c: Combatant;
  rig: Rig;
  /** Clave para el retrato del orden de turnos. */
  key: string;
  scale: number;
  /** Posición en el mundo (se desliza hacia la de destino). */
  wx: number;
  wz: number;
  twx: number;
  twz: number;
  /** Posición base de los pies en pantalla (px) y desplazamiento de animación (px); `lift` = salto en px. */
  hx: number;
  hy: number;
  x: number;
  y: number;
  ox: number;
  oy: number;
  lift: number;
  /** Píxeles de alto / 16 (las proporciones de los efectos 2D se miden con esto). */
  k: number;
  big: boolean;
  phase: number;
  flash: number;
  shake: number;
  alpha: number;
  dissolve: number;
  hpShown: number;
  maxHp: number;
  hpTarget: number;
  dead: boolean;
  /** Mensaje de nombre (enemigos). */
  name: string;
  enter: number;
  /** Estela de daño de la barra de vida y deformación al golpear. */
  hpGhost: number;
  squash: number;
  /** Animación en curso. */
  st: AnimState;
  stT: number;
  stDur: number;
  /** Familia del enemigo (animaciones propias). */
  variant?: string;
  /** Posición vertical suavizada de la etiqueta. */
  ly?: number;
  /** Aura de color forzada (enfado de la bestia tras una captura fallida) y color de desintegración. */
  aura?: string | undefined;
  dissolveCol?: string | undefined;
}

interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  t: number;
  life: number;
  pop: number;
  kind: NumKind;
  drift: number;
}

/** Efecto temporal en pantalla (explosiones, luz...). */
interface Fx {
  t: number;
  life: number;
  draw(ctx: CanvasRenderingContext2D, k: number): void;
}

type Sheet = 'skills' | 'items' | 'orders' | 'pmoves';

interface Tween {
  t: number;
  d: number;
  fn(k: number): void;
  done(): void;
}

const ease = (k: number) => 1 - (1 - k) * (1 - k);

export class BattleScene {
  readonly el: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly stage: HTMLDivElement;
  private readonly msgEl: HTMLDivElement;
  private readonly orderEl: HTMLDivElement;
  private readonly partyEl: HTMLDivElement;
  private readonly menuEl: HTMLDivElement;
  private readonly drawerEl: HTMLDivElement;
  private readonly tabsEl: HTMLDivElement;
  private readonly gridEl: HTMLDivElement;
  private readonly headEl: HTMLDivElement;
  private readonly pickEl: HTMLDivElement;
  private keyFn: (e: KeyboardEvent) => void;
  private tabMem: Record<string, string> = {};
  private readonly panelEl: HTMLDivElement;
  private readonly btns: Record<'attack' | 'skill' | 'item' | 'defend' | 'flee', HTMLButtonElement>;
  private btnParts: Partial<Record<keyof BattleScene['btns'], { ico: HTMLElement; label: HTMLElement }>> = {};
  /** Barra de la mascota que actúa (v0.23). */
  private petBarEl!: HTMLDivElement;
  private dockEl!: HTMLDivElement;
  private units = new Map<string, Unit>();
  private fx3: Fx3D;
  private floats: FloatText[] = [];
  private fxs: Fx[] = [];
  /** Proyectiles 3D de este fotograma (se rellenan a diario desde las animaciones). */
  private projectiles: Projectile[] = [];
  private hitStopT = 0;
  private screenFlash = 0;
  private vignette: HTMLCanvasElement | null = null;
  private amb: AmbientSpec;
  private tweens: Tween[] = [];
  /** Cinemática de captura en curso (v0.21.1). */
  private cap: CaptureDirector | null = null;
  private glCanvas: HTMLCanvasElement;
  private b3: Battle3D;
  private biome: Biome;
  private W = 0;
  private H = 0;
  private dpr = 1;
  private time = 0;
  private raf = 0;
  private last = 0;
  private destroyed = false;
  private density: number;
  private speedK: number;
  private activeId = '';
  private lastAtk: { kind: ReturnType<typeof attackKind>; el: ReturnType<typeof elementOf>; color: string; from: string } | null = null;
  private shakeMag = 0;
  private shakeT = 0;
  private tint: { color: string; a: number } | null = null;
  private wipe = 0;
  private msgTimer = 0;
  private ro: ResizeObserver | null = null;
  // Entrada del jugador
  private choose: (() => void) | null = null;
  private targeting: { kind: TargetKind; valid: Set<string>; run(id: string): { ok: boolean; error?: string } } | null = null;
  private drawer: Sheet | null = null;
  private finished = false;
  private plan: StagePlan;
  /** Intentos que hicieron falta para crear la escena (1 = a la primera). */
  attempts = 1;
  private wfx = new WeatherFx();
  private rows = new Map<string, { el: HTMLElement; hp: HTMLElement; hpTx: HTMLElement; mp?: HTMLElement; mpTx?: HTMLElement; st: HTMLElement; turn: HTMLElement }>();

  /** Tiempos por etapa del arranque (diagnóstico). */
  readonly timer = new StageTimer(() => performance.now());
  private dog: Watchdog;
  private readyWaiters: Array<() => void> = [];
  everReady = false;
  private slowFrames = 0;
  private retries: StagePlan[] = [];

  constructor(private readonly d: BattleSceneDeps) {
    diag.stage('batalla: escena');
    this.dog = new Watchdog(() => performance.now(), (d.watchdogS ?? 14) * 1000);
    const zone = d.game.zone.def;
    this.biome = biomeOf({ id: zone.id, kind: zone.kind, ...(zone.darkness !== undefined ? { darkness: zone.darkness } : {}), dungeon: zone.dungeon, generated: zone.generated });
    this.amb = ambientSpec(this.biome);
    this.density = LEVEL_DENSITY[d.fx];
    this.fx3 = new Fx3D(this.density);
    this.speedK = d.speed === 'rapida' ? 0.55 : 1;
    this.canvas = h('canvas', { class: 'b-canvas' });
    this.ctx = this.canvas.getContext('2d')!;
    this.msgEl = h('div', { class: 'b-msg' });
    this.orderEl = h('div', { class: 'b-order' });
    const z = d.game.zone;
    const outdoor = z.def.kind === 'town' || z.def.kind === 'wild' || z.def.kind === 'world';
    const seed = (z.id.length * 7 + d.game.state.turn) & 255;
    const night = outdoor ? nightAmount(d.game.state.turn) : 0;
    const clock = outdoor ? dayClock(d.game.state.turn) : clockAt(0.3, 0);
    const memGb = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
    let plans = stagePlans(d.quality, { dpr: Math.min(d.maxDpr ?? 2, window.devicePixelRatio || 1), ...(memGb !== undefined ? { memoryGb: memGb } : {}) }, d.battle.combatants.length);
    if (d.preferFlat) plans = plans.filter((p) => p.mode === 'flat');
    this.timer.mark('interfaz');
    // Escalera de reintentos: calidad pedida → Baja sin AA → modo simple 2D (siempre jugable).
    const built = buildStage(plans, (plan) => {
      diag.stage(`batalla: contexto ${plan.mode}/${plan.quality}`);
      const gc = h('canvas', { class: 'b-gl' });
      const b3 = new Battle3D(gc, this.biome, seed, night, QUALITY[plan.quality], clock, themeOf(z.def.generated?.biome), plan);
      b3.onStep = (l) => diag.stage(`batalla: ${l}`);
      return { b3, gc };
    });
    this.retries = plans.slice(built.attempts);
    this.timer.mark('contexto');
    for (const e of built.errors) diag.note('fallback', `Plan descartado: ${e}`, gpuCode(/memoria|OUT_OF/i.test(e) ? 'OOM' : 'GLE', built.attempts));
    this.b3 = built.stage.b3;
    this.glCanvas = built.stage.gc;
    this.plan = built.plan;
    this.density *= built.plan.fxMul * (d.fxScale ?? 1);
    this.fx3 = new Fx3D(this.density);
    this.attempts = built.attempts;
    this.b3.onLost = () => this.degrade();
    this.infoBtn = h('button', { class: 'b-info-btn', text: 'ⓘ', onClick: () => this.toggleInfo(), attrs: { 'aria-label': 'Información de combatientes' } });
    this.infoEl = h('div', { class: 'b-info' });
    this.stage = h('div', { class: 'b-stage' }, [this.glCanvas, this.canvas, this.orderEl, this.msgEl, this.infoBtn, this.infoEl]);
    this.partyEl = h('div', { class: 'b-party' });
    const mk = (key: keyof BattleScene['btns'], ico: string, label: string, fn: () => void) => {
      const ic = h('span', { class: 'ico', text: ico });
      const lb = h('span', { text: label });
      const b = h('button', { class: `b-btn b-${key}`, onClick: fn, attrs: { 'aria-label': label } }, [ic, lb]);
      this.btnParts[key] = { ico: ic, label: lb };
      return b;
    };
    this.btns = {
      attack: mk('attack', '⚔️', 'Atacar', () => this.onAttack()),
      skill: mk('skill', '✨', 'Habilidad', () => this.toggleDrawer('skills')),
      item: mk('item', '🎒', 'Objeto', () => this.toggleDrawer('items')),
      defend: mk('defend', '🛡️', 'Defender', () => this.tapFx(() => this.run(() => { const pc = d.battle.petTurn(); return pc ? d.battle.petAct(pc.pet!.uid, { kind: 'defend' }) : d.battle.defend(); }))),
      flee: mk('flee', '🏃', 'Huir', () => this.onFlee()),
    };
    this.btns.attack.title = 'Atacar (1)'; this.btns.skill.title = 'Habilidad (2)'; this.btns.item.title = 'Objeto (3)'; this.btns.defend.title = 'Defender (4)'; this.btns.flee.title = 'Huir (5)';
    attachHold(this.btns.attack, () => { const pc = d.battle.petTurn(); return pc ? describePetMove(d.battle.petBasicMove(pc), d.battle.petStatsNow(pc)) : describeAttack(d.game.state.player); });
    attachHold(this.btns.defend, () => {
      const pc = d.battle.petTurn();
      return { icon: '🛡️', name: 'Defender', kind: 'Acción', description: pc ? `${pc.name} se protege hasta su próximo turno.` : 'Te proteges hasta tu próximo turno.', chips: [], lines: [{ tone: 'good', text: '+2 CA hasta su próximo turno' }, { tone: 'info', text: pc ? 'Pasa el turno' : 'Pasas el turno' }] };
    });
    attachHold(this.btns.skill, () => {
      const pc = d.battle.petTurn();
      return pc ? { icon: '✨', name: 'Movimientos', kind: 'Acción de mascota', description: `Poderes de ${pc.name} por tipo: coste de recarga, efectos y alcance. ★ marca lo que elegiría la IA.`, chips: [], lines: [] } : null;
    });
    attachHold(this.btns.flee, () => this.fleeCard());
    this.menuEl = h('div', { class: 'b-menu' }, Object.values(this.btns));
    this.tabsEl = h('div', { class: 'bm-tabs' });
    this.gridEl = h('div', { class: 'bm-grid' });
    this.headEl = h('div', { class: 'bm-head' }, [h('div', { class: 'bm-grip' }), this.tabsEl]);
    this.drawerEl = h('div', { class: 'bm-sheet' }, [this.headEl, this.gridEl]);
    this.pickEl = h('div', { class: 'bm-pick' });
    this.panelEl = h('div', { class: 'b-panel' });
    this.petBarEl = h('div', { class: 'b-petbar' });
    const dock = h('div', { class: 'bm-dock' }, [this.drawerEl, this.petBarEl, this.menuEl]);
    this.dockEl = dock;
    this.stage.append(this.pickEl);
    const ui = h('div', { class: 'b-ui' }, [this.partyEl, dock, this.panelEl]);
    this.initSheetDrag();
    this.keyFn = (e: KeyboardEvent) => this.onKey(e);
    document.addEventListener('keydown', this.keyFn);
    this.el = h('div', { class: 'battle' }, [this.stage, ui]);
    d.root.append(this.el);
    this.canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    this.canvas.addEventListener('pointerup', (e) => this.onUp(e));
    this.canvas.addEventListener('pointermove', (e) => this.onMove(e));
    this.canvas.addEventListener('pointercancel', () => this.clearPress());
    this.setEnabled(false);
    this.buildParty();
    this.measure();
    this.buildUnits();
    this.ro = new ResizeObserver(() => {
      this.measure();
      this.layout(true);
    });
    this.ro.observe(this.stage);
    this.b3.queueRigs([...this.units.values()].map((u) => u.rig));
    this.timer.mark('unidades');
    diag.stage('batalla: primer fotograma');
    this.last = performance.now();
    this.dog.start();
    this.raf = requestAnimationFrame((t) => this.frame(t));
    void this.director();
  }

  /** Construcción escalonada de la escena 3D: se avanza con ~5 ms por fotograma; el perro guardián vigila el total. */
  private pumpBuild(): void {
    if (this.everReady) return;
    const b3 = this.b3;
    if (b3.pump(5) || b3.flatMode) { this.markReady(); return; }
    if (b3.buildError) {
      const msg = b3.buildError instanceof Error ? b3.buildError.message : String(b3.buildError);
      const oom = /memoria|OUT_OF/i.test(msg);
      diag.note('fallback', `Construcción falló: ${msg}`, gpuCode(oom ? 'OOM' : 'GLE', this.retries.length + 1));
      this.fallbackNext();
      return;
    }
    if (this.dog.expired()) {
      diag.note('fallback', `Arranque lento (${Math.round(this.timer.elapsed())} ms): modo simple`, gpuCode('WDG', 1));
      this.degrade(true);
    }
  }
  /** Siguiente plan de la escalera tras un fallo asíncrono. */
  private fallbackNext(): void {
    const old = this.b3, oldCanvas = this.glCanvas;
    const next = this.retries.shift();
    if (!next || next.mode === 'flat') { this.degrade(true); return; }
    try {
      const z = this.d.game.zone;
      const gc = h('canvas', { class: 'b-gl' });
      const outdoor = z.def.kind === 'town' || z.def.kind === 'wild' || z.def.kind === 'world';
      const b3 = new Battle3D(gc, this.biome, (z.id.length * 7 + this.d.game.state.turn) & 255, outdoor ? nightAmount(this.d.game.state.turn) : 0, QUALITY[next.quality], outdoor ? dayClock(this.d.game.state.turn) : clockAt(0.3, 0), themeOf(z.def.generated?.biome), next);
      b3.onLost = () => this.degrade();
      b3.onStep = (l) => diag.stage(`batalla: ${l}`);
      this.plan = next;
      this.attempts++;
      this.b3 = b3;
      this.glCanvas = gc;
      oldCanvas.replaceWith(gc);
      old.destroy();
      this.measure();
      this.layout(true);
    } catch {
      this.degrade(true);
    }
  }
  private markReady(): void {
    if (this.everReady) return;
    this.everReady = true;
    this.dog.stop();
    this.timer.mark('mallas+shaders');
    diag.note('batalla', `Escena lista: ${this.timer.summary()}${this.b3.flatMode ? ' (simple)' : ''}; paso más lento ${Math.round(this.b3.worstStepMs)} ms`);
    for (const f of this.readyWaiters.splice(0)) f();
  }
  private whenReady(): Promise<void> {
    return this.everReady ? Promise.resolve() : new Promise((r) => this.readyWaiters.push(r));
  }

  private uiH = 0;
  /** Altura libre sobre el panel inferior. */
  private usableH(): number {
    return Math.max(this.H * 0.45, this.H - this.uiH + 6);
  }

  // ======================================================== tamaño y unidades
  private measure(): void {
    const r = this.stage.getBoundingClientRect();
    this.W = Math.max(200, Math.round(r.width));
    this.H = Math.max(200, Math.round(r.height));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    this.canvas.style.width = `${this.W}px`;
    this.canvas.style.height = `${this.H}px`;
    this.uiH = (this.el.querySelector('.b-ui') as HTMLElement | null)?.getBoundingClientRect().height ?? this.H * 0.3;
    this.b3.resize(this.W, this.H, this.plan.mode === 'flat' ? 1 : this.plan.pixelRatio, this.usableH());
    this.vignette = makeVignette(this.W, this.H, this.amb.tint);
  }

  /** Modelo 3D del combatiente (y una clave para su retrato en la lista de turnos). */
  private rigOf(c: Combatant): { rig: Rig; key: string } {
    const g = this.d.game;
    const hero = (col: HumanoidColors): Rig => humanoidRig({ skin: col.skin, hair: col.hair, cloth: col.cloth, clothDark: col.clothDark, pants: col.pants, hat: col.hat, overlay: col.overlay });
    if (c.kind === 'player') return { rig: hero(this.d.heroColors), key: 'player' };
    if (c.kind === 'ally') {
      const l = g.companionDef?.look;
      if (!l) return { rig: hero(this.d.heroColors), key: 'player' };
      return { rig: humanoidRig({ skin: l.skin ?? '#d9a67a', hair: l.hair ?? '#3a2418', cloth: l.cloth, clothDark: l.clothDark, pants: l.pants, hat: l.hat, overlay: l.overlay }), key: `ally:${g.companionDef?.id}` };
    }
    if (c.kind === 'escort' && g.state.escort) {
      const l = g.state.escort.look;
      return { rig: humanoidRig({ skin: l.skin ?? '#d9a67a', hair: l.hair ?? '#3a2418', cloth: l.cloth, clothDark: l.clothDark, pants: l.pants, hat: l.hat, overlay: l.overlay }), key: `escort:${g.state.escort.name}` };
    }
    if (c.kind === 'pet') {
      const sp = c.pet ? PET_SPECIES.get(c.pet.species) : undefined;
      return sp ? { rig: beastRig(sp.look.shape, Pets.lookOf(sp, c.pet?.shiny)), key: `pet:${sp.id}${c.pet?.shiny ? '*' : ''}` } : { rig: hero(this.d.heroColors), key: 'player' };
    }
    const def = c.enemy!.def;
    const wild = def.pet ? PET_SPECIES.get(def.pet.species) : undefined;
    const look = wild ? Pets.lookOf(wild, def.pet?.shiny) : def.look;
    return { rig: beastRig(look.shape, look, wild ? undefined : def.look.overlay, wild ? undefined : { family: def.family, boss: def.boss, crown: def.look.crown }), key: `e:${wild ? 'w' + wild.id + (def.pet?.shiny ? '*' : '') : def.id}` };
  }

  private addUnit(c: Combatant, entering = false): Unit {
    const { rig, key } = this.rigOf(c);
    const b = this.d.battle;
    const foes = b.combatants.filter((x) => x.side === 'foe').length;
    const u: Unit = {
      id: c.id, c, rig, key, scale: c.boss ? 1.5 : c.side === 'foe' ? 1.08 * (foes >= 5 ? 0.9 : 1) : 1, wx: 0, wz: 0, twx: 0, twz: 0, hx: 0, hy: 0, x: 0, y: 0, ox: 0, oy: 0, lift: 0, k: 4, big: c.boss,
      phase: Math.random() * 6, flash: 0, shake: 0, alpha: entering ? 0 : 1, dissolve: 0,
      hpShown: b.hp(c), maxHp: b.maxHp(c), hpTarget: b.hp(c), dead: c.dead, name: c.name, enter: entering ? 0 : 1, hpGhost: b.hp(c), squash: 0,
      st: 'idle', stT: 0, stDur: 1,
      ...(c.enemy ? { variant: c.enemy.def.pet ? 'bestia' : c.enemy.def.family } : {}),
    };
    // v0.37: un enemigo abatido de antemano (golpe lanzado desde el mapa) no debe reaparecer con la barra vacía.
    if (c.dead && c.side === 'foe') { u.alpha = 0; u.dissolve = 1; u.enter = 1; }
    this.units.set(c.id, u);
    return u;
  }

  private buildUnits(): void {
    for (const c of this.d.battle.combatants) this.addUnit(c);
    this.layout(true);
    // Los jefes irrumpen en escena: emergen del suelo y rugen.
    for (const u of this.units.values()) if (u.c.boss) this.setAnim(u, 'enter', 1.5);
  }

  /** Coloca a cada unidad en su casilla de formación (grupo a la derecha, enemigos a la izquierda). */
  private layout(snap: boolean): void {
    const W = this.W, H = this.usableH();
    const party = [...this.units.values()].filter((u) => u.c.side === 'party');
    const foes = [...this.units.values()].filter((u) => u.c.side === 'foe' && !u.dead);
    // El jugador al frente; compañero, mascotas y protegido detrás.
    const order = (u: Unit) => (u.c.kind === 'player' ? 0 : u.c.kind === 'ally' ? 1 : u.c.kind === 'escort' ? 3 : 2);
    party.sort((a, b) => order(a) - order(b));
    this.b3.setCrowd(crowdScale(party.length + foes.length));
    const ppu = this.b3.pixelsPerUnit;
    const rad = (u: Unit) => Math.max(14, Math.min(52, 0.4 * u.rig.height * u.scale * ppu));
    const f = formation(W, H, party.map((u) => ({ r: rad(u) })), foes.map((u) => ({ r: rad(u), big: u.big || u.scale > 1.3 })));
    party.forEach((u, i) => { u.hx = f.party[i]!.x; u.hy = f.party[i]!.y; });
    foes.forEach((u, i) => { u.hx = f.foes[i]!.x; u.hy = f.foes[i]!.y; });
    for (const u of this.units.values()) {
      const [gx, gz] = this.b3.groundAt(u.hx, u.hy);
      u.twx = gx;
      u.twz = gz;
      u.k = (u.rig.height * u.scale * ppu) / 16;
      if (snap) {
        u.wx = gx;
        u.wz = gz;
      }
    }
  }

  // ===================================================================== bucle
  private frame(now: number): void {
    if (this.destroyed) return;
    const raw = now - this.last;
    const dt = Math.min(0.05, raw / 1000);
    this.last = now;
    // Perro guardián de fotogramas: cuatro seguidos de más de 1 s (GPU saturada) → modo simple.
    if (this.everReady && !this.b3.flatMode) {
      this.slowFrames = raw > 1000 ? this.slowFrames + 1 : 0;
      if (this.slowFrames >= 4) {
        diag.note('fallback', `Fotogramas lentos (${Math.round(raw)} ms): modo simple`, gpuCode('SLO', 1));
        this.slowFrames = 0;
        this.degrade(true);
      }
    }
    this.lastDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    this.pumpBuild();
    this.update(dt);
    this.drawGl(dt);
    this.render();
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  /** Anima una unidad: ataque, golpe, muerte... (`dur` en segundos). */
  private setAnim(u: Unit, st: AnimState, dur = 0.5): void {
    u.st = st;
    u.stT = 0;
    u.stDur = Math.max(0.05, dur * this.speedK);
  }

  private update(dtRaw: number): void {
    this.time += dtRaw;
    // Hit-stop: la acción se congela unas centésimas (los efectos de brillo siguen).
    let dt = dtRaw;
    if (this.hitStopT > 0) {
      this.hitStopT -= dtRaw;
      dt = 0;
    }
    this.screenFlash = Math.max(0, this.screenFlash - dtRaw * 5);
    for (const f of this.fxs) f.t += dtRaw;
    this.fxs = this.fxs.filter((f) => f.t < f.life);
    for (const t of [...this.tweens]) {
      t.t += dt;
      const k = Math.min(1, t.t / t.d);
      t.fn(k);
      if (k >= 1) {
        this.tweens.splice(this.tweens.indexOf(t), 1);
        t.done();
      }
    }
    this.fx3.update(dt);
    for (const f of this.floats) f.t += dtRaw;
    this.floats = this.floats.filter((f) => f.t < f.life);
    if (this.shakeT > 0) this.shakeT -= dt;
    const ppu = this.b3.pixelsPerUnit;
    for (const u of this.units.values()) {
      u.flash = Math.max(0, u.flash - dtRaw * 6);
      u.squash *= Math.max(0, 1 - dtRaw * 12);
      u.shake = Math.max(0, u.shake - dt * 3);
      if (u.st !== 'idle' && u.st !== 'cheer' && u.st !== 'die') {
        u.stT += dt;
        if (u.stT >= u.stDur) u.st = 'idle';
      } else if (u.st === 'die') u.stT = Math.min(u.stDur, u.stT + dt);
      if (u.enter < 1) {
        u.enter = Math.min(1, u.enter + dtRaw * 2.6);
        u.alpha = u.enter;
      }
      u.hpGhost = ghostStep(u.hpTarget, u.hpGhost, dtRaw);
      u.hpShown += (u.hpTarget - u.hpShown) * Math.min(1, dtRaw * 7);
      if (Math.abs(u.hpTarget - u.hpShown) < 0.2) u.hpShown = u.hpTarget;
      // Se desliza hacia su sitio (al aparecer invocaciones).
      u.wx += (u.twx - u.wx) * Math.min(1, dt * 8);
      u.wz += (u.twz - u.wz) * Math.min(1, dt * 8);
      const p = this.b3.project(u.wx, 0, u.wz);
      u.x = p.x;
      u.y = p.y;
      u.hx = p.x;
      u.hy = p.y;
      u.k = (u.rig.height * u.scale * ppu) / 16;
    }
    this.syncRows();
  }

  /** Estado de animación efectivo de una unidad. */
  private poseState(u: Unit): { state: AnimState; k: number } {
    if (u.st === 'idle') return { state: u.dead ? 'die' : u.c.defending ? 'defend' : 'idle', k: u.dead ? 1 : 0 };
    return { state: u.st, k: u.st === 'die' ? Math.min(1, u.stT / u.stDur) : u.stT / u.stDur };
  }

  /** Dibuja el escenario 3D: combatientes, anillos, proyectiles y partículas. */
  private drawGl(dt: number): void {
    const ppu = this.b3.pixelsPerUnit, dpx = this.b3.depthPixels;
    const units: UnitDraw[] = [];
    let focus = 0;
    const capView = this.capView();
    const capFoe = this.cap ? this.capFoeId : '';
    for (const u of this.units.values()) {
      if (u.alpha <= 0.01 || u.dissolve >= 1) continue;
      const ps = this.poseState(u);
      const status = u.dead ? undefined : u.c.statuses.find((s) => s.turns > 0);
      let ring: string | undefined;
      if (this.targeting?.valid.has(u.id)) ring = this.targeting.kind === 'ally' ? '#7dff9a' : '#ff6a5a';
      else if (this.activeId === u.id && !u.dead) ring = '#ffe08a';
      const wxo = u.wx + (u.ox + (u.shake > 0 ? Math.sin(this.time * 70) * u.shake * 4 : 0)) / ppu;
      const toward = u.c.side === 'party' ? -1 : 1;
      units.push({
        rig: u.rig, x: wxo, y: u.lift / ppu, z: u.wz + u.oy / dpx, yaw: toward * (Math.PI / 2 - 0.5), scale: u.scale,
        anim: { state: ps.state, k: ps.k, time: this.time, walkT: this.time * 1.5, walk: 0, seed: u.phase, ...(u.variant ? { variant: u.variant } : {}), ...(u.big ? { boss: true } : {}) },
        flash: u.flash, squash: u.squash, dissolve: u.dissolve, shadow: u.alpha * Math.max(0.3, 1 - u.lift / 120), aura: u.aura ?? (status ? STATUS_INFO[status.id].color : undefined), ring, ...(u.c.enemy && !u.c.enemy.def.pet ? { tier: rankOf({ boss: u.c.boss, level: u.c.enemy.def.level, partyLevel: this.d.game.state.player.level }) } : {}),
        dissolveCol: u.dissolveCol ?? (u.big ? '#c070ff' : '#ffcf70'),
        ...(capView && u.id !== capFoe && u.id !== 'player' && capView.dim > 0.01 ? { dim: capView.dim } : {}),
      });
      if (this.activeId === u.id) focus = (u.wx - STAGE_CENTER[0]) * 0.18;
    }
    const sprites: Array<[number, number, number, number, number, number, number, number]> = [];
    this.fx3.write((x, y, z, size, alpha, r, g, b) => sprites.push([x, y, z, size, alpha, r, g, b]));
    this.drawAmbientGl(sprites);
    const shake = this.shakeT > 0 && this.d.fx !== 'minimos' ? this.shakeMag * Math.min(1, this.shakeT * 4) : 0;
    if (capView) {
      units.push(...capView.units);
      sprites.push(...capView.sprites);
    }
    this.b3.draw(dt, {
      units, shakeX: Math.sin(this.time * 70) * shake, shakeY: Math.cos(this.time * 83) * shake, focusX: capView ? 0 : focus, sprites, projectiles: this.projectiles,
      ...(capView ? { props: capView.props, lights: capView.lights, sceneDim: capView.dim, camYaw: capView.camYaw, camDx: capView.camDx, camDd: capView.camDd } : {}),
    });
    this.projectiles = [];
  }

  private capFoeId = '';
  /** Vista de la cinemática de captura para este fotograma (o null si no hay). */
  private capView(): CaptureView | null {
    if (!this.cap?.active) return null;
    const v: CaptureView = { props: [], sprites: [], lights: [], units: [], camYaw: 0, camDx: 0, camDd: 0, dim: 0, hideLabels: true };
    this.cap.build(v, this.lastDt);
    return v;
  }

  /** Cinemática de vínculo (v0.21.1): lanzamiento, absorción, sacudidas y resultado. */
  private async playCapture(ev: Extract<BattleEvent, { t: 'capture' }>): Promise<void> {
    const foe = this.units.get(ev.to);
    if (!foe) return;
    const sp = PET_SPECIES.get(ev.species);
    const g = this.d.game, b = this.d.battle;
    const host = {
      fx: this.fx3, root: this.el, mode: this.d.captureMode ?? 'completa', low: this.d.quality === 'baja', classId: g.state.player.classId,
      foe, rarity: sp?.rarity ?? 'comun',
      tween: (s: number, fn: (k: number) => void) => this.tween(s, fn),
      sfx: (id: SfxId, rate?: number) => this.d.sfx(id, rate),
      vibrate: (ms: number) => this.d.vibrate(ms),
      say: (t: string, hold?: number) => this.say(t, hold),
      shake: (m: number, t: number) => this.shake(m, t),
      flash: (v: number) => { this.screenFlash = Math.max(this.screenFlash, v); },
      body: (id: string, frac: number): [number, number, number] => { const u = this.units.get(id); const p = u ? this.body(u, frac) : { x: STAGE_CENTER[0], y: 0.5, z: STAGE_CENTER[2] }; return [p.x, p.y, p.z]; },
      anim: (id: string, st: AnimState, dur: number) => { const u = this.units.get(id); if (u) this.setAnim(u, st, dur); },
      petRig: (species: string, shiny: boolean) => { const s2 = PET_SPECIES.get(species)!; return beastRig(s2.look.shape, Pets.lookOf(s2, shiny)); },
      sync: () => { b.result.boundTeamPet = !!ev.uid && g.state.pets.team.some((p) => p.uid === ev.uid); this.buildParty(); },
      pets: g.state.pets, vibrateOn: true,
    };
    this.capFoeId = ev.to;
    // v0.37: el panel del grupo y el menú se atenúan mientras dura la secuencia (el resultado no se solapa con ellos).
    this.partyEl.classList.add('cap-hide');
    this.dockEl.classList.add('cap-hide');
    const dir = new CaptureDirector(host, ev);
    this.cap = dir;
    this.capSkip = () => dir.skip();
    try {
      await dir.run();
    } finally {
      dir.destroy();
      this.partyEl.classList.remove('cap-hide');
      this.dockEl.classList.remove('cap-hide');
      this.cap = null;
      this.capSkip = null;
      foe.shake = 0;
      foe.dissolveCol = undefined;
      foe.aura = undefined;
      if (ev.success) { foe.dead = true; foe.alpha = 0; foe.dissolve = 1; this.layout(false); } else { foe.dead = false; foe.alpha = 1; foe.dissolve = 0; }
    }
  }
  private capSkip: (() => void) | null = null;
  private lastDt = 0.016;

  /** Ambiente del bioma: motas suaves en 3D (polen, brasas, nieve, esporas, niebla...). */
  private drawAmbientGl(out: Array<[number, number, number, number, number, number, number, number]>): void {
    const amb = this.amb;
    const n = Math.round(amb.count * Math.max(0.4, this.density) * 0.6);
    const hex = amb.color.replace('#', '');
    const col = [parseInt(hex.slice(0, 2), 16) / 255, parseInt(hex.slice(2, 4), 16) / 255, parseInt(hex.slice(4, 6), 16) / 255];
    for (let i = 0; i < n; i++) {
      const p = ambientPos(i, this.time, 36, 22, amb);
      const x = 8 + (p.x / 36) * 20, z = 6 + (p.y / 22) * 12;
      const y = 0.2 + (1 - p.depth) * 2.6 + Math.sin(this.time * 0.8 + i) * 0.1;
      out.push([x, y, z, amb.kind === 'fog' ? 2.4 : 0.07 + 0.05 * p.depth, amb.kind === 'fog' ? 0.06 : 0.55, col[0]!, col[1]!, col[2]!]);
    }
  }

  /** Espera `s` segundos (escalados por la velocidad de batalla). */
  private wait(s: number): Promise<void> {
    return this.tween(s, () => void 0);
  }

  private tween(s: number, fn: (k: number) => void): Promise<void> {
    const d = Math.max(0.001, s * this.speedK);
    return new Promise((res) => this.tweens.push({ t: 0, d, fn, done: res }));
  }

  // ================================================================= dibujado
  /** Capa 2D (vectorial) sobre el 3D: efectos de trazo, nombres, barras, números y viñeta. */
  private render(): void {
    const { ctx, W, H } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.clearRect(0, 0, W, H);
    if (this.d.fx !== 'minimos') {
      this.wfx.set(this.biome === 'cueva' || this.biome === 'interior' ? 'despejado' : getActiveWeather());
      this.wfx.update(this.lastDt, this.d.quality === 'baja' ? 0.35 : this.d.quality === 'media' ? 0.7 : 1);
      drawWeather(ctx, W, H, this.wfx);
    }
    let sx = 0;
    let sy = 0;
    if (this.shakeT > 0 && this.d.fx !== 'minimos') {
      const m = this.shakeMag * Math.min(1, this.shakeT * 4);
      sx = Math.sin(this.time * 70) * m * 0.5;
      sy = Math.cos(this.time * 83) * m * 0.35;
    }
    ctx.save();
    ctx.translate(sx, sy);
    for (const f of this.fxs) f.draw(ctx, Math.min(1, f.t / f.life));
    const list = [...this.units.values()].sort((a, b) => a.y - b.y);
    this.drawLabels(list);
    this.drawFloats();
    ctx.restore();
    if (this.vignette && this.d.fx !== 'minimos') ctx.drawImage(this.vignette, 0, 0, W, H);
    if (this.screenFlash > 0) {
      ctx.fillStyle = '#fff';
      ctx.globalAlpha = Math.min(0.5, this.screenFlash * 0.5);
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    if (this.tint && this.tint.a > 0) {
      ctx.fillStyle = this.tint.color;
      ctx.globalAlpha = this.tint.a;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    if (this.wipe < 1) this.drawWipe();
  }

  private drawWipe(): void {
    const { ctx, W, H } = this;
    ctx.fillStyle = '#05040a';
    ctx.globalAlpha = 1 - this.wipe;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }

  private feetY(u: Unit): number {
    return u.y + u.oy - u.lift;
  }

  /** Etiquetas (nombre + barra de PV + estados) ancladas sobre la cabeza de cada combatiente, sin solaparse. */
  private compact = new Set<string>();
  private drawLabels(list: Unit[]): void {
    const { ctx, W } = this;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    const byId = new Map<string, Unit>();
    const boxes: LabelBox[] = [];
    if (this.cap?.active) return;
    // v0.37: con más de 6 etiquetas solo el actor/objetivo muestra el nombre; el resto, nivel y barra.
    const shown = list.filter((u) => u.alpha >= 0.3 && !u.dead).map((u) => u.id);
    this.compact = compactLabels(shown, this.activeId ?? this.targeting?.valid.values().next().value ?? null);
    for (const u of list) {
      if (u.alpha < 0.3 || u.dead) continue;
      const ppu = this.b3.pixelsPerUnit;
      const head = this.b3.project(u.wx + u.ox / ppu, u.lift / ppu + topOf(u.rig) * u.scale + 0.08, u.wz + u.oy / this.b3.depthPixels);
      ctx.font = `600 ${u.big ? 11 : 10}px system-ui, sans-serif`;
      const tw = ctx.measureText(u.name).width + 22;
      const cmp = this.compact.has(u.id);
      const w = cmp ? 44 : Math.round(Math.min(132, Math.max(u.c.side === 'foe' ? 66 : 56, tw + 8, u.big ? 86 : 0)));
      const h = u.c.side === 'foe' ? 21 : 19;
      byId.set(u.id, u);
      boxes.push({ id: u.id, x: Math.min(W - w / 2 - 8, Math.max(w / 2 + 8, head.x)), top: head.y - h - 3, w, h, depth: u.y });
    }
    const labels = separateLabels(boxes);
    for (const l of labels) {
      const u = byId.get(l.id)!;
      // Desplazamiento suave hacia el sitio calculado.
      u.ly = u.ly === undefined ? l.top : u.ly + (l.top - u.ly) * 0.35;
      l.top = u.ly;
    }
    for (const l of labels) this.drawLabel(byId.get(l.id)!, l.x, l.top, l.w, l.h);
  }

  private drawLabel(u: Unit, ux: number, top: number, bw: number, lh: number): void {
    const { ctx } = this;
    const foe = u.c.side === 'foe';
    const target = this.targeting?.valid.has(u.id) ?? false;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 7);
    const rr = (x: number, y: number, w: number, hh: number, c: string) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.roundRect(x, y, Math.max(0, w), hh, Math.min(hh / 2, 4));
      ctx.fill();
    };
    // Placa suave tras el texto para que se lea sobre cualquier fondo.
    const plate = target ? (this.targeting!.kind === 'ally' ? `rgba(40,110,60,${0.55 + 0.25 * pulse})` : `rgba(130,40,34,${0.55 + 0.25 * pulse})`) : 'rgba(10,8,18,0.5)';
    rr(ux - bw / 2 - 4, top - 1, bw + 8, lh + 2, plate);
    if (target) {
      ctx.strokeStyle = this.targeting!.kind === 'ally' ? '#9dffb0' : '#ffb0a0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(ux - bw / 2 - 4, top - 1, bw + 8, lh + 2, 5);
      ctx.stroke();
    }
    // Nombre + chip de nivel (color según la diferencia con el jugador, solo en enemigos).
    const lvl = levelOf(this.d.battle, u.c);
    const lvTx = `Nv ${lvl}`;
    ctx.font = `600 ${u.big ? 11 : 10}px system-ui, sans-serif`;
    const lvW = ctx.measureText(lvTx).width + 3;
    let name = this.compact.has(u.id) ? '' : u.name;
    while (name.length > 4 && ctx.measureText(name).width + lvW > bw + 6) name = name.slice(0, -2) + '…';
    const nw = ctx.measureText(name).width;
    const x0 = ux - (nw + lvW) / 2;
    ctx.textAlign = 'left';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(8,6,14,0.9)';
    ctx.strokeText(name, x0, top + 9);
    ctx.fillStyle = u.big ? '#e8c0ff' : foe ? '#f4efe0' : '#d6f0ff';
    ctx.fillText(name, x0, top + 9);
    ctx.font = `700 ${u.big ? 9.5 : 8.5}px system-ui, sans-serif`;
    ctx.strokeText(lvTx, x0 + nw + 3, top + 9);
    ctx.fillStyle = foe ? LEVEL_COLOR[levelTone(lvl, this.d.game.state.player.level)] : '#b9c4d8';
    ctx.fillText(lvTx, x0 + nw + 3, top + 9);
    ctx.textAlign = 'center';
    // Barra de PV fina con estela de daño.
    const bh = 5, by = top + 12, bx = ux - bw / 2;
    const mh = Math.max(1, u.maxHp);
    rr(bx - 1, by - 1, bw + 2, bh + 2, 'rgba(8,6,14,0.85)');
    rr(bx, by, bw, bh, '#2a1018');
    if (u.hpGhost > u.hpShown) rr(bx, by, (bw * Math.max(0, u.hpGhost)) / mh, bh, '#fff0c0');
    rr(bx, by, (bw * Math.max(0, u.hpShown)) / mh, bh, u.big ? '#a040ff' : hpColor(u.hpShown / mh));
    rr(bx + 1, by + 0.5, Math.max(0, (bw * Math.max(0, u.hpShown)) / mh - 2), 1.4, 'rgba(255,255,255,0.35)');
    // Estados como iconos pequeños a la derecha de la barra.
    const st = u.c.statuses.filter((s) => s.turns > 0 || s.id === 'aturdido');
    if (st.length) {
      ctx.font = '10px sans-serif';
      st.slice(0, 4).forEach((s, i) => ctx.fillText(STATUS_INFO[s.id].icon, bx + bw + 9 + i * 11, by + 5));
    }
    if (u.c.surprised) {
      ctx.font = '11px sans-serif';
      ctx.fillText('😮', bx + bw + 9 + Math.min(4, st.length) * 11, by + 5);
    }
    // Emblema de vínculo (v0.22.1): huella con anillo que se llena según la probabilidad actual.
    if (foe && this.d.showBindable !== false && u.c.enemy?.def.pet) {
      const pet = u.c.enemy.def.pet;
      const sp = Pets.getSpecies(pet.species);
      const ch = foeOdds(u.c.enemy, u.c.statuses, this.d.game.state)?.chance ?? 0;
      const good = ch >= GOOD_CHANCE;
      const rich = !!pet.shiny || sp.rarity !== 'comun';
      const cx = Math.max(12, ux - bw / 2 - 15), cy = top + lh / 2, R = 8 + (good ? 1.2 * pulse : 0);
      ctx.fillStyle = 'rgba(10,8,18,0.62)';
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.283); ctx.fill();
      ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath(); ctx.arc(cx, cy, R - 1, 0, 6.283); ctx.stroke();
      ctx.strokeStyle = TONE_COLOR[toneOf(ch)];
      ctx.beginPath(); ctx.arc(cx, cy, R - 1, -1.5708, -1.5708 + 6.283 * ch); ctx.stroke();
      ctx.font = '9px sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = rich ? '#ffe08a' : '#6ff0d8';
      ctx.fillText(rich ? '✨' : '🐾', cx, cy + 3.2);
      if (good) { ctx.globalAlpha = 0.25 * pulse; ctx.strokeStyle = '#7ee08a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, R + 2.5, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.lineCap = 'butt';
    }
    // Marca de turno activo: gema flotante dorada sobre la etiqueta.
    if (this.activeId === u.id) {
      const ay = top - 6 + Math.sin(this.time * 6) * 2;
      ctx.fillStyle = '#ffe08a';
      ctx.strokeStyle = 'rgba(40,24,6,0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ux, ay);
      ctx.lineTo(ux + 5, ay - 6);
      ctx.lineTo(ux, ay - 12);
      ctx.lineTo(ux - 5, ay - 6);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
    }
  }

  private drawFloats(): void {
    const { ctx } = this;
    ctx.textAlign = 'center';
    for (const f of this.floats) {
      const m = numMotion(f.kind, f.t, f.life, f.pop, f.drift);
      ctx.globalAlpha = m.alpha;
      ctx.font = `${f.kind === 'miss' ? 'italic ' : ''}800 ${Math.round(f.size * m.scale)}px system-ui, sans-serif`;
      ctx.lineJoin = 'round';
      const x = f.x + m.dx, y = f.y + m.dy, sz = f.size * m.scale;
      // Contorno doble (borde oscuro + sombra) y relleno; el crítico usa degradado dorado.
      ctx.lineWidth = (f.kind === 'crit' ? 7 : 5) * Math.min(1.3, m.scale);
      ctx.strokeStyle = f.kind === 'crit' ? 'rgba(96,30,0,0.95)' : 'rgba(10,6,16,0.92)';
      ctx.strokeText(f.text, x, y + 1.5);
      if (f.kind === 'crit') {
        const g = ctx.createLinearGradient(0, y - sz * 0.7, 0, y + sz * 0.1);
        g.addColorStop(0, '#fff4b0'); g.addColorStop(0.5, '#ffd040'); g.addColorStop(1, '#ff9a20');
        ctx.fillStyle = g;
      } else ctx.fillStyle = f.color;
      ctx.fillText(f.text, x, y);
      if (f.kind === 'crit' && f.t < 0.5) {
        ctx.fillStyle = '#fff';
        ctx.globalAlpha *= 0.45 * (1 - f.t / 0.5);
        ctx.fillText(f.text, x, y - 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  // ====================================================== utilidades de efectos
  /** Centro del cuerpo en pantalla. */
  private center(u: Unit): { x: number; y: number } {
    return { x: u.x + u.ox, y: this.feetY(u) - 8 * u.k };
  }
  private float(u: Unit, text: string, color: string, size = 22, st?: NumStyle): void {
    const c = this.center(u);
    this.floats.push({ x: c.x + (Math.random() - 0.5) * 14, y: c.y - 8 * u.k * 0.4, text, color, size, t: 0, life: st?.life ?? 1.0, pop: st?.pop ?? 1.2, kind: st?.kind ?? 'dmg', drift: (Math.random() - 0.5) * 2 });
  }
  private floatStyled(u: Unit, st: NumStyle): void {
    this.float(u, st.text, st.color, st.size, st);
  }
  private fxPush(life: number, draw: Fx['draw']): void {
    if (this.fxs.length < 24) this.fxs.push({ t: 0, life, draw });
  }
  /** Centro del sprite en píxeles de pantalla. */
  private pos(u: Unit): { x: number; y: number } {
    return this.center(u);
  }
  /** Punto del cuerpo en el mundo (fracción de altura) para partículas y proyectiles. */
  private body(u: Unit, frac = 0.55): { x: number; y: number; z: number } {
    const ppu = this.b3.pixelsPerUnit, dpx = this.b3.depthPixels;
    return { x: u.wx + u.ox / ppu, y: u.lift / ppu + u.rig.height * u.scale * frac, z: u.wz + u.oy / dpx };
  }
  private shake(mag: number, t: number): void {
    this.shakeMag = mag;
    this.shakeT = t;
  }

  // ===================================================================== guion
  private async director(): Promise<void> {
    const b = this.d.battle;
    await this.whenReady();
    if (this.destroyed) return;
    diag.stage('batalla: entrada');
    // Entrada: transición breve y unidades que se deslizan
    const ox0 = new Map<string, number>();
    for (const u of this.units.values()) {
      ox0.set(u.id, u.c.side === 'foe' ? -this.W * 0.3 : this.W * 0.3);
      u.enter = 0;
      u.alpha = 0;
    }
    await this.tween(0.6, (k) => {
      this.wipe = ease(k);
      for (const u of this.units.values()) {
        u.ox = ox0.get(u.id)! * (1 - ease(k));
        if (u.big) u.lift = (1 - k * k) * this.H * 0.25;
      }
    });
    for (const u of this.units.values()) u.lift = 0;
    this.wipe = 1;
    for (const u of this.units.values()) u.ox = 0;
    if ([...this.units.values()].some((u) => u.big)) {
      this.shake(5, 0.4);
      this.screenFlash = 0.8;
      this.d.sfx('critico_grave');
    }
    const foes = b.foes();
    const names = foes.map((f) => f.name);
    this.say(foes.some((f) => f.boss) ? `¡${names[0]}!` : names.length === 1 ? `¡${names[0]} aparece!` : `¡${names.slice(0, 2).join(' y ')}${names.length > 2 ? '…' : ''}!`, 1.2);
    await this.wait(0.7);
    for (;;) {
      if (this.destroyed) return;
      for (const ev of b.drain()) await this.play(ev);
      if (b.ended) break;
      if (b.awaiting) {
        this.activeId = b.awaiting.id;
        { const tl = b.timeline(); this.refreshOrder(tl.round, tl.order, tl.next); }
        await this.playerTurn();
        continue;
      }
      b.step();
    }
    await this.ending();
  }

  /** Espera a que el jugador elija una acción válida. */
  private playerTurn(): Promise<void> {
    return new Promise((res) => {
      this.choose = () => {
        this.choose = null;
        res();
      };
      this.setEnabled(true);
      this.configureMenu();
    });
  }

  // ----------------------------------------------------------- turno de mascota (v0.23)
  /** Adapta el menú al que actúa: el PJ o una mascota del equipo (mismo menú, con sus datos). */
  private configureMenu(): void {
    const b = this.d.battle;
    const pc = b.petTurn();
    const P = this.btnParts;
    const set = (k: keyof BattleScene['btns'], ico: string, label: string) => {
      P[k]!.ico.textContent = ico;
      P[k]!.label.textContent = label;
    };
    this.menuEl.classList.toggle('pet-turn', !!pc);
    this.btnStar(null);
    if (!pc?.pet) {
      set('attack', '⚔️', 'Atacar'); set('skill', '✨', 'Habilidad'); set('item', '🎒', 'Objeto'); set('defend', '🛡️', 'Defender'); set('flee', '🏃', 'Huir');
      this.syncPetBar();
      this.menuEl.style.removeProperty('--pc');
      return;
    }
    set('attack', '🐾', 'Atacar'); set('skill', '✨', 'Movimientos'); set('item', '🎒', 'Objeto'); set('defend', '🛡️', 'Defender'); set('flee', '🚪', 'Retirada');
    const lg = b.legalPetActions(pc.pet.uid)!;
    this.btns.attack.disabled = !lg.attack.usable;
    // Objeto: atenuado si nada es utilizable por la mascota.
    const anyItem = lg.items.some((x) => x.usable);
    this.btns.item.classList.toggle('dim', !anyItem);
    this.btns.item.title = anyItem ? 'Objeto' : 'Ningún objeto sirve para la mascota ahora';
    this.btnStar(lg.recommended?.kind === 'attack' ? 'attack' : lg.recommended ? 'skill' : null);
    this.buildPetBar(pc);
  }

  /** Estrella discreta de «recomendado» sobre un botón. */
  private btnStar(k: keyof BattleScene['btns'] | null): void {
    for (const [key, el] of Object.entries(this.btns)) el.classList.toggle('rec', key === k);
  }

  private buildPetBar(c: Combatant): void {
    const b = this.d.battle;
    const pi = c.pet!;
    const sp = Pets.getSpecies(pi.species);
    const color = PET_TYPE_COLOR[sp.type] ?? '#ffffff';
    const max = Math.max(1, b.maxHp(c));
    const hp = Math.max(0, b.hp(c));
    const icons: HTMLElement[] = c.statuses.filter((s) => s.turns > 0).map((s) => {
      const e = h('span', { class: 'pb-chip bad', text: `${STATUS_INFO[s.id].icon}${s.turns}` });
      attachHold(e, () => describeStatus(s.id, s.turns));
      return e;
    });
    for (const x of c.buffs) icons.push(h('span', { class: 'pb-chip good', text: `▲${x.stat === 'ca' ? 'CA' : x.stat}` }));
    for (const x of c.petBuffs) icons.push(h('span', { class: 'pb-chip good', text: `▲${String(x.stat)}` }));
    if (c.defending) icons.push(h('span', { class: 'pb-chip good', text: '🛡️' }));
    const cds = Object.entries(c.cooldowns).filter(([, v]) => v > 0);
    if (cds.length) icons.push(h('span', { class: 'pb-chip cd', text: `⏳${cds.length}` }));
    const bond = Pets.bondTier(pi.bond);
    if (bond > 0) icons.push(h('span', { class: 'pb-chip', text: `♥${bond}` }));
    const living = b.petCombatants().filter((x) => !x.dead && x.pet);
    const auto = h('button', { class: 'pb-auto', text: 'Auto', attrs: { title: `${c.name} actuará sola el resto del combate` }, onClick: () => this.run(() => { b.setPetAuto(pi.uid, true); return { ok: true }; }) });
    const kids: HTMLElement[] = [auto];
    if (living.length > 1) kids.push(h('button', { class: 'pb-auto all', text: 'Todas', attrs: { title: 'Todas las mascotas actuarán solas el resto del combate' }, onClick: () => this.run(() => { b.setPetAuto(null, true); return { ok: true }; }) }));
    this.petBarEl.style.setProperty('--pc', color);
    this.menuEl.style.setProperty('--pc', color);
    this.petBarEl.replaceChildren(
      h('span', { class: 'pb-img' }, [speciesPortrait(pi.species)]),
      h('div', { class: 'pb-info' }, [
        h('div', { class: 'pb-name' }, [h('b', { text: c.name }), h('i', { text: `Nv ${pi.level}` }), h('small', { text: sp.type })]),
        h('div', { class: 'bar hp pb-bar' }, [h('i', { attrs: { style: `width:${(100 * hp) / max}%` } }), h('em', { text: `PV ${hp}/${max}` })]),
        h('div', { class: 'pb-st' }, icons),
      ]),
      h('div', { class: 'pb-ctl' }, kids),
    );
    attachHold(this.petBarEl, () => null, { onHold: () => { const u = this.units.get(c.id); if (u) this.showInfo(u); } });
    this.syncPetBar();
  }

  /** La barra de la mascota se ve en su turno, salvo mientras se elige un aliado (se necesita el panel del grupo). */
  private syncPetBar(): void {
    const show = !!this.d.battle.petTurn() && !this.menuEl.classList.contains('waiting') && this.targeting?.kind !== 'ally';
    this.petBarEl.classList.toggle('open', show);
    this.dockEl.classList.toggle('pet', show);
    this.partyEl.classList.toggle('pb', show);
  }

  private say(text: string, hold = 1.4): void {
    this.msgEl.textContent = text;
    this.msgEl.classList.add('show');
    window.clearTimeout(this.msgTimer);
    this.msgTimer = window.setTimeout(() => this.msgEl.classList.remove('show'), hold * 1000 * this.speedK + 200);
  }

  private async play(ev: BattleEvent): Promise<void> {
    const U = (id: string) => this.units.get(id);
    switch (ev.t) {
      case 'turn':
        this.activeId = ev.id;
        this.refreshOrder(ev.round, ev.order, ev.next);
        await this.wait(0.12);
        break;
      case 'say':
        this.say(ev.text);
        await this.wait(0.3);
        break;
      case 'info':
        this.say(ev.text, 1.6);
        await this.wait(0.45);
        break;
      case 'attack':
        await this.playAttack(ev);
        break;
      case 'hit': {
        const u = U(ev.id);
        if (!u) break;
        u.hpTarget = ev.hp;
        u.flash = 1;
        u.shake = ev.crit ? 1 : 0.6;
        u.squash = ev.crit ? 1 : 0.6;
        if (!u.dead && !ev.killed) this.setAnim(u, 'hurt', 0.4);
        const toParty = u.c.side === 'party';
        { const ds = damageStyle(ev.amount, { crit: ev.crit, tag: ev.tag, toParty }); ds.size = Math.round(ds.size * (ev.crit ? 1 : damageScale(ev.amount, u.maxHp) * 0.9 + 0.1)); this.floatStyled(u, ds); }
        const bp = this.body(u);
        impact(this.fx3, elementOf(ev.dmgType), bp.x, bp.y, bp.z, ev.crit ? 0.9 : 0.35, toParty ? 1 : -1);
        if (ev.crit) critBurst(this.fx3, bp.x, bp.y, bp.z);
        this.hitFx(u, ev);
        this.d.sfx(ev.crit ? 'critico' : ev.dmgType ? IMPACT_SFX[ev.dmgType] : 'golpe');
        if (toParty) {
          this.d.sfx('herido');
          if (u.id === 'player') this.d.vibrate(ev.crit ? 40 : 18);
        } else if (ev.crit) this.d.vibrate(25);
        if (ev.crit) {
          this.shake(5, 0.3);
          this.screenFlash = 0.7;
        } else if (ev.amount > 0) this.shake(toParty ? 2.5 : 1.5, 0.15);
        this.hitStopT = this.d.fx === 'minimos' ? 0 : hitStop({ crit: ev.crit, killed: ev.killed, amount: ev.amount, maxHp: u.maxHp });
        await this.wait(ev.crit ? 0.42 : 0.3);
        break;
      }
      case 'miss': {
        const u = U(ev.id);
        if (!u) break;
        this.floatStyled(u, missStyle(ev.text));
        u.ox += u.c.side === 'party' ? 12 : -12;
        this.d.sfx('fallo');
        await this.wait(0.28);
        break;
      }
      case 'heal': {
        const u = U(ev.id);
        if (!u) break;
        u.hpTarget = ev.hp;
        u.hpGhost = Math.min(u.hpGhost, ev.hp);
        this.floatStyled(u, healStyle(ev.amount));
        const bp = this.body(u);
        healBurst(this.fx3, bp.x, bp.y, bp.z);
        const c = this.pos(u);
        const r = 8 * u.k;
        this.fxPush(0.7, (ctx, k) => drawHealLight(ctx, c.x, u.y + 2, k, r));
        this.d.sfx('ding');
        await this.wait(0.4);
        break;
      }
      case 'mp': {
        const u = U(ev.id);
        if (u) this.float(u, `+${ev.amount} ${this.d.game.cls.resource.short}`, '#80b0ff', 18);
        await this.wait(0.2);
        break;
      }
      case 'status': {
        const u = U(ev.id);
        if (!u) break;
        const info = STATUS_INFO[ev.status];
        this.float(u, info.icon, info.color, 24);
        const bp = this.body(u, 0.8);
        statusPuff(this.fx3, bp.x, bp.y, bp.z, info.color);
        await this.wait(0.25);
        break;
      }
      case 'buff': {
        const u = U(ev.id);
        if (!u) break;
        this.float(u, ev.text, '#f2d888', 18);
        const bp = this.body(u);
        const col = this.lastAtk?.color ?? '#f2d888';
        buffBurst(this.fx3, bp.x, bp.y, bp.z, col);
        const c = this.pos(u);
        this.fxPush(0.8, (ctx, k) => drawAura(ctx, c.x, u.y + 2, k, 8 * u.k, col));
        await this.wait(0.35);
        break;
      }
      case 'defend': {
        const u = U(ev.id);
        if (u) this.float(u, '🛡 +2 CA', '#9ad0ff', 18);
        await this.wait(0.3);
        break;
      }
      case 'capture':
        await this.playCapture(ev);
        break;
      case 'death': {
        const u = U(ev.id);
        if (!u) break;
        u.dead = true;
        this.d.sfx(u.c.side === 'foe' ? 'desintegra' : 'muerte');
        this.setAnim(u, 'die', 0.55);
        if (u.c.side === 'foe') {
          const colors = ['#ffffff', '#c8c0b0', '#e05050', '#a040ff'];
          const cx = this.body(u, 0.3);
          const big = u.big;
          if (big) {
            this.shake(6, 0.6);
            this.screenFlash = 0.9;
          }
          u.flash = 1;
          await this.wait(0.35);
          await this.tween(big ? 1.2 : 0.8, (k) => {
            u.dissolve = Math.max(0.001, k);
            u.flash = Math.max(u.flash, (1 - k) * 0.5);
            if (big && Math.random() < 0.3) this.shake(3, 0.1);
            if (Math.random() < (big ? 0.9 : 0.6)) dissolveDust(this.fx3, cx.x, cx.y * (1 - k * 0.3), cx.z, colors);
          });
          u.dissolve = 1;
          u.alpha = 0;
          this.layout(false);
        } else await this.wait(0.35);
        break;
      }
      case 'summon': {
        const c = this.d.battle.get(ev.id);
        if (!c) break;
        const u = this.addUnit(c, true);
        this.layout(false);
        u.wx = u.twx;
        u.wz = u.twz;
        this.buildPartyRow(c);
        this.measure();
        this.layout(false);
        const bp = this.body(u);
        explosion(this.fx3, 'necrotico', bp.x, bp.y, bp.z, 0.7);
        const sc = this.pos(u);
        this.fxPush(0.6, (ctx, k) => drawExplosion(ctx, sc.x, sc.y, k, 10 * u.k, 'necrotico'));
        this.d.sfx('imp_sombra');
        await this.wait(0.5);
        break;
      }
      case 'phase': {
        const u = U(ev.id);
        this.say(`«${ev.text}»`, 2.2);
        if (u) { this.float(u, '‼', '#ff6040', 30); this.setAnim(u, 'phase', 1); }
        this.shake(3, 0.3);
        this.d.sfx('critico_grave');
        await this.wait(0.9);
        break;
      }
      case 'withdraw': {
        const u = U(ev.id);
        if (!u) break;
        u.dead = true;
        this.d.sfx('ding');
        const col = u.c.pet ? PET_TYPE_COLOR[Pets.getSpecies(u.c.pet.species).type] ?? '#ffffff' : '#ffffff';
        const cx = this.body(u, 0.4);
        await this.tween(0.6, (k) => {
          u.dissolve = Math.max(0.001, k);
          u.ox += this.W * 0.004 * k;
          if (Math.random() < 0.5) dissolveDust(this.fx3, cx.x, cx.y, cx.z, [col, '#ffffff']);
        });
        u.dissolve = 1;
        u.alpha = 0;
        this.layout(false);
        break;
      }
      case 'flee':
        if (ev.success) {
          this.say('¡Escapas!', 1);
          await this.tween(0.5, (k) => {
            for (const u of this.units.values()) if (u.c.side === 'party') u.ox = this.W * 0.5 * k * k;
          });
        } else await this.wait(0.2);
        break;
      case 'done': {
        const u = U(ev.id);
        if (u && (u.ox !== 0 || u.oy !== 0)) {
          const ox0 = u.ox;
          const oy0 = u.oy;
          await this.tween(0.2, (k) => {
            u.ox = ox0 * (1 - ease(k));
            u.oy = oy0 * (1 - ease(k));
          });
        }
        u && (u.ox = 0, u.oy = 0, u.lift = 0);
        if (this.activeId === ev.id) this.activeId = '';
        this.lastAtk = null;
        break;
      }
      case 'end':
        break;
    }
  }

  /** Efecto visual del golpe sobre el objetivo, según el arma/elemento del ataque en curso. */
  private hitFx(u: Unit, ev: Extract<BattleEvent, { t: 'hit' }>): void {
    const a = ev.tag === 'estado' ? null : this.lastAtk;
    const c = this.pos(u);
    const k = u.k;
    const dir = u.c.side === 'party' ? 1 : -1;
    if (ev.crit) this.fxPush(0.4, (ctx, kk) => drawCritStar(ctx, c.x, c.y, kk, 11 * k));
    if (!a) {
      const el = elementOf(ev.dmgType);
      if (el !== 'fisico') this.fxPush(0.45, (ctx, kk) => drawExplosion(ctx, c.x, c.y, kk, 7 * k, el));
      return;
    }
    const col = a.color;
    switch (a.kind) {
      case 'slash':
      case 'claw':
        this.fxPush(0.3, (ctx, kk) => drawSlash(ctx, c.x, c.y, 8 * k, -dir, kk, col, ev.crit, a.kind === 'claw'));
        if (ev.crit) this.fxPush(0.3, (ctx, kk) => drawSlash(ctx, c.x, c.y, 6 * k, -dir, kk, col, true, true));
        break;
      case 'thrust':
        this.fxPush(0.25, (ctx, kk) => drawThrust(ctx, c.x, c.y, 9 * k, -dir, kk, col));
        break;
      case 'smash':
        shockRing(this.fx3, u.wx, u.wz, 0.9, col);
        this.fxPush(0.4, (ctx, kk) => drawShock(ctx, c.x, u.y + 2, 10 * k, kk, col));
        this.fxPush(0.3, (ctx, kk) => drawExplosion(ctx, c.x, c.y, kk, 5 * k, 'fisico'));
        break;
      case 'arrow':
        this.fxPush(0.25, (ctx, kk) => drawExplosion(ctx, c.x, c.y, kk, 4 * k, 'fisico'));
        break;
      case 'orb': {
        const bp = this.body(u);
        explosion(this.fx3, a.el, bp.x, bp.y, bp.z, 0.8);
        this.fxPush(0.55, (ctx, kk) => drawExplosion(ctx, c.x, c.y, kk, 9 * k, a.el));
        break;
      }
    }
  }

  private async playAttack(ev: Extract<BattleEvent, { t: 'attack' }>): Promise<void> {
    const from = this.units.get(ev.from);
    const targets = ev.to.map((id) => this.units.get(id)).filter((u): u is Unit => !!u);
    if (!from || !targets.length) return;
    const t0 = targets[0]!;
    const color = ev.color ?? (ev.dmgType ? SPELL_COLORS[ev.dmgType] : undefined) ?? '#d8d0bc';
    const kind = attackKind(ev.style, ev.dmgType);
    const el = elementOf(ev.dmgType);
    this.lastAtk = { kind, el, color, from: ev.from };
    const dir = from.c.side === 'party' ? -1 : 1;
    if (ev.style === 'melee') {
      const gap = 16 * from.k * 0.55;
      const tx = t0.hx - dir * gap - from.hx;
      const ty = t0.hy - from.hy;
      from.oy = 0;
      this.d.sfx('whoosh');
      this.setAnim(from, 'attack', 0.56);
      // Anticipación (retrocede y se agacha) y embestida; el pesado (contundente) salta.
      const jump = kind === 'smash' ? 16 : 6;
      await this.tween(0.14, (k) => {
        from.ox = -dir * 7 * k;
        from.squash = -0.5 * k;
      });
      from.squash = 0;
      await this.tween(0.17, (k) => {
        from.ox = -dir * 7 + (tx + dir * 7) * ease(k);
        from.oy = ty * ease(k);
        from.lift = jump * Math.sin(k * Math.PI);
        if (k > 0.2 && this.d.fx !== 'minimos') {
          const bp = this.body(from, 0.5);
          trailPuff(this.fx3, bp.x, bp.y, bp.z, color);
        }
      });
      from.lift = 0;
      return;
    }
    if (ev.style === 'ranged' || ev.style === 'cast') {
      this.d.sfx('whoosh');
      if (ev.style === 'cast') {
        this.setAnim(from, 'cast', 0.62);
        const bp = this.body(from, 0.7);
        statusPuff(this.fx3, bp.x, bp.y, bp.z, color);
        const hasTint = !!ev.dmgType && this.d.fx !== 'minimos';
        if (hasTint) this.tint = { color, a: 0 };
        // Carga: esfera de energía que crece sobre el lanzador
        await this.tween(0.28, (k) => {
          from.lift = 6 * Math.sin(k * Math.PI);
          if (this.tint) this.tint.a = 0.14 * Math.sin(k * Math.PI);
          const b = this.body(from, 0.78);
          this.projectiles.push({ x: b.x - dir * 0.18, y: b.y, z: b.z, kind: 'orb', color, size: 0.06 + k * 0.16 });
          if (k > 0.3) trailPuff(this.fx3, b.x - dir * 0.18, b.y, b.z, color);
        });
        this.tint = null;
        from.lift = 0;
      } else {
        // Tensar el arco: retroceso y vuelta
        this.setAnim(from, 'attack', 0.5);
        await this.tween(0.2, (k) => {
          from.ox = -dir * -6 * Math.sin(k * Math.PI);
        });
      }
      // Proyectil en vuelo hacia cada objetivo, con arco, estela y giro
      await this.tween(0.28, (k) => {
        const f = this.body(from, 0.72);
        for (const t of targets) {
          const tp = this.body(t, 0.55);
          const arc = kind === 'arrow' ? 0.75 : 0.35;
          const x = f.x + (tp.x - f.x) * k, z = f.z + (tp.z - f.z) * k;
          const y = f.y + (tp.y - f.y) * k + Math.sin(k * Math.PI) * arc;
          const dy = tp.y - f.y + Math.cos(k * Math.PI) * Math.PI * arc;
          const hyp = Math.hypot(tp.x - f.x, tp.z - f.z) || 1;
          this.projectiles.push({ x, y, z, kind: kind === 'arrow' ? 'arrow' : 'orb', color, size: kind === 'arrow' ? 1 : 0.1, yaw: Math.atan2(tp.x - f.x, tp.z - f.z), pitch: -Math.atan2(dy, hyp) });
          if (this.d.fx !== 'minimos' && (t === targets[0] || targets.length < 3)) trailPuff(this.fx3, x, y, z, color);
        }
      });
      return;
    }
    // 'self': brillo sobre el objetivo (curas, mejoras)
    const bp = this.body(t0, 0.5);
    statusPuff(this.fx3, bp.x, bp.y, bp.z, color);
    this.setAnim(from, 'cast', 0.5);
    await this.tween(0.24, (k) => {
      from.lift = 5 * Math.sin(k * Math.PI);
      from.squash = 0.3 * Math.sin(k * Math.PI);
    });
    from.lift = 0;
  }

  /** Fin de la batalla: pausa, saltitos y panel de resultado. */
  private async ending(): Promise<void> {
    const b = this.d.battle;
    this.activeId = '';
    this.setEnabled(false);
    this.refreshOrder(0, [], []);
    if (b.outcome === 'fled') {
      await this.wait(0.5);
      this.finish();
      return;
    }
    if (b.outcome === 'victory') {
      this.say('¡Victoria!', 2);
      this.d.sfx('fanfarria');
      for (const u of this.units.values()) if (u.c.side === 'party' && !u.dead) u.st = 'cheer';
      await this.wait(0.9);
    } else {
      this.say('Has caído...', 2);
      this.d.sfx('derrota');
      await this.wait(0.8);
    }
    this.showPanel(b.result);
  }

  private showPanel(res: BattleResult): void {
    const g = this.d.game;
    this.menuEl.style.display = 'none';
    this.partyEl.classList.add('res-hide');
    this.drawerEl.classList.remove('open');
    const lines: HTMLElement[] = [];
    if (res.outcome === 'victory') {
      const xp = g.battleXp(res);
      lines.push(h('h3', { text: 'Victoria' }));
      lines.push(...lootSummary(res, xp));
      if (res.escortDied) lines.push(h('p', { class: 'warn', text: '💀 Tu protegido ha caído: la escolta ha fracasado.' }));
      const best = ['legendario', 'epico', 'raro'].find((r) => res.items.some((i) => i.rarity === r));
      this.d.sfx(best === 'legendario' ? 'loot_legendario' : best === 'epico' ? 'loot_epico' : best === 'raro' ? 'loot_raro' : res.items.length ? 'loot_comun' : 'moneda');
    } else lines.push(h('h3', { text: 'Has caído...' }), h('p', { text: 'Despertarás en un lugar seguro.' }));
    lines.push(h('button', { class: 'primary b-continue', text: 'Continuar', onClick: () => this.finish() }));
    this.panelEl.replaceChildren(...lines);
    this.panelEl.classList.add('open');
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    this.d.onFinish();
  }

  // ===================================================================== menú
  private setEnabled(on: boolean): void {
    for (const b of Object.values(this.btns)) b.disabled = !on;
    this.menuEl.classList.toggle('waiting', !on);
    this.syncPetBar();
    if (!on) {
      this.targeting = null;
      this.closeDrawer();
    }
  }

  private run(fn: () => { ok: boolean; error?: string }): void {
    if (!this.choose) return;
    const r = fn();
    if (!r.ok) {
      this.say(r.error ?? 'No se puede.', 1.6);
      return;
    }
    this.targeting = null;
    this.partyEl.classList.remove('picking');
    this.hidePick();
    this.closeDrawer();
    this.setActive(null);
    this.setEnabled(false);
    this.choose();
  }

  private onAttack(): void {
    if (!this.choose) return;
    this.d.vibrate(8);
    if (this.targeting) {
      this.cancelTarget();
      return;
    }
    this.closeDrawer();
    const pc = this.d.battle.petTurn();
    if (pc?.pet) this.pickTarget('enemy', (id) => this.d.battle.petAct(pc.pet!.uid, { kind: 'attack', target: id }), undefined, 'attack');
    else this.pickTarget('enemy', (id) => this.d.battle.attack(id), undefined, 'attack');
  }

  /** Pide objetivo: auto si sólo hay uno; si no, hay que tocarlo. */
  private pickTarget(kind: TargetKind, run: (id: string) => { ok: boolean; error?: string }, only?: (c: Combatant) => boolean, from?: 'attack'): void {
    const b = this.d.battle;
    if (kind === 'allEnemies' || kind === 'self') return this.run(() => run(''));
    let cands = kind === 'enemy' ? b.foes() : b.party();
    if (only) cands = cands.filter(only);
    if (!cands.length) {
      this.say(kind === 'enemy' ? 'No hay objetivo válido.' : 'No hay aliado al que usarlo.', 1.4);
      return;
    }
    if (cands.length === 1) return this.run(() => run(cands[0]!.id));
    this.targeting = { kind, valid: new Set(cands.map((c) => c.id)), run };
    this.showPick('Elige objetivo', null);
    this.setActive(from === 'attack' ? 'attack' : this.lastSrc);
    this.partyEl.classList.toggle('picking', kind === 'ally');
    this.syncPetBar();
  }

  private cancelTarget(): void {
    this.targeting = null;
    this.partyEl.classList.remove('picking');
    this.hidePick();
    this.setActive(null);
    this.syncPetBar();
  }

  // ---- información de combatientes: mantener pulsado o con el icono ⓘ
  private infoBtn!: HTMLElement;
  private infoEl!: HTMLElement;
  private infoMode = false;
  private infoTimer = 0;
  private press: { x: number; y: number; timer: number; long: boolean } | null = null;

  private toggleInfo(): void {
    this.infoMode = !this.infoMode;
    this.infoBtn.classList.toggle('on', this.infoMode);
    if (!this.infoMode) this.hideInfo();
    else this.say('Toca a un combatiente para ver su información', 2.2);
  }

  /** Unidad bajo el dedo (opcionalmente sólo entre las `only`). */
  private unitAt(x: number, y: number, only?: Set<string>): Unit | null {
    let best: Unit | null = null;
    let bd = Infinity;
    for (const u of this.units.values()) {
      if (u.dead || u.alpha <= 0.05 || (only && !only.has(u.id))) continue;
      const w = 16 * u.k;
      const dx = Math.abs(x - u.hx);
      const dy = Math.abs(y - (u.hy - w * 0.5));
      if (dx < w * 0.65 && dy < w * 0.75) {
        const d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = u; }
      }
    }
    return best;
  }

  private showInfo(u: Unit): void {
    const i = unitInfo(this.d.battle, u.c);
    const row = (label: string, v: string) => h('div', { class: 'ir' }, [h('span', { text: label }), h('b', { text: v })]);
    const kids: Array<HTMLElement | null> = [
      h('div', { class: 'it' }, [h('b', { text: i.name }), h('small', { text: i.subtitle })]),
      h('div', { class: 'ib' }, [h('i', { attrs: { style: `width:${Math.round((100 * i.hp) / Math.max(1, i.maxHp))}%` } })]),
      row('PV', `${i.hp}/${i.maxHp}`),
      row('CA', String(i.ac)),
      i.statuses.length ? row('Estados', i.statuses.map((s) => `${STATUS_INFO[s.id].icon} ${STATUS_INFO[s.id].name} (${s.turns})`).join(' · ')) : null,
      i.weak.length ? row('Débil a', i.weak.join(', ')) : null,
      i.resist.length ? row('Resiste', i.resist.join(', ')) : null,
      i.immune.length ? row('Inmune', i.immune.map((s) => STATUS_INFO[s].name).join(', ')) : null,
      ...i.notes.map((n) => h('small', { class: 'in', text: n })),
      u.c.enemy ? bondBlock(captureInfo(u.c.enemy, this.d.game.state, u.c.statuses)) : null,
    ];
    this.infoEl.replaceChildren(...kids.filter((k): k is HTMLElement => !!k));
    this.infoEl.classList.add('show');
    window.clearTimeout(this.infoTimer);
    this.infoTimer = window.setTimeout(() => this.hideInfo(), 4500);
  }

  private hideInfo(): void {
    this.infoEl.classList.remove('show');
    window.clearTimeout(this.infoTimer);
  }

  private clearPress(): void {
    if (this.press) window.clearTimeout(this.press.timer);
    this.press = null;
  }

  private onDown(e: PointerEvent): void {
    if (this.capSkip) {
      this.capSkip();
      return;
    }
    const r = this.canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    this.clearPress();
    if (this.drawer) this.closeDrawer();
    const u = this.unitAt(x, y);
    const press = { x, y, long: false, timer: 0 };
    if (u) {
      press.timer = window.setTimeout(() => {
        press.long = true;
        this.showInfo(u);
        this.d.sfx('ui');
        this.d.vibrate(14);
      }, 350);
    }
    this.press = press;
  }

  private onMove(e: PointerEvent): void {
    if (!this.press) return;
    const r = this.canvas.getBoundingClientRect();
    if (Math.hypot(e.clientX - r.left - this.press.x, e.clientY - r.top - this.press.y) > 12) window.clearTimeout(this.press.timer);
  }

  private onUp(e: PointerEvent): void {
    const p = this.press;
    this.clearPress();
    if (!p || p.long) return;
    const r = this.canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (this.infoMode) {
      const u = this.unitAt(x, y);
      if (u) this.showInfo(u); else this.hideInfo();
      return;
    }
    this.hideInfo();
    this.onTap(e);
  }

  private onTap(e: PointerEvent): void {
    if (!this.targeting) return;
    const r = this.canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    let best: Unit | null = null;
    let bd = Infinity;
    for (const u of this.units.values()) {
      if (!this.targeting.valid.has(u.id)) continue;
      const w = 16 * u.k;
      const cx = u.hx;
      const cy = u.hy - w * 0.5;
      const dx = Math.abs(x - cx);
      const dy = Math.abs(y - cy);
      if (dx < w * 0.65 && dy < w * 0.75) {
        const d = dx * dx + dy * dy;
        if (d < bd) {
          bd = d;
          best = u;
        }
      }
    }
    if (!best) {
      this.cancelTarget();
      return;
    }
    const t = this.targeting;
    this.partyEl.classList.remove('picking');
    this.run(() => t.run(best!.id));
  }

  // ------------------------------------------------ hoja de habilidades/objetos
  private lastSrc: 'skill' | 'item' | null = null;
  private fleePending = false;

  private tapFx(fn: () => void): void {
    this.d.vibrate(8);
    fn();
  }

  private setActive(key: keyof BattleScene['btns'] | null): void {
    for (const [k, b] of Object.entries(this.btns)) b.classList.toggle('active', k === key);
  }

  /** Barra pequeña sobre los botones: «Elige objetivo ✕» o confirmación. */
  private showPick(text: string, confirm: (() => void) | null, okLabel = 'Huir'): void {
    const kids: HTMLElement[] = [h('span', { text })];
    if (confirm) kids.push(h('button', { class: 'ok', text: okLabel, onClick: () => { this.hidePick(); confirm(); } }));
    kids.push(h('button', { text: '✕ Cancelar', onClick: () => { if (this.targeting) this.cancelTarget(); else { this.hidePick(); this.setActive(null); } } }));
    this.pickEl.replaceChildren(...kids);
    this.pickEl.classList.add('open');
  }

  private hidePick(): void {
    this.pickEl.classList.remove('open');
    this.fleePending = false;
  }

  private fleeCard(): Card {
    const b = this.d.battle;
    const pc = b.petTurn();
    if (pc) return { icon: '🚪', name: 'Retirada', kind: 'Acción de mascota', description: `${pc.name} abandona el combate y queda a salvo en tu equipo.`, chips: [], lines: [{ tone: 'good', text: 'Sin heridas ni penalización' }, { tone: 'info', text: 'No cobra XP de este combate (sólo la parte de reserva)' }, { tone: 'info', text: 'Vuelve a combatir en la próxima batalla' }] };
    const foes = b.foes();
    const boss = foes.some((f) => f.boss);
    const p = this.d.game.state.player;
    const pct = fleeChance(derive(p).stats.DES, p.level, Math.max(1, ...foes.map((f) => f.enemy?.def.level ?? 1)), boss);
    return {
      icon: '🏃', name: 'Huir', kind: 'Acción', description: 'Intentas escapar del combate. Si fallas, pierdes el turno.', chips: [],
      lines: boss ? [{ tone: 'bad', text: 'No puedes huir de un jefe' }] : [{ tone: pct >= 0.5 ? 'good' : 'bad', text: `Probabilidad de éxito ${Math.round(pct * 100)} %` }, { tone: 'info', text: 'd20 + DES + competencia contra CD 10 + nivel enemigo' }],
    };
  }

  private onFlee(): void {
    if (!this.choose) return;
    this.d.vibrate(8);
    if (this.fleePending) return this.cancelTarget();
    this.cancelTarget();
    this.closeDrawer();
    const pc = this.d.battle.petTurn();
    if (pc?.pet) {
      this.showPick(`${pc.name} se retira y queda a salvo`, () => this.run(() => this.d.battle.petAct(pc.pet!.uid, { kind: 'retreat' })), 'Retirar');
      this.fleePending = true;
      this.setActive('flee');
      return;
    }
    const card = this.fleeCard();
    if (this.d.battle.foes().some((f) => f.boss)) return void this.run(() => this.d.battle.flee());
    const pct = card.lines[0]!.text.replace('Probabilidad de éxito ', '');
    this.showPick(`Huir: ${pct} de éxito`, () => this.run(() => this.d.battle.flee()));
    this.fleePending = true;
    this.setActive('flee');
  }

  private onKey(e: KeyboardEvent): void {
    if (this.destroyed || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') {
      if (this.targeting) this.cancelTarget();
      else this.closeDrawer();
      this.hidePick();
      return;
    }
    const order: Array<keyof BattleScene['btns']> = ['attack', 'skill', 'item', 'defend', 'flee'];
    const k = order[Number(e.key) - 1];
    if (k && !this.btns[k].disabled) this.btns[k].click();
  }

  /** Arrastrar la cabecera hacia abajo cierra la hoja. */
  private initSheetDrag(): void {
    sheetDrag(this.drawerEl, this.headEl, { onClose: () => this.closeDrawer() });
  }

  private closeDrawer(): void {
    this.drawer = null;
    this.drawerEl.classList.remove('open');
    this.partyEl.classList.remove('under');
    this.lastSrc = null;
    if (!this.targeting && !this.fleePending) this.setActive(null);
  }

  private toggleDrawer(kind: Sheet): void {
    if (!this.choose) return;
    this.d.vibrate(8);
    this.cancelTarget();
    if (kind === 'skills' && this.d.battle.petTurn()) kind = 'pmoves';
    if (this.drawer === kind || (kind !== 'items' && this.drawer === 'orders' && false)) return this.closeDrawer();
    this.openSheet(kind);
  }

  private cell(o: { icon: string | HTMLElement; name: string; badges?: Array<{ t: string; c?: string }>; why?: string | null; blocked?: boolean; on?: boolean; extra?: string; card?: () => Card | null; tap: () => void }): HTMLElement {
    const el = h('button', { class: `bm-cell${o.blocked ? ' blocked' : ''}${o.on ? ' on' : ''}${o.extra ? ` ${o.extra}` : ''}`, onClick: o.tap, attrs: { 'aria-label': o.name, ...(o.blocked ? { 'aria-disabled': 'true' } : {}) } }, [
      typeof o.icon === 'string' ? h('span', { class: 'ico', text: o.icon }) : o.icon,
      h('span', { class: `nm${o.name.length > 22 ? ' long' : ''}`, text: o.name }),
      o.badges?.length ? h('span', { class: 'bm-badges' }, o.badges.map((x) => h('span', { class: `bm-badge ${x.c ?? ''}`, text: x.t }))) : h('span'),
      o.why ? h('span', { class: 'why', text: o.why }) : null,
    ]);
    if (o.card) attachHold(el, o.card);
    return el;
  }

  private openSheet(kind: Sheet): void {
    const b = this.d.battle;
    const p = this.d.game.state.player;
    this.drawer = kind;
    this.lastSrc = kind === 'items' ? 'item' : 'skill';
    this.setActive(this.lastSrc);
    this.partyEl.classList.add('under');
    type Entry = { cat: string; el: HTMLElement };
    const entries: Entry[] = [];
    let cats: Array<{ id: string; label: string; n: number }> = [];
    let extraTabs: HTMLElement[] = [];
    let empty = '';
    if (kind === 'skills') {
      const list = b.skills();
      for (const s of list) {
        const cd = b.player.cooldowns[s.skill.id] ?? 0;
        const badges = [{ t: tierBadge(s.skill, p.res, p.level), c: tierOf(s.skill).kind === 'basic' ? 'free' : '' }, ...(s.skill.cooldown > 0 ? [{ t: cd > 0 ? `⏳${cd}` : `↻${s.skill.cooldown}`, c: 'cd' }] : [])];
        entries.push({
          cat: skillCategory(s.skill),
          el: this.cell({
            icon: s.skill.icon, name: s.skill.name, badges, why: s.usable ? null : s.reason, blocked: !s.usable,
            card: () => describeSkill(p, s.skill, { cost: s.cost, cooldownLeft: cd, reason: s.reason, res: p.res }),
            tap: () => {
              if (!s.usable) return this.say(s.reason ?? '', 1.4);
              this.closeDrawer();
              this.lastSrc = 'skill';
              this.pickTarget(s.target, (id) => b.useSkill(s.skill.id, id || undefined));
            },
          }),
        });
      }
      cats = usedCats(list, (x) => skillCategory(x.skill), SKILL_CATS);
      if (b.petCombatants().some((c) => !c.dead && !b.petManual(c))) extraTabs = [h('button', { class: 'bm-tab', text: '🐾 Mascota', onClick: () => this.openSheet('orders') })];
      empty = 'Aún no tienes habilidades.';
    } else if (kind === 'pmoves') {
      const pc = b.petTurn();
      const lg = pc?.pet ? b.legalPetActions(pc.pet.uid) : null;
      if (!pc?.pet || !lg) return this.closeDrawer();
      const st = b.petStatsNow(pc);
      const uid = pc.pet.uid;
      const catOf = (m: PetMoveDef) => (m.kind === 'daño' ? 'dano' : 'apoyo');
      for (const o of lg.moves) {
        const m = o.move;
        const color = PET_TYPE_COLOR[m.type] ?? '#fff';
        const badges: Array<{ t: string; c?: string }> = [
          { t: m.type, c: 'ty' },
          ...(m.cooldown > 0 ? [{ t: o.cooldown > 0 ? `⏳${o.cooldown}` : `↻${m.cooldown}`, c: 'cd' }] : []),
          ...(o.recommended ? [{ t: '★', c: 'rec' }] : []),
        ];
        const el = this.cell({
          icon: m.icon, name: m.name, badges, why: o.usable ? null : o.reason, blocked: !o.usable,
          card: () => describePetMove(m, st),
          tap: () => {
            if (!o.usable) return this.say(o.reason ?? '', 1.4);
            this.closeDrawer();
            this.lastSrc = 'skill';
            this.pickTarget(o.target, (id) => b.petAct(uid, { kind: 'move', move: m.id, ...(id ? { target: id } : {}) }));
          },
        });
        el.style.setProperty('--tc', color);
        entries.push({ cat: catOf(m), el });
      }
      const nAtk = lg.moves.filter((x) => x.move.kind === 'daño').length;
      cats = [{ id: 'dano', label: 'Ataque', n: nAtk }, { id: 'apoyo', label: 'Apoyo', n: lg.moves.length - nAtk }].filter((x) => x.n > 0);
      empty = `${pc.name} no conoce movimientos.`;
    } else if (kind === 'orders') {
      const pcs = b.petCombatants().filter((c) => !c.dead && c.pet);
      cats = pcs.map((pc) => ({ id: pc.pet!.uid, label: Pets.petName(pc.pet!), n: pc.pet!.moves.length + 1 }));
      for (const pc of pcs) {
        const pi = pc.pet!;
        const st = b.petStatsNow(pc);
        const cur = b.petOrders[pi.uid] ?? null;
        for (const id of pi.moves) {
          const m = Pets.getMove(id);
          if (!m) continue;
          entries.push({
            cat: pi.uid,
            el: this.cell({
              icon: m.icon, name: m.name, badges: cur === id ? [{ t: '✔' }] : [], on: cur === id, card: () => describePetMove(m, st),
              tap: () => { b.setPetOrder(id, pi.uid); this.say(`${Pets.petName(pi)} usará ${m.name}`, 1.4); this.closeDrawer(); },
            }),
          });
        }
        entries.push({ cat: pi.uid, el: this.cell({ icon: '🤖', name: 'Libre', badges: cur === null ? [{ t: '✔' }] : [], on: cur === null, card: () => ({ icon: '🤖', name: 'Libre', kind: 'Orden de mascota', description: 'La mascota decide qué hacer cada turno.', chips: [], lines: [] }), tap: () => { b.setPetOrder(null, pi.uid); this.closeDrawer(); } }) });
      }
      extraTabs = [h('button', { class: 'bm-tab', text: '‹ Habilidades', onClick: () => this.openSheet('skills') })];
    } else {
      const petC = b.petTurn();
      if (petC?.pet) {
        const lg = b.legalPetActions(petC.pet.uid)!;
        const uid = petC.pet.uid;
        const cur = lg.items;
        for (const o of cur) {
          const def = itemDef(o.item);
          entries.push({
            cat: itemCategory(def),
            el: this.cell({
              icon: itemIconElement(def.icon, 'dr-ico'), name: def.name, badges: [{ t: `×${o.item.qty}`, c: 'qty' }], why: o.usable ? null : o.reason, blocked: !o.usable, card: () => describeItem(p, o.item),
              tap: () => {
                if (!o.usable) return this.say(o.reason ?? '', 1.4);
                this.closeDrawer();
                this.lastSrc = 'item';
                this.pickTarget('ally', (id) => b.petAct(uid, { kind: 'item', item: o.item.uid, ...(id ? { target: id } : {}) }));
              },
            }),
          });
        }
        cats = usedCats(cur, (x) => itemCategory(itemDef(x.item)), ITEM_CATS);
        empty = 'No llevas objetos usables.';
      }
      const usable = petC?.pet ? [] : b.usableItems();
      for (const it of usable) {
        const def = itemDef(it);
        entries.push({
          cat: itemCategory(def),
          el: this.cell({
            icon: itemIconElement(def.icon, 'dr-ico'), name: def.name, badges: [{ t: `×${it.qty}`, c: 'qty' }], card: () => describeItem(p, it),
            ...(def.use?.bind ? bindCell(b, def) : {}),
            tap: () => {
              this.closeDrawer();
              this.lastSrc = 'item';
              const tk = b.itemTarget(it);
              if (tk === 'enemy') this.pickTarget('enemy', (id) => b.useItem(it.uid, id), (c) => !def.use?.bind || !!c.enemy?.def.pet);
              else this.pickTarget(tk, (id) => b.useItem(it.uid, id || undefined));
            },
          }),
        });
      }
      if (!petC?.pet) {
        cats = usedCats(usable, (x) => itemCategory(itemDef(x)), ITEM_CATS);
        empty = 'No llevas objetos usables.';
      }
    }
    // Pestaña activa: la recordada, o la primera con contenido.
    const memKey = kind;
    let cat = this.tabMem[memKey] && cats.some((c) => c.id === this.tabMem[memKey]) ? this.tabMem[memKey]! : cats[0]?.id ?? 'all';
    const paint = () => {
      this.tabMem[memKey] = cat;
      const tabs: HTMLElement[] = [...extraTabs.slice(kind === 'orders' ? 0 : 1)];
      if (cats.length > 1) {
        for (const c of cats) tabs.push(h('button', { class: `bm-tab${c.id === cat ? ' on' : ''}`, onClick: () => { cat = c.id; paint(); } }, [c.label, h('small', { text: String(c.n) })]));
      }
      if (kind === 'skills') tabs.push(...extraTabs);
      if (kind === 'skills') { const sb = resBar(p.res, this.d.game.cls, p.level, { compact: true }); if (sb) tabs.unshift(sb); }
      this.tabsEl.replaceChildren(...tabs);
      this.tabsEl.style.display = tabs.length ? '' : 'none';
      const shown = entries.filter((e) => cats.length <= 1 || e.cat === cat).map((e) => e.el);
      this.gridEl.replaceChildren(...(shown.length ? shown : [h('p', { class: 'bm-empty', text: empty })]));
      this.gridEl.scrollTop = 0;
      this.edgeFade();
    };
    paint();
    this.gridEl.onscroll = () => this.edgeFade();
    this.drawerEl.classList.add('open');
    requestAnimationFrame(() => this.edgeFade());
  }

  private edgeFade(): void {
    const g = this.gridEl;
    g.classList.toggle('at-top', g.scrollTop <= 2);
    g.classList.toggle('at-end', g.scrollTop + g.clientHeight >= g.scrollHeight - 2);
  }

  // =============================================================== panel y orden
  /** Marcador de turnos: ronda actual + separador + 2 de la siguiente (atenuados); los iconos se deslizan. */
  private orderChips = new Map<string, HTMLElement>();
  private orderSep: HTMLElement | null = null;
  private refreshOrder(round: number, order: string[], next: string[]): void {
    const b = this.d.battle;
    const plan = turnBarPlan(round, order, next).filter((ch) => {
      const u = this.units.get(ch.id);
      return !!u && !u.dead;
    });
    const keep = new Set(plan.map((p) => p.key));
    // Los que ya actuaron salen deslizándose por la izquierda.
    for (const [k, el] of this.orderChips) {
      if (keep.has(k)) continue;
      this.orderChips.delete(k);
      el.classList.add('out');
      el.style.transform = 'translateX(-46px)';
      window.setTimeout(() => el.remove(), 380);
    }
    let x = 0;
    let sepDone = false;
    plan.forEach((ch, i) => {
      const u = this.units.get(ch.id)!;
      const first = i === 0;
      if (ch.r === 1 && !sepDone && i > 0) {
        sepDone = true;
        if (!this.orderSep) {
          this.orderSep = h('span', { class: 'o-sep' });
          this.orderEl.append(this.orderSep);
        }
        this.orderSep.style.transform = `translateX(${x}px)`;
        this.orderSep.style.opacity = '1';
        x += 9;
      }
      const size = first ? 40 : 30;
      let el = this.orderChips.get(ch.key);
      const fresh = !el;
      if (!el) {
        const lv = levelOf(b, u.c);
        const col = u.c.kind === 'enemy' ? LEVEL_COLOR[levelTone(lv, this.d.game.state.player.level)] : '#d8e2f4';
        el = h('span', { class: 'o-chip', attrs: { title: u.name } }, [
          h('span', { class: 'o-img' }, [rigPortrait(u.key, u.rig, '', u.scale)]),
          h('i', { class: 'o-lv', text: String(lv), attrs: { style: `color:${col}` } }),
        ]);
        el.addEventListener('click', () => this.showInfo(u));
        el.style.transform = `translateX(${x + 30}px)`;
        el.style.opacity = '0';
        this.orderChips.set(ch.key, el);
        this.orderEl.append(el);
      }
      el.className = `o-chip ${u.c.kind === 'pet' ? 'pet' : u.c.side}${first ? ' first' : ''}${ch.r === 1 ? ' next' : ''}`;
      el.style.width = el.style.height = `${size}px`;
      const place = () => {
        el!.style.transform = `translateX(${x0}px)`;
        el!.style.opacity = ch.r === 1 ? '0.5' : '1';
      };
      const x0 = x;
      if (fresh) requestAnimationFrame(() => requestAnimationFrame(place)); else place();
      x += size + 5;
    });
    if (!sepDone && this.orderSep) this.orderSep.style.opacity = '0';
  }

  private buildParty(): void {
    this.rows.clear();
    this.partyEl.replaceChildren();
    for (const c of this.d.battle.party()) this.buildPartyRow(c);
    this.partyEl.classList.toggle('many', this.rows.size >= 3);
  }

  private buildPartyRow(c: Combatant): void {
    if (c.side !== 'party') return;
    const b = this.d.battle;
    const hp = h('i');
    const hpTx = h('em');
    const st = h('span', { class: 'b-st' });
    const bars: HTMLElement[] = [h('div', { class: 'bar hp' }, [hp, hpTx])];
    let mp: HTMLElement | undefined;
    let mpTx: HTMLElement | undefined;
    if (c.kind === 'player') {
      mp = h('i');
      mpTx = h('em');
      bars.push(h('div', { class: 'bar mp' }, [mp, mpTx]));
      mp.style.background = `linear-gradient(${this.d.game.cls.resource.color}, ${this.d.game.cls.resource.color}cc)`;
    }
    const turn = h('span', { class: 'turn' });
    const el = h('div', { class: `b-row ${c.kind}`, onClick: () => this.onRowTap(c.id) }, [
      h('b', { class: 'nm' }, [turn, h('span', { class: 'nt', text: c.name }), h('i', { class: 'lv', text: `Nv ${levelOf(b, c)}` })]), h('div', { class: 'bars' }, [st, ...bars]),
    ]);
    attachHold(el, () => null, { onHold: () => { const u = this.units.get(c.id); if (u) this.showInfo(u); } });
    this.partyEl.append(el);
    this.rows.set(c.id, { el, hp, hpTx, st, turn, ...(mp ? { mp } : {}), ...(mpTx ? { mpTx } : {}) });
  }

  private onRowTap(id: string): void {
    if (!this.targeting || !this.targeting.valid.has(id)) return;
    const t = this.targeting;
    this.partyEl.classList.remove('picking');
    this.run(() => t.run(id));
  }

  private syncRows(): void {
    const b = this.d.battle;
    for (const [id, r] of this.rows) {
      const u = this.units.get(id);
      if (!u) continue;
      const max = Math.max(1, u.maxHp);
      const shown = Math.round(Math.max(0, u.hpShown));
      const key = `${shown}|${b.petManual(u.c)}|${b.mp().value}|${b.state.player.res?.slots.join('')}|${u.c.statuses.map((s) => s.id + s.turns).join()}|${this.activeId === id}|${this.targeting?.valid.has(id) ?? false}|${u.c.buffs.length}|${u.c.surprised}`;
      if ((r.el as HTMLElement & { _k?: string })._k === key) continue;
      (r.el as HTMLElement & { _k?: string })._k = key;
      r.hp.style.width = `${(100 * shown) / max}%`;
      r.hpTx.textContent = `PV ${shown}/${max}`;
      if (r.mp && r.mpTx) {
        const m = b.mp();
        r.mp.style.width = `${(100 * m.value) / Math.max(1, m.max)}%`;
        r.mpTx.textContent = `${m.label} ${m.value}/${m.max}`;
      }
      const icons: HTMLElement[] = u.c.statuses.filter((s) => s.turns > 0).map((s) => {
        const e = h('span', { text: STATUS_INFO[s.id].icon });
        attachHold(e, () => describeStatus(s.id, s.turns));
        return e;
      });
      if (u.c.buffs.length) {
        const e = h('span', { text: '▲' });
        attachHold(e, () => ({ icon: '▲', name: 'Mejora', kind: 'Efecto activo', description: 'Un efecto positivo temporal.', chips: [], lines: u.c.buffs.map((x) => ({ tone: 'good' as const, text: `+${x.amount} ${x.stat === 'ca' ? 'CA' : x.stat} · ${Math.max(0, x.turns - 1)} turnos` })) }));
        icons.push(e);
      }
      if (u.c.stealth > 0) {
        const e = h('span', { text: '🌑' });
        attachHold(e, () => ({ icon: '🌑', name: 'Sigilo', kind: 'Efecto activo', description: 'Tu próximo ataque será con ventaja.', chips: [], lines: [{ tone: 'good', text: 'Ventaja en el próximo ataque' }] }));
        icons.push(e);
      }
      if (u.c.surprised) {
        const e = h('span', { text: '😮' });
        attachHold(e, () => ({ icon: '😮', name: 'Sorprendido', kind: 'Estado', description: 'Pierde su primera acción; los ataques contra él tienen ventaja y +50 % de daño.', chips: [], lines: [{ tone: 'bad', text: 'Sin acción en la ronda de sorpresa' }] }));
        icons.push(e);
      }
      r.st.replaceChildren(...icons);
      r.turn.textContent = this.activeId === id ? '▶' : '';
      r.el.classList.toggle('active', this.activeId === id);
      r.el.classList.toggle('down', u.dead);
      r.el.classList.toggle('auto', u.c.kind === 'pet' && !u.dead && !b.petManual(u.c));
      r.el.classList.toggle('pick', this.targeting?.valid.has(id) ?? false);
    }
  }

  /** Contexto GL perdido en plena batalla: pasa al modo simple sin perder la partida. */
  private degrade(quiet = false): void {
    if (this.destroyed || this.b3.flatMode) { if (!this.b3.flatMode) return; this.markReady(); return; }
    if (!quiet) diag.note('gl', 'Contexto GL perdido: modo simple', gpuCode('CTX', 1));
    const old = this.b3, oldCanvas = this.glCanvas;
    const gc = h('canvas', { class: 'b-gl' });
    const z = this.d.game.zone;
    this.plan = { mode: 'flat', quality: 'baja', antialias: false, pixelRatio: 1, fxMul: 0.3 };
    this.b3 = new Battle3D(gc, this.biome, 0, 0, QUALITY.baja, clockAt(0.3, 0), themeOf(z.def.generated?.biome), this.plan);
    this.glCanvas = gc;
    oldCanvas.replaceWith(gc);
    old.destroy();
    this.measure();
    this.layout(true);
    this.say('Gráficos simplificados', 2);
    this.markReady();
  }

  destroy(): void {
    this.destroyed = true;
    this.cap?.destroy();
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    this.b3.destroy();
    window.clearTimeout(this.msgTimer);
    window.clearTimeout(this.infoTimer);
    this.clearPress();
    document.removeEventListener('keydown', this.keyFn);
    hideCard();
    this.el.remove();
  }
}

/** Runa de vínculo en el menú de objetos: resaltada si hay criatura vinculable a la vista; atenuada con motivo si no. */
function bindCell(b: Battle, def: ItemDef): { extra: string; why?: string } {
  const foes = b.foes().filter((f) => f.enemy?.def.pet);
  if (!foes.length) return { extra: 'bindrune dim', why: 'Aquí no hay criatura vinculable' };
  const spec = runeSpec(def);
  const best = Math.max(...foes.map((f) => foeOdds(f.enemy!, f.statuses, b.state, spec)?.chance ?? 0));
  return { extra: 'bindrune', why: `Probabilidad ${Math.round(best * 100)}%` };
}
