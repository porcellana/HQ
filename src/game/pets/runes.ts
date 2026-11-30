/**
 * Runas de vínculo (v0.29.0) — lógica PURA. Una `RuneSpec` resume lo que el motor lee de un objeto
 * `use.bind`: bonus, mínimo con la criatura debilitada, niveles que aguanta, alcance y especialidad.
 */
import type { ItemDef, PetType, Rarity } from '@/data/schema';
import { itemDef, type ItemInstance } from '../items/items';
import type { GameState } from '../state';

export interface RuneFocus { kind: 'calma' | 'caza' | 'tipo'; bonus: number; type?: PetType }
export interface RuneSpec {
  /** Id del objeto. */
  id: string;
  name: string;
  tier: number;
  rarity: Rarity;
  color: string;
  bonus: number;
  floor: number;
  levels: number;
  reach: number;
  focus?: RuneFocus;
  keep: boolean;
}

export const DEFAULT_REACH = 5;
export const RARITY_COLOR: Record<Rarity, string> = { comun: '#cfd6e4', poco_comun: '#7ee08a', raro: '#5ab0ff', epico: '#c07aff', legendario: '#ffb040' };

export function runeSpec(def: ItemDef): RuneSpec | null {
  const u = def.use;
  if (!u?.bind) return null;
  return {
    id: def.id, name: def.name, tier: u.bindTier ?? 1, rarity: def.fixedRarity ?? 'comun', color: RARITY_COLOR[def.fixedRarity ?? 'comun'],
    bonus: u.bindBonus ?? 0, floor: u.bindFloor ?? 0, levels: u.bindLevels ?? 0, reach: u.bindReach ?? DEFAULT_REACH, keep: !!u.bindKeep,
    ...(u.bindFocus ? { focus: u.bindFocus } : {}),
  };
}

export interface RuneStack { it: ItemInstance; spec: RuneSpec; qty: number }

/** Runas que llevas (una entrada por tipo, sumando pilas), de mejor a peor nivel. */
export function runesOf(state: GameState): RuneStack[] {
  const map = new Map<string, RuneStack>();
  for (const it of state.player.inventory) {
    const spec = runeSpec(itemDef(it));
    if (!spec) continue;
    const cur = map.get(it.id);
    if (cur) cur.qty += it.qty;
    else map.set(it.id, { it, spec, qty: it.qty });
  }
  return [...map.values()].sort((a, b) => b.spec.tier - a.spec.tier || a.spec.name.localeCompare(b.spec.name));
}

/** Alcance máximo entre las runas que llevas. */
export function maxRuneReach(state: GameState): number {
  return runesOf(state).reduce((a, r) => Math.max(a, r.spec.reach), 0);
}

/** Resumen corto de lo que hace una runa (para la ficha, la tienda y la ayuda). */
export function runeBlurb(s: RuneSpec, playerLevel?: number): string[] {
  const out: string[] = [];
  if (s.bonus) out.push(`+${Math.round(s.bonus * 100)} % de probabilidad`);
  if (s.floor) out.push(`mínimo ${Math.round(s.floor * 100)} % con PV ≤ 50 %`);
  if (s.focus) out.push(s.focus.kind === 'calma' ? '+' + Math.round(s.focus.bonus * 100) + ' % a dormidas o aturdidas' : s.focus.kind === 'caza' ? '+' + Math.round(s.focus.bonus * 100) + ' % con PV ≤ 35 %' : `+${Math.round(s.focus.bonus * 100)} % a tipo ${s.focus.type}`);
  out.push(`alcance ${s.reach}`);
  out.push(playerLevel ? `efectiva hasta nivel ${playerLevel + 2 + s.levels}` : `efectiva hasta nivel tuyo + ${2 + s.levels}`);
  if (s.keep) out.push('no se pierde al fallar');
  return out;
}
