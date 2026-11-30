/**
 * DESCANSOS (v0.28, puro y testeable). Corto (≈1 h): usos «de descanso corto», recuperación de clase y dados de golpe.
 * Largo (≈8 h): todo (ranuras, usos, PV), sólo en sitio seguro y una vez por día de juego; puede traer un evento.
 */
import { CASTING, REST } from '@/data/config/descansos';
import type { ClassDef } from '@/data/schema';
import type { Rng } from '@/engine/rng';
import { DAY_LENGTH_TURNS } from '@/gfx/viewconst';
import { abilityModifier, roll } from '../rules/dice';
import { SLOT_LEVELS, fullRes, slotsMax, tierOf, usesSkills, type ResState } from '../rules/slots';
import { unlockedSkills } from '../rules/character';

export type RestPlace = 'campamento' | 'posada' | 'casa' | 'campo';

/** Estado persistente del descanso (en `GameState.rest`). */
export interface RestState {
  /** Turno del último descanso largo (-1e9 = nunca). */
  lastLongTurn: number;
  /** Descansos cortos hechos desde el último largo. */
  shortsSince: number;
  /** Empujones temporales para el próximo combate (eventos de descanso). */
  boons: Array<{ id: string; label: string; stat: 'ataque' | 'daño' | 'ca'; amount: number; turns: number }>;
}

export const newRestState = (): RestState => ({ lastLongTurn: -1e9, shortsSince: 0, boons: [] });

export const MAX_SHORT_RESTS = 2;

/** Resumen de un descanso (lo usan la escena 3D y los mensajes). */
export interface RestReport {
  kind: 'short' | 'long';
  place: RestPlace;
  turnFrom: number;
  turnTo: number;
  healed: number;
  slots: boolean;
  usesBack: string[];
  notes: string[];
  cost: number;
  /** Nombre del evento que viene después de la escena (si lo hay). */
  eventName?: string;
  summary: string;
}

/** Lo que el juego sabe del sitio donde se quiere descansar. */
export interface RestEnv {
  turn: number;
  place: RestPlace;
  /** Enemigos vivos a menos de `hostileRadius` casillas o en alerta. */
  hostileNear: boolean;
  inBattle: boolean;
  /** Sin hoguera ni refugio (zona salvaje abierta o mazmorra). */
  gold: number;
  level: number;
}

export function longRestCost(place: RestPlace, level: number): number {
  return place === 'posada' ? Math.max(REST.innMin, REST.innPerLevel * level) : 0;
}

/** Día de juego (0, 1, 2…) de un turno. */
export const dayOf = (turn: number): number => Math.floor(turn / DAY_LENGTH_TURNS);

/** Turnos que faltan para poder dormir otra vez a lo largo (0 = ya se puede). */
export function longRestWait(rest: RestState, turn: number): number {
  return Math.max(0, rest.lastLongTurn + REST.longCooldownTurns - turn);
}

/** Motivo por el que NO se puede hacer un descanso corto (null = se puede). */
export function shortBlocked(env: RestEnv, rest: RestState): string | null {
  if (env.inBattle) return 'En pleno combate no puedes descansar';
  if (env.hostileNear) return 'Hay enemigos cerca';
  if (rest.shortsSince >= MAX_SHORT_RESTS) return 'Ya has descansado un rato dos veces: necesitas dormir';
  return null;
}

/** Motivo por el que NO se puede hacer un descanso largo (null = se puede). */
export function longBlocked(env: RestEnv, rest: RestState): string | null {
  if (env.inBattle) return 'En pleno combate no puedes descansar';
  if (env.hostileNear) return 'Hay enemigos cerca';
  const wait = longRestWait(rest, env.turn);
  if (wait > 0) return `Aún no tienes sueño: ${wait > DAY_LENGTH_TURNS / 6 ? `espera hasta mañana` : 'espera un poco'}`;
  if (env.place === 'posada' && env.gold < longRestCost('posada', env.level)) return `Faltan monedas (${longRestCost('posada', env.level)} 🪙)`;
  return null;
}

