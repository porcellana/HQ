/**
 * Ceremonia de EVOLUCIÓN en 3D (v0.25). Dos mitades:
 *   - piezas PURAS (sin DOM ni WebGL, testeables): estilo por elemento/rareza, línea de tiempo y
 *     `evoFrame(t)`, que dice en cada instante cuánto brilla, crece, gira y qué forma se ve;
 *   - `EvoStage`: un contexto WebGL2 propio que dibuja el rig (antes o después) con silueta de luz,
 *     anillos de runas y hélices de luz (el capullo), y proyecta puntos para las chispas 2D.
 */
import type { PetType } from '@/data/schema';
import { easeInOut, easeOut, runeRingMesh, TYPE_PALETTE, type Rarity, type V3 } from './capture3d';
import { rigMatrices, rigPose } from './anim';
import { initWorldSamplers, makeProg, type Prog } from './glutil';
import { ident, lookAt, mul, perspective, scaleXYZ, translate, trs, type Mat4 } from './mat';
import { hexRgb, MeshBuilder } from './mesh';
import { emissive, type Rig } from './models';
import { WORLD_FS, WORLD_VS } from './shaders';

export type EvoMode = 'completa' | 'corta' | 'sin';
export type EvoPhase = 'intro' | 'charge' | 'morph' | 'burst' | 'reveal';

// ------------------------------------------------------------------ estilo
export interface EvoStyle {
  type: PetType;
  palette: [string, string, string];
  /** Espectáculo 0..3: común, rara, épica, especial (o brillante). */
  spect: number;
  special: boolean;
  shiny: boolean;
  /** Vueltas de las hélices, número de anillos y cantidad de partículas relativas. */
  helix: { turns: number; strands: number; r: number };
  rings: number;
  motes: number;
  /** Cómo suben las partículas: 'up' (luz), 'fall' (hacia dentro), 'swirl' (remolino), 'burst' (rayos). */
  motion: 'up' | 'swirl' | 'burst' | 'drift';
}

const MOTION: Record<PetType, EvoStyle['motion']> = { fuego: 'up', agua: 'swirl', planta: 'drift', tierra: 'drift', sombra: 'swirl', luz: 'up', hielo: 'drift', rayo: 'burst' };

export function evoStyle(type: PetType, rarity: Rarity, special: boolean, shiny: boolean): EvoStyle {
  const spect = special ? 3 : rarity === 'epico' ? 2 : rarity === 'raro' || shiny ? 1 : 0;
  return {
    type, palette: TYPE_PALETTE[type], spect, special, shiny, motion: MOTION[type],
    helix: { turns: 2 + spect * 0.5, strands: spect >= 2 ? 3 : 2, r: 0.75 },
    rings: 2 + (spect >= 2 ? 1 : 0) + (special ? 1 : 0),
    motes: 36 + spect * 18,
  };
}

// ------------------------------------------------------------ línea de tiempo
export interface EvoTimeline { intro: number; charge: number; morph: number; burst: number; total: number }

export function evoTimeline(mode: EvoMode, spect = 0): EvoTimeline {
  if (mode === 'sin') return { intro: 0, charge: 0, morph: 0, burst: 0, total: 0 };
  const f = mode === 'corta' ? 0.42 : 1;
  const ext = 1 + spect * 0.1;
  const t = { intro: 0.9 * f, charge: 2.7 * f * ext, morph: 1.7 * f * ext, burst: 0.8 * f, total: 0 };
  t.total = t.intro + t.charge + t.morph + t.burst;
  return t;
}

export interface EvoFrame {
  phase: EvoPhase;
  /** Progreso 0..1 dentro de la fase. */
  k: number;
  /** ¿Se dibuja ya la forma nueva? (cambia en el pico del destello). */
  showNew: boolean;
  lift: number;
  yaw: number;
  /** Escala relativa (1 = natural) y estiramiento vertical. */
  scale: number;
  sy: number;
  /** Mezcla de la silueta de luz sobre el modelo (0..1). */
  whiteout: number;
  /** Brillo del fondo, intensidad de rayos, destello a pantalla completa y atenuación del mundo. */
  glow: number;
  rays: number;
  flash: number;
  dim: number;
  /** Altura 0..1 del capullo (hélices) y su opacidad/escala. */
  cocoon: number;
  /** Anillos de runas: altura (0..1), velocidad de giro y explosión final 0..1. */
  ringY: number;
  ringSpin: number;
  ringBurst: number;
  /** Pulso del latido (acelera hasta el pico). */
  pulse: number;
  /** Tasa de partículas relativa. */
  emit: number;
}

