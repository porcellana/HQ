/**
 * Props 3D de la pasada v0.34.0 (puro): vegetación de bioma (palmeras, cactus, nenúfares, flores,
 * setas, raíces, troncos), costa y puerto (conchas, boyas, pilotes, faroles marinos, redes), ruinas
 * (arco, escombros), cuevas (hongos luminosos, telarañas, huesos, charcos) y mobiliario de interior
 * (camas con manta, mesas con platos y velas, sillas, alfombras, estantes, cuadros, jarrones, cortinas,
 * fragua, bancos, vidrieras...). Mallas con pocos polígonos y normales por vértice.
 */
import { MeshBuilder, STRIDE, hexRgb, shade, type RBoxOpts, type RGB } from './mesh';

/** Constructor con cajas redondeadas de pocos polígonos (los muebles se instancian muchas veces). */
class Lite extends MeshBuilder {
  override rbox(x: number, y: number, z: number, w: number, h: number, d: number, col: RGB, o: RBoxOpts = {}): this {
    return super.rbox(x, y, z, w, h, d, col, { lite: true, ...o });
  }
}

const c = hexRgb;
const WOOD = c('#b0804c'), WOODD = c('#7a5636'), IRON = c('#4a4d58'), STONE = c('#9a97a0'), CREAM = c('#f4ecd8');

/** Marca los vértices desde `from` como emisivos (se dibujan sin sombrear). */
function glow(m: MeshBuilder, from: number): MeshBuilder {
  for (let i = from * STRIDE; i < m.v.length; i += STRIDE) m.v[i + 9] = 2;
  return m;
}
function sway(m: MeshBuilder, y0: number, y1: number, amt: number): MeshBuilder {
  for (let i = 0; i < m.v.length; i += STRIDE) m.v[i + 9] = Math.max(0, Math.min(1, (m.v[i + 1]! - y0) / (y1 - y0))) * amt;
  return m;
}
const frac = (n: number): number => n - Math.floor(n);
const rnd = (i: number): number => frac(Math.sin(i * 127.1 + 311.7) * 43758.5453);

// ------------------------------------------------------------------ vegetación

/** Palmera joven y torcida (decorado bajo de oasis): tronco curvo y 6 frondas. */
function palmLow(): MeshBuilder {
  const m = new Lite();
  const pts: Array<[number, number]> = [[0, 0], [0.04, 0.3], [0.14, 0.62], [0.3, 0.86]];
  for (let i = 0; i < 3; i++) m.limb(pts[i]![0], pts[i]![1], 0, pts[i + 1]![0], pts[i + 1]![1], 0, 0.075 - i * 0.012, 0.068 - i * 0.012, i % 2 ? c('#7a5636') : c('#8a6240'), { seg: 6 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
    const pp: number[][] = [], ww: number[] = [];
    for (let k = 0; k <= 4; k++) {
      const t = k / 4;
      pp.push([0.3 + dx * t * 0.7, 0.9 + Math.sin(t * 2.2) * 0.2 - t * t * 0.42, dz * t * 0.7]);
      ww.push(0.085 * Math.pow(1 - t, 0.55) + 0.01);
    }
    m.ribbon(pp, ww, [0, 1, 0], i % 2 ? c('#3f9a45') : c('#35853d'), { colTip: c('#74c466'), sway: 1 });
  }
  m.ball(0.3, 0.88, 0, 0.06, 0.05, 0.06, c('#6b4a2e'), { seg: 5, ring: 3 });
  return sway(m, 0.3, 1.1, 1);
}

/** Cactus alto con brazos y flor. */
function cactusTall(): MeshBuilder {
  const m = new Lite();
  const g = c('#4f9e58');
  m.limb(0, 0.1, 0, 0, 1.05, 0, 0.16, 0.13, g, { seg: 8 });
  m.ball(0, 1.05, 0, 0.13, 0.1, 0.13, shade(g, 1.08), { seg: 8, ring: 4 });
  m.limb(0.14, 0.55, 0, 0.4, 0.55, 0, 0.07, 0.07, shade(g, 1.06), { seg: 6 });
  m.limb(0.4, 0.55, 0, 0.4, 0.92, 0, 0.07, 0.065, shade(g, 1.06), { seg: 6 });
  m.ball(0.4, 0.94, 0, 0.065, 0.06, 0.065, shade(g, 1.12), { seg: 6, ring: 3 });
  m.limb(-0.13, 0.7, 0, -0.34, 0.7, 0, 0.06, 0.06, shade(g, 0.96), { seg: 6 });
  m.limb(-0.34, 0.7, 0, -0.34, 1.0, 0, 0.06, 0.055, shade(g, 0.96), { seg: 6 });
  m.ball(0, 1.14, 0, 0.05, 0.04, 0.05, c('#f06a8a'), { seg: 6, ring: 3 });
  return m;
}
/** Cactus redondo (barril) con flores. */
function cactusRound(): MeshBuilder {
  const m = new Lite();
  m.lathe(0, 0, [[0, 0], [0.18, 0.02], [0.24, 0.16], [0.2, 0.3], [0.1, 0.38], [0, 0.4]], c('#5aa35a'), { seg: 10, lo: 0.9, hi: 1.08 });
  for (let i = 0; i < 5; i++) { const a = i * 1.26; m.ball(Math.cos(a) * 0.1, 0.4, Math.sin(a) * 0.1, 0.035, 0.03, 0.035, i % 2 ? c('#f6d84a') : c('#f06a8a'), { seg: 5, ring: 3 }); }
  return m;
}
/** Agave: roseta de hojas carnosas. */
function agave(): MeshBuilder {
  const m = new Lite();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + (i % 2) * 0.2, dx = Math.cos(a), dz = Math.sin(a), up = 0.3 + (i % 3) * 0.18;
    const pp: number[][] = [], ww: number[] = [];
    for (let k = 0; k <= 3; k++) { const t = k / 3; pp.push([dx * t * 0.34, 0.04 + up * Math.sin(t * 1.7) * 0.55, dz * t * 0.34]); ww.push(0.07 * (1 - t * 0.85) + 0.01); }
    m.ribbon(pp, ww, [0, 1, 0], i % 2 ? c('#6a9a78') : c('#5c8c6c'), { colTip: c('#a4c4a0') });
  }
  return m;
}

