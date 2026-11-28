/**
 * Formas de mascota (puro): a partir de los rasgos de la especie (`PetTraits`) construye los
 * adornos 3D (cuernos, alas, adorno del lomo, punta de la cola, armadura, aura) y las proporciones
 * globales. Así cada etapa y cada rama evolutiva tiene una silueta distinta, no sólo otro tinte.
 */
import type { PetTraits } from '@/data/schema';
import { MeshBuilder, STRIDE, hexRgb, mix, shade, type RGB } from './mesh';

export interface FormLook { main: string; dark: string; accent: string; eye?: string | undefined; traits?: PetTraits | undefined }
export interface FormPart { m: MeshBuilder; pivot: [number, number, number]; anim: 'body' | 'tail' | 'wingL' | 'wingR' }
export interface Form {
  /** Proporciones globales (incluido el tamaño). */
  sx: number; sy: number; sz: number;
  parts: FormPart[];
}

type V3 = [number, number, number];
/** Puntos de anclaje del modelo base (coordenadas finales del rig, antes de las proporciones). */
export interface Anchors { head: V3; hr: number; backY: number; z0: number; z1: number; half: number; shoulderZ: number; tail?: { base: V3; tip: V3 } }

const QUAD_SC: Record<string, number> = { rata: 0.6, lobo: 1.05, armadillo: 0.85, zorro: 0.88, lagarto: 0.9, nutria: 0.8 };
const TAIL_TIP: Record<string, number[]> = { zorro: [0.15, 0.3], lobo: [-0.05, 0.28], lagarto: [-0.08, 0.42], rata: [0.02, 0.45], nutria: [0.05, 0.22] };

/** Anclajes por forma (replican las constantes de los constructores de `models.ts`). */
export function anchorsFor(shape: string, hk = 1): Anchors {
  switch (shape) {
    case 'arana': return { head: [0, 0.26, 0.17], hr: 0.17, backY: 0.45, z0: -0.34, z1: -0.02, half: 0.2, shoulderZ: -0.1 };
    case 'serpiente': return { head: [0, 0.15, 0.1], hr: 0.1 * hk, backY: 0.17, z0: -0.5, z1: 0.0, half: 0.09, shoulderZ: -0.05 };
    case 'pajaro': case 'murcielago': case 'hada': return { head: [0, 0.14, 0.17], hr: 0.12 * hk, backY: 0.15, z0: -0.12, z1: 0.08, half: 0.12, shoulderZ: 0.0, tail: { base: [0, 0, -0.18], tip: [0, -0.02, -0.46] } };
    case 'medusa': return { head: [0, 0.4, 0.0], hr: 0.22, backY: 0.5, z0: -0.15, z1: 0.15, half: 0.28, shoulderZ: 0 };
    case 'escarabajo': return { head: [0, 0.16, 0.33], hr: 0.13 * hk, backY: 0.38, z0: -0.25, z1: 0.18, half: 0.24, shoulderZ: 0.0 };
    case 'brote': return { head: [0, 0.2, 0.08], hr: 0.18, backY: 0.4, z0: -0.1, z1: 0.1, half: 0.18, shoulderZ: 0.0 };
    default: {
      const s = (QUAD_SC[shape] ?? 0.8) * 1.3;
      const long = shape === 'lobo' || shape === 'zorro' || shape === 'nutria' || shape === 'lagarto' || shape === 'rata';
      const bl = long ? 0.3 : 0.24, bh = shape === 'armadillo' ? 0.2 : 0.17, ly = 0.34;
      const tt = TAIL_TIP[shape] ?? [0.05, 0.22];
      return {
        head: [0, (ly + 0.1) * s, (bl + 0.06) * s], hr: 0.15 * s * hk, backY: (ly + bh * (shape === 'armadillo' ? 1.2 : 0.95)) * s, z0: -bl * 0.6 * s, z1: bl * 0.5 * s, half: bh * s, shoulderZ: bl * 0.4 * s,
        tail: { base: [0, ly * s, -bl * s], tip: [0, (ly + tt[0]!) * s, (-bl - tt[1]!) * s] },
      };
    }
  }
}

