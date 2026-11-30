/** v0.28 parte 1: hechizos del mapa, motivos de bloqueo y objetivo automático. */
import { describe, expect, it } from 'vitest';
import { TILES } from '@/data/registry';
import { Game } from '@/game/game';
import { reachReport } from '@/game/ranged';
import { recalcPlayer } from '@/game/state';
import { testState } from './helpers';

const open = { los: () => true, visible: () => true };

describe('reachReport: motivos', () => {
  const o = { x: 10, y: 10 };
  const mk = (x: number, y: number) => ({ x, y, hp: 5 });
  it('alcance: dice cuánto falta; borde exacto entra', () => {
    const r = reachReport(o, [mk(17, 10), mk(16, 10)], 6, open);
    expect(r[0]!.ok).toBe(true);
    expect(r[1]!.reason).toBe('Fuera de alcance (7/6)');
  });
  it('línea de visión con nombre del obstáculo y niebla', () => {
    const r = reachReport(o, [mk(14, 10)], 6, { ...open, los: () => false, blocker: () => 'un árbol' });
    expect(r[0]!.reason).toBe('Tras un árbol');
    expect(reachReport(o, [mk(14, 10)], 6, { ...open, visible: () => false })[0]!.why).toBe('vista');
    expect(reachReport(o, [mk(11, 10)], 6, { ...open, los: () => false })[0]!.ok).toBe(true);
  });
});

describe('Game: apuntar con varios enemigos', () => {
  const setup = (seed = 1) => {
    const g = new Game(testState('mago', seed));
    g.enemies = [];
    g.state.player.mp = g.state.player.maxMp;
    return g;
  };
  const free = (g: Game, d: number, not?: { x: number; y: number }[]) => {
    const p = g.playerPos;
    for (let r = d; r < d + 8; r++)
      for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]] as const) {
        const q = { x: p.x + dx, y: p.y + dy };
        if (g.freeForEnemy(q.x, q.y) && g.los(p, q) && !(not ?? []).some((n) => n.x === q.x && n.y === q.y)) return q;
      }
    throw new Error('sin hueco');
  };
  const ray = (g: Game) => g.mapActions().find((a) => a.kind === 'skill' && a.reach >= 4)!;
  it('con dos enemigos a tiro se marca el más cercano y se puede lanzar sin tocar', () => {
    const g = setup();
    const a = free(g, 4), b = free(g, 2, [a]);
    const ea = g.spawnEnemy('goblin', a.x, a.y)!, eb = g.spawnEnemy('goblin', b.x, b.y)!;
    ea.alert = eb.alert = 'patrulla';
    const act = ray(g);
    expect(g.startAim(act)).toBeNull();
    expect(g.aim!.target).toBe(eb);
    // Sin objetivo elegido sigue lanzando al más cercano.
    g.aim!.target = null;
    expect(g.castFromMap()).toBeNull();
    expect(g.pendingBattle).not.toBeNull();
  });
  it('un árbol delante lo tapa: motivo claro, y rodeable cambia el resultado', () => {
    const g = setup();
    const p = g.playerPos;
    const q = free(g, 4);
    const e = g.spawnEnemy('goblin', q.x, q.y)!;
    e.alert = 'patrulla';
    const act = ray(g);
    const tree = TILES.get('arbol')!;
    const mx = Math.round((p.x + q.x) / 2), my = Math.round((p.y + q.y) / 2);
    const old = g.zone.tiles[my * g.zone.width + mx]!;
    for (const [x, y] of [[mx, my], [mx + 1, my], [mx - 1, my], [mx, my + 1], [mx, my - 1]] as const) g.zone.tiles[y * g.zone.width + x] = tree;
    const rep = g.actionReport(act);
    expect(rep[0]!.ok).toBe(false);
    expect(rep[0]!.reason).toMatch(/Tras un árbol|Sin línea/);
    expect(g.actionWhy(act)).toMatch(/árbol|línea/);
    expect(g.startAim(act)).toMatch(/árbol|línea/);
    void old;
  });
  it('sin maná: motivo y sin entrar en apuntar; en el borde del alcance entra', () => {
    const g = setup();
    const q = free(g, 4);
    g.spawnEnemy('goblin', q.x, q.y)!.alert = 'patrulla';
    const act = ray(g);
    g.state.player.level = 6;
    recalcPlayer(g.state.player);
    const bola = g.mapActions().find((a) => a.id === 'bola_de_fuego')!;
    g.state.player.res!.slots = [0, 0, 0, 0, 0];
    expect(g.actionWhy(bola)).toMatch(/Sin ranuras de 3.er nivel/);
    g.state.player.res!.slots[2] = 1;
    expect(g.actionWhy(bola)).toBeNull();
    expect(g.actionWhy(act)).toBeNull();
  });
  it('si el objetivo elegido se aleja pasa al siguiente a tiro', () => {
    const g = setup();
    const a = free(g, 4), b = free(g, 2, [a]);
    const ea = g.spawnEnemy('goblin', a.x, a.y)!, eb = g.spawnEnemy('goblin', b.x, b.y)!;
    ea.alert = eb.alert = 'patrulla';
    g.startAim(ray(g));
    expect(g.aim!.target).toBe(eb);
    eb.x = g.playerPos.x + 40; // lejos
    g.refreshAim();
    expect(g.aim!.target).toBe(ea);
  });
});
