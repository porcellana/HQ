/**
 * ENCUENTROS CON SENTIDO (v0.37.5, lógica pura). En vez de «1-3 enemigos iguales», cada grupo tiene un
 * TIPO (patrulla, campamento, guarida, emboscada, horda, élite, minijefe, ronda), enemigos MIXTOS por rol
 * (frontal + distancia + apoyo), afijos de élite y un nombre propio para los minijefes. Depende sólo del
 * contexto (zona, nivel, hora, clima, vida del jugador) y del Rng, así que se prueba con miles de semillas.
 */
import { AFFIXES, AFFIX_IDS, KIND_INFO, MINIBOSS_NAMES, TIERS, type AffixId, type EncounterKind, type Tier } from '@/data/encounters/afijos';
import type { EnemyDef } from '@/data/schema';
import type { Rng } from '@/engine/rng';
import { formatDice, parseDice } from '../rules/dice';

export type Role = 'frontal' | 'distancia' | 'apoyo' | 'escaramuza';

export interface PoolEntry { enemy: string; weight: number; min?: number; max?: number }

/** Rol de combate de un enemigo (para componer grupos equilibrados). */
export function roleOf(d: EnemyDef): Role {
  if (d.ai === 'ranged' || d.attack.range >= 3) return 'distancia';
  if (d.ai === 'caster' || (d.spells ?? []).some((s) => s.kind === 'heal' || s.kind === 'summon')) return 'apoyo';
  if (d.ai === 'skirmisher') return 'escaramuza';
  return 'frontal';
}

export interface PlanCtx {
  pool: PoolEntry[];
  getDef: (id: string) => EnemyDef | undefined;
  /** Nivel al que saldrán los enemigos. */
  level: number;
  /** 0 día … 1 noche cerrada. */
  night: number;
  weather?: string;
  /** Mazmorra / cueva (sin día ni noche). */
  underground?: boolean;
  /** Fracción de vida del jugador (0..1): herido = encuentros más suaves. */
  hpFrac: number;
  /** Aparece mientras exploras (permite emboscadas). */
  respawn?: boolean;
  minijefeAlive?: boolean;
  /** Tipo forzado (tests). */
  force?: EncounterKind;
}

export interface PlannedMember {
  enemy: string;
  role: Role;
  tier?: Tier;
  affix?: AffixId;
  /** Nombre propio (minijefes). */
  name?: string;
  /** Duerme (campamentos). */
  sleeping?: boolean;
  /** Es el líder del grupo (los demás le siguen). */
  leader?: boolean;
}

export interface PlannedGroup {
  kind: EncounterKind;
  members: PlannedMember[];
  /** Se queda cerca de un punto (campamento, guarida). */
  camp?: boolean;
  /** Aparece ya en alerta, cerca (emboscada). */
  ambush?: boolean;
  /** Amenaza relativa (suma de niveles^1,3 con multiplicadores). */
  threat: number;
}

export const MAX_GROUP = 6;

/** Tamaño máximo de grupo según el nivel (el principio es amable). */
export const maxSizeFor = (level: number): number => (level <= 2 ? 3 : level <= 5 ? 4 : level <= 9 ? 5 : MAX_GROUP);

const weightedKinds = (c: PlanCtx, hasBeast: boolean, hasWeak: boolean, hasSkirm: boolean): Array<[EncounterKind, number]> => {
  const hurt = c.hpFrac < 0.5;
  const w: Array<[EncounterKind, number]> = [['manada', 2.2], ['patrulla', 2.8]];
  if (!c.underground) w.push(['campamento', 1.8]);
  if (hasBeast && !c.underground) w.push(['guarida', 1.2]);
  if (c.respawn && hasSkirm && !hurt) w.push(['emboscada', c.weather === 'tormenta' ? 2 : 0.9]);
  if (hasWeak && c.level >= 3 && !hurt) w.push(['horda', 1]);
  if (c.level >= 3 && !hurt) w.push(['elite', 1.2]);
  if (c.level >= 5 && !hurt && !c.minijefeAlive) w.push(['minijefe', 0.4]);
  if (c.night > 0.5 && !c.underground) w.push(['ronda', 2.4]);
  return w;
};