/** Nenúfar con flor. */
function lilyFlower(): MeshBuilder {
  const m = new Lite();
  m.lathe(0, 0, [[0, 0.014], [0.2, 0.016], [0.24, 0.024], [0.22, 0.03], [0, 0.026]], c('#4a9a4a'), { seg: 9, lo: 0.9, hi: 1.05 });
  m.lathe(0.26, 0.1, [[0, 0.012], [0.1, 0.014], [0.12, 0.02], [0, 0.02]], c('#3f8a44'), { seg: 7 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    m.ball(Math.cos(a) * 0.045, 0.05, Math.sin(a) * 0.045, 0.035, 0.03, 0.02, i % 2 ? c('#ffb8d4') : c('#ffd2e4'), { seg: 5, ring: 3 });
  }
  m.ball(0, 0.04, 0, 0.022, 0.02, 0.022, c('#ffe27a'), { seg: 5, ring: 3 });
  return m;
}

/** Mata de espadañas altas (tres tallos con mazorca). */
function cattailClump(): MeshBuilder {
  const m = new Lite();
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1, x = Math.cos(a) * 0.12, z = Math.sin(a) * 0.12, h = 0.7 + (i % 3) * 0.18;
    m.limb(x, 0, z, x + 0.03, h, z, 0.016, 0.01, c('#6a9a4a'), { seg: 3 });
    m.limb(x + 0.03, h - 0.3, z, x + 0.03, h - 0.1, z, 0.03, 0.026, c('#6a4026'), { seg: 4 });
    const pp = [[x, 0.02, z], [x - 0.12, h * 0.55, z + 0.04], [x - 0.3, h * 0.9, z + 0.1]];
    m.ribbon(pp, [0.03, 0.026, 0.004], [0, 0, 1], c('#5a9440'), { colTip: c('#8ab860'), sway: 1 });
  }
  return sway(m, 0, 1, 0.7);
}
/** Hierba alta de pantano / pradera en mata (6 hojas curvadas). */
function tallGrass(): MeshBuilder {
  const m = new Lite();
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9, dx = Math.cos(a), dz = Math.sin(a), h = 0.42 + rnd(i) * 0.3;
    const x = dx * 0.06, z = dz * 0.06;
    m.ribbon([[x, 0, z], [x + dx * 0.1, h * 0.55, z + dz * 0.1], [x + dx * 0.24, h, z + dz * 0.24]], [0.032, 0.026, 0.003], [-dz, 0, dx], i % 2 ? c('#6fae4a') : c('#5d9c40'), { colTip: c('#a8d868'), sway: 1 });
  }
  return sway(m, 0, 0.8, 1);
}

/** Flores en mata, un solo color (variedad de prado). */
function flowerPatch(petal: string, centre: string, n = 4, tall = 0.22): MeshBuilder {
  const m = new Lite();
  const leaf = c('#4d8a3a');
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, r = 0.07 + rnd(i + 3) * 0.1, x = Math.cos(a) * r, z = Math.sin(a) * r, h = tall * (0.7 + rnd(i) * 0.5);
    m.limb(x, 0, z, x, h, z, 0.011, 0.009, leaf, { seg: 3 });
    m.ball(x, h + 0.01, z, 0.045, 0.025, 0.045, c(petal), { seg: 5, ring: 3 });
    m.ball(x, h + 0.03, z, 0.02, 0.016, 0.02, c(centre), { seg: 4, ring: 2 });
  }
  return sway(m, 0, 0.3, 0.6);
}

/** Corro de setas (anillo de hadas): sombreros rojos con puntos y setas pequeñas crema. */
function mushRing(): MeshBuilder {
  const m = new Lite();
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, r = 0.3 + (i % 2) * 0.05, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.06 + rnd(i + 5) * 0.06;
    const big = i % 2 === 0;
    m.limb(x, 0, z, x, h, z, 0.02, 0.017, CREAM, { seg: 4 });
    m.ball(x, h + 0.015, z, big ? 0.06 : 0.04, big ? 0.04 : 0.028, big ? 0.06 : 0.04, big ? c('#d84a3a') : c('#c8a070'), { seg: 5, ring: 3 });
    if (big) m.ball(x + 0.02, h + 0.045, z, 0.013, 0.008, 0.013, CREAM, { seg: 4, ring: 2 });
  }
  return m;
}
/** Seta grande, de cuento. */
function toadstool(): MeshBuilder {
  const m = new Lite();
  m.lathe(0, 0, [[0, 0], [0.07, 0], [0.05, 0.1], [0.045, 0.22], [0, 0.23]], CREAM, { seg: 7 });
  m.ball(0, 0.26, 0, 0.2, 0.12, 0.2, c('#d4483c'), { seg: 9, ring: 5, lo: 0.95, hi: 1.05 });
  for (let i = 0; i < 5; i++) { const a = i * 1.26; m.ball(Math.cos(a) * 0.11, 0.33 + (i % 2) * 0.02, Math.sin(a) * 0.11, 0.03, 0.012, 0.03, CREAM, { seg: 5, ring: 3 }); }
  m.ball(0.22, 0.04, 0.1, 0.045, 0.035, 0.045, c('#c89868'), { seg: 6, ring: 4 });
  return m;
}
/** Helecho grande (hojas arqueadas con foliolos). */
function fernBig(): MeshBuilder {
  const m = new Lite();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2, dx = Math.cos(a), dz = Math.sin(a);
    const pp: number[][] = [], ww: number[] = [];
    for (let k = 0; k <= 4; k++) { const t = k / 4; pp.push([dx * t * 0.5, 0.05 + Math.sin(t * 1.9) * 0.28 - t * t * 0.08, dz * t * 0.5]); ww.push(0.07 * Math.sin(Math.PI * (t * 0.9 + 0.05)) + 0.006); }
    m.ribbon(pp, ww, [-dz, 0, dx], i % 2 ? c('#3f8a3f') : c('#4a9a46'), { colTip: c('#78c262'), sway: 1 });
  }
  return sway(m, 0, 0.35, 0.8);
}

