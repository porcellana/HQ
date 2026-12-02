/**
 * MASCOTAS: lógica pura (sin DOM ni mapa), testeable.
 *  - Estadísticas por nivel (base + crecimiento × (nivel − 1)).
 *  - Experiencia, subida de nivel, aprendizaje de movimientos (máximo 4) y
 *    evolución (se puede detener una vez por nivel).
 *  - Eficacia de tipos, probabilidad de vínculo (captura) y entrenamiento en el
 *    establo con el paso del tiempo real.
 */
import { BIOMES, FAMILY_TYPE, PET_MOVES, PET_NATURES, PET_SPECIES, PET_TYPE_MAP } from '@/data/registry';
import { PET_FARM_MAX, PET_TEAM_MAX } from '@/data/config/pet_team';
import type { EnemyFamily, PetEvolution, PetMoveDef, PetNatureDef, PetSpeciesDef, PetStats, PetType } from '@/data/schema';

export const MAX_MOVES = 4;
export { PET_TEAM_MAX };
/** Capacidad de la granja (establo). */
export const STABLE_CAPACITY = PET_FARM_MAX;
/** Nivel máximo de una mascota. */
export const PET_MAX_LEVEL = 30;

export interface PetInstance {
  uid: string;
  species: string;
  /** Mote que le pone el jugador (opcional). */
  nickname?: string;
  level: number;
  /** Naturaleza (id de data/config/pet_natures): +10 % / −10 % a dos estadísticas. */
  nature: string;
  /** XP dentro del nivel actual. */
  xp: number;
  hp: number;
  moves: string[];
  /** Vínculo 0..100: sube al luchar juntos y da pequeños bonus. */
  bond: number;
  /** Debilitada (0 PV): no lucha hasta recuperarse. */
  down: boolean;
  /** Movimientos nuevos esperando a que el jugador elija cuál olvidar. */
  pendingMoves: string[];
  /** Puede evolucionar (el jugador verá la pantalla de evolución). */
  pendingEvolution: boolean;
  /** Nivel en el que se detuvo la evolución (se vuelve a ofrecer al subir). */
  declinedEvolutionAt?: number;
  /** Última vez (ms) que se la acarició (sube el vínculo, con espera). */
  lastPetted?: number;
  /** Instante (ms) desde el que entrena en el establo. */
  restSince?: number;
  /** Variante rara de colores distintos (+8 % a las estadísticas). */
  shiny?: boolean;
}

export interface PetsState {
  /** Equipo (hasta PET_TEAM_MAX, en orden): luchan juntas; la primera te sigue por defecto en el mapa. */
  team: PetInstance[];
  /** Granja del establo de Tobías: el resto, entrenando. */
  stable: PetInstance[];
  /** Ya se eligió la mascota inicial en el establo. */
  starterChosen: boolean;
  /** Especies vistas y vinculadas (bestiario). */
  seen: string[];
  caught: string[];
  /** Especies a las que se ha llegado evolucionando (colección, v0.25). Opcional: partidas antiguas no lo tienen. */
  evolved?: string[];
}

export function emptyPets(): PetsState {
  return { team: [], stable: [], starterChosen: false, seen: [], caught: [] };
}

export function getSpecies(id: string): PetSpeciesDef {
  const s = PET_SPECIES.get(id);
  if (!s) throw new Error(`Especie de mascota desconocida: ${id}`);
  return s;
}

export function getMove(id: string): PetMoveDef | undefined {
  return PET_MOVES.get(id);
}

export function petName(p: PetInstance): string {
  return p.nickname?.trim() || getSpecies(p.species).name;
}

export function getNature(id: string | undefined): PetNatureDef | undefined {
  return PET_NATURES.find((n) => n.id === id);
}

/** Naturaleza determinista a partir de un texto (migración de partidas antiguas). */
export function natureFromSeed(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PET_NATURES[h % PET_NATURES.length]!.id;
}

