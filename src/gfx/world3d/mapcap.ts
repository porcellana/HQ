/**
 * Cinemática de captura SOBRE EL MAPA (v0.29.0) — pura, sin DOM ni WebGL.
 * `mapTimeline` fija las duraciones; `mapCapFrame(plan, t, geo)` devuelve el estado dibujable en el
 * instante `t`: posición de la runa (arco, absorción, caída, sacudidas), tamaño de la bestia mientras
 * entra en la runa, peso de la cámara (encuadre jugador + bestia), y los avisos del resultado.
 * El renderer (`renderer3d.drawMapCap`) y el juego (`Game.mapCap`) sólo reproducen esto.
 */
import { dropHeight, easeInOut, easeOut, orbArc, pulseGlow, shakeRoll, type CaptureMode, type V3 } from './capture3d';

export interface MapCapPlan {
  mode: CaptureMode;
  shakes: 1 | 2 | 3;
  success: boolean;
  chance: number;
}
export interface MapTimeline {
  frame: number; throwT: number; absorb: number; drop: number; shake: number; gap: number; result: number;
  /** Instantes de inicio de cada fase y duración total. */
  at: { throwT: number; absorb: number; drop: number; shake: number; result: number; total: number };
}

/** Duraciones (s). El resultado dura siempre ≥ 1,5 s; en `sin` sólo hay resultado. */
export function mapTimeline(shakes: number, mode: CaptureMode): MapTimeline {
  const n = Math.max(1, Math.min(3, shakes));
  const t = mode === 'completa'
    ? { frame: 0.8, throwT: 0.55, absorb: 0.6, drop: 0.3, shake: 0.36, gap: 0.1, result: 1.8 }
    : mode === 'corta'
      ? { frame: 0.35, throwT: 0.35, absorb: 0.3, drop: 0.2, shake: 0.24, gap: 0.06, result: 1.6 }
      : { frame: 0, throwT: 0, absorb: 0, drop: 0, shake: 0, gap: 0, result: 1.6 };
  const throwAt = t.frame, absorbAt = throwAt + t.throwT, dropAt = absorbAt + t.absorb, shakeAt = dropAt + t.drop;
  const resultAt = shakeAt + (mode === 'sin' ? 0 : n * (t.shake + t.gap) + t.gap * 1.6);
  return { ...t, at: { throwT: throwAt, absorb: absorbAt, drop: dropAt, shake: shakeAt, result: resultAt, total: resultAt + t.result } };
}

export type MapCapPhase = 'frame' | 'throw' | 'absorb' | 'drop' | 'shake' | 'result';

export interface MapCapGeo {
  /** Mano del jugador, pecho de la bestia y suelo donde cae la runa (mundo). */
  hand: V3; chest: V3; ground: V3;
}

export interface MapCapFrame {
  phase: MapCapPhase;
  /** Progreso 0..1 dentro de la fase. */
  k: number;
  shakeIdx: number;
  orb: { vis: boolean; pos: V3; roll: number; spin: number; scale: number; glow: number; open: number };
  foe: { scale: number; hidden: boolean; flash: number; angry: number; shake: number };
  /** Peso del encuadre de cámara (0 = normal, 1 = entre jugador y bestia). */
  camK: number;
  /** Esquirlas desde el fallo (−1 = no), anillo de runas y mascota desde el éxito (−1 = no), 0..1. */
  shardK: number; ringK: number; petK: number;
  /** Un solo uso: estamos en el resultado. */
  inResult: boolean;
}

export function mapPhaseAt(tl: MapTimeline, t: number): MapCapPhase {
  const a = tl.at;
  return t < a.throwT ? 'frame' : t < a.absorb ? 'throw' : t < a.drop ? 'absorb' : t < a.shake ? 'drop' : t < a.result ? 'shake' : 'result';
}

const GROUND = 0.2;

