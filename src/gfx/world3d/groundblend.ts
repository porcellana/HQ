/**
 * Mezcla orgánica del suelo (pura, testeable): en vez de casillas con cantos duros, cada vértice del
 * terreno toma el color de las 4 casillas vecinas con pesos deformados por ruido (bordes irregulares) y
 * un tono por parches según el material. También las densidades de detalle por bioma y material.
 */
import { hash2, mix, shade, vnoise, type RGB } from './mesh';

const sstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Punto deformado por ruido (amplitud en casillas). */
export function warpPoint(px: number, pz: number, seed: number, amp = 0.5): [number, number] {
  return [
    px + (vnoise(px * 2.3, pz * 2.3, seed + 51) - 0.5) * amp + (vnoise(px * 5.1, pz * 5.1, seed + 53) - 0.5) * amp * 0.4,
    pz + (vnoise(px * 2.3 + 17, pz * 2.3 + 5, seed + 52) - 0.5) * amp + (vnoise(px * 5.1 + 3, pz * 5.1 + 9, seed + 54) - 0.5) * amp * 0.4,
  ];
}

/**
 * Color en un punto continuo (casilla i ocupa [i, i+1]) mezclando los centros de las 4 casillas más cercanas.
 * sharp 0 = degradado lineal, 1 = borde casi nítido pero irregular.
 */
export function splatColor(sample: (tx: number, ty: number) => RGB, px: number, pz: number, seed: number, sharp: number, warp = 0.5): RGB {
  const [wx, wz] = warpPoint(px, pz, seed, warp);
  const fx = wx - 0.5, fz = wz - 0.5;
  const x0 = Math.floor(fx), z0 = Math.floor(fz);
  const k = (t: number): number => t + (sstep(0.36, 0.64, t) - t) * sharp;
  const tx = k(fx - x0), tz = k(fz - z0);
  const a = sample(x0, z0), b = sample(x0 + 1, z0), c = sample(x0, z0 + 1), d = sample(x0 + 1, z0 + 1);
  const top = mix(a, b, tx), bot = mix(c, d, tx);
  return mix(top, bot, tz);
}

/** Familias de material para el tono por parches. */
export type Patch = 'grass' | 'dirt' | 'sand' | 'snow' | 'mud' | 'rock' | 'stone' | 'none';
export function patchOf(sprite: string): Patch {
  switch (sprite) {
    case 'grass': case 'flowers': case 'tree': case 'pine': case 'bush': case 'sign': case 'lamp': case 'fence': case 'pebbles': case 'scrub': case 'log': case 'tent': return 'grass';
    case 'dirt': case 'gravel': case 'campfire': return 'dirt';
    case 'sand': case 'palm': case 'cactus': return 'sand';
    case 'snow': case 'snowPine': case 'ice': return 'snow';
    case 'mud': case 'swampWater': case 'deadTree': return 'mud';
    case 'crag': case 'caveFloor': return 'rock';
    case 'cobble': case 'stoneFloor': return 'stone';
    default: return 'none';
  }
}

const YELLOW: RGB = [1.07, 1.05, 0.8], COOL: RGB = [0.84, 0.97, 0.94], WARMER: RGB = [1.05, 0.97, 0.9], BLUE: RGB = [0.86, 0.92, 1.08];

/** Tono por parches (claro/oscuro, amarillento/azulado) de gran escala: sin repeticiones visibles. */
export function patchTone(c: RGB, p: Patch, px: number, pz: number, seed: number): RGB {
  if (p === 'none') return c;
  const big = vnoise(px * 0.16, pz * 0.16, seed + 61);
  const mid = vnoise(px * 0.5, pz * 0.5, seed + 62);
  const fine = vnoise(px * 1.7, pz * 1.7, seed + 63);
  let out = c;
  switch (p) {
    case 'grass':
      out = mix(out, YELLOW, sstep(0.58, 0.9, big) * 0.3);
      out = mix(out, COOL, sstep(0.45, 0.15, big) * 0.4);
      return shade(out, 0.88 + mid * 0.2 + (fine - 0.5) * 0.08);
    case 'dirt':
      out = mix(out, WARMER, sstep(0.6, 0.9, big) * 0.4);
      return shade(out, 0.86 + mid * 0.22 + (fine - 0.5) * 0.12);
    case 'sand':
      out = mix(out, [1.04, 0.96, 0.86], sstep(0.5, 0.8, big) * 0.5);
      return shade(out, 0.93 + mid * 0.12 + Math.sin((px + big * 3) * 9) * 0.012 * (1 + fine));
    case 'snow':
      out = mix(out, BLUE, sstep(0.45, 0.2, mid) * 0.55);
      return shade(out, 0.94 + fine * 0.08);
    case 'mud':
      return shade(mix(out, [0.85, 0.95, 0.7], sstep(0.55, 0.85, big) * 0.35), 0.8 + mid * 0.3);
    case 'rock':
      return shade(out, 0.84 + mid * 0.3 + (fine - 0.5) * 0.1);
    case 'stone':
      return shade(out, 0.88 + fine * 0.2 + (hash2(Math.floor(px * 3), Math.floor(pz * 3), seed) - 0.5) * 0.06);
    default:
      return out;
  }
}

/** Densidad por m2 de detalles del suelo por material (0..1, probabilidad por casilla). */
export interface GroundDetail { tuft: number; flower: number; pebble: number; leaf: number; sprout: number; mushroom: number; fern: number; stub: number }
export function groundDetail(sprite: string, biome: 'prado' | 'bosque' | 'desierto' | 'nieve' | 'pantano' | 'cueva'): GroundDetail {
  const z: GroundDetail = { tuft: 0, flower: 0, pebble: 0, leaf: 0, sprout: 0, mushroom: 0, fern: 0, stub: 0 };
  switch (sprite) {
    case 'grass': case 'flowers':
      if (biome === 'bosque') return { tuft: 0.55, flower: 0.03, pebble: 0.03, leaf: 0.16, sprout: 0.1, mushroom: 0.04, fern: 0.12, stub: 0.015 };
      if (biome === 'pantano') return { tuft: 0.4, flower: 0.01, pebble: 0.02, leaf: 0.03, sprout: 0.06, mushroom: 0.07, fern: 0.08, stub: 0.01 };
      if (biome === 'nieve') return { tuft: 0.15, flower: 0, pebble: 0.05, leaf: 0, sprout: 0.02, mushroom: 0, fern: 0, stub: 0 };
      return { tuft: 0.68, flower: sprite === 'flowers' ? 0.25 : 0.05, pebble: 0.03, leaf: 0.02, sprout: 0.08, mushroom: 0.015, fern: 0.02, stub: 0.004 };
    case 'dirt': case 'gravel': return { ...z, pebble: 0.2, leaf: biome === 'bosque' ? 0.08 : 0.01, sprout: 0.02 };
    case 'sand': return { ...z, pebble: 0.06, tuft: biome === 'desierto' ? 0.02 : 0.04 };
    case 'snow': return { ...z, pebble: 0.06, sprout: 0.01 };
    case 'mud': return { ...z, mushroom: 0.07, pebble: 0.05, sprout: 0.04 };
    case 'caveFloor': return { ...z, pebble: 0.07 };
    default: return z;
  }
}

/** Valores deterministas 0..1 por casilla y rama (para elegir sin repetir patrones). */
export const roll = (x: number, y: number, salt: number): number => hash2(x, y, salt);
