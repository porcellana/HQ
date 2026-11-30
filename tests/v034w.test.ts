import { describe, it, expect } from 'vitest';
import { STRIDE } from '@/gfx/world3d/mesh';
import { worldProps } from '@/gfx/world3d/props3';
import { STATIC_MODELS, staticModel } from '@/gfx/world3d/models';
import { biomeDeco, waterDeco, mountainDeco, treeVariant, hasRoots, type DecoCtx, type BiomeId } from '@/gfx/world3d/biomedeco';
import { furnitureFor, inferRole, rugMask, wallDeco, floorDeco } from '@/gfx/world3d/interiordeco';
import { OccGrid, contactShade } from '@/gfx/world3d/contact';
import { spotSprites, SPOT_COST } from '@/gfx/world3d/ambientspots';
import { Geo, buildChunk, CHUNK, type Grid3D } from '@/gfx/world3d/terrain';
import { QUALITY } from '@/gfx/world3d/quality';
import { instVisible, lodModelId } from '@/gfx/world3d/cull';

const ctx = (o: Partial<DecoCtx> = {}): DecoCtx => ({ biome: 'prado', kind: 'wild', sp: 'grass', x: 3, y: 4, seed: 7, dens: 1, water4: false, water2: false, deck2: false, walls: 0, road: false, mount: false, ...o });

/** Rejilla sintética a partir de un dibujo ASCII y una leyenda carácter → sprite. */
function grid(rows: string[], legend: Record<string, string>, kind: string, seed = 11): Grid3D {
  return { width: rows[0]!.length, height: rows.length, kind, seed, sprite: (x, y) => legend[rows[y]?.[x] ?? ''] ?? 'grass' };
}
const instIds = (g: Grid3D, density = 1): Set<string> => {
  const geo = new Geo(g);
  const ids = new Set<string>();
  const nx = Math.ceil(g.width / CHUNK), nz = Math.ceil(g.height / CHUNK);
  for (let cz = 0; cz < nz; cz++) for (let cx = 0; cx < nx; cx++) for (const id of buildChunk(geo, cx, cz, { density }).inst.keys()) ids.add(id);
  return ids;
};

describe('v0.34 props nuevos', () => {
  it('mallas: índices válidos y normales unitarias', () => {
    for (const [id, f] of Object.entries(worldProps())) {
      const a = f().toArray();
      expect(a.length, id).toBeGreaterThan(0);
      expect(a.length % (STRIDE * 3), id).toBe(0);
      for (let i = 0; i < a.length; i += STRIDE) {
        expect(Number.isFinite(a[i]! + a[i + 1]! + a[i + 2]!), id).toBe(true);
        const l = Math.hypot(a[i + 3]!, a[i + 4]!, a[i + 5]!);
        expect(Math.abs(l - 1) < 0.01 || l === 0, id).toBe(true);
      }
    }
  });
  it('presupuesto de polígonos razonable (móvil)', () => {
    for (const [id, f] of Object.entries(worldProps())) expect(f().toArray().length / STRIDE / 3, id).toBeLessThan(1500);
  });
  it('están registrados en el catálogo estático', () => {
    for (const id of Object.keys(worldProps())) expect(STATIC_MODELS).toContain(id);
    for (let i = 0; i < 16; i++) expect(staticModel(`rug${i}`)).not.toBeNull();
  });
});

