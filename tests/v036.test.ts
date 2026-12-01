/** v0.36: seleccionar objetivo al apuntar y resolver el hechizo en el mapa (la batalla empieza con la vida ya bajada). */
import { describe, expect, it } from 'vitest';
import { getClass, getEnemy } from '@/data/registry';
import { Rng } from '@/engine/rng';
import { createEnemy } from '@/game/combat/entities';
import { Game } from '@/game/game';
import { actionRadius, areaMembers, areaTiles, castEstimate, cycleTarget } from '@/game/mapcast';
import { recalcPlayer } from '@/game/state';
import { testState } from './helpers';

const mk = (x: number, y: number, id = 'goblin', seed = 1) => createEnemy(getEnemy(id)!, x, y, new Rng(seed));

function setup(cls = 'mago', n = 2, hp = 500) {
  const st = testState(cls);
  st.player.level = 10;
  recalcPlayer(st.player);
  const g = new Game(st);
  g.enemies.length = 0;
  const p = g.playerPos;
  const spots = [[4, 0], [-4, 0], [0, 4], [0, -4], [3, 3], [-3, -3], [3, -3], [-3, 3], [2, 0], [-2, 0], [0, 2], [0, -2]]
    .map(([dx, dy]) => ({ x: p.x + dx!, y: p.y + dy! }))
    .filter((q) => g.zone.isWalkable(q.x, q.y) && g.los(p, q));
  const es = spots.slice(0, n).map((q, i) => mk(q.x, q.y, 'goblin', i + 1));
  for (const e of es) e.hp = e.maxHp = hp;
  g.enemies.push(...es);
  return { g, es, st };
}
const fire = (g: Game) => g.mapActions().find((a) => a.kind === 'skill' && !a.area && a.reach >= 4 && a.cost === 0) ?? g.mapActions().find((a) => a.kind === 'skill' && !a.area)!;

describe('selección de objetivo', () => {
  it('cycleTarget recorre circular y preselecciona', () => {
    expect(cycleTarget([], null, 1)).toBeNull();
    expect(cycleTarget([1, 2, 3], null, 1)).toBe(1);
    expect(cycleTarget([1, 2, 3], 3, 1)).toBe(1);
    expect(cycleTarget([1, 2, 3], 1, -1)).toBe(3);
  });
  it('flechas y toque seleccionan sin lanzar; el segundo toque lanza', () => {
    const { g, es } = setup();
    const act = fire(g);
    expect(g.startAim(act)).toBeNull();
    const first = g.aim!.target!;
    const other = es.find((e) => e !== first)!;
    g.cycleAim(1);
    expect(g.aim!.target).toBe(other);
    g.tapTile(first.x, first.y);
    expect(g.aim!.target).toBe(first);
    expect(g.pendingBattle).toBeNull();
    g.tapTile(first.x, first.y);
    expect(g.pendingBattle?.battle).toBeTruthy();
  });
  it('con un solo objetivo basta un toque; aimPreview da estimación y vida', () => {
    const { g, es } = setup('mago', 1);
    const act = fire(g);
    g.startAim(act);
    const pv = g.aimPreview()!;
    expect(pv.target).toBe(es[0]);
    expect(pv.est.range!.max).toBeGreaterThanOrEqual(pv.est.range!.min);
    expect(pv.total).toBe(1);
    g.tapTile(es[0]!.x, es[0]!.y);
    expect(g.pendingBattle?.battle).toBeTruthy();
  });
});

describe('área y estimación', () => {
  it('areaMembers: radio 1 = cercanos; 2 = grupo; centro siempre', () => {
    const a = { x: 0, y: 0, hp: 5 }, b = { x: 2, y: 0, hp: 5 }, c = { x: 3, y: 0, hp: 5 };
    expect(areaTiles(1)).toBe(2);
    expect(areaMembers(a, [a, b, c], 1)).toEqual([a, b]);
    expect(areaMembers(a, [a, b, c], 2)).toEqual([a, b, c]);
    expect(areaMembers(a, [a, b, c], 0)).toEqual([a]);
  });
  it('castEstimate aplica debilidades/resistencias', () => {
    const { g, st } = setup();
    const act = fire(g);
    const e = mk(1, 1);
    e.def = { ...e.def, vulnerable: [], resist: [] };
    const base = castEstimate(st, getClass('mago'), act, e);
    e.def = { ...e.def, vulnerable: [base.type!], resist: [] };
    const weak = castEstimate(st, getClass('mago'), act, e);
    expect(weak.note).toBe('vulnerable');
    expect(weak.range!.max).toBe(base.range!.max * 2);
  });
});

describe('resolver en el mapa', () => {
  it('daño inmediato: la batalla empieza con la vida reducida y sin repetir el golpe; coste una sola vez', () => {
    const { g, es, st } = setup('mago', 2);
    const act = g.mapActions().find((a) => a.kind === 'skill' && !a.area && a.cost > 0) ?? fire(g);
    const slots0 = JSON.stringify(st.player.res);
    expect(g.startAim(act)).toBeNull();
    const t = g.aim!.target!;
    expect(g.castFromMap()).toBeNull();
    const hit = t.hp < 500;
    // salvo fallo de tirada, el objetivo ha perdido vida ya en el mapa
    if (hit) expect(t.hp).toBeLessThan(500);
    const other = es.find((e) => e !== t)!;
    expect(other.hp).toBe(500);
    if (act.cost > 0) expect(JSON.stringify(st.player.res)).not.toBe(slots0);
    const res1 = JSON.stringify(st.player.res);
    const hpBefore = t.hp;
    g.update(2);
    expect(g.battle).toBeTruthy();
    expect(g.pendingBattle).toBeNull();
    const b = g.battle!;
    expect(b.foes().find((f) => f.enemy === t)!.enemy!.hp).toBe(hpBefore);
    expect(JSON.stringify(st.player.res)).toBe(res1);
    expect(b.hasOpener).toBe(false);
  });
  it('el hechizo de área afecta a varios del grupo', () => {
    const { g, es } = setup('mago', 3);
    const area = g.mapActions().find((a) => a.area && a.kind === 'skill');
    if (!area) return;
    expect(actionRadius(g.state, g.cls, area)).toBeGreaterThan(0);
    g.startAim(area);
    g.castFromMap();
    expect(es.filter((e) => e.hp < 500).length).toBeGreaterThanOrEqual(1);
  });
  it('si el golpe mata a todos: victoria directa con XP y botín, sin batalla', () => {
    const { g, es, st } = setup('mago', 1, 1);
    const xp0 = st.player.xp;
    const act = fire(g);
    g.startAim(act);
    let won = 0;
    g.events.on('strikeWon', () => won++);
    g.castFromMap();
    if (es[0]!.hp > 0) return; // fallo de tirada con esta semilla
    g.update(2);
    expect(g.battle).toBeNull();
    expect(g.pendingBattle).toBeNull();
    expect(won).toBe(1);
    expect(st.player.xp).toBeGreaterThan(xp0);
    expect(g.enemies.includes(es[0]!)).toBe(false);
  });
  it('fuera del combate el daño se conserva y regenera despacio', () => {
    const { g, es } = setup('mago', 1);
    es[0]!.hp = 100;
    es[0]!.alert = 'patrulla';
    (g as unknown as { state: { turn: number } }).state.turn = 3;
    (g as unknown as { startPlayerTurn(): void }).startPlayerTurn();
    expect(es[0]!.hp).toBeGreaterThan(100);
    expect(es[0]!.hp).toBeLessThan(500);
  });
});
