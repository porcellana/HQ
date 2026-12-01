/** v0.21: lanzar desde el mapa (alcance, línea de visión, objetivos, apertura con/sin sorpresa, coste único). */
import { describe, expect, it } from 'vitest';
import { getClass, getEnemy } from '@/data/registry';
import { Rng } from '@/engine/rng';
import { Battle } from '@/game/battle/battle';
import { createEnemy } from '@/game/combat/entities';
import { Game } from '@/game/game';
import { addItem, equip } from '@/game/items/inventory';
import { createItem } from '@/game/items/items';
import { ELEMENT_COLOR, MAP_RANGE_MAX, MELEE_REACH, actionBlocked, defaultPreview, elementOf, mapActions, reachTargets, skillOffensive, skillReach } from '@/game/ranged';
import { recalcPlayer } from '@/game/state';
import { testState } from './helpers';

const mk = (x: number, y: number, id = 'goblin', seed = 1) => createEnemy(getEnemy(id)!, x, y, new Rng(seed));
const env = (los = true, vis = true) => ({ los: () => los, visible: () => vis });

describe('alcance y acciones del mapa', () => {
  it('habilidades ofensivas con su alcance; las de apoyo no cuentan', () => {
    const cls = getClass('clerigo');
    const sk = (id: string) => cls.skills.find((s) => s.id === id)!;
    const llama = cls.skills.find((s) => s.range === 5 && skillOffensive(s))!;
    expect(skillReach(llama)).toBe(5);
    expect(cls.skills.filter((s) => s.effects.some((e) => e.type === 'buff')).every((s) => !skillOffensive(s))).toBe(true);
    expect(skillReach({ ...llama, range: 1 })).toBe(MELEE_REACH);
    expect(skillReach({ ...llama, range: 20 })).toBe(MAP_RANGE_MAX);
    void sk;
  });
  it('mapActions: hechizos del mago con elemento, sin curas ni buffs', () => {
    const st = testState('mago');
    st.player.level = 10;
    const acts = mapActions(st, getClass('mago'));
    expect(acts.length).toBeGreaterThan(2);
    expect(acts.every((a) => a.kind === 'skill' ? a.reach >= MELEE_REACH : true)).toBe(true);
    expect(acts.some((a) => a.element === 'fuego')).toBe(true);
    expect(acts.some((a) => a.area)).toBe(true);
  });
  it('arma a distancia y arrojadizos añaden acciones; el cuerpo a cuerpo no dispara', () => {
    const st = testState('guerrero');
    expect(mapActions(st, getClass('guerrero')).some((a) => a.kind === 'attack')).toBe(false);
    const arco = createItem('arco_corto', 'comun', new Rng(1));
    addItem(st.player, arco);
    equip(st.player, arco.uid);
    addItem(st.player, createItem('bomba_fuego', 'comun', new Rng(2), { qty: 2 }));
    const acts = mapActions(st, getClass('guerrero'));
    const atk = acts.find((a) => a.kind === 'attack')!;
    expect(atk.reach).toBe(5);
    const bomb = acts.find((a) => a.kind === 'item')!;
    expect(bomb.element).toBe('fuego');
    expect(bomb.qty).toBe(2);
    expect(defaultPreview(acts)).toBe(atk);
  });
  it('elementos y colores', () => {
    expect(elementOf('frio')).toBe('hielo');
    expect(elementOf('cortante')).toBe('neutro');
    expect(ELEMENT_COLOR.fuego).not.toBe(ELEMENT_COLOR.hielo);
  });
});

describe('objetivos a tiro', () => {
  const o = { x: 10, y: 10 };
  it('radio euclídeo: la diagonal lejana queda fuera aunque Chebyshev diga que sí', () => {
    const a = mk(14, 10), b = mk(14, 14), c = mk(16, 10);
    const t = reachTargets(o, [c, b, a], 5, env());
    expect(t).toEqual([a]);
  });
  it('línea de visión y niebla; los pegados no la necesitan; los muertos no cuentan', () => {
    const far = mk(14, 10), near = mk(11, 10), dead = mk(12, 10);
    dead.hp = 0;
    expect(reachTargets(o, [far], 5, env(false))).toEqual([]);
    expect(reachTargets(o, [near], 5, env(false))).toEqual([near]);
    expect(reachTargets(o, [far], 5, env(true, false))).toEqual([]);
    expect(reachTargets(o, [dead], 5, env())).toEqual([]);
  });
  it('ordenados por cercanía y motivo de bloqueo', () => {
    const a = mk(13, 10), b = mk(11, 11);
    expect(reachTargets(o, [a, b], 6, env())[0]).toBe(b);
    const act = { kind: 'skill', id: 'x', name: 'x', icon: '', reach: 5, element: 'fuego', area: false, cost: 4 } as const;
    expect(actionBlocked(act, false, [{ e: 1, dist: 2, ok: true }])).toMatch(/Falta/);
    expect(actionBlocked(act, true, [])).toMatch(/Nadie/);
    expect(actionBlocked(act, true, [{ e: 1, dist: 2, ok: true }])).toBeNull();
  });
});

