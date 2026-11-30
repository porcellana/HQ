/** v0.33.1: criaturas con brillo en los ojos, movimiento secundario y destellos con estilo. */
import { describe, expect, it } from 'vitest';
import { rigPose, type AnimState } from '@/gfx/world3d/anim';
import { BEAST_SHAPES, beastRig, humanoidRig } from '@/gfx/world3d/models';
import { STRIDE } from '@/gfx/world3d/mesh';
import { bounceCurve, burstSprites, burstStyleOf, type BurstStyle } from '@/gfx/world3d/fx3d';

const look = { main: '#8a6a4a', dark: '#4a3a2a', accent: '#d8c8a0' };
const human = humanoidRig({ skin: '#d9a67a', hair: '#333', cloth: '#a33', clothDark: '#611', pants: '#222' });

describe('v0.33.1 mallas', () => {
  it('todas las formas tienen índices/normales válidos', () => {
    for (const sh of BEAST_SHAPES) {
      const rig = beastRig(sh, look);
      for (const p of rig.parts) {
        const m = p.mesh;
        expect(m.length % STRIDE).toBe(0);
        for (let i = 0; i < m.length; i += STRIDE) {
          expect(Number.isFinite(m[i]! + m[i + 1]! + m[i + 2]!)).toBe(true);
          const n = Math.hypot(m[i + 3]!, m[i + 4]!, m[i + 5]!);
          expect(n === 0 || Math.abs(n - 1) < 0.05).toBe(true);
        }
      }
    }
  });
});

describe('v0.33.1 animación', () => {
  const states: AnimState[] = ['idle', 'walk', 'attack', 'hurt', 'die', 'cheer', 'defend'];
  it('poses finitas y la inercia mueve la cola', () => {
    const wolf = beastRig('lobo', look);
    for (const st of states) for (const k of [0, 0.5, 1]) {
      const p = rigPose(wolf, { state: st, k, time: 3.1, walkT: 2, walk: st === 'walk' ? 1 : 0, seed: 2 });
      expect(Number.isFinite(p.tail.rz + p.head.rx + p.body.sy + p.body.rz)).toBe(true);
    }
    const a = rigPose(wolf, { state: 'idle', k: 0, time: 1, walkT: 0, walk: 0, seed: 1 });
    const b = rigPose(wolf, { state: 'idle', k: 0, time: 2.2, walkT: 0, walk: 0, seed: 1 });
    expect(a.tail.rz).not.toBe(b.tail.rz);
  });
  it('el humano mira a los lados en reposo', () => {
    const zs = new Set<number>();
    for (let t = 0; t < 6; t += 0.3) zs.add(Math.round(rigPose(human, { state: 'idle', k: 0, time: t, walkT: 0, walk: 0, seed: 1 }).head.rz * 100));
    expect(zs.size).toBeGreaterThan(5);
  });
  it('rebote amortiguado: vuelve a 0 y cada rebote es menor', () => {
    expect(bounceCurve(0)).toBeCloseTo(0);
    expect(bounceCurve(0.25)).toBeCloseTo(1, 1);
    expect(bounceCurve(1)).toBe(0);
    expect(bounceCurve(0.5)).toBeLessThan(0.5);
  });
});

describe('v0.33.1 destellos con estilo', () => {
  it('cada estilo emite sprites finitos y se apaga al final', () => {
    const styles: BurstStyle[] = ['plain', 'dust', 'coin', 'leaf', 'rock', 'level', 'chest', 'loot', 'quest'];
    for (const st of styles) {
      let n = 0;
      for (const k of [0.05, 0.4, 0.8]) burstSprites(0, 0, 0, 1, k, [1, 1, 1], (x, y, z, s, a) => { n++; expect(Number.isFinite(x + y + z + s + a)).toBe(true); }, st);
      expect(n).toBeGreaterThan(0);
      expect(burstSprites(0, 0, 0, 1, 1, [1, 1, 1], () => {}, st)).toBeLessThanOrEqual(0 + 40);
    }
    expect(burstStyleOf(1.5)).toBe('level');
    expect(burstStyleOf(1)).toBe('plain');
  });
});

import { stepDustColor } from '@/game/game';
describe('v0.33.1 polvo de pasos', () => {
  it('color según suelo', () => {
    expect(stepDustColor('snow')).toBe('#f0f6ff');
    expect(stepDustColor('grass')).toBe('#8cc860');
    expect(stepDustColor(undefined)).toBe('#c8c0b4');
  });
  it('capa de druida y bardo', () => {
    for (const ov of ['druida', 'bardo']) expect(humanoidRig({ skin: '#d9a67a', hair: '#333', cloth: '#a33', clothDark: '#611', pants: '#222', overlay: ov } as never).parts.some((p) => p.anim === 'cape')).toBe(true);
  });
});
