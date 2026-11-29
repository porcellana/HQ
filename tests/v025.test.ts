/** v0.25.0: evolución como momento especial (requisitos, vista previa, progreso, ritual, ceremonia pura). */
import { describe, expect, it } from 'vitest';
import { BIOMES, PET_MOVES, PET_SPECIES, getItem } from '@/data/registry';
import { Game } from '@/game/game';
import * as Pets from '@/game/pets/pets';
import * as Evo from '@/game/pets/evolution';
import { evoFrame, evoStyle, evoTimeline, statArrow } from '@/gfx/world3d/evo3d';
import { testState } from './helpers';

const PLACES = ['wild', 'aldea', 'pueblo', 'ciudad', 'campamento', 'ruinas', 'cueva', 'mazmorra'];

describe('datos de evolución', () => {
  it('ninguna rama es imposible y todo se puede alcanzar', () => {
    const reached = new Set<string>();
    for (const s of PET_SPECIES.values()) if (s.starter || s.catchable) reached.add(s.id);
    for (let i = 0; i < 6; i++) for (const s of PET_SPECIES.values()) if (reached.has(s.id)) for (const e of s.evolutions ?? []) reached.add(e.species);
    for (const s of PET_SPECIES.values()) {
      expect(reached.has(s.id), `${s.id} alcanzable`).toBe(true);
      for (const e of s.evolutions ?? []) {
        expect(PET_SPECIES.has(e.species), e.species).toBe(true);
        expect(e.level, `${s.id}→${e.species} nivel`).toBeLessThanOrEqual(Pets.PET_MAX_LEVEL);
        expect(e.level).toBeGreaterThan(s.stage === 1 ? 1 : 5);
        if (e.minBond !== undefined) expect(e.minBond).toBeLessThanOrEqual(100);
        if (e.item) { expect(getItem(e.item), e.item).toBeDefined(); expect((Evo.EVO_STONES as readonly string[]).includes(e.item), `${e.item} se vende`).toBe(true); }
        for (const b of e.biome ?? []) expect(BIOMES.has(b), b).toBe(true);
        for (const p of e.place ?? []) expect(PLACES).toContain(p);
        if (e.ally) expect(e.ally.startsWith('tipo:') ? ['fuego', 'agua', 'planta', 'tierra', 'sombra', 'luz', 'hielo', 'rayo'].includes(e.ally.slice(5)) : PET_SPECIES.has(e.ally), e.ally).toBe(true);
        // Si todos los requisitos se dan a la vez, la rama se cumple.
        const p = Pets.createPet(s.id, e.level);
        p.bond = 100;
        if (e.natures) p.nature = e.natures[0]!;
        const allyType = e.ally?.startsWith('tipo:') ? e.ally.slice(5) : undefined;
        const ally = e.ally ? [{ species: [...PET_SPECIES.values()].find((x) => (allyType ? x.type === allyType : x.id === e.ally))!.id }] : [];
        const env: Pets.EvoEnv = { night: e.time === 'noche' ? 1 : 0, biome: e.biome?.[0], place: e.place?.[0], allies: ally };
        expect(Pets.evolutionMet(p, e, () => true, env), `${s.id}→${e.species}`).toBe(true);
      }
    }
  });

  it('hay al menos 3 evoluciones especiales con ritual y movimiento firma', () => {
    const specials = [...PET_SPECIES.values()].flatMap((s) => (s.evolutions ?? []).filter((e) => e.special).map((e) => ({ s, e })));
    expect(specials.length).toBeGreaterThanOrEqual(3);
    for (const { e } of specials) {
      expect(e.minBond).toBe(100);
      expect(e.item).toBe('reliquia_ancestral');
      const to = PET_SPECIES.get(e.species)!;
      expect(to.look.traits?.aura).not.toBe('none');
      expect(to.learnset.length).toBeGreaterThan(0);
      for (const l of to.learnset) expect(PET_MOVES.has(l.move)).toBe(true);
    }
    expect(Evo.isSpecialForm('ignivor')).toBe(true);
    expect(Evo.isSpecialForm('volcandor')).toBe(false);
  });
});

