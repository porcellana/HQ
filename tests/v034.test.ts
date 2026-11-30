import { describe, expect, it } from 'vitest';
import { classPortraitPose, rigPose } from '@/gfx/world3d/anim';
import { backdropLayers, backdropMesh, floorDetailMesh, ridgeHeight } from '@/gfx/world3d/backdrop';
import { beastRig, humanoidRig, type Rig } from '@/gfx/world3d/models';
import { STRIDE } from '@/gfx/world3d/mesh';
import { hash01, npcHumanLook, tint, tradeOf } from '@/gfx/npcstyle';
import { portraitStyle } from '@/gfx/portraitstyle';
import { damageScale, numMotion, rankOf, tierMote } from '@/gfx/battleFx';
import { barPercent, countDuration, countUpValue } from '@/ui/microfx';
import { ENEMIES } from '@/data/registry';

function checkMesh(a: Float32Array): void {
  expect(a.length % (STRIDE * 3)).toBe(0);
  let bad = 0;
  for (let i = 0; i < a.length; i += STRIDE) {
    for (let j = 0; j < STRIDE; j++) if (!Number.isFinite(a[i + j])) bad++;
    if (Math.abs(Math.hypot(a[i + 3]!, a[i + 4]!, a[i + 5]!) - 1) > 0.02) bad++;
  }
  expect(bad).toBe(0);
}
const checkRig = (r: Rig): void => { expect(r.parts.length).toBeGreaterThan(0); for (const p of r.parts) checkMesh(p.mesh); };

const base = { skin: '#d9a67a', hair: '#3a2418', cloth: '#7a5a3a', clothDark: '#3a2a20', pants: '#3a2a20' };

describe('v0.34: PNJ por oficio', () => {
  it('deduce el oficio del título', () => {
    expect(tradeOf('Herrera')).toBe('herrero');
    expect(tradeOf('Tabernero')).toBe('posadera');
    expect(tradeOf('Guardia de la puerta')).toBe('guardia');
    expect(tradeOf('Maga de los Arcanos')).toBe('mago');
    expect(tradeOf('Mercader ambulante')).toBe('mercader');
    expect(tradeOf('Niña curiosa')).toBe('nino');
    expect(tradeOf('Anciano sabio')).toBe('anciano');
    expect(tradeOf('Sacerdotisa')).toBe('sacerdotisa');
    expect(tradeOf('Pescador')).toBe('pescador');
    expect(tradeOf('Vecino')).toBeUndefined();
  });
  it('variación determinista por semilla y dentro de rango', () => {
    const a = npcHumanLook(base, 'Vecino', 'aldea:vecino1'), b = npcHumanLook(base, 'Vecino', 'aldea:vecino1');
    expect(a).toEqual(b);
    const sc = new Set<number>();
    for (let i = 0; i < 20; i++) { const l = npcHumanLook({ ...base, hair: undefined }, undefined, `n${i}`); sc.add(l.scale!); expect(l.scale!).toBeGreaterThanOrEqual(0.95); expect(l.scale!).toBeLessThanOrEqual(1.05); }
    expect(sc.size).toBeGreaterThan(5);
    expect(hash01('x', 1)).not.toBe(hash01('x', 2));
    expect(tint('#808080', 0.1)).toBe('#8d8d8d');
  });
  it('todos los oficios generan mallas válidas', () => {
    for (const tr of ['herrero', 'posadera', 'guardia', 'mago', 'mercader', 'nino', 'anciano', 'sacerdotisa', 'pescador']) {
      const l = npcHumanLook(base, tr, `x:${tr}`);
      checkRig(humanoidRig(l));
    }
  });
  it('el niño es más bajo que el adulto', () => {
    expect(humanoidRig({ ...base, trade: 'nino' }).height).toBeLessThan(humanoidRig({ ...base }).height);
  });
});

describe('v0.34: retratos y poses por clase', () => {
  it('cada clase tiene pose y estilo propios', () => {
    const rig = humanoidRig({ ...base, overlay: 'guerrero' });
    const seen = new Set<string>();
    for (const k of ['guerrero', 'barbaro', 'mago', 'picaro', 'clerigo', 'explorador', 'druida', 'bardo']) {
      const p = rigPose(rig, { state: 'idle', k: 0, time: 0.4, walkT: 0, walk: 0, seed: 1 });
      classPortraitPose(p, k);
      seen.add(`${p.arms.l.rx}|${p.arms.r.rx}|${p.head.rz}`);
      expect(portraitStyle(k).bg).toHaveLength(2);
    }
    expect(seen.size).toBe(8);
  });
});

