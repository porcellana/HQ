/**
 * Props 3D de la pasada v0.33.0 (puro): detalle del suelo (hojas, brotes, helechos, tocones, espadañas),
 * vegetación de bioma (árbol muerto/nevado, pino con nieve, arbusto florido) y arquitectura de aldea
 * (toldos, banderines, jardineras, carros, cajas, carteles de oficio, almenas, barco, columnas, raíces).
 * Todas las mallas tienen pocos polígonos y normales por vértice (MeshBuilder).
 */
import { MeshBuilder, STRIDE, hexRgb, shade } from './mesh';

const c = hexRgb;
const WOOD = c('#b0804c'), WOODD = c('#7a5636'), IRON = c('#4a4d58');

/** Viento por altura (0 abajo, amt arriba). */
function sway(m: MeshBuilder, y0: number, y1: number, amt: number): MeshBuilder {
  for (let i = 0; i < m.v.length; i += STRIDE) m.v[i + 9] = Math.max(0, Math.min(1, (m.v[i + 1]! - y0) / (y1 - y0))) * amt;
  return m;
}

/** Colores de oficio de los toldos. */
export const AWNING_COLS = ['#c8483c', '#3f78b8', '#d8a43a', '#4a9a58', '#8a56a8'] as const;

function awning(col: string): MeshBuilder {
  const m = new MeshBuilder();
  // Mostrador, postes y toldo a franjas con borde festoneado.
  m.rbox(0, 0, 0.1, 0.96, 0.5, 0.5, WOOD, { r: 0.04 });
  m.rbox(0, 0.48, 0.1, 1.02, 0.06, 0.56, WOODD, { r: 0.02 });
  for (const sx of [-0.46, 0.46]) m.limb(sx, 0, -0.18, sx, 1.1, -0.18, 0.035, 0.03, WOODD, { seg: 5 });
  for (let i = 0; i < 6; i++) {
    const x0 = -0.5 + i / 6, x1 = x0 + 1 / 6;
    const cc = i % 2 ? c('#f4ecd8') : c(col);
    m.quad([x0, 1.12, -0.2], [x0, 0.98, 0.42], [x1, 0.98, 0.42], [x1, 1.12, -0.2], cc, [0.5, 0.2, 0.2, 0.5]);
    m.ball((x0 + x1) / 2, 0.97, 0.42, 0.075, 0.05, 0.03, cc, { seg: 5, ring: 3, sway: 0.4 });
  }
  // Mercancía: cestas con frutas.
  m.ball(-0.25, 0.58, 0.1, 0.13, 0.08, 0.13, c('#d8a050'), { seg: 6, ring: 4 });
  m.ball(-0.28, 0.66, 0.1, 0.05, 0.05, 0.05, c('#d8483c'), { seg: 5, ring: 3 });
  m.ball(-0.2, 0.66, 0.12, 0.05, 0.05, 0.05, c('#e8b83c'), { seg: 5, ring: 3 });
  m.ball(0.22, 0.6, 0.1, 0.12, 0.06, 0.12, c('#8a6a3a'), { seg: 6, ring: 4 });
  m.ball(0.22, 0.66, 0.1, 0.06, 0.05, 0.06, c('#6aa84a'), { seg: 5, ring: 3 });
  return m;
}