const FLYING = new Set(['pajaro', 'murcielago', 'hada', 'medusa']);
const mk = (): MeshBuilder => new MeshBuilder();
const emi = (m: MeshBuilder, from: number): void => { for (let i = from * STRIDE; i < m.v.length; i += STRIDE) m.v[i + 9] = 2; };
const rot = (c: RGB, shiny: boolean): RGB => (shiny ? [c[2], c[0], c[1]] : c);
const FIRE: RGB = [1, 0.5, 0.12], FIRE2: RGB = [1, 0.85, 0.3], BOLT: RGB = [1, 0.92, 0.35], ICE: RGB = [0.62, 0.86, 1], ICE2: RGB = [0.85, 0.96, 1];
const LEAF: RGB = [0.36, 0.7, 0.3], LEAF2: RGB = [0.62, 0.88, 0.4], GLOW: RGB = [1, 0.92, 0.55], WISP: RGB = [0.7, 0.35, 1], WATER: RGB = [0.45, 0.8, 1];
const IVORY: RGB = [0.93, 0.9, 0.8];

/** Cono redondeado (cuerno, pincho, cristal): base `r`, altura `h`, inclinado hacia (dx,dz). */
function cone(m: MeshBuilder, x: number, y: number, z: number, h: number, r: number, col: RGB, dx = 0, dz = 0, seg = 7): void {
  m.limb(x, y, z, x + dx * h, y + h, z + dz * h, r, r * 0.08, col, { seg });
}

function horns(m: MeshBuilder, a: Anchors, t: PetTraits, col: RGB, accent: RGB): void {
  const u = a.hr / 0.15, [hx, hy, hz] = a.head;
  const top = hy + a.hr * 0.72;
  switch (t.horns) {
    case 'none': return;
    case 'nubs':
      for (const s of [-1, 1]) cone(m, s * a.hr * 0.5, top, hz - a.hr * 0.1, 0.1 * u, 0.034 * u, col, s * 0.35, -0.1);
      return;
    case 'unicorn':
      m.limb(hx, hy + a.hr * 0.55, hz + a.hr * 0.75, hx, hy + a.hr * 1.35, hz + a.hr * 1.9, 0.04 * u, 0.004, IVORY, { seg: 7 });
      m.ball(hx, hy + a.hr * 0.55, hz + a.hr * 0.72, 0.05 * u, 0.045 * u, 0.05 * u, accent, { seg: 7, ring: 5 });
      return;
    case 'curved':
      for (const s of [-1, 1]) {
        m.limb(s * a.hr * 0.5, top, hz - a.hr * 0.1, s * a.hr * 1.0, top + 0.12 * u, hz - a.hr * 0.5, 0.045 * u, 0.03 * u, col, { seg: 7 });
        m.limb(s * a.hr * 1.0, top + 0.12 * u, hz - a.hr * 0.5, s * a.hr * 0.8, top + 0.27 * u, hz - a.hr * 1.0, 0.03 * u, 0.004, shade(col, 1.15), { seg: 7 });
      }
      return;
    case 'antlers':
      for (const s of [-1, 1]) {
        const bx = s * a.hr * 0.45, bz = hz - a.hr * 0.2;
        m.limb(bx, top, bz, s * a.hr * 0.9, top + 0.15 * u, bz - 0.05 * u, 0.034 * u, 0.026 * u, col, { seg: 6 });
        m.limb(s * a.hr * 0.9, top + 0.15 * u, bz - 0.05 * u, s * a.hr * 0.7, top + 0.32 * u, bz - 0.09 * u, 0.026 * u, 0.006, shade(col, 1.1), { seg: 6 });
        m.limb(s * a.hr * 0.8, top + 0.2 * u, bz - 0.06 * u, s * a.hr * 1.4, top + 0.3 * u, bz - 0.02 * u, 0.02 * u, 0.004, shade(col, 1.1), { seg: 6 });
        m.limb(s * a.hr * 0.9, top + 0.15 * u, bz - 0.05 * u, s * a.hr * 1.3, top + 0.12 * u, bz + 0.06 * u, 0.02 * u, 0.004, shade(col, 1.1), { seg: 6 });
      }
      return;
    case 'crown':
      for (let i = 0; i < 5; i++) {
        const an = (i / 4 - 0.5) * 2.2;
        const px = Math.sin(an) * a.hr * 0.85, pz = hz - a.hr * 0.15 - Math.cos(an) * a.hr * 0.45;
        cone(m, px, top - Math.abs(an) * 0.03, pz, (0.2 - Math.abs(an) * 0.05) * u, 0.032 * u, i % 2 ? accent : col, Math.sin(an) * 0.4, -0.15);
      }
      return;
  }
}

