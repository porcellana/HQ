/** Puntos de ambiente animados (puro): goteo con ondas, rocío de cascada, burbujas de pantano y brillos. */
import type { Spot } from './terrain';

export type SpriteOut = (x: number, y: number, z: number, size: number, alpha: number, r: number, g: number, b: number) => void;

/** Presupuesto de sprites por tipo (para contar en tests y repartir por calidad). */
export const SPOT_COST: Record<Spot['k'], number> = { drip: 7, mist: 3, bubble: 2, glow: 1, puff: 2 };

/** Emite los sprites de un punto en el instante `t` (s). `rich` activa los detalles caros (ondas completas). */
export function spotSprites(t: number, sp: Spot, out: SpriteOut, rich = true): number {
  const ph = ((t / (2.6 + sp.s * 1.6) + sp.s * 7.13) % 1 + 1) % 1;
  switch (sp.k) {
    case 'drip': {
      if (ph < 0.42) {
        const u = ph / 0.42, h = 1.6 * (1 - u * u);
        out(sp.x, sp.y + h, sp.z, 0.05, 0.85, 0.7, 0.85, 1);
        return 1;
      }
      const u = (ph - 0.42) / 0.58, rad = 0.05 + 0.3 * u, a = 0.5 * (1 - u);
      const n = rich ? 6 : 3;
      for (let i = 0; i < n; i++) {
        const an = (i / n) * Math.PI * 2 + sp.s * 6;
        out(sp.x + Math.cos(an) * rad, sp.y + 0.01, sp.z + Math.sin(an) * rad * 0.8, 0.06, a, 0.7, 0.88, 1);
      }
      return n;
    }
    case 'mist': {
      for (let i = 0; i < 3; i++) {
        const p = ((t * 0.16 + sp.s + i / 3) % 1 + 1) % 1;
        out(sp.x + Math.sin(p * 5 + i + sp.s * 9) * 0.18, sp.y + p * 1.4, sp.z + Math.cos(p * 4 + i) * 0.18, 0.55 + p * 0.7, 0.2 * Math.sin(Math.PI * p), 0.78, 0.9, 1);
      }
      return 3;
    }
    case 'bubble': {
      const p = ((t * 0.4 + sp.s * 3) % 1 + 1) % 1;
      if (p < 0.8) out(sp.x + Math.sin(p * 9 + sp.s * 20) * 0.03, sp.y + p * 0.35, sp.z, 0.045 + 0.03 * p, 0.55, 0.78, 0.9, 0.6);
      else out(sp.x, sp.y + 0.3, sp.z, 0.12 * (p - 0.7) * 6, 0.3 * (1 - p) * 5, 0.8, 0.95, 0.7);
      return 1;
    }
    case 'glow': {
      const k = 0.5 + 0.5 * Math.sin(t * 1.7 + sp.s * 20);
      out(sp.x, sp.y, sp.z, 0.34 + 0.1 * k, 0.16 + 0.14 * k, sp.r ?? 0.4, sp.g ?? 0.9, sp.b ?? 1);
      return 1;
    }
    default:
      out(sp.x, sp.y + ph * 0.6, sp.z, 0.2, 0.1, 1, 1, 1);
      return 1;
  }
}
