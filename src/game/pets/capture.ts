/**
 * Captura de bestias (v0.21.1) — lógica PURA, sin DOM ni animación.
 * `rollCapture` decide éxito/fallo con un RNG y calcula cuántas veces se sacude la runa
 * (más sacudidas = más cerca de lograrlo); `attemptCapture` además aplica el resultado al
 * equipo / granja. La escena de batalla sólo reproduce lo que se calculó aquí.
 */
import type { PetSpeciesDef, StatusId } from '@/data/schema';
import type { AlertState } from '../stealth';
import * as Pets from './pets';

export type Shakes = 1 | 2 | 3;

export interface CaptureRoll {
  chance: number;
  /** Tirada 0..1: sale bien si es menor que la probabilidad. */
  roll: number;
  success: boolean;
  shakes: Shakes;
}

/**
 * Sacudidas de la runa antes del resultado.
 * Fallo: cuanto más cerca estuvo la tirada (probabilidad / tirada), más sacudidas (1-3).
 * Éxito: 2 si era fácil (probabilidad >= 0,6) y 3 si fue por los pelos.
 */
export function shakesFor(chance: number, roll: number, success: boolean): Shakes {
  if (success) return chance >= 0.6 ? 2 : 3;
  const closeness = roll <= 0 ? 0 : Math.min(0.999, chance / roll);
  return (1 + Math.floor(closeness * 3)) as Shakes;
}

export interface OddsIn {
  rarity: PetSpeciesDef['rarity'];
  /** Vida restante 0..1. */
  hpRatio: number;
  /** Nivel de la criatura y del jugador. */
  level: number;
  playerLevel: number;
  statuses?: readonly StatusId[];
  /** Estado de alerta de la criatura (dormida / sin notarte dan bonus). */
  alert?: AlertState;
  /** Bonificación de la runa usada. */
  runeBonus?: number;
}
export interface OddsPart { label: string; delta: number }
export interface Odds {
  chance: number;
  /** Base por PV y rareza (antes de bonificadores). */
  base: number;
  parts: OddsPart[];
  /** Nivel muy superior: casi imposible. */
  hopeless: boolean;
}
const STATUS_BONUS: Partial<Record<StatusId, [string, number]>> = {
  aturdido: ['Aturdida', 0.15], ralentizado: ['Ralentizada', 0.08], veneno: ['Envenenada', 0.05], sangrado: ['Sangrando', 0.05], quemado: ['Quemada', 0.05],
};
/** Diferencia de nivel a partir de la cual es casi imposible. */
export const HOPELESS_GAP = 6;

/**
 * Probabilidad de vínculo con desglose (pura): base por PV y rareza + dormida (+30 %), sin notarte (+8 %),
 * estados alterados (hasta +20 %), nivel inferior (+3 %/nivel, hasta +10 %), nivel superior (−6 %/nivel
 * por encima de +1) y la runa. Con ≥6 niveles de diferencia el tope es 5 %.
 */
export function captureOdds(i: OddsIn): Odds {
  const base = Pets.captureChance(i.rarity, i.hpRatio);
  const parts: OddsPart[] = [];
  if (i.alert === 'dormido') parts.push({ label: 'Dormida', delta: 0.3 });
  else if (i.alert === 'patrulla') parts.push({ label: 'Sin notarte', delta: 0.08 });
  let st = 0;
  const names: string[] = [];
  for (const id of new Set(i.statuses ?? [])) {
    const b = STATUS_BONUS[id];
    if (b) { st += b[1]; names.push(b[0]); }
  }
  if (st > 0) parts.push({ label: names.join(' + '), delta: Math.min(0.2, st) });
  const gap = i.level - i.playerLevel;
  if (gap > 1) parts.push({ label: `Nivel +${gap}`, delta: -0.06 * (gap - 1) });
  else if (gap < -1) parts.push({ label: `Nivel ${gap}`, delta: Math.min(0.1, 0.03 * (-gap - 1)) });
  if (i.runeBonus) parts.push({ label: 'Runa', delta: i.runeBonus });
  const hopeless = gap >= HOPELESS_GAP;
  let chance = base + parts.reduce((a, p) => a + p.delta, 0);
  chance = Math.max(0.02, Math.min(0.95, chance));
  if (hopeless) chance = Math.min(chance, 0.05);
  return { chance, base, parts, hopeless };
}

export function rollCapture(chance: number, rng: { next(): number }): CaptureRoll {
  const roll = rng.next();
  const success = roll < chance;
  return { chance, roll, success, shakes: shakesFor(chance, roll, success) };
}

export type CaptureWhere = 'equipo' | 'granja' | 'lleno';

export interface CaptureOutcome extends CaptureRoll {
  /** Dónde queda la mascota (sólo si se logró). */
  where?: CaptureWhere;
  pet?: Pets.PetInstance;
}

export interface CaptureInput {
  pets: Pets.PetsState;
  species: PetSpeciesDef;
  level: number;
  shiny: boolean;
  /** Vida restante de la bestia (0..1). */
  hpRatio: number;
  /** Probabilidad ya calculada con `captureOdds` (si no, sólo PV y rareza). */
  chance?: number;
  rng: { next(): number };
  now: number;
}

/** Resuelve un intento de captura y, si sale bien, añade la mascota al equipo o a la granja. */
export function attemptCapture(i: CaptureInput): CaptureOutcome {
  const chance = i.chance ?? Pets.captureChance(i.species.rarity, i.hpRatio);
  const r = rollCapture(chance, i.rng);
  if (!r.success) return r;
  const pet = Pets.createPet(i.species.id, i.level, i.shiny);
  pet.hp = Math.max(1, Math.round(Pets.petStats(pet).hp * Math.max(0.3, i.hpRatio)));
  const where = Pets.addPet(i.pets, pet, i.now);
  return { ...r, pet, where };
}

/** Etapa de la especie como palabra (cría / joven / final). */
export function stageName(stage: 1 | 2 | 3): string {
  return stage === 1 ? 'Cría' : stage === 2 ? 'Joven' : 'Forma final';
}

/** Consejo discreto tras un fallo (según lo cerca que estuvo). */
export function captureTip(chance: number, shakes: Shakes): string {
  if (shakes >= 3) return '¡Casi! Prueba otra vez.';
  if (chance < 0.35) return 'Con menos vida es más fácil.';
  return 'Inténtalo de nuevo.';
}