describe('v0.34: enemigos por familia', () => {
  it('todos los enemigos (con rasgos de familia) generan mallas válidas', () => {
    for (const d of ENEMIES.values()) {
      const lk = d.look;
      checkRig(beastRig(lk.shape, lk, lk.overlay, { family: d.family, boss: d.boss, crown: lk.crown }));
    }
  });
  it('los jefes añaden piezas (aura y corona)', () => {
    const lk = { shape: 'goblin', main: '#4a7a2a', dark: '#2a4a1a', accent: '#8a6a2a' };
    const n = beastRig('goblin', lk, undefined, { family: 'goblinoide' }).parts.length;
    expect(beastRig('goblin', lk, undefined, { family: 'goblinoide', boss: true }).parts.length).toBeGreaterThan(n);
  });
  it('rango: jefe 2, élite por nivel, resto 0', () => {
    expect(rankOf({ boss: true, level: 1 })).toBe(2);
    expect(rankOf({ level: 7, partyLevel: 1 })).toBe(1);
    expect(rankOf({ level: 3, partyLevel: 3 })).toBe(0);
    const p = tierMote(0, 4, 1, 1, 2);
    expect(p.y).toBeGreaterThanOrEqual(0.2);
  });
});

describe('v0.34: números de daño', () => {
  it('escala crece con el golpe relativo y está acotada', () => {
    expect(damageScale(1, 100)).toBeLessThan(damageScale(50, 100));
    expect(damageScale(500, 100)).toBeCloseTo(1.6, 5);
    expect(damageScale(0, 100)).toBeCloseTo(0.85, 5);
  });
  it('movimiento: sube, rebota, se desvanece al final', () => {
    const a = numMotion('crit', 0.05, 1.2, 1.8), b = numMotion('crit', 0.9, 1.2, 1.8), c = numMotion('dmg', 1.0, 1.0, 1.3);
    expect(a.dy).toBeLessThan(0);
    expect(b.dy).toBeLessThan(a.dy);
    expect(a.scale).toBeGreaterThan(1);
    expect(numMotion('dmg', 0.9, 1, 1.3).alpha).toBeLessThan(1);
    expect(c.alpha).toBeCloseTo(0, 5);
    for (let t = 0; t < 1.3; t += 0.05) { const m = numMotion('dmg', t, 1.3, 1.5, 0.5); expect(Number.isFinite(m.dx + m.dy + m.scale)).toBe(true); expect(m.scale).toBeGreaterThan(0); }
  });
});

describe('v0.34: fondo y microanimaciones', () => {
  it('capas de fondo por bioma y mallas válidas y deterministas', () => {
    expect(backdropLayers('cueva')).toHaveLength(0);
    expect(backdropLayers('montana').length).toBeGreaterThan(1);
    const o = { biome: 'bosque', theme: undefined, seed: 5, night: 0, fog: [0.6, 0.7, 0.8] as [number, number, number], density: 1 };
    const a = backdropMesh(o), b = backdropMesh(o);
    expect(a.length).toBeGreaterThan(0);
    expect(Array.from(a)).toEqual(Array.from(b));
    checkMesh(a);
    checkMesh(backdropMesh({ ...o, biome: 'puerto' }));
    for (const biome of ['pradera', 'montana', 'cueva', 'cripta']) checkMesh(floorDetailMesh(biome, undefined, 3, 1, 36, 22));
    checkMesh(floorDetailMesh('pradera', 'nieve', 3, 1, 36, 22));
    expect(floorDetailMesh('pradera', undefined, 3, 0.4, 36, 22).length).toBeLessThan(floorDetailMesh('pradera', undefined, 3, 1, 36, 22).length);
    const h = ridgeHeight(10, 1, 0, 1);
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThanOrEqual(1);
  });
  it('conteo: extremos, monotonía y duración acotada', () => {
    expect(countUpValue(10, 50, 0)).toBe(10);
    expect(countUpValue(10, 50, 1)).toBe(50);
    expect(countUpValue(50, 10, 1)).toBe(10);
    let prev = 10;
    for (let k = 0; k <= 1; k += 0.1) { const v = countUpValue(10, 50, k); expect(v).toBeGreaterThanOrEqual(prev); prev = v; }
    expect(countDuration(0, 1e9)).toBe(700);
    expect(barPercent('width: 42.5%;')).toBe(42.5);
    expect(barPercent('')).toBeNull();
  });
});
