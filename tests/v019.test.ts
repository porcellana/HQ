/** v0.19: equipo de mascotas (3), excedente a la granja, heridas y curación, reparto de XP, marcador de turnos y migración v13. */
import { describe, expect, it } from 'vitest';
import { PET_TEAM_MAX } from '@/data/config/pet_team';
import { Battle } from '@/game/battle/battle';
import { turnBarPlan } from '@/game/battle/turnbar';
import { Game } from '@/game/game';
import * as Pets from '@/game/pets/pets';
import { createItem } from '@/game/items/items';
import { addItem } from '@/game/items/inventory';
import { CURRENT_SAVE_VERSION, migrate } from '@/game/save/migrations';
import { Rng } from '@/engine/rng';
import { recalcPlayer } from '@/game/state';
import { defeat, testState } from './helpers';

const mk = (sp = 'gotin', lv = 5) => Pets.createPet(sp, lv);

describe('equipo y granja', () => {
  it('el equipo admite 3 y el excedente va a la granja', () => {
    expect(PET_TEAM_MAX).toBe(3);
    const pets = Pets.emptyPets();
    for (let i = 0; i < 3; i++) expect(Pets.addPet(pets, mk(), 0)).toBe('equipo');
    expect(Pets.addPet(pets, mk('brotin'), 0)).toBe('granja');
    expect(pets.team).toHaveLength(3);
    expect(pets.stable).toHaveLength(1);
    expect(pets.stable[0]!.restSince).toBe(0);
  });

  it('intercambiar equipo y granja; equipo lleno pide a quién cambiar', () => {
    const pets = Pets.emptyPets();
    for (let i = 0; i < 4; i++) Pets.addPet(pets, mk(i === 3 ? 'brotin' : 'gotin'), 0);
    const far = pets.stable[0]!;
    expect(Pets.withdrawPet(pets, far.uid)).toMatch(/completo/);
    const out = pets.team[1]!;
    expect(Pets.withdrawPet(pets, far.uid, out.uid)).toBeNull();
    expect(pets.team[1]).toBe(far);
    expect(pets.stable).toContain(out);
  });

  it('ordenar el equipo', () => {
    const pets = Pets.emptyPets();
    for (let i = 0; i < 3; i++) Pets.addPet(pets, mk(), 0);
    const [a, b] = pets.team;
    expect(Pets.moveInTeam(pets, a!.uid, 1)).toBe(true);
    expect(pets.team[1]).toBe(a);
    expect(pets.team[0]).toBe(b);
    expect(Pets.moveInTeam(pets, pets.team[0]!.uid, -1)).toBe(false);
  });

  it('Game: una mascota nueva con el equipo completo se queda en la granja', () => {
    const g = new Game(testState());
    g.enemies = [];
    for (let i = 0; i < 3; i++) Pets.addPet(g.state.pets, mk(), 0);
    g.rewardPet({ egg: true });
    expect(g.state.pets.team).toHaveLength(3);
    expect(g.state.pets.stable).toHaveLength(1);
  });
});