/** Estadísticas a un nivel (hacia abajo): base + crecimiento, naturaleza (±10 %, no la vida) y vínculo (hasta +10 %). */
export function statsAt(sp: PetSpeciesDef, level: number, bond = 0, nature?: string): PetStats {
  const n = getNature(nature);
  const f = (k: keyof PetStats) => {
    const nat = k === 'hp' || !n ? 1 : n.up === k ? 1.1 : n.down === k ? 0.9 : 1;
    return Math.floor((sp.base[k] + sp.growth[k] * (level - 1)) * nat * (1 + Math.min(100, bond) / 1000));
  };
  return { hp: f('hp'), atk: f('atk'), def: f('def'), spd: f('spd'), mag: f('mag') };
}

export function petStats(p: PetInstance): PetStats {
  const st = statsAt(getSpecies(p.species), p.level, p.bond, p.nature);
  if (!p.shiny) return st;
  return { hp: Math.floor(st.hp * 1.08), atk: Math.floor(st.atk * 1.08), def: Math.floor(st.def * 1.08), spd: Math.floor(st.spd * 1.08), mag: Math.floor(st.mag * 1.08) };
}

/** Colores alternativos de una variante rara: gira el tono (~150º) y aclara un poco. */
export function shinyColor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1]!, 16);
  let r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let hh = 0;
  if (d > 0) hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hh = (hh * 60 + 150 + 360) % 360;
  const l = Math.min(0.9, (mx + mn) / 2 + 0.06), sat = Math.max(0.45, d === 0 ? 0 : d / (1 - Math.abs(2 * ((mx + mn) / 2) - 1) || 1));
  const c = (1 - Math.abs(2 * l - 1)) * sat, x = c * (1 - Math.abs(((hh / 60) % 2) - 1)), mm = l - c / 2;
  const seg = Math.floor(hh / 60);
  const rgb = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][seg] as [number, number, number];
  [r, g, b] = rgb;
  const h2 = (v: number) => Math.round((v + mm) * 255).toString(16).padStart(2, '0');
  return `#${h2(r)}${h2(g)}${h2(b)}`;
}

/** Aspecto de una especie, con la variante rara si procede. */
export function lookOf(sp: PetSpeciesDef, shiny?: boolean): PetSpeciesDef['look'] {
  if (!shiny) return sp.look;
  return { ...sp.look, main: shinyColor(sp.look.main), dark: shinyColor(sp.look.dark), accent: shinyColor(sp.look.accent), ...(sp.look.traits ? { traits: { ...sp.look.traits, shiny: true } } : {}) };
}

/** Nivel justo antes de la primera evolución por nivel (o null si no evoluciona). */
export function nearEvolutionLevel(sp: PetSpeciesDef): number | null {
  const lv = (sp.evolutions ?? []).filter((e) => !e.item).map((e) => e.level);
  return lv.length ? Math.max(1, Math.min(...lv) - 1) : null;
}

/** Sube un nivel de golpe (caramelo de experiencia). */
export function candyLevel(p: PetInstance): PetGain | null {
  if (p.level >= PET_MAX_LEVEL) return null;
  return gainPetXp(p, petXpToNext(p.level) - p.xp);
}

// ------------------------------------------------------------------- vínculo
export const BOND_TIERS = [
  { min: 0, name: 'Desconfiada', perk: '' },
  { min: 25, name: 'Amistosa', perk: 'Hasta +10 % de estadísticas con el vínculo.' },
  { min: 50, name: 'Leal', perk: 'Sus movimientos se recargan 1 turno antes.' },
  { min: 80, name: 'Inseparable', perk: 'Una vez por combate resiste un golpe mortal con 1 PV.' },
] as const;

export function bondTier(bond: number): number {
  let t = 0;
  BOND_TIERS.forEach((x, i) => { if (bond >= x.min) t = i; });
  return t;
}

export const PET_CARESS_WAIT_MS = 30 * 60_000;

