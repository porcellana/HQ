/**
 * Decorado lejano y detalles del suelo de la batalla (puro: sólo mallas). Siluetas de montañas,
 * colinas, bosques lejanos, dunas o velas según el bioma, y pequeños detalles sobre el suelo
 * (briznas, flores, guijarros, montículos de nieve, juncos, huesos). Una sola malla cada uno.
 */
import { hash2, hexRgb, MeshBuilder, mix, shade, STRIDE, type RGB } from './mesh';

export interface BackdropOpts { biome: string; theme?: string | undefined; seed: number; night: number; fog: RGB; density: number }

const lerpc = (a: RGB, b: RGB, k: number): RGB => mix(a, b, k);

/** Perfil de cresta (altura en x) con ruido de valor suave; picos si `peak`. */
export function ridgeHeight(x: number, seed: number, layer: number, peak: number): number {
  const f = 0.11 + layer * 0.02;
  const n = (u: number): number => {
    const i = Math.floor(u), t = u - Math.floor(u), s = t * t * (3 - 2 * t);
    return hash2(i, layer, seed) * (1 - s) + hash2(i + 1, layer, seed) * s;
  };
  const base = n(x * f) * 0.65 + n(x * f * 2.3 + 7) * 0.35;
  const sharp = peak > 0 ? Math.pow(base, 1 + peak) : base;
  return sharp;
}

interface Layer { z: number; h: number; col: string; peak: number; x0: number; x1: number; trees?: boolean; snow?: boolean }

/** Capas del fondo para cada bioma (vacío en interiores y cuevas: el muro ya cierra la escena). */
export function backdropLayers(biome: string, theme?: string): Layer[] {
  const snow = theme === 'nieve', sand = theme === 'desierto', swamp = theme === 'pantano';
  switch (biome) {
    case 'montana':
      return [
        { z: -7, h: 4.2, col: snow ? '#b8c8dc' : '#7a7e8c', peak: 1.4, x0: -20, x1: 56, snow: true },
        { z: -16, h: 8, col: snow ? '#d0dcea' : '#8a8ea0', peak: 1.8, x0: -30, x1: 66, snow: true },
        { z: -26, h: 12, col: '#a8b0c4', peak: 1.2, x0: -40, x1: 76 },
      ];
    case 'bosque':
      return [
        { z: -5, h: 2.6, col: snow ? '#8aa0a8' : swamp ? '#3a4a34' : '#2e5a34', peak: 0.2, x0: -16, x1: 52, trees: true },
        { z: -13, h: 4.6, col: snow ? '#b0c0cc' : swamp ? '#566448' : '#4a7a4c', peak: 0.1, x0: -26, x1: 62, trees: true },
        { z: -24, h: 7, col: snow ? '#c8d4e0' : '#7a9a8a', peak: 0.5, x0: -40, x1: 76 },
      ];
    case 'pradera':
      return [
        { z: -7, h: 2.2, col: sand ? '#d8b878' : snow ? '#d4dee8' : '#6a9a52', peak: 0, x0: -20, x1: 56 },
        { z: -16, h: 4, col: sand ? '#caa468' : snow ? '#bccadc' : '#7aa86a', peak: 0.3, x0: -30, x1: 66 },
        { z: -28, h: 7, col: sand ? '#b89a68' : '#98b0a8', peak: 0.9, x0: -40, x1: 76 },
      ];
    case 'puerto':
      return [{ z: -16, h: 2.4, col: '#8aa4b8', peak: 0.2, x0: -30, x1: 66 }, { z: -30, h: 6, col: '#a8b8cc', peak: 1, x0: -44, x1: 80 }];
    case 'aldea':
      return [{ z: -12, h: 5, col: '#7a9a6a', peak: 0.2, x0: -24, x1: 60, trees: true }, { z: -24, h: 8, col: '#98aab0', peak: 0.8, x0: -40, x1: 76 }];
    default:
      return [];
  }
}