describe('heridas y curación', () => {
  it('KO no combate, no se cura con pociones y se revive con objeto', () => {
    const p = mk();
    p.hp = 0;
    Pets.settleKO(p);
    expect(Pets.isKO(p)).toBe(true);
    expect(Pets.healPetHp(p, 10)).toBe(0);
    expect(Pets.walkRegen(p, 4)).toBe(false);
    expect(Pets.revivePet(p, 0.5)).toBe(true);
    expect(p.hp).toBeGreaterThan(0);
    expect(Pets.isKO(p)).toBe(false);
    expect(Pets.revivePet(p, 0.5)).toBe(false);
  });

  it('regeneración lenta al caminar', () => {
    const p = mk();
    p.hp = 3;
    expect(Pets.walkRegen(p, 3)).toBe(false);
    expect(Pets.walkRegen(p, 4)).toBe(true);
    expect(p.hp).toBe(4);
  });

  it('objetos y habilidades sobre mascotas; la posada y el cuidador curan al equipo', () => {
    const g = new Game(testState('clerigo'));
    g.enemies = [];
    const a = mk(), b = mk('brotin');
    g.state.pets.team = [a, b];
    a.hp = 1;
    b.hp = 0;
    b.down = true;
    const pl = g.state.player;
    addItem(pl, createItem('pocion_curacion', 'comun', new Rng(1), { qty: 2 }));
    addItem(pl, createItem('pluma_fenix', 'comun', new Rng(1), { qty: 1 }));
    const pot = pl.inventory.find((i) => i.id === 'pocion_curacion')!;
    expect(g.useItemOnPet(pot.uid, a.uid)).toBeNull();
    expect(a.hp).toBeGreaterThan(1);
    expect(g.useItemOnPet(pot.uid, b.uid)).toMatch(/herida/);
    const feather = pl.inventory.find((i) => i.id === 'pluma_fenix')!;
    expect(g.useItemOnPet(feather.uid, b.uid)).toBeNull();
    expect(Pets.isKO(b)).toBe(false);
    expect(pl.inventory.some((i) => i.id === 'pluma_fenix')).toBe(false);
    // Habilidad
    pl.level = 10;
    recalcPlayer(pl);
    pl.mp = pl.maxMp;
    a.hp = 1;
    expect(g.petHealSkills().length).toBeGreaterThan(0);
    expect(g.useSkillOnPet('curar_heridas', a.uid)).toBeNull();
    expect(a.hp).toBeGreaterThan(1);
    b.hp = 0;
    b.down = true;
    expect(g.useSkillOnPet('curar_heridas', b.uid)).toMatch(/herida/);
    expect(g.useSkillOnPet('plegaria_vida', b.uid)).toBeNull();
    expect(Pets.isKO(b)).toBe(false);
    // Cuidador
    a.hp = 1;
    b.hp = 0;
    b.down = true;
    expect(g.careForPets()).toBeNull();
    expect(Pets.isKO(b)).toBe(false);
    expect(a.hp).toBe(Pets.petStats(a).hp);
  });
});

describe('batalla con equipo', () => {
  it('todas las mascotas en pie combaten; las heridas no', () => {
    const g = new Game(testState());
    g.enemies = [];
    const team = [mk(), mk('brotin'), mk('guijarrin')];
    team[2]!.hp = 0;
    team[2]!.down = true;
    g.state.pets.team = team;
    const e = g.spawnEnemy('goblin', g.playerPos.x + 2, g.playerPos.y + 2)!;
    const b = g.beginBattle([e]);
    expect(b.petCombatants()).toHaveLength(2);
    expect(b.party().filter((c) => c.kind === 'pet')).toHaveLength(2);
    expect(b.petCombatants().map((c) => c.pet)).toEqual([team[0], team[1]]);
  });

  it('una mascota que cae queda herida (no muere) y no cuenta como aliada', () => {
    const g = new Game(testState());
    g.enemies = [];
    const a = mk();
    g.state.pets.team = [a];
    const e = g.spawnEnemy('goblin', g.playerPos.x + 2, g.playerPos.y + 2)!;
    const b = g.beginBattle([e]);
    const c = b.petCombatants()[0]!;
    b.damage(c, 9999, 'cortante');
    expect(c.dead).toBe(true);
    expect(a.down).toBe(true);
    expect(a.hp).toBe(0);
    expect(b.party().some((x) => x.kind === 'pet')).toBe(false);
    expect(g.state.pets.team).toContain(a);
  });

  it('reparto de XP: completa a las que actuaron, mitad al resto', () => {
    const pets = Pets.emptyPets();
    const [a, b, c] = [mk(), mk(), mk()];
    pets.team = [a, b, c];
    const out = Pets.splitPetXp(pets, { [a.uid]: 40, [b.uid]: 31 }, 20);
    expect(out[a.uid]).toBe(40);
    expect(out[b.uid]).toBe(31);
    expect(out[c.uid]).toBe(10);
  });

  it('la XP de combate se reparte entre las que luchan', () => {
    const g = new Game(testState());
    g.enemies = [];
    const team = [mk('gotin', 1), mk('brotin', 1)];
    team[1]!.hp = 0;
    team[1]!.down = true;
    g.state.pets.team = team;
    const xp0 = team.map((p) => p.level * 100000 + p.xp);
    const e = g.spawnEnemy('goblin', g.playerPos.x + 2, g.playerPos.y + 2)!;
    defeat(g, e);
    expect(team[0]!.level * 100000 + team[0]!.xp).toBeGreaterThan(xp0[0]!);
    expect(team[1]!.level * 100000 + team[1]!.xp).toBeGreaterThanOrEqual(xp0[1]!);
  });
});