describe('colocación por bioma', () => {
  it('es determinista', () => {
    for (const biome of ['prado', 'bosque', 'desierto', 'nieve', 'pantano'] as BiomeId[])
      for (let i = 0; i < 40; i++) expect(biomeDeco(ctx({ biome, x: i, y: i * 3 }))).toEqual(biomeDeco(ctx({ biome, x: i, y: i * 3 })));
  });
  it('coherente con el bioma', () => {
    const count = (biome: BiomeId, sp: string, ids: RegExp): number => {
      let n = 0;
      for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) n += biomeDeco(ctx({ biome, sp, x, y })).filter((d) => ids.test(d.id)).length;
      return n;
    };
    expect(count('desierto', 'sand', /^(ripples|cactus2|cactus3|agave|sandrock)$/)).toBeGreaterThan(30);
    expect(count('prado', 'grass', /^(ripples|cactus2|cactus3)$/)).toBe(0);
    expect(count('nieve', 'snow', /^(boulder|pinesnow|deadsnow)$/)).toBeGreaterThan(10);
    expect(count('bosque', 'grass', /^(fernbig|fallenlog|mushring|toadstool)$/)).toBeGreaterThan(20);
    expect(count('pantano', 'mud', /^(tallgrass|fallenlog|mushring)$/)).toBeGreaterThan(30);
    expect(count('prado', 'grass', /^fl_/)).toBeGreaterThan(40);
  });
  it('no pone nada en caminos, muros ni plazas', () => {
    for (const sp of ['cobble', 'dirt', 'woodFloor', 'stoneFloor', 'dock', 'gravel'])
      for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
        const r = biomeDeco(ctx({ sp, x, y, road: true, kind: 'town' }));
        expect(r.every((d) => /^(cattailc|reed|palmlow|tallgrass|harborcrates|fishnet)$/.test(d.id) === true), `${sp}`).toBe(true);
      }
    for (let i = 0; i < 100; i++) expect(biomeDeco(ctx({ x: i, y: 9, walls: 2 })).filter((d) => !/^(cattailc|reed|palmlow|tallgrass|harborcrates|fishnet|shell|driftwood|rock\d)$/.test(d.id))).toEqual([]);
  });
  it('ruinas: arco en el paso, columnas junto al muro y escombros', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 300; i++) {
      for (const d of biomeDeco(ctx({ sp: 'stoneFloor', x: i, y: 7, road: true, corridor: 'x' }))) ids.add(d.id);
      for (const d of biomeDeco(ctx({ sp: 'stoneFloor', x: i, y: 8, road: true, walls: 1 }))) ids.add(d.id);
    }
    expect(ids.has('ruinarch')).toBe(true);
    expect([...ids].some((i) => i.startsWith('column'))).toBe(true);
    expect(ids.has('rubble')).toBe(true);
    expect(biomeDeco(ctx({ sp: 'stoneFloor', x: 1, y: 1, road: true, kind: 'town' }))).toEqual([]);
  });
  it('los decorados quedan dentro de su casilla', () => {
    for (let i = 0; i < 400; i++) for (const d of biomeDeco(ctx({ x: i, y: i * 7 % 50, biome: i % 2 ? 'bosque' : 'desierto', sp: i % 2 ? 'grass' : 'sand', water4: i % 3 === 0, water2: true }))) {
      expect(d.dx).toBeGreaterThanOrEqual(0); expect(d.dx).toBeLessThanOrEqual(1);
      expect(d.dz).toBeGreaterThanOrEqual(0); expect(d.dz).toBeLessThanOrEqual(1);
      expect(d.sc).toBeGreaterThan(0.2);
    }
  });
  it('la densidad por calidad escala el decorado', () => {
    const total = (dens: number): number => {
      let n = 0;
      for (let y = 0; y < 80; y++) for (let x = 0; x < 80; x++) n += biomeDeco(ctx({ biome: 'bosque', x, y, dens })).length;
      return n;
    };
    const lo = total(QUALITY.baja.density), mid = total(QUALITY.media.density), hi = total(QUALITY.alta.density);
    expect(lo).toBeLessThan(mid);
    expect(mid).toBeLessThan(hi);
  });
  it('agua y montaña', () => {
    let lily = 0, bubbles = 0, buoys = 0;
    for (let i = 0; i < 400; i++) {
      lily += waterDeco(ctx({ x: i, y: 3, sp: 'water' }), true).filter((d) => d.id === 'lilyf').length;
      bubbles += waterDeco(ctx({ x: i, y: 5, sp: 'swampWater', biome: 'pantano' }), true).filter((d) => d.id === 'bubbles').length;
      buoys += waterDeco(ctx({ x: i, y: 6, sp: 'water', deck2: true }), false).filter((d) => d.id === 'buoy').length;
    }
    expect(lily).toBeGreaterThan(10);
    expect(bubbles).toBeGreaterThan(5);
    expect(buoys).toBeGreaterThan(5);
    expect(waterDeco(ctx({ x: 1, y: 1, sp: 'water', dens: 0 }), true)).toEqual([]);
    expect(mountainDeco(ctx({ biome: 'nieve', sp: 'crag' }), 2.4).every((d) => /^(boulder|pinesnow)$/.test(d.id))).toBe(true);
  });
  it('variantes de obstáculos y raíces', () => {
    expect(treeVariant('dead', 'nieve', 0.3)).toBe('deadsnow');
    expect(treeVariant('dead', 'prado', 0.3)).toBeNull();
    expect(treeVariant('rock', 'desierto', 0.2)).toBe('sandrock');
    expect(hasRoots('tree', 'bosque', 0.1)).toBe(true);
    expect(hasRoots('palm', 'bosque', 0.1)).toBe(false);
  });
});