/** Cartel colgante con símbolo de oficio: 0 tienda (moneda), 1 posada (jarra), 2 herrería (yunque). */
function tradeSign(kind: number): MeshBuilder {
  const m = new MeshBuilder();
  m.limb(0, 0, 0, 0, 1.28, 0, 0.045, 0.04, WOODD, { seg: 6 });
  m.rbox(0.2, 1.1, 0, 0.42, 0.04, 0.05, WOODD, { r: 0.015 });
  m.rbox(0.38, 0.72, 0, 0.4, 0.38, 0.05, WOOD, { r: 0.04 });
  for (const sx of [0.22, 0.52]) m.limb(sx, 1.1, 0, sx, 1.08, 0, 0.008, 0.008, IRON, { seg: 4 });
  if (kind === 0) {
    m.ball(0.38, 0.72, 0.04, 0.095, 0.095, 0.015, c('#f2c040'), { seg: 9, ring: 5 });
  } else if (kind === 1) {
    m.rbox(0.35, 0.72, 0.05, 0.12, 0.17, 0.03, c('#c89040'), { r: 0.02 });
    m.rbox(0.35, 0.88, 0.05, 0.13, 0.04, 0.035, c('#f4ecd8'), { r: 0.015 });
    m.ball(0.45, 0.8, 0.05, 0.03, 0.045, 0.01, c('#c89040'), { seg: 6, ring: 4 });
  } else {
    m.rbox(0.38, 0.8, 0.05, 0.2, 0.05, 0.03, c('#3a3c46'), { r: 0.015 });
    m.rbox(0.38, 0.72, 0.05, 0.07, 0.09, 0.03, c('#3a3c46'), { r: 0.01 });
    m.rbox(0.38, 0.69, 0.05, 0.15, 0.03, 0.03, c('#3a3c46'), { r: 0.01 });
  }
  return sway(m, 0.6, 1.2, 0.18);
}

function banner(col: string): MeshBuilder {
  const m = new MeshBuilder();
  m.limb(0, 0, 0, 0, 1.5, 0, 0.03, 0.022, WOODD, { seg: 5 });
  m.ball(0, 1.52, 0, 0.04, 0.04, 0.04, c('#f2c040'), { seg: 5, ring: 4 });
  const pts = [[0.02, 1.42, 0], [0.22, 1.38, 0.02], [0.44, 1.36, 0.0], [0.62, 1.35, 0.03]];
  m.ribbon(pts, [0.13, 0.12, 0.09, 0.0], [0, 1, 0], c(col), { colTip: shade(c(col), 1.2), sway: 1 });
  return m;
}

/** Cuerda de banderines triangulares (un tramo de una casilla, de poste a poste). */
function bunting(): MeshBuilder {
  const m = new MeshBuilder();
  const cols = ['#c8483c', '#f2c040', '#3f78b8', '#e8e0cc', '#4a9a58'];
  for (let i = 0; i < 5; i++) {
    const x = -0.4 + i * 0.2, y = 1.55 - Math.sin(((i + 0.5) / 5) * Math.PI) * -0.0 - 0.06 * Math.sin((i / 4) * Math.PI);
    m.tri([x - 0.07, y, 0], [x + 0.07, y, 0], [x, y - 0.17, 0], c(cols[i]!), 0.5, 0.5, 1);
    m.tri([x + 0.07, y, 0], [x - 0.07, y, 0], [x, y - 0.17, 0], c(cols[i]!), 0.5, 0.5, 1);
  }
  m.limb(-0.5, 1.56, 0, 0.5, 1.56, 0, 0.008, 0.008, c('#6a5a46'), { seg: 4 });
  return sway(m, 1.3, 1.6, 0.35);
}

function planter(): MeshBuilder {
  const m = new MeshBuilder();
  m.rbox(0, 0, 0, 0.62, 0.2, 0.2, WOODD, { r: 0.03 });
  for (let i = 0; i < 4; i++) {
    const x = -0.22 + i * 0.147;
    m.ball(x, 0.24, 0, 0.09, 0.07, 0.08, c('#58a048'), { seg: 6, ring: 4, sway: 0.5 });
    m.ball(x + 0.02, 0.33, 0, 0.045, 0.035, 0.045, c(['#f27a9a', '#f6e45a', '#ffffff', '#f2884a'][i]!), { seg: 5, ring: 3, sway: 0.7 });
  }
  return m;
}

function crate(): MeshBuilder {
  const m = new MeshBuilder();
  m.rbox(0, 0, 0, 0.42, 0.34, 0.42, c('#a8794a'), { r: 0.03 });
  m.rbox(0, 0.3, 0, 0.46, 0.04, 0.46, WOODD, { r: 0.015 });
  m.rbox(0.28, 0, 0.1, 0.3, 0.26, 0.3, c('#98693c'), { r: 0.03 });
  m.rbox(0.08, 0.34, -0.02, 0.24, 0.2, 0.24, c('#b88a58'), { r: 0.03 });
  return m;
}

