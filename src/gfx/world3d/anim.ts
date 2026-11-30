/**
 * Animación de los rigs (pura y testeable): idle, caminar, atacar, lanzar, recibir golpe, morir,
 * celebrar y defender. Devuelve una pose (giros por pieza + movimiento del cuerpo) y
 * `rigMatrices` la convierte en una matriz por pieza.
 */
import { ident, mul, rotX, rotZ, translate, type Mat4 } from './mat';
import type { PartAnim, Rig } from './models';

export type AnimState = 'idle' | 'walk' | 'attack' | 'cast' | 'hurt' | 'die' | 'cheer' | 'defend' | 'enter' | 'phase';

/** Familias con animación propia (ataque, reposo y muerte) y el jefe (entrada y cambio de fase). */
export type AnimVariant = 'goblinoide' | 'no-muerto' | 'bestia' | 'araña' | 'orco' | 'humano';

export interface AnimInput {
  state: AnimState;
  /** Progreso 0..1 en estados con duración (ataque, golpe, muerte). */
  k: number;
  /** Reloj global (s) y fase de zancada. */
  time: number;
  walkT: number;
  /** 0..1: cuánto camina (amplitud de zancada). */
  walk: number;
  seed: number;
  /** Familia del enemigo: cambia cómo descansa, ataca y muere. */
  variant?: AnimVariant | string;
  /** Jefe: más peso en sus poses. */
  boss?: boolean;
}

export interface BodyPose { dy: number; dz: number; rx: number; rz: number; sy: number }
export interface PartPose { rx: number; rz: number }
export interface Pose { body: BodyPose; arms: { l: PartPose; r: PartPose }; head: PartPose; legs: { l: PartPose; r: PartPose; a: PartPose; b: PartPose }; tail: PartPose; wings: { l: PartPose; r: PartPose }; legPhase: number }

const sm = (k: number): number => k * k * (3 - 2 * k);
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const clamp01 = (k: number): number => Math.max(0, Math.min(1, k));
/** Interpolación por tramos: [k0,v0],[k1,v1]... */
function keys(k: number, pts: Array<[number, number]>): number {
  if (k <= pts[0]![0]) return pts[0]![1];
  for (let i = 1; i < pts.length; i++) {
    if (k <= pts[i]![0]) {
      const a = pts[i - 1]!, b = pts[i]!;
      return lerp(a[1], b[1], sm(clamp01((k - a[0]) / (b[0] - a[0]))));
    }
  }
  return pts[pts.length - 1]![1];
}

const P0 = (): PartPose => ({ rx: 0, rz: 0 });