const clamp01 = (k: number): number => Math.max(0, Math.min(1, k));
const bell = (k: number, c: number, w: number): number => Math.exp(-(((k - c) / w) ** 2));

/** Estado de la ceremonia en el instante `t` (segundos desde el inicio). Puro y continuo. */
export function evoFrame(tl: EvoTimeline, t: number): EvoFrame {
  const T1 = tl.intro, T2 = T1 + tl.charge, T3 = T2 + tl.morph, T4 = T3 + tl.burst;
  const phase: EvoPhase = t < T1 ? 'intro' : t < T2 ? 'charge' : t < T3 ? 'morph' : t < T4 ? 'burst' : 'reveal';
  const k = phase === 'intro' ? clamp01(t / Math.max(1e-6, tl.intro))
    : phase === 'charge' ? (t - T1) / tl.charge
    : phase === 'morph' ? (t - T2) / tl.morph
    : phase === 'burst' ? (t - T3) / tl.burst : clamp01((t - T4) / 1.2);
  const f: EvoFrame = {
    phase, k, showNew: false, lift: 0, yaw: 0.5, scale: 1, sy: 1, whiteout: 0, glow: 0, rays: 0, flash: 0, dim: 0,
    cocoon: 0, ringY: 0, ringSpin: 1, ringBurst: 0, pulse: 1, emit: 0,
  };
  // Giro: la silueta acelera durante la carga y la transformación, y se asienta mirando al frente.
  const s = Math.max(0, Math.min(t, T3) - T1);
  const ang = 1.1 * s + 0.55 * s * s * 0.5 + (s > tl.charge ? 0.9 * (s - tl.charge) ** 2 : 0);
  const settle = Math.round(ang / (Math.PI * 2)) * Math.PI * 2;
  f.yaw = 0.5 + (phase === 'burst' ? ang + (settle - ang) * easeInOut(k) : phase === 'reveal' ? settle : ang);
  switch (phase) {
    case 'intro':
      f.dim = easeOut(k); f.lift = 0.3 * easeInOut(k); f.glow = 0.18 * k; f.emit = 0.3 * k; f.cocoon = 0; f.ringY = 0;
      break;
    case 'charge':
      f.dim = 1; f.lift = 0.3 + 0.06 * Math.sin(t * 2.4); f.glow = 0.18 + 0.5 * k; f.rays = 0.15 + 0.5 * k * k;
      f.scale = 1 + 0.12 * easeOut(k); f.sy = 1 + 0.06 * Math.sin(t * (6 + 22 * k * k)) * k;
      f.whiteout = 0.1 + 0.55 * k * k; f.cocoon = easeOut(Math.min(1, k * 1.4)); f.ringY = k; f.ringSpin = 1 + 3 * k;
      f.pulse = 1 + 0.05 * Math.sin(t * (5 + 25 * k * k)); f.emit = 0.5 + k;
      break;
    case 'morph': {
      const half = k < 0.5;
      f.showNew = !half; f.dim = 1; f.lift = 0.36 + 0.16 * Math.sin(k * Math.PI);
      f.scale = half ? 1.12 + 0.3 * easeInOut(k * 2) : 1.42 - 0.42 * easeOut((k - 0.5) * 2);
      f.sy = 1 + 0.08 * Math.sin(k * 40);
      f.whiteout = half ? 0.65 + 0.35 * easeInOut(k * 2) : 1 - 0.85 * easeOut((k - 0.5) * 2);
      f.glow = 0.7 + 0.3 * bell(k, 0.5, 0.25); f.rays = 0.65 + 0.35 * bell(k, 0.5, 0.3);
      f.flash = bell(k, 0.5, 0.07); f.cocoon = 1 - 0.3 * easeInOut(k); f.ringY = 1; f.ringSpin = 4 + 5 * bell(k, 0.5, 0.3);
      f.pulse = 1 + 0.07 * Math.sin(t * 38); f.emit = 1.8;
      break;
    }
    case 'burst':
      f.showNew = true; f.dim = 1 - 0.15 * k; f.lift = 0.52 * (1 - easeInOut(k)); f.scale = 1 + 0.14 * Math.sin(Math.min(1, k * 1.6) * Math.PI) * (1 - k);
      f.whiteout = 0.15 * (1 - k); f.flash = Math.max(0, 0.9 * (1 - k * 1.6)); f.glow = 1 - 0.45 * k; f.rays = 0.8 * (1 - k); f.cocoon = 0.7 * (1 - k);
      f.ringY = 1; f.ringBurst = k; f.ringSpin = 5; f.emit = 2 * (1 - k);
      break;
    default:
      f.showNew = true; f.dim = 0.85; f.glow = 0.4 + 0.08 * Math.sin(t * 2); f.rays = 0.22; f.ringBurst = 1; f.emit = 0.25;
  }
  return f;
}