function cart(): MeshBuilder {
  const m = new MeshBuilder();
  m.rbox(0, 0.28, 0, 0.9, 0.12, 0.54, WOOD, { r: 0.03 });
  for (const s of [-1, 1]) m.rbox(0, 0.38, s * 0.26, 0.9, 0.2, 0.04, WOODD, { r: 0.02 });
  m.rbox(-0.43, 0.38, 0, 0.04, 0.2, 0.5, WOODD, { r: 0.02 });
  for (const s of [-1, 1]) {
    m.lathe(0.05, s * 0.32, [[0, 0], [0.16, 0.0], [0.16, 0.05], [0, 0.05]], WOODD, { seg: 10, rot: 0 });
    m.limb(0.05, 0.19, s * 0.31, 0.05, 0.19, s * 0.34, 0.17, 0.17, c('#6a4a2c'), { seg: 10 });
  }
  m.limb(0.45, 0.3, 0, 0.95, 0.15, 0, 0.025, 0.025, WOODD, { seg: 5 });
  m.ball(0.1, 0.46, 0.0, 0.26, 0.12, 0.2, c('#d8c070'), { seg: 7, ring: 4, wob: 0.1, seed: 4 });
  return m;
}

function leaf(): MeshBuilder {
  const m = new MeshBuilder();
  m.tri([-0.05, 0, -0.03], [0.05, 0, -0.03], [0, 0, 0.07], c('#ffffff'), 0, 0, 0, c('#ffffff'), c('#e8e8e8'), c('#ffffff'));
  m.tri([0.05, 0, 0.03], [-0.05, 0, 0.03], [0, 0, -0.07], c('#ffffff'));
  return m;
}

function sprout(): MeshBuilder {
  const m = new MeshBuilder();
  m.limb(0, 0, 0, 0.01, 0.16, 0, 0.012, 0.008, c('#6a9a40'), { seg: 4, sway: 0.4 });
  for (const s of [-1, 1]) m.ball(s * 0.04, 0.17, 0, 0.05, 0.015, 0.03, c('#7ac04e'), { seg: 5, ring: 3, sway: 0.8 });
  m.ball(0, 0.2, 0, 0.03, 0.03, 0.03, c('#9ad862'), { seg: 4, ring: 3, sway: 0.8 });
  return m;
}

function fern(): MeshBuilder {
  const m = new MeshBuilder();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3, dx = Math.cos(a), dz = Math.sin(a);
    const pts: number[][] = [];
    const wd: number[] = [];
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      pts.push([dx * t * 0.34, 0.03 + Math.sin(t * 2.0) * 0.2 - t * t * 0.07, dz * t * 0.34]);
      wd.push(0.055 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.1)) + 0.004);
    }
    m.ribbon(pts, wd, [0, 1, 0], c('#3f8a3c'), { colTip: c('#7ac050'), sway: 1 });
  }
  return m;
}

function stump(): MeshBuilder {
  const m = new MeshBuilder();
  m.lathe(0, 0, [[0, -0.02], [0.2, 0], [0.15, 0.06], [0.125, 0.2], [0.13, 0.26, true], [0.1, 0.265], [0, 0.265]], c('#7a5636'), { seg: 8 });
  m.lathe(0, 0, [[0, 0.268], [0.1, 0.266], [0.115, 0.262]], c('#d8b480'), { seg: 8, topCol: c('#d8b480') });
  m.ball(0.06, 0.24, 0.07, 0.07, 0.03, 0.06, c('#4a7a3a'), { seg: 5, ring: 3, wob: 0.1, seed: 2 });
  m.ball(0.18, 0.04, 0.0, 0.05, 0.05, 0.1, c('#6a4a2c'), { seg: 5, ring: 3 });
  m.ball(-0.12, 0.04, -0.14, 0.1, 0.045, 0.05, c('#6a4a2c'), { seg: 5, ring: 3 });
  return m;
}