export function rigPose(rig: Rig, a: AnimInput): Pose {
  const pose: Pose = {
    body: { dy: 0, dz: 0, rx: 0, rz: 0, sy: 1 }, arms: { l: P0(), r: P0() }, head: P0(),
    legs: { l: P0(), r: P0(), a: P0(), b: P0() }, tail: P0(), wings: { l: P0(), r: P0() }, legPhase: 0,
  };
  const restR = rig.restR ?? 0, restL = rig.restL ?? 0;
  const t = a.time + a.seed * 1.7;
  const breathe = Math.sin(t * 2.1);
  const fly = rig.flyer;
  // ---- reposo y caminar (base de todo lo demás)
  const w = clamp01(a.walk);
  const sw = Math.sin(a.walkT);
  pose.body.dy = (1 - w) * breathe * 0.012 + w * Math.abs(Math.sin(a.walkT)) * 0.05;
  pose.body.sy = 1 + (1 - w) * breathe * 0.012;
  pose.legs.l.rx = sw * 0.8 * w; pose.legs.r.rx = -sw * 0.8 * w;
  pose.legs.a.rx = sw * 0.75 * w; pose.legs.b.rx = -sw * 0.75 * w;
  pose.arms.l.rx = restL - sw * 0.7 * w + (1 - w) * breathe * 0.04;
  pose.arms.r.rx = restR + sw * 0.7 * w - (1 - w) * breathe * 0.04;
  pose.arms.l.rz = -0.04; pose.arms.r.rz = 0.04;
  pose.tail.rx = Math.sin(t * 3) * 0.25 + w * 0.2;
  pose.head.rx = (1 - w) * Math.sin(t * 1.3) * 0.03;
  pose.head.rz = (1 - w) * Math.sin(t * 0.9) * 0.03;
  pose.wings.l.rz = Math.sin(t * (fly ? 14 : 3)) * (fly ? 0.8 : 0.1) + 0.2;
  pose.wings.r.rz = -pose.wings.l.rz;
  if (fly) { pose.legs.a.rx = Math.sin(t * 4) * 0.4; pose.legs.b.rx = Math.sin(t * 4 + 2) * 0.4; }
  const k = clamp01(a.k);
  switch (a.state) {
    case 'attack':
    case 'cast': {
      const beast = rig.style === 'beast';
      const cast = a.state === 'cast' || rig.style === 'cast';
      if (beast) {
        const lunge = Math.sin(k * Math.PI);
        pose.body.dz = lunge * 0.22; pose.body.rx = keys(k, [[0, 0], [0.3, -0.25], [0.55, 0.4], [1, 0]]);
        pose.head.rx = keys(k, [[0, 0], [0.3, -0.3], [0.55, 0.5], [1, 0]]);
        pose.tail.rx = lunge * 0.6; pose.legs.a.rx = lunge * 0.5; pose.legs.b.rx = -lunge * 0.4;
        pose.wings.l.rz += lunge * 0.8; pose.wings.r.rz -= lunge * 0.8;
      } else if (cast) {
        const up = keys(k, [[0, restL], [0.3, -2.7], [0.55, -1.5], [0.7, -1.5], [1, restL]]);
        pose.arms.l.rx = up; pose.arms.r.rx = keys(k, [[0, restR], [0.3, -2.6], [0.55, -1.4], [0.7, -1.4], [1, restR]]);
        pose.body.rx = keys(k, [[0, 0], [0.3, -0.18], [0.55, 0.16], [1, 0]]);
        pose.body.dy = Math.sin(k * Math.PI) * 0.06;
        pose.head.rx = keys(k, [[0, 0], [0.3, -0.2], [0.55, 0.1], [1, 0]]);
      } else if (rig.style === 'ranged') {
        pose.arms.l.rx = keys(k, [[0, restL], [0.2, -1.55], [0.7, -1.55], [1, restL]]);
        pose.arms.r.rx = keys(k, [[0, restR], [0.2, -1.5], [0.55, -1.05], [0.62, -1.6], [1, restR]]);
        pose.body.rx = keys(k, [[0, 0], [0.55, -0.1], [0.65, 0.08], [1, 0]]);
        pose.body.dz = keys(k, [[0, 0], [0.55, -0.04], [0.65, 0.02], [1, 0]]);
      } else {
        pose.arms.r.rx = keys(k, [[0, restR], [0.32, -2.7], [0.5, -0.35], [0.7, -0.2], [1, restR]]);
        pose.arms.l.rx = keys(k, [[0, restL], [0.32, -1.2], [0.5, 0.5], [1, restL]]);
        pose.body.rx = keys(k, [[0, 0], [0.32, -0.16], [0.5, 0.32], [0.75, 0.12], [1, 0]]);
        pose.body.dz = keys(k, [[0, 0], [0.32, -0.05], [0.5, 0.12], [1, 0]]);
        pose.head.rx = keys(k, [[0, 0], [0.32, -0.15], [0.5, 0.2], [1, 0]]);
        pose.legs.l.rx = keys(k, [[0, 0], [0.5, 0.5], [1, 0]]); pose.legs.r.rx = keys(k, [[0, 0], [0.5, -0.45], [1, 0]]);
      }
      break;
    }
    case 'hurt': {
      const s = Math.sin(k * Math.PI);
      pose.body.rx = -0.5 * s; pose.body.dz = -0.14 * s; pose.body.rz = Math.sin(k * 24) * 0.06 * (1 - k);
      pose.head.rx = -0.4 * s; pose.arms.l.rx = restL - 0.9 * s; pose.arms.r.rx = restR - 0.9 * s;
      pose.legs.l.rx = 0.3 * s; pose.legs.r.rx = -0.2 * s; pose.tail.rx = 0.8 * s;
      break;
    }
    case 'die': {
      const e = sm(k);
      pose.body.rz = (fly ? 0.6 : 1.5) * e; pose.body.dy = -(fly ? 0.45 : 0.1) * e; pose.body.rx = -0.25 * e;
      pose.arms.l.rx = restL - 1.1 * e; pose.arms.r.rx = restR + 0.6 * e; pose.head.rx = -0.4 * e;
      pose.legs.l.rx = 0.4 * e; pose.legs.r.rx = -0.3 * e; pose.wings.l.rz = 0.9 * e; pose.wings.r.rz = -0.9 * e;
      break;
    }
    case 'cheer': {
      const hop = Math.abs(Math.sin(a.time * 6 + a.seed));
      pose.body.dy = hop * 0.18; pose.body.rx = -0.05;
      pose.arms.l.rx = -2.7 + Math.sin(a.time * 12) * 0.25; pose.arms.r.rx = -2.7 - Math.sin(a.time * 12) * 0.25;
      pose.arms.l.rz = -0.3; pose.arms.r.rz = 0.3; pose.head.rx = -0.18;
      pose.legs.l.rx = hop * 0.3; pose.legs.r.rx = -hop * 0.3;
      pose.wings.l.rz += 0.5; pose.wings.r.rz -= 0.5; pose.tail.rx = 0.6;
      break;
    }
    case 'defend': {
      pose.body.dy = -0.06; pose.body.rx = 0.15;
      pose.arms.l.rx = -1.25; pose.arms.r.rx = -1.25; pose.arms.l.rz = 0.5; pose.arms.r.rz = -0.5;
      pose.legs.l.rx = -0.35; pose.legs.r.rx = 0.35; pose.head.rx = 0.15;
      break;
    }
    default: break;
  }
  if (a.variant) variantPose(pose, rig, a, t, k);
  if (a.state === 'enter' || a.state === 'phase') bossPose(pose, rig, a, k);
  secondaryMotion(pose, rig, a, t, k);
  pose.legPhase = a.walkT;
  return pose;
}

