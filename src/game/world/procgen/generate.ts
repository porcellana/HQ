/**
 * GENERADOR DE ZONAS (determinista): celda + nivel → ZoneDef, PNJ y tiendas.
 * Misma semilla + misma celda + mismo nivel = exactamente la misma zona.
 */
import { ENEMIES, getEnemy, getZoneDef } from '@/data/registry';
import { npcDialog } from '@/data/helpers';
import { bagStock } from './bagstock';
import type { BiomeDef, DialogOption, EncounterTable, NpcDef, NpcLook, PlaceKind, ShopDef, ZoneDef, ZoneExitDef, ZoneFeature } from '@/data/schema';
import { BIOMES } from '@/data/registry';
import WG from '@/data/worldgen/nombres';
import type { Point } from '@/engine/pathfinding';
import { Rng, hashString } from '@/engine/rng';
import { generateFloor } from '../dungeonGen';
import { EXIT_RE, DOOR_CHARS } from '../zone';
import { generateInterior } from './interiors';
import { HOUSE_RUMORS, RESIDENTS, type HouseRole } from '@/data/worldgen/casas';
import { Grid, canBlock, carve, ensureConnected, exitCells, isWalk, openPockets, reachMask, tch } from './layout';
import {
  DELTA, DIR_DIGIT, ENTRANCE_DIGIT, biomeAt, cellId, cellLinks, cellName, hasUnderground, inWorld, isSettlement, placeAt, plannedName, subId, undergroundSizeAt, zoneSizeAt,
  type CellLink,
} from './plan';

export interface CellBundle {
  zones: ZoneDef[];
  npcs: NpcDef[];
  shops: ShopDef[];
}

/** Grupos de encuentro de la zona: los enemigos del bioma más cercanos al nivel. */
export function groupsFor(list: BiomeDef['enemies'], level: number): EncounterTable['groups'] {
  const known = list.filter((e) => ENEMIES.has(e.enemy));
  const near = known.filter((e) => Math.abs(getEnemy(e.enemy)!.level - level) <= 4);
  const use = near.length >= 3 ? near : [...known].sort((a, b) => Math.abs(getEnemy(a.enemy)!.level - level) - Math.abs(getEnemy(b.enemy)!.level - level)).slice(0, 3);
  return use.map((e) => ({ enemy: e.enemy, weight: e.weight, ...(e.min ? { min: e.min } : {}), ...(e.max ? { max: e.max } : {}) }));
}

const CLOTHES: Array<[string, string]> = [['#6a2a2a', '#3a1a1a'], ['#3a6a4a', '#1f3a2a'], ['#3a4a7a', '#1f2a46'], ['#7a5a2a', '#46321a'], ['#6a3a6a', '#3a1f3a'], ['#5a5a5a', '#2e2e2e']];
const SKINS = ['#d9a67a', '#c08a60', '#f0c8a0', '#8a5a3a'];
const HAIRS = ['#3a2418', '#a8642c', '#c8c0c8', '#1a1410', '#d8b050'];

function look(rng: Rng, overlay?: string): NpcLook {
  const [cloth, clothDark] = rng.pick(CLOTHES);
  return { ...(overlay ? { overlay } : {}), cloth, clothDark, pants: rng.pick(['#2a2420', '#3a3028', '#2a2a3a']), hair: rng.pick(HAIRS), skin: rng.pick(SKINS) };
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Frases con lugares cercanos para los rumores. */
function rumorsFor(seed: number, cx: number, cy: number, rng: Rng): string[] {
  const near: string[] = [];
  for (let r = 1; r <= 2; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !inWorld(cx + dx, cy + dy)) continue;
        const p = placeAt(seed, cx + dx, cy + dy);
        if (p !== 'wild' && !isSettlement(p)) near.push(plannedName(seed, cellId(cx + dx, cy + dy)) ?? '');
      }
    }
  }
  const out = near.filter(Boolean).slice(0, 4).map((n) => rng.pick(WG.rumors).replace('{place}', n));
  return out.length ? out : ['Últimamente todo está tranquilo... demasiado.'];
}

// ===================================================================== interiores
function underground(seed: number, cx: number, cy: number, level: number, place: 'cueva' | 'mazmorra', biome: BiomeDef, name: string): ZoneDef {
  const id = subId(cx, cy);
  const T = WG.underground[place];
  const rng = new Rng(hashString(`${seed}:gen:${id}`));
  // v0.23: cada planta tiene su propio tamaño (de gruta pequeña a cavernas enormes) y todo escala con el área.
  const size = undergroundSizeAt(seed, cx, cy, place);
  const area = size.w * size.h;
  const per = place === 'cueva' ? 230 : 190;
  const lo = Math.max(place === 'mazmorra' ? 3 : 2, Math.round(area / per));
  const gen = generateFloor(rng, {
    width: size.w, height: size.h, rooms: [lo, Math.max(lo + 1, Math.round(lo * 1.4))],
    chests: [1 + Math.floor(area / 1400), 2 + Math.floor(area / 1000)], traps: place === 'cueva' ? [1, 1 + Math.floor(area / 700)] : [2, 3 + Math.floor(area / 600)],
    ores: [1, 2 + Math.floor(area / 1000)], down: place === 'mazmorra',
  });
  const features: ZoneFeature[] = [
    ...gen.chests.map((p): ZoneFeature => ({ kind: 'cofre', x: p.x, y: p.y, locked: rng.chance(0.3), loot: T.chestLoot, level })),
    ...gen.traps.map((p): ZoneFeature => ({ kind: 'trampa', x: p.x, y: p.y, trap: rng.pick(['pinchos', 'dardos', 'fuego'] as const), level })),
    ...gen.ores.map((p): ZoneFeature => ({ kind: 'mineral', x: p.x, y: p.y, ore: rng.pick(biome.ores) })),
  ];
  let map = gen.map;
  let bossSpawn: ZoneDef['bossSpawn'];
  if (place === 'mazmorra' && gen.down) {
    const d = gen.down;
    map = map.map((row, y) => (y === d.y ? row.replace('2', '.') : row));
    const boss = [...WG.bosses].reverse().find((b) => b.minLevel <= level)?.enemy ?? WG.bosses[0]!.enemy;
    const guards: Array<{ enemy: string; x: number; y: number }> = [];
    for (const [dx, dy] of [[-2, 0], [2, 0]] as const) {
      if (map[d.y + dy]?.[d.x + dx] === '.') guards.push({ enemy: rng.pick(groupsFor(T.enemies, level)).enemy, x: d.x + dx, y: d.y + dy });
    }
    bossSpawn = { enemy: boss, x: d.x, y: d.y, level: level + 1, guards };
  }
  const info = { cx, cy, biome: biome.id, place, music: place === 'cueva' ? 'cueva' : 'cripta', battle: place === 'cueva' ? 'cueva' : 'cripta' };
  return {
    id,
    name: `${name} · Interior`,
    kind: 'dungeon',
    level,
    map,
    legend: { '#': T.wall, '.': T.floor },
    exitTile: T.floor,
    spawnTile: T.floor,
    exits: { '1': { to: cellId(cx, cy), arrive: ENTRANCE_DIGIT, label: `Salida a ${name}`, tile: 'escalera_subida' } },
    darkness: T.darkness,
    fog: true,
    encounters: { initial: place === 'cueva' ? 4 : 5, perStepChance: 0.015, maxActive: 8, minDistance: 7, groups: groupsFor(T.enemies, level) },
    features,
    ...(bossSpawn ? { bossSpawn } : {}),
    description: place === 'cueva' ? 'Un aire húmedo y el eco de algo que se arrastra.' : 'Frío, silencio y huesos. Algo poderoso vigila al fondo.',
    discoverXp: (place === 'cueva' ? 12 : 22) * level,
    generated: info,
  };
}