/** Acariciar: +3 de vínculo (con espera). Devuelve false si aún no toca. */
export function caress(p: PetInstance, now: number): boolean {
  if (p.lastPetted !== undefined && now - p.lastPetted < PET_CARESS_WAIT_MS) return false;
  p.lastPetted = now;
  p.bond = Math.min(100, p.bond + 3);
  return true;
}

/** XP para pasar de `level` al siguiente. */
export function petXpToNext(level: number): number {
  return Math.round(30 * Math.pow(level, 1.5));
}

/** Movimientos aprendidos hasta un nivel (los últimos 4). */
export function movesUpTo(sp: PetSpeciesDef, level: number): string[] {
  const list = sp.learnset.filter((l) => l.level <= level).map((l) => l.move);
  return [...new Set(list)].slice(-MAX_MOVES);
}

let uidN = 0;
export function newPetUid(): string {
  return `m${Date.now().toString(36)}${(uidN++).toString(36)}${Math.floor(Math.random() * 1e5).toString(36)}`;
}

/** Crea una mascota de una especie y nivel (con la vida al máximo). */
export function createPet(speciesId: string, level = 1, shiny = false): PetInstance {
  const sp = getSpecies(speciesId);
  const lv = Math.max(1, Math.min(PET_MAX_LEVEL, level));
  const nature = PET_NATURES[Math.floor(Math.random() * PET_NATURES.length)]!.id;
  return {
    uid: newPetUid(), species: sp.id, nature, level: lv, xp: 0, hp: statsAt(sp, lv).hp, moves: movesUpTo(sp, lv),
    bond: 0, down: false, pendingMoves: [], pendingEvolution: false, ...(shiny ? { shiny: true } : {}),
  };
}

export interface PetGain {
  levels: number;
  learned: string[];
}

/**
 * Suma experiencia. Sube de nivel, aprende movimientos (si hay hueco; si no,
 * quedan pendientes) y marca la evolución. `levelCap` limita el nivel (establo).
 */
export function gainPetXp(p: PetInstance, amount: number, levelCap = PET_MAX_LEVEL): PetGain {
  const out: PetGain = { levels: 0, learned: [] };
  const cap = Math.min(PET_MAX_LEVEL, levelCap);
  if (p.level >= cap) {
    p.xp = 0;
    return out;
  }
  p.xp += Math.max(0, Math.floor(amount));
  while (p.level < cap && p.xp >= petXpToNext(p.level)) {
    p.xp -= petXpToNext(p.level);
    p.level++;
    out.levels++;
    // v0.37.7: al subir de nivel recupera TODA la vida (como el jugador); las debilitadas no ganan XP en combate y siguen sin poder luchar.
    if (!p.down) p.hp = petStats(p).hp;
    const sp = getSpecies(p.species);
    for (const l of sp.learnset.filter((x) => x.level === p.level)) {
      if (p.moves.includes(l.move) || p.pendingMoves.includes(l.move)) continue;
      if (p.moves.length < MAX_MOVES) {
        p.moves.push(l.move);
        out.learned.push(l.move);
      } else p.pendingMoves.push(l.move);
    }
    if (p.declinedEvolutionAt !== p.level && evolutionOptions(p).length) p.pendingEvolution = true;
  }
  if (p.level >= cap) p.xp = 0;
  return out;
}

/** Resuelve un movimiento pendiente: `forget` = movimiento a olvidar, o null para no aprenderlo. */
export function resolveMove(p: PetInstance, move: string, forget: string | null): void {
  p.pendingMoves = p.pendingMoves.filter((m) => m !== move);
  if (!forget) return;
  const i = p.moves.indexOf(forget);
  if (i >= 0) p.moves[i] = move;
}

/** Entorno que las condiciones de evolución miran (v0.25): hora, bioma, lugar y el resto del equipo. */
export interface EvoEnv {
  /** 0 = pleno día, 1 = noche cerrada. */
  night?: number;
  biome?: string | undefined;
  place?: string | undefined;
  /** Resto del equipo (sin la mascota que evoluciona). */
  allies?: ReadonlyArray<Pick<PetInstance, 'species'>>;
}