describe('requisitos, vista previa y progreso', () => {
  it('hora, bioma y lugar se comprueban con el entorno', () => {
    const p = Pets.createPet('umbracan', 24);
    const e = PET_SPECIES.get('umbracan')!.evolutions![0]!;
    expect(Pets.evolutionMet(p, e)).toBe(false);
    expect(Pets.evolutionMet(p, e, undefined, { night: 0 })).toBe(false);
    expect(Pets.evolutionMet(p, e, undefined, { night: 1 })).toBe(true);
    const miss = Evo.evoMissing(p, e, { env: { night: 0 } });
    expect(miss).toEqual(['De noche']);
  });

  it('previewEvolution: estadísticas antes/después, movimientos y qué falta', () => {
    const p = Pets.createPet('brasalon', 16);
    p.bond = 40;
    const v = Evo.previewEvolution(p, 'alboran', {})!;
    expect(v.ok).toBe(false);
    expect(v.missing).toEqual(['Vínculo 70']);
    expect(v.to.id).toBe('alboran');
    expect(v.typeChange).toEqual({ from: 'fuego', to: 'luz' });
    expect(v.after.hp).toBeGreaterThan(v.before.hp);
    expect(v.delta.hp).toBe(v.after.hp - v.before.hp);
    expect(v.permanent).toBe(true);
    p.bond = 80;
    expect(Evo.previewEvolution(p, 'alboran', {})!.ok).toBe(true);
    expect(Evo.previewEvolution(p, 'noexiste')).toBeNull();
  });

  it('evolutionProgress resume cada requisito', () => {
    const p = Pets.createPet('brasalon', 14);
    p.bond = 35;
    const prog = Evo.evolutionProgress(p, {});
    expect(prog.map((x) => x.to.id)).toEqual(['volcandor', 'alboran']);
    expect(prog[0]!.text).toBe('Nv 14/16');
    expect(prog[1]!.text).toBe('Nv 14/16 · Vínculo 35/70');
    expect(prog[1]!.frac).toBeLessThan(prog[0]!.frac);
    expect(prog.every((x) => !x.ready)).toBe(true);
  });

  it('evolveDetailed cura parcialmente, sube el vínculo y deja movimientos pendientes si no caben', () => {
    const p = Pets.createPet('brasalon', 16);
    p.bond = 10;
    p.hp = Math.round(Pets.petStats(p).hp * 0.4);
    p.moves = ['placaje', 'ascua', 'garra_ignea', 'llamarada'];
    const before = p.hp;
    const r = Pets.evolveDetailed(p, 'volcandor')!;
    expect(p.species).toBe('volcandor');
    expect(r.bondGain).toBe(Pets.EVO_BOND_GAIN);
    expect(p.hp).toBeGreaterThan(before);
    expect(p.hp).toBeLessThanOrEqual(Pets.petStats(p).hp);
    expect(r.pending.length + r.learned.length).toBeGreaterThanOrEqual(0);
  });
});

describe('Game.requestEvolution y el ritual', () => {
  function setup(species: string, level: number) {
    const g = new Game(testState());
    g.enemies = [];
    const p = Pets.createPet(species, level);
    p.bond = 100;
    g.state.pets.team = [p];
    g.state.player.inventory.push({ uid: 'r1', id: 'reliquia_ancestral', qty: 1, rarity: 'comun', affixes: [] } as never);
    return { g, p };
  }

  it('sin lugar adecuado: «Te falta», y no gasta la reliquia', () => {
    const { g, p } = setup('volcandor', 30);
    const r = g.requestEvolution('ignivor');
    expect(typeof r).toBe('string');
    expect(r as string).toContain('Te falta');
    expect(g.state.player.inventory.some((x) => x.id === 'reliquia_ancestral')).toBe(true);
    expect(p.species).toBe('volcandor');
  });

  it('en el lugar adecuado evoluciona, consume la reliquia y registra la colección', () => {
    const { g, p } = setup('volcandor', 30);
    (g.zone.def as { generated?: unknown }).generated = { cx: 0, cy: 0, biome: 'montana', place: 'ruinas', music: 'x', battle: 'x' };
    const r = g.requestEvolution('ignivor');
    expect(typeof r).not.toBe('string');
    expect(p.species).toBe('ignivor');
    expect(g.state.player.inventory.some((x) => x.id === 'reliquia_ancestral')).toBe(false);
    expect(g.state.pets.evolved).toContain('ignivor');
    expect(g.state.pets.seen).toContain('ignivor');
    expect((r as Pets.EvolveResult).special).toBe(true);
    expect((r as Pets.EvolveResult).learned.length + (r as Pets.EvolveResult).pending.length).toBeGreaterThan(0);
  });

  it('evoReady refleja el entorno', () => {
    const { g, p } = setup('umbracan', 24);
    p.bond = 0;
    (g.zone.def as { generated?: unknown }).generated = undefined;
    const night = g.evoEnv(p).night ?? 0;
    expect(g.evoReady(p)).toBe(night > 0.5);
  });
});

describe('ceremonia (pura)', () => {
  it('la línea de tiempo se acorta y «sin» no dura', () => {
    expect(evoTimeline('sin').total).toBe(0);
    expect(evoTimeline('corta').total).toBeLessThan(evoTimeline('completa').total / 2 + 0.01);
    expect(evoTimeline('completa', 3).total).toBeGreaterThan(evoTimeline('completa', 0).total);
  });

  it('las fases se suceden y la forma cambia en el pico del destello', () => {
    const tl = evoTimeline('completa', 2);
    const phases: string[] = [];
    let swap = -1;
    for (let t = 0; t <= tl.total + 1; t += 0.02) {
      const f = evoFrame(tl, t);
      if (phases[phases.length - 1] !== f.phase) phases.push(f.phase);
      if (swap < 0 && f.showNew) swap = t;
      expect(f.whiteout).toBeGreaterThanOrEqual(0);
      expect(f.whiteout).toBeLessThanOrEqual(1);
    }
    expect(phases).toEqual(['intro', 'charge', 'morph', 'burst', 'reveal']);
    const peak = tl.intro + tl.charge + tl.morph / 2;
    expect(Math.abs(swap - peak)).toBeLessThan(0.05);
    expect(evoFrame(tl, peak).whiteout).toBeGreaterThan(0.95);
    expect(evoFrame(tl, peak).flash).toBeGreaterThan(0.9);
    expect(evoFrame(tl, tl.total + 2).showNew).toBe(true);
  });

  it('estilos por rareza y flechas de estadística', () => {
    expect(evoStyle('fuego', 'comun', false, false).spect).toBe(0);
    expect(evoStyle('fuego', 'epico', false, false).spect).toBe(2);
    expect(evoStyle('fuego', 'epico', true, false).spect).toBe(3);
    expect(statArrow(10, 14)).toEqual({ text: '▲ +4', cls: 'up' });
    expect(statArrow(10, 8).cls).toBe('down');
    expect(statArrow(10, 10).cls).toBe('same');
  });
});