/** Malla de siluetas lejanas (una sola, sin sombras propias; el color ya viene atenuado hacia la niebla). */
export function backdropMesh(o: BackdropOpts): Float32Array {
  const layers = backdropLayers(o.biome, o.theme);
  const m = new MeshBuilder();
  const dim = 1 - o.night * 0.55;
  layers.forEach((L, li) => {
    const base = hexRgb(L.col);
    const fade = Math.min(0.85, 0.22 + li * 0.22);
    const col = shade(lerpc(base, o.fog, fade), dim);
    const top = shade(col, 1.12), bot = shade(col, 0.82);
    const step = L.trees ? 1.4 : 2.2;
    const pts: Array<[number, number]> = [];
    for (let x = L.x0; x <= L.x1; x += step) pts.push([x, ridgeHeight(x, o.seed, li, L.peak) * L.h + 0.2]);
    const nl = Math.hypot(0.1, 0.35, 1), nrm = [0.1 / nl, 0.35 / nl, 1 / nl];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, h0] = pts[i]!, [x1, h1] = pts[i + 1]!;
      const a = [x0, -0.6, L.z], b = [x1, -0.6, L.z], c = [x1, h1, L.z], d = [x0, h0, L.z];
      // Cumbres nevadas: el color de los vértices altos vira a blanco (sin piezas extra).
      const capc = (h: number): RGB => (L.snow ? mix(top, shade(lerpc(hexRgb('#f4f8ff'), o.fog, fade * 0.6), dim), Math.max(0, Math.min(1, (h / L.h - 0.45) * 3))) : top);
      const c0 = capc(h0), c1 = capc(h1);
      m.triN(a, b, c, nrm, nrm, nrm, bot, bot, c1);
      m.triN(a, c, d, nrm, nrm, nrm, bot, c1, c0);
      if (L.trees && (i % 2 === 0)) {
        const tc = shade(col, 0.82 + hash2(i, li, o.seed + 3) * 0.2);
        const hx = x0 + step * 0.5, hy = (h0 + h1) / 2;
        const th = 0.9 + hash2(i, li, o.seed + 5) * 0.9 + li * 0.4;
        const f0 = m.count;
        m.lathe(0, 0, [[0.55 + li * 0.15, 0], [0.4, th * 0.4], [0.2, th * 0.75], [0, th]], tc, { seg: 5 });
        m.rotate(f0, 0, 0, 0, 0, 0, hx, hy - 0.05, L.z + 0.4);
      }
    }
  });
  if (o.biome === 'puerto') {
    // Velas lejanas sobre el mar.
    for (let i = 0; i < 4; i++) {
      const x = 4 + i * 9 + hash2(i, 1, o.seed) * 4, z = -10 - (i % 2) * 6;
      const sail = shade(lerpc(hexRgb('#f2ece0'), o.fog, 0.45), 1 - o.night * 0.5);
      m.limb(x, 0, z, x, 2.6, z, 0.05, 0.04, shade(sail, 0.6), { seg: 4 });
      m.triN([x, 2.5, z + 0.05], [x + 1.1, 0.8, z + 0.05], [x, 0.7, z + 0.05], [0, 0.196, 0.98], [0, 0.196, 0.98], [0, 0.196, 0.98], sail, shade(sail, 0.9), shade(sail, 0.85));
      m.rbox(x, 0.2, z, 1.6, 0.35, 0.5, shade(sail, 0.55), { r: 0.1 });
    }
  }
  return m.toArray();
}