/** ¿Se cumple el aliado pedido (`especie` o `tipo:<tipo>`)? */
export function allyMet(ally: string, env?: EvoEnv): boolean {
  if (!env?.allies) return false;
  if (ally.startsWith('tipo:')) return env.allies.some((a) => PET_SPECIES.get(a.species)?.type === ally.slice(5));
  return env.allies.some((a) => a.species === ally);
}

export const isNightNow = (env?: EvoEnv): boolean => (env?.night ?? 0) > 0.5;

/** ¿Cumple la rama sus condiciones? (el objeto sólo cuenta si se indica `hasItem`; hora/lugar/aliado, si se indica `env`). */
export function evolutionMet(p: PetInstance, e: PetEvolution, hasItem?: (id: string) => boolean, env?: EvoEnv): boolean {
  if (p.level < e.level) return false;
  if (e.minBond !== undefined && p.bond < e.minBond) return false;
  if (e.natures && !e.natures.includes(p.nature)) return false;
  if (e.item && !(hasItem?.(e.item))) return false;
  if (e.time && (!env || env.night === undefined || (e.time === 'noche') !== isNightNow(env))) return false;
  if (e.biome && !(env?.biome && e.biome.includes(env.biome))) return false;
  if (e.place && !(env?.place && e.place.includes(env.place as never))) return false;
  if (e.ally && !allyMet(e.ally, env)) return false;
  return true;
}

/** Ramas disponibles ahora. Sin `hasItem` sólo se consideran las que no piden objeto. */
export function evolutionOptions(p: PetInstance, hasItem?: (id: string) => boolean, env?: EvoEnv): PetEvolution[] {
  return (getSpecies(p.species).evolutions ?? []).filter((e) => (hasItem || !e.item) && evolutionMet(p, e, hasItem, env));
}

/** Texto de las condiciones de una rama. */
export function evolutionCondition(e: PetEvolution, itemName?: (id: string) => string): string {
  const parts = [`Nv ${e.level}`];
  if (e.minBond) parts.push(`vínculo ${e.minBond}+`);
  if (e.natures) parts.push(`naturaleza ${e.natures.map((n) => getNature(n)?.name ?? n).join('/')}`);
  if (e.item) parts.push(itemName ? itemName(e.item) : e.item);
  if (e.time) parts.push(e.time === 'noche' ? 'de noche' : 'de día');
  if (e.biome) parts.push(`bioma ${e.biome.map((b) => BIOMES.get(b)?.name ?? b).join('/')}`);
  if (e.place) parts.push(`lugar ${e.place.join('/')}`);
  if (e.ally) parts.push(`aliado ${e.ally.startsWith('tipo:') ? `de ${e.ally.slice(5)}` : (PET_SPECIES.get(e.ally)?.name ?? e.ally)}`);
  return parts.join(', ');
}

/** Resultado detallado de evolucionar (para la ceremonia y los avisos). */
export interface EvolveResult {
  from: PetSpeciesDef;
  to: PetSpeciesDef;
  before: PetStats;
  after: PetStats;
  /** Movimientos aprendidos al instante y movimientos que esperan elección (no cabían). */
  learned: string[];
  pending: string[];
  healed: number;
  bondGain: number;
  special: boolean;
}

/** Curación parcial y vínculo al evolucionar. */
export const EVO_HEAL_FRAC = 0.3;
export const EVO_BOND_GAIN = 5;

/**
 * Evoluciona con detalle. `to` elige la rama (por defecto la primera disponible sin objeto).
 * Mantiene la proporción de vida y la sube un 30 % de la vida máxima (si no está herida); +5 de vínculo.
 */
