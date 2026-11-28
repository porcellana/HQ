/** v0.17: viaje rápido, atlas del mundo y capas del mapa (lógica pura). */
import { beforeEach, describe, expect, it } from 'vitest';
import { Game } from '@/game/game';
import {
  GOLD_PER_STEP, MAP_LAYERS, TURNS_PER_STEP, atlasBounds, atlasPlaces, atlasRoads, baseZoneId, checkFastTravel, defaultLayers, discoveredBases,
  fastTravelRoute, fitView, parseLayers, placeInfo, pointAlong, travelCost,
} from '@/game/world/fastTravel';
import { activateGenWorld, emptyGen, ensureZone } from '@/game/world/procgen';
import { cellId, isSettlement, placeAt } from '@/game/world/procgen/plan';
import { testState } from './helpers';

const SEED = 77;
const name = (id: string) => id;
const settlement = (skip = 0): string => {
  let n = 0;
  for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
    if (x === 0 && y >= -1 && y <= 2) continue;
    if (isSettlement(placeAt(SEED, x, y)) && n++ >= skip) return cellId(x, y);
  }
  throw new Error('sin asentamiento');
};

const base = ['aldea_brumaroja', 'paso_gris', 'puerto_ceniza'];

describe('v0.17 viaje rápido', () => {
  beforeEach(() => activateGenWorld(SEED, emptyGen()));

  it('baseZoneId quita sufijos de cueva y casa', () => {
    expect(baseZoneId('w_1_2.d')).toBe('w_1_2');
    expect(baseZoneId('w_1_2.h3')).toBe('w_1_2');
    expect(baseZoneId('aldea_brumaroja')).toBe('aldea_brumaroja');
  });

  it('solo cuentan las zonas visitadas del mundo', () => {
    const d = discoveredBases([...base, 'w_1_2.d', 'zona_inventada']);
    expect(d.has('aldea_brumaroja')).toBe(true);
    expect(d.has('w_1_2')).toBe(true);
    expect(d.has('zona_inventada')).toBe(false);
  });

  it('ruta por zonas visitadas contiguas; sin eslabón no hay ruta', () => {
    expect(fastTravelRoute(SEED, base, 'aldea_brumaroja', 'puerto_ceniza')).toEqual(['aldea_brumaroja', 'paso_gris', 'puerto_ceniza']);
    expect(fastTravelRoute(SEED, ['aldea_brumaroja', 'puerto_ceniza'], 'aldea_brumaroja', 'puerto_ceniza')).toBeNull();
    expect(fastTravelRoute(SEED, base, 'aldea_brumaroja', 'w_5_5')).toBeNull();
    expect(fastTravelRoute(SEED, base, 'aldea_brumaroja', 'aldea_brumaroja')).toEqual(['aldea_brumaroja']);
  });

  it('coste: tiempo y oro por tramo; gratis y más rápido entre asentamientos', () => {
    const wild = travelCost(SEED, ['bosque_sombrio', 'aldea_brumaroja', 'paso_gris'], name);
    expect(wild).toMatchObject({ steps: 2, turns: 2 * TURNS_PER_STEP, gold: 2 * GOLD_PER_STEP, free: false });
    const free = travelCost(SEED, ['aldea_brumaroja', 'paso_gris', 'puerto_ceniza'], name);
    expect(free.free).toBe(true);
    expect(free.gold).toBe(0);
    expect(free.turns).toBe(Math.round(2 * TURNS_PER_STEP * 0.5));
  });

  const ctx = (over: Partial<Parameters<typeof checkFastTravel>[0]> = {}) => ({
    seed: SEED, visited: base, here: 'aldea_brumaroja', kind: 'town', inBattle: false, inCombat: false, dead: false, gold: 50, to: 'paso_gris', ...over,
  });

  it('reglas: no en combate, no en mazmorra, no a sitios sin visitar, necesita oro', () => {
    expect(checkFastTravel(ctx()).ok).toBe(true);
    expect(checkFastTravel(ctx({ inBattle: true })).ok).toBe(false);
    expect(checkFastTravel(ctx({ inCombat: true })).ok).toBe(false);
    expect(checkFastTravel(ctx({ kind: 'dungeon', here: 'w_1_1.d' })).ok).toBe(false);
    expect(checkFastTravel(ctx({ to: 'w_3_3' })).reason).toMatch(/Aún no/);
    expect(checkFastTravel(ctx({ to: 'aldea_brumaroja' })).reason).toMatch(/aquí/);
    expect(checkFastTravel(ctx({ here: 'bosque_sombrio', visited: [...base, 'bosque_sombrio'], to: 'paso_gris', gold: 0 })).reason).toMatch(/monedas/);
    expect(checkFastTravel(ctx({ to: 'paso_gris.d' })).route?.at(-1)).toBe('paso_gris');
  });

  it('atlas: lugares descubiertos y vecinos en bruma; caminos solo entre descubiertos', () => {
    const pl = atlasPlaces(SEED, base, name);
    expect(pl.filter((p) => p.discovered).map((p) => p.id).sort()).toEqual([...base].sort());
    expect(pl.some((p) => !p.discovered)).toBe(true);
    const roads = atlasRoads(SEED, base);
    expect(roads.length).toBe(2);
    for (const [a, b] of roads) { expect(base).toContain(a); expect(base).toContain(b); }
    const b = atlasBounds(pl, 1);
    expect(b.x1).toBeGreaterThanOrEqual(b.x0);
    for (const p of pl) { expect(p.cx).toBeGreaterThanOrEqual(b.x0); expect(p.cy).toBeLessThanOrEqual(b.y1); }
  });

  it('ficha de lugar: bioma, tipo y punto de viaje', () => {
    const aldea = placeInfo(SEED, 'aldea_brumaroja', (i) => i, true)!;
    expect(aldea.waypoint).toBe(true);
    expect(aldea.biomeName).toBeTruthy();
    const w = placeInfo(SEED, settlement(), (i) => i, true)!;
    expect(w.waypoint).toBe(true);
    expect(placeInfo(SEED, 'no_existe', (i) => i, true)).toBeNull();
  });

  it('capas del mapa: valores por defecto y lectura tolerante', () => {
    expect(Object.keys(defaultLayers())).toEqual([...MAP_LAYERS]);
    expect(parseLayers(null).pnj).toBe(true);
    expect(parseLayers('{"pnj":false,"zzz":1,"cofres":"x"}')).toMatchObject({ pnj: false, cofres: true });
    expect(parseLayers('{roto').tiendas).toBe(true);
  });

  it('geometría: encaje de vista y punto a lo largo de la ruta', () => {
    const v = fitView(400, 800, 100, 100, 1);
    expect(v.scale).toBe(4);
    expect(v.oy).toBe(200);
    const pts = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
    expect(pointAlong(pts, 0.5)).toMatchObject({ x: 10, y: 0 });
    expect(pointAlong(pts, 1)).toMatchObject({ x: 10, y: 10 });
    expect(pointAlong(pts, 0.25).x).toBeCloseTo(5);
    expect(pointAlong([], 0.5)).toMatchObject({ x: 0 });
  });
});