function cattail(): MeshBuilder {
  const m = new MeshBuilder();
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.07, hh = 0.62 + i * 0.1;
    m.ribbon([[x, 0, 0], [x + 0.02, hh * 0.6, 0.02], [x + 0.04, hh, 0.04]], [0.016, 0.012, 0.002], [0, 0, 1], c('#6f9a4a'), { sway: 1 });
    m.limb(x + 0.04, hh - 0.04, 0.04, x + 0.04, hh + 0.1, 0.04, 0.026, 0.022, c('#6a4026'), { seg: 5, sway: 1 });
  }
  return m;
}

function flowersLite(): MeshBuilder {
  const m = new MeshBuilder();
  [['#f6e45a', 0.2, 0.2], ['#f27a9a', 0.75, 0.35], ['#ffffff', 0.4, 0.75]].forEach(([col, x, z], k) => {
    const px = (x as number) - 0.5, pz = (z as number) - 0.5, hh = 0.2 + (k % 2) * 0.05;
    m.limb(px, 0, pz, px + 0.01, hh, pz, 0.011, 0.009, c('#58a048'), { seg: 3, sway: 0.5 });
    m.ball(px, hh + 0.01, pz, 0.05, 0.03, 0.05, c(col as string), { seg: 5, ring: 3, sway: 0.6 });
    m.ball(px, hh + 0.03, pz, 0.022, 0.015, 0.022, c('#f2c040'), { seg: 4, ring: 3, sway: 0.6 });
  });
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1;
    m.ribbon([[Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04], [Math.cos(a) * 0.1, 0.13, Math.sin(a) * 0.1], [Math.cos(a) * 0.16, 0.22, Math.sin(a) * 0.16]], [0.02, 0.015, 0.003], [-Math.sin(a), 0, Math.cos(a)], c('#6fae4a'), { colTip: c('#a8d870'), sway: 1 });
  }
  return m;
}

function deadSnow(): MeshBuilder {
  const m = new MeshBuilder();
  const b = c('#5e4f3c'), w = c('#f2f6fc');
  m.limb(0, 0, 0, 0.03, 1.05, 0, 0.12, 0.05, c('#6a5a46'), { seg: 7 });
  m.limb(0.02, 0.62, 0, 0.44, 1.02, 0.02, 0.05, 0.02, b, { seg: 6 });
  m.limb(0.0, 0.8, 0, -0.34, 1.14, 0.1, 0.04, 0.015, b, { seg: 6 });
  m.ball(0.22, 0.83, 0.01, 0.2, 0.035, 0.05, w, { seg: 7, ring: 3, lo: 1, hi: 1.08 });
  m.ball(-0.16, 0.97, 0.05, 0.16, 0.03, 0.045, w, { seg: 7, ring: 3, lo: 1, hi: 1.08 });
  m.ball(0.02, 1.07, 0, 0.1, 0.03, 0.1, w, { seg: 7, ring: 3, lo: 1, hi: 1.08 });
  m.ball(0, 0.04, 0, 0.26, 0.07, 0.26, w, { seg: 8, ring: 3, lo: 1, hi: 1.08 });
  return m;
}

function boat(): MeshBuilder {
  const m = new MeshBuilder();
  const h = c('#8a5c34'), hi = c('#b88650');
  m.ball(0, 0.1, 0, 0.62, 0.17, 0.26, h, { seg: 10, ring: 5, lo: 0.7, hi: 1.05 });
  m.ball(0, 0.2, 0, 0.55, 0.06, 0.2, hi, { seg: 10, ring: 3, lo: 1, hi: 1.12 });
  m.rbox(-0.1, 0.18, 0, 0.06, 0.07, 0.4, hi, { r: 0.02 });
  m.rbox(0.2, 0.18, 0, 0.06, 0.07, 0.4, hi, { r: 0.02 });
  m.limb(0, 0.2, 0, 0.0, 1.05, 0, 0.025, 0.02, WOODD, { seg: 5 });
  m.ribbon([[0.02, 0.98, 0], [0.02, 0.62, 0], [0.34, 0.4, 0]], [0.3, 0.32, 0.08], [0, 0, 1], c('#f4ecd8'), { colTip: c('#ece0c8'), sway: 1 });
  return m;
}