export function evolveDetailed(p: PetInstance, to?: string, hasItem?: (id: string) => boolean, env?: EvoEnv): EvolveResult | null {
  const sp = getSpecies(p.species);
  const opts = evolutionOptions(p, hasItem ?? (to ? () => true : undefined), env);
  const pick = to ? opts.find((e) => e.species === to) : opts[0] ?? (sp.evolutions ?? []).find((e) => !e.item && p.level >= e.level && !e.time && !e.biome && !e.place && !e.ally);
  if (!pick) {
    p.pendingEvolution = false;
    return null;
  }
  const before = petStats(p);
  const ratio = p.down ? 0 : p.hp / Math.max(1, before.hp);
  p.species = pick.species;
  p.pendingEvolution = false;
  delete p.declinedEvolutionAt;
  const oldBond = p.bond;
  p.bond = Math.min(100, p.bond + EVO_BOND_GAIN);
  const after = petStats(p);
  const hp0 = p.down ? 0 : Math.max(1, Math.round(after.hp * ratio));
  p.hp = p.down ? 0 : Math.min(after.hp, hp0 + Math.round(after.hp * EVO_HEAL_FRAC));
  const learned: string[] = [];
  const pending: string[] = [];
  // Al evolucionar aprende lo que le tocaba hasta su nivel y no sabía; si no hay hueco queda pendiente.
  for (const l of getSpecies(p.species).learnset.filter((x) => x.level <= p.level)) {
    if (p.moves.includes(l.move) || p.pendingMoves.includes(l.move)) continue;
    if (p.moves.length < MAX_MOVES) { p.moves.push(l.move); learned.push(l.move); } else { p.pendingMoves.push(l.move); pending.push(l.move); }
  }
  return { from: sp, to: getSpecies(p.species), before, after, learned, pending, healed: p.down ? 0 : p.hp - hp0, bondGain: p.bond - oldBond, special: !!pick.special };
}

/** Evoluciona. Devuelve la nueva especie o null. */
export function evolve(p: PetInstance, to?: string, hasItem?: (id: string) => boolean, env?: EvoEnv): PetSpeciesDef | null {
  return evolveDetailed(p, to, hasItem, env)?.to ?? null;
}

/** Detiene la evolución: se volverá a ofrecer al subir otro nivel. */
export function declineEvolution(p: PetInstance): void {
  p.pendingEvolution = false;
  p.declinedEvolutionAt = p.level;
}

/** Multiplicador de daño de un tipo de ataque contra un tipo defensor. */
export function typeMultiplier(attack: PetType, defender: PetType | null): number {
  if (!defender) return 1;
  const t = PET_TYPE_MAP.get(attack);
  if (!t) return 1;
  if (t.strong.includes(defender)) return 2;
  if (t.weak.includes(defender)) return 0.5;
  return 1;
}

/** Tipo de una familia de enemigos (para la eficacia). */
export function familyType(family: EnemyFamily): PetType {
  return FAMILY_TYPE[family];
}

/**
 * Probabilidad de vincular una criatura salvaje: cuanto menos vida le quede,
 * más fácil. Las raras y épicas cuestan más.
 */
export function captureChance(rarity: PetSpeciesDef['rarity'], hpRatio: number): number {
  const r = Math.max(0, Math.min(1, hpRatio));
  const mult = rarity === 'comun' ? 1 : rarity === 'raro' ? 0.8 : 0.62;
  const base = 0.16 + 0.74 * Math.pow(1 - r, 1.4) + (r <= 0.25 ? 0.12 : 0);
  return Math.max(0.06, Math.min(0.95, base * mult));
}
/** Mínimo garantizado con PV muy bajos (≤ 20 %), según rareza. */
export const LOW_HP_FLOOR: Record<PetSpeciesDef['rarity'], number> = { comun: 0.7, raro: 0.52, epico: 0.38 };
export const LOW_HP_RATIO = 0.2;