// ======================================================================= tiendas
function shops(zoneId: string, kind: PlaceKind, name: string, level: number): { general: ShopDef; smith: ShopDef; alchemist: ShopDef; armorer: ShopDef; mage: ShopDef; black: ShopDef } {
  const priceMult = kind === 'ciudad' ? 1.1 : kind === 'aldea' ? 1.1 : 1;
  return {
    general: {
      id: `${zoneId}:shop_general`, name: `Tienda de ${name}`, priceMult, restockTurns: 250, level,
      stock: [
        { item: 'pocion_curacion', qty: [3, 5] }, { item: 'pocion_mana', qty: [1, 3] }, { item: 'antidoto', qty: [1, 3] },
        { item: 'pan', qty: [5, 10] }, { item: 'carne_seca', qty: [3, 6] }, { item: 'pico_hierro', chance: 1 },
        { item: 'runa_vinculo', qty: [1, 3] }, { item: 'runa_vinculo_plata', qty: [1, 2], chance: level >= 3 ? (kind === 'ciudad' ? 0.7 : 0.35) : 0 }, { pool: 'accesorios', count: [0, kind === 'ciudad' ? 2 : 1] },
        ...bagStock('general', level, kind === 'ciudad'),
      ],
    },
    smith: {
      id: `${zoneId}:shop_herrero`, name: `Herrería de ${name}`, kind: 'herrero', upgrades: true, priceMult, restockTurns: 300, level,
      buys: ['arma', 'armadura', 'secundaria', 'herramienta', 'material'],
      stock: [
        { pool: 'armas', count: [2, 3] }, { pool: 'armaduras', count: [2, 3] },
        { item: 'pico_acero', chance: level >= 5 ? 0.8 : 0.2 }, { item: 'escudo_madera', chance: 0.7 },
        { item: 'lingote_hierro', qty: [1, 3], chance: 0.6 },
      ],
    },
    alchemist: {
      id: `${zoneId}:shop_alquimia`, name: `Alquimista de ${name}`, kind: 'alquimista', priceMult: priceMult * 0.9, restockTurns: 200, level,
      buys: ['consumible', 'material'],
      stock: [
        { item: 'pocion_curacion', qty: [4, 8] }, { item: 'pocion_mana', qty: [3, 6] }, { item: 'antidoto', qty: [2, 4] }, { item: 'tonico_vital', qty: [1, 3] },
        { item: 'pocion_curacion_mayor', qty: [1, 3], chance: level >= 4 ? 1 : 0.2 }, { item: 'pocion_mana_mayor', qty: [1, 2], chance: level >= 5 ? 0.9 : 0.1 },
        { item: 'elixir_defensa', chance: 0.6 }, { item: 'elixir_punteria', chance: 0.6 }, { item: 'elixir_fuerza_mayor', chance: level >= 8 ? 0.6 : 0 },
        { item: 'bomba_fuego', qty: [1, 3], chance: 0.7 }, { item: 'bomba_hielo', qty: [1, 2], chance: level >= 4 ? 0.6 : 0 }, { item: 'bomba_trueno', qty: [1, 2], chance: level >= 7 ? 0.6 : 0 },
        { item: 'panacea', chance: level >= 8 ? 0.6 : 0 }, { item: 'pocion_curacion_suprema', chance: level >= 10 ? 0.7 : 0 },
        { item: 'pocion_regeneracion', qty: [1, 2], chance: level >= 4 ? 0.6 : 0 }, { item: 'bomba_humo', qty: [1, 2], chance: 0.4 }, { item: 'bomba_sagrada', qty: [1, 2], chance: level >= 6 ? 0.5 : 0 }, { item: 'bomba_napalm', chance: level >= 9 ? 0.5 : 0 },
        { item: 'runa_filo', chance: level >= 4 ? 0.5 : 0 }, { item: 'runa_guardia', chance: level >= 4 ? 0.5 : 0 }, { item: 'runa_acierto', chance: level >= 4 ? 0.5 : 0 }, { item: 'elixir_dragon', chance: level >= 14 ? 0.5 : 0 },
        { item: 'caramelo_experiencia', qty: [1, 3], chance: 0.7 },
        { item: 'runa_vinculo', qty: [2, 4] }, { item: 'runa_vinculo_plata', qty: [1, 2], chance: level >= 3 ? 0.8 : 0 }, { item: 'runa_calma', chance: level >= 4 ? 0.5 : 0 }, { item: 'runa_caza', chance: level >= 4 ? 0.5 : 0 },
        { item: 'runa_vinculo_oro', chance: level >= 8 ? 0.4 : 0 }, { item: 'runa_red_luz', chance: level >= 9 ? 0.35 : 0 },
        { pool: 'consumibles', count: [1, 2] },
        ...bagStock('alquimia', level, kind === 'ciudad'),
      ],
    },
    armorer: {
      id: `${zoneId}:shop_armero`, name: `Armero de ${name}`, kind: 'armero', priceMult: priceMult * 1.05, restockTurns: 320, level: level + 1,
      buys: ['armadura', 'secundaria', 'arma', 'material', 'mochila'],
      stock: [...bagStock('armero', level + 1, kind === 'ciudad'), { pool: 'armaduras', count: [4, 6] }, { pool: 'sets', count: [0, 2] }, { item: 'escudo_hierro', chance: 0.7 }, { item: 'rodela', chance: 0.6 }, { item: 'lingote_hierro', qty: [1, 3], chance: 0.5 }],
    },
    mage: {
      id: `${zoneId}:shop_magia`, name: `Arcanos de ${name}`, kind: 'magos', priceMult: priceMult * 1.15, restockTurns: 300, level,
      buys: ['accesorio', 'consumible', 'secundaria', 'arma', 'material'],
      stock: [
        { pool: 'magia', count: [4, 6] }, { pool: 'accesorios', count: [1, 3] }, { item: 'pocion_mana', qty: [2, 5] },
        { item: 'pergamino_escudo', qty: [1, 2], chance: 0.8 }, { item: 'pergamino_bendicion', chance: level >= 4 ? 0.7 : 0.1 }, { item: 'pergamino_furia', chance: level >= 4 ? 0.7 : 0.1 },
        { item: 'esencia_arcana', chance: level >= 8 ? 0.5 : 0 },
        ...(['fuego', 'agua', 'planta', 'tierra', 'sombra', 'luz', 'hielo', 'rayo'] as const).map((t) => ({ item: `runa_tipo_${t}`, chance: level >= 5 ? 0.18 : 0 })),
        { item: 'runa_vinculo_oro', chance: level >= 8 ? 0.3 : 0 },
        ...bagStock('magia', level, kind === 'ciudad'),
        { item: 'pergamino_bola_fuego', chance: level >= 5 ? 0.6 : 0 }, { item: 'pergamino_luz_sagrada', chance: level >= 7 ? 0.5 : 0 }, { item: 'pergamino_rayo', chance: level >= 8 ? 0.5 : 0 }, { item: 'pergamino_ventisca', chance: level >= 10 ? 0.4 : 0 },
      ],
    },
    black: {
      id: `${zoneId}:shop_negro`, name: `Mercado negro de ${name}`, kind: 'negro', gamble: true, minRarity: 'raro', priceMult: priceMult * 1.6, restockTurns: 400, level: level + 2,
      stock: [{ pool: 'equipo', count: [3, 5] }, { pool: 'sets', count: [1, 2] }, { item: 'gema_bruta', chance: 0.6 }, { item: 'pocion_curacion_suprema', chance: level >= 8 ? 0.6 : 0 }, { item: 'bomba_trueno', qty: [1, 2], chance: 0.5 }, { item: 'runa_vinculo_oro', chance: level >= 7 ? 0.6 : 0 }, { item: 'runa_vinculo_abismo', chance: level >= 13 ? 0.5 : 0 }, { item: 'runa_red_luz', chance: level >= 8 ? 0.5 : 0 }, ...bagStock('negro', level + 2, kind === 'ciudad')],
    },
  };
}