/**
 * Movimiento secundario (inercia): la cola y la cabeza siguen al cuerpo con retraso y rebasan,
 * el peso se desplaza al caminar, el reposo humano tiene gestos (mirar alrededor, cambiar de pie)
 * y el golpe aplasta un poco al cuerpo. Todo aditivo y sin estado: depende solo del reloj.
 */
export function secondaryMotion(pose: Pose, rig: Rig, a: AnimInput, t: number, k: number): void {
  const w = clamp01(a.walk);
  const calm = a.state === 'idle' ? 1 - w : 0;
  // Cola y cabeza con retraso respecto al cuerpo (amortiguado).
  pose.tail.rz += Math.sin(t * 2.3 - 0.8) * 0.18 * (0.4 + w) - pose.body.rz * 0.6;
  pose.tail.rx -= pose.body.rx * 0.5;
  pose.head.rx -= pose.body.rx * 0.45;
  pose.head.rz -= pose.body.rz * 0.5;
  // Pasos con peso: se inclina hacia el lado del apoyo y se hunde al pisar.
  if (w > 0.05) {
    pose.body.rz += Math.sin(a.walkT) * 0.035 * w;
    pose.body.dy -= Math.max(0, -Math.sin(a.walkT * 2)) * 0.012 * w;
    pose.head.rz -= Math.sin(a.walkT) * 0.03 * w;
  }
  // Gestos de reposo: mira a un lado cada cierto tiempo y cambia el peso de pie.
  if (calm > 0.5 && !rig.flyer && rig.style !== 'beast') {
    const cyc = (t * 0.17) % 1;
    const look = keys(cyc, [[0, 0], [0.55, 0], [0.62, 1], [0.76, 1], [0.84, -0.7], [0.94, -0.7], [1, 0]]);
    pose.head.rz += look * 0.28; pose.body.rz += look * 0.02;
    const shift = Math.sin(t * 0.45 + a.seed);
    pose.body.rz += shift * 0.015; pose.legs.l.rx += Math.max(0, shift) * 0.06; pose.legs.r.rx += Math.max(0, -shift) * 0.06;
  }
  // Orejas/crestas de bestia: pequeño temblor y cabeceo.
  if (rig.style === 'beast' && calm > 0.5) pose.head.rz += Math.sin(t * 1.1 + a.seed) * 0.05;
  // Golpe de ataque: aplasta al cuerpo en el impacto (squash and stretch).
  if (a.state === 'attack') pose.body.sy *= 1 - 0.07 * Math.exp(-(((k - 0.5) / 0.1) ** 2));
  // Celebración con variantes por semilla.
  if (a.state === 'cheer') {
    const v = Math.floor(Math.abs(a.seed * 7.3)) % 3;
    if (v === 1) { pose.arms.l.rx = -2.9; pose.arms.r.rx = restOr(rig.restR) + Math.sin(a.time * 9) * 0.3; pose.body.rz += Math.sin(a.time * 6) * 0.08; }
    else if (v === 2) { pose.body.dy += Math.max(0, Math.sin(a.time * 3)) * 0.12; pose.body.rx += Math.sin(a.time * 3) * 0.08; }
  }
}
const restOr = (v: number | undefined): number => v ?? 0;