function backFeatures(m: MeshBuilder, a: Anchors, t: PetTraits, main: RGB, dk: RGB, accent: RGB, shiny: boolean): void {
  const n = t.build === 'cria' ? 3 : t.size > 1.15 ? 6 : 4;
  const len = a.z1 - a.z0, u = a.hr / 0.15;
  const at = (i: number): number => a.z1 - (len * (i + 0.5)) / n;
  const mid = (i: number): number => 1 - Math.abs((i + 0.5) / n - 0.5) * 1.1;
  switch (t.back) {
    case 'none': return;
    case 'spikes':
      for (let i = 0; i < n; i++) cone(m, 0, a.backY - 0.03, at(i), (0.1 + 0.09 * mid(i)) * u * (t.size > 1.15 ? 1.3 : 1), 0.04 * u, i % 2 ? accent : dk, 0, -0.25);
      return;
    case 'fins': {
      const pts: number[][] = [], w: number[] = [];
      for (let i = 0; i <= 4; i++) {
        const k = i / 4;
        pts.push([0, a.backY + 0.02 + Math.sin(k * Math.PI) * 0.05 * u, a.z1 - len * k]);
        w.push((0.02 + 0.11 * Math.sin(Math.min(1, k + 0.12) * Math.PI) * (t.size > 1.15 ? 1.35 : 1)) * u);
      }
      m.ribbon(pts, w.map((x, i) => (i === 0 ? 0.03 * u : x)), [1, 0, 0], accent, { colTip: shade(accent, 1.25) });
      m.ribbon(pts.map((p) => [p[0]!, p[1]! - 0.0, p[2]!]), w, [1, 0, 0], accent, { colTip: shade(main, 1.2) });
      for (const s of [-1, 1]) m.ribbon([[s * (a.half * 0.8), a.head[1] - a.hr * 0.4, a.head[2] - a.hr * 0.5], [s * (a.half * 1.3), a.head[1] - a.hr * 0.5, a.head[2] - a.hr * 0.8], [s * (a.half * 1.6), a.head[1] - a.hr * 0.4, a.head[2] - a.hr * 1.1]], [0.01, 0.05 * u, 0.015], [0, 1, 0], accent, { colTip: shade(accent, 1.25) });
      return;
    }
    case 'plates':
      for (let i = 0; i < n; i++) {
        const k = (0.1 + 0.09 * mid(i)) * u;
        m.ball(0, a.backY + 0.01, at(i), k * 0.95, k * 0.55, k * 0.85, i % 2 ? shade(main, 0.72) : shade(dk, 1.2), { seg: 8, ring: 6, wob: 0.14, seed: i + 3 });
      }
      return;
    case 'leaves':
      for (let i = 0; i < Math.min(n, 5); i++) {
        const z = at(i), s = i % 2 ? 1 : -1, k = (0.5 + 0.5 * mid(i)) * u;
        m.ribbon([[0, a.backY, z], [s * 0.07 * k, a.backY + 0.12 * k, z], [s * 0.2 * k, a.backY + 0.17 * k, z], [s * 0.3 * k, a.backY + 0.1 * k, z]], [0.02 * k, 0.07 * k, 0.06 * k, 0.012], [0, 0, 1], rot(LEAF, shiny), { colTip: rot(LEAF2, shiny), sway: 1 });
      }
      m.ball(0, a.backY + 0.07 * u, a.z0 * 0.2 + a.z1 * 0.4, 0.05 * u, 0.05 * u, 0.05 * u, rot([1, 0.55, 0.7], shiny), { seg: 7, ring: 5 });
      return;
    case 'crystals':
      for (let i = 0; i < n; i++) {
        const k = (0.09 + 0.1 * mid(i)) * u, z = at(i), s = i % 2 ? 1 : -1;
        const f = m.count;
        m.lathe(0, 0, [[0, 0], [0.05 * u, 0.02], [0.05 * u, k * 0.6], [0, k]], rot(i % 2 ? ICE : ICE2, shiny), { seg: 5, lo: 1, hi: 1.25 });
        m.rotate(f, 0, 0, s * 0.35, 0, 0, s * 0.03 * u, a.backY - 0.02, z);
      }
      return;
    case 'flames':
      for (let i = 0; i < n; i++) {
        const f = m.count, k = (0.12 + 0.12 * mid(i)) * u;
        m.lathe(0, 0, [[0, 0], [0.055 * u, 0.02], [0.05 * u, k * 0.35], [0.02 * u, k * 0.75], [0, k]], rot(i % 2 ? FIRE : FIRE2, shiny), { seg: 6 });
        m.rotate(f, -0.2, 0, 0, 0, 0, 0, a.backY - 0.01, at(i));
        emi(m, f);
      }
      return;
    case 'bolts':
      for (let i = 0; i < Math.min(n, 4); i++) {
        const z = at(i), k = (0.8 + 0.6 * mid(i)) * u, s = i % 2 ? 1 : -1;
        const f = m.count;
        m.ribbon([[0, a.backY, z], [s * 0.05 * k, a.backY + 0.07 * k, z], [-s * 0.02 * k, a.backY + 0.13 * k, z], [s * 0.06 * k, a.backY + 0.21 * k, z]], [0.028 * k, 0.03 * k, 0.026 * k, 0.004], [0, 0, 1], rot(BOLT, shiny));
        emi(m, f);
      }
      return;
  }
}

