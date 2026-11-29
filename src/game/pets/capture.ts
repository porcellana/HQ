/**
 * Captura de bestias (v0.21.1) — lógica PURA, sin DOM ni animación.
 * `rollCapture` decide éxito/fallo con un RNG y calcula cuántas veces se sacude la runa
 * (más sacudidas = más cerca de lograrlo); `attemptCapture` además aplica el resultado al
 * equipo / granja. La escena de batalla sólo reproduce lo que se calculó aquí.
 */
import type { PetSpeciesDef } from '@/data/schema';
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
  rng: { next(): number };
  now: number;
}

/** Resuelve un intento de captura y, si sale bien, añade la mascota al equipo o a la granja. */
export function attemptCapture(i: CaptureInput): CaptureOutcome {
  const chance = Pets.captureChance(i.species.rarity, i.hpRatio);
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