// ======================================================================= ruido
/** Campo de ruido de valor suave precalculado por retícula (rápido en zonas de decenas de miles de casillas). */
class NoiseField {
  private readonly lat: Float32Array;
  private readonly lw: number;
  constructor(seed: number, salt: string, w: number, h: number, private readonly scale: number) {
    this.lw = Math.ceil(w / scale) + 2;
    const lh = Math.ceil(h / scale) + 2;
    this.lat = new Float32Array(this.lw * lh);
    for (let j = 0; j < lh; j++) for (let i = 0; i < this.lw; i++) this.lat[j * this.lw + i] = (hashString(`${seed}:${salt}:${i},${j}`) % 65536) / 65536;
  }
  at(x: number, y: number): number {
    const fx = x / this.scale, fy = y / this.scale;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = fx - x0, ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const L = this.lat, w = this.lw;
    const a = L[y0 * w + x0]!, b = L[y0 * w + x0 + 1]!, c = L[(y0 + 1) * w + x0]!, d = L[(y0 + 1) * w + x0 + 1]!;
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }
}

// ======================================================================= celdas
export function generateCell(seed: number, cx: number, cy: number, level: number): CellBundle {
  const id = cellId(cx, cy);
  const place = placeAt(seed, cx, cy);
  const biome = BIOMES.get(biomeAt(seed, cx, cy))!;
  const name = cellName(seed, cx, cy);
  const links = cellLinks(cx, cy);
  const rng = new Rng(hashString(`${seed}:gen:${id}`));
  const town = isSettlement(place);
  // v0.23: cada zona tiene su propio ancho y alto (no cuadrado), de claros de 10×10 a ciudades de 200+.
  const { w: W, h: H } = zoneSizeAt(seed, cx, cy);
  const area = W * H;
  const minDim = Math.min(W, H);
  const g = new Grid(W, H, tch(biome.ground));
  const reserved = new Set<number>();
  const used = new Set<number>(); // casillas ocupadas por PNJ, elementos o decorados
  const roadMask = new Uint8Array(W * H); // caminos, calles y plazas (para pegar edificios y pasear aldeanos)
  const hub = { x: Math.floor(W / 2), y: Math.floor(H / 2) };
  const path = tch(town && place !== 'aldea' ? 'adoquin' : biome.path);
  const roadTile = tch(biome.path);
  const groundCh = tch(biome.ground);
  const altCh = biome.groundAlt ? tch(biome.groundAlt.tile) : '';
  const isGround = (c: string): boolean => c === groundCh || (!!altCh && c === altCh);
  const waterTiles = new Set([tch('agua'), tch('agua_cieno')]);

  // Obstáculos «blandos»: lo que se puede talar o allanar para abrir un paso.
  const soft = new Set<string>();
  for (const p of biome.props) soft.add(tch(p.tile));
  for (const t of ['arbol', 'pino', 'pino_nevado', 'arbol_seco', 'palmera', 'cactus', 'roca', 'pena', 'arbusto', 'valla']) soft.add(tch(t));
  const openOpts = { road: roadTile, soft } as const;

  // Variación del suelo
  if (biome.groundAlt) {
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (rng.chance(biome.groundAlt.chance)) g.set(x, y, tch(biome.groundAlt.tile));
  }
  // Borde y salidas
  const border = tch(biome.border);
  for (let x = 0; x < W; x++) { g.set(x, 0, border); g.set(x, H - 1, border); }
  for (let y = 0; y < H; y++) { g.set(0, y, border); g.set(W - 1, y, border); }
  const exits: Record<string, ZoneExitDef> = {};
  const targets: Point[] = [];
  const mark = (p: Point): void => { if (g.inb(p.x, p.y)) roadMask[g.k(p.x, p.y)] = 1; };
  const lay = (x: number, y: number, tile: string, force = false): void => {
    if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) return;
    const c = g.get(x, y);
    if (EXIT_RE.test(c)) return;
    if (waterTiles.has(c)) g.set(x, y, tch('puente'));
    else if (force || isWalk(c) || soft.has(c)) g.set(x, y, tile);
    else return;
    reserved.add(g.k(x, y));
    roadMask[g.k(x, y)] = 1;
  };
  for (const l of links as CellLink[]) {
    const { cells, inner, inners } = exitCells(l.dir, W, H);
    const digit = DIR_DIGIT[l.dir];
    for (const c of cells) { g.set(c.x, c.y, digit); reserved.add(g.k(c.x, c.y)); }
    for (const q of inners) { reserved.add(g.k(q.x, q.y)); g.set(q.x, q.y, roadTile); mark(q); }
    const dest = getZoneDef(l.to)?.name ?? plannedName(seed, l.to) ?? l.to;
    exits[digit] = { to: l.to, arrive: l.arrive, label: `Hacia ${dest}` };
    targets.push(inner);
    const lane = { x: inner.x - DELTA[l.dir].dx, y: inner.y - DELTA[l.dir].dy };
    reserved.add(g.k(lane.x, lane.y));
    for (const p of carve(g, inner, hub, new Set(), roadTile, rng)) { reserved.add(g.k(p.x, p.y)); mark(p); }
  }
  // Reserva el área alrededor del centro
  const clear = (r: number) => { for (let y = hub.y - r; y <= hub.y + r; y++) for (let x = hub.x - r; x <= hub.x + r; x++) reserved.add(g.k(x, y)); };

  const features: ZoneFeature[] = [];
  const featCells = new Set<number>(); // cofres y vetas (bloquean el paso)
  const walkF = (x: number, y: number): boolean => g.walk(x, y) && !featCells.has(g.k(x, y));
  /** ¿Se puede poner un cofre o veta aquí sin cortar el paso ni dejar sin acceso a otro elemento contiguo? */
  const canPlaceFeature = (x: number, y: number): boolean => {
    if (!canBlock(walkF, x, y)) return false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx, ny = y + dy;
      if (!featCells.has(g.k(nx, ny))) continue;
      const other = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).some(([ax, ay]) => !(nx + ax === x && ny + ay === y) && walkF(nx + ax, ny + ay));
      if (!other) return false;
    }
    return true;
  };
  const npcs: NpcDef[] = [];
  const shopList: ShopDef[] = [];
  let encounters: EncounterTable | undefined;
  const info = { cx, cy, biome: biome.id, place, music: biome.music, battle: biome.battle };
  const sub: ZoneDef[] = [];
  const npcSpot = (x: number, y: number): boolean => g.inb(x, y) && isWalk(g.get(x, y)) && !EXIT_RE.test(g.get(x, y)) && !used.has(g.k(x, y));
  const settle = (x: number, y: number): Point | null => {
    for (let r = 0; r < 4; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (npcSpot(x + dx, y + dy)) { used.add(g.k(x + dx, y + dy)); return { x: x + dx, y: y + dy }; }
    }
    return null;
  };
  /** Una casilla de camino al azar (para aldeanos en asentamientos grandes). */
  const roadSpot = (): Point | null => {
    for (let i = 0; i < 60; i++) {
      const x = rng.int(2, W - 3), y = rng.int(2, H - 3);
      if (roadMask[g.k(x, y)] && npcSpot(x, y) && Math.hypot(x - hub.x, y - hub.y) > 2) { used.add(g.k(x, y)); return { x, y }; }
    }
    return settle(hub.x + rng.int(-5, 5), hub.y + rng.int(-4, 4));
  };
  const addNpc = (role: string, title: string, nm: string, at: Point | null, dialog: NpcDef['dialog'], overlay?: string): NpcDef | null => {
    if (!at) return null;
    const n: NpcDef = { id: `${id}:${role}`, name: nm, title, zone: id, x: at.x, y: at.y, look: look(rng, overlay), dialog, ...(rng.chance(0.5) ? { facingLeft: true } : {}) };
    npcs.push(n);
    return n;
  };
  const rumors = rumorsFor(seed, cx, cy, rng);
  const firstName = () => rng.pick(WG.firstNames);

  // --------------------------------------------------------------- decorado
  const propsN = new NoiseField(seed, `p${id}`, W, H, 4);
  const massA = new NoiseField(seed, `ma${id}`, W, H, 6.5);
  const massB = new NoiseField(seed, `mb${id}`, W, H, 3.5);
  const blockingProp = new Set<number>();
  /**
   * Obstáculos del bioma: los macizos (montañas) con ruido de baja frecuencia y, el resto, árboles y rocas
   * en grupos con huecos (nunca más de 2 vecinas bloqueantes: sin muros continuos). `inRegion` acota dónde.
   */
  const scatter = (inRegion: (x: number, y: number) => boolean, strength = 1): void => {
    const free = (x: number, y: number): boolean => g.inb(x, y) && !reserved.has(g.k(x, y)) && !used.has(g.k(x, y)) && isGround(g.get(x, y)) && inRegion(x, y);
    const nonWalk = (x: number, y: number): boolean => !g.inb(x, y) || !isWalk(g.get(x, y));
    const nb = (x: number, y: number): number => {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && nonWalk(x + dx, y + dy)) n++;
      return n;
    };
    for (const p of biome.props) {
      if (!p.mass) continue;
      // Umbral por cuantil: el macizo cubre exactamente esa fracción de la superficie libre.
      const vals: Array<[number, number]> = [];
      const cellsV: number[] = [];
      for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) if (free(x, y)) { cellsV.push(g.k(x, y)); vals.push([0.65 * massA.at(x, y) + 0.35 * massB.at(x, y) + (rng.next() - 0.5) * 0.04, g.k(x, y)]); }
      vals.sort((a, b) => b[0] - a[0]);
      const take = Math.floor(vals.length * Math.min(0.6, p.density * strength));
      for (let i = 0; i < take; i++) { const k = vals[i]![1]; g.set(k % W, Math.floor(k / W), tch(p.tile)); }
    }
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        if (!free(x, y)) continue;
        const n = propsN.at(x, y);
        for (const p of biome.props) {
          if (p.mass) continue;
          if (!((n > 0.52 && rng.chance(p.density * 1.5 * strength)) || rng.chance(p.density * 0.07 * strength))) continue;
          const ch = tch(p.tile);
          if (isWalk(ch)) { g.set(x, y, ch); break; }
          // Árbol o roca: sólo si no forma muro (pocas vecinas bloqueantes y vecinas con hueco).
          if (nb(x, y) > 2) continue;
          let ok = true;
          for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && blockingProp.has(g.k(x + dx, y + dy)) && nb(x + dx, y + dy) >= 3) { ok = false; break; }
          if (!ok) continue;
          // Sin hileras: como mucho 3 seguidas en línea recta o en diagonal.
          for (const [ax, ay] of [[1, 0], [0, 1], [1, 1], [1, -1]] as const) {
            let run = 1;
            for (let d = 1; blockingProp.has(g.k(x + ax * d, y + ay * d)); d++) run++;
            for (let d = 1; blockingProp.has(g.k(x - ax * d, y - ay * d)); d++) run++;
            if (run > 3) { ok = false; break; }
          }
          if (!ok) continue;
          g.set(x, y, ch);
          blockingProp.add(g.k(x, y));
          break;
        }
      }
    }
    // Suelo decorativo que no bloquea: matorrales, guijarros, troncos caídos...
    for (const d of biome.deco ?? []) {
      const ch = tch(d.tile);
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (free(x, y) && rng.chance(d.density * (0.4 + propsN.at(x, y)))) g.set(x, y, ch);
    }
  };

  /** Agua que cruza la zona (río) o la bordea (costa); los caminos que la cruzan pasan a puentes. */
  const addWater = (allowSea: boolean, riverChance: number, avoidHub: number): void => {
    if (!biome.water || !(biome.water.tile === 'agua' || biome.water.tile === 'agua_cieno')) return;
    const wr = new Rng(hashString(`${seed}:river:${id}`));
    const wt = tch(biome.water.tile);
    const bridge = tch('puente');
    const near = (x: number, y: number): boolean => Math.abs(x - hub.x) <= avoidHub && Math.abs(y - hub.y) <= avoidHub;
    const flood = (x: number, y: number, sea = false): void => {
      if (x < 0 || y < 0 || x >= W || y >= H || used.has(g.k(x, y)) || near(x, y)) return;
      if (reserved.has(g.k(x, y))) {
        if (x > 0 && y > 0 && x < W - 1 && y < H - 1 && (g.get(x, y) === roadTile || g.get(x, y) === path)) g.set(x, y, sea ? tch('muelle') : bridge);
        return;
      }
      const c = g.get(x, y);
      if (c === tch('cueva') || c === wt || /[0-9@]/.test(c) || !(isGround(c) || soft.has(c) || isWalk(c))) return;
      g.set(x, y, wt);
    };
    const roll = wr.next();
    if (roll < riverChance && W > 28 && H > 24) {
      const vertical = wr.chance(0.5);
      const len = vertical ? H : W, span = vertical ? W : H;
      let c = wr.int(Math.floor(span * 0.2), Math.floor(span * 0.8));
      for (let i = 0; i < len; i++) {
        c = Math.max(4, Math.min(span - 5, c + wr.int(-1, 1) * (wr.chance(0.55) ? 1 : 0)));
        const wide = 1 + (wr.chance(0.35) ? 1 : 0) + (area > 6000 ? 1 : 0);
        for (let k = -1; k <= wide - 1; k++) flood(vertical ? c + k : i, vertical ? i : c + k);
      }
    } else if (allowSea && roll < 0.4) {
      const side = wr.int(0, 3);
      const depth = Math.max(2, Math.min(wr.int(3, 5), Math.floor(minDim / 5)));
      const len = side < 2 ? W : H;
      for (let i = 0; i < len; i++) {
        const d = depth + Math.round(Math.sin(i * 0.5 + wr.int(0, 1)) * 1.4) + wr.int(0, 1);
        for (let k = 0; k < d + 2; k++) {
          const x = side === 0 ? i : side === 1 ? i : side === 2 ? k : W - 1 - k;
          const y = side === 0 ? k : side === 1 ? H - 1 - k : i;
          if (k < d) flood(x, y, true);
          else if (!reserved.has(g.k(x, y)) && !used.has(g.k(x, y)) && g.get(x, y) === groundCh) g.set(x, y, tch('arena'));
        }
      }
    }
  };

  if (town) {
    // ------------------------------------------------------------ asentamiento
    const big = place === 'ciudad';
    const walled = big && minDim >= 56;
    const m = walled ? 3 : 0; // la muralla se traza a `m` casillas del borde
    const lo = walled ? m + 2 : 2;
    const pr = place === 'ciudad' ? Math.max(4, Math.min(9, Math.floor(minDim / 11))) : place === 'pueblo' ? Math.max(3, Math.min(5, Math.floor(minDim / 10))) : 2;
    for (let y = hub.y - pr; y <= hub.y + pr; y++) for (let x = hub.x - pr; x <= hub.x + pr; x++) { g.set(x, y, path); reserved.add(g.k(x, y)); roadMask[g.k(x, y)] = 1; }
    g.set(hub.x, hub.y, tch('pozo'));
    used.add(g.k(hub.x, hub.y));
    for (const [dx, dy] of [[-pr, -pr], [pr, -pr], [-pr, pr], [pr, pr]] as const) { g.set(hub.x + dx, hub.y + dy, tch('farol')); used.add(g.k(hub.x + dx, hub.y + dy)); }
    // Mercado: puestos en la plaza de las ciudades grandes.
    if (pr >= 6) for (const [dx, dy] of [[-pr + 2, -pr + 2], [pr - 2, -pr + 2], [-pr + 2, pr - 2], [pr - 2, pr - 2], [0, -pr + 2], [0, pr - 2]] as const) { g.set(hub.x + dx, hub.y + dy, tch('tienda_campana')); used.add(g.k(hub.x + dx, hub.y + dy)); }
    // Río (o canal) que atraviesa el pueblo: los caminos que lo cruzan pasan a puentes.
    if (place !== 'aldea') addWater(false, place === 'ciudad' ? 0.55 : 0.3, pr + 2);
    // Calles: avenidas por el centro y una retícula de calles secundarias.
    const wide = big ? 2 : 1;
    if (minDim >= 36) {
      const sp = big ? 13 : 11;
      const hi = { x: W - 1 - lo, y: H - 1 - lo };
      const hline = (y: number, w: number): void => { for (let x = lo; x <= hi.x; x++) for (let k = 0; k < w; k++) lay(x, y + k, path); };
      const vline = (x: number, w: number): void => { for (let y = lo; y <= hi.y; y++) for (let k = 0; k < w; k++) lay(x + k, y, path); };
      hline(hub.y, wide); vline(hub.x, wide);
      for (let k = 1; k * sp < Math.max(W, H); k++) {
        for (const sg of [-1, 1]) {
          const yy = hub.y + sg * k * sp, xx = hub.x + sg * k * sp;
          if (yy > lo + 2 && yy < hi.y - 2 && rng.chance(0.85)) hline(yy, 1);
          if (xx > lo + 2 && xx < hi.x - 2 && rng.chance(0.85)) vline(xx, 1);
        }
      }
    }
    // Edificios
    const want = place === 'ciudad' ? Math.max(12, Math.min(150, Math.round(area / 85))) : place === 'pueblo' ? Math.max(8, Math.round(area / 110)) : Math.max(4, Math.round(area / 160));
    interface Building { x: number; y: number; w: number; door: Point; front: Point }
    const blds: Building[] = [];
    const occ = new Set<number>();
    const bset = new Set<number>();
    /** Camino corto (BFS ≤ 8) desde la entrada del edificio hasta una calle; evita edificios. */
    const linkToRoad = (from: Point, avoid: (k: number) => boolean): Point[] | null => {
      if (roadMask[g.k(from.x, from.y)]) return [];
      const prev = new Map<number, number>([[g.k(from.x, from.y), -1]]);
      const q: Array<[number, number, number]> = [[from.x, from.y, 0]];
      for (let qi = 0; qi < q.length; qi++) {
        const [x, y, d] = q[qi]!;
        if (d >= 8) continue;
        for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]] as const) {
          const nx = x + dx, ny = y + dy, nk = g.k(nx, ny);
          if (nx < lo - 1 || ny < lo - 1 || nx > W - 1 - lo + 1 || ny > H - 1 - lo + 1 || prev.has(nk) || avoid(nk) || bset.has(nk)) continue;
          if (!isWalk(g.get(nx, ny)) && !soft.has(g.get(nx, ny))) continue;
          prev.set(nk, g.k(x, y));
          if (roadMask[nk]) {
            const out: Point[] = [];
            for (let k = prev.get(nk)!; k !== -1; k = prev.get(k)!) out.push({ x: k % W, y: Math.floor(k / W) });
            return out;
          }
          q.push([nx, ny, d + 1]);
        }
      }
      return null;
    };
    for (let a = 0; a < want * 45 && blds.length < want; a++) {
      const bw = rng.int(4, 8);
      const bh = rng.int(2, 3); // filas de tejado; debajo va la fila de pared con la puerta
      const x = rng.int(lo + 1, W - bw - lo - 1);
      const y = rng.int(lo + 1, H - bh - lo - 3);
      if (x < lo + 1 || y < lo + 1) continue;
      let ok = true;
      for (let yy = y - 1; yy <= y + bh + 2 && ok; yy++) for (let xx = x - 1; xx <= x + bw && ok; xx++) if (roadMask[g.k(xx, yy)] || occ.has(g.k(xx, yy)) || !g.inb(xx, yy) || waterTiles.has(g.get(xx, yy)) || EXIT_RE.test(g.get(xx, yy))) ok = false;
      if (!ok) continue;
      const door = { x: x + Math.floor(bw / 2), y: y + bh };
      const front = { x: door.x, y: door.y + 1 };
      const own = (k: number): boolean => { const xx = k % W, yy = Math.floor(k / W); return xx >= x - 1 && xx <= x + bw && yy >= y - 1 && yy <= y + bh; };
      const link = linkToRoad(front, (k) => occ.has(k) || own(k) && !(k === g.k(front.x, front.y)));
      if (!link) continue;
      for (let yy = y - 1; yy <= y + bh + 1; yy++) for (let xx = x - 1; xx <= x + bw; xx++) occ.add(g.k(xx, yy));
      for (let yy = y; yy < y + bh; yy++) for (let xx = x; xx < x + bw; xx++) { g.set(xx, yy, tch(biome.roof)); bset.add(g.k(xx, yy)); }
      for (let xx = x; xx < x + bw; xx++) { g.set(xx, y + bh, tch(biome.wall)); bset.add(g.k(xx, y + bh)); }
      for (const p of [front, ...link]) lay(p.x, p.y, roadTile, true);
      blds.push({ x, y, w: bw, door, front });
    }
    for (const k of bset) reserved.add(k);
    // Muralla con torres y puertas (donde la cruzan los caminos).
    if (walled) {
      const wallCh = tch('muro');
      const put = (x: number, y: number): void => { const k = g.k(x, y); if (!reserved.has(k) && !EXIT_RE.test(g.get(x, y)) && !used.has(k)) { g.set(x, y, wallCh); reserved.add(k); blockingProp.delete(k); } };
      for (let x = m; x <= W - 1 - m; x++) { put(x, m); put(x, H - 1 - m); }
      for (let y = m; y <= H - 1 - m; y++) { put(m, y); put(W - 1 - m, y); }
      const tower = (tx: number, ty: number): void => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) put(tx + dx, ty + dy); };
      tower(m, m); tower(W - 1 - m, m); tower(m, H - 1 - m); tower(W - 1 - m, H - 1 - m);
      for (let x = m + 24; x < W - 1 - m - 12; x += 24) { tower(x, m); tower(x, H - 1 - m); }
      for (let y = m + 24; y < H - 1 - m - 12; y += 24) { tower(m, y); tower(W - 1 - m, y); }
    }
    // Arbolado y decorado fuera de las murallas / en el borde
    const band = walled ? m : 4;
    scatter((x, y) => Math.min(x, y, W - 1 - x, H - 1 - y) <= band && !occ.has(g.k(x, y)), 0.8);
    // Flores y matorrales dentro del pueblo (sin bloquear)
    for (const d of biome.deco ?? []) {
      const ch = tch(d.tile);
      if (!isWalk(ch)) continue;
      for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) if (!reserved.has(g.k(x, y)) && !occ.has(g.k(x, y)) && !used.has(g.k(x, y)) && isGround(g.get(x, y)) && rng.chance(d.density * 0.35)) g.set(x, y, ch);
    }
    // Funciones por cercanía al centro
    blds.sort((a, b) => Math.hypot(a.door.x - hub.x, a.door.y - hub.y) - Math.hypot(b.door.x - hub.x, b.door.y - hub.y));
    const roles = place === 'aldea' ? ['tienda', 'posada'] : place === 'pueblo' ? ['tienda', 'posada', 'herrero', 'alquimista'] : ['tienda', 'posada', 'herrero', 'templo', 'alquimista', 'armero', 'gremio', 'magos', 'negro'];
    const sh = shops(id, place, name, level);
    const kindWord = WG.settlement[place as 'aldea'];
    const leaderSpot = settle(hub.x + 2, hub.y + 1);
    const leaderName = firstName();
    const leaderOpts: DialogOption[] = [];
    addNpc('alcalde', kindWord.leader, leaderName, leaderSpot, npcDialog({ greeting: [...WG.leaderGreetings], quests: true, rumors, extraOptions: leaderOpts }));
    if (place === 'pueblo' || place === 'ciudad') addNpc('tablon', 'Tablón del gremio', 'Encargado del tablón', settle(hub.x - 2, hub.y + 1), npcDialog({ greeting: [...WG.leaderGreetings.slice(0, 1), 'Contratos del gremio, por rangos. Se renuevan con el tiempo.'], quests: true, rumors }), 'picaro');
    // v0.14: cada edificio tiene su puerta (carácter griego) y un interior entrable con sus residentes.
    // v0.23: en ciudades enormes sólo los 15 más céntricos se pueden visitar; el resto son fachadas.
    const houses: ZoneDef[] = [];
    const firstHome = roles.length;
    let neighborDone = false;
    blds.slice(0, DOOR_CHARS.length).forEach((b, i) => {
      const dch = DOOR_CHARS[i]!;
      const zid = `${id}.h${i}`;
      const role: HouseRole = i < roles.length ? (roles[i] as HouseRole) : 'casa';
      const nm = firstName();
      const sign = { x: b.door.x - 1, y: b.door.y + 1 };
      if (i < roles.length && g.get(sign.x, sign.y) !== tch('camino') && npcSpot(sign.x, sign.y) && !roadMask[g.k(sign.x, sign.y)]) { g.set(sign.x, sign.y, tch('cartel')); used.add(g.k(sign.x, sign.y)); }
      g.set(b.door.x, b.door.y, dch);
      const home = i >= firstHome;
      const inside = generateInterior({
        seed, id: zid, role, level, town: name, ...(home ? { resident: nm } : {}), outside: id, door: dch,
        chestLoot: biome.chestLoot, gen: info,
      });
      houses.push(inside.zone);
      exits[dch] = { to: zid, arrive: '1', label: inside.zone.name, tile: 'puerta', door: true };
      const at = inside.resident;
      const put = (r: string, title: string, dialog: NpcDef['dialog'], overlay?: string): void => {
        const n: NpcDef = { id: `${id}:${r}`, name: nm, title, zone: zid, x: at.x, y: at.y, look: look(rng, overlay), dialog, ...(rng.chance(0.5) ? { facingLeft: true } : {}) };
        npcs.push(n);
      };
      if (role === 'tienda' || role === 'gremio') {
        const s = role === 'tienda' ? sh.general : { ...sh.general, id: `${id}:shop_gremio`, name: `Gremio de ${name}`, stock: [...sh.general.stock, { pool: 'equipo' as const, count: [1, 2] as [number, number] }] };
        shopList.push(s);
        put(role, role === 'tienda' ? 'Tendero' : 'Gremio de aventureros', npcDialog({ greeting: [...WG.shopGreetings], shop: s.id, quests: false, rumors }));
      } else if (role === 'herrero') {
        shopList.push(sh.smith);
        put(role, 'Herrero', npcDialog({ greeting: [...WG.smithGreetings], shop: sh.smith.id, rumors }), 'guerrero');
      } else if (role === 'alquimista' || role === 'armero' || role === 'magos' || role === 'negro') {
        const sd = role === 'alquimista' ? sh.alchemist : role === 'armero' ? sh.armorer : role === 'magos' ? sh.mage : sh.black;
        shopList.push(sd);
        const title = { alquimista: 'Alquimista', armero: 'Armero', magos: 'Maga de los Arcanos', negro: 'Traficante' }[role];
        put(role, title, npcDialog({ greeting: [...WG.shopGreetings], shop: sd.id, quests: false, rumors }), role === 'armero' ? 'guerrero' : role === 'magos' ? 'mago' : role === 'negro' ? 'picaro' : undefined);
      } else if (role === 'posada') {
        put(role, 'Posadero', npcDialog({ greeting: [...WG.innGreetings], inn: 6 + level * 3, rumors }));
      } else if (role === 'templo') {
        put(role, 'Sacerdote', npcDialog({ greeting: [...WG.templeGreetings], temple: 4 }), 'clerigo');
      } else {
        // Casa corriente: un residente con su oficio. El primero tiene un favor que pedir (misiones).
        const res = RESIDENTS[(hashString(`${seed}:res:${zid}`) >>> 0) % RESIDENTS.length]!;
        const giver = !neighborDone;
        neighborDone = true;
        put(giver ? 'vecino' : `vecino${i}`, res.title, npcDialog({ greeting: [rng.pick(res.greetings)], quests: giver, rumors: [...rumors, rng.pick(HOUSE_RUMORS)] }));
      }
      // Un cliente o vecino de visita en algunas casas.
      const guest = inside.extras[0];
      if (guest && role !== 'casa' && rng.chance(0.4)) {
        const gn = firstName();
        npcs.push({ id: `${id}:visita${i}`, name: gn, title: rng.pick(['Cliente', 'Vecina', 'Viajero']), zone: zid, x: guest.x, y: guest.y, look: look(rng), dialog: npcDialog({ greeting: [rng.pick(WG.villagerGreetings)], rumors }) });
      }
    });
    sub.push(...houses);
    for (const b of blds.slice(0, DOOR_CHARS.length)) targets.push(b.front);
    const villagers = place === 'ciudad' ? 6 + Math.min(24, Math.floor(area / 700)) : place === 'pueblo' ? 3 + Math.min(8, Math.floor(area / 600)) : 2;
    for (let i = 0; i < villagers; i++) {
      const spot = i < 3 ? settle(hub.x + rng.int(-5, 5), hub.y + rng.int(-4, 4)) : roadSpot();
      addNpc(`aldeano${i + 1}`, i % 2 ? 'Vecina' : 'Vecino', firstName(), spot, npcDialog({ greeting: [rng.pick(WG.villagerGreetings)], rumors: rumors.slice(i % rumors.length).concat(rumors) }));
    }
    for (const n of npcs) if (n.zone === id) targets.push({ x: n.x, y: n.y });
  } else {
    // ------------------------------------------------------------ zona salvaje
    clear(Math.min(2, Math.floor(minDim / 5)));
    let entrance: Point | null = null;
    const bounded = (x: number, y: number): boolean => x > 0 && y > 0 && x < W - 1 && y < H - 1;
    if (place === 'campamento') {
      const cr = Math.max(2, Math.min(4, Math.floor((minDim - 4) / 2) - 1));
      const c = { x: hub.x + rng.int(-1, 1), y: hub.y + rng.int(-1, 1) };
      for (let y = c.y - 3; y <= c.y + 3; y++) for (let x = c.x - cr; x <= c.x + cr; x++) { if (!bounded(x, y)) continue; reserved.add(g.k(x, y)); used.add(g.k(x, y)); if (g.get(x, y) !== roadTile && isWalk(g.get(x, y)) === false) g.set(x, y, groundCh); }
      g.set(c.x, c.y, tch('fogata'));
      g.set(c.x - cr + 1, c.y - 1, tch('tienda_campana'));
      g.set(c.x + cr - 1, c.y - 1, tch('tienda_campana'));
      g.set(c.x, c.y - 2, tch('tienda_campana'));
      used.delete(g.k(c.x + 1, c.y + 1)); used.delete(g.k(c.x - 1, c.y + 1)); used.delete(g.k(c.x, c.y + 2));
      // Campamentos amplios: más tiendas y hogueras alrededor.
      if (area >= 320) {
        for (const [dx, dy] of [[-7, -4], [7, -3], [-6, 5], [8, 5]] as const) {
          const tx = c.x + dx, ty = c.y + dy;
          if (tx > 2 && ty > 2 && tx < W - 3 && ty < H - 3 && !roadMask[g.k(tx, ty)] && isGround(g.get(tx, ty))) { g.set(tx, ty, tch('tienda_campana')); used.add(g.k(tx, ty)); reserved.add(g.k(tx, ty)); }
        }
      }
      const sh = shops(id, 'aldea', name, level).general;
      sh.id = `${id}:shop_general`;
      sh.name = `Mercader de ${name}`;
      shopList.push(sh);
      addNpc('mercader', 'Mercader errante', firstName(), settle(c.x + 1, c.y + 1), npcDialog({ greeting: [...WG.campGreetings], shop: sh.id, quests: true, rumors }));
      addNpc('viajero', 'Viajero', firstName(), settle(c.x - 1, c.y + 1), npcDialog({ greeting: [rng.pick(WG.villagerGreetings)], rumors }));
    } else if (place === 'ruinas') {
      const rw = Math.max(7, Math.min(W - 6, 9 + 2 * Math.floor(W / 14)));
      const rh = Math.max(5, Math.min(H - 6, 6 + Math.floor(H / 8)));
      const x0 = hub.x - Math.floor(rw / 2), y0 = hub.y - Math.floor(rh / 2);
      for (let y = y0; y < y0 + rh; y++) {
        for (let x = x0; x < x0 + rw; x++) {
          if (!bounded(x, y)) continue;
          reserved.add(g.k(x, y));
          const edge = x === x0 || y === y0 || x === x0 + rw - 1 || y === y0 + rh - 1;
          if (g.get(x, y) === roadTile || EXIT_RE.test(g.get(x, y))) continue;
          if (edge) { if (rng.chance(0.62)) g.set(x, y, tch('muro_ruina')); else g.set(x, y, groundCh); }
          else g.set(x, y, groundCh);
        }
      }
      const inside = (): Point => ({ x: rng.int(x0 + 1, x0 + rw - 2), y: rng.int(y0 + 1, y0 + rh - 2) });
      const nRuinChests = rng.int(1, 2) + (rw >= 17 ? 1 : 0);
      for (let i = 0; i < 2 + Math.floor(rw / 8); i++) { const p = inside(); if ((p.x !== hub.x || p.y !== hub.y) && g.get(p.x, p.y) === groundCh && !used.has(g.k(p.x, p.y))) { g.set(p.x, p.y, tch('tumba')); used.add(g.k(p.x, p.y)); } }
      for (let i = 0, done = 0; i < 24 && done < nRuinChests; i++) {
        const p = inside();
        if (g.get(p.x, p.y) === groundCh && !used.has(g.k(p.x, p.y)) && !(p.x === hub.x && p.y === hub.y) && canPlaceFeature(p.x, p.y)) {
          used.add(g.k(p.x, p.y));
          featCells.add(g.k(p.x, p.y));
          features.push({ kind: 'cofre', x: p.x, y: p.y, locked: rng.chance(0.5), loot: biome.chestLoot, level: level + 1 });
          done++;
        }
      }
      const tp = inside();
      if (g.get(tp.x, tp.y) === groundCh && !used.has(g.k(tp.x, tp.y))) { used.add(g.k(tp.x, tp.y)); features.push({ kind: 'trampa', x: tp.x, y: tp.y, trap: rng.pick(['pinchos', 'dardos'] as const), level }); }
    } else if (hasUnderground(place)) {
      const minD = Math.min(7, Math.floor(minDim / 3));
      for (let a = 0; a < 120 && !entrance; a++) {
        const x = rng.int(3, W - 4);
        const y = rng.int(3, H - 5);
        if (Math.hypot(x - hub.x, y - hub.y) < minD || reserved.has(g.k(x, y))) continue;
        let clean = true;
        for (let dy = -2; dy <= 2 && clean; dy++) for (let dx = -2; dx <= 2; dx++) if (!g.inb(x + dx, y + dy) || reserved.has(g.k(x + dx, y + dy))) { clean = false; break; }
        if (clean) entrance = { x, y };
      }
      entrance ??= { x: 3, y: 3 };
      g.set(entrance.x, entrance.y, ENTRANCE_DIGIT);
      for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0]] as const) { g.set(entrance.x + dx, entrance.y + dy, tch(biome.border === 'pino' ? 'pena' : biome.border)); reserved.add(g.k(entrance.x + dx, entrance.y + dy)); }
      reserved.add(g.k(entrance.x, entrance.y));
      const front = { x: entrance.x, y: entrance.y + 1 };
      g.set(front.x, front.y, roadTile);
      reserved.add(g.k(front.x, front.y));
      mark(front);
      for (const p of carve(g, front, hub, new Set(), roadTile, rng)) { reserved.add(g.k(p.x, p.y)); mark(p); }
      exits[ENTRANCE_DIGIT] = { to: subId(cx, cy), arrive: '1', label: name, tile: 'cueva' };
      targets.push(front);
      sub.push(underground(seed, cx, cy, level + (place === 'mazmorra' ? 1 : 0), place as 'cueva' | 'mazmorra', biome, name));
    }
    // Obstáculos agrupados (con huecos) y decorado que no bloquea
    scatter(() => true, place === 'cueva' || place === 'mazmorra' ? 0.9 : 1);
    // Estanques (proporcionales al tamaño)
    if (biome.water && minDim >= 16) {
      const nPonds = Math.round(rng.int(biome.water.ponds[0], biome.water.ponds[1]) * Math.max(1, area / 900));
      for (let i = 0, done = 0; i < 40 + nPonds * 4 && done < nPonds; i++) {
        const c = { x: rng.int(5, W - 6), y: rng.int(5, H - 6) };
        const rx = rng.int(2, Math.min(5, Math.floor(W / 6) + 1));
        const ry = rng.int(2, Math.min(4, Math.floor(H / 6) + 1));
        const cells: Point[] = [];
        let bad = false;
        for (let y = c.y - ry; y <= c.y + ry && !bad; y++) {
          for (let x = c.x - rx; x <= c.x + rx; x++) {
            if (((x - c.x) / rx) ** 2 + ((y - c.y) / ry) ** 2 > 1) continue;
            if (!g.inb(x, y) || reserved.has(g.k(x, y)) || used.has(g.k(x, y))) { bad = true; break; }
            cells.push({ x, y });
          }
        }
        if (bad) continue;
        for (const p of cells) g.set(p.x, p.y, tch(biome.water.tile));
        done++;
      }
    }
    // Ríos y costas: los caminos que cruzan el agua se convierten en puentes (o muelles junto al mar).
    if (place !== 'campamento' && minDim >= 24) addWater(true, 0.28, 0);
  }

  // ------------------------------------------------------------ conectividad
  // Todo lo que importa (salidas, PNJ, entradas, puertas) debe poder alcanzarse desde el centro:
  // si algo queda aislado se abre un paso talando obstáculos blandos o tendiendo un puente.
  let start: Point = targets[0] ?? hub;
  search: for (let r = 0; r <= 8; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && g.walk(hub.x + dx, hub.y + dy) && !featCells.has(g.k(hub.x + dx, hub.y + dy))) { start = { x: hub.x + dx, y: hub.y + dy }; break search; }
  }
  ensureConnected(g, start, targets, openOpts, reserved);
  openPockets(g, start, openOpts, reserved);
  for (const t of targets) used.add(g.k(t.x, t.y));
  if (!town) {
    // Cofres y vetas: sólo donde bloquear la casilla no parte el paso (prueba local) y quedan accesibles.
    const reachM = reachMask(g, start);
    const cand: Point[] = [];
    for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) if (reachM[g.k(x, y)] && !reserved.has(g.k(x, y)) && !used.has(g.k(x, y)) && g.get(x, y) === groundCh) cand.push({ x, y });
    for (let i = cand.length - 1; i > 0; i--) { const j = rng.int(0, i); [cand[i], cand[j]] = [cand[j]!, cand[i]!]; }
    const tryPlace = (f: ZoneFeature): boolean => {
      for (let i = 0; i < cand.length; i++) {
        const p = cand[i]!;
        const k = g.k(p.x, p.y);
        if (used.has(k) || !canPlaceFeature(p.x, p.y)) continue;
        cand.splice(i, 1);
        featCells.add(k);
        features.push({ ...f, x: p.x, y: p.y } as ZoneFeature);
        used.add(k);
        return true;
      }
      return false;
    };
    const extra = Math.floor(area / 1100);
    const nChests = rng.int(1, 3) + extra;
    for (let i = 0; i < nChests; i++) tryPlace({ kind: 'cofre', x: 0, y: 0, locked: rng.chance(0.3), loot: biome.chestLoot, level });
    const nOres = rng.int(1, 3) + extra;
    for (let i = 0; i < nOres; i++) tryPlace({ kind: 'mineral', x: 0, y: 0, ore: rng.pick(biome.ores) });
    const scale = Math.max(1, area / 700);
    encounters = {
      initial: place === 'campamento' ? 1 : Math.min(16, Math.round(rng.int(2, 4) * Math.sqrt(scale))), perStepChance: 0.035,
      maxActive: place === 'campamento' ? 4 : Math.min(24, Math.round(7 * Math.sqrt(scale))), minDistance: 7,
      groups: groupsFor(biome.enemies, level),
    };
  }

  const def: ZoneDef = {
    id,
    name,
    kind: town ? 'town' : 'wild',
    level,
    map: g.rows(),
    exitTile: biome.path,
    spawnTile: biome.path,
    exits,
    darkness: biome.darkness,
    ...(biome.tint ? { tint: biome.tint } : {}),
    ...(encounters ? { encounters } : {}),
    features,
    description: `${cap(place === 'wild' ? biome.name : place)} · nivel ${level}.`,
    discoverXp: town ? 0 : 12 * level,
    generated: info,
  };
  return { zones: [def, ...sub], npcs, shops: shopList };
}
