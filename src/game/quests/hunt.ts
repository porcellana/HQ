/**
 * CAZA POR MISIÓN (v0.26) — lógica PURA.
 * - `huntBias`: enemigos buscados por misiones activas (kill / collect de drops) y cuánto pesan
 *   en el spawn de la zona objetivo (×4) y sus vecinas inmediatas (×2).
 * - `questDropRolls`: objetos de misión con probabilidad mínima por baja del enemigo (40 %) y
 *   «pity timer» (tras 3 bajas sin objeto, el siguiente es seguro).
 */
import { ENEMIES, LOOT_TABLES } from '@/data/registry';
import type { EnemyDef, QuestDef } from '@/data/schema';
import { QUESTS } from '@/data/registry';
import { objectiveProgress, type QuestHolder } from './quests';

export const HUNT_TARGET_MULT = 4;
export const HUNT_NEIGHBOR_MULT = 2;
export const QUEST_DROP_CHANCE = 0.4;
/** Bajas sin objeto tras las cuales el siguiente drop es seguro. */
export const PITY_AFTER = 3;

const baseId = (id: string): string => id.replace(/\.[dh]\d*$/, '');

/** ¿Este enemigo puede soltar el objeto (según su tabla de botín)? */
export function dropsItem(def: Pick<EnemyDef, 'lootTable'>, itemId: string): boolean {
  const t = def.lootTable ? LOOT_TABLES.get(def.lootTable) : undefined;
  return !!t?.entries.some((e) => 'item' in e && e.item === itemId);
}

export interface Want {
  quest: string;
  /** Zona objetivo de la misión (si se sabe). */
  zone: string | null;
  enemies: Set<string>;
  item?: string;
  /** Bajas / objetos que faltan (v0.35). */
  remaining?: number;
}

/** Objetivos pendientes de caza/recolección de drops de las misiones activas. */
export function activeWants(h: QuestHolder, goalZone: (q: QuestDef) => string | null): Want[] {
  const out: Want[] = [];
  for (const [id, st] of Object.entries(h.quests)) {
    if (st.status !== 'activa') continue;
    const q = QUESTS.get(id);
    if (!q) continue;
    q.objectives.forEach((o, i) => {
      const p = objectiveProgress(h, q, i);
      if (p.have >= p.need) return;
      const zone = q.zoneHint ?? goalZone(q);
      if (o.type === 'kill') {
        const en = new Set([...ENEMIES.values()].filter((e) => (o.enemy ? e.id === o.enemy : e.family === o.family)).map((e) => e.id));
        if (en.size) out.push({ quest: id, zone, enemies: en, remaining: p.need - p.have });
      } else if (o.type === 'collect') {
        const en = new Set([...ENEMIES.values()].filter((e) => dropsItem(e, o.item)).map((e) => e.id));
        if (en.size) out.push({ quest: id, zone, enemies: en, item: o.item, remaining: p.need - p.have });
      }
    });
  }
  return out;
}

/** Multiplicador de peso por enemigo para esta zona (1 si ninguna misión lo busca aquí). */
export function huntBias(wants: Want[], zoneId: string, neighbors: (id: string) => string[]): Map<string, number> {
  const here = baseId(zoneId);
  const m = new Map<string, number>();
  for (const w of wants) {
    if (!w.zone) continue;
    const goal = baseId(w.zone);
    const mult = goal === here ? HUNT_TARGET_MULT : neighbors(goal).includes(here) ? HUNT_NEIGHBOR_MULT : 1;
    if (mult <= 1) continue;
    for (const e of w.enemies) m.set(e, Math.max(m.get(e) ?? 1, mult));
  }
  return m;
}

/** Peso de un grupo del encuentro con el sesgo de las misiones. */
export const biasedWeight = (weight: number, enemy: string, bias: Map<string, number>): number => weight * (bias.get(enemy) ?? 1);

export interface DropRoll { item: string; give: boolean; pity: number }

/**
 * Tras una baja: para cada objeto de misión que este enemigo puede soltar y aún falta,
 * decide si se añade uno. `already` = objetos que el botín normal ya dio; `pity` = contadores
 * por objeto (se modifican y deben guardarse).
 */
