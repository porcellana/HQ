/** v0.23: colisiones con sentido (decorados que no bloquean, conectividad garantizada) y zonas de tamaño variable. */
import { describe, expect, it } from 'vitest';
import { TILES, getZoneDef } from '@/data/registry';
import { SIZE_LIMITS, SURFACE, exitSpanFor } from '@/data/worldgen/tamanos';
import { Game } from '@/game/game';
import { MemoryStore } from '@/game/save/storage';
import { SaveManager, deflateSave, inflateSave } from '@/game/save/saveManager';
import { placeInfo, sizeIconScale, sizeLabel } from '@/game/world/fastTravel';
import { generateCell } from '@/game/world/procgen/generate';
import { activateGenWorld, emptyGen, ensureZone } from '@/game/world/procgen';
import { CORE_CELLS, DELTA, biomeAt, cellId, cellLinks, hasUnderground, isSettlement, placeAt, undergroundSizeAt, zoneSizeAt } from '@/game/world/procgen/plan';
import { exitCells, reachMask, Grid, canBlock } from '@/game/world/procgen/layout';
import { buildZone, type Zone } from '@/game/world/zone';
import { testState } from './helpers';

const SEEDS = [1, 7, 42, 1234, 99999];
const cells = (r: number): Array<[number, number]> => {
  const out: Array<[number, number]> = [];
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (!CORE_CELLS.some((c) => c.cx === x && c.cy === y)) out.push([x, y]);
  return out;
};

function flood(z: Zone, x: number, y: number): Set<number> {
  const seen = new Set<number>([y * z.width + x]);
  const q: Array<[number, number]> = [[x, y]];
  while (q.length) {
    const [cx, cy] = q.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx, ny = cy + dy;
      if (!z.inBounds(nx, ny) || seen.has(ny * z.width + nx) || !z.isWalkable(nx, ny)) continue;
      seen.add(ny * z.width + nx);
      q.push([nx, ny]);
    }
  }
  return seen;
}

describe('v0.23 colisiones: decorados', () => {
  it('lo bajo se pisa y lo macizo bloquea', () => {
    for (const id of ['arbusto', 'guijarros', 'matorral', 'tronco', 'flores', 'hierba', 'cieno']) expect(TILES.get(id)!.walkable, id).toBe(true);
    for (const id of ['arbol', 'pino', 'pino_nevado', 'pena', 'roca', 'agua', 'muro', 'tejado', 'cactus', 'palmera']) expect(TILES.get(id)!.walkable, id).toBe(false);
  });

  it('canBlock: no se puede cerrar una casilla que parte el paso, sí una esquina', () => {
    const open = new Set(['0,0', '1,0', '2,0', '0,1', '2,1', '0,2', '1,2', '2,2']); // anillo alrededor de (1,1)
    expect(canBlock((x, y) => open.has(`${x},${y}`), 1, 1)).toBe(true);
    const corridor = new Set(['1,0', '1,2']); // pasillo vertical: bloquear (1,1) lo parte
    expect(canBlock((x, y) => corridor.has(`${x},${y}`), 1, 1)).toBe(false);
    expect(canBlock(() => false, 1, 1)).toBe(false); // inaccesible
  });

  it('los bosques no forman muros continuos de árboles', () => {
    const TREES = new Set(['T', 'Y', 'P', 'y', 'F', 'c']);
    for (const seed of SEEDS) {
      for (const [x, y] of cells(4)) {
        if (placeAt(seed, x, y) !== 'wild') continue;
        const def = generateCell(seed, x, y, 5).zones[0]!;
        const rows = def.map;
        let worst = 0;
        for (let yy = 2; yy < rows.length - 2; yy++) {
          let run = 0;
          for (let xx = 2; xx < rows[yy]!.length - 2; xx++) { run = TREES.has(rows[yy]![xx]!) ? run + 1 : 0; worst = Math.max(worst, run); }
        }
        for (let xx = 2; xx < rows[0]!.length - 2; xx++) {
          let run = 0;
          for (let yy = 2; yy < rows.length - 2; yy++) { run = TREES.has(rows[yy]![xx]!) ? run + 1 : 0; worst = Math.max(worst, run); }
        }
        expect(worst, `${seed} (${x},${y}) racha de árboles`).toBeLessThanOrEqual(4);
      }
    }
  });

  it('la densidad de bloqueo es moderada y casi todo el suelo es alcanzable', () => {
    for (const seed of SEEDS) {
      for (const [x, y] of cells(4)) {
        const b = generateCell(seed, x, y, 5);
        for (const def of b.zones.filter((d) => d.kind !== 'dungeon' && d.kind !== 'interior')) {
          const z = buildZone(def);
          const first = z.exits[0]!;
          const r = flood(z, first.x, first.y);
          let walk = 0, block = 0;
          for (let yy = 1; yy < z.height - 1; yy++) for (let xx = 1; xx < z.width - 1; xx++) { if (z.isWalkable(xx, yy)) walk++; else block++; }
          expect(block / (walk + block), `${seed} ${def.id} bloqueo`).toBeLessThan(0.45);
          expect(r.size / walk, `${seed} ${def.id} bolsas aisladas`).toBeGreaterThan(0.85);
        }
      }
    }
  });
});