/** Detalles pequeños del suelo (n escala con la densidad de calidad). Posiciones fuera del centro de la acción. */
export function floorDetailMesh(biome: string, theme: string | undefined, seed: number, density: number, w: number, h: number): Float32Array {
  const m = new MeshBuilder();
  const r = (i: number, s: number): number => hash2(i, s, seed + 91);
  const snow = theme === 'nieve', sand = theme === 'desierto', swamp = theme === 'pantano';
  const cave = biome === 'cueva' || biome === 'cripta' || biome === 'galerias';
  const N = Math.round(70 * Math.max(0.3, density));
  for (let i = 0; i < N; i++) {
    const x = 4.5 + r(i, 1) * (w - 9), z = 9 + r(i, 2) * (h - 11);
    // Respeta un óvalo central ligero: los combatientes quedan casi despejados.
    const cx = (x - w / 2) / (w * 0.3), cz = (z - 14) / 4.2;
    if (cx * cx + cz * cz < 0.5 && r(i, 3) < 0.7) continue;
    const kind = r(i, 4), s = 0.7 + r(i, 5) * 0.7;
    const rot = r(i, 6) * 6.28;
    const f = m.count;
    if (cave) {
      m.ball(0, 0.03 * s, 0, 0.09 * s, 0.05 * s, 0.08 * s, shade(hexRgb(biome === 'cripta' ? '#6a6070' : '#6a6460'), 0.8 + kind * 0.4), { seg: 6, ring: 4, wob: 0.15, seed: i });
      if (biome === 'cripta' && kind > 0.8) m.limb(0, 0.02, 0, 0.14, 0.05, 0.03, 0.018, 0.018, hexRgb('#e0d8c0'), { seg: 4 });
    } else if (snow) {
      m.ball(0, 0.0, 0, 0.2 * s, 0.07 * s, 0.17 * s, hexRgb(kind < 0.7 ? '#f4f8ff' : '#dfe8f4'), { seg: 7, ring: 4, lo: 1, hi: 1.1 });
      if (kind > 0.85) m.ball(0.12, 0.02, 0.05, 0.05, 0.04, 0.05, hexRgb('#7a7e8a'), { seg: 5, ring: 3 });
    } else if (sand) {
      m.ball(0, 0.0, 0, 0.26 * s, 0.035 * s, 0.1 * s, hexRgb(kind < 0.6 ? '#d6b878' : '#c4a468'), { seg: 7, ring: 3, lo: 1, hi: 1.1 });
      if (kind > 0.8) m.ball(0, 0.03, 0, 0.06, 0.045, 0.05, hexRgb('#9a8466'), { seg: 5, ring: 3 });
    } else if (swamp && kind < 0.5) {
      for (let j = 0; j < 4; j++) m.limb(Math.cos(j * 1.6) * 0.05, 0, Math.sin(j * 1.6) * 0.05, Math.cos(j * 1.6) * 0.09, 0.32 * s + j * 0.03, Math.sin(j * 1.6) * 0.09, 0.012, 0.004, hexRgb('#6a7a3a'), { seg: 4, sway: 1 });
      m.ball(0.02, 0.34 * s, 0, 0.022, 0.05, 0.022, hexRgb('#6a4a2a'), { seg: 5, ring: 4 });
    } else if (kind < 0.5) {
      for (let j = 0; j < 4; j++) {
        const a = j * 1.57 + rot;
        m.limb(0, 0, 0, Math.cos(a) * 0.07, 0.2 * s, Math.sin(a) * 0.07, 0.016, 0.003, hexRgb(j % 2 ? '#7ab45a' : '#5a9a46'), { seg: 4, sway: 1 });
      }
    } else if (kind < 0.62 && biome !== 'montana') {
      m.limb(0, 0, 0, 0, 0.14 * s, 0, 0.008, 0.008, hexRgb('#5a8a3a'), { seg: 4, sway: 0.6 });
      const pet = ['#f0e060', '#f08ab0', '#ffffff', '#a0b0ff'][Math.floor(r(i, 7) * 4)]!;
      m.ball(0, 0.16 * s, 0, 0.04, 0.025, 0.04, hexRgb(pet), { seg: 6, ring: 4 });
      m.ball(0, 0.17 * s, 0, 0.014, 0.012, 0.014, hexRgb('#d09020'), { seg: 4, ring: 3 });
    } else {
      m.ball(0, 0.02 * s, 0, 0.08 * s, 0.045 * s, 0.065 * s, shade(hexRgb(biome === 'montana' ? '#8a8a90' : '#8a8478'), 0.85 + kind * 0.3), { seg: 6, ring: 4, wob: 0.12, seed: i });
    }
    m.rotate(f, 0, rot, 0, 0, 0, x, 0.0, z);
  }
  return m.toArray();
}

/** Número de triángulos de una malla. */
export const triCount = (a: Float32Array): number => a.length / STRIDE / 3;
