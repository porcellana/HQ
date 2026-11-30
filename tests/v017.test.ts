import { describe, expect, it } from 'vitest';
import { CLASSES, ITEMS } from '@/data/registry';
import { createItem, itemDef } from '@/game/items/items';
import { Rng } from '@/engine/rng';
import {
  ITEM_CATS, SKILL_CATS, describeAttack, describeItem, describePetMove, describeSkill, describeStatus, diceRange, diceText, filterByCat, fleeChance,
  itemCategory, rangeText, skillCategory, skillTargetOf, usedCats,
} from '@/game/battle/describe';
import { LEVEL_COLOR, levelOf, levelTone, unitInfo } from '@/game/battle/info';
import { Game } from '@/game/game';
import { ENEMIES, PET_MOVES } from '@/data/registry';
import { derive } from '@/game/rules/derived';
import { abilityModifier } from '@/game/rules/dice';
import { testState } from './helpers';

describe('dados y rangos', () => {
  it('calcula mínimo, máximo y media', () => {
    expect(diceRange('2d6+3')).toEqual({ min: 5, max: 15, avg: 10 });
    expect(diceRange('1d8', 3)).toEqual({ min: 4, max: 11, avg: 7.5 });
    expect(diceRange('4')).toEqual({ min: 4, max: 4, avg: 4 });
    expect(diceText('1d8', 3)).toBe('1d8+3');
    expect(diceText('2d4+2', -1)).toBe('2d4+1');
    expect(rangeText({ min: 4, max: 11, avg: 7.5 })).toBe('4–11 · media 7,5');
  });
});

describe('describeEffect con estadísticas reales', () => {
  const g = new Game(testState('mago', 3));
  const p = g.state.player;
  p.level = 6;
  const d = derive(p);

  it('hechizo: dados + modificador, CD y rango', () => {
    const sk = CLASSES.get('mago')!.skills.find((s) => s.id === 'bola_de_fuego')!;
    const c = describeSkill(p, sk);
    const mod = abilityModifier(d.stats.INT);
    expect(c.lines[0]!.text).toContain(`Daño 4d6${mod > 0 ? `+${mod}` : ''}`);
    expect(c.lines.some((l) => l.text.startsWith(`CD ${8 + 3 + mod} salvación DES`))).toBe(true);
    expect(c.target).toBe('Todos los enemigos');
    expect(c.chips.map((x) => x.text).some((t) => /Ranura de 3.er nivel/.test(t))).toBe(true);
    expect(c.lines[0]!.tone).toBe('bad');
  });

  it('ataque básico usa el arma equipada', () => {
    const c = describeAttack(p);
    expect(c.lines[0]!.text).toContain(diceText(d.weapon.dice, d.damageMod));
  });

  it('objeto: cura con rango y objetivo; bomba con estado', () => {
    const pot = createItem('pocion_curacion', 'comun', new Rng(1));
    const c = describeItem(p, pot);
    expect(c.lines[0]!.tone).toBe('good');
    expect(c.lines[0]!.text).toMatch(/^Cura \d+d\d+/);
    expect(c.target).toBe('Un aliado');
    const bombs = [...ITEMS.values()].filter((i) => i.use?.damage?.status);
    expect(bombs.length).toBeGreaterThan(0);
    const bc = describeItem(p, createItem(bombs[0]!.id, 'comun', new Rng(1)));
    expect(bc.lines.some((l) => l.tone === 'bad' && l.text.startsWith('Daño'))).toBe(true);
    expect(bc.target).toBe('Un enemigo');
  });

  it('todas las habilidades, objetos usables y órdenes de mascota se describen sin fallar', () => {
    for (const cls of CLASSES.values()) {
      const g2 = new Game(testState(cls.id, 2));
      for (const sk of cls.skills) {
        const c = describeSkill(g2.state.player, sk);
        expect(c.lines.length, `${cls.id}/${sk.id}`).toBeGreaterThan(0);
        expect(c.lines.every((l) => !/NaN|undefined/.test(l.text))).toBe(true);
      }
    }
    for (const def of ITEMS.values()) {
      const c = describeItem(p, createItem(def.id, 'comun', new Rng(2)));
      expect(c.name).toBe(def.name);
    }
    for (const m of PET_MOVES.values()) {
      const c = describePetMove(m, { atk: 12, mag: 12 });
      expect(c.lines.length, m.id).toBeGreaterThan(0);
    }
  });

  it('estados con daño por turno', () => {
    const c = describeStatus('quemado', 2);
    expect(c.lines[0]!.text).toContain('1d6');
    expect(c.chips[0]!.text).toContain('2 turnos');
  });

  it('el objetivo coincide con la lógica de la batalla', () => {
    const b = g.beginBattle([g.spawnEnemy([...ENEMIES.values()][0]!.id, g.playerPos.x + 2, g.playerPos.y)!]);
    for (const s of b.skills()) expect(skillTargetOf(p, s.skill)).toBe(s.target);
  });
});

describe('categorías y filtros', () => {
  it('cada clase tiene habilidades en varias categorías y hay ultimates', () => {
    for (const cls of CLASSES.values()) {
      const cats = new Set(cls.skills.map(skillCategory));
      expect(cats.size, cls.id).toBeGreaterThanOrEqual(2);
      expect(cats.has('ultimate'), cls.id).toBe(true);
    }
  });
  it('filtra y cuenta por categoría sin pestañas vacías', () => {
    const skills = CLASSES.get('mago')!.skills;
    const used = usedCats(skills, skillCategory, SKILL_CATS);
    expect(used.reduce((a, c) => a + c.n, 0)).toBe(skills.length);
    for (const c of used) expect(filterByCat(skills, skillCategory, c.id).length).toBe(c.n);
    expect(filterByCat(skills, skillCategory, null)).toHaveLength(skills.length);
    expect(itemCategory(itemDef(createItem('pocion_curacion', 'comun', new Rng(1))))).toBe('curar');
    const items = [...ITEMS.values()].filter((i) => i.use && !i.use.outOfCombatOnly);
    expect(usedCats(items, itemCategory, ITEM_CATS).length).toBeGreaterThanOrEqual(2);
  });
});

describe('huida y niveles', () => {
  it('probabilidad de huir', () => {
    expect(fleeChance(10, 1, 5, true)).toBe(0);
    expect(fleeChance(20, 1, 1, false)).toBeGreaterThan(fleeChance(8, 1, 6, false));
    expect(fleeChance(10, 1, 50, false)).toBe(0.05);
  });
  it('nivel de cada combatiente y color según diferencia', () => {
    const g = new Game(testState('guerrero', 5));
    g.enemies = [];
    const def = [...ENEMIES.values()][0]!;
    const e = g.spawnEnemy(def.id, g.playerPos.x + 2, g.playerPos.y + 2)!;
    const b = g.beginBattle([e]);
    expect(levelOf(b, b.player)).toBe(g.state.player.level);
    expect(levelOf(b, b.get(`e${e.uid}`)!)).toBe(e.def.level);
    expect(unitInfo(b, b.player).level).toBe(g.state.player.level);
    expect(levelTone(1, 5)).toBe('weak');
    expect(levelTone(5, 5)).toBe('even');
    expect(levelTone(9, 5)).toBe('strong');
    expect(new Set(Object.values(LEVEL_COLOR)).size).toBe(3);
  });
});