describe('v0.23 conectividad masiva', () => {
  it('salidas, PNJ, cofres, vetas, puertas y entradas se alcanzan desde cualquier salida (muchas semillas y tamaños)', () => {
    for (const seed of SEEDS) {
      for (const [x, y] of cells(5)) {
        const b = generateCell(seed, x, y, 4);
        for (const def of b.zones) {
          const z = buildZone(def);
          const first = z.exits[0]!;
          const r = flood(z, first.x, first.y);
          for (const e of z.exits) expect(r.has(e.y * z.width + e.x), `${seed} ${def.id} salida ${e.digit}`).toBe(true);
          for (const n of b.npcs.filter((n) => n.zone === def.id)) expect(r.has(n.y * z.width + n.x), `${seed} ${def.id} PNJ ${n.id}`).toBe(true);
          for (const f of def.features ?? []) {
            const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => r.has((f.y + dy!) * z.width + f.x + dx!));
            expect(adj, `${seed} ${def.id} ${f.kind} (${f.x},${f.y}) aislado`).toBe(true);
          }
          if (def.bossSpawn) expect(r.has(def.bossSpawn.y * z.width + def.bossSpawn.x)).toBe(true);
        }
      }
    }
  });

  it('las zonas fijas de la historia siguen conectadas', () => {
    for (const c of CORE_CELLS) {
      const z = buildZone(getZoneDef(c.zone)!);
      const first = z.exits[0]!;
      const r = flood(z, first.x, first.y);
      for (const e of z.exits) expect(r.has(e.y * z.width + e.x), `${c.zone} salida ${e.digit}`).toBe(true);
    }
  });

  it('reachMask y la apertura de pasos funcionan en una rejilla pequeña', () => {
    const g = new Grid(7, 5, ',');
    for (let y = 0; y < 5; y++) g.set(3, y, 'T');
    expect(reachMask(g, { x: 1, y: 2 })[g.k(5, 2)]).toBe(0);
  });
});