export const eventChance = (place: RestPlace): number => REST.eventChance[place];

// ------------------------------------------------------------------ recuperaciones
export interface RecoverReport {
  notes: string[];
}

/** Recuperación arcana: devuelve ranuras de total de niveles ≤ ceil(nivel/2) (ninguna mayor de 5.º; la de más nivel primero). */
export function arcaneRecovery(res: ResState, classId: string, level: number): number {
  return recoverLevels(res, classId, level, Math.ceil(level / 2));
}

/** Devuelve ranuras por un presupuesto de niveles (la de más nivel primero). Devuelve los niveles recuperados. */
export function recoverLevels(res: ResState, classId: string, level: number, budget0: number): number {
  const max = slotsMax(classId, level);
  let budget = budget0, got = 0;
  for (let l = Math.min(SLOT_LEVELS, budget); l >= 1; l--) {
    while (budget >= l && (res.slots[l - 1] ?? 0) < (max[l - 1] ?? 0)) {
      res.slots[l - 1] = (res.slots[l - 1] ?? 0) + 1;
      budget -= l;
      got += l;
    }
  }
  return got;
}

/** Devuelve una ranura (la más alta que falte hasta `maxLevel`). */
export function recoverOneSlot(res: ResState, classId: string, level: number, maxLevel: number): number {
  const max = slotsMax(classId, level);
  for (let l = Math.min(SLOT_LEVELS, maxLevel); l >= 1; l--) {
    if ((res.slots[l - 1] ?? 0) < (max[l - 1] ?? 0)) { res.slots[l - 1] = (res.slots[l - 1] ?? 0) + 1; return l; }
  }
  return 0;
}

/** Dados de golpe: cura 1 dado de la clase + CON por dado gastado. Devuelve PV curados. */
export function spendHitDice(rng: Rng, res: ResState, hitDie: number, conScore: number, count: number, hp: number, maxHp: number): { hp: number; healed: number; spent: number } {
  const n = Math.max(0, Math.min(count, res.hd));
  let healed = 0;
  for (let i = 0; i < n && hp + healed < maxHp; i++) healed += Math.max(1, roll(rng, `1d${hitDie}`).total + abilityModifier(conScore));
  const real = Math.min(maxHp - hp, healed);
  res.hd -= n;
  return { hp: hp + real, healed: real, spent: n };
}

export interface ShortResult {
  usesBack: string[];
  slotBack: number;
  healed: number;
  spent: number;
  notes: string[];
}

/** Aplica un descanso corto (muta `res`, `rest`). Devuelve PV nuevos y qué se ha recuperado. */
export function shortRest(rng: Rng, res: ResState, rest: RestState, cls: ClassDef, level: number, hp: number, maxHp: number, conScore: number, dice: number): ShortResult & { hp: number } {
  const usesBack: string[] = [];
  for (const sk of usesSkills(cls, level)) {
    const t = tierOf(sk);
    if (t.kind === 'uses' && t.rest === 'short') {
      const m = fullRes(cls, level).uses[sk.id] ?? 0;
      if ((res.uses[sk.id] ?? 0) < m) { res.uses[sk.id] = m; usesBack.push(sk.name); }
    }
  }
  const notes: string[] = [];
  let slotBack = 0;
  const rec = CASTING[cls.id]?.shortRecovery;
  if (rec?.kind === 'arcane' && !res.recovered) {
    slotBack = arcaneRecovery(res, cls.id, level);
    if (slotBack > 0) { res.recovered = true; notes.push(`${CASTING[cls.id]?.recoveryName}: recuperas ranuras (${slotBack} niveles)`); }
  } else if (rec?.kind === 'one' && level >= rec.from && !res.recovered) {
    const l = recoverOneSlot(res, cls.id, level, rec.maxLevel);
    if (l > 0) { res.recovered = true; slotBack = l; notes.push(`${CASTING[cls.id]?.recoveryName}: vuelve una ranura de ${l}.º nivel`); }
  }
  const hd = spendHitDice(rng, res, cls.hitDie, conScore, dice, hp, maxHp);
  rest.shortsSince++;
  return { usesBack, slotBack, healed: hd.healed, spent: hd.spent, notes, hp: hd.hp };
}