/** Entrada del jefe (emerge y ruge) y rugido de cambio de fase (se encoge, se yergue y tiembla). */
function bossPose(pose: Pose, rig: Rig, a: AnimInput, k: number): void {
  const restR = rig.restR ?? 0, restL = rig.restL ?? 0;
  if (a.state === 'enter') {
    const rise = sm(clamp01(k / 0.55));
    pose.body.dy = -0.55 * (1 - rise) + Math.sin(clamp01((k - 0.55) / 0.45) * Math.PI) * 0.1;
    pose.body.sy = 0.7 + 0.3 * rise;
    pose.body.rx = keys(k, [[0, 0.5], [0.55, -0.1], [0.75, -0.4], [1, 0]]);
    pose.head.rx = keys(k, [[0, 0.4], [0.6, -0.1], [0.78, -0.5], [1, 0]]);
    pose.arms.l.rx = keys(k, [[0, restL], [0.6, restL], [0.78, -2.5], [1, restL]]);
    pose.arms.r.rx = keys(k, [[0, restR], [0.6, restR], [0.78, -2.5], [1, restR]]);
    pose.wings.l.rz += rise * 0.6; pose.wings.r.rz -= rise * 0.6;
  } else {
    const e = Math.sin(clamp01(k) * Math.PI);
    pose.body.rx = -0.35 * e; pose.body.rz = Math.sin(k * 46) * 0.05 * e; pose.body.dy = 0.05 * e;
    pose.head.rx = -0.5 * e;
    pose.arms.l.rx = restL - 2.4 * e; pose.arms.r.rx = restR - 2.4 * e;
    pose.arms.l.rz = -0.5 * e; pose.arms.r.rz = 0.5 * e;
    pose.tail.rx = 0.8 * e; pose.wings.l.rz += 0.7 * e; pose.wings.r.rz -= 0.7 * e;
  }
}

