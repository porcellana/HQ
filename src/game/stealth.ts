/**
 * Percepción y sigilo (v0.20, lógica pura, reglas de D&D 5e adaptadas): estados de alerta de los
 * enemigos, cono de visión, radio de oído, tirada de Sigilo contra Percepción pasiva y emboscadas.
 */
import type { Rng } from '@/engine/rng';
import { proficiencyBonus } from './rules/character';

export type AlertState = 'dormido' | 'patrulla' | 'alerta' | 'persecucion';

/** Clases con ventaja en Sigilo (y competencia). El bardo sólo tiene competencia. */
export const STEALTH_ADV = ['picaro', 'explorador', 'druida'];
export const STEALTH_PROF = [...STEALTH_ADV, 'bardo'];
/** Semiángulo del cono de visión (140° en total). */
export const CONE_HALF = (70 * Math.PI) / 180;
/** Multiplicador de daño y de crítico en una ronda de sorpresa. */
export const SURPRISE_DMG = 1.5;

export interface StealthCtx {
  classId: string;
  level: number;
  /** Modificador de Destreza (con equipo). */
  dexMod: number;
  sneaking: boolean;
  /** Cómo te has movido este turno. */
  motion: 'quieto' | 'normal' | 'rapida';
  heavyArmor: boolean;
  /** 0 = plena luz, 1 = oscuridad total (noche, cueva). */
  dark: number;
}

export interface PerceiverLike {
  x: number;
  y: number;
  /** Dirección de la mirada (radianes, atan2(dy, dx)). */
  dir?: number;
  alert?: AlertState;
  alerted?: boolean;
  def: { level: number; sight: number; boss?: boolean };
}

/** Estado efectivo (el booleano `alerted` antiguo cuenta como persecución). */
export function alertOf(e: Pick<PerceiverLike, 'alert' | 'alerted'>): AlertState {
  return e.alerted ? 'persecucion' : (e.alert ?? 'patrulla');
}

/** Estado inicial determinista: ~1 de cada 4 enemigos (nunca jefes) duerme. */
export function initialAlert(x: number, y: number, boss = false): AlertState {
  return !boss && (x * 7 + y * 13) % 100 < 26 ? 'dormido' : 'patrulla';
}
export function initialDir(x: number, y: number): number {
  return (((x * 53 + y * 31) % 8) * Math.PI) / 4;
}

export function d20(rng: Rng, mode: 'normal' | 'ventaja' | 'desventaja'): number {
  const a = rng.int(1, 20);
  if (mode === 'normal') return a;
  const b = rng.int(1, 20);
  return mode === 'ventaja' ? Math.max(a, b) : Math.min(a, b);
}

/** Bonificador de Sigilo: Destreza + competencia de clase + agacharse − armadura pesada. */
export function stealthBonus(c: StealthCtx): number {
  return c.dexMod + (STEALTH_PROF.includes(c.classId) ? proficiencyBonus(c.level) : 0) + (c.sneaking ? 3 : 0);
}
export function stealthMode(c: StealthCtx): 'normal' | 'ventaja' | 'desventaja' {
  const adv = STEALTH_ADV.includes(c.classId) || c.dark >= 0.6;
  const dis = c.heavyArmor;
  return adv && !dis ? 'ventaja' : dis && !adv ? 'desventaja' : 'normal';
}

/** Radio de oído del enemigo: cuánto ruido haces (casillas). */
export function noiseRadius(c: StealthCtx): number {
  let r = 2;
  if (c.motion === 'rapida') r += 2;
  if (c.motion === 'quieto') r -= 1;
  if (c.heavyArmor) r += 2;
  if (c.sneaking) r = Math.ceil(r / 2);
  return Math.max(1, r);
}

/** Alcance de vista efectivo: la oscuridad y agacharse lo reducen. */
export function sightRange(sight: number, c: StealthCtx): number {
  return Math.max(2, sight * (1 - 0.35 * c.dark) * (c.sneaking ? 0.7 : 1));
}

/** Percepción pasiva del enemigo (dormido: −5, sólo oye). */
export function passivePerception(e: PerceiverLike): number {
  const st = alertOf(e);
  return 10 + Math.floor(e.def.level / 3) + (e.def.sight >= 7 ? 1 : 0) - (st === 'dormido' ? 5 : 0) + (st === 'alerta' ? 3 : 0);
}

/** ¿Está el punto dentro del cono de visión (o pegado al enemigo)? */
export function inCone(e: PerceiverLike, px: number, py: number): boolean {
  const dx = px - e.x, dy = py - e.y;
  if (Math.hypot(dx, dy) <= 1.5) return true;
  let diff = Math.atan2(dy, dx) - (e.dir ?? 0);
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  return Math.abs(diff) <= CONE_HALF;
}

export interface Perception {
  how: 'vista' | 'oido' | null;
  detected: boolean;
  roll?: number;
  dc?: number;
}

