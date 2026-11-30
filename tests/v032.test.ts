import { describe, expect, it } from 'vitest';
import { WEATHERS, WeatherFx, pickWeather, weatherLook, weatherTint, dayNumber } from '@/gfx/world3d/weather';
import { STATIC_MODELS, staticModel, humanoidRig, hairStyleOf } from '@/gfx/world3d/models';
import { burstSprites } from '@/gfx/world3d/fx3d';
import { STRIDE } from '@/gfx/world3d/mesh';

const st = (o: Partial<{ enclosed: boolean; snowy: boolean; particles: string; lush: boolean }> = {}) => ({ enclosed: false, snowy: false, particles: 'polen' as const, lush: true, ...o }) as never;

describe('clima', () => {
  it('es determinista por zona y día, y varía con el día', () => {
    expect(pickWeather(st(), 'w_1_1', 100)).toBe(pickWeather(st(), 'w_1_1', 100));
    const seen = new Set<string>();
    for (let d = 0; d < 400; d++) seen.add(pickWeather(st(), 'w_3_2', d * 300));
    expect(seen.has('despejado')).toBe(true);
    expect(seen.size).toBeGreaterThan(2);
  });
  it('interiores sin clima, nieve sólo en zonas nevadas, arena en desiertos', () => {
    for (let d = 0; d < 200; d++) {
      expect(pickWeather(st({ enclosed: true }), 'x', d * 300)).toBe('despejado');
      expect(pickWeather(st(), 'x', d * 300)).not.toBe('nieve');
      expect(['nieve', 'niebla', 'despejado']).toContain(pickWeather(st({ snowy: true }), 'y', d * 300));
      expect(['arena', 'despejado']).toContain(pickWeather(st({ particles: 'polvo' }), 'z', d * 300));
    }
    expect(dayNumber(0)).toBe(0);
  });
  it('looks coherentes y tinte dentro de rango', () => {
    for (const w of WEATHERS) {
      const l = weatherLook(w);
      expect(l.dark).toBeGreaterThanOrEqual(0); expect(l.dark).toBeLessThanOrEqual(1);
      expect(l.fogMul).toBeGreaterThanOrEqual(1);
      for (const v of weatherTint([0.5, 0.6, 0.9], w)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    }
    expect(weatherLook('tormenta').lightning).toBeGreaterThan(0);
  });
  it('partículas: no superan el objetivo, siguen en pantalla y hay relámpagos en tormenta', () => {
    const fx = new WeatherFx();
    fx.set('tormenta');
    let flashes = 0, prev = 0;
    for (let i = 0; i < 60 * 40; i++) {
      fx.update(1 / 60, 1);
      expect(fx.drops.length).toBeLessThanOrEqual(260);
      if (fx.flash > prev + 0.3) flashes++;
      prev = fx.flash;
    }
    expect(fx.drops.length).toBe(260);
    expect(flashes).toBeGreaterThan(1);
    for (const d of fx.drops) { expect(d.y).toBeLessThan(1.1); expect(d.x).toBeLessThan(1.2); }
    fx.set('despejado');
    fx.update(0.1, 1);
    expect(fx.drops.length).toBe(0);
    const low = new WeatherFx(); low.set('lluvia'); for (let i = 0; i < 300; i++) low.update(1 / 60, 0.35);
    expect(low.drops.length).toBeLessThan(150 * 0.4);
  });
});

describe('modelos nuevos', () => {
  it('árboles nuevos: mallas válidas, normales unitarias, versión @lo más ligera', () => {
    for (const id of ['tree3', 'tree4', 'tree5']) {
      expect(STATIC_MODELS).toContain(id);
      const m = staticModel(id)!;
      expect(m.length % (STRIDE * 3)).toBe(0);
      for (let i = 0; i < m.length; i += STRIDE) {
        expect(Number.isFinite(m[i]!) && Number.isFinite(m[i + 1]!) && Number.isFinite(m[i + 2]!)).toBe(true);
        expect(Math.hypot(m[i + 3]!, m[i + 4]!, m[i + 5]!)).toBeGreaterThan(0.98);
        expect(Math.hypot(m[i + 3]!, m[i + 4]!, m[i + 5]!)).toBeLessThan(1.02);
      }
      expect(staticModel(`${id}@lo`)!.length).toBeLessThanOrEqual(m.length);
    }
  });
  it('humanoides: capa por clase con anim cape, peinados estables, mallas válidas', () => {
    const base = { skin: '#d9a67a', hair: '#3a2418', cloth: '#aa3333', clothDark: '#772222', pants: '#333' };
    for (const ov of ['guerrero', 'barbaro', 'mago', 'picaro', 'clerigo', 'explorador', 'druida', 'bardo']) {
      const rig = humanoidRig({ ...base, overlay: ov });
      const cape = rig.parts.filter((p) => p.anim === 'cape');
      if (ov !== 'druida' && ov !== 'bardo') expect(cape.length).toBe(1);
      for (const p of rig.parts) {
        expect(p.mesh.length % (STRIDE * 3)).toBe(0);
        for (let i = 0; i < p.mesh.length; i++) expect(Number.isFinite(p.mesh[i]!)).toBe(true);
      }
    }
    expect(hairStyleOf('#abc')).toBe(hairStyleOf('#abc'));
    expect(new Set(['#3a2418', '#c8a050', '#8a3a22', '#e8e4dc', '#222', '#999'].map(hairStyleOf)).size).toBeGreaterThan(1);
  }, 30000);
});

describe('burstSprites', () => {
  it('chispas acotadas, opacidad 0..1 y el burst grande añade anillo y columna', () => {
    let small = 0, big = 0;
    for (let k = 0.05; k < 1; k += 0.1) {
      const chk = (x: number, y: number, z: number, s: number, a: number): void => { expect(Number.isFinite(x + y + z)).toBe(true); expect(s).toBeGreaterThan(0); expect(a).toBeGreaterThanOrEqual(0); expect(a).toBeLessThanOrEqual(1); };
      small += burstSprites(0, 0, 0, 0.8, k, [1, 1, 1], chk);
      big += burstSprites(0, 0, 0, 1.5, k, [1, 1, 1], chk);
    }
    expect(big).toBeGreaterThan(small * 2);
    expect(burstSprites(0, 0, 0, 1, 1.2, [1, 1, 1], () => { throw new Error('no debe dibujar'); })).toBe(0);
  });
});