/** Raíces visibles en la base de un árbol: 5 contrafuertes que se hunden en el suelo. */
function treeRoots(): MeshBuilder {
  const m = new Lite();
  const bark = c('#6a4a30');
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3, dx = Math.cos(a), dz = Math.sin(a), L = 0.34 + rnd(i + 9) * 0.16;
    m.limb(dx * 0.08, 0.2, dz * 0.08, dx * (0.1 + L), 0.0, dz * (0.1 + L), 0.075, 0.02, i % 2 ? bark : shade(bark, 1.1), { seg: 4 });
  }
  m.ball(0, 0.02, 0, 0.19, 0.1, 0.19, shade(bark, 0.95), { seg: 6, ring: 3 });
  return m;
}
/** Tronco caído con musgo y setas. */
function fallenLog(): MeshBuilder {
  const m = new Lite();
  m.limb(-0.5, 0.13, 0, 0.5, 0.15, 0.04, 0.14, 0.12, c('#6e4e32'), { seg: 8 });
  m.ball(-0.5, 0.13, 0, 0.03, 0.12, 0.12, c('#b8905a'), { seg: 8, ring: 3 });
  m.ball(0.0, 0.25, 0.0, 0.34, 0.06, 0.1, c('#4d7f3a'), { seg: 7, ring: 3, wob: 0.15, seed: 4 });
  m.ball(0.22, 0.27, 0.12, 0.05, 0.04, 0.05, c('#e0a860'), { seg: 6, ring: 3 });
  m.ball(0.3, 0.26, 0.11, 0.035, 0.03, 0.035, c('#e0a860'), { seg: 6, ring: 3 });
  m.limb(0.3, 0.14, -0.03, 0.55, 0.3, -0.12, 0.04, 0.015, c('#5e4630'), { seg: 5 });
  return m;
}
/** Roca cubierta de musgo y hierbas. */
function mossRock2(): MeshBuilder {
  const m = new Lite();
  m.ball(0, 0.18, 0, 0.42, 0.3, 0.38, c('#8a8890'), { seg: 8, ring: 5, wob: 0.16, seed: 2 });
  m.ball(0, 0.34, 0.02, 0.3, 0.1, 0.27, c('#4d8a3e'), { seg: 8, ring: 4, wob: 0.18, seed: 5 });
  m.ball(0.26, 0.12, 0.2, 0.18, 0.1, 0.15, c('#5a9a46'), { seg: 6, ring: 3, wob: 0.15, seed: 7 });
  return m;
}

// ------------------------------------------------------------------ costa y puerto

function shell(): MeshBuilder {
  const m = new Lite();
  m.ball(0, 0.025, 0, 0.06, 0.03, 0.05, c('#f2d2c0'), { seg: 6, ring: 3 });
  m.ball(0.12, 0.02, 0.06, 0.04, 0.02, 0.035, c('#e8e0d0'), { seg: 5, ring: 3 });
  m.ball(-0.1, 0.015, 0.09, 0.035, 0.015, 0.03, c('#f0b8a8'), { seg: 5, ring: 3 });
  return m;
}
function driftwood(): MeshBuilder {
  const m = new Lite();
  m.limb(-0.4, 0.05, 0.0, 0.4, 0.07, 0.08, 0.06, 0.045, c('#b49a78'), { seg: 6 });
  m.limb(0.1, 0.07, 0.03, 0.3, 0.2, -0.1, 0.035, 0.012, c('#a08866'), { seg: 5 });
  return m;
}
function buoy(): MeshBuilder {
  const m = new Lite();
  m.lathe(0, 0, [[0, -0.05], [0.12, -0.02], [0.14, 0.08], [0.1, 0.2], [0.05, 0.26], [0, 0.27]], c('#d8483c'), { seg: 9 });
  m.lathe(0, 0, [[0.125, 0.04], [0.14, 0.08], [0.125, 0.12], [0.12, 0.08]], CREAM, { seg: 9 });
  m.limb(0, 0.26, 0, 0, 0.42, 0, 0.012, 0.012, IRON, { seg: 4 });
  const n = m.count;
  m.ball(0, 0.44, 0, 0.025, 0.025, 0.025, c('#ffd070'), { seg: 5, ring: 3 });
  return glow(m, n);
}
/** Pilote de muelle. */
function dockPost(): MeshBuilder {
  const m = new Lite();
  m.limb(0, -0.45, 0, 0, 0.5, 0, 0.075, 0.07, c('#6a4c34'), { seg: 7 });
  m.ball(0, 0.51, 0, 0.075, 0.04, 0.075, c('#7a5a3e'), { seg: 7, ring: 3 });
  m.lathe(0, 0, [[0.078, 0.34], [0.085, 0.36], [0.085, 0.4], [0.078, 0.42]], c('#b09a6a'), { seg: 7 });
  return m;
}
/** Farol marino: poste con linterna que brilla. */
function marineLamp(): MeshBuilder {
  const m = new Lite();
  m.limb(0, 0, 0, 0, 1.25, 0, 0.06, 0.045, c('#4a3e38'), { seg: 6 });
  m.limb(0, 1.2, 0, 0.2, 1.3, 0, 0.03, 0.025, c('#4a3e38'), { seg: 5 });
  m.rbox(0.2, 1.07, 0, 0.16, 0.05, 0.16, IRON, { r: 0.02 });
  m.rbox(0.2, 1.2, 0, 0.17, 0.05, 0.17, IRON, { r: 0.02 });
  m.ball(0.2, 1.3, 0, 0.1, 0.05, 0.1, IRON, { seg: 6, ring: 3 });
  const n = m.count;
  m.ball(0.2, 1.13, 0, 0.065, 0.075, 0.065, c('#ffc860'), { seg: 7, ring: 4, lo: 1, hi: 1 });
  return glow(m, n);
}
/** Red de pesca colgando de dos postes con flotadores. */
function fishNet(): MeshBuilder {
  const m = new Lite();
  for (const x of [-0.45, 0.45]) m.limb(x, 0, 0, x, 0.8, 0, 0.04, 0.035, WOODD, { seg: 5 });
  m.limb(-0.45, 0.78, 0, 0.45, 0.78, 0, 0.02, 0.02, WOODD, { seg: 4 });
  for (let i = 0; i < 6; i++) {
    const x0 = -0.42 + i * 0.15;
    m.quad([x0, 0.78, 0], [x0 + 0.03, 0.4 + (i % 2) * 0.06, 0.02], [x0 + 0.1, 0.4 + (i % 2) * 0.06, 0.02], [x0 + 0.13, 0.78, 0], c('#b8a888'), [0, 0, 0, 0]);
  }
  for (let i = 0; i < 4; i++) m.ball(-0.3 + i * 0.2, 0.74, 0.02, 0.035, 0.03, 0.03, i % 2 ? c('#d8483c') : CREAM, { seg: 5, ring: 3 });
  return m;
}
/** Pila de cajas y sacos de puerto. */
function harborCrates(): MeshBuilder {
  const m = new Lite();
  m.rbox(-0.18, 0, 0, 0.42, 0.34, 0.4, c('#a47a48'), { r: 0.03 });
  m.rbox(0.22, 0, 0.1, 0.34, 0.28, 0.34, c('#946a3c'), { r: 0.03 });
  m.rbox(-0.1, 0.34, -0.02, 0.32, 0.26, 0.3, c('#b08650'), { r: 0.03 });
  m.ball(0.25, 0.14, -0.22, 0.17, 0.14, 0.13, c('#d8c8a0'), { seg: 7, ring: 4, wob: 0.1 });
  return m;
}