/** Retoques por familia sobre la pose base: cada una descansa, ataca y muere a su manera. */
function variantPose(pose: Pose, rig: Rig, a: AnimInput, t: number, k: number): void {
  const restR = rig.restR ?? 0, restL = rig.restL ?? 0;
  const v = a.variant;
  const idle = a.state === 'idle' || a.state === 'defend';
  if (idle && a.walk < 0.2 && a.state === 'idle') {
    switch (v) {
      case 'goblinoide':
        pose.body.dy += Math.abs(Math.sin(t * 5.3)) * 0.035;
        pose.head.rz += Math.sin(t * 7.1) * 0.12; pose.head.rx += Math.sin(t * 4.3) * 0.08;
        pose.arms.r.rx += Math.sin(t * 6.2) * 0.25;
        break;
      case 'no-muerto':
        pose.body.rz += Math.sin(t * 1.1) * 0.05; pose.body.rx += 0.08;
        pose.head.rz += Math.sin(t * 0.7) * 0.15; pose.head.rx += 0.1;
        pose.arms.l.rx = restL - 0.25 + Math.sin(t * 1.4) * 0.06; pose.arms.r.rx = restR - 0.2 + Math.sin(t * 1.2) * 0.06;
        pose.body.dy += Math.sin(t * 40) * 0.003;
        break;
      case 'bestia':
        pose.body.sy += Math.sin(t * 3.2) * 0.02; pose.head.rx += Math.sin(t * 1.7) * 0.16 + 0.05;
        pose.tail.rx += Math.sin(t * 5) * 0.3; pose.legs.a.rx += Math.sin(t * 0.9) * 0.1;
        break;
      case 'araña':
        pose.legs.a.rx += Math.sin(t * 5.5) * 0.28; pose.legs.b.rx += Math.sin(t * 5.5 + 1.7) * 0.28;
        pose.body.dy += Math.abs(Math.sin(t * 2.7)) * 0.02;
        break;
      case 'orco':
        pose.body.sy += Math.sin(t * 1.6) * 0.03; pose.body.rx += 0.06;
        pose.arms.l.rz -= 0.18; pose.arms.r.rz += 0.18; pose.head.rx += Math.sin(t * 0.8) * 0.06;
        break;
      default: break;
    }
  }
  if (a.state === 'attack' || a.state === 'cast') {
    const beast = rig.style === 'beast';
    switch (v) {
      case 'goblinoide':
        // Dos puñaladas rápidas y un saltito.
        if (!beast) {
          pose.arms.r.rx = keys(k, [[0, restR], [0.15, -1.7], [0.28, -0.4], [0.45, -1.7], [0.58, -0.3], [1, restR]]);
          pose.body.dz = keys(k, [[0, 0], [0.28, 0.12], [0.45, -0.02], [0.58, 0.14], [1, 0]]);
        }
        pose.body.dy += Math.sin(k * Math.PI * 2) * 0.05 + Math.sin(k * Math.PI) * 0.06;
        break;
      case 'no-muerto':
        // Tajo lento y rígido: se yergue, cae como un peso muerto.
        if (!beast) {
          pose.arms.r.rx = keys(k, [[0, restR], [0.5, -2.9], [0.62, -0.2], [1, restR]]);
          pose.arms.l.rx = keys(k, [[0, restL], [0.5, -2.2], [0.62, -0.3], [1, restL]]);
          pose.body.rx = keys(k, [[0, 0], [0.5, -0.12], [0.62, 0.42], [1, 0]]);
        }
        pose.head.rx += Math.sin(k * Math.PI) * 0.2;
        break;
      case 'bestia': {
        // Salto y zarpazo: se agazapa, salta sobre el objetivo y cae.
        const j = Math.sin(clamp01((k - 0.2) / 0.6) * Math.PI);
        pose.body.dy += j * 0.42; pose.body.rx = keys(k, [[0, 0], [0.2, 0.3], [0.5, -0.45], [0.8, 0.5], [1, 0]]);
        pose.legs.a.rx = keys(k, [[0, 0], [0.2, 0.6], [0.5, -0.8], [1, 0]]); pose.legs.b.rx = keys(k, [[0, 0], [0.2, -0.6], [0.5, 0.8], [1, 0]]);
        break;
      }
      case 'araña':
        // Se alza sobre las patas traseras y clava los colmillos.
        pose.body.rx = keys(k, [[0, 0], [0.32, -0.75], [0.55, 0.35], [1, 0]]);
        pose.body.dy += Math.sin(k * Math.PI) * 0.12;
        pose.legs.a.rx = keys(k, [[0, 0], [0.32, -1.1], [0.55, 0.3], [1, 0]]); pose.legs.b.rx = keys(k, [[0, 0], [0.32, -0.9], [0.55, 0.2], [1, 0]]);
        pose.head.rx = keys(k, [[0, 0], [0.32, -0.3], [0.55, 0.4], [1, 0]]);
        break;
      case 'orco':
        // Mazazo a dos manos desde muy arriba: largo y pesado.
        if (!beast) {
          pose.arms.r.rx = keys(k, [[0, restR], [0.4, -3.15], [0.55, -0.1], [0.8, -0.1], [1, restR]]);
          pose.arms.l.rx = keys(k, [[0, restL], [0.4, -3.0], [0.55, -0.2], [0.8, -0.2], [1, restL]]);
          pose.body.rx = keys(k, [[0, 0], [0.4, -0.38], [0.55, 0.55], [0.8, 0.4], [1, 0]]);
          pose.body.dz = keys(k, [[0, 0], [0.4, -0.1], [0.55, 0.22], [1, 0]]);
        }
        break;
      default: break;
    }
  }
  if (a.state === 'die') {
    const e = sm(clamp01(k));
    switch (v) {
      case 'goblinoide':
        pose.body.rz = 3.0 * e; pose.body.dy = Math.abs(Math.sin(k * 9)) * 0.1 * (1 - k) - 0.05 * e; pose.arms.l.rx = restL - 2.4 * e; pose.arms.r.rx = restR - 2.2 * e;
        break;
      case 'no-muerto':
        // Se desmorona: baja, se aplasta, la cabeza cae.
        pose.body.sy = 1 - 0.6 * e; pose.body.dy = -0.18 * e; pose.body.rz = 0.25 * e; pose.head.rx = 0.9 * e; pose.head.rz = 0.5 * e;
        pose.arms.l.rx = restL + 0.5 * e; pose.arms.r.rx = restR + 0.3 * e; pose.legs.l.rx = 0.6 * e; pose.legs.r.rx = -0.6 * e;
        break;
      case 'bestia':
        pose.body.rz = 1.55 * e; pose.body.dy = -0.04 * e; pose.legs.a.rx = Math.sin(k * 30) * 0.5 * (1 - k); pose.legs.b.rx = Math.sin(k * 30 + 2) * 0.5 * (1 - k);
        pose.head.rx = -0.3 * e;
        break;
      case 'araña':
        // Se vuelca patas arriba y se encoge.
        pose.body.rz = 3.14 * e; pose.body.dy = -0.1 * e; pose.legs.a.rx = -1.3 * e; pose.legs.b.rx = -1.1 * e; pose.body.sy = 1 - 0.1 * e;
        break;
      case 'orco':
        // De rodillas y de bruces.
        pose.body.rx = keys(k, [[0, 0], [0.45, 0.5], [1, 1.35]]); pose.body.dy = -0.12 * e; pose.body.rz = 0;
        pose.legs.l.rx = 0.9 * e; pose.legs.r.rx = 0.9 * e; pose.arms.l.rx = restL + 0.3 * e; pose.arms.r.rx = restR + 0.3 * e;
        break;
      default: break;
    }
  }
}