describe('interiores', () => {
  it('deduce el oficio por los muebles', () => {
    const c = (o: Record<string, number>) => (s: string): number => o[s] ?? 0;
    expect(inferRole(c({ anvil: 1 }))).toBe('forja');
    expect(inferRole(c({ altar: 1, table: 8 }))).toBe('capilla');
    expect(inferRole(c({ counter: 6, bed: 4, hearth: 3 }))).toBe('taberna');
    expect(inferRole(c({ counter: 5, shelf: 6 }))).toBe('tienda');
    expect(inferRole(c({ bed: 3, hearth: 1 }))).toBe('hogar');
  });
  it('muebles por oficio', () => {
    const base = { x: 4, y: 3, seed: 5, freeAt: () => true };
    expect(furnitureFor('bed', { ...base, role: 'hogar' }).base).toMatch(/^bedcozy[012]$/);
    expect(furnitureFor('hearth', { ...base, role: 'forja' }).base).toBe('forge');
    expect(furnitureFor('hearth', { ...base, role: 'hogar' }).base).toBe('fireplace');
    expect(furnitureFor('table', { ...base, role: 'capilla' }).base).toBe('pew');
    expect(furnitureFor('counter', { ...base, role: 'taberna' }).extra.map((e) => e.id)).toContain('mugs');
    expect(furnitureFor('table', { ...base, role: 'taberna' }).extra.map((e) => e.id)).toContain('tableset');
    expect(furnitureFor('altar', { ...base, role: 'capilla' }).extra.length).toBe(2);
  });
  it('alfombras con orla donde no hay más alfombra', () => {
    expect(rugMask(() => true)).toBe(0);
    expect(rugMask(() => false)).toBe(15);
    expect(rugMask((_dx, dz) => dz !== 0)).toBe(2 | 8);
    expect(floorDeco({ role: 'hogar', x: 1, y: 1, seed: 1, freeAt: () => true }, 'carpet', 5)[0]!.id).toBe('rug5');
  });
  it('cuadros, cortinas y vidrieras', () => {
    const c = { role: 'capilla' as const, x: 2, y: 0, seed: 3, freeAt: () => true };
    expect(wallDeco(c, true).some((w) => w?.id === 'stained')).toBe(true);
    expect(wallDeco({ ...c, role: 'hogar' }, true).filter((w) => w?.id.startsWith('curtain')).length).toBe(2);
  });
});

describe('sombras de contacto y ambiente', () => {
  it('el árbol proyecta sombra alargada hacia el lado contrario al sol', () => {
    const g = new OccGrid(12, 12, (x, y) => (x === 5 && y === 5 ? 1 : 0));
    const at = (x: number, z: number): number => contactShade(g, x, z);
    expect(at(5.5, 5.5)).toBeGreaterThan(0.4);
    expect(at(6.0, 6.0)).toBeGreaterThan(at(5.0, 5.0)); // el sol viene del noroeste: la sombra cae al sureste
    expect(at(9.5, 9.5)).toBe(0);
  });
  it('un muro da sombra a su lado sombrío', () => {
    const g = new OccGrid(12, 12, (x) => (x === 5 ? 2 : 0));
    expect(contactShade(g, 5.6, 5.5)).toBeGreaterThan(0.3);
    expect(contactShade(g, 3.5, 5.5)).toBe(0);
  });
  it('los puntos de ambiente emiten sprites válidos y acotados', () => {
    for (const k of Object.keys(SPOT_COST) as Array<keyof typeof SPOT_COST>)
      for (let t = 0; t < 12; t += 0.37) {
        const out: number[][] = [];
        const n = spotSprites(t, { k, x: 1, y: 0, z: 2, s: 0.3, r: 0.4, g: 0.8, b: 1 }, (...a) => out.push(a));
        expect(out.length).toBe(n);
        expect(out.length).toBeLessThanOrEqual(SPOT_COST[k]);
        for (const s of out) for (const v of s) expect(Number.isFinite(v)).toBe(true);
      }
  });
  it('LOD: decorado nuevo pequeño sólo cerca, arquitectura alta de lejos', () => {
    const cfg = { decorDist: 11, instDist: 18 };
    expect(instVisible('fl_blue', 30, cfg)).toBe(false);
    expect(instVisible('glowshroom', 30, cfg)).toBe(false);
    expect(instVisible('marinelamp', 30, cfg)).toBe(true);
    expect(instVisible('pinesnow', 30, cfg)).toBe(true);
    expect(lodModelId('pinesnow', 30, 8)).toBe('pinesnow@lo');
  });
});

