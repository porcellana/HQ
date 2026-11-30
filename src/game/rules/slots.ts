/**
 * RANURAS DE HECHIZO Y USOS (v0.28, puro). Sustituye al maná: los trucos y ataques de clase son BÁSICOS
 * (gratis, ilimitados); los hechizos gastan una ranura de su nivel o superior (más potente al subirla);
 * las habilidades marciales tienen X usos hasta el siguiente descanso corto o largo.
 */
import { CASTING, FULL_SLOTS } from '@/data/config/descansos';
import type { ClassDef, SkillDef, SkillTier } from '@/data/schema';
import { unlockedSkills } from './character';

export const SLOT_LEVELS = 5;

/** Estado de recursos del jugador: ranuras que quedan, usos por habilidad, dados de golpe y recuperaciones del día. */
export interface ResState {
  /** Ranuras que quedan por nivel (índice 0 = 1.er nivel). */
  slots: number[];
  /** Usos que quedan por habilidad marcial. */
  uses: Record<string, number>;
  /** Dados de golpe que quedan. */
  hd: number;
  /** Nivel del personaje al que está sincronizado (para ganar ranuras nuevas al subir). */
  lv: number;
  /** Recuperación arcana (u homóloga) ya usada desde el último descanso largo. */
  recovered?: boolean;
}

export const ORD = ['1.er', '2.º', '3.er', '4.º', '5.º'];
export const ordinal = (l: number): string => ORD[l - 1] ?? `${l}.º`;

export function tierOf(sk: SkillDef): SkillTier {
  return sk.tier ?? { kind: 'basic' };
}
export const isBasic = (sk: SkillDef): boolean => tierOf(sk).kind === 'basic';

/** Ranuras máximas por nivel de ranura para una clase y nivel de personaje. */
export function slotsMax(classId: string, level: number): number[] {
  const prog = CASTING[classId]?.progress ?? 'none';
  const out = new Array<number>(SLOT_LEVELS).fill(0);
  if (prog === 'none') return out;
  const lv = Math.max(1, Math.min(20, Math.floor(level)));
  let row: number[];
  if (prog === 'full') row = FULL_SLOTS[lv - 1]!;
  else {
    if (lv < 2) return out;
    const half = FULL_SLOTS[Math.min(20, Math.ceil(lv / 2)) - 1]!;
    row = half.map((n) => Math.ceil(n / 2));
  }
  row.forEach((n, i) => { out[i] = n; });
  return out;
}

export const totalSlots = (a: readonly number[]): number => a.reduce((x, y) => x + y, 0);

/** Usos máximos de una habilidad marcial a este nivel. */
export function usesMax(sk: SkillDef, level: number): number {
  const t = tierOf(sk);
  if (t.kind !== 'uses') return 0;
  return t.n + (t.per ? Math.floor(level / t.per) : 0);
}

/** Habilidades de la clase con usos (desbloqueadas). */
export function usesSkills(cls: ClassDef, level: number): SkillDef[] {
  return unlockedSkills(cls, level).filter((s) => tierOf(s).kind === 'uses');
}

/** Estado completo (todo lleno) para una clase y nivel. */
export function fullRes(cls: ClassDef, level: number): ResState {
  const uses: Record<string, number> = {};
  for (const s of usesSkills(cls, level)) uses[s.id] = usesMax(s, level);
  return { slots: slotsMax(cls.id, level), uses, hd: level, lv: level };
}

/** Ajusta el estado a los máximos actuales: gana lo nuevo al subir de nivel y recorta lo que sobre. */
export function syncRes(res: ResState | undefined, cls: ClassDef, level: number, frac = 1): ResState {
  if (!res) return scaleRes(fullRes(cls, level), frac);
  const base = res.lv < level ? levelUpRes(res, cls, res.lv, level) : res;
  const full = fullRes(cls, level);
  const slots = full.slots.map((m, i) => Math.min(m, Math.max(0, base.slots[i] ?? m)));
  const uses: Record<string, number> = {};
  for (const [id, m] of Object.entries(full.uses)) uses[id] = Math.min(m, Math.max(0, base.uses[id] ?? m));
  return { slots, uses, hd: Math.min(level, Math.max(0, base.hd ?? level)), lv: level, ...(base.recovered ? { recovered: true } : {}) };
}

/** Escala un estado lleno a una fracción (migrar: el recurso que tenías se vuelve ranuras equivalentes). */
export function scaleRes(res: ResState, frac: number): ResState {
  if (frac >= 1) return res;
  const f = Math.max(0, frac);
  return { ...res, slots: res.slots.map((n) => Math.ceil(n * f)), uses: Object.fromEntries(Object.entries(res.uses).map(([k, n]) => [k, Math.ceil(n * f)])) };
}

