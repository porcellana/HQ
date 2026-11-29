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
        if (en.size) out.push({ quest: id, zone, enemies: en });
      } else if (o.type === 'collect') {
        const en = new Set([...ENEMIES.values()].filter((e) => dropsItem(e, o.item)).map((e) => e.id));
        if (en.size) out.push({ quest: id, zone, enemies: en, item: o.item });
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
