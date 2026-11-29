/**
 * Captura de bestias en 3D (v0.21.1) — piezas PURAS de la secuencia: estilos por clase / tipo / rareza,
 * línea de tiempo, trayectorias, mallas de la runa (orbe, red de hilos, runa tallada), esquirlas y
 * generadores de destellos (espiral de absorción, anillo de runas, confeti). Sin DOM ni WebGL:
 * el director (`ui/captureScene.ts`) las combina y `Battle3D` dibuja `props` y `sprites`.
 */
import type { PetType } from '@/data/schema';
import { hexRgb, MeshBuilder, mix, shade, type RGB } from './mesh';
import { emissive, torus } from './models';
import type { Light } from './terrain';
import { ident, mul, rotX, rotZ, scaleXYZ, translate, type Mat4 } from './mat';

export type CaptureMode = 'completa' | 'corta' | 'sin';
export type OrbKind = 'runa' | 'orbe' | 'red';
export type Rarity = 'comun' | 'raro' | 'epico';
export type Sprite8 = [number, number, number, number, number, number, number, number];

/** Pieza 3D suelta que añade la secuencia al fotograma (runa, esquirlas, anillos). */
export interface PropDraw { mesh: Float32Array; m: Mat4 }

// ------------------------------------------------------------------ estilos
/** Paleta por tipo: [núcleo claro, medio, oscuro]. */
export const TYPE_PALETTE: Record<PetType, [string, string, string]> = {
  fuego: ['#fff0a0', '#ff8a30', '#c02a10'],
  agua: ['#e0fbff', '#3aa0ff', '#1a50b0'],
  planta: ['#f0ffb0', '#58c850', '#1f7a30'],
  hielo: ['#ffffff', '#9edcff', '#4a90c8'],
  rayo: ['#ffffff', '#fff060', '#c0a000'],
  sombra: ['#e8c8ff', '#9040d8', '#3a1060'],
  luz: ['#ffffff', '#ffe58a', '#e0a830'],
  tierra: ['#f0dca8', '#b08850', '#6a4a2a'],
};

/** Color de las luces de tensión según la rareza. */
export const RARITY_LIGHT: Record<Rarity, string> = { comun: '#cfe0ff', raro: '#5ad0ff', epico: '#ffb838' };
export const SHINY_LIGHT = '#fff2a0';

/** Rasgos de la absorción por tipo (cómo se mueve la silueta al disolverse en luz). */
export interface AbsorbTraits {
  /** Vueltas de la espiral, ruido lateral, ascenso previo, tamaño de las motas y cantidad relativa. */
  turns: number; jitter: number; rise: number; size: number; amount: number;
  /** Curva: >1 acelera al final (rayo), <1 lenta al final. */
  pow: number;
}
export const ABSORB: Record<PetType, AbsorbTraits> = {
  fuego: { turns: 1.4, jitter: 0.05, rise: 0.7, size: 0.2, amount: 1, pow: 1.1 },
  agua: { turns: 2.4, jitter: 0.02, rise: 0.1, size: 0.17, amount: 1, pow: 1 },
  planta: { turns: 1.1, jitter: 0.08, rise: 0.35, size: 0.19, amount: 0.9, pow: 0.9 },
  hielo: { turns: 1.8, jitter: 0.01, rise: 0.2, size: 0.12, amount: 1.1, pow: 1.2 },
  rayo: { turns: 0.4, jitter: 0.22, rise: 0, size: 0.13, amount: 1.1, pow: 2.2 },
  sombra: { turns: 2, jitter: 0.06, rise: -0.15, size: 0.26, amount: 0.8, pow: 0.8 },
  luz: { turns: 0.6, jitter: 0.02, rise: 0.5, size: 0.16, amount: 1.2, pow: 1.4 },
  tierra: { turns: 1, jitter: 0.04, rise: -0.3, size: 0.2, amount: 0.9, pow: 0.7 },
};

export interface CaptureStyle {
  kind: OrbKind;
  type: PetType;
  palette: [string, string, string];
  /** Color de las luces de tensión. */
  light: string;
  rarity: Rarity;
  shiny: boolean;
  /** Espectáculo 0..3 (común, rara, épica, brillante/épica). */
  spect: number;
  absorb: AbsorbTraits;
}

/** Forma de la runa según la clase del jugador. */
export function orbKindOf(classId: string): OrbKind {
  switch (classId) {
    case 'mago': case 'clerigo': case 'bardo': return 'orbe';
    case 'druida': case 'explorador': case 'picaro': return 'red';
    default: return 'runa';
  }
}

