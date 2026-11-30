import { describe, it, expect } from 'vitest';
import { splatColor, patchTone, patchOf, groundDetail, warpPoint } from '@/gfx/world3d/groundblend';
import { extraProps } from '@/gfx/world3d/props2';
import { STRIDE } from '@/gfx/world3d/mesh';
import { instVisible } from '@/gfx/world3d/cull';

describe('v0.33 mundo', () => {
  it('ruido determinista y mezcla continua', () => {
    expect(warpPoint(3.2, 4.1, 7)).toEqual(warpPoint(3.2, 4.1, 7));
    const s = (x: number): [number, number, number] => (x < 3 ? [1, 0, 0] : [0, 0, 1]);
    const a = splatColor((x) => s(x), 2.9, 5, 1, 0.8), b = splatColor((x) => s(x), 2.9, 5, 1, 0.8);
    expect(a).toEqual(b);
    const far = splatColor((x) => s(x), 0.5, 5, 1, 0.8);
    expect(far[0]).toBeGreaterThan(0.9);
  });
  it('paletas por parches acotadas', () => {
    for (const sp of ['grass', 'dirt', 'sand', 'snow', 'mud', 'rock', 'stone']) {
      const c = patchTone([0.5, 0.5, 0.5], patchOf(sp === 'grass' ? 'grass' : sp === 'dirt' ? 'dirt' : sp === 'sand' ? 'sand' : sp === 'snow' ? 'snow' : sp === 'mud' ? 'mud' : sp === 'rock' ? 'crag' : 'cobble'), 3.3, 8.1, 5);
      for (const v of c) { expect(v).toBeGreaterThan(0.2); expect(v).toBeLessThanOrEqual(1); }
    }
  });
  it('densidad por bioma coherente', () => {
    expect(groundDetail('grass', 'bosque').fern).toBeGreaterThan(groundDetail('grass', 'prado').fern);
    expect(groundDetail('snow', 'nieve').tuft).toBe(0);
    expect(groundDetail('mud', 'pantano').mushroom).toBeGreaterThan(0);
  });
  it('mallas nuevas: índices válidos y normales unitarias', () => {
    for (const [id, f] of Object.entries(extraProps())) {
      const a = f().toArray();
      expect(a.length % (STRIDE * 3), id).toBe(0);
      for (let i = 0; i < a.length; i += STRIDE) {
        expect(Number.isFinite(a[i]! + a[i + 1]! + a[i + 2]!), id).toBe(true);
        const l = Math.hypot(a[i + 3]!, a[i + 4]!, a[i + 5]!);
        expect(Math.abs(l - 1) < 0.01 || l === 0, id).toBe(true);
      }
    }
  });
  it('LOD de detalle diminuto', () => {
    expect(instVisible('leaf', 30, { decorDist: 11, instDist: 18 })).toBe(false);
    expect(instVisible('leaf', 5, { decorDist: 11, instDist: 18 })).toBe(true);
  });
});

import { flameSprites, smokeSprites, FLAME_SPRITES } from '@/gfx/world3d/flames';
describe('llamas y humo', () => {
  it('emiten el presupuesto previsto con valores válidos', () => {
    const out: number[][] = [];
    flameSprites(1.3, 2, 0, 0, 0, 0.5, (...a) => out.push(a));
    expect(out.length).toBe(FLAME_SPRITES);
    smokeSprites(2, 1, 0, 0, 0, 1, (...a) => out.push(a), 4);
    for (const a of out) for (const v of a) expect(Number.isFinite(v)).toBe(true);
    expect(out[0]![3]).toBeGreaterThan(out[3]![3]!);
  });
});
