/** v0.21.1: captura de bestias — resolución pura (sacudidas según la probabilidad), aplicación a equipo/granja y piezas de la cinemática. */
import { describe, expect, it } from 'vitest';
import { PET_TEAM_MAX } from '@/data/config/pet_team';
import { Rng } from '@/engine/rng';
import { Game } from '@/game/game';
import { addItem } from '@/game/items/inventory';
import { createItem } from '@/game/items/items';
import { attemptCapture, captureTip, rollCapture, shakesFor } from '@/game/pets/capture';
import * as Pets from '@/game/pets/pets';
import { DEFAULT_SETTINGS } from '@/game/settings';
import { ABSORB, TYPE_PALETTE, captureStyle, captureTimeline, dropHeight, orbArc, orbKindOf, orbMeshes, shakeRoll, shardMesh, spiralMote, runeRingMesh } from '@/gfx/world3d/capture3d';
import { STRIDE } from '@/gfx/world3d/mesh';
import { testState } from './helpers';

describe('resolver la captura (pura)', () => {
  it('éxito si la tirada es menor que la probabilidad', () => {
    expect(rollCapture(0.5, { next: () => 0.1 }).success).toBe(true);
    expect(rollCapture(0.5, { next: () => 0.9 }).success).toBe(false);
  });

  it('las sacudidas de un fallo crecen con lo cerca que estuvo la tirada', () => {
    const chance = 0.3;
    expect(shakesFor(chance, 0.99, false)).toBe(1);
    expect(shakesFor(chance, 0.6, false)).toBe(2);
    expect(shakesFor(chance, 0.33, false)).toBe(3);
    let last = 0;
    for (const roll of [0.95, 0.8, 0.6, 0.5, 0.33]) {
      const s = shakesFor(chance, roll, false);
      expect(s).toBeGreaterThanOrEqual(last);
      last = s;
    }
  });

  it('un éxito difícil se hace de rogar (3) y uno fácil es más rápido (2)', () => {
    expect(shakesFor(0.2, 0.1, true)).toBe(3);
    expect(shakesFor(0.9, 0.1, true)).toBe(2);
    for (const c of [0.05, 0.3, 0.6, 0.95]) for (const r of [0.01, 0.2, 0.5, 0.99]) {
      const s = shakesFor(c, r, r < c);
      expect(s).toBeGreaterThanOrEqual(1);
      expect(s).toBeLessThanOrEqual(3);
    }
  });

  it('la frecuencia de éxitos sigue a la probabilidad', () => {
    const rng = new Rng(7);
    let ok = 0;
    for (let i = 0; i < 3000; i++) if (rollCapture(0.3, rng).success) ok++;
    expect(ok / 3000).toBeGreaterThan(0.26);
    expect(ok / 3000).toBeLessThan(0.34);
  });

  it('el consejo depende de lo cerca que estuvo', () => {
    expect(captureTip(0.5, 3)).toMatch(/Casi/);
    expect(captureTip(0.2, 1)).toMatch(/menos vida/);
  });
});

describe('aplicar la captura a equipo y granja', () => {
  const sp = Pets.getSpecies('guijarrin');
  const input = (pets: Pets.PetsState, next: number) => ({ pets, species: sp, level: 4, shiny: false, hpRatio: 0.2, rng: { next: () => next }, now: 5 });

  it('éxito: la mascota entra en el equipo y queda en el bestiario', () => {
    const pets = Pets.emptyPets();
    const out = attemptCapture(input(pets, 0));
    expect(out.success).toBe(true);
    expect(out.where).toBe('equipo');
    expect(pets.team).toHaveLength(1);
    expect(pets.team[0]!.level).toBe(4);
    expect(pets.caught).toContain('guijarrin');
  });

  it('equipo completo: va a la granja; granja llena: se pierde', () => {
    const pets = Pets.emptyPets();
    for (let i = 0; i < PET_TEAM_MAX; i++) Pets.addPet(pets, Pets.createPet('gotin', 3), 0);
    const out = attemptCapture(input(pets, 0));
    expect(out.where).toBe('granja');
    expect(pets.team).toHaveLength(PET_TEAM_MAX);
    expect(pets.stable).toHaveLength(1);
    const full = Pets.emptyPets();
    for (let i = 0; i < PET_TEAM_MAX; i++) Pets.addPet(full, Pets.createPet('gotin', 3), 0);
    while (full.stable.length < 200) { if (Pets.addPet(full, Pets.createPet('gotin', 3), 0) === 'lleno') break; }
    const n = full.stable.length;
    expect(attemptCapture(input(full, 0)).where).toBe('lleno');
    expect(full.stable).toHaveLength(n);
  });

  it('fallo: no cambia nada', () => {
    const pets = Pets.emptyPets();
    const out = attemptCapture(input(pets, 0.999));
    expect(out.success).toBe(false);
    expect(out.pet).toBeUndefined();
    expect(pets.team).toHaveLength(0);
    expect(pets.caught).toHaveLength(0);
  });
});