// ------------------------------------------------------------------ establo
/** XP por hora real en el establo (más cuanto mayor es la mascota). */
export function stableXpPerHour(level: number): number {
  return 20 + 6 * level;
}
/** Horas de entrenamiento que cuentan por cada día real (tope diario). */
export const STABLE_HOURS_PER_DAY = 8;

export interface TrainingReport {
  uid: string;
  name: string;
  levels: number;
  learned: string[];
}

/**
 * Entrenamiento en el establo: cada mascota gana XP según el tiempo real que
 * lleva allí (con tope diario) sin pasar del nivel del jugador. `now` es
 * inyectable para los tests.
 */
export function trainStable(pets: PetsState, now: number, playerLevel: number): TrainingReport[] {
  const out: TrainingReport[] = [];
  for (const p of pets.stable) {
    if (p.restSince === undefined) {
      p.restSince = now;
      continue;
    }
    const hours = Math.max(0, (now - p.restSince) / 3_600_000);
    if (hours < 0.05) continue;
    const days = Math.max(1, Math.ceil(hours / 24));
    const counted = Math.min(hours, days * STABLE_HOURS_PER_DAY);
    const gain = gainPetXp(p, counted * stableXpPerHour(p.level), playerLevel);
    // En el establo se aprende solo lo que cabe; el resto espera.
    p.restSince = now;
    // También se curan.
    p.down = false;
    p.hp = petStats(p).hp;
    if (gain.levels > 0) out.push({ uid: p.uid, name: petName(p), levels: gain.levels, learned: gain.learned });
  }
  return out;
}

/** Primera del equipo (la que se muestra en el HUD y recibe las órdenes por defecto). */
export function leadPet(pets: PetsState): PetInstance | null {
  return pets.team[0] ?? null;
}

/** Debilitada: no combate hasta curarla (nunca muere para siempre). */
export function isKO(p: PetInstance): boolean {
  return p.down || p.hp <= 0;
}

/** Miembros del equipo en condiciones de combatir (PV > 0, no debilitadas). */
export function fighters(pets: PetsState): PetInstance[] {
  return pets.team.filter((p) => !isKO(p));
}

export function findPet(pets: PetsState, uid: string): PetInstance | null {
  return pets.team.find((p) => p.uid === uid) ?? pets.stable.find((p) => p.uid === uid) ?? null;
}

/** Marca KO si llegó a 0 PV. */
export function settleKO(p: PetInstance): void {
  if (p.hp <= 0) {
    p.hp = 0;
    p.down = true;
  }
}

/** Cura PV (no revive). Devuelve lo recuperado. */
export function healPetHp(p: PetInstance, amount: number): number {
  if (isKO(p)) return 0;
  const max = petStats(p).hp;
  const before = p.hp;
  p.hp = Math.min(max, p.hp + Math.max(0, Math.floor(amount)));
  return p.hp - before;
}

/** Revive una mascota debilitada con una fracción de su vida máxima. */
export function revivePet(p: PetInstance, frac: number): boolean {
  if (!isKO(p)) return false;
  p.down = false;
  p.hp = Math.max(1, Math.round(petStats(p).hp * Math.max(0.05, Math.min(1, frac))));
  return true;
}

/** Cura por completo (posada, cuidador): también revive. */
export function fullHeal(p: PetInstance): void {
  p.down = false;
  p.hp = petStats(p).hp;
}

/** Regeneración lenta al caminar: 1 PV cada `every` pasos; la KO no se recupera sola. */
export function walkRegen(p: PetInstance, turn: number, every = 4): boolean {
  if (isKO(p) || turn % every !== 0) return false;
  return healPetHp(p, 1) > 0;
}

/**
 * Reparto de la XP de un combate: las que combatieron reciben la XP completa
 * (calculada con su nivel por la batalla); las del equipo que se quedaron fuera
 * (debilitadas antes o durante) reciben la mitad.
 */
export function splitPetXp(pets: PetsState, fought: Record<string, number>, benchBase: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of pets.team) {
    if (p.uid in fought) out[p.uid] = Math.max(0, Math.round(fought[p.uid]!));
    else out[p.uid] = Math.max(0, Math.round(benchBase * 0.5));
  }
  return out;
}