describe('mapa', () => {
  it('por defecto sólo te sigue 1; con «todas» salen escalonadas', () => {
    const g = new Game(testState());
    g.enemies = [];
    for (let i = 0; i < 3; i++) Pets.addPet(g.state.pets, mk(), 0);
    g.spawnPet();
    expect(g.petsOnMap).toBe('una');
    expect(g.mapPets).toHaveLength(1);
    g.setPetsOnMap('todas');
    expect(g.mapPets).toHaveLength(3);
    expect(new Set(g.mapPets.map((u) => `${u.x},${u.y}`)).size).toBe(3);
    g.setPetsOnMap('ninguna');
    expect(g.mapPets).toHaveLength(0);
  });
});

describe('marcador de turnos', () => {
  it('ronda actual sin repetir + sólo 2 de la siguiente', () => {
    const plan = turnBarPlan(3, ['a', 'b', 'c', 'b'], ['a', 'b', 'c', 'd']);
    expect(plan.filter((p) => p.r === 0).map((p) => p.id)).toEqual(['a', 'b', 'c']);
    expect(plan.filter((p) => p.r === 1).map((p) => p.id)).toEqual(['a', 'b']);
    expect(new Set(plan.map((p) => p.key)).size).toBe(plan.length);
    expect(plan.length).toBeLessThanOrEqual(5);
  });

  it('la batalla ofrece orden actual y siguiente sin duplicados', () => {
    const g = new Game(testState());
    g.enemies = [];
    g.state.pets.team = [mk(), mk('brotin'), mk('guijarrin')];
    const es = [g.spawnEnemy('goblin', g.playerPos.x + 2, g.playerPos.y + 2)!, g.spawnEnemy('lobo', g.playerPos.x + 3, g.playerPos.y + 2)!];
    const b: Battle = g.beginBattle(es);
    b.step();
    const evs = b.drain().filter((e) => e.t === 'turn');
    const tl = (evs[0] as { order: string[]; next: string[] });
    expect(new Set(tl.order).size).toBe(tl.order.length);
    expect(new Set(tl.next).size).toBe(tl.next.length);
    expect(tl.next.length).toBe(b.alive().length);
  });
});

describe('migración v13', () => {
  it('la activa pasa a ser la primera del equipo y las demás quedan en la granja', () => {
    expect(CURRENT_SAVE_VERSION).toBeGreaterThanOrEqual(13);
    const s = testState() as unknown as Record<string, unknown>;
    const a = mk(), b = mk('brotin');
    s['pets'] = { active: a, stable: [b], starterChosen: true, seen: ['gotin'], caught: ['gotin'] };
    const m = migrate(s, 12, 13) as { pets: { team: unknown[]; stable: unknown[]; active?: unknown } };
    expect(m.pets.team).toEqual([a]);
    expect(m.pets.stable).toEqual([b]);
    expect(m.pets.active).toBeUndefined();
    const s2 = testState() as unknown as Record<string, unknown>;
    s2['pets'] = { active: null, stable: [], starterChosen: false, seen: [], caught: [] };
    expect((migrate(s2, 12, 13) as { pets: { team: unknown[] } }).pets.team).toEqual([]);
  });
});