function tailTip(a: Anchors, t: PetTraits, accent: RGB, dk: RGB, shiny: boolean): FormPart | null {
  if (t.tail === 'none' || !a.tail) return null;
  const m = mk(), tip = a.tail.tip, u = a.hr / 0.15;
  const [x, y, z] = tip;
  const f = m.count;
  switch (t.tail) {
    case 'flame':
      m.lathe(x, z, [[0, y - 0.02], [0.06 * u, y], [0.05 * u, y + 0.1 * u], [0.02 * u, y + 0.2 * u], [0, y + 0.27 * u]], rot(FIRE, shiny), { seg: 7 });
      m.ball(x, y + 0.03, z, 0.035 * u, 0.04 * u, 0.035 * u, rot(FIRE2, shiny), { seg: 6, ring: 4 });
      emi(m, f);
      break;
    case 'leaf':
      for (const s of [-1, 1]) m.ribbon([[x, y, z], [x + s * 0.06 * u, y + 0.07 * u, z - 0.04 * u], [x + s * 0.14 * u, y + 0.1 * u, z - 0.08 * u]], [0.02 * u, 0.06 * u, 0.008], [0, 1, 0], rot(LEAF, shiny), { colTip: rot(LEAF2, shiny), sway: 1 });
      break;
    case 'club': m.ball(x, y, z - 0.02, 0.1 * u, 0.09 * u, 0.1 * u, shade(dk, 1.3), { seg: 9, ring: 7, wob: 0.14, seed: 2 }); break;
    case 'crystal':
      for (const s of [-1, 0, 1]) cone(m, x, y, z, (0.14 - Math.abs(s) * 0.04) * u, 0.035 * u, rot(s ? ICE : ICE2, shiny), s * 0.5, -0.4);
      break;
    case 'bolt':
      m.ribbon([[x, y, z], [x + 0.05 * u, y + 0.06 * u, z - 0.03 * u], [x - 0.03 * u, y + 0.1 * u, z - 0.07 * u], [x + 0.05 * u, y + 0.17 * u, z - 0.1 * u]], [0.03 * u, 0.03 * u, 0.025 * u, 0.004], [1, 0, 0], rot(BOLT, shiny));
      emi(m, f);
      break;
    case 'fluke': m.ribbon([[x - 0.1 * u, y + 0.03, z - 0.02], [x, y, z], [x + 0.1 * u, y + 0.03, z - 0.02]], [0.012, 0.07 * u, 0.012], [0, 1, 0], accent, { colTip: shade(accent, 1.2) }); break;
    case 'wisp':
      m.limb(x, y, z, x, y + 0.08 * u, z - 0.16 * u, 0.045 * u, 0.004, rot(WISP, shiny), { seg: 6 });
      emi(m, f);
      break;
    case 'glow':
      m.ball(x, y + 0.02, z - 0.03, 0.07 * u, 0.07 * u, 0.07 * u, rot(GLOW, shiny), { seg: 8, ring: 6 });
      emi(m, f);
      break;
  }
  return { m, pivot: [a.tail.base[0], a.tail.base[1], a.tail.base[2]], anim: 'tail' };
}