export function mapCapFrame(plan: MapCapPlan, t: number, geo: MapCapGeo): MapCapFrame {
  const tl = mapTimeline(plan.shakes, plan.mode);
  const a = tl.at;
  const phase = mapPhaseAt(tl, t);
  const ph = (t0: number, d: number): number => (d <= 0 ? 1 : Math.max(0, Math.min(1, (t - t0) / d)));
  const f: MapCapFrame = {
    phase, k: 0, shakeIdx: 0,
    orb: { vis: false, pos: geo.hand, roll: 0, spin: 0, scale: 1, glow: 0.5, open: 0 },
    foe: { scale: 1, hidden: false, flash: 0, angry: 0, shake: 0 },
    camK: 0, shardK: -1, ringK: -1, petK: -1, inResult: phase === 'result',
  };
  const tremble = 0.3 + Math.min(0.5, plan.chance * 0.6);
  if (plan.mode === 'sin') {
    f.k = ph(0, tl.result);
    f.foe.hidden = plan.success;
    if (plan.success) { f.ringK = f.k; f.petK = f.k; } else f.foe.angry = easeOut(Math.min(1, f.k * 3));
    return f;
  }
  // La cámara se encuadra durante la preparación, se mantiene y se suelta al final del resultado.
  f.camK = easeInOut(ph(0, tl.frame || 0.01)) * (1 - easeInOut(ph(a.result + tl.result * 0.6, tl.result * 0.4)));
  if (phase === 'frame') {
    f.k = ph(0, tl.frame);
    f.orb = { vis: true, pos: [geo.hand[0], geo.hand[1] + Math.sin(t * 5) * 0.03, geo.hand[2]], roll: 0, spin: t * (2.4 + f.k * 3), scale: easeOut(f.k), glow: 0.4 + f.k * 0.5, open: 0 };
    f.foe.shake = tremble * (0.4 + 0.6 * f.k);
  } else if (phase === 'throw') {
    f.k = ph(a.throwT, tl.throwT);
    f.orb = { vis: true, pos: orbArc(f.k, geo.hand, geo.chest, 1.1), roll: f.k * 5, spin: t * 14, scale: 1, glow: 0.9, open: 0 };
    f.foe.shake = tremble;
  } else if (phase === 'absorb') {
    f.k = ph(a.absorb, tl.absorb);
    const e = easeInOut(f.k);
    f.orb = { vis: true, pos: [geo.chest[0], geo.chest[1] + 0.25 * (1 - e) + 0.1, geo.chest[2]], roll: 0, spin: t * (8 + 10 * f.k), scale: 1 + 0.18 * Math.sin(f.k * Math.PI), glow: 0.9 + f.k * 0.5, open: 0 };
    f.foe.scale = Math.max(0.04, 1 - e); f.foe.flash = 1; f.foe.shake = 0.4 * (1 - f.k);
  } else if (phase === 'drop') {
    f.k = ph(a.drop, tl.drop);
    const from: V3 = [geo.chest[0], geo.chest[1] + 0.1, geo.chest[2]];
    f.orb = { vis: true, pos: [from[0] + (geo.ground[0] - from[0]) * easeOut(f.k), dropHeight(f.k, from[1], geo.ground[1] + GROUND), from[2] + (geo.ground[2] - from[2]) * easeOut(f.k)], roll: (1 - f.k) * 0.8, spin: t * 4, scale: 1, glow: 0.8, open: 0 };
    f.foe.hidden = true;
  } else if (phase === 'shake') {
    const per = tl.shake + tl.gap;
    const u = Math.max(0, t - a.shake);
    const i = Math.min(plan.shakes - 1, Math.floor(u / per));
    const within = Math.max(0, u - i * per - tl.gap);
    f.shakeIdx = i;
    f.k = within / tl.shake > 1 ? 1 : within / tl.shake;
    f.orb = { vis: true, pos: [geo.ground[0] + Math.sin(f.k * 20) * 0.01 * (1 - f.k), geo.ground[1] + GROUND, geo.ground[2]], roll: shakeRoll(f.k, 1 + i * 0.25), spin: 0, scale: 1, glow: pulseGlow(i, plan.shakes, f.k) * 1.4, open: 0 };
    f.foe.hidden = true;
  } else {
    f.k = ph(a.result, tl.result);
    if (plan.success) {
      f.foe.hidden = true;
      f.orb = { vis: f.k < 0.5, pos: [geo.ground[0], geo.ground[1] + GROUND + f.k * 0.5, geo.ground[2]], roll: 0, spin: f.k * 6, scale: 1 + f.k * 0.4, glow: 1.6, open: Math.min(1, f.k * 4) };
      f.ringK = f.k; f.petK = f.k;
    } else {
      // La runa estalla en esquirlas y la bestia reaparece enfadada.
      f.orb = { vis: false, pos: [geo.ground[0], geo.ground[1] + GROUND, geo.ground[2]], roll: 0, spin: 0, scale: 1, glow: 0, open: 0 };
      f.shardK = f.k;
      f.foe.angry = easeOut(Math.min(1, f.k * 3)); f.foe.shake = 0.5 * (1 - f.k);
      f.foe.scale = easeOut(Math.min(1, f.k * 6)) * 0.96 + 0.04;
    }
  }
  return f;
}