/** Pesos de cada entrada del pool según la hora (no-muertos de noche, humanos de día). */
function poolWeight(c: PlanCtx, e: PoolEntry): number {
  const d = c.getDef(e.enemy);
  if (!d) return 0;
  let w = e.weight;
  if (!c.underground) {
    if (d.family === 'no-muerto') w *= c.night > 0.5 ? 2.5 : 0.7;
    if (d.family === 'humano') w *= c.night > 0.5 ? 0.6 : 1.6;
  }
  return w;
}

const pickWeighted = <T>(rng: Rng, list: T[], f: (x: T) => number): T | undefined => {
  const ok = list.filter((x) => f(x) > 0);
  return ok.length ? rng.weighted(ok, f) : undefined;
};

const mem = (enemy: string, role: Role, extra: Partial<PlannedMember> = {}): PlannedMember => ({ enemy, role, ...extra });

const tierMult = (t?: Tier): number => (t === 'minijefe' ? 3.4 : t === 'elite' ? 1.8 : 1);
export const threatOfGroup = (members: PlannedMember[], level: number, getDef: PlanCtx['getDef']): number =>
  Math.round(members.reduce((a, m) => a + Math.pow(Math.max(1, (getDef(m.enemy)?.level ?? level) * 0.5 + level * 0.5), 1.3) * tierMult(m.tier), 0));