/** Comparativa «antes → después» de una estadística con flecha y clase de color. */
export function statArrow(before: number, after: number): { text: string; cls: 'up' | 'down' | 'same' } {
  const d = after - before;
  return d > 0 ? { text: `▲ +${d}`, cls: 'up' } : d < 0 ? { text: `▼ ${d}`, cls: 'down' } : { text: '＝', cls: 'same' };
}

// --------------------------------------------------------------- mallas
const cache = new Map<string, Float32Array>();

/** Hélice de luz alrededor del eje Y (el capullo): `strands` hilos que suben girando. Radio 1, altura 1. */
export function helixMesh(color: string, turns: number, strands: number): Float32Array {
  const key = `hx|${color}|${turns}|${strands}`;
  let a = cache.get(key);
  if (!a) {
    const m = new MeshBuilder();
    const c = hexRgb(color);
    const N = 48;
    for (let s = 0; s < strands; s++) {
      const ph = (s / strands) * Math.PI * 2;
      const pt = (i: number): V3 => {
        const u = i / N;
        const r = Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.04)) ** 0.7 * 0.9 + 0.08; // panza: más ancho en el medio
        const an = ph + u * turns * Math.PI * 2;
        return [Math.cos(an) * r, u, Math.sin(an) * r];
      };
      for (let i = 0; i < N; i++) {
        const A = pt(i), B = pt(i + 1);
        m.limb(A[0], A[1], A[2], B[0], B[1], B[2], 0.022, 0.022, c, { seg: 4 });
      }
    }
    emissive(m, 0);
    a = m.toArray();
    cache.set(key, a);
  }
  return a;
}

// ------------------------------------------------------------- escenario WebGL
export interface StageDraw {
  rig: Rig;
  /** Escala base para encuadrar el modelo (como los retratos). */
  fit: number;
  f: EvoFrame;
  style: EvoStyle;
  time: number;
  /** Pose de presentación en el reveal. */
  cheer: number;
}

const UNIFORMS = ['uVP', 'uModel', 'uTime', 'uWind', 'uCam', 'uFogCol', 'uFogDen', 'uFogOff', 'uSunDir', 'uSunCol', 'uAmbTop', 'uAmbBot', 'uFlash', 'uL', 'uLC', 'uNL'];

export class EvoStage {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private prog: Prog;
  private buf = new WeakMap<Float32Array, WebGLBuffer>();
  private vp: Mat4 = ident();
  readonly eye: V3 = [0, 1.2, 4.6];
  private target: V3 = [0, 0.95, 0];

  constructor(readonly size: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = size;
    this.canvas.height = size;
    const gl = this.canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL2 no disponible');
    this.gl = gl;
    this.prog = makeProg(gl, WORLD_VS, WORLD_FS, UNIFORMS);
    initWorldSamplers(gl, this.prog);
    gl.enable(gl.DEPTH_TEST);
    gl.vertexAttribDivisor(4, 1);
    gl.vertexAttribDivisor(5, 1);
    this.vp = mul(perspective(0.56, 1, 0.1, 40), lookAt(this.eye, this.target));
  }

  /** Proyecta un punto del mundo a píxeles del lienzo (0..size). */
  project(p: V3): [number, number, number] {
    const m = this.vp;
    const x = m[0]! * p[0] + m[4]! * p[1] + m[8]! * p[2] + m[12]!;
    const y = m[1]! * p[0] + m[5]! * p[1] + m[9]! * p[2] + m[13]!;
    const w = m[3]! * p[0] + m[7]! * p[1] + m[11]! * p[2] + m[15]!;
    return [(x / w * 0.5 + 0.5) * this.size, (1 - (y / w * 0.5 + 0.5)) * this.size, w];
  }

  private mesh(a: Float32Array): WebGLBuffer {
    let b = this.buf.get(a);
    if (!b) {
      const gl = this.gl;
      b = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
      this.buf.set(a, b);
    }
    return b;
  }