/** Aplica un descanso largo (muta `res`, `rest`). El llamante pone PV al máximo y avanza el reloj. */
export function longRest(res: ResState, rest: RestState, cls: ClassDef, level: number, turn: number): void {
  const full = fullRes(cls, level);
  res.slots = full.slots;
  res.uses = full.uses;
  res.hd = Math.min(level, res.hd + Math.max(1, Math.ceil(level * REST.hitDiceBack)));
  delete res.recovered;
  rest.lastLongTurn = turn;
  rest.shortsSince = 0;
}

/** Habilidades marciales «de descanso corto» y «largo» que hay ahora (para la hoja de descanso). */
export function restPreview(res: ResState, cls: ClassDef, level: number): { shortUses: string[]; longUses: string[]; slotsMissing: number; slotRecovery: string | null } {
  const full = fullRes(cls, level);
  const shortUses: string[] = [], longUses: string[] = [];
  for (const sk of unlockedSkills(cls, level)) {
    const t = tierOf(sk);
    if (t.kind !== 'uses') continue;
    if ((res.uses[sk.id] ?? 0) < (full.uses[sk.id] ?? 0)) (t.rest === 'short' ? shortUses : longUses).push(sk.name);
  }
  const slotsMissing = full.slots.reduce((a, m, i) => a + Math.max(0, m - (res.slots[i] ?? 0)), 0);
  const rec = CASTING[cls.id];
  const can = rec?.shortRecovery && !res.recovered && (rec.shortRecovery.kind === 'arcane' || level >= rec.shortRecovery.from) && slotsMissing > 0;
  return { shortUses, longUses, slotsMissing, slotRecovery: can ? rec!.recoveryName ?? null : null };
}

/**
 * Objetos y talentos que antes daban «recurso»: ahora devuelven ranuras (≈ cada 4 puntos, un nivel de ranura)
 * o usos de habilidades marciales (uno por cada 6). Devuelve cuántos niveles/usos se han recuperado.
 */
export function restoreResource(res: ResState, cls: ClassDef, level: number, amount: number): number {
  const max = slotsMax(cls.id, level);
  if (max.some((n) => n > 0)) {
    let budget = Math.max(1, Math.ceil(amount / 4)), got = 0;
    for (let l = SLOT_LEVELS; l >= 1; l--) {
      while (budget >= l && (res.slots[l - 1] ?? 0) < (max[l - 1] ?? 0)) { res.slots[l - 1] = (res.slots[l - 1] ?? 0) + 1; budget -= l; got += l; }
    }
    return got;
  }
  let n = Math.max(1, Math.ceil(amount / 6)), got = 0;
  const full = fullRes(cls, level);
  for (const sk of usesSkills(cls, level)) {
    while (n > 0 && (res.uses[sk.id] ?? 0) < (full.uses[sk.id] ?? 0)) { res.uses[sk.id] = (res.uses[sk.id] ?? 0) + 1; n--; got++; }
  }
  return got;
}

/** Turno al que despiertas tras dormir: al amanecer si es de tarde/noche; si no, 8 h después. */
export function wakeTurn(turn: number): number {
  const t = (turn % DAY_LENGTH_TURNS) / DAY_LENGTH_TURNS;
  return t >= 0.5 ? (Math.floor(turn / DAY_LENGTH_TURNS) + 1) * DAY_LENGTH_TURNS + 12 : turn + REST.longTurns;
}

/** Nombre y emoji de un sitio de descanso. */
export const PLACE_INFO: Record<RestPlace, { name: string; icon: string }> = {
  campo: { name: 'Campamento improvisado', icon: '⛺' },
  campamento: { name: 'Campamento con hoguera', icon: '🔥' },
  posada: { name: 'Posada', icon: '🛏' },
  casa: { name: 'Casa', icon: '🏠' },
};