/** Planifica UN grupo. */
export function planGroup(c: PlanCtx, rng: Rng): PlannedGroup | null {
  const entries = c.pool.filter((e) => c.getDef(e.enemy));
  if (!entries.length) return null;
  const withRole = entries.map((e) => ({ e, role: roleOf(c.getDef(e.enemy)!) }));
  const byRole = (r: Role) => withRole.filter((x) => x.role === r);
  const hasBeast = entries.some((e) => c.getDef(e.enemy)!.family === 'bestia' && !c.getDef(e.enemy)!.pet);
  const lowest = Math.min(...entries.map((e) => c.getDef(e.enemy)!.level));
  const hasWeak = entries.some((e) => c.getDef(e.enemy)!.level <= lowest + 1 && (e.max ?? 1) >= 2);
  const kinds = weightedKinds(c, hasBeast, hasWeak, byRole('escaramuza').length + byRole('distancia').length > 0);
  const kind: EncounterKind = c.force ?? rng.weighted(kinds, (k) => k[1])[0];
  const cap = maxSizeFor(c.level);
  const pickRole = (r: Role[], fallback = true): string | undefined => {
    for (const rr of r) {
      const hit = pickWeighted(rng, byRole(rr), (x) => poolWeight(c, x.e));
      if (hit) return hit.e.enemy;
    }
    return fallback ? pickWeighted(rng, entries, (e) => poolWeight(c, e))?.enemy : undefined;
  };
  let members: PlannedMember[] = [];
  let camp = false;
  let ambush = false;
  const make = (id: string, extra: Partial<PlannedMember> = {}) => mem(id, roleOf(c.getDef(id)!), extra);

  if (kind === 'manada' || (kind === 'guarida' && !hasBeast)) {
    const e = pickWeighted(rng, entries, (x) => poolWeight(c, x));
    if (!e) return null;
    const n = Math.min(cap, rng.int(e.min ?? 1, e.max ?? 1));
    members = Array.from({ length: n }, () => make(e.enemy));
  } else if (kind === 'patrulla' || kind === 'ronda') {
    const size = Math.min(cap, rng.int(2, c.level >= 6 ? 4 : 3));
    const front = pickRole(['frontal', 'escaramuza']);
    members.push(make(front!));
    if (size >= 2) members.push(make(pickRole(['distancia', 'escaramuza', 'frontal'])!));
    if (size >= 3) members.push(make(pickRole(['apoyo', 'frontal', 'distancia'])!));
    if (size >= 4) members.push(make(pickRole(['frontal'])!));
    if (kind === 'ronda') {
      // Sólo no-muertos si el bioma los tiene.
      const und = entries.filter((e) => c.getDef(e.enemy)!.family === 'no-muerto');
      if (und.length) members = members.map((m) => (c.getDef(m.enemy)!.family === 'no-muerto' ? m : make(rng.pick(und).enemy)));
    }
    members[0]!.leader = true;
  } else if (kind === 'campamento') {
    camp = true;
    const size = Math.min(cap, rng.int(3, c.level >= 5 ? 5 : 4));
    members.push(make(pickRole(['frontal'])!), make(pickRole(['distancia', 'frontal'])!));
    if (size >= 3) members.push(make(pickRole(['apoyo', 'frontal'])!));
    while (members.length < size) members.push(make(pickRole(['frontal', 'escaramuza'])!));
    members.forEach((m, i) => { m.sleeping = i !== 1; });
    members[0]!.leader = true;
    if (c.level >= 4 && rng.chance(0.3)) { members[0]!.tier = 'elite'; members[0]!.affix = rng.pick(AFFIX_IDS); }
  } else if (kind === 'guarida') {
    camp = true;
    const beasts = entries.filter((e) => c.getDef(e.enemy)!.family === 'bestia' && !c.getDef(e.enemy)!.pet);
    const e = pickWeighted(rng, beasts, (x) => poolWeight(c, x))!;
    const n = Math.min(cap - 1, rng.int(2, 3));
    members = Array.from({ length: n }, () => make(e.enemy, { sleeping: rng.chance(0.5) }));
    members.unshift(make(e.enemy, { tier: 'elite', affix: rng.pick(AFFIX_IDS), leader: true }));
  } else if (kind === 'emboscada') {
    ambush = true;
    const size = Math.min(cap, rng.int(2, 3));
    members.push(make(pickRole(['escaramuza', 'distancia', 'frontal'])!));
    while (members.length < size) members.push(make(pickRole(['distancia', 'escaramuza', 'frontal'])!));
    members[0]!.leader = true;
  } else if (kind === 'horda') {
    const weak = entries.filter((e) => c.getDef(e.enemy)!.level <= lowest + 1);
    const e = pickWeighted(rng, weak, (x) => poolWeight(c, x)) ?? entries[0]!;
    const n = Math.min(cap, rng.int(4, 6));
    members = Array.from({ length: n }, () => make(e.enemy));
    members[0]!.leader = true;
  } else if (kind === 'elite') {
    const top = withRole.filter((x) => c.getDef(x.e.enemy)!.level >= Math.max(lowest, c.level - 6));
    const lead = pickWeighted(rng, top.length ? top : withRole, (x) => poolWeight(c, x.e));
    if (!lead) return null;
    members.push(make(lead.e.enemy, { tier: 'elite', affix: rng.pick(AFFIX_IDS), leader: true }));
    const esc = Math.min(cap - 1, rng.int(1, c.level >= 6 ? 3 : 2));
    for (let i = 0; i < esc; i++) members.push(make(pickRole(['frontal', 'distancia', 'apoyo'])!));
  } else {
    // minijefe errante con nombre propio
    const strong = [...withRole].sort((a, b) => c.getDef(b.e.enemy)!.level - c.getDef(a.e.enemy)!.level).slice(0, 3);
    const lead = pickWeighted(rng, strong, (x) => poolWeight(c, x.e)) ?? strong[0]!;
    const fam = c.getDef(lead.e.enemy)!.family;
    const names = MINIBOSS_NAMES[fam] ?? MINIBOSS_NAMES['humano']!;
    members.push(make(lead.e.enemy, { tier: 'minijefe', affix: rng.pick(AFFIX_IDS), name: rng.pick(names), leader: true }));
    const esc = Math.min(cap - 1, rng.int(1, 2));
    for (let i = 0; i < esc; i++) members.push(make(pickRole(['frontal', 'distancia'])!));
  }
  members = members.slice(0, MAX_GROUP);
  if (!members.length) return null;
  // Herido: sin afijos ni élites en grupos que no lo sean ya (dificultad adaptativa suave).
  if (c.hpFrac < 0.5) for (const m of members) if (m.tier === 'elite' && kind !== 'elite') { delete m.tier; delete m.affix; }
  // Bajo nivel: nada de élites/afijos antes del 3 (ya cubierto por los pesos; seguridad extra).
  if (c.level < 3) for (const m of members) { delete m.tier; delete m.affix; }
  return { kind, members, ...(camp ? { camp: true } : {}), ...(ambush ? { ambush: true } : {}), threat: threatOfGroup(members, c.level, c.getDef) };
}