describe('apertura en batalla', () => {
  const flame = () => getClass('clerigo').skills.find((s) => s.id === 'juicio_divino')!;
  const setup = (surprised: boolean, seed = 3) => {
    const st = testState('clerigo', seed);
    st.player.level = 15;
    recalcPlayer(st.player);
    const e = mk(5, 5, 'goblin', seed);
    e.hp = e.maxHp = 500;
    const b = new Battle({ state: st, rng: new Rng(seed), enemies: [e], ...(surprised ? { surprise: { foes: [e.uid] } } : {}), opener: { kind: 'skill', id: flame().id, targetUid: e.uid } });
    return { st, e, b };
  };
  it('se resuelve en el primer step, una sola vez, y gasta coste y recarga una vez', () => {
    const { st, e, b } = setup(false);
    const slots0 = st.player.res!.slots[3]!;
    expect(e.hp).toBe(500);
    b.step();
    expect(e.hp).toBeLessThan(500);
    expect(st.player.res!.slots[3]).toBe(slots0 - 1);
    expect(b.openerError).toBeNull();
    // El turno sigue intacto: ahora te toca elegir y tienes una acción completa.
    for (let i = 0; i < 10 && !b.awaiting && !b.ended; i++) b.step();
    expect(b.awaiting?.id).toBe('player');
    expect(st.player.res!.slots[3]).toBe(slots0 - 1);
  });
  it('contra sorprendido hace más daño (+50 %) que sin sorpresa', () => {
    const dmg = (s: boolean) => {
      let sum = 0;
      for (let i = 0; i < 60; i++) {
        const { e, b } = setup(s, i + 1);
        b.step();
        sum += 500 - e.hp;
      }
      return sum;
    };
    expect(dmg(true)).toBeGreaterThan(dmg(false) * 1.25);
  });
  it('con el enemigo alerta no hay sorpresa pero la acción es gratis igualmente', () => {
    const { b, e } = setup(false);
    expect(b.opening).toBeNull();
    b.step();
    expect(e.hp).toBeLessThan(500);
    expect(b.get(`e${e.uid}`)!.surprised).toBe(false);
  });
  it('sin recurso suficiente la apertura falla con aviso y no cobra nada', () => {
    const st = testState('clerigo');
    st.player.level = 15;
    recalcPlayer(st.player);
    st.player.res!.slots = [0, 0, 0, 0, 0];
    const e = mk(5, 5);
    const b = new Battle({ state: st, rng: new Rng(1), enemies: [e], opener: { kind: 'skill', id: flame().id, targetUid: e.uid } });
    b.step();
    expect(b.openerError).toMatch(/Sin ranuras/);
    expect(e.hp).toBe(e.maxHp);
  });
  it('ataque con arco y bomba como apertura', () => {
    const st = testState('guerrero');
    const arco = createItem('arco_corto', 'comun', new Rng(1));
    addItem(st.player, arco);
    equip(st.player, arco.uid);
    const bomba = createItem('bomba_fuego', 'comun', new Rng(2), { qty: 2 });
    addItem(st.player, bomba);
    const e1 = mk(5, 5, 'goblin', 1), e2 = mk(6, 5, 'goblin', 2);
    e1.hp = e1.maxHp = e2.hp = e2.maxHp = 500;
    const b1 = new Battle({ state: st, rng: new Rng(1), enemies: [e1], opener: { kind: 'attack', id: 'arma', targetUid: e1.uid } });
    b1.step();
    expect(b1.openerError).toBeNull();
    const b2 = new Battle({ state: st, rng: new Rng(2), enemies: [e2], opener: { kind: 'item', id: st.player.inventory.find((x) => x.id === 'bomba_fuego')!.uid, targetUid: e2.uid } });
    b2.step();
    expect(b2.openerError).toBeNull();
    expect(e2.hp).toBeLessThan(500);
    expect(st.player.inventory.find((x) => x.id === 'bomba_fuego')!.qty).toBe(1);
  });
  it('un hechizo de área alcanza a todo el grupo cercano', () => {
    const st = testState('mago');
    st.player.level = 10;
    recalcPlayer(st.player);
    const area = getClass('mago').skills.find((s) => s.target === 'area' && st.player.level >= s.unlockLevel)!;
    const es = [mk(5, 5, 'goblin', 1), mk(6, 5, 'goblin', 2), mk(7, 5, 'goblin', 3)];
    for (const e of es) e.hp = e.maxHp = 500;
    const b = new Battle({ state: st, rng: new Rng(4), enemies: es, opener: { kind: 'skill', id: area.id, targetUid: es[0]!.uid } });
    b.step();
    expect(es.filter((e) => e.hp < 500).length).toBeGreaterThanOrEqual(2);
  });
});

