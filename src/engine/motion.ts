/**
 * Movimiento fluido por casillas (lógica pura). Un paso dura `stepDuration`;
 * el perfil de velocidad es un trapecio: arranca suave si parte del reposo,
 * mantiene velocidad constante al encadenar pasos y frena suave al terminar.
 */

/** Fracción del paso que dura cada rampa (aceleración / frenado). */
export const RAMP = 0.5;

/**
 * Fracción recorrida (0..1) en función del progreso temporal p (0..1).
 * `rampIn`/`rampOut`: hay aceleración al inicio / frenado al final.
 */
export function stepCurve(p: number, rampIn: boolean, rampOut: boolean): number {
  const t = Math.min(1, Math.max(0, p));
  const a = rampIn ? RAMP : 0;
  const b = rampOut ? RAMP : 0;
  const vmax = 1 / (1 - (a + b) / 2);
  if (a > 0 && t < a) return (vmax * t * t) / (2 * a);
  if (b > 0 && t > 1 - b) return 1 - (vmax * (1 - t) * (1 - t)) / (2 * b);
  return vmax * (a / 2 + (t - a));
}

/** Persecución exponencial independiente de los fps: devuelve el factor 0..1. */
export function followK(dt: number, tau: number): number {
  return 1 - Math.exp(-Math.max(0, dt) / Math.max(1e-4, tau));
}

/** Duración de un paso (s) por ajuste de velocidad. */
/** v0.18.2: la antigua «rápida» (0,12) desaparece; la antigua «normal» pasa a «rápida» y la antigua «lenta» a «normal». */
export const STEP_SECONDS = { lenta: 0.29, normal: 0.225, rapida: 0.17 } as const;
export type MoveSpeed = keyof typeof STEP_SECONDS;