describe('v0.23 tamaño variable de zona', () => {
  it('cada zona usa su tamaño planeado, dentro de los límites y de los rangos de su tipo', () => {
    for (const seed of SEEDS) {
      for (const [x, y] of cells(4)) {
        const place = placeAt(seed, x, y);
        const def = generateCell(seed, x, y, 3).zones[0]!;
        const size = zoneSizeAt(seed, x, y);
        expect(def.map.length, `${seed} ${def.id} alto`).toBe(size.h);
        expect(def.map.every((r) => r.length === size.w), `${def.id} filas`).toBe(true);
        expect(size.w).toBeGreaterThanOrEqual(SIZE_LIMITS.min);
        expect(size.h).toBeLessThanOrEqual(SIZE_LIMITS.max);
        const classes = SURFACE[place]!;
        const lo = Math.min(...classes.map((c) => Math.min(c.w[0], c.h[0]))) * 0.9;
        const hi = Math.max(...classes.map((c) => Math.max(c.w[1], c.h[1]))) * 1.16;
        expect(size.w).toBeGreaterThanOrEqual(Math.floor(lo));
        expect(size.w).toBeLessThanOrEqual(Math.ceil(hi));
      }
    }
  });

  it('el tamaño es determinista, variado y no siempre cuadrado', () => {
    const sizes = new Set<string>();
    let nonSquare = 0, n = 0, small = 0, huge = 0;
    for (const seed of SEEDS) {
      for (const [x, y] of cells(6)) {
        const s = zoneSizeAt(seed, x, y);
        expect(zoneSizeAt(seed, x, y)).toEqual(s);
        sizes.add(`${s.w}x${s.h}`);
        n++;
        if (s.w !== s.h) nonSquare++;
        if (s.w <= 16 && s.h <= 16) small++;
        if (placeAt(seed, x, y) === 'ciudad' && s.w >= 150) huge++;
      }
    }
    expect(sizes.size).toBeGreaterThan(n * 0.4);
    expect(nonSquare / n).toBeGreaterThan(0.85);
    expect(small).toBeGreaterThan(0);
    expect(huge).toBeGreaterThan(0);
    expect(generateCell(5, 3, 3, 4).zones[0]!.map.join()).toBe(generateCell(5, 3, 3, 4).zones[0]!.map.join());
  });

  it('las plantas subterráneas también varían de tamaño (de gruta a complejo)', () => {
    const ws = new Set<number>();
    for (const seed of SEEDS) {
      for (const [x, y] of cells(5)) {
        const place = placeAt(seed, x, y);
        if (!hasUnderground(place)) continue;
        const b = generateCell(seed, x, y, 4);
        const sub = b.zones[1]!;
        const size = undergroundSizeAt(seed, x, y, place as 'cueva' | 'mazmorra');
        expect([sub.map[0]!.length, sub.map.length]).toEqual([size.w, size.h]);
        ws.add(size.w);
      }
    }
    expect(Math.max(...ws) - Math.min(...ws)).toBeGreaterThan(20);
  });

  it('las salidas escalan con el borde y se enlazan de forma proporcional entre zonas de tamaños distintos', () => {
    expect(exitSpanFor(10)).toBe(2);
    expect(exitSpanFor(200)).toBeGreaterThan(exitSpanFor(60));
    const small = exitCells('N', 12, 10), big = exitCells('N', 180, 150);
    expect(small.cells.length).toBe(2);
    expect(big.cells.length).toBeGreaterThanOrEqual(6);
    for (const seed of [1, 42]) {
      let checked = 0;
      for (const [x, y] of cells(4)) {
        const a = buildZone(generateCell(seed, x, y, 3).zones[0]!);
        for (const l of cellLinks(x, y)) {
          if (!/^w_/.test(l.to)) continue;
          const p = /^w_(-?\d+)_(-?\d+)$/.exec(l.to)!;
          const b = buildZone(generateCell(seed, Number(p[1]), Number(p[2]), 3).zones[0]!);
          const digit = a.exits.find((e) => e.to === l.to)!.digit;
          const marks = a.exitMarkers.get(digit)!;
          const back = b.exitMarkers.get(l.arrive)!;
          expect(back?.length, `${a.id}→${b.id}`).toBeGreaterThan(0);
          const first = marks[0]!, last = marks[marks.length - 1]!;
          expect(b.arrivalPoint(l.arrive, a.exitFraction(digit, first.x, first.y))).toEqual(back[0]);
          expect(b.arrivalPoint(l.arrive, a.exitFraction(digit, last.x, last.y))).toEqual(back[back.length - 1]);
          checked++;
        }
      }
      expect(checked).toBeGreaterThan(50);
    }
  });

  it('una ciudad enorme se genera deprisa y es una ciudad de verdad (calles, murallas, edificios, interiores)', () => {
    let big: [number, number] | null = null;
    for (const [x, y] of cells(8)) if (placeAt(7, x, y) === 'ciudad' && zoneSizeAt(7, x, y).w >= 150) { big = [x, y]; break; }
    expect(big).not.toBeNull();
    const t = Date.now();
    const b = generateCell(7, big![0], big![1], 5);
    expect(Date.now() - t).toBeLessThan(2500);
    const def = b.zones[0]!;
    const joined = def.map.join('');
    expect(def.map.length * def.map[0]!.length).toBeGreaterThan(18000);
    expect(joined).toContain('α');
    expect(b.zones.filter((z) => z.kind === 'interior').length).toBeLessThanOrEqual(15);
    expect(b.npcs.filter((n) => n.zone === def.id).length).toBeGreaterThan(10);
    expect(b.npcs.map((n) => n.id.split(':')[1])).toContain('tienda');
  });

  it('entrar en zonas generadas coloca al jugador en suelo libre y la detección de atasco lo rescata', () => {
    const g = new Game(testState('guerrero', 99));
    for (const [x, y] of cells(2).slice(0, 8)) {
      const id = cellId(x, y);
      const def = ensureZone(id, 3)!;
      g.enterZone(id, '1');
      expect(g.zone.isWalkable(g.playerPos.x, g.playerPos.y), `${def.id} aparece en suelo libre`).toBe(true);
    }
    // Se fuerza un atasco: casilla rodeada de obstáculos.
    const z = g.zone;
    const p = g.playerPos;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) z.setBlocked(p.x + dx, p.y + dy, true);
    expect(g.isStuck()).toBe(true);
    expect(g.unstick()).toBe(true);
    expect(g.isStuck()).toBe(false);
    expect(z.isWalkable(g.playerPos.x, g.playerPos.y)).toBe(true);
  });
});

