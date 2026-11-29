/** v0.25.1: vista pura de tarjetas de mascota (equipo, huecos, herida, granja). */
import { describe, expect, it } from 'vitest';
import { farmMessage, petCardView, slotViews } from '@/game/pets/cardView';
import * as Pets from '@/game/pets/pets';

const mk = (sp = 'gotin', lv = 5) => Pets.createPet(sp, lv);

describe('tarjetas de mascota', () => {
  it('estado sano: barras y vínculo acotados', () => {
    const p = mk();
    p.xp = 3; p.bond = 130;
    const c = petCardView(p);
    expect(c.ko).toBe(false);
    expect(c.hpPct).toBeGreaterThan(0);
    expect(c.hpPct).toBeLessThanOrEqual(100);
    expect(c.bondPct).toBe(100);
    expect(c.hearts).toBe(3);
    expect(c.xpPct).toBeGreaterThanOrEqual(0);
    expect(c.species).toBe('');
  });
  it('herida: PV 0, etiqueta y revivir', () => {
    const p = mk();
    p.hp = 0; p.down = true;
    const c = petCardView(p, { onMap: true });
    expect(c.ko).toBe(true);
    expect(c.hp).toBe(0);
    expect(c.hpPct).toBe(0);
    expect(c.tags).toContain('herida');
    expect(c.tags).toContain('mapa');
    const v = slotViews([p], 3, 0, 60, 'una');
    expect(v[0]!.primary).toBe('revivir');
  });
  it('mote: guarda la especie aparte', () => {
    const p = mk();
    p.nickname = 'Chispa';
    const c = petCardView(p);
    expect(c.name).toBe('Chispa');
    expect(c.species).not.toBe('');
  });
  it('nivel máximo: XP al 100 %', () => {
    const p = mk('gotin', Pets.PET_MAX_LEVEL);
    expect(petCardView(p).xpPct).toBe(100);
    expect(petCardView(p).maxed).toBe(true);
  });
});

describe('huecos del equipo', () => {
  it('siempre 3 huecos; vacíos sin acciones; orden y mapa según ajuste', () => {
    const team = [mk(), mk('brotin')];
    const v = slotViews(team, 3, 0, 60, 'una');
    expect(v).toHaveLength(3);
    expect(v[2]!.kind).toBe('empty');
    expect(v[2]!.canUp || v[2]!.canDown || v[2]!.canDeposit).toBe(false);
    expect(v[0]!.canUp).toBe(false);
    expect(v[0]!.canDown).toBe(true);
    expect(v[1]!.canDown).toBe(false);
    expect(v.map((x) => x.onMap)).toEqual([true, false, false]);
    expect(slotViews(team, 3, 0, 60, 'todas').map((x) => x.onMap)).toEqual([true, true, false]);
    expect(slotViews(team, 3, 0, 60, 'ninguna').every((x) => !x.onMap)).toBe(true);
  });
  it('granja llena: no se puede depositar; curar solo si faltan PV', () => {
    const p = mk();
    expect(slotViews([p], 3, 60, 60, 'una')[0]!.canDeposit).toBe(false);
    expect(slotViews([p], 3, 0, 60, 'una')[0]!.primary).toBe(null);
    p.hp = 1;
    expect(slotViews([p], 3, 0, 60, 'una')[0]!.primary).toBe('curar');
  });
  it('mensaje del cuidador', () => {
    expect(farmMessage(3, 3, 0, false)).toContain('nadie');
    expect(farmMessage(3, 3, 2, true)).toContain('herida');
    expect(farmMessage(2, 3, 2, false)).toContain('Te falta 1 compañera');
    expect(farmMessage(3, 3, 2, false)).toContain('completo');
  });
});