export function questDropRolls(
  wants: Want[], enemy: Pick<EnemyDef, 'id'>, already: ReadonlySet<string>, pity: Record<string, number>, rng: { chance(p: number): boolean },
): DropRoll[] {
  const out: DropRoll[] = [];
  const seen = new Set<string>();
  for (const w of wants) {
    if (!w.item || seen.has(w.item) || !w.enemies.has(enemy.id)) continue;
    seen.add(w.item);
    if (already.has(w.item)) { pity[w.item] = 0; continue; }
    const n = (pity[w.item] ?? 0) + 1;
    const give = n > PITY_AFTER || rng.chance(QUEST_DROP_CHANCE);
    pity[w.item] = give ? 0 : n;
    out.push({ item: w.item, give, pity: pity[w.item]! });
  }
  return out;
}

/** Pista «Aparecen en: …» para un objetivo: nombre de la zona objetivo. */
export function huntHint(zoneName: string | null, o: { type: string }): string | null {
  return zoneName && (o.type === 'kill' || o.type === 'collect') ? `Aparecen en: ${zoneName}` : null;
}

// ===================================================================== v0.35: garantía y reposición
/** Objetivos vivos que se garantizan al entrar en la zona objetivo. */
export const HUNT_GUARANTEE = 4;
/** Mientras falten bajas se repone hasta mantener este número de objetivos vivos. */
export const HUNT_ALIVE_MIN = 3;
export const HUNT_STEP_MULT = 3;
export const HUNT_STEP_CAP = 0.16;
export const HUNT_EXTRA_ACTIVE = 2;
/** Cada cuántos turnos (de juego) se intenta reponer un objetivo. */
export const HUNT_TICK = 6;
/** Turnos de ausencia que equivalen a un grupo reaparecido. */
export const ABSENCE_TURNS = 25;
export const SYNTHETIC_WEIGHT = 6;
/** Área de referencia (casillas) y tope de enemigos activos. */
export const AREA_BASE = 1600;
export const ACTIVE_CAP = 24;
export const RESPAWN_MIN_DIST = 5;
export const NEAR_MIN = 8;
export const NEAR_MAX = 20;

/** ¿La misión con objetivo en `goal` se cumple en la zona `here` (la misma o su subzona, no casas)? */
export function isGoalZone(goal: string, here: string): boolean {
  if (goal === here) return true;
  return baseId(goal) === goal && baseId(here) === goal && !/\.h\d*$/.test(here);
}

export interface HuntTarget { enemy: string; remaining: number; inGroups: boolean }
export interface HuntPlan {
  targets: HuntTarget[];
  /** Todos los enemigos que cuentan para las misiones de aquí. */
  match: Set<string>;
  /** Bajas pendientes (suma). */
  remaining: number;
}

export const EMPTY_PLAN: HuntPlan = { targets: [], match: new Set(), remaining: 0 };

/**
 * Plan de caza de la zona `zoneId`: qué enemigos hay que tener presentes. Si el buscado no está en
 * los `groups`, se elige uno (el de nivel más cercano) para inyectarlo como grupo sintético.
 */
export function huntPlan(
  wants: Want[], zoneId: string, groups: ReadonlyArray<{ enemy: string; weight: number }>, zoneLevel: number,
  skip: (id: string) => boolean = (id) => { const d = ENEMIES.get(id); return !d || !!d.boss || !!d.pet; },
): HuntPlan {
  const targets = new Map<string, HuntTarget>();
  const match = new Set<string>();
  for (const w of wants) {
    if (!w.zone || !isGoalZone(w.zone, zoneId)) continue;
    const cands = [...w.enemies].filter((id) => !skip(id));
    if (!cands.length) continue;
    const need = Math.max(1, w.item ? Math.ceil((w.remaining ?? 1) * 1.5) : (w.remaining ?? 1));
    const here = cands.filter((id) => groups.some((g) => g.enemy === id));
    const weightOf = (id: string) => groups.filter((g) => g.enemy === id).reduce((a, g) => a + g.weight, 0);
    const lvl = (id: string) => Math.abs((ENEMIES.get(id)?.level ?? 1) - zoneLevel);
    const pick = here.length ? [...here].sort((a, b) => weightOf(b) - weightOf(a) || a.localeCompare(b))[0]!
      : [...cands].sort((a, b) => lvl(a) - lvl(b) || a.localeCompare(b))[0]!;
    for (const id of cands) match.add(id);
    const t = targets.get(pick);
    if (t) t.remaining += need;
    else targets.set(pick, { enemy: pick, remaining: need, inGroups: here.includes(pick) });
  }
  const list = [...targets.values()];
  return { targets: list, match, remaining: list.reduce((a, t) => a + t.remaining, 0) };
}

