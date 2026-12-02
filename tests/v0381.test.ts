/** v0.38.1: el clima 2D no debe romperse con pasos de tiempo negativos o no finitos (fallo «Invalid array length» en el móvil). */
import { describe, expect, it } from 'vitest';
import { WeatherFx } from '@/gfx/world3d/weather';

describe('WeatherFx.update robusto', () => {
  for (const kind of ['lluvia', 'tormenta', 'nieve', 'niebla', 'arena', 'despejado'] as const) {
    it(`${kind}: dt negativo, NaN, enorme y densidad rara no lanzan`, () => {
      const w = new WeatherFx();
      w.set(kind);
      for (const dt of [0.016, -0.5, NaN, Infinity, -Infinity, 10, 0, 0.05, -1e-9]) {
        for (const dens of [0.35, 0.7, 1, -1, NaN]) {
          expect(() => w.update(dt, dens)).not.toThrow();
          expect(w.level).toBeGreaterThanOrEqual(0);
          expect(w.level).toBeLessThanOrEqual(1);
          expect(Number.isInteger(w.drops.length)).toBe(true);
        }
      }
    });
  }
  it('con dt negativo tras llover sigue funcionando', () => {
    const w = new WeatherFx();
    w.set('lluvia');
    for (let i = 0; i < 200; i++) w.update(0.016, 1);
    const n = w.drops.length;
    expect(n).toBeGreaterThan(0);
    w.update(-5, 1);
    expect(w.drops.length).toBeGreaterThan(0);
  });
});
