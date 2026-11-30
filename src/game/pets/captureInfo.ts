/**
 * Señalización de criaturas vinculables (v0.22.1) — lógica PURA.
 * `captureInfo` resume si una criatura se puede vincular (la regla real de `Battle.bind`:
 * tener `def.pet`), por qué no, la probabilidad actual (la misma de `capture.ts`), su rareza
 * y si la especie ya está en tu colección.
 */
import type { PetSpeciesDef } from '@/data/schema';
import type { GameState } from '../state';
import { itemDef } from '../items/items';
import * as Pets from './pets';
import { captureOdds, lowChanceReason, type Odds } from './capture';
import { alertOf } from '../stealth';
import { runesOf, type RuneSpec } from './runes';
import type { StatusId } from '@/data/schema';

export type CaptureTone = 'alta' | 'media' | 'baja';
/** Umbral a partir del cual se avisa «¡Buen momento para vincular!». */
export const GOOD_CHANCE = 0.6;

export interface CaptureInfo {
  capturable: boolean;
  /** Motivo si no es vinculable. */
  reason: string;
  /** Probabilidad actual 0..1 (0 si no es vinculable). */
  chance: number;
  tone: CaptureTone;
  rarity: PetSpeciesDef['rarity'] | null;
  species: string | null;
  speciesName: string;
  shiny: boolean;
  /** La especie ya está en tu equipo, granja o bestiario de vinculadas. */
  owned: boolean;
  /** Estado de colección: nueva o ya la tienes (null si no es vinculable). */
  collection: 'nueva' | 'ya' | null;
  /** Llevas alguna runa de vínculo. */
  hasRune: boolean;
  /** Desglose de bonificadores y aviso de nivel imposible. */
  parts: Array<{ label: string; delta: number }>;
  hopeless: boolean;
  runeBonus: number;
  /** Runa con la que se calcula (la recomendada) y su nombre. */
  runeName: string | null;
  goodMoment: boolean;
  tip: string;
}

export interface EnemyLike {
  hp: number;
  maxHp: number;
  statuses?: ReadonlyArray<{ id: StatusId }>;
  alert?: import('../stealth').AlertState;
  alerted?: boolean;
  /** Estado de alerta anotado al lanzar la runa desde el mapa (antes de que te vea). */
  bindAlert?: import('../stealth').AlertState;
  def: { level?: number; family: string; boss?: boolean; pet?: { species: string; level: number; shiny?: boolean } };
}

/** Bonificación de la mejor runa de vínculo que llevas (0 si no hay). */
export function runeBonusOf(state: GameState): number {
  return runesOf(state).reduce((a, r) => Math.max(a, r.spec.bonus), 0);
}

/** Probabilidad con desglose de una criatura vinculable (pura; sin nada que ver con el DOM). */
export function enemyOdds(enemy: EnemyLike, playerLevel: number, rune: RuneSpec | null = null): Odds | null {
  const pet = enemy.def.pet;
  if (!pet) return null;
  const sp = Pets.getSpecies(pet.species);
  return captureOdds({
    ...(rune ? { rune } : {}), petType: sp.type,
    rarity: sp.rarity, hpRatio: enemy.maxHp > 0 ? enemy.hp / enemy.maxHp : 1, level: enemy.def.level ?? pet.level, playerLevel,
    statuses: (enemy.statuses ?? []).map((x) => x.id), alert: enemy.bindAlert ?? alertOf(enemy),
  });
}

export function toneOf(chance: number): CaptureTone {
  return chance >= GOOD_CHANCE ? 'alta' : chance >= 0.3 ? 'media' : 'baja';
}
export const TONE_COLOR: Record<CaptureTone, string> = { alta: '#7ee08a', media: '#f0c870', baja: '#ff8a80' };
export const RARITY_LABEL: Record<PetSpeciesDef['rarity'], string> = { comun: 'Común', raro: 'Rara', epico: 'Épica' };

/** Motivo por el que una criatura sin `pet` no se puede vincular. */
export function whyNot(def: EnemyLike['def']): string {
  if (def.boss) return 'es un jefe';
  switch (def.family) {
    case 'no-muerto': return 'es un no-muerto';
    case 'humano': return 'es una persona';
    case 'orco':
    case 'goblinoide': return 'es una criatura pensante';
    case 'araña': return 'es demasiado hostil';
    default: return 'no responde a las runas';
  }
}