type Grp = { enemy: string; weight: number; min?: number; max?: number };
/** Grupos de la zona más los sintéticos de los objetivos que no vivían allí. */
export function groupsWithHunt(groups: readonly Grp[], plan: HuntPlan): Grp[] {
  const out: Grp[] = [...groups];
  for (const t of plan.targets) if (!t.inGroups) out.push({ enemy: t.enemy, weight: SYNTHETIC_WEIGHT, min: 1, max: t.remaining >= 3 ? 2 : 1 });
  return out;
}

/** Objetivos vivos que conviene tener ahora (garantía al entrar: `HUNT_GUARANTEE`; luego `HUNT_ALIVE_MIN`). */
export const huntDesired = (plan: HuntPlan, cap: number = HUNT_ALIVE_MIN): number => Math.min(plan.remaining, cap);
export const huntLacking = (plan: HuntPlan, alive: number, cap: number = HUNT_ALIVE_MIN): boolean => plan.remaining > 0 && alive < huntDesired(plan, cap);

/** Factor de tamaño de zona: sqrt(área / base), entre 1 y 2,5. */
export const areaScale = (area: number): number => Math.max(1, Math.min(2.5, Math.sqrt(Math.max(1, area) / AREA_BASE)));

export interface EncRates { initial: number; maxActive: number; perStepChance: number }
/** Ritmos efectivos: escala por área (tope ACTIVE_CAP) y, si faltan objetivos, reaparición más ágil. */
export function encounterRates(enc: EncRates, area: number, hunt?: { plan: HuntPlan; alive: number }): EncRates {
  const sc = areaScale(area);
  const initial = Math.max(enc.initial, Math.min(12, Math.round(enc.initial * sc)));
  let maxActive = Math.max(enc.maxActive, Math.min(ACTIVE_CAP, Math.round(enc.maxActive * sc)));
  let perStepChance = Math.max(enc.perStepChance, Math.min(0.12, enc.perStepChance * Math.min(sc, 2)));
  if (hunt && huntLacking(hunt.plan, hunt.alive)) {
    perStepChance = Math.min(HUNT_STEP_CAP, Math.max(perStepChance * HUNT_STEP_MULT, enc.perStepChance));
    maxActive = Math.min(ACTIVE_CAP + HUNT_EXTRA_ACTIVE, maxActive + HUNT_EXTRA_ACTIVE);
  }
  return { initial, maxActive, perStepChance };
}

/** Qué colocar al entrar: grupos normales (con reposición por ausencia) y objetivos garantizados. */
export function entryPlan(p: { initial: number; maxActive: number; absent: number | null; plan: HuntPlan }): { regular: number; guaranteed: number } {
  const extra = p.absent == null ? 0 : Math.min(Math.floor(p.absent / ABSENCE_TURNS), Math.max(0, Math.ceil(p.maxActive * 0.6) - p.initial));
  return { regular: p.initial + extra, guaranteed: huntDesired(p.plan, HUNT_GUARANTEE) };
}

/** ¿Toca intentar reponer un objetivo? `elapsed` = turnos desde la última comprobación. */
export const huntTickDue = (elapsed: number): boolean => elapsed >= HUNT_TICK;

/** Pista discreta para la línea de misión dentro de la zona objetivo. */
export function huntStatus(plan: HuntPlan, alive: number): string | null {
  if (plan.remaining <= 0 || alive > 0) return null;
  return `quedan ${plan.remaining}; reaparecen pronto`;
}