// ------------------------------------------------------------------ ruinas, cuevas

/** Arco de ruina: dos pilares y un dintel quebrado (para casillas entre muros). */
function ruinArch(): MeshBuilder {
  const m = new Lite();
  const s = c('#a8a4ac');
  for (const x of [-0.46, 0.46]) {
    m.rbox(x, 0, 0, 0.2, 1.5, 0.3, s, { r: 0.04 });
    m.rbox(x, 1.46, 0, 0.26, 0.1, 0.34, shade(s, 1.08), { r: 0.03 });
  }
  m.rbox(-0.2, 1.5, 0, 0.6, 0.2, 0.3, shade(s, 0.94), { r: 0.05 });
  m.rbox(0.28, 1.46, 0, 0.3, 0.16, 0.28, shade(s, 0.9), { r: 0.05 });
  m.ball(0.48, 0.05, 0.3, 0.14, 0.08, 0.12, shade(s, 0.85), { seg: 6, ring: 3, wob: 0.15 });
  m.ball(0.1, 0.08, 0.28, 0.1, 0.06, 0.1, c('#4d8a3e'), { seg: 6, ring: 3, wob: 0.18 });
  return m;
}
function rubble(): MeshBuilder {
  const m = new Lite();
  for (let i = 0; i < 6; i++) {
    const a = i * 1.1;
    m.ball(Math.cos(a) * 0.2, 0.05 + (i % 3) * 0.03, Math.sin(a) * 0.2, 0.1 + rnd(i) * 0.07, 0.07, 0.09, shade(c('#9a97a0'), 0.8 + rnd(i + 1) * 0.3), { seg: 5, ring: 3, wob: 0.2, seed: i });
  }
  m.ball(0.05, 0.03, 0.02, 0.14, 0.06, 0.12, c('#5a8a44'), { seg: 6, ring: 3, wob: 0.2 });
  return m;
}
/** Hongos luminosos (cuevas): sombreros azulados y verdes emisivos. */
function glowShroom(): MeshBuilder {
  const m = new Lite();
  const cols = ['#5ad8e8', '#7ae8b8', '#8a9aff'];
  for (let i = 0; i < 4; i++) {
    const a = i * 1.8, x = Math.cos(a) * 0.11 * (i ? 1 : 0), z = Math.sin(a) * 0.11 * (i ? 1 : 0), h = 0.1 + (i === 0 ? 0.1 : rnd(i) * 0.06);
    m.limb(x, 0, z, x, h, z, 0.022, 0.018, c('#cfe8ea'), { seg: 4 });
    const n = m.count;
    m.ball(x, h + 0.015, z, i === 0 ? 0.09 : 0.06, i === 0 ? 0.055 : 0.04, i === 0 ? 0.09 : 0.06, c(cols[i % 3]!), { seg: 6, ring: 3, lo: 1, hi: 1 });
    glow(m, n);
  }
  return m;
}
/** Telaraña de esquina: tres hilos radiales y arcos (cintas finas). */
function cobweb(): MeshBuilder {
  const m = new Lite();
  const w = c('#e6e8f0');
  const R = 0.5;
  for (let i = 0; i < 4; i++) {
    const a = (i / 3) * (Math.PI / 2);
    m.ribbon([[0, 0, 0], [Math.cos(a) * R * 0.5, -Math.sin(a) * R * 0.5, 0.01], [Math.cos(a) * R, -Math.sin(a) * R, 0.02]], [0.008, 0.007, 0.004], [0, 0, 1], w);
  }
  for (let r = 1; r <= 3; r++) {
    const rr = (r / 3) * R;
    for (let i = 0; i < 3; i++) {
      const a0 = (i / 3) * (Math.PI / 2), a1 = ((i + 1) / 3) * (Math.PI / 2);
      m.ribbon([[Math.cos(a0) * rr, -Math.sin(a0) * rr, 0.01], [Math.cos((a0 + a1) / 2) * rr * 0.93, -Math.sin((a0 + a1) / 2) * rr * 0.93, 0.012], [Math.cos(a1) * rr, -Math.sin(a1) * rr, 0.01]], [0.005, 0.005, 0.005], [0, 0, 1], w);
    }
  }
  return m;
}
/** Huesos: calavera y costillas medio enterradas. */
function bones(): MeshBuilder {
  const m = new Lite();
  const b = c('#e4dcc8');
  m.ball(-0.1, 0.07, 0.0, 0.1, 0.08, 0.09, b, { seg: 7, ring: 4 });
  m.ball(-0.1, 0.03, 0.07, 0.06, 0.04, 0.05, shade(b, 0.95), { seg: 6, ring: 3 });
  m.ball(-0.13, 0.09, 0.07, 0.022, 0.02, 0.01, c('#2a2420'), { seg: 4, ring: 3, lo: 1, hi: 1 });
  m.ball(-0.07, 0.09, 0.07, 0.022, 0.02, 0.01, c('#2a2420'), { seg: 4, ring: 3, lo: 1, hi: 1 });
  m.limb(0.05, 0.03, -0.12, 0.42, 0.04, -0.02, 0.025, 0.02, b, { seg: 5 });
  m.ball(0.43, 0.04, -0.02, 0.04, 0.035, 0.04, b, { seg: 5, ring: 3 });
  for (let i = 0; i < 4; i++) m.limb(0.12 + i * 0.1, 0.02, 0.1, 0.14 + i * 0.1, 0.1, 0.22, 0.014, 0.01, shade(b, 0.92), { seg: 4 });
  return m;
}
/** Charco: mancha mojada oscura con un brillo suave en el centro (casi plano). */
function puddle(): MeshBuilder {
  const m = new Lite();
  m.lathe(0, 0, [[0, 0.01], [0.24, 0.01], [0.32, 0.005], [0.34, 0.0]], c('#3c322c'), { seg: 9, lo: 0.85, hi: 1.1 });
  m.lathe(0.02, -0.02, [[0, 0.014], [0.17, 0.014], [0.21, 0.01]], c('#566e80'), { seg: 8 });
  return m;
}
/** Ondulaciones de la arena: tres crestas suaves paralelas (dibujan el viento sobre el desierto). */
function sandRipples(): MeshBuilder {
  const m = new Lite();
  for (let i = 0; i < 3; i++) {
    const z = (i - 1) * 0.2, L = 0.42 - Math.abs(i - 1) * 0.1;
    m.ball(rnd(i) * 0.1, 0.0, z, L, 0.035, 0.07, i % 2 ? c('#e2cb8c') : c('#d4ba7c'), { seg: 8, ring: 3, lo: 0.92, hi: 1.08 });
  }
  return m;
}