export function captureStyle(classId: string, type: PetType, rarity: Rarity, shiny: boolean): CaptureStyle {
  const base = rarity === 'comun' ? 0 : rarity === 'raro' ? 1 : 2;
  return {
    kind: orbKindOf(classId), type, palette: TYPE_PALETTE[type], light: shiny ? SHINY_LIGHT : RARITY_LIGHT[rarity], rarity, shiny,
    spect: Math.min(3, base + (shiny ? 1 : 0)), absorb: ABSORB[type],
  };
}

// ------------------------------------------------------------ línea de tiempo
export interface Timeline {
  prep: number; throwT: number; absorb: number; drop: number;
  /** Duración de cada sacudida y pausa entre ellas. */
  shake: number; gap: number;
  result: number;
  /** Duración total estimada (s, a velocidad normal). */
  total: number;
}

/** Duraciones de cada fase (s). `result` ≥ 1,5 s en cualquier modo animado (el resultado debe leerse). `corta` recorta preparación y absorción; `sin` no anima. */
export function captureTimeline(shakes: number, mode: CaptureMode): Timeline {
  const full = mode === 'completa';
  const t = full
    ? { prep: 0.25, throwT: 0.4, absorb: 0.5, drop: 0.25, shake: 0.3, gap: 0.08, result: 1.6 }
    : mode === 'corta'
      ? { prep: 0.05, throwT: 0.25, absorb: 0.2, drop: 0.15, shake: 0.2, gap: 0.05, result: 1.5 }
      : { prep: 0, throwT: 0, absorb: 0, drop: 0, shake: 0, gap: 0, result: 0 };
  const n = Math.max(1, Math.min(3, shakes));
  return { ...t, total: mode === 'sin' ? 0 : t.prep + t.throwT + t.absorb + t.drop + n * (t.shake + t.gap) + t.result };
}

// -------------------------------------------------------------- trayectorias
export type V3 = [number, number, number];
const lerp3 = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const clamp01 = (k: number): number => Math.max(0, Math.min(1, k));
export const easeOut = (k: number): number => 1 - (1 - k) * (1 - k);
export const easeInOut = (k: number): number => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k));

/** Vuelo en arco de la runa: sube, gira y cae sobre el objetivo. */
export function orbArc(k: number, from: V3, to: V3, height: number): V3 {
  const kk = clamp01(k);
  const p = lerp3(from, to, easeInOut(kk) * 0.35 + kk * 0.65);
  return [p[0], p[1] + Math.sin(kk * Math.PI) * height, p[2]];
}

/** Rebote al caer al suelo: devuelve la altura sobre `groundY` (0..1 del recorrido). */
export function dropHeight(k: number, h0: number, groundY: number): number {
  const kk = clamp01(k);
  if (kk < 0.62) { const u = kk / 0.62; return groundY + (h0 - groundY) * (1 - u * u); }
  const u = (kk - 0.62) / 0.38;
  return groundY + Math.sin(u * Math.PI) * 0.09 * (1 - u * 0.5);
}

/** Cabeceo de una sacudida (rad): oscila y se amortigua. `k` 0..1. */
export function shakeRoll(k: number, strength = 1): number {
  const kk = clamp01(k);
  return Math.sin(kk * Math.PI * 2.6) * (1 - kk) * 0.62 * strength;
}

/** Brillo pulsante de la runa: crece con cada sacudida (`shakeIdx` 0..2 de 3). */
export function pulseGlow(shakeIdx: number, total: number, k: number): number {
  const base = 0.3 + 0.5 * ((shakeIdx + clamp01(k)) / Math.max(1, total));
  return base * (0.75 + 0.25 * Math.sin(k * Math.PI));
}

