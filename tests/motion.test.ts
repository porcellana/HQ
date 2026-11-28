import { describe, expect, it } from 'vitest';
import { followK, stepCurve, STEP_SECONDS } from '@/engine/motion';

describe('motion', () => {
  it('curva: extremos y monotonía', () => {
    for (const [a, b] of [[true, true], [true, false], [false, true], [false, false]] as const) {
      expect(stepCurve(0, a, b)).toBeCloseTo(0);
      expect(stepCurve(1, a, b)).toBeCloseTo(1);
      let prev = -1;
      for (let i = 0; i <= 20; i++) {
        const f = stepCurve(i / 20, a, b);
        expect(f).toBeGreaterThanOrEqual(prev);
        prev = f;
      }
    }
  });
  it('velocidad continua al encadenar (sin rampas = lineal)', () => {
    expect(stepCurve(0.3, false, false)).toBeCloseTo(0.3);
    const v = (p: number) => (stepCurve(p + 1e-4, true, false) - stepCurve(p, true, false)) / 1e-4;
    expect(v(0.001)).toBeLessThan(0.05);
    expect(v(0.9)).toBeGreaterThan(1);
  });
  it('seguimiento exponencial', () => {
    expect(followK(0, 0.1)).toBe(0);
    expect(followK(1, 0.05)).toBeGreaterThan(0.99);
    expect(followK(0.016, 0.05)).toBeCloseTo(1 - Math.exp(-0.32), 5);
  });
  it('lenta ≈ 62% de la velocidad antigua', () => {
    expect(0.14 / STEP_SECONDS.normal).toBeGreaterThan(0.6);
    expect(0.14 / STEP_SECONDS.normal).toBeLessThan(0.65);
  });
});