describe('v0.17 Game.fastTravel', () => {
  it('cobra, avanza el tiempo y llega al punto seguro de la zona', () => {
    const st = testState('guerrero', SEED);
    const g = new Game(st);
    st.visitedZones.push('paso_gris');
    st.player.gold = 20;
    const turn = st.turn;
    const r = g.fastTravel('paso_gris');
    expect(r.ok).toBe(true);
    expect(g.zone.id).toBe('paso_gris');
    expect(st.turn).toBe(turn + (r.cost?.turns ?? 0));
    expect(st.player.gold).toBe(20 - (r.cost?.gold ?? 0));
    expect(g.zone.isWalkable(g.playerPos.x, g.playerPos.y)).toBe(true);
    expect(g.fastTravel('aldea_brumaroja').ok).toBe(true);
    expect(g.zone.id).toBe('aldea_brumaroja');
  });

  it('llega al punto seguro (caminable) de una zona generada visitada', () => {
    const st = testState('guerrero', SEED);
    const g = new Game(st);
    activateGenWorld(SEED, emptyGen());
    const def = ensureZone('w_1_0', 1)!;
    st.visitedZones.push('w_1_0');
    st.player.gold = 99;
    expect(g.fastTravel('w_1_0').ok).toBe(true);
    expect(g.zone.id).toBe(def.id);
    expect(g.zone.isWalkable(g.playerPos.x, g.playerPos.y)).toBe(true);
  });

  it('rechaza zonas sin visitar y no cobra', () => {
    const st = testState('guerrero', SEED);
    const g = new Game(st);
    const gold = st.player.gold;
    expect(g.fastTravel('puerto_ceniza').ok).toBe(false);
    expect(st.player.gold).toBe(gold);
    expect(g.zone.id).toBe('aldea_brumaroja');
  });
});