/** Plan inicial de una zona: `count` grupos (menos si vas herido), con tope de enemigos. */
export function encounterPlan(c: PlanCtx, rng: Rng, count: number, maxEnemies = 12): PlannedGroup[] {
  const n = c.hpFrac < 0.4 ? Math.max(1, Math.ceil(count * 0.6)) : count;
  const out: PlannedGroup[] = [];
  let total = 0;
  let mini = !!c.minijefeAlive;
  for (let i = 0; i < n; i++) {
    const g = planGroup({ ...c, minijefeAlive: mini }, rng);
    if (!g) continue;
    if (total + g.members.length > maxEnemies && out.length) break;
    if (g.kind === 'minijefe') mini = true;
    total += g.members.length;
    out.push(g);
  }
  return out;
}

/**
 * Convierte un enemigo ya escalado al nivel de la zona en su versión élite/minijefe/afijo.
 * El id NO cambia (las misiones de «derrota X» siguen contando).
 */
export function applyTier(def: EnemyDef, hpMul: number, m: Pick<PlannedMember, 'tier' | 'affix' | 'name'>): { def: EnemyDef; hpMul: number } {
  if (!m.tier && !m.affix) return { def, hpMul };
  const t = m.tier ? TIERS[m.tier] : undefined;
  const a = m.affix ? AFFIXES[m.affix] : undefined;
  const dmg = parseDice(def.attack.dice);
  const bonus = (a?.dmg ?? 0) + (m.tier === 'minijefe' ? Math.ceil(def.level / 2) : m.tier === 'elite' ? Math.ceil(def.level / 4) : 0);
  const attack = {
    ...def.attack,
    toHit: def.attack.toHit + (t?.toHit ?? 0) + (a?.toHit ?? 0),
    dice: formatDice({ ...dmg, modifier: dmg.modifier + bonus }),
    ...(a?.status ? { applyStatus: a.status } : {}),
  };
  const resist = [...new Set([...(def.resist ?? []), ...(a?.resist ?? [])])];
  const immune = a?.status ? [...new Set([...(def.immune ?? []), 'veneno' as const])] : def.immune;
  const name = m.name ? `${m.name}, ${def.name.toLowerCase()}` : a ? `${a.name} ${def.name}` : def.name;
  const out: EnemyDef = {
    ...def, name, attack, ac: def.ac + (t?.ac ?? 0) + (a?.ac ?? 0), xp: Math.round(def.xp * (t?.xp ?? 1.2)),
    ...(resist.length ? { resist } : {}), ...(immune ? { immune } : {}),
    ...(t ? { lootTable: t.loot } : {}),
  };
  return { def: out, hpMul: hpMul * (t?.hp ?? 1) * (a?.hp ?? 1) };
}

export const kindLabel = (k: EncounterKind): string => KIND_INFO[k].label;