/** Cristal grande de cueva (grupo de tres, pulsa con la luz). */
function crystalGroup(): MeshBuilder {
  const m = new Lite();
  const n = m.count;
  const spec: Array<[number, number, number, number, string]> = [[0, 0, 0.9, 0.12, '#9ad8ff'], [0.16, 0.08, 0.6, 0.09, '#b8a8ff'], [-0.14, 0.1, 0.5, 0.08, '#7af0d0']];
  for (const [x, z, h, r, col] of spec) {
    m.lathe(x, z, [[0, 0], [r, 0.02], [r * 0.8, h * 0.6], [r * 0.3, h * 0.92], [0, h]], c(col), { seg: 6, lo: 0.9, hi: 1.12 });
  }
  glow(m, n);
  m.ball(0, 0.03, 0, 0.25, 0.06, 0.22, c('#58505a'), { seg: 7, ring: 3, wob: 0.2 });
  return m;
}

// ------------------------------------------------------------------ interiores

/** Cama con cabecero, manta a cuadros, almohada y colcha doblada. */
function bedCozy(blanket: string): MeshBuilder {
  const m = new Lite();
  m.rbox(0, 0, 0, 0.8, 0.22, 1.0, WOODD, { r: 0.05 });
  m.rbox(0, 0.2, 0.04, 0.72, 0.12, 0.86, CREAM, { r: 0.05 });
  m.rbox(0, 0.28, 0.16, 0.74, 0.1, 0.6, c(blanket), { r: 0.07 });
  m.rbox(0, 0.34, 0.45, 0.76, 0.07, 0.07, shade(c(blanket), 1.2), { r: 0.03 });
  for (let i = 0; i < 4; i++) m.box(-0.27 + i * 0.18, 0.33, 0.14, 0.05, 0.02, 0.58, shade(c(blanket), 0.82));
  m.ball(-0.18, 0.37, -0.33, 0.16, 0.07, 0.1, CREAM, { seg: 8, ring: 4 });
  m.ball(0.18, 0.37, -0.33, 0.16, 0.07, 0.1, shade(CREAM, 0.94), { seg: 8, ring: 4 });
  m.rbox(0, 0.1, -0.5, 0.84, 0.62, 0.07, WOODD, { r: 0.04 });
  m.rbox(0, 0.1, 0.5, 0.84, 0.28, 0.06, WOODD, { r: 0.03 });
  return m;
}

