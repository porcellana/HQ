/** Llamas y humo con forma real (puro): lenguas de sprites apilados con degradado y parpadeo. */
import { flicker } from './daycycle';

export type SpriteSink = (x: number, y: number, z: number, size: number, alpha: number, r: number, g: number, b: number) => void;

/** Número de sprites que emite una llama (para presupuestar). */
export const FLAME_SPRITES = 6;

/** Llama de base (x,y,z): cono de 4 niveles que se estrecha, se inclina con el viento y se aviva y apaga. */
export function flameSprites(t: number, seed: number, x: number, y: number, z: number, size: number, out: SpriteSink): void {
  const f = flicker(t, seed);
  const sw = Math.sin(t * 5.1 + seed * 3.7), sw2 = Math.sin(t * 8.3 + seed * 1.3);
  for (let i = 0; i < 4; i++) {
    const u = i / 3;
    const h = y + size * (0.1 + u * 1.05) * f;
    const dx = sw * 0.05 * size * u * u + sw2 * 0.02 * size * u;
    const dz = Math.cos(t * 4.4 + seed) * 0.04 * size * u * u;
    const sz = size * (0.62 - u * 0.4) * (0.9 + 0.15 * sw2);
    // rojo en la punta, naranja en medio, amarillo-blanco en la base.
    out(x + dx, h, z + dz, sz, 0.55 - u * 0.2, 1, 0.38 + (1 - u) * 0.5, 0.06 + (1 - u) * 0.3);
  }
  out(x, y + size * 0.12, z, size * 0.34, 0.5, 1, 0.95, 0.7);
  out(x + sw * 0.03 * size, y + size * 0.55 * f, z, size * 0.2, 0.35, 1, 0.9, 0.5);
}

/** Humo de chimenea: bocanadas que suben, crecen y se desvanecen (n puff por columna). */
export function smokeSprites(t: number, seed: number, x: number, y: number, z: number, wind: number, out: SpriteSink, puffs = 4): void {
  for (let i = 0; i < puffs; i++) {
    const ph = (t * 0.22 + i / puffs + seed * 0.37) % 1;
    const drift = ph * ph * 0.9 * wind;
    out(x + drift + Math.sin(ph * 6 + seed) * 0.05, y + ph * 1.5, z + Math.cos(ph * 5 + seed) * 0.04, 0.22 + ph * 0.5, 0.2 * Math.sin(Math.PI * Math.min(1, ph)) , 0.36, 0.35, 0.36);
  }
}