const CAPE: PartPose = { rx: 0, rz: 0 };
/** Matriz de cada pieza del rig para una pose (base = posición/giro/escala del personaje). */
export function rigMatrices(rig: Rig, base: Mat4, pose: Pose, out: Mat4[] = []): Mat4[] {
  const hip = 0.34 * Math.max(0.6, rig.height * 0.9);
  const b = pose.body;
  let body = mul(base, translate(0, b.dy, b.dz));
  body = mul(body, translate(0, hip, 0));
  if (b.rx) body = mul(body, rotX(b.rx));
  if (b.rz) body = mul(body, rotZ(b.rz));
  if (b.sy !== 1) { const s = new Float32Array(ident()); s[5] = b.sy; body = mul(body, s); }
  body = mul(body, translate(0, -hip, 0));
  rig.parts.forEach((p, i) => {
    let pp: PartPose | null = null;
    switch (p.anim as PartAnim) {
      case 'armL': pp = pose.arms.l; break;
      case 'armR': pp = pose.arms.r; break;
      case 'head': pp = pose.head; break;
      case 'legL': pp = pose.legs.l; break;
      case 'legR': pp = pose.legs.r; break;
      case 'legA': pp = pose.legs.a; break;
      case 'legB': pp = pose.legs.b; break;
      case 'tail': pp = pose.tail; break;
      case 'cape': CAPE.rx = 0.06 + pose.tail.rx * 0.5 + Math.abs(pose.body.dy) * 2; CAPE.rz = pose.head.rz * 1.5; pp = CAPE; break;
      case 'wingL': pp = pose.wings.l; break;
      case 'wingR': pp = pose.wings.r; break;
      case 'tent': pp = pose.legs.a; break;
      default: pp = null;
    }
    // Piezas con fase propia (patas de araña, tentáculos): desfase alterno.
    let m = mul(body, translate(p.pivot[0], p.pivot[1], p.pivot[2]));
    if (pp) {
      const alt = (p.anim === 'legA' || p.anim === 'legB') && rig.style === 'beast' && p.phase ? Math.sin(pose.legPhase + p.phase * 1.6) * 0.15 : 0;
      const rx = pp.rx + alt;
      if (rx) m = mul(m, rotX(rx));
      if (pp.rz) m = mul(m, rotZ(pp.rz));
    }
    out[i] = m;
  });
  return out;
}