/** Plato con comida, jarra y vela sobre la mesa (se añade sobre el modelo `table`). */
function tableSet(): MeshBuilder {
  const m = new Lite();
  m.rbox(0, 0.52, 0, 0.62, 0.012, 0.42, c('#b8a888'), { r: 0.005 });
  m.rbox(0, 0.521, 0, 0.62, 0.004, 0.08, c('#a8483c'), { r: 0.002 });
  for (const x of [-0.22, 0.2]) {
    m.lathe(x, 0.12, [[0, 0.526], [0.08, 0.53], [0.1, 0.545], [0.07, 0.54], [0, 0.535]], c('#e8e4dc'), { seg: 8 });
    m.ball(x, 0.55, 0.12, 0.04, 0.025, 0.04, x < 0 ? c('#d8884a') : c('#8ab84a'), { seg: 5, ring: 3 });
  }
  m.lathe(0.02, -0.16, [[0, 0.52], [0.05, 0.52], [0.055, 0.62], [0.05, 0.66], [0, 0.66]], c('#c8903c'), { seg: 7 });
  m.limb(-0.05, 0.52, -0.12, -0.05, 0.6, -0.12, 0.022, 0.02, c('#f4eed8'), { seg: 6 });
  const n = m.count;
  m.ball(-0.05, 0.63, -0.12, 0.015, 0.03, 0.015, c('#ffcf5a'), { seg: 5, ring: 3, lo: 1, hi: 1 });
  return glow(m, n);
}
function chair(): MeshBuilder {
  const m = new Lite();
  m.rbox(0, 0.28, 0, 0.34, 0.05, 0.34, WOOD, { r: 0.02 });
  for (const [x, z] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]] as const) m.limb(x, 0, z, x, 0.3, z, 0.022, 0.02, WOODD, { seg: 5 });
  m.rbox(0, 0.52, -0.16, 0.34, 0.3, 0.04, WOOD, { r: 0.02 });
  m.limb(-0.14, 0.3, -0.14, -0.14, 0.68, -0.14, 0.02, 0.018, WOODD, { seg: 5 });
  m.limb(0.14, 0.3, -0.14, 0.14, 0.68, -0.14, 0.02, 0.018, WOODD, { seg: 5 });
  return m;
}
function stool(): MeshBuilder {
  const m = new Lite();
  m.lathe(0, 0, [[0, 0.34], [0.15, 0.34], [0.16, 0.3], [0, 0.3]], WOOD, { seg: 8 });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.28; m.limb(Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1, Math.cos(a) * 0.06, 0.31, Math.sin(a) * 0.06, 0.022, 0.02, WOODD, { seg: 5 }); }
  return m;
}
/** Alfombra de una casilla: tela roja con orla crema en los lados que dan a suelo desnudo (bits N,E,S,O). */
function rug(mask: number): MeshBuilder {
  const m = new Lite();
  const red = c('#b04640'), cream = c('#e6d4a0'), gold = c('#d8b45a');
  m.rbox(0, 0.004, 0, 1.0, 0.012, 1.0, red, { r: 0.006 });
  const bw = 0.09;
  if (mask & 1) m.rbox(0, 0.012, -0.5 + bw / 2, 1.0, 0.008, bw, cream, { r: 0.004 });
  if (mask & 4) m.rbox(0, 0.012, 0.5 - bw / 2, 1.0, 0.008, bw, cream, { r: 0.004 });
  if (mask & 8) m.rbox(-0.5 + bw / 2, 0.012, 0, bw, 0.008, 1.0, cream, { r: 0.004 });
  if (mask & 2) m.rbox(0.5 - bw / 2, 0.012, 0, bw, 0.008, 1.0, cream, { r: 0.004 });
  m.lathe(0, 0, [[0, 0.02], [0.17, 0.02], [0.21, 0.017]], gold, { seg: 4, rot: 0.78 });
  m.lathe(0, 0, [[0, 0.024], [0.07, 0.024], [0.09, 0.02]], shade(red, 0.8), { seg: 6 });
  return m;
}
/** Estantería alta con libros de colores, un jarrón y una vela. */
function bookshelf(): MeshBuilder {
  const m = new Lite();
  m.rbox(0, 0, 0, 0.94, 1.55, 0.42, c('#5e4026'), { r: 0.04 });
  const cols = ['#a8403a', '#3a5aa0', '#3a8a4a', '#d8b050', '#7a4a8a', '#c8783a', '#3a8a9a'];
  for (let r = 0; r < 4; r++) {
    m.rbox(0, 0.28 + r * 0.36, 0.08, 0.86, 0.025, 0.3, c('#7a5636'), { r: 0.01 });
    let x = -0.38;
    for (let i = 0; i < 9 && x < 0.36; i++) {
      const w = 0.05 + rnd(i + r * 11) * 0.04, h = 0.2 + rnd(i + r * 5 + 2) * 0.1;
      if (r === 3 && i > 5) break;
      m.box(x + w / 2, 0.05 + r * 0.36, 0.2, w, h, 0.18, c(cols[(i + r * 3) % cols.length]!));
      x += w + 0.008;
    }
  }
  m.lathe(0.3, 0.2, [[0, 1.58], [0.06, 1.6], [0.08, 1.7], [0.04, 1.78], [0.05, 1.82], [0, 1.82]], c('#4a8aa8'), { seg: 7 });
  return m;
}
/** Cuadro colgado (marco de madera con paisaje). Se coloca a media altura de un muro, mirando a +z. */
function painting(kind: number): MeshBuilder {
  const m = new Lite();
  m.rbox(0, 0, 0, 0.5, 0.36, 0.05, c('#7a5230'), { r: 0.02 });
  const sky = ['#8ac0e8', '#e8b07a', '#a0a8d8'][kind % 3]!;
  m.rbox(0, 0.03, 0.03, 0.42, 0.3, 0.02, c(sky), { r: 0.005 });
  m.ball(-0.06, 0.09, 0.045, 0.16, 0.07, 0.01, c('#5a8a4a'), { seg: 6, ring: 3, lo: 1, hi: 1 });
  m.ball(0.12, 0.08, 0.046, 0.1, 0.06, 0.01, c('#6a9a56'), { seg: 6, ring: 3, lo: 1, hi: 1 });
  m.ball(0.1, 0.24, 0.046, 0.03, 0.03, 0.01, c('#ffe27a'), { seg: 5, ring: 3, lo: 1, hi: 1 });
  return m;
}
function vase(): MeshBuilder {
  const m = new Lite();
  m.lathe(0, 0, [[0, 0], [0.06, 0], [0.09, 0.07], [0.07, 0.15], [0.04, 0.2], [0.05, 0.23], [0.03, 0.23]], c('#4a8ab0'), { seg: 8 });
  for (let i = 0; i < 4; i++) { const a = i * 1.57; m.ball(Math.cos(a) * 0.035, 0.28, Math.sin(a) * 0.035, 0.03, 0.025, 0.03, i % 2 ? c('#f58aa8') : c('#ffd24a'), { seg: 5, ring: 3 }); }
  m.limb(0, 0.22, 0, 0, 0.27, 0, 0.008, 0.008, c('#4d8a3a'), { seg: 3 });
  return m;
}
/** Cortina recogida a un lado de una ventana (un panel). */
function curtain(col: string): MeshBuilder {
  const m = new Lite();
  m.limb(-0.2, 0.52, 0, 0.2, 0.52, 0, 0.012, 0.012, c('#6a4a2c'), { seg: 4 });
  for (let i = 0; i < 4; i++) {
    const x = -0.18 + i * 0.05;
    m.ribbon([[x, 0.5, 0], [x - 0.01 + (i % 2) * 0.02, 0.28, 0.03], [x + (i - 1.5) * 0.012, 0.02, 0.012]], [0.04, 0.045, 0.03], [0, 0, 1], i % 2 ? c(col) : shade(c(col), 0.82), {});
  }
  return m;
}
/** Jarras sobre una barra de taberna. */
function mugs(): MeshBuilder {
  const m = new Lite();
  for (let i = 0; i < 4; i++) {
    const x = -0.36 + i * 0.24, z = -0.04 + (i % 2) * 0.1;
    m.lathe(x, z, [[0, 0.66], [0.05, 0.66], [0.055, 0.78], [0.05, 0.8], [0, 0.8]], c('#b88a48'), { seg: 7 });
    m.ball(x, 0.8, z, 0.05, 0.016, 0.05, CREAM, { seg: 7, ring: 3 });
    m.limb(x + 0.055, 0.7, z, x + 0.09, 0.73, z, 0.012, 0.012, c('#8a6030'), { seg: 4 });
  }
  m.lathe(0.5, 0.0, [[0, 0.66], [0.08, 0.66], [0.1, 0.78], [0.06, 0.88], [0.03, 0.9], [0, 0.9]], c('#7a5a3a'), { seg: 7 });
  return m;
}
/** Mercancías sobre un mostrador de tienda: cestas, botes y una balanza. */
function shopGoods(): MeshBuilder {
  const m = new Lite();
  m.ball(-0.3, 0.7, 0, 0.14, 0.07, 0.12, c('#d8a050'), { seg: 6, ring: 4 });
  m.ball(-0.3, 0.77, 0, 0.05, 0.04, 0.05, c('#d8483c'), { seg: 5, ring: 3 });
  m.lathe(0.06, 0, [[0, 0.66], [0.06, 0.66], [0.06, 0.8], [0.03, 0.84], [0, 0.84]], c('#8ab8d0'), { seg: 7 });
  m.lathe(0.28, 0.04, [[0, 0.66], [0.05, 0.66], [0.05, 0.76], [0, 0.76]], c('#c8786a'), { seg: 7 });
  m.limb(0.0, 0.66, -0.12, 0.0, 0.86, -0.12, 0.012, 0.01, IRON, { seg: 4 });
  m.limb(-0.1, 0.84, -0.12, 0.1, 0.84, -0.12, 0.008, 0.008, IRON, { seg: 4 });
  m.ball(-0.1, 0.8, -0.12, 0.04, 0.012, 0.04, c('#c8a850'), { seg: 6, ring: 3 });
  m.ball(0.1, 0.8, -0.12, 0.04, 0.012, 0.04, c('#c8a850'), { seg: 6, ring: 3 });
  return m;
}
/** Fragua de herrero: horno de piedra con brasas vivas, fuelle y chimenea. */
function forge(chimney = true): MeshBuilder {
  const m = new Lite();
  m.rbox(0, 0, -0.1, 1.0, 0.7, 0.7, c('#6c6872'), { r: 0.06 });
  m.rbox(0, 0.68, -0.2, 0.7, 0.2, 0.5, c('#5e5a66'), { r: 0.05 });
  if (chimney) m.rbox(0, 0.86, -0.28, 0.46, 1.0, 0.32, c('#6c6872'), { r: 0.05 });
  m.lathe(0, 0.15, [[0, 0.7], [0.34, 0.7], [0.38, 0.74], [0.3, 0.76], [0, 0.76]], c('#2a2024'), { seg: 9 });
  const n = m.count;
  m.ball(0, 0.77, 0.15, 0.27, 0.05, 0.14, c('#ff7a2a'), { seg: 8, ring: 3, lo: 1, hi: 1 });
  m.ball(-0.1, 0.8, 0.12, 0.1, 0.05, 0.08, c('#ffc858'), { seg: 6, ring: 3, lo: 1, hi: 1 });
  m.ball(0.12, 0.79, 0.18, 0.08, 0.04, 0.06, c('#ffb040'), { seg: 6, ring: 3, lo: 1, hi: 1 });
  glow(m, n);
  m.rbox(0.62, 0.3, 0.1, 0.1, 0.4, 0.4, c('#7a4a2c'), { r: 0.03 });
  m.rbox(0.62, 0.2, 0.4, 0.14, 0.14, 0.32, c('#8a5a34'), { r: 0.04 });
  return m;
}
/** Chimenea de hogar: hueco arqueado, troncos, repisa con vela y leña apilada. */
function fireplace(chimney = true): MeshBuilder {
  const m = new Lite();
  const st = c('#807a86');
  m.rbox(-0.4, 0, -0.1, 0.22, 0.95, 0.62, st, { r: 0.05 });
  m.rbox(0.4, 0, -0.1, 0.22, 0.95, 0.62, st, { r: 0.05 });
  m.rbox(0, 0.78, -0.1, 1.02, 0.2, 0.62, shade(st, 1.06), { r: 0.05 });
  m.rbox(0, 0.97, -0.12, 1.12, 0.07, 0.68, shade(st, 0.92), { r: 0.03 });
  if (chimney) m.rbox(0, 1.04, -0.3, 0.5, 0.9, 0.3, shade(st, 0.95), { r: 0.05 });
  m.rbox(0, 0, -0.34, 0.6, 0.78, 0.1, c('#2a2024'), { r: 0.02 });
  m.limb(-0.2, 0.08, 0.0, 0.2, 0.08, -0.02, 0.07, 0.07, c('#5a3a24'), { seg: 6 });
  m.limb(-0.15, 0.17, -0.05, 0.18, 0.17, -0.02, 0.06, 0.06, c('#6a4630'), { seg: 6 });
  m.limb(-0.3, 0.05, 0.18, -0.3, 0.2, 0.18, 0.03, 0.03, IRON, { seg: 4 });
  m.limb(0.3, 0.05, 0.18, 0.3, 0.2, 0.18, 0.03, 0.03, IRON, { seg: 4 });
  const n = m.count;
  m.ball(0, 0.08, -0.02, 0.28, 0.06, 0.12, c('#ff7a2a'), { seg: 7, ring: 3, lo: 1, hi: 1 });
  glow(m, n);
  m.limb(-0.3, 1.04, 0.0, -0.3, 1.14, 0.0, 0.025, 0.022, c('#f4eed8'), { seg: 5 });
  m.ball(0.3, 1.1, 0.0, 0.05, 0.05, 0.05, c('#c89040'), { seg: 6, ring: 4 });
  return m;
}
/** Estante de pociones: frascos de colores y un caldero pequeño. */
function potionShelf(): MeshBuilder {
  const m = new Lite();
  m.rbox(0, 0, 0, 0.94, 1.3, 0.4, c('#4e3a2c'), { r: 0.04 });
  const cols = ['#e8484a', '#4a8af0', '#58d870', '#e8c84a', '#b05ae8', '#5ae8e0'];
  for (let r = 0; r < 3; r++) {
    m.rbox(0, 0.4 + r * 0.38 - 0.0, 0.06, 0.86, 0.025, 0.3, c('#7a5636'), { r: 0.01 });
    for (let i = 0; i < 4; i++) {
      const x = -0.3 + i * 0.2, hh = 0.14 + rnd(i + r * 7) * 0.08;
      const y0 = r === 0 ? 0.06 : 0.43 + (r - 1) * 0.38;
      m.lathe(x, 0.18, [[0, y0], [0.055, y0], [0.06, y0 + hh * 0.6], [0.025, y0 + hh], [0.025, y0 + hh + 0.05], [0, y0 + hh + 0.05]], c('#d8e4e8'), { seg: 5 });
      const n = m.count;
      m.lathe(x, 0.18, [[0, y0 + 0.01], [0.05, y0 + 0.01], [0.054, y0 + hh * 0.55], [0, y0 + hh * 0.58]], c(cols[(i + r * 2) % cols.length]!), { seg: 5, lo: 1, hi: 1 });
      glow(m, n);
    }
  }
  return m;
}
function cauldron(): MeshBuilder {
  const m = new Lite();
  m.lathe(0, 0, [[0, 0.08], [0.12, 0.06], [0.28, 0.2], [0.3, 0.38], [0.24, 0.46], [0.22, 0.44], [0.26, 0.38], [0.26, 0.22], [0.12, 0.12], [0, 0.12]], c('#35343e'), { seg: 10, lo: 0.9, hi: 1.1 });
  for (const a of [0.6, 2.7, 4.8]) m.limb(Math.cos(a) * 0.14, 0.0, Math.sin(a) * 0.14, Math.cos(a) * 0.2, 0.1, Math.sin(a) * 0.2, 0.035, 0.03, IRON, { seg: 4 });
  const n = m.count;
  m.lathe(0, 0, [[0, 0.4], [0.22, 0.4], [0.2, 0.41], [0, 0.41]], c('#6ae0a0'), { seg: 9, lo: 1, hi: 1 });
  m.ball(0.06, 0.43, 0.04, 0.04, 0.03, 0.04, c('#b8ffd8'), { seg: 5, ring: 3, lo: 1, hi: 1 });
  m.ball(-0.08, 0.43, -0.05, 0.03, 0.025, 0.03, c('#b8ffd8'), { seg: 5, ring: 3, lo: 1, hi: 1 });
  return glow(m, n);
}
/** Banco de capilla. */
function pew(): MeshBuilder {
  const m = new Lite();
  m.rbox(0, 0.26, 0, 0.9, 0.06, 0.3, c('#8a5e36'), { r: 0.025 });
  m.rbox(0, 0.4, -0.16, 0.9, 0.42, 0.05, c('#7a5230'), { r: 0.025 });
  for (const x of [-0.4, 0.4]) m.rbox(x, 0, 0, 0.07, 0.28, 0.3, c('#6a4628'), { r: 0.02 });
  return m;
}
/** Vidriera: ventana con paneles de colores que brillan (tintable). Mira a +z. */
function stained(): MeshBuilder {
  const m = new Lite();
  m.rbox(0, 0, 0, 0.5, 0.78, 0.05, c('#5a4a3a'), { r: 0.02 });
  const cols = ['#e04a58', '#4a8af0', '#58d870', '#f0c84a', '#b05ae8'];
  const n = m.count;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) m.box(-0.14 + i * 0.14 + 0.0, 0.05 + j * 0.17, 0.03, 0.12, 0.15, 0.02, c(cols[(i * 2 + j) % cols.length]!));
  m.ball(0, 0.78, 0.03, 0.25, 0.08, 0.02, c('#f0c84a'), { seg: 8, ring: 3, lo: 1, hi: 1 });
  return glow(m, n);
}
/** Cajón con paja y cesta (almacén / casa). */
function basket(): MeshBuilder {
  const m = new Lite();
  m.lathe(0, 0, [[0, 0], [0.16, 0], [0.2, 0.18], [0.18, 0.22], [0.15, 0.2], [0, 0.18]], c('#c49a5a'), { seg: 9, lo: 0.9, hi: 1.08 });
  for (let i = 0; i < 4; i++) { const a = i * 1.6; m.ball(Math.cos(a) * 0.07, 0.22, Math.sin(a) * 0.07, 0.05, 0.04, 0.05, i % 2 ? c('#d8483c') : c('#e8b83c'), { seg: 5, ring: 3 }); }
  return m;
}
/** Candelabro de pie. */
function candelabra(): MeshBuilder {
  const m = new Lite();
  m.lathe(0, 0, [[0, 0], [0.1, 0], [0.04, 0.1], [0.025, 0.7], [0.06, 0.78], [0, 0.8]], c('#a88a4a'), { seg: 7 });
  const n = m.count;
  m.ball(0, 0.86, 0, 0.02, 0.05, 0.02, c('#ffcf5a'), { seg: 5, ring: 3, lo: 1, hi: 1 });
  glow(m, n);
  m.limb(0, 0.78, 0, 0, 0.84, 0, 0.022, 0.02, CREAM, { seg: 5 });
  return m;
}