export function hasBindRune(state: GameState): boolean {
  return state.player.inventory.some((it) => !!itemDef(it).use?.bind);
}

/** Probabilidad EXACTA que usa la batalla (misma función que la tirada): estados del combatiente + mejor runa. */
export function foeOdds(enemy: EnemyLike, statuses: ReadonlyArray<{ id: StatusId }> | undefined, state: GameState, rune?: RuneSpec | null): Odds | null {
  const e = { ...enemy, statuses: statuses ?? enemy.statuses ?? [] };
  const r = rune === undefined ? recommendRune(e, state)?.spec ?? null : rune;
  return enemyOdds(e, state.player.level, r);
}

export interface RuneChoice { uid: string; spec: RuneSpec; qty: number; odds: Odds; recommended: boolean }

/** Todas las runas que llevas con la probabilidad que darían contra esta criatura (⭐ = la recomendada). */
export function runeChoices(enemy: EnemyLike, state: GameState, statuses?: ReadonlyArray<{ id: StatusId }>): RuneChoice[] {
  const e = { ...enemy, statuses: statuses ?? enemy.statuses ?? [] };
  const list = runesOf(state).map((r) => ({ uid: r.it.uid, spec: r.spec, qty: r.qty, odds: enemyOdds(e, state.player.level, r.spec)!, recommended: false }));
  if (!list.length) return list;
  return markRecommended(list);
}

/** Marca (⭐) la recomendada de la lista y la devuelve. */
export function markRecommended(list: RuneChoice[]): RuneChoice[] {
  for (const c of list) c.recommended = false;
  if (list.length) pickRecommended(list).recommended = true;
  return list;
}

/** La mejor runa: la más probable; si varias casi empatan (±2 %), la de menor nivel (no malgastar). */
function pickRecommended(list: RuneChoice[]): RuneChoice {
  const top = Math.max(...list.map((c) => c.odds.chance));
  return list.filter((c) => c.odds.chance >= top - 0.02).sort((a, b) => a.spec.tier - b.spec.tier || b.odds.chance - a.odds.chance)[0]!;
}

export function recommendRune(enemy: EnemyLike, state: GameState): RuneChoice | null {
  const l = runeChoices(enemy, state);
  return l.find((c) => c.recommended) ?? null;
}

export function captureInfo(enemy: EnemyLike, state: GameState, statuses?: ReadonlyArray<{ id: StatusId }>, rune?: RuneSpec | null): CaptureInfo {
  const pet = enemy.def.pet;
  if (!pet) {
    return { capturable: false, reason: whyNot(enemy.def), chance: 0, tone: 'baja', rarity: null, species: null, speciesName: '', shiny: false, owned: false, collection: null, hasRune: false, parts: [], hopeless: false, runeBonus: 0, runeName: null, goodMoment: false, tip: '' };
  }
  const sp = Pets.getSpecies(pet.species);
  const ratio = enemy.maxHp > 0 ? enemy.hp / enemy.maxHp : 1;
  const rec = rune ? { spec: rune } : recommendRune({ ...enemy, statuses: statuses ?? enemy.statuses ?? [] }, state);
  const runeBonus = rec?.spec.bonus ?? 0;
  const od = foeOdds(enemy, statuses, state, rune)!;
  const chance = od.chance;
  const ps = state.pets;
  const owned = ps.caught.includes(sp.id) || ps.team.some((p) => p.species === sp.id) || ps.stable.some((p) => p.species === sp.id);
  const hasRune = hasBindRune(state);
  const goodMoment = chance >= GOOD_CHANCE;
  const why = lowChanceReason(od, ratio);
  const tip = why ? (!hasRune ? `${why} Necesitas una Runa de vínculo.` : why) : !hasRune ? 'Necesitas una Runa de vínculo.' : goodMoment ? '¡Buen momento para vincular!' : ratio > 0.6 ? 'Debilítala primero.' : 'Un poco más de daño y será fácil.';
  return { capturable: true, reason: '', chance, tone: toneOf(chance), rarity: sp.rarity, species: sp.id, speciesName: sp.name, shiny: !!pet.shiny, owned, collection: owned ? 'ya' : 'nueva', hasRune, parts: od.parts, hopeless: od.hopeless, runeBonus, runeName: rec?.spec.name ?? null, goodMoment, tip };
}