/** Posición de una mota en la espiral hacia el destino. `i`/`n` reparte la fase; devuelve null fuera de su vida. */
export function spiralMote(
  k: number, i: number, from: V3, to: V3, tr: AbsorbTraits, seed: number,
): { p: V3; size: number; alpha: number } | null {
  // Cada mota empieza en un instante distinto del tiempo global.
  const start = ((i * 0.6180339 + seed) % 1) * 0.55;
  const u = (k - start) / 0.45;
  if (u <= 0 || u >= 1) return null;
  const e = Math.pow(u, tr.pow);
  const dx = to[0] - from[0], dz = to[2] - from[2];
  const L = Math.hypot(dx, dz) || 1;
  const nx = -dz / L, nz = dx / L;
  const ang = (i * 2.399963 + u * tr.turns * Math.PI * 2);
  const rad = (1 - e) * (0.32 + 0.12 * ((i * 7) % 5) / 4);
  const jx = Math.sin(i * 12.9898 + u * 40) * tr.jitter * (1 - e);
  const lat = Math.cos(ang) * rad + jx;
  const up = Math.sin(ang) * rad * 0.8 + tr.rise * Math.sin(u * Math.PI) * 0.55;
  const p = lerp3(from, to, e);
  return { p: [p[0] + nx * lat, p[1] + up, p[2] + nz * lat], size: tr.size * (1 - 0.55 * u), alpha: 0.95 * Math.min(1, u * 6) };
}

/** Punto de un anillo de runas que se expande sobre el suelo. */
export function runeRingPoint(i: number, n: number, k: number, radius: number, spin: number): V3 {
  const a = (i / n) * Math.PI * 2 + spin * k;
  const r = radius * easeOut(clamp01(k));
  return [Math.cos(a) * r, 0.05, Math.sin(a) * r * 0.62];
}

/** Estrellas del confeti: parámetros deterministas (gravedad, color, rapidez). */
export function confetti(i: number, n: number): { a: number; speed: number; up: number; hue: number } {
  const h = (s: number): number => { const v = Math.sin((i + 1) * 91.7 + s * 17.3) * 43758.5453; return v - Math.floor(v); };
  return { a: (i / n) * Math.PI * 2 + h(1) * 0.4, speed: 1.2 + h(2) * 2.2, up: 1.2 + h(3) * 2.2, hue: h(4) };
}

// ------------------------------------------------------------------- mallas
const R = 0.21;
const cache = new Map<string, Float32Array>();
const C = (h: string): RGB => hexRgb(h);

function hemi(m: MeshBuilder, col: RGB, top: boolean, r: number): void {
  // Perfil ascendente (de abajo arriba) para que las normales salgan hacia fuera.
  const prof: Array<[number, number]> = [];
  const N = 7;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * (Math.PI / 2);
    prof.push(top ? [r * Math.cos(a), r * Math.sin(a)] : [r * Math.sin(a), -r * Math.cos(a)]);
  }
  m.lathe(0, 0, prof, col, { seg: 16, lo: 0.7, hi: 1.12 });
}

/** Círculo máximo de hilos luminosos (la «red» del druida / explorador / pícaro). */
function threadCircle(m: MeshBuilder, axis: 0 | 1 | 2, col: RGB, r: number, th = 0.008): void {
  const N = 20;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
    const p = (a: number): V3 => (axis === 0 ? [0, Math.cos(a) * r, Math.sin(a) * r] : axis === 1 ? [Math.cos(a) * r, 0, Math.sin(a) * r] : [Math.cos(a) * r, Math.sin(a) * r, 0]);
    const A = p(a0), B = p(a1);
    m.limb(A[0], A[1], A[2], B[0], B[1], B[2], th, th, col, { seg: 4 });
  }
}

export interface OrbMeshes { top: Float32Array; bottom: Float32Array; trim: Float32Array }

/** Runa de vínculo en tres piezas: tapa, base y adornos luminosos (el brillo va aparte, en sprites). */
export function orbMeshes(style: CaptureStyle): OrbMeshes {
  const key = `orb|${style.kind}|${style.type}|${style.shiny ? 1 : 0}`;
  const g = (s: string): Float32Array | undefined => cache.get(`${key}|${s}`);
  const t0 = g('top');
  if (t0) return { top: t0, bottom: g('bottom')!, trim: g('trim')! };
  const [core, midc, dark] = style.palette.map(C) as [RGB, RGB, RGB];
  const shell: RGB = style.kind === 'orbe' ? mix(midc, core, 0.35) : style.kind === 'runa' ? mix([0.22, 0.2, 0.3], dark, 0.35) : mix([0.16, 0.15, 0.22], dark, 0.3);
  const top = new MeshBuilder(), bot = new MeshBuilder(), trim = new MeshBuilder();
  hemi(top, shell, true, R);
  hemi(bot, shade(shell, 0.85), false, R);
  if (style.kind === 'orbe') { emissive(top, 0); emissive(bot, 0); }
  // Banda del ecuador (todas las formas).
  const band = style.kind === 'orbe' ? dark : core;
  torus(trim, 0, 0, 0, R * 1.0, 0.022, band, 20);
  emissive(trim, 0);
  const n0 = trim.v.length / 10;
  if (style.kind === 'runa') {
    // Glifos tallados: seis marquitas luminosas en la tapa.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, cr = 0.62, cy = Math.sqrt(1 - cr * cr);
      trim.rbox(Math.cos(a) * R * cr * 1.02, R * cy * 0.9, Math.sin(a) * R * cr * 1.02, 0.035, 0.055, 0.012, midc, { r: 0.004 });
    }
    torus(trim, 0, R * 0.62, 0, R * 0.68, 0.01, core, 16);
  } else if (style.kind === 'red') {
    threadCircle(trim, 0, core, R * 1.04);
    threadCircle(trim, 2, midc, R * 1.04);
    threadCircle(trim, 1, core, R * 1.04, 0.006);
  } else {
    // Orbe: engarce con dos facetas brillantes.
    trim.ball(0, R * 0.3, R * 0.7, 0.04, 0.05, 0.03, core, { seg: 6, ring: 4 });
  }
  emissive(trim, n0);
  cache.set(`${key}|top`, top.toArray());
  cache.set(`${key}|bottom`, bot.toArray());
  cache.set(`${key}|trim`, trim.toArray());
  return { top: g('top')!, bottom: g('bottom')!, trim: g('trim')! };
}