function wingParts(a: Anchors, t: PetTraits, accent: RGB, dk: RGB, main: RGB, shiny: boolean, type: 'luz' | 'oscuro' | 'fuego' | 'otro'): FormPart[] {
  if (t.wings === 'none') return [];
  const out: FormPart[] = [];
  const u = a.hr / 0.15, span = (t.wings === 'large' ? 0.46 : 0.3) * u;
  const base = type === 'luz' ? ([1, 0.98, 0.9] as RGB) : type === 'oscuro' ? shade(dk, 0.9) : type === 'fuego' ? rot(FIRE, shiny) : accent;
  const tip = type === 'luz' ? ([1, 0.85, 0.5] as RGB) : shade(mix(base, main, 0.4), 1.25);
  for (const s of [-1, 1] as const) {
    const m = mk();
    const px = s * 0.06 * u, py = a.backY - 0.02, pz = a.shoulderZ;
    for (let layer = 0; layer < (t.wings === 'large' ? 2 : 1); layer++) {
      const pts: number[][] = [], w: number[] = [];
      for (let k = 0; k <= 5; k++) {
        const q = k / 5;
        pts.push([px + s * span * q * (1 - layer * 0.25), py + 0.02 + Math.sin(q * 2.4) * span * 0.34 * (1 - layer * 0.35) - layer * 0.05 * u, pz - q * 0.08 * u - layer * 0.07 * u]);
        w.push(span * 0.42 * Math.pow(1 - q * 0.85, 0.7) * (1 - layer * 0.2));
      }
      m.ribbon(pts, w, [0, 1, 0], layer ? shade(base, 0.85) : base, { colTip: tip });
    }
    // Hueso/brazo del ala.
    m.limb(px, py, pz, px + s * span * 0.55, py + span * 0.28, pz - 0.03 * u, 0.018 * u, 0.01 * u, shade(dk, 1.1), { seg: 5 });
    out.push({ m, pivot: [px, py, pz], anim: s < 0 ? 'wingL' : 'wingR' });
  }
  return out;
}

function armor(m: MeshBuilder, a: Anchors, dk: RGB, accent: RGB): void {
  const u = a.hr / 0.15, metal = mix(shade(dk, 1.1), [0.55, 0.57, 0.64], 0.55);
  for (const s of [-1, 1]) {
    m.ball(s * a.half * 0.95, a.backY - 0.03, a.shoulderZ, 0.1 * u, 0.055 * u, 0.12 * u, metal, { seg: 9, ring: 6 });
    m.ball(s * a.half * 1.05, a.backY - 0.07 * u, a.shoulderZ, 0.075 * u, 0.04 * u, 0.1 * u, shade(metal, 0.85), { seg: 8, ring: 5 });
    cone(m, s * a.half * 1.0, a.backY - 0.02, a.shoulderZ, 0.1 * u, 0.03 * u, accent, s * 0.5, 0);
  }
  // Peto y cresta de casco.
  m.ball(0, a.backY - a.half * 0.9, a.shoulderZ + a.hr * 0.9, a.half * 0.7, a.half * 0.45, 0.07 * u, metal, { seg: 9, ring: 6 });
  m.ball(0, a.head[1] + a.hr * 0.7, a.head[2] - a.hr * 0.15, 0.045 * u, 0.04 * u, a.hr * 0.9, metal, { seg: 7, ring: 5 });
}