const rugs = (): Record<string, () => MeshBuilder> => Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`rug${i}`, () => rug(i)]));

/** Catálogo de la pasada v0.34.0. */
export function worldProps(): Record<string, () => MeshBuilder> {
  return {
    palmlow: palmLow, cactus2: cactusTall, cactus3: cactusRound, agave, lilyf: lilyFlower, cattailc: cattailClump, tallgrass: tallGrass,
    fl_blue: () => flowerPatch('#6a8af0', '#ffe27a'), fl_white: () => flowerPatch('#fdfdf6', '#f0c030', 5, 0.2), fl_red: () => flowerPatch('#e8483c', '#3a2a20', 4, 0.26), fl_purple: () => flowerPatch('#a86ae0', '#ffe27a', 4, 0.3), fl_yellow: () => flowerPatch('#f6d84a', '#c87a20', 5, 0.18),
    mushring: mushRing, toadstool, fernbig: fernBig, treeroots: treeRoots, fallenlog: fallenLog, mossrock2: mossRock2,
    shell, driftwood, buoy, dockpost: dockPost, marinelamp: marineLamp, fishnet: fishNet, harborcrates: harborCrates,
    ripples: sandRipples, ruinarch: ruinArch, rubble, glowshroom: glowShroom, cobweb, bones, puddle, crystalgrp: crystalGroup,
    bedcozy0: () => bedCozy('#c05a5a'), bedcozy1: () => bedCozy('#4a6ab0'), bedcozy2: () => bedCozy('#5a9a5a'), tableset: tableSet, chair, stool, bookshelf,
    painting0: () => painting(0), painting1: () => painting(1), painting2: () => painting(2), vase, curtain0: () => curtain('#b04a4a'), curtain1: () => curtain('#4a6ab0'), curtain2: () => curtain('#d8a43a'),
    mugs, shopgoods: shopGoods, ...rugs(), forge: () => forge(true), forgeb: () => forge(false), fireplace: () => fireplace(true), fireplaceb: () => fireplace(false), potionshelf: potionShelf, cauldron, pew, stained, basket, candelabra,
  };
}
export type { RGB };
void STONE;