/** Al subir de nivel: las ranuras y usos NUEVOS se ganan llenos (la diferencia de máximo se suma). */
export function levelUpRes(res: ResState, cls: ClassDef, oldLevel: number, newLevel: number): ResState {
  const oldMax = slotsMax(cls.id, oldLevel), newMax = slotsMax(cls.id, newLevel);
  const slots = newMax.map((m, i) => Math.min(m, (res.slots[i] ?? 0) + Math.max(0, m - (oldMax[i] ?? 0))));
  const uses: Record<string, number> = {};
  for (const s of usesSkills(cls, newLevel)) {
    const was = res.uses[s.id];
    const o = s.unlockLevel <= oldLevel ? usesMax(s, oldLevel) : 0;
    const n = usesMax(s, newLevel);
    uses[s.id] = Math.min(n, (was ?? 0) + Math.max(0, n - o));
  }
  return { slots, uses, hd: Math.min(newLevel, res.hd + Math.max(0, newLevel - oldLevel)), lv: newLevel, ...(res.recovered ? { recovered: true } : {}) };
}

/** Ranura más baja disponible de nivel ≥ `base` (0 = ninguna). `from` fuerza un mínimo (subir ranura a propósito). */
export function lowestSlot(res: ResState, base: number, from = base): number {
  for (let l = Math.max(base, from); l <= SLOT_LEVELS; l++) if ((res.slots[l - 1] ?? 0) > 0) return l;
  return 0;
}

export interface PayPlan {
  ok: boolean;
  /** Motivo si no se puede (texto corto para la UI). */
  reason: string | null;
  /** Ranura que se gastará (sólo hechizos con ranura). */
  slot?: number;
  /** Niveles por encima del base (potencia el efecto). */
  extra?: number;
}

/** ¿Se puede pagar la habilidad? Si usa ranuras devuelve cuál (la más baja que valga, o `from`). */
export function planPay(res: ResState, sk: SkillDef, from?: number): PayPlan {
  const t = tierOf(sk);
  if (t.kind === 'basic') return { ok: true, reason: null };
  if (t.kind === 'uses') {
    if ((res.uses[sk.id] ?? 0) > 0) return { ok: true, reason: null };
    return { ok: false, reason: `Sin usos de ${sk.name} — descansa` };
  }
  const slot = lowestSlot(res, t.level, from ?? t.level);
  if (!slot) return { ok: false, reason: `Sin ranuras de ${ordinal(t.level)} nivel — descansa` };
  return { ok: true, reason: null, slot, extra: slot - t.level };
}

/** Gasta lo que pide la habilidad. Devuelve el plan usado (o el motivo). */
export function pay(res: ResState, sk: SkillDef, from?: number): PayPlan {
  const plan = planPay(res, sk, from);
  if (!plan.ok) return plan;
  const t = tierOf(sk);
  if (t.kind === 'slot' && plan.slot) res.slots[plan.slot - 1] = (res.slots[plan.slot - 1] ?? 0) - 1;
  else if (t.kind === 'uses') res.uses[sk.id] = (res.uses[sk.id] ?? 0) - 1;
  return plan;
}

/** Multiplicador de potencia al lanzar con ranura superior (+15 % por nivel) y de los trucos al subir de nivel. */
export function castBoost(sk: SkillDef, extra: number, level: number): number {
  const t = tierOf(sk);
  if (t.kind === 'slot') return 1 + 0.15 * Math.max(0, extra);
  if (t.kind === 'basic') return 1 + 0.4 * ((level >= 5 ? 1 : 0) + (level >= 11 ? 1 : 0) + (level >= 17 ? 1 : 0));
  return 1;
}

/** Texto corto del coste de una habilidad para botones/insignias: ∞, ◆2, ×2. */
export function tierBadge(sk: SkillDef, res?: ResState, level = 1): string {
  const t = tierOf(sk);
  if (t.kind === 'basic') return '∞';
  if (t.kind === 'slot') return `◆${t.level}`;
  const left = res ? (res.uses[sk.id] ?? 0) : usesMax(sk, level);
  return `×${left}`;
}

/** Línea descriptiva del coste para tarjetas y ayuda. */
export function tierLine(sk: SkillDef, level: number): string {
  const t = tierOf(sk);
  if (t.kind === 'basic') return 'Básico · sin coste, usos ilimitados';
  if (t.kind === 'slot') return `Hechizo de ${ordinal(t.level)} nivel · gasta una ranura (o superior, más potente)`;
  return `${usesMax(sk, level)} uso${usesMax(sk, level) === 1 ? '' : 's'} por descanso ${t.rest === 'short' ? 'corto' : 'largo'}`;
}

/** Pips ◆◇ de un nivel de ranura. */
export function pips(cur: number, max: number): string {
  return '◆'.repeat(Math.max(0, Math.min(cur, max))) + '◇'.repeat(Math.max(0, max - cur));
}

/** ¿La clase lanza con ranuras? */
export const isCaster = (classId: string): boolean => (CASTING[classId]?.progress ?? 'none') !== 'none';

/** Resumen para barras: lo que queda y el total (ranuras para lanzadores, usos para marciales). */
export function resSummary(res: ResState, cls: ClassDef, level: number): { left: number; max: number; label: string } {
  const sm = slotsMax(cls.id, level);
  if (totalSlots(sm) > 0) return { left: totalSlots(res.slots.map((n, i) => Math.min(n, sm[i] ?? 0))), max: totalSlots(sm), label: 'Ranuras' };
  const ss = usesSkills(cls, level);
  return { left: ss.reduce((a, s) => a + (res.uses[s.id] ?? 0), 0), max: ss.reduce((a, s) => a + usesMax(s, level), 0), label: 'Usos' };
}