  private drawMesh(P: Prog, mesh: Float32Array, m: Mat4): void {
    const gl = this.gl;
    gl.uniformMatrix4fv(P.u.uModel!, false, m);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh(mesh));
    for (const [loc, size, off] of [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 1, 36]] as const) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 40, off);
    }
    gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 10);
  }

  draw(d: StageDraw): void {
    const gl = this.gl, P = this.prog, { f, style } = d;
    gl.viewport(0, 0, this.size, this.size);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.uVP!, false, this.vp);
    gl.uniform1f(P.u.uTime!, d.time);
    gl.uniform1f(P.u.uWind!, 0);
    gl.uniform3fv(P.u.uCam!, this.eye);
    gl.uniform3f(P.u.uFogCol!, 0, 0, 0);
    gl.uniform1f(P.u.uFogDen!, 0);
    gl.uniform1f(P.u.uFogOff!, 100);
    gl.uniform3f(P.u.uSunDir!, -0.55, 0.8, 0.7);
    gl.uniform3f(P.u.uSunCol!, 1.0, 0.94, 0.82);
    gl.uniform3f(P.u.uAmbTop!, 0.72, 0.78, 0.9);
    gl.uniform3f(P.u.uAmbBot!, 0.46, 0.4, 0.38);
    gl.uniform4fv(P.u.uL!, new Float32Array(40));
    gl.uniform3fv(P.u.uLC!, new Float32Array(30));
    gl.uniform1i(P.u.uNL!, 0);
    gl.disableVertexAttribArray(4);
    gl.disableVertexAttribArray(5);
    gl.vertexAttrib4f(4, 0, 0, 0, 0);
    gl.vertexAttrib4f(5, 1, 1, 1, 1);
    // Criatura: silueta de luz del color del elemento según `whiteout`.
    const c = hexRgb(style.palette[0]);
    gl.uniform4f(P.u.uFlash!, c[0], c[1], c[2], Math.max(0, Math.min(1, f.whiteout)));
    const rig = d.rig;
    const pose = rigPose(rig, { state: d.cheer > 0 ? 'cheer' : 'idle', k: d.cheer, time: d.time, walkT: 0, walk: 0, seed: 1 });
    const s = d.fit * f.scale * f.pulse;
    const base = mul(trs(0, f.lift + (rig.flyer ? 0.1 : 0), 0, f.yaw, s), scaleXYZ(1, f.sy, 1));
    const mats = rigMatrices(rig, base, pose);
    rig.parts.forEach((part, i) => this.drawMesh(P, part.mesh, mats[i] ?? ident()));
    // Efectos emisivos: sin silueta de luz (se ven tal cual).
    gl.uniform4f(P.u.uFlash!, 0, 0, 0, 0);
    const col = style.palette[1], hi = style.palette[0];
    const sp = d.time * f.ringSpin;
    if (f.cocoon > 0.01) {
      const h = 0.4 + 2.0 * f.cocoon, r = (0.55 + 0.45 * f.cocoon) * style.helix.r * (1 + 0.04 * Math.sin(d.time * 9));
      for (let j = 0; j < 2; j++) {
        const m = mul(translate(0, f.lift - 0.15 * f.cocoon, 0), mul(trs(0, 0, 0, sp * (j ? -0.8 : 1) + j, 1), scaleXYZ(r * (j ? 0.78 : 1), h * (j ? 0.9 : 1), r * (j ? 0.78 : 1))));
        this.drawMesh(P, helixMesh(j ? hi : col, style.helix.turns, style.helix.strands), m);
      }
    }
    for (let i = 0; i < style.rings; i++) {
      const u = style.rings === 1 ? 0 : i / (style.rings - 1);
      const y = (0.04 + (0.2 + u * 1.5) * f.ringY) * (1 - 0.2 * f.ringBurst);
      const r = (0.9 - 0.25 * u * f.ringY) * (1 + 2.2 * f.ringBurst) * (0.6 + 0.4 * Math.min(1, f.dim + f.ringY));
      if (f.ringBurst > 0.97 && f.phase !== 'reveal') continue;
      if (f.phase === 'reveal') continue;
      const m = mul(translate(0, y + f.lift * 0.5, 0), mul(trs(0, 0, 0, sp * (i % 2 ? -1 : 1) * 0.9 + i, 1), scaleXYZ(r, 1, r)));
      this.drawMesh(P, runeRingMesh(i % 2 ? hi : col), m);
    }
  }

  destroy(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