function column(broken: boolean): MeshBuilder {
  const m = new MeshBuilder();
  const s = c('#b9b4aa');
  m.rbox(0, 0, 0, 0.5, 0.1, 0.5, shade(s, 0.92), { r: 0.03 });
  m.lathe(0, 0, [[0.17, 0.1], [0.15, 0.2], [0.14, broken ? 0.55 : 1.3]], s, { seg: 10 });
  if (broken) {
    m.ball(0, 0.58, 0, 0.15, 0.06, 0.15, shade(s, 0.85), { seg: 7, ring: 3, wob: 0.2, seed: 3 });
    m.ball(0.36, 0.08, 0.2, 0.15, 0.08, 0.1, shade(s, 0.95), { seg: 6, ring: 4, wob: 0.12, seed: 6 });
    m.ball(0.05, 0.2, 0.04, 0.1, 0.05, 0.1, c('#4a7a3a'), { seg: 5, ring: 3, wob: 0.1, seed: 2 });
  } else {
    m.rbox(0, 1.28, 0, 0.44, 0.1, 0.44, shade(s, 1.05), { r: 0.03 });
    m.ball(0.0, 0.6, 0.12, 0.1, 0.06, 0.04, c('#5a8a44'), { seg: 5, ring: 3, wob: 0.1, seed: 2 });
  }
  return m;
}

function merlons(): MeshBuilder {
  const m = new MeshBuilder();
  for (const x of [-0.36, 0, 0.36]) m.rbox(x, 0, 0, 0.22, 0.24, 0.26, c('#a09da8'), { r: 0.035 });
  return m;
}

function rootsHang(): MeshBuilder {
  const m = new MeshBuilder();
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.09, L = 0.35 + (i % 3) * 0.22;
    m.ribbon([[x, 0, 0], [x + 0.04, -L * 0.5, 0.03], [x - 0.02, -L, 0.0]], [0.035, 0.022, 0.004], [0, 0, 1], c('#6a4a2c'), { colTip: c('#8a6a42'), sway: 0.6 });
  }
  m.ball(0, 0.01, 0, 0.16, 0.03, 0.08, c('#5a4026'), { seg: 6, ring: 3 });
  return m;
}

function mossRock(seed: number): MeshBuilder {
  const m = new MeshBuilder();
  const o = { wob: 0.18, seg: 9, ring: 5, lo: 0.66, hi: 1.12 };
  m.ball(0, 0.2, 0, 0.5, 0.34, 0.44, c('#8a8a90'), { ...o, seed });
  m.ball(0.3, 0.1, 0.16, 0.24, 0.17, 0.22, c('#76767e'), { ...o, seed: seed + 2, seg: 7 });
  m.ball(-0.05, 0.4, 0.0, 0.34, 0.1, 0.3, c('#5a8a42'), { wob: 0.22, seg: 7, ring: 3, seed: seed + 5, lo: 0.9, hi: 1.12 });
  m.ball(-0.28, 0.24, 0.2, 0.09, 0.06, 0.09, c('#d8a840'), { seg: 5, ring: 3, wob: 0.2, seed: seed + 6 });
  return m;
}

function boulderSnow(): MeshBuilder {
  const m = new MeshBuilder();
  m.ball(0, 0.2, 0, 0.5, 0.34, 0.44, c('#8e8c9a'), { wob: 0.16, seed: 4, seg: 9, ring: 5 });
  m.ball(0, 0.42, 0, 0.4, 0.1, 0.34, c('#f2f6fc'), { wob: 0.15, seed: 9, seg: 8, ring: 3, lo: 1, hi: 1.1 });
  return m;
}

function dune(): MeshBuilder {
  const m = new MeshBuilder();
  m.ball(0, 0.0, 0, 0.7, 0.2, 0.5, c('#e6cd8c'), { seg: 8, ring: 4, lo: 0.9, hi: 1.08, wob: 0.05 });
  m.ball(0.3, 0.0, 0.1, 0.4, 0.12, 0.3, c('#d8bc78'), { seg: 7, ring: 3, lo: 0.9, hi: 1.08 });
  return m;
}