/**
 * Chequeo de un enemigo por turno: si te ve (cono + distancia + línea de visión) o te oye (radio de
 * ruido) se tira Sigilo contra su Percepción pasiva; te detecta si no la superas.
 */
export function perceive(rng: Rng, e: PerceiverLike, p: { x: number; y: number }, c: StealthCtx, hasLos: boolean): Perception {
  const d = Math.hypot(p.x - e.x, p.y - e.y);
  const st = alertOf(e);
  const seen = st !== 'dormido' && hasLos && d <= sightRange(e.def.sight, c) && inCone(e, p.x, p.y);
  const heard = d <= noiseRadius(c) + (st === 'alerta' ? 1 : 0);
  if (!seen && !heard) return { how: null, detected: false };
  const dc = passivePerception(e) + (d <= 2 ? 3 : 0) - (seen ? 0 : 2);
  const roll = d20(rng, stealthMode(c)) + stealthBonus(c);
  return { how: seen ? 'vista' : 'oido', detected: roll < dc, roll, dc };
}

/** Tirada de Sigilo al acercarte a golpear a un enemigo que aún no te ha visto. */
export function ambushCheck(rng: Rng, e: PerceiverLike, c: StealthCtx): { success: boolean; roll: number; dc: number } {
  const st = alertOf(e);
  if (st === 'persecucion') return { success: false, roll: 0, dc: 99 };
  const dc = passivePerception(e) + (st === 'alerta' ? 0 : 0);
  const roll = d20(rng, stealthMode(c)) + stealthBonus(c);
  return { success: roll >= dc, roll, dc };
}

/** Emboscada a un grupo: sorprende a cada uno que no esté en alerta máxima y no te note. */
export function resolveAmbush<T extends PerceiverLike>(rng: Rng, group: T[], c: StealthCtx, target: T): { surprised: T[]; noticed: T[] } {
  const surprised: T[] = [];
  const noticed: T[] = [];
  for (const e of group) {
    // El objetivo directo y los demás tiran por separado (grupo mixto).
    const r = ambushCheck(rng, e, c);
    if (r.success || (e !== target && alertOf(e) === 'dormido')) surprised.push(e);
    else noticed.push(e);
  }
  // Si el objetivo te nota, el barullo despierta a los que no dormían profundamente.
  if (noticed.includes(target)) {
    for (const e of [...surprised]) if (e !== target && alertOf(e) !== 'dormido') {
      surprised.splice(surprised.indexOf(e), 1);
      noticed.push(e);
    }
  }
  return { surprised, noticed };
}

/** ¿Te sorprenden a ti? Sólo si no veías al enemigo y su Sigilo supera tu Percepción pasiva. */
export function partySurprised(rng: Rng, o: { playerLevel: number; classId: string; enemyLevel: number; enemyVisible: boolean }): boolean {
  if (o.enemyVisible) return false;
  const passive = 10 + Math.floor(o.playerLevel / 3) + (o.classId === 'explorador' ? 3 : 0);
  const roll = rng.int(1, 20) + Math.floor(o.enemyLevel / 3) + 2;
  return roll >= passive;
}

/** Dados extra de ataque furtivo del pícaro en una ronda de sorpresa. */
export function sneakDice(classId: string, level: number): string | null {
  return classId === 'picaro' ? `${Math.max(1, Math.ceil(level / 2))}d6` : null;
}

/** Cuánto te ven (0 oculto … 1 expuesto) y su etiqueta, para el indicador del HUD. */
export function exposure(c: StealthCtx): number {
  let v = 0.5 - 0.3 * c.dark - (c.sneaking ? 0.25 : 0) + (c.motion === 'rapida' ? 0.15 : 0) - (c.motion === 'quieto' ? 0.1 : 0) + (c.heavyArmor ? 0.1 : 0) - (STEALTH_PROF.includes(c.classId) ? 0.1 : 0);
  v -= Math.min(0.1, Math.max(-0.1, c.dexMod * 0.02));
  return Math.max(0, Math.min(1, v));
}
export function exposureLabel(v: number): 'Oculto' | 'Discreto' | 'Visible' {
  return v < 0.3 ? 'Oculto' : v < 0.6 ? 'Discreto' : 'Visible';
}

/** Amenaza relativa del grupo frente al jugador (para la ficha rápida y el halo). */
export function threatOf(enemyLevel: number, playerLevel: number, count = 1): 'baja' | 'media' | 'alta' | 'mortal' {
  const d = enemyLevel + Math.floor((count - 1) / 2) - playerLevel;
  return d <= -2 ? 'baja' : d <= 0 ? 'media' : d <= 2 ? 'alta' : 'mortal';
}
export const THREAT_COLOR = { baja: '#7fd06a', media: '#e8c85a', alta: '#f08a3a', mortal: '#ff4a40' } as const;