/** Deja una mascota del equipo en la granja. */
export function depositPet(pets: PetsState, uid: string, now: number): string | null {
  const i = pets.team.findIndex((x) => x.uid === uid);
  if (i < 0) return 'Esa mascota no está en tu equipo.';
  if (pets.stable.length >= STABLE_CAPACITY) return 'La granja está llena.';
  const [p] = pets.team.splice(i, 1);
  p!.restSince = now;
  pets.stable.push(p!);
  return null;
}

/**
 * Trae una mascota de la granja al equipo. Si el equipo está lleno hay que
 * indicar `swapUid` (la del equipo que ocupa su sitio y va a la granja).
 */
export function withdrawPet(pets: PetsState, uid: string, swapUid?: string, now = Date.now()): string | null {
  const i = pets.stable.findIndex((x) => x.uid === uid);
  if (i < 0) return 'Esa mascota no está en la granja.';
  if (pets.team.length >= PET_TEAM_MAX) {
    if (!swapUid) return `Tu equipo está completo (${PET_TEAM_MAX}). Elige a quién cambiar.`;
    const j = pets.team.findIndex((x) => x.uid === swapUid);
    if (j < 0) return 'Esa mascota no está en tu equipo.';
    const [p] = pets.stable.splice(i, 1);
    delete p!.restSince;
    const out = pets.team[j]!;
    out.restSince = now;
    pets.team[j] = p!;
    pets.stable.push(out);
    return null;
  }
  const [p] = pets.stable.splice(i, 1);
  delete p!.restSince;
  pets.team.push(p!);
  return null;
}

/** Mueve una mascota dentro del equipo (-1 antes, +1 después). */
export function moveInTeam(pets: PetsState, uid: string, dir: -1 | 1): boolean {
  const i = pets.team.findIndex((x) => x.uid === uid);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= pets.team.length) return false;
  [pets.team[i], pets.team[j]] = [pets.team[j]!, pets.team[i]!];
  return true;
}

/**
 * Añade una mascota nueva: al equipo si hay hueco; si no, a la granja
 * (excedente automático). 'lleno' sólo si la granja también está llena.
 */
export function addPet(pets: PetsState, p: PetInstance, now: number): 'equipo' | 'granja' | 'lleno' {
  if (!pets.caught.includes(p.species)) pets.caught.push(p.species);
  markSeen(pets, p.species);
  if (pets.team.length < PET_TEAM_MAX) {
    pets.team.push(p);
    return 'equipo';
  }
  if (pets.stable.length >= STABLE_CAPACITY) return 'lleno';
  p.restSince = now;
  pets.stable.push(p);
  return 'granja';
}

export function markSeen(pets: PetsState, species: string): void {
  if (!pets.seen.includes(species)) pets.seen.push(species);
}

/** Cadena evolutiva principal (sigue la primera rama) de la cría a la última etapa. */
export function evolutionLine(speciesId: string): PetSpeciesDef[] {
  let first = getSpecies(speciesId);
  for (;;) {
    const prev = [...PET_SPECIES.values()].find((s) => s.evolutions?.some((e) => e.species === first.id));
    if (!prev) break;
    first = prev;
  }
  const line = [first];
  for (;;) {
    const next = line[line.length - 1]!.evolutions?.[0];
    if (!next) break;
    line.push(getSpecies(next.species));
  }
  return line;
}

/** Especies de las que viene (para el bestiario). */
export function evolvesFrom(speciesId: string): Array<{ from: PetSpeciesDef; evo: PetEvolution }> {
  const out: Array<{ from: PetSpeciesDef; evo: PetEvolution }> = [];
  for (const s of PET_SPECIES.values()) for (const evo of s.evolutions ?? []) if (evo.species === speciesId) out.push({ from: s, evo });
  return out;
}