function sandRock(): MeshBuilder {
  const m = new MeshBuilder();
  m.ball(0, 0.3, 0, 0.28, 0.4, 0.26, c('#b98e60'), { wob: 0.18, seed: 5, seg: 8, ring: 6, lo: 0.7, hi: 1.1 });
  m.ball(0, 0.58, 0, 0.4, 0.12, 0.36, c('#c89a68'), { wob: 0.2, seed: 7, seg: 8, ring: 4, lo: 0.75, hi: 1.1 });
  m.ball(0.36, 0.08, 0.1, 0.2, 0.1, 0.18, c('#a97e54'), { wob: 0.14, seed: 3, seg: 6, ring: 3 });
  return m;
}

function bubbles(): MeshBuilder {
  const m = new MeshBuilder();
  m.ball(0, 0.0, 0, 0.1, 0.04, 0.1, c('#7a8a58'), { seg: 6, ring: 3, lo: 1, hi: 1.1 });
  m.ball(0.13, 0.0, 0.04, 0.06, 0.03, 0.06, c('#8a9a62'), { seg: 5, ring: 3, lo: 1, hi: 1.1 });
  return m;
}

function bushFlower(col: string): MeshBuilder {
  const m = new MeshBuilder();
  const o = { seg: 8, ring: 5, wob: 0.08, lo: 0.7, hi: 1.12 };
  m.ball(0, 0.26, 0, 0.44, 0.34, 0.4, c('#4a9a44'), { ...o, seed: 4 });
  m.ball(0.25, 0.2, 0.1, 0.3, 0.26, 0.28, c('#5aaa4c'), { ...o, seed: 8 });
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + 0.4, r = 0.28 + (i % 3) * 0.06;
    m.ball(Math.cos(a) * r, 0.3 + Math.sin(i * 1.7) * 0.1 + (i % 2) * 0.08, Math.sin(a) * r * 0.9, 0.045, 0.04, 0.045, c(col), { seg: 5, ring: 3, sway: 0.5 });
  }
  return sway(m, 0, 0.55, 0.6);
}

function pineSnow(): MeshBuilder {
  const m = new MeshBuilder();
  m.limb(0, 0, 0, 0, 0.3, 0, 0.09, 0.07, c('#5a4430'), { seg: 6 });
  const tiers = [[0.28, 0.5, 0.58], [0.62, 0.42, 0.5], [0.94, 0.33, 0.44], [1.22, 0.22, 0.36]] as const;
  tiers.forEach(([y, r, h], i) => {
    m.lathe(0, 0, [[0, y + h], [r * 0.5, y + h * 0.55], [r, y]], c(i % 2 ? '#2f6a54' : '#34705a'), { seg: 8, sway: 0 });
    m.lathe(0, 0, [[0, y + h + 0.02], [r * 0.34, y + h * 0.62], [r * 0.86, y + h * 0.18]], c('#f4f8fc'), { seg: 8, lo: 1, hi: 1.06 });
  });
  return sway(m, 0.3, 1.6, 0.4);
}

/** Catálogo de props nuevos (se mezcla con el de models.ts). */
export function extraProps(): Record<string, () => MeshBuilder> {
  const p: Record<string, () => MeshBuilder> = {
    leaf, sprout, fern, stump, cattail, flowersLite, flowers: flowersLite,
    awning0: () => awning(AWNING_COLS[0]), awning1: () => awning(AWNING_COLS[1]), awning2: () => awning(AWNING_COLS[2]), awning3: () => awning(AWNING_COLS[3]), awning4: () => awning(AWNING_COLS[4]),
    sign0: () => tradeSign(0), sign1: () => tradeSign(1), sign2: () => tradeSign(2),
    banner0: () => banner('#c8483c'), banner1: () => banner('#3f78b8'), banner2: () => banner('#d8a43a'),
    bunting, planter, crate, cart, boat, merlons, rootsHang, deadsnow: deadSnow, pinesnow: pineSnow,
    column0: () => column(false), column1: () => column(true),
    mossrock0: () => mossRock(3), mossrock1: () => mossRock(11), boulder: boulderSnow, dune, sandrock: sandRock, bubbles,
    bushf0: () => bushFlower('#f27a9a'), bushf1: () => bushFlower('#f6e45a'), bushf2: () => bushFlower('#ffffff'),
  };
  return p;
}