/** Esquirlas de la runa rota (varias formas, mismo material). */
export function shardMesh(style: CaptureStyle, variant: number): Float32Array {
  const key = `shard|${style.kind}|${style.type}|${variant % 3}`;
  let a = cache.get(key);
  if (!a) {
    const m = new MeshBuilder();
    const col = mix(C(style.palette[2]), [0.2, 0.18, 0.26], 0.4);
    const v = variant % 3;
    m.rbox(0, 0, 0, 0.07 + v * 0.02, 0.035, 0.05 + (2 - v) * 0.015, col, { r: 0.008 });
    const n = m.v.length / 10;
    m.rbox(0.02, 0.03, 0, 0.04, 0.012, 0.03, C(style.palette[0]), { r: 0.004 });
    emissive(m, n);
    a = m.toArray();
    cache.set(key, a);
  }
  return a;
}

/** Anillo de runas sobre el suelo (toro fino + marcas), emisivo. */
export function runeRingMesh(color: string): Float32Array {
  const key = `rr|${color}`;
  let a = cache.get(key);
  if (!a) {
    const m = new MeshBuilder();
    const c = C(color);
    torus(m, 0, 0.04, 0, 1, 0.014, c, 32);
    torus(m, 0, 0.04, 0, 0.82, 0.007, c, 28);
    for (let i = 0; i < 12; i++) {
      const an = (i / 12) * Math.PI * 2;
      m.rbox(Math.cos(an) * 0.91, 0.03, Math.sin(an) * 0.91, 0.05, 0.02, 0.1, c, { r: 0.004 });
    }
    emissive(m, 0);
    a = m.toArray();
    cache.set(key, a);
  }
  return a;
}

// ---------------------------------------------------------------- matrices
/** Matriz de la runa: posición, cabeceo (roll sobre Z), giro sobre Y y escala. */
export function orbMatrix(x: number, y: number, z: number, roll: number, spin: number, scale: number): Mat4 {
  let m = translate(x, y, z);
  if (roll) m = mul(m, rotZ(roll));
  if (spin) m = mul(m, mulRotY(spin));
  return scale === 1 ? m : mul(m, scaleXYZ(scale, scale, scale));
}
function mulRotY(a: number): Mat4 {
  const c = Math.cos(a), s = Math.sin(a), m = ident();
  m[0] = c; m[2] = -s; m[8] = s; m[10] = c;
  return m;
}
/** Tapa que se abre: gira sobre una bisagra en el borde trasero. */
export function lidMatrix(base: Mat4, open: number): Mat4 {
  if (open <= 0) return base;
  const hinge = translate(-R, 0, 0);
  const back = translate(R, 0, 0);
  return mul(base, mul(back, mul(rotZ(open * 1.7), hinge)));
}
export { rotX };

// -------------------------------------------------------------------- luces
/** Luz puntual de tensión (el color de la rareza) en la posición de la runa. */
export function tensionLight(x: number, y: number, z: number, color: string, power: number): Light {
  const c = hexRgb(color);
  return { x, y: y + 0.3, z, r: c[0] * power, g: c[1] * power, b: c[2] * power, rad: 3.2 + power * 1.4 };
}