/** Pose de retrato por clase u oficio (pura): sobrescribe brazos, cabeza y torso del reposo. */
export function classPortraitPose(pose: Pose, kind: string): void {
  const set = (l: number, r: number, head = 0, body = 0, headRz = 0): void => {
    pose.arms.l.rx = l; pose.arms.r.rx = r; pose.head.rx = head; pose.body.rz = body; pose.head.rz = headRz;
  };
  switch (kind) {
    case 'guerrero': set(-0.5, -2.35, -0.05, 0, 0); pose.arms.r.rz = 0.25; break;
    case 'barbaro': set(-1.0, -2.5, -0.08, 0.04, 0.04); pose.arms.l.rz = -0.35; pose.arms.r.rz = 0.35; break;
    case 'mago': set(-0.15, -1.25, -0.08, 0, 0.1); pose.arms.r.rz = 0.2; break;
    case 'picaro': set(-0.9, -0.95, 0.1, 0.05, 0.12); pose.arms.l.rz = 0.45; pose.arms.r.rz = -0.45; break;
    case 'clerigo': set(-1.05, -1.05, 0.12, 0, 0); pose.arms.l.rz = 0.35; pose.arms.r.rz = -0.35; break;
    case 'explorador': set(-1.5, -1.2, -0.02, 0, 0.06); break;
    case 'druida': set(-0.2, -1.1, -0.04, 0, -0.08); pose.arms.r.rz = 0.3; break;
    case 'bardo': set(-0.95, -0.75, 0.02, -0.04, 0.1); break;
    case 'herrero': set(-0.2, -0.6, 0, 0, 0); break;
    case 'guardia': set(-0.1, 0, -0.03, 0, 0); break;
    case 'posadera': set(-0.2, -0.8, 0, 0, 0.08); break;
    case 'sacerdotisa': set(-0.9, -0.9, 0.1, 0, 0); pose.arms.l.rz = 0.3; pose.arms.r.rz = -0.3; break;
    case 'pescador': set(-0.2, -0.5, 0.05, 0, 0.05); break;
    case 'anciano': set(-0.1, -0.1, 0.12, 0.06, 0); break;
    case 'mercader': set(-0.35, -0.35, 0, 0, 0.06); break;
    case 'nino': set(-0.2, -0.9, 0, 0, 0.12); break;
    default: break;
  }
}
