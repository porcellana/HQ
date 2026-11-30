/**
 * Captura de bestias (v0.21.1) — lógica PURA, sin DOM ni animación.
 * `rollCapture` decide éxito/fallo con un RNG y calcula cuántas veces se sacude la runa
 * (más sacudidas = más cerca de lograrlo); `attemptCapture` además aplica el resultado al
 * equipo / granja. La escena de batalla sólo reproduce lo que se calculó aquí.
 */
import type { PetSpeciesDef, PetType, StatusId } from '@/data/schema';
import type { AlertState } from '../stealth';
import * as Pets from './pets';
import type { RuneSpec } from './runes';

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
  /** Bonificación simple de la runa (compatibilidad; se suma tal cual). */
  runeBonus?: number;
  /** Runa usada (v0.27): bonus, mínimo, niveles que aguanta y especialidad. */
  rune?: RuneSpec;
  /** Tipo de la especie (para las runas afinadas a un tipo). */
  petType?: PetType;
}
export interface OddsPart { label: string; delta: number }
export interface Odds {
  chance: number;
  /** Base por PV y rareza (antes de bonificadores). */
  base: number;
  parts: OddsPart[];
  /** Nivel muy superior: casi imposible. */
  hopeless: boolean;
  /** Nombre de la runa con la que se calculó (si hay). */
  rune?: string;
}
const STATUS_BONUS: Partial<Record<StatusId, [string, number]>> = {
  aturdido: ['Aturdida', 0.15], ralentizado: ['Ralentizada', 0.08], veneno: ['Envenenada', 0.05], sangrado: ['Sangrando', 0.05], quemado: ['Quemada', 0.05],
};
/** Diferencia de nivel a partir de la cual es casi imposible. */
export const HOPELESS_GAP = 8;

/**
 * Probabilidad de vínculo con desglose (pura): base por PV y rareza + dormida (+30 %), sin notarte (+8 %),
 * estados alterados (hasta +20 %), nivel inferior (+3 %/nivel, hasta +10 %), nivel superior (−4 %/nivel
 * por encima de +2, hasta −30 %) y la runa. Con PV ≤ 20 % hay un mínimo por rareza. Con ≥8 niveles de diferencia el tope es 12 %.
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
  const rune = i.rune;
  const covered = rune?.levels ?? 0;
  const gap = i.level - i.playerLevel;
  const eff = gap - covered;
  if (eff > 2) parts.push({ label: `Es de nivel superior (+${gap})`, delta: -Math.min(0.3, 0.04 * (eff - 2)) });
  else if (gap < -1) parts.push({ label: `Nivel ${gap}`, delta: Math.min(0.1, 0.03 * (-gap - 1)) });
  if (i.runeBonus) parts.push({ label: 'Runa', delta: i.runeBonus });
  if (rune) {
    if (rune.bonus) parts.push({ label: rune.name, delta: rune.bonus });
    const f = rune.focus;
    if (f) {
      const st = (i.statuses ?? []);
      const ok = f.kind === 'calma' ? i.alert === 'dormido' || st.includes('aturdido') || st.includes('ralentizado')
        : f.kind === 'caza' ? i.hpRatio <= 0.35
          : !!f.type && i.petType === f.type;
      if (ok) parts.push({ label: f.kind === 'calma' ? 'Calma' : f.kind === 'caza' ? 'Presa debilitada' : `Afinidad ${f.type}`, delta: f.bonus });
    }
  }
  const hopeless = eff >= HOPELESS_GAP;
  let chance = base + parts.reduce((a, p) => a + p.delta, 0);
  // Con PV muy bajos hay un mínimo razonable (la runa, el sueño y los estados ya suman por encima).
  if (i.hpRatio <= Pets.LOW_HP_RATIO && !hopeless) {
    const floor = Pets.LOW_HP_FLOOR[i.rarity];
    if (chance < floor) { parts.push({ label: 'Muy debilitada (mínimo)', delta: floor - chance }); chance = floor; }
  }
  // Mínimo de la runa con la criatura debilitada (PV ≤ 50 %).
  if (rune && rune.floor > 0 && i.hpRatio <= 0.5 && !hopeless && chance < rune.floor) {
    parts.push({ label: `Mínimo de ${rune.name}`, delta: rune.floor - chance });
    chance = rune.floor;
  }
  chance = Math.max(0.03, Math.min(0.95, chance));
  if (hopeless) chance = Math.min(chance, 0.12 + 0.03 * Math.max(0, (rune?.tier ?? 1) - 1));
  return { chance, base, parts, hopeless, ...(rune ? { rune: rune.name } : {}) };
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
  const pct = `Probabilidad era ${Math.round(chance * 100)} %.`;
  if (shakes >= 3) return `¡Casi! ${pct}`;
  if (chance < 0.35) return `${pct} Con menos vida es más fácil.`;
  return `${pct} Inténtalo de nuevo.`;
}

/** Motivo principal de una probabilidad baja (null si no lo es). Usa el desglose real. */
export function lowChanceReason(o: Odds, hpRatio: number): string | null {
  if (o.chance >= 0.45) return null;
  if (o.hopeless) return 'Es de nivel muy superior: casi imposible.';
  const lvl = o.parts.find((p) => p.delta < 0);
  if (lvl && hpRatio <= 0.5) return `${lvl.label}: ${Math.round(lvl.delta * 100)} %`;
  if (hpRatio > 0.5) return 'Tiene muchos PV: debilítala.';
  return lvl ? `${lvl.label}: ${Math.round(lvl.delta * 100)} %` : 'Es una especie difícil de vincular.';
}