describe('v0.23 guardado y atlas', () => {
  it('los mundos grandes se guardan comprimidos y se recuperan idénticos', async () => {
    const big = 'x'.repeat(10) + JSON.stringify({ map: Array.from({ length: 200 }, (_, i) => `${',kk.'.repeat(60)}${i}`) }).repeat(60);
    const z = await deflateSave(big);
    expect(z.startsWith('Z1:')).toBe(true);
    expect(z.length).toBeLessThan(big.length / 3);
    expect(await inflateSave(z)).toBe(big);
    expect(await deflateSave('{"a":1}')).toBe('{"a":1}');
    expect(await inflateSave('{"a":1}')).toBe('{"a":1}');
  });

  it('guardar y cargar con una ciudad grande generada', async () => {
    const st = testState('guerrero', 7);
    const g = new Game(st);
    let id = '';
    for (const [x, y] of cells(8)) if (placeAt(7, x, y) === 'ciudad' && zoneSizeAt(7, x, y).w >= 120) { id = cellId(x, y); break; }
    expect(id).not.toBe('');
    ensureZone(id, 3);
    for (let i = 0; i < 40; i++) { const [x, y] = cells(6)[i * 3]!; ensureZone(cellId(x, y), 3); }
    const store = new MemoryStore();
    const mgr = new SaveManager([store], 'test');
    await mgr.save(g.state);
    const raw = await store.get('ecos.save.main');
    expect(raw!.startsWith('Z1:')).toBe(true);
    const res = await mgr.load();
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.state.world.gen.zones[id]!.map).toEqual(g.state.world.gen.zones[id]!.map);
  });

  it('el atlas conoce el tamaño de cada lugar', () => {
    activateGenWorld(7, emptyGen());
    let found = 0;
    for (const [x, y] of cells(5)) {
      const p = placeInfo(7, cellId(x, y), (s) => s, true);
      expect(p!.size).toEqual({ w: zoneSizeAt(7, x, y).w, h: zoneSizeAt(7, x, y).h });
      if (isSettlement(p!.place as never) && p!.size.w * p!.size.h > 9000) { found++; expect(sizeLabel(p!.size)).toBe('Enorme'); }
    }
    expect(found).toBeGreaterThan(0);
    expect(sizeIconScale({ w: 10, h: 10 })).toBeLessThan(sizeIconScale({ w: 200, h: 200 }));
    expect(DELTA.N.dy).toBe(-1);
    expect(biomeAt(7, 1, 1)).toBeTruthy();
  });
});