function aura(m: MeshBuilder, a: Anchors, t: PetTraits, shiny: boolean): void {
  const f = m.count, u = a.hr / 0.15;
  const seed = t.seed;
  const orbs = (col: RGB, n: number, rad: number): void => {
    for (let i = 0; i < n; i++) {
      const an = (i / n) * 6.28 + (seed % 7), h = a.backY + 0.05 + ((i * 37 + seed) % 10) * 0.03 * u;
      m.ball(Math.cos(an) * rad * u, h, a.shoulderZ + Math.sin(an) * rad * u, 0.03 * u, 0.03 * u, 0.03 * u, col, { seg: 6, ring: 4 });
    }
  };
  switch (t.aura) {
    case 'none': return;
    case 'orbs': orbs(rot(WATER, shiny), 4, 0.42); break;
    case 'embers': orbs(rot(FIRE2, shiny), 6, 0.4); break;
    case 'halo': {
      const y = a.head[1] + a.hr * 1.55;
      m.lathe(a.head[0], a.head[2] - a.hr * 0.3, [[0.2 * u, y], [0.22 * u, y + 0.015], [0.24 * u, y], [0.22 * u, y - 0.015]], rot(GLOW, shiny), { seg: 18 });
      orbs(rot(GLOW, shiny), 3, 0.45);
      break;
    }
    case 'wisps':
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * 0.28 * u;
        m.limb(x, a.backY - 0.05, a.shoulderZ - 0.2 * u * i * 0.4, x * 1.2, a.backY + 0.2 * u, a.shoulderZ - 0.28 * u, 0.04 * u, 0.004, rot(WISP, shiny), { seg: 6 });
      }
      break;
  }
  emi(m, f);
}

/** Construye los adornos y las proporciones para una forma. `null` si no hay rasgos. */
export function buildForm(shape: string, look: FormLook, hk = 1): Form | null {
  const t = look.traits;
  if (!t) return null;
  const a = anchorsFor(shape, hk);
  const main = hexRgb(look.main), dk = hexRgb(look.dark), ac = hexRgb(look.accent);
  const shiny = !!t.shiny;
  const body = mk();
  const horn = mix(IVORY, ac, 0.25);
  horns(body, a, t, t.build === 'cria' ? horn : shade(horn, 0.95), ac);
  backFeatures(body, a, t, main, dk, ac, shiny);
  if (t.armor) armor(body, a, dk, ac);
  aura(body, a, t, shiny);
  if (shiny) {
    const f = body.count;
    for (let i = 0; i < 3; i++) body.ball((i - 1) * 0.3 * (a.hr / 0.15), a.backY + 0.35 * (a.hr / 0.15) + i * 0.03, a.shoulderZ + (i % 2 ? 0.12 : -0.1), 0.022, 0.022, 0.022, [1, 1, 0.9], { seg: 5, ring: 3 });
    emi(body, f);
  }
  const parts: FormPart[] = [];
  if (body.count > 0) parts.push({ m: body, pivot: [0, 0, 0], anim: 'body' });
  const tp = tailTip(a, t, ac, dk, shiny);
  if (tp) parts.push(tp);
  const wt = t.element === 'luz' ? 'luz' : t.element === 'sombra' ? 'oscuro' : t.element === 'fuego' ? 'fuego' : 'otro';
  if (!FLYING.has(shape)) parts.push(...wingParts(a, t, ac, dk, main, shiny, wt));
  const wid = t.build === 'cria' ? 1.12 : t.build === 'robusto' ? 1.16 : t.build === 'esbelto' ? 0.9 : 1;
  const hgt = t.build === 'cria' ? 0.92 : t.build === 'robusto' ? 1.0 : t.build === 'esbelto' ? 1.1 : 1;
  const len = t.build === 'cria' ? 0.92 : t.build === 'robusto' ? 1.06 : t.build === 'esbelto' ? 1.1 : 1;
  return { sx: t.size * wid, sy: t.size * hgt, sz: t.size * len, parts };
}

/** Factor de cabeza según la complexión (la cría tiene la cabeza grande). */
export function headFactor(t: PetTraits | undefined): number {
  return !t ? 1 : t.build === 'cria' ? 1.3 : t.build === 'robusto' ? 1.08 : t.build === 'esbelto' ? 0.94 : 1;
}
