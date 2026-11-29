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
  let best = 0;
  for (const it of state.player.inventory) { const u = itemDef(it).use; if (u?.bind) best = Math.max(best, u.bindBonus ?? 0); }
  return best;
}

/** Probabilidad con desglose de una criatura vinculable (pura; sin nada que ver con el DOM). */
export function enemyOdds(enemy: EnemyLike, playerLevel: number, runeBonus = 0): Odds | null {
  const pet = enemy.def.pet;
  if (!pet) return null;
  const sp = Pets.getSpecies(pet.species);
  return captureOdds({
    rarity: sp.rarity, hpRatio: enemy.maxHp > 0 ? enemy.hp / enemy.maxHp : 1, level: enemy.def.level ?? pet.level, playerLevel,
    statuses: (enemy.statuses ?? []).map((x) => x.id), alert: enemy.bindAlert ?? alertOf(enemy), runeBonus,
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
export function foeOdds(enemy: EnemyLike, statuses: ReadonlyArray<{ id: StatusId }> | undefined, state: GameState): Odds | null {
  return enemyOdds({ ...enemy, statuses: statuses ?? enemy.statuses ?? [] }, state.player.level, runeBonusOf(state));
}

export function captureInfo(enemy: EnemyLike, state: GameState, statuses?: ReadonlyArray<{ id: StatusId }>): CaptureInfo {
  const pet = enemy.def.pet;
  if (!pet) {
    return { capturable: false, reason: whyNot(enemy.def), chance: 0, tone: 'baja', rarity: null, species: null, speciesName: '', shiny: false, owned: false, collection: null, hasRune: false, parts: [], hopeless: false, runeBonus: 0, goodMoment: false, tip: '' };
  }
  const sp = Pets.getSpecies(pet.species);
  const ratio = enemy.maxHp > 0 ? enemy.hp / enemy.maxHp : 1;
  const runeBonus = runeBonusOf(state);
  const od = foeOdds(enemy, statuses, state)!;
  const chance = od.chance;
  const ps = state.pets;
  const owned = ps.caught.includes(sp.id) || ps.team.some((p) => p.species === sp.id) || ps.stable.some((p) => p.species === sp.id);
  const hasRune = hasBindRune(state);
  const goodMoment = chance >= GOOD_CHANCE;
  const why = lowChanceReason(od, ratio);
  const tip = why ? (!hasRune ? `${why} Necesitas una Runa de vínculo.` : why) : !hasRune ? 'Necesitas una Runa de vínculo.' : goodMoment ? '¡Buen momento para vincular!' : ratio > 0.6 ? 'Debilítala primero.' : 'Un poco más de daño y será fácil.';
  return { capturable: true, reason: '', chance, tone: toneOf(chance), rarity: sp.rarity, species: sp.id, speciesName: sp.name, shiny: !!pet.shiny, owned, collection: owned ? 'ya' : 'nueva', hasRune, parts: od.parts, hopeless: od.hopeless, runeBonus, goodMoment, tip };
}