describe('Game: apuntar y lanzar', () => {
  const mkGame = () => {
    const st = testState('clerigo');
    st.player.level = 6;
    st.player.mp = st.player.maxMp = 40;
    const g = new Game(st);
    g.enemies.length = 0;
    return g;
  };
  it('sin objetivo no entra en modo apuntar; con uno lo marca solo; Lanzar inicia la batalla con apertura', () => {
    const g = mkGame();
    const act = g.mapActions().find((a) => a.kind === 'skill' && a.reach === 5)!;
    expect(g.startAim(act)).toMatch(/Nadie a tiro/);
    expect(g.aim).toBeNull();
    const p = g.playerPos;
    const spot = [[4, 0], [-4, 0], [0, 4], [0, -4], [3, 3]].map(([dx, dy]) => ({ x: p.x + dx!, y: p.y + dy! })).find((q) => g.zone.isWalkable(q.x, q.y) && g.los(p, q));
    expect(spot).toBeTruthy();
    const e = mk(spot!.x, spot!.y);
    g.enemies.push(e);
    expect(g.startAim(act)).toBeNull();
    expect(g.aim?.target).toBe(e);
    expect(g.rangeView()?.targets).toContain(e);
    expect(g.castFromMap()).toBeNull();
    const hp0 = e.hp;
    expect(g.pendingBattle?.battle).toBeTruthy();
    expect(e.hp).toBeLessThan(hp0 + 1);
    expect(g.aim).toBeNull();
  });
  it('v0.36: con varios objetivos, tocar a uno lo selecciona y un segundo toque lanza', () => {
    const g = mkGame();
    const act = g.mapActions().find((a) => a.kind === 'skill' && a.reach === 5)!;
    const p = g.playerPos;
    const spots = [[4, 0], [-4, 0], [0, 4], [0, -4], [3, 3], [-3, -3], [3, -3], [-3, 3]]
      .map(([dx, dy]) => ({ x: p.x + dx!, y: p.y + dy! }))
      .filter((q) => g.zone.isWalkable(q.x, q.y) && g.los(p, q));
    expect(spots.length).toBeGreaterThanOrEqual(2);
    const es = spots.slice(0, 2).map((q, i) => mk(q.x, q.y, 'goblin', i + 1));
    g.enemies.push(...es);
    expect(g.startAim(act)).toBeNull();
    expect(g.aim?.target).toBe([...es].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0]);
    g.tapTile(es[1]!.x, es[1]!.y);
    expect(g.pendingBattle).toBeNull();
    expect(g.aim?.target).toBe(es[1]);
    g.tapTile(es[1]!.x, es[1]!.y);
    expect(g.pendingBattle?.battle).toBeTruthy();
    expect(g.aim).toBeNull();
  });
  it('sin maná no se puede apuntar y cancelar limpia el modo', () => {
    const g = mkGame();
    g.state.player.level = 15;
    recalcPlayer(g.state.player);
    g.state.player.res!.slots = [0, 0, 0, 0, 0];
    const act = g.mapActions().find((a) => a.kind === 'skill' && a.id === 'juicio_divino')!;
    expect(g.startAim(act)).toMatch(/Sin ranuras/);
    g.state.player.res!.slots[3] = 1;
    const p = g.playerPos;
    const q = { x: p.x + 3, y: p.y };
    if (g.zone.isWalkable(q.x, q.y) && g.los(p, q)) {
      g.enemies.push(mk(q.x, q.y));
      expect(g.startAim(act)).toBeNull();
      g.cancelAim();
      expect(g.aim).toBeNull();
    }
  });
  it('setPreview: el desplegable pide el anillo por defecto y se apaga al cerrar', () => {
    const g = mkGame();
    g.setPreview(true);
    expect(g.preview?.reach).toBe(5);
    expect(g.rangeView()?.reach).toBe(5);
    g.setPreview(false);
    expect(g.rangeView()).toBeNull();
  });
});