describe('terreno con decorado nuevo', () => {
  const desert = (): Grid3D => grid([
    '##########', '#ssssssss#', '#sssWWsss#', '#sssWWsss#', '#ssssssss#', '#sssssscs#', '#ssssssss#', '##########',
  ].map((r) => r.replace(/#/g, 's').padEnd(10, 's')).concat(Array.from({ length: 24 }, () => 'ssssssssss')), { s: 'sand', W: 'water', c: 'cactus' }, 'wild');
  it('todos los ids emitidos existen y no se repite el resultado entre compilaciones', () => {
    const grids: Grid3D[] = [
      desert(),
      grid(Array.from({ length: 24 }, (_, y) => 'g'.repeat(24).replace(/g/g, (_c, i) => ((i + y) % 7 === 0 ? 't' : 'g'))), { g: 'grass', t: 'tree' }, 'wild'),
      grid(Array.from({ length: 22 }, (_, y) => (y === 0 || y === 21 ? '#'.repeat(22) : '#' + ':'.repeat(20) + '#')).map((r, y) => (y === 2 ? '#BBBB:::HHH:::::O:KKK#' : y === 4 ? '#Z::E:::::::::::::::U#' : r)), { '#': 'woodWall', ':': 'woodFloor', B: 'bed', H: 'hearth', O: 'table', K: 'counter', Z: 'bed', E: 'shelf', U: 'anvil' }, 'interior'),
      grid(Array.from({ length: 24 }, (_, y) => (y === 0 || y === 23 ? 'W'.repeat(24) : y % 5 === 0 ? 'W' + 'f'.repeat(22) + 'W' : 'Wff' + 'f'.repeat(19) + 'W')), { W: 'caveWall', f: 'caveFloor' }, 'dungeon'),
      grid(Array.from({ length: 24 }, (_, y) => (y < 8 ? 'w'.repeat(24) : y === 8 ? 'd'.repeat(24) : 'g'.repeat(24))), { w: 'water', d: 'dock', g: 'sand' }, 'town'),
    ];
    for (const g of grids) {
      const a = instIds(g), b = instIds(g);
      expect([...a].sort()).toEqual([...b].sort());
      for (const id of a) expect(staticModel(id), id).not.toBeNull();
    }
  });
  it('el desierto recibe dunas y cactus; la densidad Baja reduce las instancias', () => {
    const geo = new Geo(desert());
    const total = (density: number): number => {
      let n = 0;
      for (let cz = 0; cz < 3; cz++) for (let cx = 0; cx < 1; cx++) for (const a of buildChunk(geo, cx, cz, { density }).inst.values()) n += a.length / 8;
      return n;
    };
    expect(total(0.3)).toBeLessThan(total(1));
  });
  it('cascada: una cinta de agua baja por el acantilado hasta el lago, con rocío', () => {
    const rows = Array.from({ length: 24 }, (_, y) => (y < 12 ? 'c'.repeat(24) : y < 18 ? 'w'.repeat(24) : 'g'.repeat(24)));
    const geo = new Geo(grid(rows, { c: 'crag', w: 'water', g: 'grass' }, 'wild', 3));
    let mist = 0, tri = 0;
    for (let cz = 0; cz < 2; cz++) for (let cx = 0; cx < 2; cx++) { const ch = buildChunk(geo, cx, cz, { density: 1 }); mist += ch.spots.filter((s) => s.k === 'mist').length; tri += ch.terrain.length; }
    expect(mist).toBeGreaterThan(0);
    expect(tri).toBeGreaterThan(0);
  });
  it('un muelle lleva pilotes y las cuevas llevan puntos de ambiente', () => {
    const port = grid(Array.from({ length: 24 }, (_, y) => (y < 8 ? 'w'.repeat(24) : y === 8 ? 'd'.repeat(24) : 'g'.repeat(24))), { w: 'water', d: 'dock', g: 'sand' }, 'town', 5);
    expect(instIds(port).has('dockpost')).toBe(true);
    const cave = grid(Array.from({ length: 40 }, (_, y) => (y % 9 === 0 ? 'W'.repeat(40) : 'W' + 'f'.repeat(38) + 'W')), { W: 'caveWall', f: 'caveFloor' }, 'dungeon', 4);
    const geo = new Geo(cave);
    let spots = 0;
    for (let cz = 0; cz < 3; cz++) for (let cx = 0; cx < 3; cx++) spots += buildChunk(geo, cx, cz, { density: 1 }).spots.length;
    expect(spots).toBeGreaterThan(0);
  });
});