describe('la batalla emite el evento de captura', () => {
  const run = (next: number) => {
    const g = new Game(testState());
    g.enemies = [];
    addItem(g.state.player, createItem('runa_vinculo', 'comun', new Rng(1), { qty: 3 }));
    const p = g.playerPos;
    const e = g.spawnWildPet('guijarrin', { x: p.x, y: p.y - 2 })!;
    e.hp = 1;
    const b = g.beginBattle([e]);
    while (!b.awaiting && !b.ended) b.step();
    b.drain();
    (b as unknown as { rng: { next(): number } }).rng.next = () => next;
    const rune = g.state.player.inventory.find((x) => x.id === 'runa_vinculo')!;
    expect(b.useItem(rune.uid, `e${e.uid}`).ok).toBe(true);
    return { g, ev: b.drain().find((x) => x.t === 'capture') };
  };

  it('éxito: evento con sacudidas y mascota en el equipo', () => {
    const { g, ev } = run(0);
    expect(ev).toMatchObject({ t: 'capture', success: true, species: 'guijarrin', where: 'equipo' });
    expect(g.state.pets.team[0]?.species).toBe('guijarrin');
  });

  it('fallo: evento sin mascota y la bestia sigue viva', () => {
    const { g, ev } = run(0.999);
    expect(ev).toMatchObject({ t: 'capture', success: false });
    expect((ev as { shakes: number }).shakes).toBeGreaterThanOrEqual(1);
    expect(g.state.pets.team).toHaveLength(0);
  });
});

describe('piezas de la cinemática', () => {
  it('v0.26: animación ≈2-3 s + resultado ≥1,5 s; corta aún más breve', () => {
    for (const n of [1, 2, 3]) {
      const full = captureTimeline(n, 'completa').total;
      const t = captureTimeline(n, 'completa'), c = captureTimeline(n, 'corta');
      expect(full - t.result).toBeLessThanOrEqual(4.2);
      expect(full - t.result).toBeGreaterThan(2.4);
      expect(t.result).toBeGreaterThanOrEqual(1.5);
      expect(c.result).toBeGreaterThanOrEqual(1.5);
      expect(c.total - c.result).toBeLessThan((full - t.result) * 0.7);
    }
    expect(captureTimeline(3, 'sin').total).toBe(0);
    expect(captureTimeline(3, 'completa').total).toBeGreaterThan(captureTimeline(1, 'completa').total);
  });

  it('estilo por clase, tipo y rareza', () => {
    expect(orbKindOf('mago')).toBe('orbe');
    expect(orbKindOf('druida')).toBe('red');
    expect(orbKindOf('guerrero')).toBe('runa');
    expect(captureStyle('mago', 'fuego', 'comun', false).spect).toBe(0);
    expect(captureStyle('mago', 'fuego', 'epico', false).spect).toBe(2);
    expect(captureStyle('mago', 'fuego', 'epico', true).spect).toBe(3);
    expect(captureStyle('mago', 'fuego', 'raro', false).light).not.toBe(captureStyle('mago', 'fuego', 'comun', false).light);
    for (const t of Object.keys(TYPE_PALETTE) as Array<keyof typeof TYPE_PALETTE>) expect(ABSORB[t]).toBeTruthy();
  });

  it('el arco acaba en el objetivo y la caída en el suelo', () => {
    const a = orbArc(1, [0, 1, 0], [5, 0.5, 2], 1);
    expect(a[0]).toBeCloseTo(5);
    expect(a[1]).toBeCloseTo(0.5);
    expect(orbArc(0.5, [0, 1, 0], [5, 0.5, 2], 1)[1]).toBeGreaterThan(1);
    expect(dropHeight(0, 1, 0.2)).toBeCloseTo(1);
    expect(dropHeight(0.62, 1, 0.2)).toBeCloseTo(0.2);
    expect(Math.abs(shakeRoll(1))).toBeLessThan(0.05);
  });

  it('la espiral de absorción converge en la runa', () => {
    const from: [number, number, number] = [0, 1, 0], to: [number, number, number] = [3, 0.3, 1];
    const tr = ABSORB.agua;
    let near = 0;
    for (let i = 0; i < 40; i++) {
      let last = null as ReturnType<typeof spiralMote>;
      for (let k = 0; k <= 1; k += 0.005) last = spiralMote(k, i, from, to, tr, 0.13) ?? last;
      if (last) { expect(Math.hypot(last.p[0] - to[0], last.p[2] - to[2])).toBeLessThan(0.5); near++; }
    }
    expect(near).toBeGreaterThan(0);
  });

  it('las mallas de la runa existen y están bien formadas', () => {
    for (const cls of ['guerrero', 'mago', 'druida']) {
      const m = orbMeshes(captureStyle(cls, 'rayo', 'raro', false));
      for (const a of [m.top, m.bottom, m.trim]) {
        expect(a.length).toBeGreaterThan(0);
        expect(a.length % STRIDE).toBe(0);
      }
    }
    expect(shardMesh(captureStyle('mago', 'luz', 'comun', false), 2).length % STRIDE).toBe(0);
    expect(runeRingMesh('#ffd870').length % STRIDE).toBe(0);
  });

  it('ajuste por defecto: animaciones completas', () => {
    expect(DEFAULT_SETTINGS.captureAnim).toBe('completa');
  });
});
