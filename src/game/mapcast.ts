/**
 * Lanzar desde el mapa (v0.36, lógica pura): estimación de daño del objetivo marcado, ciclado de objetivos,
 * área geométrica y traducción de los eventos de `Battle.castNow` en resultados por enemigo.
 * La resolución real (tiradas, daño, estados, costes) la hace `Battle` con las mismas reglas que en combate.
 */
import type { ClassDef, DamageType } from '@/data/schema';
import type { Enemy } from './combat/entities';
import type { BattleEvent } from './battle/battle';
import { diceRange, sumRanges, type Range } from './battle/describe';
import { applyDefenses } from './combat/rules';
import { derive } from './rules/derived';
import { skillMods } from './talents';
import { itemDef } from './items/items';
import type { GameState } from './state';
import type { MapAction } from './ranged';

/** Casillas que cubre un área de radio `r` (radio 1 = vecinos cercanos; 2 o más = todo el grupo). */
export function areaTiles(radius: number): number {
  return radius >= 2 ? 3 : radius + 1;
}

/** Radio de área de una acción (0 = un solo objetivo). */
export function actionRadius(state: GameState, cls: ClassDef, act: MapAction): number {
  if (act.kind !== 'skill') return 0;
  const sk = cls.skills.find((x) => x.id === act.id);
  if (!sk) return 0;
  const extra = skillMods(state.player, sk.id).reduce((a, m) => a + (m.radiusDelta ?? 0), 0);
  let r = 0;
  for (const e of sk.effects) {
    if (e.type === 'spell' && (e.radius ?? 0) > 0) r = Math.max(r, (e.radius ?? 0) + extra);
    if (e.type === 'attack' && e.allAdjacent) r = Math.max(r, 2);
  }
  return r;
}

/** Enemigos del grupo que caen dentro del área centrada en `center` (el centro siempre cuenta). */
export function areaMembers<E extends { x: number; y: number; hp: number }>(center: E, group: readonly E[], radius: number): E[] {
  if (radius <= 0) return [center];
  const reach = areaTiles(radius) + 0.01;
  return group.filter((e) => e.hp > 0 && (e === center || Math.hypot(e.x - center.x, e.y - center.y) <= reach));
}

/** Siguiente/anterior objetivo de la lista (circular). */
export function cycleTarget<E>(list: readonly E[], cur: E | null, dir: 1 | -1): E | null {
  if (!list.length) return null;
  const i = cur ? list.indexOf(cur) : -1;
  if (i < 0) return list[0]!;
  return list[(i + dir + list.length) % list.length]!;
}

export interface CastEstimate {
  type: DamageType | null;
  /** Rango con las defensas del objetivo ya aplicadas. */
  range: Range | null;
  note: '' | 'resiste' | 'vulnerable';
  /** Salvación del objetivo (mitad si la supera). */
  save?: string;
  /** Debilidades y resistencias del objetivo. */
  vulnerable: DamageType[];
  resist: DamageType[];
}

/** Daño estimado de la acción contra un enemigo (dados reales, sin tirar). */
export function castEstimate(state: GameState, cls: ClassDef, act: MapAction, e: Enemy): CastEstimate {
  const p = state.player;
  const d = derive(p);
  let type: DamageType | null = null;
  let r: Range | null = null;
  let save: string | undefined;
  if (act.kind === 'attack') {
    type = d.weapon.damageType;
    r = diceRange(d.weapon.dice, d.damageMod);
  } else if (act.kind === 'item') {
    const dm = (() => { const it = p.inventory.find((x) => x.uid === act.id); return it ? itemDef(it).use?.damage : undefined; })();
    if (dm) { type = dm.type; r = diceRange(dm.dice); }
  } else {
    const sk = cls.skills.find((x) => x.id === act.id);
    if (sk) {
      const mods = skillMods(p, sk.id);
      const extra = mods.map((m) => m.extraDice).filter((x): x is string => !!x).map((x) => diceRange(x));
      for (const ef of sk.effects) {
        if (ef.type === 'spell') {
          type = mods.find((m) => m.damageType)?.damageType ?? ef.damageType;
          const hits = Math.max(1, (ef.hits ?? 1) + mods.reduce((a, m) => a + (m.hitsDelta ?? 0), 0));
          const mod = Math.floor((d.stats[ef.stat] - 10) / 2);
          const one = sumRanges(diceRange(ef.dice, hits > 1 ? 0 : Math.max(0, mod)), ...extra);
          r = { min: one.min * hits, max: one.max * hits, avg: one.avg * hits };
          save = ef.save;
          break;
        }
        if (ef.type === 'attack') {
          type = d.weapon.damageType;
          const one = sumRanges(diceRange(d.weapon.dice, d.damageMod), ...(ef.extraDice ? [diceRange(ef.extraDice)] : []), ...extra);
          const hits = ef.hits ?? 1;
          r = { min: one.min * hits, max: one.max * hits, avg: one.avg * hits };
          break;
        }
      }
    }
  }
  const def = e.def;
  const base: CastEstimate = { type, range: r, note: '', ...(save ? { save } : {}), vulnerable: [...(def.vulnerable ?? [])], resist: [...(def.resist ?? [])] };
  if (!r || !type) return base;
  const lo = applyDefenses(r.min, type, def), hi = applyDefenses(r.max, type, def);
  return { ...base, range: { min: Math.max(1, lo.amount), max: Math.max(1, hi.amount), avg: Math.round((Math.max(1, lo.amount) + Math.max(1, hi.amount)) * 5) / 10 }, note: hi.note };
}

export interface CastHit {
  /** uid del enemigo. */
  uid: number;
  amount: number;
  crit: boolean;
  tag: string;
  killed: boolean;
  hp: number;
}
export interface CastSummary {
  hits: CastHit[];
  misses: Array<{ uid: number; text: string }>;
  statuses: Array<{ uid: number; status: string }>;
  /** Color del proyectil que dio el motor (si lo hay). */
  color?: string;
}

const uidOf = (id: string): number | null => (/^e\d+$/.test(id) ? Number(id.slice(1)) : null);

/** Resume los eventos de `Battle.castNow` por enemigo (daño, fallos, estados). */
export function summarizeCast(events: readonly BattleEvent[]): CastSummary {
  const out: CastSummary = { hits: [], misses: [], statuses: [] };
  for (const ev of events) {
    if (ev.t === 'attack' && ev.color) out.color = ev.color;
    const u = 'id' in ev ? uidOf(ev.id) : null;
    if (u === null) continue;
    if (ev.t === 'hit') out.hits.push({ uid: u, amount: ev.amount, crit: ev.crit, tag: ev.tag, killed: ev.killed, hp: ev.hp });
    else if (ev.t === 'miss') out.misses.push({ uid: u, text: ev.text });
    else if (ev.t === 'status') out.statuses.push({ uid: u, status: ev.status });
  }
  return out;
}
