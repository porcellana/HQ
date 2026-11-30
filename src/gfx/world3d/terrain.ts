/**
 * Terreno 3D a partir de una rejilla de casillas (puro: sin WebGL ni DOM, testeable).
 * Cada casilla = 1x1 unidades. Relieve suave por vértices, bloques (muros, tejados),
 * montañas por altura, agua derivada de la altura y objetos como instancias por modelo.
 */
import { MeshBuilder, hexRgb, hash2, mix, shade, vnoise, type RGB } from './mesh';
import { patchOf, patchTone, splatColor, groundDetail, type GroundDetail } from './groundblend';
import { biomeDeco, waterDeco, mountainDeco, treeVariant, hasRoots, type DecoCtx } from './biomedeco';
import { furnitureFor, floorDeco, inferRole, rugMask, wallDeco, type InteriorRole } from './interiordeco';
import { OccGrid, contactShade, type OccKind } from './contact';

export interface Grid3D {
  width: number;
  height: number;
  /** Id del sprite de la casilla (src/data/config/tiles.ts). */
  sprite(x: number, y: number): string;
  kind: string;
  seed: number;
  tint?: { color: string; alpha: number } | undefined;
}

export type TileClass = 'ground' | 'water' | 'wall' | 'mount' | 'roof' | 'deck';
export interface T3 {
  c: TileClass;
  col: string;
  /** Modelo instanciado sobre la casilla. */
  obj?: string;
  /** Color del suelo bajo el objeto. */
  under?: string;
  /** Altura de bloque (muros). */
  h?: number;
}

const G = '#5f8f3e', SN = '#eef3fa', SA = '#d6bc7c';
export const TILE3D: Record<string, T3> = {
  grass: { c: 'ground', col: G }, flowers: { c: 'ground', col: '#66963f', obj: 'flowers' },
  dirt: { c: 'ground', col: '#8f6e46' }, cobble: { c: 'ground', col: '#8f8c92' }, stoneFloor: { c: 'ground', col: '#6f6b7a' },
  woodFloor: { c: 'ground', col: '#9c6d40' }, carpet: { c: 'ground', col: '#a03c3c' }, sand: { c: 'ground', col: SA },
  snow: { c: 'ground', col: SN }, ice: { c: 'ground', col: '#a9d6ee' }, mud: { c: 'ground', col: '#5e4d30' },
  gravel: { c: 'ground', col: '#8d897f' }, caveFloor: { c: 'ground', col: '#5d5247' }, silkFloor: { c: 'ground', col: '#8d8996' },
  cryptFloor: { c: 'ground', col: '#4f4a60' },
  water: { c: 'water', col: '#2f6f9a' }, swampWater: { c: 'water', col: '#3f6a4c' },
  bridge: { c: 'deck', col: '#8e6b3f' }, dock: { c: 'deck', col: '#8e6b3f' },
  stoneWall: { c: 'wall', col: '#8b8895', h: 1.3 }, caveWall: { c: 'wall', col: '#5a4d40', h: 1.45 }, silkWall: { c: 'wall', col: '#716c7c', h: 1.4 },
  cryptWall: { c: 'wall', col: '#433f58', h: 1.4 }, woodWall: { c: 'wall', col: '#b08760', h: 1.0 },
  roof: { c: 'roof', col: '#b4493d' }, roofSlate: { c: 'roof', col: '#566a92' },
  crag: { c: 'mount', col: '#7f7a86' },
  tree: { c: 'ground', col: G, obj: 'tree' }, pine: { c: 'ground', col: '#4f7f3a', obj: 'pine' }, snowPine: { c: 'ground', col: SN, obj: 'snowpine' },
  palm: { c: 'ground', col: SA, obj: 'palm' }, deadTree: { c: 'ground', col: '#6a5a3a', obj: 'dead' }, cactus: { c: 'ground', col: SA, obj: 'cactus' },
  bush: { c: 'ground', col: G, obj: 'bush' }, rock: { c: 'ground', col: '#74704f', obj: 'rock' },
  well: { c: 'ground', col: '#8f8c92', obj: 'well' }, sign: { c: 'ground', col: G, obj: 'sign' }, lamp: { c: 'ground', col: G, obj: 'lamp' },
  grave: { c: 'ground', col: '#6a6a50', obj: 'grave' }, streetLamp: { c: 'ground', col: '#8f8c92', obj: 'streetlamp' },
  fence: { c: 'ground', col: G, obj: 'fence' }, door: { c: 'ground', col: '#9c6d40', obj: 'doorframe' },
  cave: { c: 'ground', col: '#3c342c', obj: 'cave' }, stairsDown: { c: 'ground', col: '#4a4450', obj: 'stairsDown' }, stairsUp: { c: 'ground', col: '#6a6470', obj: 'stairsUp' },
  counter: { c: 'ground', col: '#9c6d40', obj: 'counter' }, table: { c: 'ground', col: '#9c6d40', obj: 'table' }, barrel: { c: 'ground', col: '#9c6d40', obj: 'barrel' },
  shelf: { c: 'ground', col: '#9c6d40', obj: 'shelf' }, altar: { c: 'ground', col: '#6f6b7a', obj: 'altar' }, hearth: { c: 'ground', col: '#6f6b7a', obj: 'hearth' },
  bed: { c: 'ground', col: '#9c6d40', obj: 'bed' }, anvil: { c: 'ground', col: '#6f6b7a', obj: 'anvil' },
  pebbles: { c: 'ground', col: G, obj: 'pebbles' }, scrub: { c: 'ground', col: G, obj: 'scrub' }, log: { c: 'ground', col: G, obj: 'log' },
  tent: { c: 'ground', col: G, obj: 'tent' }, campfire: { c: 'ground', col: '#6a5a3a', obj: 'campfire' },
};

export const FALLBACK_T3: T3 = { c: 'ground', col: '#777777' };
export const t3 = (sprite: string): T3 => TILE3D[sprite] ?? FALLBACK_T3;

export const CHUNK = 16;
export const WATER_Y = -0.12;
const WATER_H = -0.52;

/** k: fuego (parpadea y echa chispas), cristal (pulsa), ventana (sólo de noche), lámpara. */
export interface Light { x: number; y: number; z: number; r: number; g: number; b: number; rad: number; k?: 'fire' | 'crystal' | 'window' | 'smoke' }
export interface ChunkData {
  cx: number; cz: number;
  terrain: Float32Array;
  water: Float32Array;
  /** Instancias por modelo: x,y,z,giro,escala,r,g,b. */
  inst: Map<string, number[]>;
  lights: Light[];
  /** Puntos de ambiente animados (goteo, rocío, burbujas, brillos): se dibujan sólo cerca. */
  spots: Spot[];
}
export interface Spot { k: 'drip' | 'mist' | 'bubble' | 'glow' | 'puff'; x: number; y: number; z: number; s: number; r?: number; g?: number; b?: number }

/** Rejilla procesada: alturas por vértice, profundidad de montañas, etc. */
export class Geo {
  readonly w: number;
  readonly h: number;
  readonly cls: Uint8Array;
  readonly sp: string[];
  readonly vh: Float32Array;
  readonly mdepth: Uint8Array;
  readonly amp: number;
  readonly snowy: boolean;
  /** Bioma dominante deducido de las casillas (decide el detalle del suelo). */
  readonly biome: 'prado' | 'bosque' | 'desierto' | 'nieve' | 'pantano' | 'cueva';
  static readonly C: TileClass[] = ['ground', 'water', 'wall', 'mount', 'roof', 'deck'];

  constructor(readonly g: Grid3D, readonly battle = false) {
    this.w = g.width;
    this.h = g.height;
    this.cls = new Uint8Array(this.w * this.h);
    this.sp = new Array<string>(this.w * this.h);
    let snow = 0, tre = 0, des = 0, swp = 0, cav = 0;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const s = g.sprite(x, y);
        this.sp[y * this.w + x] = s;
        this.cls[y * this.w + x] = Geo.C.indexOf(t3(s).c);
        if (s === 'snow' || s === 'snowPine' || s === 'ice') snow++;
        else if (s === 'tree' || s === 'pine') tre++;
        else if (s === 'sand' || s === 'cactus' || s === 'palm') des++;
        else if (s === 'mud' || s === 'swampWater' || s === 'deadTree') swp++;
        else if (s === 'caveFloor' || s === 'cryptFloor') cav++;
      }
    const area = this.w * this.h;
    this.snowy = snow / area > 0.12;
    this.biome = this.snowy ? 'nieve' : des / area > 0.22 ? 'desierto' : swp / area > 0.12 ? 'pantano' : tre / area > 0.14 ? 'bosque' : cav / area > 0.2 ? 'cueva' : 'prado';
    this.amp = battle ? 0 : g.kind === 'wild' || g.kind === 'world' ? 0.5 : g.kind === 'town' ? 0.14 : 0;
    this.mdepth = new Uint8Array(this.w * this.h);
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.klass(x, y) !== 'mount') continue;
        let d = 3;
        for (let r = 1; r <= 3 && d === 3; r++)
          for (let dy = -r; dy <= r && d === 3; dy++)
            for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r && this.klass(x + dx, y + dy) !== 'mount') { d = r - 1; break; }
        this.mdepth[y * this.w + x] = d;
      }
    this.vh = new Float32Array((this.w + 1) * (this.h + 1));
    for (let vy = 0; vy <= this.h; vy++)
      for (let vx = 0; vx <= this.w; vx++) {
        let s = 0;
        for (const [ox, oy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]] as const) s += this.tileH(Math.min(this.w - 1, Math.max(0, vx + ox!)), Math.min(this.h - 1, Math.max(0, vy + oy!)));
        this.vh[vy * (this.w + 1) + vx] = s / 4;
      }
  }

  klass(x: number, y: number): TileClass | 'out' {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 'out';
    return Geo.C[this.cls[y * this.w + x]!]!;
  }
  spriteAt(x: number, y: number): string {
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? '' : this.sp[y * this.w + x]!;
  }
  /** Altura base que aporta una casilla a sus vértices. */
  private tileH(x: number, y: number): number {
    const k = this.klass(x, y);
    if (k === 'water') return this.spriteAt(x, y) === 'swampWater' ? -0.4 : WATER_H;
    if (k === 'mount') return 0.7 + 0.62 * this.mdepth[y * this.w + x]! + vnoise(x * 0.8, y * 0.8, 7) * 0.5;
    const s = this.spriteAt(x, y);
    if (s === 'caveFloor' && !this.battle) return (vnoise(x * 0.35, y * 0.35, this.g.seed + 9) - 0.45) * 0.34 + (vnoise(x * 0.9, y * 0.9, this.g.seed + 4) - 0.5) * 0.1;
    const flat = s === 'cobble' || s === 'woodFloor' || s === 'carpet' || s === 'stoneFloor' || s === 'dock' || s === 'bridge';
    if (this.amp === 0 || flat) return flat && this.klass(x, y) !== 'deck' ? 0 : 0.01;
    const n = vnoise(x * 0.11, y * 0.11, this.g.seed) * 0.75 + vnoise(x * 0.3, y * 0.3, this.g.seed + 5) * 0.25;
    return (n - 0.45) * this.amp * 1.6 + (s === 'dirt' ? -0.04 : 0);
  }
  vert(vx: number, vy: number): number {
    return this.vh[vy * (this.w + 1) + vx]!;
  }
  /** Altura del suelo en coordenadas continuas (casilla i ocupa [i, i+1]). */
  heightAt(x: number, z: number): number {
    const fx = Math.min(this.w, Math.max(0, x)), fz = Math.min(this.h, Math.max(0, z));
    const x0 = Math.min(this.w - 1, Math.floor(fx)), z0 = Math.min(this.h - 1, Math.floor(fz));
    const tx0 = fx - x0, tz0 = fz - z0;
    const tx = tx0 * tx0 * (3 - 2 * tx0), tz = tz0 * tz0 * (3 - 2 * tz0);
    const a = this.vert(x0, z0), b = this.vert(x0 + 1, z0), c = this.vert(x0, z0 + 1), d = this.vert(x0 + 1, z0 + 1);
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
  }
  /** ¿Es una casilla de muro que se dibuja como roca orgánica (cuevas y mazmorras)? */
  isRock(x: number, y: number): boolean {
    const cx = Math.min(this.w - 1, Math.max(0, x)), cy = Math.min(this.h - 1, Math.max(0, y));
    if (this.klass(cx, cy) !== 'wall') return false;
    const sp = this.spriteAt(cx, cy);
    return sp === 'caveWall' || (this.g.kind === 'dungeon' && sp !== 'woodWall');
  }
  /** Rugosidad de la roca: 1 en cuevas, menos en mazmorras construidas. */
  get rough(): number {
    if (this._rough < 0) {
      let cave = 0;
      for (const s of this.sp) if (s === 'caveWall') cave++;
      this._rough = cave > 4 ? 1 : 0.5;
    }
    return this._rough;
  }
  private _rough = -1;
  /** Oficio de la sala (interiores) deducido de sus muebles. */
  get role(): InteriorRole {
    if (!this._role) {
      const n = new Map<string, number>();
      for (const sp of this.sp) n.set(sp, (n.get(sp) ?? 0) + 1);
      this._role = inferRole((q) => n.get(q) ?? 0);
    }
    return this._role;
  }
  private _role: InteriorRole | null = null;
  /** Rejilla de oclusores para las sombras de contacto horneadas. */
  get occ(): OccGrid {
    if (!this._occ) {
      this._occ = new OccGrid(this.w, this.h, (x, y): OccKind => {
        const k = this.klass(x, y);
        if (k === 'wall' || k === 'roof') return this.isRock(x, y) ? 0 : 2;
        if (k !== 'ground') return 0;
        const o = t3(this.spriteAt(x, y)).obj;
        return !o ? 0 : o === 'tree' || o === 'pine' || o === 'snowpine' || o === 'palm' || o === 'dead' ? 1 : o === 'rock' || o === 'bush' || o === 'tent' || o === 'well' ? 3 : 0;
      });
    }
    return this._occ;
  }
  private _occ: OccGrid | null = null;
  /** Cobertura de roca 0..1 en un punto (interpolada entre centros de casilla con ondulación). */
  rockAmt(px: number, pz: number): number {
    const sd = this.g.seed;
    const wx = px + (vnoise(px * 1.7, pz * 1.7, sd + 31) - 0.5) * 0.6 * this.rough;
    const wz = pz + (vnoise(px * 1.7 + 9, pz * 1.7 + 4, sd + 32) - 0.5) * 0.6 * this.rough;
    const fx = wx - 0.5, fz = wz - 0.5;
    const x0 = Math.floor(fx), z0 = Math.floor(fz), tx = fx - x0, tz = fz - z0;
    const a = this.isRock(x0, z0) ? 1 : 0, b = this.isRock(x0 + 1, z0) ? 1 : 0, c = this.isRock(x0, z0 + 1) ? 1 : 0, d = this.isRock(x0 + 1, z0 + 1) ? 1 : 0;
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
  }
  /** Altura de la roca sobre el suelo en un punto (0 en el suelo libre). */
  rockH(px: number, pz: number): number {
    const f = this.rockAmt(px, pz);
    if (f <= 0.001) return 0;
    const r = this.rough, sd = this.g.seed;
    const e = 0.07 + 0.1 * r;
    let u = Math.min(1, Math.max(0, (f - (0.5 - e)) / (2 * e)));
    u = u * u * (3 - 2 * u);
    const n = vnoise(px * 1.9, pz * 1.9, sd + 17), n2 = vnoise(px * 5.3, pz * 5.3, sd + 18);
    return u * (1.25 + 0.35 * r + (n - 0.5) * 0.95 * r + (n2 - 0.5) * 0.22 * r);
  }
  isBlock(x: number, y: number): boolean {
    const k = this.klass(x, y);
    return k === 'wall' || k === 'roof';
  }
  /** Alturas de las esquinas superiores de un bloque: [x0z0, x1z0, x1z1, x0z1]. */
  cornerTops(x: number, y: number): [number, number, number, number] {
    const k = this.klass(x, y);
    const v = [this.vert(x, y), this.vert(x + 1, y), this.vert(x + 1, y + 1), this.vert(x, y + 1)] as const;
    if (k === 'roof') {
      let n = 0, s = 0;
      while (this.klass(x, y - 1 - n) === 'roof') n++;
      while (this.klass(x, y + 1 + s) === 'roof') s++;
      const rows = n + s + 1, peak = Math.max(1, rows / 2);
      const prof = (p: number): number => 0.98 + 0.46 * (Math.min(p, rows - p, peak) / peak);
      const a = prof(n), b = prof(n + 1);
      return [v[0] + a, v[1] + a, v[2] + b, v[3] + b];
    }
    const sp = this.spriteAt(x, y);
    const hh = t3(sp).h ?? 1.2;
    const jit = sp === 'caveWall' ? 0.5 : sp === 'woodWall' ? 0 : 0.2;
    const j = (cx: number, cy: number): number => (hash2(cx, cy, 3) - 0.5) * jit;
    return [v[0] + hh + j(x, y), v[1] + hh + j(x + 1, y), v[2] + hh + j(x + 1, y + 1), v[3] + hh + j(x, y + 1)];
  }
}

// ------------------------------------------------------------------ colores
const C = (h: string): RGB => hexRgb(h);
const cache = new Map<string, RGB>();
const col = (h: string): RGB => {
  let c = cache.get(h);
  if (!c) cache.set(h, (c = C(h)));
  return c;
};
const STRATA_WARM: RGB = [0.62, 0.48, 0.34], STRATA_COOL: RGB = [0.34, 0.38, 0.5];
const PLASTER = C('#d8c9ac'), WET = C('#6f6044'), BED = C('#4d6a66');
const NEUTRAL = new Set(['pebbles', 'scrub', 'log', 'bush', 'flowers', 'rock']);
const TREE_LIKE = new Set(['tree', 'pine', 'snowpine', 'palm', 'dead']);

function groundColor(geo: Geo, x: number, y: number, vyh: number): RGB {
  const k = geo.klass(x, y);
  const sp = geo.spriteAt(x, y);
  if (k === 'out') return col('#3a3a3a');
  if (k === 'water' || k === 'deck') return BED;
  if (k === 'wall') return col('#5d5a66');
  if (k === 'roof') return col(G);
  if (k === 'mount') {
    const rock = col(t3(sp).col);
    const low = col(geo.snowy ? SN : G);
    const hi = geo.snowy ? col(SN) : shade(rock, 1.18);
    const m = mix(low, rock, Math.min(1, Math.max(0, (vyh - 0.2) / 0.8)));
    return mix(m, hi, Math.min(1, Math.max(0, (vyh - 1.9) / 0.9)));
  }
  if (NEUTRAL.has(sp)) {
    // Decorados bajos (matorral, guijarros, tronco...): el suelo toma el color del terreno de al lado (nieve, arena...).
    for (let r = 1; r <= 2; r++) {
      for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]] as const) {
        const q = geo.spriteAt(x + dx, y + dy);
        const d = t3(q);
        if (geo.klass(x + dx, y + dy) === 'ground' && !d.obj) return col(d.col);
      }
    }
  }
  return col(t3(sp).col);
}

function occlusion(geo: Geo, x: number, y: number): number {
  const k = geo.klass(x, y);
  if (k === 'wall' || k === 'roof') return 1;
  if (k === 'ground') {
    const o = t3(geo.spriteAt(x, y)).obj;
    if (o) return TREE_LIKE.has(o) ? 0.6 : 0.22;
  }
  return 0;
}

export interface BuildOpts { density: number; /** Subdivisiones por casilla del suelo orgánico (2..4). */ sub?: number; /** Hay mapa de sombras: las de contacto se atenúan. */ shadowMap?: boolean; /** Escenario de batalla: suelo liso, sin antorchas ni braseros. */ battle?: boolean }

export function buildChunk(geo: Geo, cx: number, cz: number, opts: BuildOpts = { density: 1 }): ChunkData {
  const T = new MeshBuilder(), Wm = new MeshBuilder();
  const inst = new Map<string, number[]>();
  const lights: Light[] = [];
  const spots: Spot[] = [];
  const addInst = (id: string, x: number, y: number, z: number, rot: number, sc: number, c: RGB = [1, 1, 1]): void => {
    let a = inst.get(id);
    if (!a) inst.set(id, (a = []));
    a.push(x, y, z, rot, sc, c[0], c[1], c[2]);
  };
  const x0 = cx * CHUNK, y0 = cz * CHUNK;
  const x1 = Math.min(geo.w, x0 + CHUNK), y1 = Math.min(geo.h, y0 + CHUNK);
  const outdoor = geo.g.kind === 'town' || geo.g.kind === 'wild' || geo.g.kind === 'world';
  const dens = opts.density;

  // Color y oclusión por vértice (con las 4 casillas que lo rodean).
  const vcolor = (vx: number, vy: number, own: RGB, ownW: number): RGB => {
    let r = 0, g = 0, b = 0, occ = 0, wat = 0, n = 0;
    for (const [ox, oy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]] as const) {
      const tx = vx + ox!, ty = vy + oy!;
      const c = groundColor(geo, tx, ty, geo.vert(vx, vy));
      r += c[0]; g += c[1]; b += c[2]; n++;
      occ += occlusion(geo, tx, ty);
      if (geo.klass(tx, ty) === 'water') wat++;
    }
    let c: RGB = [r / n, g / n, b / n];
    c = mix(c, own, ownW);
    if (wat > 0 && wat < 4) c = mix(c, WET, 0.35 * (wat / 4) + 0.1);
    const o = occ / n;
    return shade(c, 1 - 0.4 * o);
  };

  const organic = geo.amp > 0 && !opts.battle;
  // Intensidad de la sombra de contacto horneada: más suave si hay mapa de sombras (Alta).
  const cs = opts.shadowMap ? 0.16 : 0.3;
  // Oclusión (x) y agua cercana (y) por esquina: compartidas entre casillas, así no hay cortes.
  const vocc = (vx: number, vy: number): [number, number] => {
    let occ = 0, wat = 0;
    for (const [ox, oy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]] as const) {
      const tx = vx + ox!, ty = vy + oy!;
      occ += occlusion(geo, tx, ty);
      if (geo.klass(tx, ty) === 'water') wat++;
    }
    return [occ / 4, wat / 4];
  };
  const bil = (q: ReadonlyArray<[number, number]>, u: number, v: number, i: 0 | 1): number => (q[0]![i] * (1 - u) + q[1]![i] * u) * (1 - v) + (q[3]![i] * (1 - u) + q[2]![i] * u) * v;
  let curPh = 0, curPx = 0, curPz = 0;
  const sampler = (tx: number, ty: number): RGB => patchTone(groundColor(geo, tx, ty, curPh), patchOf(geo.spriteAt(tx, ty)), curPx, curPz, geo.g.seed);

  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const k = geo.klass(x, y);
      const sp = geo.spriteAt(x, y);
      const def = t3(sp);
      const hv = [geo.vert(x, y), geo.vert(x + 1, y), geo.vert(x + 1, y + 1), geo.vert(x, y + 1)];

      if (k === 'ground' || k === 'mount' || k === 'water' || k === 'deck') {
        const own = k === 'mount' ? groundColor(geo, x, y, (hv[0]! + hv[1]! + hv[2]! + hv[3]!) / 4) : groundColor(geo, x, y, 0);
        const own1 = k === 'ground' ? 0.5 : 0.25;
        const cc = organic ? null : ([vcolor(x, y, own, own1), vcolor(x + 1, y, own, own1), vcolor(x + 1, y + 1, own, own1), vcolor(x, y + 1, own, own1)] as [RGB, RGB, RGB, RGB]);
        const oc = organic ? ([vocc(x, y), vocc(x + 1, y), vocc(x + 1, y + 1), vocc(x, y + 1)] as const) : null;
        // Subdivisión suave: alturas con interpolación curva y normales del relieve (sin facetas).
        const SUB = organic ? Math.max(2, Math.min(4, opts.sub ?? (dens < 0.5 ? 2 : 4))) : geo.amp > 0 || k === 'mount' || sp === 'caveFloor' ? 3 : 1;
        const gv: Array<{ p: number[]; n: number[]; c: RGB }> = [];
        const e = 0.18;
        for (let j = 0; j <= SUB; j++)
          for (let i = 0; i <= SUB; i++) {
            const u = i / SUB, v = j / SUB, px = x + u, pz = y + v;
            const ph = SUB === 1 ? hv[0]! + (hv[1]! - hv[0]!) * u + (hv[3]! - hv[0]!) * v + (hv[0]! - hv[1]! - hv[3]! + hv[2]!) * u * v : geo.heightAt(px, pz);
            let n = [0, 1, 0];
            if (SUB > 1) {
              const gx = geo.heightAt(px + e, pz) - geo.heightAt(px - e, pz), gz = geo.heightAt(px, pz + e) - geo.heightAt(px, pz - e);
              const l = Math.hypot(gx, 2 * e, gz);
              n = [-gx / l, (2 * e) / l, -gz / l];
            }
            let fc: RGB;
            if (organic && oc) {
              curPh = ph;
              curPx = px; curPz = pz;
              const sharp = k === 'ground' ? 0.8 : 0.35;
              let c0 = splatColor(sampler, px, pz, geo.g.seed, sharp);
              const occ = bil(oc, u, v, 0), wat = bil(oc, u, v, 1);
              if (wat > 0.01 && wat < 0.99) c0 = mix(c0, WET, 0.45 * Math.min(1, wat * 1.6));
              fc = shade(c0, 1 - 0.46 * occ);
              if (outdoor && geo.amp > 0) fc = shade(fc, 1 - cs * contactShade(geo.occ, px, pz));
            } else {
              const bl = mix(mix(cc![0], cc![1], u), mix(cc![3], cc![2], u), v);
              const patch = opts.battle ? 0.95 + 0.1 * vnoise(px * 0.32, pz * 0.32, geo.g.seed + 3) : k === 'ground' && geo.amp > 0 ? 0.93 + 0.14 * vnoise(px * 0.45, pz * 0.45, geo.g.seed + 3) : 0.97 + 0.06 * hash2(x, y, 11);
              fc = shade(bl, patch);
            }
            gv.push({ p: [px, ph, pz], n, c: fc });
          }
        const gi = (i: number, j: number): { p: number[]; n: number[]; c: RGB } => gv[j * (SUB + 1) + i]!;
        for (let j = 0; j < SUB; j++)
          for (let i = 0; i < SUB; i++) {
            const A = gi(i, j), Bq = gi(i + 1, j), Cq = gi(i + 1, j + 1), D = gi(i, j + 1);
            if (((x + y + i + j) & 1) === 0) {
              T.triN(A.p, D.p, Cq.p, A.n, D.n, Cq.n, A.c, D.c, Cq.c);
              T.triN(A.p, Cq.p, Bq.p, A.n, Cq.n, Bq.n, A.c, Cq.c, Bq.c);
            } else {
              T.triN(A.p, D.p, Bq.p, A.n, D.n, Bq.n, A.c, D.c, Bq.c);
              T.triN(Bq.p, D.p, Cq.p, Bq.n, D.n, Cq.n, Bq.c, D.c, Cq.c);
            }
          }
        // Agua: cubre las casillas con alguna esquina bajo el nivel del agua.
        if (hv.some((h) => h < WATER_Y)) {
          const wc = col(k === 'water' ? def.col : geo.klass(x - 1, y) === 'water' ? t3(geo.spriteAt(x - 1, y)).col : geo.klass(x + 1, y) === 'water' ? t3(geo.spriteAt(x + 1, y)).col : geo.klass(x, y - 1) === 'water' ? t3(geo.spriteAt(x, y - 1)).col : t3(geo.spriteAt(x, y + 1)).col);
          const sh = hv.map((h) => Math.min(1, Math.max(0, (WATER_Y - h) / 0.38)));
          const wp = [[x, WATER_Y, y], [x, WATER_Y, y + 1], [x + 1, WATER_Y, y + 1], [x + 1, WATER_Y, y]];
          Wm.quad(wp[0]!, wp[1]!, wp[2]!, wp[3]!, wc, [sh[0]!, sh[3]!, sh[2]!, sh[1]!]);
        }
        if (k === 'deck') {
          const horiz = geo.klass(x - 1, y) === 'deck' || geo.klass(x + 1, y) === 'deck' || (geo.klass(x, y - 1) !== 'deck' && geo.klass(x, y + 1) !== 'deck' && geo.klass(x - 1, y) !== 'water');
          const dc = col(def.col);
          const dy = 0.05;
          for (let i = 0; i < 4; i++) {
            const c = shade(dc, 0.88 + 0.2 * hash2(x * 4 + i, y, 5));
            if (horiz) T.quad([x, dy, y + i / 4], [x, dy, y + (i + 1) / 4 - 0.01], [x + 1, dy, y + (i + 1) / 4 - 0.01], [x + 1, dy, y + i / 4], c);
            else T.quad([x + i / 4, dy, y], [x + i / 4, dy, y + 1], [x + (i + 1) / 4 - 0.01, dy, y + 1], [x + (i + 1) / 4 - 0.01, dy, y], c);
          }
          // Barandillas sobre el agua.
          for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
            if (geo.klass(x + dx!, y + dz!) !== 'water') continue;
            const px = x + 0.5 + dx! * 0.46, pz = y + 0.5 + dz! * 0.46;
            T.box(px, dy, pz, dx === 0 ? 0.92 : 0.06, 0.07, dz === 0 ? 0.92 : 0.06, shade(dc, 0.75));
            for (const o of [-0.4, 0.4]) T.box(px + (dx === 0 ? o : 0), dy, pz + (dz === 0 ? o : 0), 0.07, 0.34, 0.07, shade(dc, 0.62));
          }
        }
        // --- objetos e instancias sobre el suelo
        const gy = geo.heightAt(x + 0.5, y + 0.5);
        const h1 = hash2(x, y, 21), h2 = hash2(x, y, 22), h3 = hash2(x, y, 23);
        if (k === 'ground') {
          if (def.obj) placeObject(geo, def.obj, x, y, gy, h1, h2, h3, addInst, lights);
          else if (opts.battle) {
            // Detalles pequeños (hierba, guijarros, flores, setas, juncos): nada que tape a los combatientes.
            if (sp === 'grass' || sp === 'flowers') {
              if (h1 < 0.55 * dens) addInst('tuft', x + 0.15 + hash2(x, y, 30) * 0.7, gy, y + 0.15 + hash2(x, y, 40) * 0.7, h3 * 6.28, 0.45 + h2 * 0.4, [0.9 + h3 * 0.2, 0.9 + h1 * 0.2, 0.9]);
              if (h2 < 0.05 * dens) addInst('flowers', x + 0.5, gy, y + 0.5, h3 * 6.28, 0.8 + h1 * 0.5);
            } else if (sp === 'mud') {
              if (h1 < 0.1 * dens) addInst('mushroom', x + h2, gy, y + h3, h2 * 9, 0.7 + h1 * 3);
              if (h2 < 0.05 * dens && y < 16) addInst('reed', x + h1, gy, y + h3, h1 * 9, 0.4 + h3 * 0.3);
            } else if (h1 < 0.1 * dens && sp !== 'woodFloor' && sp !== 'dock') addInst('pebble', x + h2, gy, y + h3, h1 * 20, 0.5 + h2 * 0.7, sp === 'snow' ? [0.9, 0.95, 1] : [1, 1, 1]);
          } else {
            if (outdoor) {
              groundDetails(geo, x, y, sp, gy, dens, addInst);
              for (const it of biomeDeco(decoCtx(geo, x, y, sp, dens))) addInst(it.id, x + it.dx, geo.heightAt(x + it.dx, y + it.dz) + (it.dy ?? 0), y + it.dz, it.rot, it.sc, it.tint);
            }
            if (geo.g.kind === 'interior') for (const it of floorDeco(interiorCtx(geo, x, y), sp, sp === 'carpet' ? rugMask((dx, dz) => geo.spriteAt(x + dx, y + dz) === 'carpet') : 0)) addInst(it.id, x + it.dx, gy, y + it.dz, it.rot, it.sc);
            if (geo.g.kind === 'town' && (sp === 'cobble' || sp === 'dirt') && !opts.battle) townDeco(geo, x, y, gy, addInst, lights);
            else if (sp === 'caveFloor' && h1 < 0.05 * dens) addInst('pebble', x + h2, gy, y + h3, h1 * 20, 0.8);
            const rockNear = geo.g.kind === 'dungeon' && (geo.isRock(x - 1, y) || geo.isRock(x + 1, y) || geo.isRock(x, y - 1) || geo.isRock(x, y + 1));
            if (sp === 'caveFloor' && h2 < (rockNear ? 0.045 : 0.012)) {
              const hue = hash2(x, y, 61);
              const tint: RGB = hue < 0.6 ? [1, 1, 1] : hue < 0.85 ? [1.05, 0.55, 1.1] : [0.6, 1.05, 0.75];
              addInst('crystal', x + 0.5, gy, y + 0.5, h3 * 6, 0.8 + h1, tint);
              lights.push({ x: x + 0.5, y: gy + 0.4, z: y + 0.5, r: 0.3 * tint[0], g: 0.8 * tint[1], b: tint[2], rad: 3.4, k: 'crystal' });
            }
            if (geo.g.kind === 'dungeon' && sp !== 'water') {
              if (rockNear && hash2(x, y, 71) < 0.2) {
                const ox = geo.isRock(x - 1, y) ? -0.32 : geo.isRock(x + 1, y) ? 0.32 : (hash2(x, y, 72) - 0.5) * 0.6;
                const oz = geo.isRock(x, y - 1) ? -0.32 : geo.isRock(x, y + 1) ? 0.32 : (hash2(x, y, 73) - 0.5) * 0.6;
                addInst(hash2(x, y, 74) < 0.5 ? 'stalag' : 'stalag2', x + 0.5 + ox, gy, y + 0.5 + oz, hash2(x, y, 75) * 6.28, 0.7 + hash2(x, y, 76) * 0.8);
              }
              // Braseros sueltos junto a las paredes de las salas.
              if (hash2(x, y, 77) < 0.011 && (rockNear || geo.g.kind === 'dungeon' && hash2(x, y, 78) < 0.4)) {
                addInst('brazier', x + 0.5, gy, y + 0.5, 0, 1);
                lights.push({ x: x + 0.5, y: gy + 0.75, z: y + 0.5, r: 1, g: 0.55, b: 0.22, rad: 7.5, k: 'fire' });
              }
            }
            if (geo.g.kind === 'dungeon' && !opts.battle) caveDeco(geo, x, y, sp, gy, dens, rockNear, addInst, lights, spots);
            const nearWater = geo.klass(x - 1, y) === 'water' || geo.klass(x + 1, y) === 'water' || geo.klass(x, y - 1) === 'water' || geo.klass(x, y + 1) === 'water';
            if (nearWater && h1 < 0.55 * dens && outdoor) addInst('reed', x + 0.2 + h2 * 0.6, gy - 0.05, y + 0.2 + h3 * 0.6, h1 * 9, 0.8 + h3 * 0.7);
            if (sp === 'mud' && h2 < 0.06 * dens) addInst('mushroom', x + h1, gy, y + h3, h2 * 9, 0.8 + h1 * 0.5);
          }
        } else if (k === 'water' && outdoor && !opts.battle) {
          const shallow = hv.some((h) => h > WATER_Y - 0.3);
          for (const it of waterDeco(decoCtx(geo, x, y, sp, dens), shallow)) {
            const swamp = sp === 'swampWater';
            addInst(it.id, x + it.dx, (it.id === 'lilyf' || it.id === 'bubbles' || it.id === 'buoy' ? WATER_Y + 0.01 : swamp ? -0.4 : Math.max(geo.heightAt(x + it.dx, y + it.dz), WATER_Y - 0.35)), y + it.dz, it.rot, it.sc, it.tint);
            if (it.id === 'bubbles') spots.push({ k: 'bubble', x: x + it.dx, y: WATER_Y + 0.02, z: y + it.dz, s: h1 });
          }
          waterfall(geo, x, y, T, spots);
        } else if (k === 'mount' && outdoor && !opts.battle) {
          const mh = (hv[0]! + hv[1]! + hv[2]! + hv[3]!) / 4;
          for (const it of mountainDeco(decoCtx(geo, x, y, sp, dens), mh)) addInst(it.id, x + it.dx, geo.heightAt(x + it.dx, y + it.dz) - 0.04, y + it.dz, it.rot, it.sc, it.tint);
        } else if (k === 'deck' && outdoor && !opts.battle) {
          deckProps(geo, x, y, h1, h2, addInst, lights);
        }
        if (k === 'ground' && geo.g.kind !== 'town' && rockTouch(geo, x, y)) rockSkin(geo, x, y, T, inst, lights, opts.battle, spots);
        continue;
      }

      if (geo.isRock(x, y)) {
        rockSkin(geo, x, y, T, inst, lights, opts.battle, spots);
        continue;
      }
      // --- bloques: muros y tejados
      // La roca maciza (sin ningún suelo alrededor) no se dibuja: así los pasillos quedan rodeados de sombra.
      if (k === 'wall' && geo.g.kind !== 'town') {
        let open = false;
        for (let dy = -1; dy <= 1 && !open; dy++) for (let dx = -1; dx <= 1; dx++) { const kk = geo.klass(x + dx, y + dy); if (kk !== 'wall' && kk !== 'roof' && kk !== 'out') { open = true; break; } }
        if (!open) continue;
      }
      const tops = geo.cornerTops(x, y);
      const base = col(def.col);
      const topCol = k === 'roof' ? shade(base, 0.95 + 0.1 * hash2(x, y, 9)) : shade(base, geo.g.kind === 'town' ? 1.15 : 0.92);
      // Aristas libres (sin bloque vecino): norte, sur, oeste, este. Se biselan y se redondean con normales.
      const B = sp === 'caveWall' ? 0.24 : sp === 'woodWall' || k === 'roof' ? 0.07 : 0.12;
      const free = { n: !geo.isBlock(x, y - 1), s: !geo.isBlock(x, y + 1), w: !geo.isBlock(x - 1, y), e: !geo.isBlock(x + 1, y) };
      // Esquinas: NO, NE, SE, SO; cada una toca dos aristas.
      const cn: Array<{ cx: number; cz: number; a: boolean; b: boolean; ax: number; az: number; bx: number; bz: number }> = [
        { cx: x, cz: y, a: free.n, b: free.w, ax: 0, az: -1, bx: -1, bz: 0 },
        { cx: x + 1, cz: y, a: free.n, b: free.e, ax: 0, az: -1, bx: 1, bz: 0 },
        { cx: x + 1, cz: y + 1, a: free.s, b: free.e, ax: 0, az: 1, bx: 1, bz: 0 },
        { cx: x, cz: y + 1, a: free.s, b: free.w, ax: 0, az: 1, bx: -1, bz: 0 },
      ];
      const outOf = (i: number): [number, number] => {
        const q = cn[i]!;
        let ox = 0, oz = 0;
        if (q.a) { ox += q.ax; oz += q.az; }
        if (q.b) { ox += q.bx; oz += q.bz; }
        const l = Math.hypot(ox, oz);
        return l > 0 ? [ox / l, oz / l] : [0, 0];
      };
      const topV = cn.map((q, i) => {
        let ix = 0, iz = 0;
        if (q.a) { ix -= q.ax * B; iz -= q.az * B; }
        if (q.b) { ix -= q.bx * B; iz -= q.bz * B; }
        const [ox, oz] = outOf(i);
        const nl = Math.hypot(ox * 0.6, 1, oz * 0.6);
        return { p: [q.cx + ix, tops[i]!, q.cz + iz], n: [(ox * 0.6) / nl, 1 / nl, (oz * 0.6) / nl], bev: Math.hypot(ox, oz) > 0 };
      });
      // Normal real del plano de la cara (los tejados tienen pendiente) mezclada con el redondeo de los bordes.
      {
        const p0 = topV[0]!.p, p1 = topV[1]!.p, p3 = topV[3]!.p;
        const e1 = [p1[0]! - p0[0]!, p1[1]! - p0[1]!, p1[2]! - p0[2]!], e2 = [p3[0]! - p0[0]!, p3[1]! - p0[1]!, p3[2]! - p0[2]!];
        let pn = [e2[1]! * e1[2]! - e2[2]! * e1[1]!, e2[2]! * e1[0]! - e2[0]! * e1[2]!, e2[0]! * e1[1]! - e2[1]! * e1[0]!];
        const pl = Math.hypot(pn[0]!, pn[1]!, pn[2]!) || 1;
        pn = [pn[0]! / pl, pn[1]! / pl, pn[2]! / pl];
        for (const v of topV) {
          const nx = v.n[0]! * 0.5 + pn[0]!, ny = v.n[1]! * 0.5 + pn[1]!, nz = v.n[2]! * 0.5 + pn[2]!, l = Math.hypot(nx, ny, nz) || 1;
          v.n = [nx / l, ny / l, nz / l];
        }
      }
      if (k === 'roof') {
        // Tejas: franjas con un tono alterno suave (de norte a sur) en vez de un plano liso.
        const S = 4;
        const lerp3 = (a: number[], b: number[], u: number): number[] => [a[0]! + (b[0]! - a[0]!) * u, a[1]! + (b[1]! - a[1]!) * u, a[2]! + (b[2]! - a[2]!) * u];
        for (let i = 0; i < S; i++) {
          const u0 = i / S, u1 = (i + 1) / S;
          const cs = shade(topCol, i % 2 ? 1.05 : 0.93);
          const cs2 = shade(topCol, i % 2 ? 0.93 : 1.05);
          const a = lerp3(topV[0]!.p, topV[3]!.p, u0), b = lerp3(topV[1]!.p, topV[2]!.p, u0), c2 = lerp3(topV[1]!.p, topV[2]!.p, u1), d = lerp3(topV[0]!.p, topV[3]!.p, u1);
          const na = lerp3(topV[0]!.n, topV[3]!.n, u0), nb = lerp3(topV[1]!.n, topV[2]!.n, u0), nc = lerp3(topV[1]!.n, topV[2]!.n, u1), nd = lerp3(topV[0]!.n, topV[3]!.n, u1);
          T.triN(a, d, c2, na, nd, nc, cs, cs2, cs2);
          T.triN(a, c2, b, na, nc, nb, cs, cs2, cs);
        }
      } else {
        T.triN(topV[0]!.p, topV[3]!.p, topV[2]!.p, topV[0]!.n, topV[3]!.n, topV[2]!.n, topCol, topCol, topCol);
        T.triN(topV[0]!.p, topV[2]!.p, topV[1]!.p, topV[0]!.n, topV[2]!.n, topV[1]!.n, topCol, topCol, topCol);
      }
      if (k === 'roof') {
        if (hash2(x, y, 4) > 0.86 && geo.klass(x, y - 1) === 'roof') { const cy = (tops[0] + tops[3]) / 2 + 0.05; addInst('chimney', x + 0.5, cy, y + 0.5, 0, 1); lights.push({ x: x + 0.5, y: cy + 0.6, z: y + 0.5, r: 0, g: 0, b: 0, rad: 0, k: 'smoke' }); }
      }
      // Lados: hasta la altura del vecino o del suelo; el borde superior baja un bisel con normal suave.
      const edges: Array<[number, number, number, number, number, number, number, number, boolean]> = [
        [0, -1, x, y, x + 1, y, 0, 1, free.n], [0, 1, x + 1, y + 1, x, y + 1, 2, 3, free.s], [-1, 0, x, y + 1, x, y, 3, 0, free.w], [1, 0, x + 1, y, x + 1, y + 1, 1, 2, free.e],
      ];
      for (const [dx, dz, ax, az, bx, bz, ia, ib, fr] of edges) {
        const nx = x + dx, ny = y + dz;
        const ta = tops[ia]!, tb = tops[ib]!;
        let la: number, lb: number;
        if (geo.isBlock(nx, ny)) {
          const nt = geo.cornerTops(nx, ny);
          la = Math.min(ta, topAt(nt, nx, ny, ax, az));
          lb = Math.min(tb, topAt(nt, nx, ny, bx, bz));
          if (ta - la < 0.02 && tb - lb < 0.02) continue;
        } else {
          la = geo.vert(ax, az) - 0.05;
          lb = geo.vert(bx, bz) - 0.05;
        }
        const wallCol = k === 'roof' ? PLASTER : base;
        const faceK = dz === 1 ? 1 : dz === -1 ? 0.72 : 0.86;
        const cT = shade(wallCol, faceK * (0.92 + 0.1 * hash2(x, y, 6)));
        const cB = shade(cT, 0.7);
        const bv = fr ? B : 0;
        const oa = outOf(ia), ob = outOf(ib);
        const wn = (o: [number, number], up: number): number[] => {
          const l = Math.hypot(o[0] || dx, up, o[1] || dz);
          return [(o[0] || dx) / l, up / l, (o[1] || dz) / l];
        };
        const A1 = [ax, ta - bv, az], B1 = [bx, tb - bv, bz], A0 = [ax, la, az], B0 = [bx, lb, bz];
        T.triN(A0, B0, B1, wn(oa, 0), wn(ob, 0), wn(ob, 0.45), cB, cB, cT);
        T.triN(A0, B1, A1, wn(oa, 0), wn(ob, 0.45), wn(oa, 0.45), cB, cT, cT);
        if (fr) {
          // Bisel: del borde de la pared al borde de la cara superior.
          const ta2 = topV[ia]!, tb2 = topV[ib]!;
          T.triN(A1, B1, tb2.p, wn(oa, 0.45), wn(ob, 0.45), tb2.n, cT, cT, topCol);
          T.triN(A1, tb2.p, ta2.p, wn(oa, 0.45), tb2.n, ta2.n, cT, topCol, topCol);
        }
        // Ventanas y detalle en fachadas de casa orientadas al sur.
        if (sp === 'woodWall' && dz === 1 && !geo.isBlock(nx, ny)) {
          const gy = (la + lb) / 2;
          if (hash2(x, y, 8) > 0.35) {
            const wx = x + 0.5, wy = gy + 0.5, ww = 0.24;
            const wf = T.count;
            T.rbox(wx, wy - 0.17, y + 1.0, ww * 2, 0.34, 0.05, [1.25, 0.95, 0.5], { r: 0.1, lo: 1, hi: 1 });
            for (let q = wf * 10 + 9; q < T.v.length; q += 10) T.v[q] = 3;
            T.rbox(wx, wy - 0.22, y + 1.02, 0.64, 0.05, 0.1, col('#6a4a2c'), { r: 0.02 });
            lights.push({ x: wx, y: wy, z: y + 1.4, r: 1, g: 0.72, b: 0.35, rad: 2.6, k: 'window' });
          }
          if (geo.g.kind === 'interior' && !opts.battle) for (const w of wallDeco(interiorCtx(geo, x, y), hash2(x, y, 8) > 0.35)) if (w) addInst(w.id, x + w.dx, gy - 0.5 + w.dy + 0.05, y + w.dz - 0.02, w.rot, w.sc);
        }
      }
      if (sp === 'stoneWall' && geo.g.kind === 'town') {
        if (free.s && hash2(x, y, 14) < 0.5) addInst('merlons', x + 0.5, tops[0] - 0.02, y + 0.78, 0, 1);
        if (free.n && hash2(x, y, 15) < 0.5) addInst('merlons', x + 0.5, tops[0] - 0.02, y + 0.22, 0, 1);
        if (hash2(x, y, 16) < 0.07) addInst(`banner${Math.floor(hash2(x, y, 17) * 3)}`, x + 0.5, tops[0] - 0.02, y + 0.5, hash2(x, y, 18) * 6.28, 1);
      }
      if (sp === 'stoneWall' || sp === 'cryptWall' || sp === 'caveWall') {
        // Antorchas en muros que dan a suelo (mazmorras y cuevas).
        if (hash2(x, y, 12) < 0.07 && geo.g.kind !== 'town' && !opts.battle) {
          for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
            if (geo.klass(x + dx!, y + dz!) === 'ground') {
              const ty = tops[0] - 0.7;
              addInst('torch', x + 0.5 + dx! * 0.5, ty, y + 0.5 + dz! * 0.5, Math.atan2(dx!, dz!), 1);
              lights.push({ x: x + 0.5 + dx! * 0.7, y: ty + 0.5, z: y + 0.5 + dz! * 0.7, r: 1, g: 0.62, b: 0.25, rad: 5.5, k: 'fire' });
              break;
            }
          }
        }
      }
    }
  return { cx, cz, terrain: T.toArray(), water: Wm.toArray(), inst, lights, spots };
}



// ------------------------------------------------------------------ decorado por bioma (v0.34)
const ROAD_SP = new Set(['cobble', 'dirt', 'gravel', 'woodFloor', 'stoneFloor', 'dock', 'bridge', 'carpet']);
/** Vecindad de una casilla para las reglas de decorado. */
function decoCtx(geo: Geo, x: number, y: number, sp: string, dens: number): DecoCtx {
  let water4 = false, water2 = false, deck2 = false, walls = 0, mount = false;
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      const k = geo.klass(x + dx, y + dy);
      const near = Math.abs(dx) + Math.abs(dy) === 1;
      if (k === 'water') { water2 = true; if (near) water4 = true; }
      else if (k === 'deck') deck2 = true;
      else if (near && (k === 'wall' || k === 'roof')) walls++;
      else if (k === 'mount' && Math.abs(dx) <= 1 && Math.abs(dy) <= 1) mount = true;
    }
  const blk = (dx: number, dz: number): boolean => geo.isBlock(x + dx, y + dz);
  const corridor = blk(0, -1) && blk(0, 1) && !blk(-1, 0) && !blk(1, 0) ? 'x' : blk(-1, 0) && blk(1, 0) && !blk(0, -1) && !blk(0, 1) ? 'z' : null;
  return { biome: geo.biome, kind: geo.g.kind, sp, x, y, seed: geo.g.seed, dens, water4, water2, deck2, walls, road: ROAD_SP.has(sp), mount, corridor };
}

/** Contexto de interior: oficio de la sala y casillas libres vecinas. */
function interiorCtx(geo: Geo, x: number, y: number): { role: InteriorRole; x: number; y: number; seed: number; freeAt(dx: number, dz: number): boolean } {
  return {
    role: geo.role, x, y, seed: geo.g.seed,
    freeAt: (dx, dz) => geo.klass(x + dx, y + dz) === 'ground' && !t3(geo.spriteAt(x + dx, y + dz)).obj,
  };
}

/** Pilotes, faroles marinos y barcas de un muelle. */
function deckProps(geo: Geo, x: number, y: number, h1: number, h2: number, add: (id: string, x: number, y: number, z: number, rot: number, sc: number, c?: RGB) => void, lights: Light[]): void {
  const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;
  let lamp = false;
  for (const [dx, dz] of dirs) {
    if (geo.klass(x + dx, y + dz) !== 'water') continue;
    // Pilote en una esquina del borde con agua.
    if (hash2(x, y, 1401 + dx * 3 + dz) < 0.55) add('dockpost', x + 0.5 + dx * 0.46 + (dx === 0 ? (hash2(x, y, 1402) < 0.5 ? -0.4 : 0.4) : 0), 0, y + 0.5 + dz * 0.46 + (dz === 0 ? (hash2(x, y, 1403) < 0.5 ? -0.4 : 0.4) : 0), hash2(x, y, 1404) * 6.28, 1);
    // Barca amarrada en la casilla de agua vecina, si cabe.
    const bx = x + dx, bz = y + dz;
    let roomy = true;
    for (const [ex, ez] of dirs) if (geo.klass(bx + ex, bz + ez) === 'out') roomy = false;
    if (roomy && h1 < 0.16 && geo.klass(bx + dx, bz + dz) === 'water') add('boat', bx + 0.5 + dx * 0.1, WATER_Y - 0.02, bz + 0.5 + dz * 0.1, dz !== 0 ? 0 : Math.PI / 2, 0.95 + h2 * 0.2);
    // Farol marino en el borde.
    if (!lamp && h2 < 0.14) {
      lamp = true;
      const lx = x + 0.5 + dx * 0.4, lz = y + 0.5 + dz * 0.4;
      add('marinelamp', lx, 0, lz, Math.atan2(-dx, -dz) + Math.PI / 2, 1);
      lights.push({ x: lx + 0.1, y: 1.15, z: lz, r: 1, g: 0.78, b: 0.4, rad: 5.5 });
    }
  }
}

/** Cascada que baja por un acantilado hasta un lago o río (sólo donde el relieve la permite). */
function waterfall(geo: Geo, x: number, y: number, T: MeshBuilder, spots: Spot[]): void {
  for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
    if (geo.klass(x + dx, y + dz) !== 'mount' || geo.klass(x + 2 * dx, y + 2 * dz) !== 'mount') continue;
    if (hash2(x, y, 1301 + dx * 2 + dz) > 0.4) continue;
    const ex = x + 0.5 + dx * 0.5, ez = y + 0.5 + dz * 0.5;
    if (geo.heightAt(ex + dx * 0.9, ez + dz * 0.9) - WATER_Y < 1.1) continue;
    // Lateral: perpendicular al corte; la cinta sigue el relieve de dentro del macizo hasta el agua.
    const lx = dz !== 0 ? 1 : 0, lz = dx !== 0 ? 1 : 0;
    const N = 7, hw = 0.2;
    const pt = (t: number, side: number): number[] => {
      const d = 0.9 - t * 1.35; // distancia desde el borde hacia el macizo (+) o el agua (-)
      const px = ex + dx * d + lx * hw * side, pz = ez + dz * d + lz * hw * side;
      return [px, Math.max(WATER_Y + 0.01, geo.heightAt(px, pz) + 0.06), pz];
    };
    for (let i = 0; i < N; i++) {
      const t0 = i / N, t1 = (i + 1) / N;
      const c0: RGB = t0 < 0.2 ? [0.82, 0.93, 1] : [0.62 + 0.2 * Math.sin(i * 2.3), 0.84, 0.98];
      const c1: RGB = [0.7 + 0.15 * Math.sin(i * 1.7 + 1), 0.9, 1];
      const a = pt(t0, -1), b = pt(t0, 1), c = pt(t1, 1), d = pt(t1, -1);
      for (const q of [[a, b, c, d], [d, c, b, a]] as const) T.quad(q[0], q[1], q[2], q[3], c0, [2, 2, 2, 2], [c0, c0, c1, c1]);
    }
    const bx = ex - dx * 0.45, bz = ez - dz * 0.45;
    spots.push({ k: 'mist', x: bx, y: WATER_Y + 0.05, z: bz, s: hash2(x, y, 1302) });
    spots.push({ k: 'mist', x: bx + lx * 0.15, y: WATER_Y + 0.05, z: bz + lz * 0.15, s: hash2(x, y, 1303) });
    return;
  }
}

/** Decoración de aldea delante de las casas: puestos con toldo, cajas, carros y jardineras (transitables). */
function townDeco(geo: Geo, x: number, y: number, gy: number, add: (id: string, x: number, y: number, z: number, rot: number, sc: number, c?: RGB) => void, lights: Light[]): void {
  const back = geo.klass(x, y - 1) === 'wall' || geo.klass(x, y - 1) === 'roof';
  const h = hash2(x, y, 91);
  if (back && h < 0.05) add(`awning${Math.floor(hash2(x, y, 92) * 5)}`, x + 0.5, gy, y + 0.5, 0, 1);
  else if (back && h < 0.1) add('planter', x + 0.5, gy, y + 0.2, 0, 1);
  else if (back && h < 0.15) add('crate', x + 0.4 + hash2(x, y, 93) * 0.2, gy, y + 0.4, hash2(x, y, 94) * 6.28, 1);
  else if (h > 0.996) add('cart', x + 0.5, gy, y + 0.5, hash2(x, y, 95) * 0.6 - 0.3, 1);
  void lights;
}

const LEAF_COLS: RGB[] = [[1.25, 0.8, 0.35], [1.0, 0.55, 0.25], [0.85, 0.85, 0.35], [0.7, 0.45, 0.25]];
/** Detalle del suelo al aire libre: hierba en 4 tonos por parches, hojas, brotes, helechos, setas, tocones y guijarros. */
function groundDetails(geo: Geo, x: number, y: number, sp: string, gy: number, dens: number, add: (id: string, x: number, y: number, z: number, rot: number, sc: number, c?: RGB) => void): void {
  const d: GroundDetail = groundDetail(sp, geo.biome);
  const sd = geo.g.seed;
  const r = (s: number): number => hash2(x, y, s);
  const px = x + 0.5, pz = y + 0.5;
  const rx = (s: number): number => x + 0.12 + hash2(x, y, s) * 0.76, rz = (s: number): number => y + 0.12 + hash2(x, y, s + 1) * 0.76;
  const tone = vnoise(px * 0.2, pz * 0.2, sd + 70), dry = vnoise(px * 0.09, pz * 0.09, sd + 71);
  if (d.tuft > 0 && r(21) < d.tuft * dens) {
    const n = 1 + (r(22) < 0.4 * dens ? 1 : 0) + (dens > 0.9 && r(24) < 0.3 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const j = hash2(x, y, 33 + i);
      // 4 tonos por parches coherentes: claro, medio, oscuro azulado y seco.
      let tc: RGB = tone > 0.66 ? [1.1, 1.08, 0.78] : tone < 0.32 ? [0.78, 0.97, 0.9] : [0.92 + j * 0.16, 0.94 + j * 0.1, 0.9];
      if (dry > 0.72) tc = [1.2, 0.98, 0.62];
      if (geo.biome === 'nieve') tc = [1.15, 1.2, 1.25];
      if (geo.biome === 'desierto') tc = [1.25, 1.1, 0.7];
      add('tuft', rx(30 + i * 2), gy, rz(30 + i * 2), j * 6.28, 0.8 + hash2(x, y, 50 + i) * 0.7, tc);
    }
  }
  if (d.flower > 0 && r(25) < d.flower * dens) add('flowers', rx(26), gy, rz(26), r(27) * 6.28, 0.7 + r(28) * 0.6);
  if (d.pebble > 0 && r(29) < d.pebble * dens) add('pebble', rx(58), gy, rz(58), r(20) * 20, 0.6 + r(19) * 0.9, sp === 'snow' ? [0.9, 0.95, 1.1] : [0.9 + r(18) * 0.2, 0.9 + r(18) * 0.2, 0.9]);
  if (d.leaf > 0 && r(41) < d.leaf * dens) add('leaf', rx(42), gy + 0.01, rz(42), r(43) * 6.28, 0.7 + r(44) * 0.8, LEAF_COLS[Math.floor(r(45) * LEAF_COLS.length)]!);
  if (d.sprout > 0 && r(46) < d.sprout * dens) add('sprout', rx(47), gy, rz(47), r(48) * 6.28, 0.7 + r(49) * 0.6);
  if (d.fern > 0 && r(51) < d.fern * dens) add('fern', rx(52), gy, rz(52), r(53) * 6.28, 0.8 + r(54) * 0.7, [0.85 + r(55) * 0.3, 1, 0.85]);
  if (d.mushroom > 0 && r(56) < d.mushroom * dens) {
    const n = 1 + (r(57) < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) add('mushroom', rx(60 + i * 2), gy, rz(60 + i * 2), r(62) * 9, 0.7 + hash2(x, y, 64 + i) * 0.7);
  }
  if (d.stub > 0 && r(66) < d.stub * dens) add('stump', rx(67), gy, rz(67), r(69) * 6.28, 0.8 + r(70) * 0.5);
}


/** Ambiente de cuevas y mazmorras: hongos luminosos, telarañas, huesos, charcos con goteo y cristales. */
function caveDeco(geo: Geo, x: number, y: number, sp: string, gy: number, dens: number, rockNear: boolean, add: (id: string, x: number, y: number, z: number, rot: number, sc: number, c?: RGB) => void, lights: Light[], spots: Spot[]): void {
  const r = (n: number): number => hash2(x, y, 1600 + n);
  if (sp !== 'caveFloor' && sp !== 'cryptFloor' && sp !== 'stoneFloor' && sp !== 'silkFloor') return;
  const cave = sp === 'caveFloor';
  const wall = [[0, -1], [0, 1], [-1, 0], [1, 0]].find(([dx, dz]) => geo.isRock(x + dx!, y + dz!) || geo.klass(x + dx!, y + dz!) === 'wall');
  // Hongos bioluminiscentes junto a la roca.
  if (cave && rockNear && r(1) < 0.07 * dens) {
    const hue = r(2);
    const px = x + 0.2 + r(3) * 0.6, pz = y + 0.2 + r(4) * 0.6;
    add('glowshroom', px, geo.heightAt(px, pz), pz, r(5) * 6.28, 0.8 + r(6) * 0.6, hue < 0.5 ? [1, 1, 1] : [0.75, 1.05, 1.1]);
    spots.push({ k: 'glow', x: px, y: geo.heightAt(px, pz) + 0.14, z: pz, s: r(7), r: hue < 0.5 ? 0.4 : 0.5, g: 0.85, b: 1 });
    if (r(8) < 0.3) lights.push({ x: px, y: gy + 0.3, z: pz, r: 0.2, g: 0.55, b: 0.75, rad: 2.8, k: 'crystal' });
  }
  // Telarañas en las esquinas junto a la pared.
  if (wall && r(9) < 0.07 * dens + (sp === 'silkFloor' ? 0.2 : 0)) {
    const [dx, dz] = wall as [number, number];
    add('cobweb', x + 0.5 + dx * 0.46, gy + 1.0, y + 0.5 + dz * 0.46, Math.atan2(-dx, -dz), 0.9 + r(10) * 0.5);
  }
  if (r(11) < 0.012 * dens) add('bones', x + 0.3 + r(12) * 0.4, gy, y + 0.3 + r(13) * 0.4, r(14) * 6.28, 0.9 + r(15) * 0.3);
  // Charcos en las hondonadas, con goteo.
  if (cave && vnoise(x * 0.35, y * 0.35, geo.g.seed + 9) < 0.36 && r(16) < 0.3 * dens) {
    const px = x + 0.5 + (r(17) - 0.5) * 0.3, pz = y + 0.5 + (r(18) - 0.5) * 0.3;
    add('puddle', px, geo.heightAt(px, pz) + 0.002, pz, r(19) * 6.28, 0.6 + r(20) * 0.5);
    if (r(21) < 0.5) spots.push({ k: 'drip', x: px, y: geo.heightAt(px, pz) + 0.02, z: pz, s: r(22) });
  }
  if (cave && rockNear && r(23) < 0.006 * dens) {
    const px = x + 0.5, pz = y + 0.5;
    add('crystalgrp', px, gy, pz, r(24) * 6.28, 0.9 + r(25) * 0.6, r(26) < 0.5 ? [1, 1, 1] : [1.05, 0.7, 1.1]);
    lights.push({ x: px, y: gy + 0.5, z: pz, r: 0.35, g: 0.75, b: 1, rad: 4.2, k: 'crystal' });
    spots.push({ k: 'glow', x: px, y: gy + 0.7, z: pz, s: r(27), r: 0.5, g: 0.8, b: 1 });
  }
}

/** ¿Hay roca orgánica en alguna casilla vecina (3x3)? */
function rockTouch(geo: Geo, x: number, y: number): boolean {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (geo.klass(x + dx, y + dy) !== 'out' && geo.isRock(x + dx, y + dy)) return true;
  return false;
}

/**
 * Roca orgánica de cuevas y mazmorras: una piel suave (4x4 por casilla) cuya altura sale de un campo
 * de ruido determinista por semilla; redondea el pie de la pared, la corona y deja la roca
 * maciza sin dibujar. Añade estalactitas, cristales y antorchas sobre ella.
 */
function rockSkin(geo: Geo, x: number, y: number, T: MeshBuilder, inst: Map<string, number[]>, lights: Light[], battle = false, spots: Spot[] = []): void {
  const self = geo.isRock(x, y);
  if (self) {
    let open = false;
    for (let dy = -1; dy <= 1 && !open; dy++) for (let dx = -1; dx <= 1; dx++) if (geo.klass(x + dx, y + dy) !== 'out' && !geo.isRock(x + dx, y + dy)) { open = true; break; }
    if (!open) return;
  }
  const SUB = 4;
  const sd = geo.g.seed;
  // Color de la roca según el muro más cercano.
  let wallSp = 'caveWall';
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (geo.isRock(x + dx, y + dy)) { wallSp = geo.spriteAt(Math.min(geo.w - 1, Math.max(0, x + dx)), Math.min(geo.h - 1, Math.max(0, y + dy))); }
  const base = col(t3(wallSp).col);
  const moss = col('#3d5c3a'), wet = shade(base, 0.38);
  const H = (px: number, pz: number): number => geo.heightAt(px, pz) + geo.rockH(px, pz);
  const pts: Array<{ p: number[]; n: number[]; c: RGB; h: number }> = [];
  const e = 0.1;
  for (let j = 0; j <= SUB; j++)
    for (let i = 0; i <= SUB; i++) {
      const px = x + i / SUB, pz = y + j / SUB;
      const rh = geo.rockH(px, pz);
      const fy = geo.heightAt(px, pz);
      const gx = H(px + e, pz) - H(px - e, pz), gz = H(px, pz + e) - H(px, pz - e);
      const l = Math.hypot(gx, 2 * e, gz);
      const hh = Math.min(1, rh / 1.5);
      const blot = 0.82 + 0.34 * vnoise(px * 3.1, pz * 3.1, sd + 41) + 0.14 * (vnoise(px * 9, pz * 9, sd + 42) - 0.5);
      let c = mix(wet, base, Math.min(1, hh * 1.7));
      c = mix(c, shade(base, 1.12), Math.max(0, hh - 0.75) * 1.2);
      if (geo.rough > 0.8 && hh < 0.55 && vnoise(px * 2.3, pz * 2.3, sd + 43) > 0.66) c = mix(c, moss, 0.55 * (1 - hh));
      c = shade(c, blot * (0.62 + 0.38 * Math.min(1, hh * 2.2)));
      // Estratos: bandas horizontales alternas cálidas y frías que ondulan con el ruido.
      const strat = Math.sin((rh * 6.5 + vnoise(px * 1.3, pz * 1.3, sd + 50) * 2.4) * 3.1);
      c = shade(mix(c, strat > 0.3 ? STRATA_WARM : STRATA_COOL, 0.13 * Math.abs(strat)), 1 + 0.06 * strat);
      pts.push({ p: [px, fy + Math.max(rh, 0.004), pz], n: [-gx / l, (2 * e) / l, -gz / l], c, h: rh });
    }
  const at = (i: number, j: number): typeof pts[number] => pts[j * (SUB + 1) + i]!;
  for (let j = 0; j < SUB; j++)
    for (let i = 0; i < SUB; i++) {
      const A = at(i, j), B = at(i + 1, j), C = at(i + 1, j + 1), D = at(i, j + 1);
      if (Math.max(A.h, B.h, C.h, D.h) < 0.012) continue;
      if (((i + j) & 1) === 0) {
        T.triN(A.p, D.p, C.p, A.n, D.n, C.n, A.c, D.c, C.c);
        T.triN(A.p, C.p, B.p, A.n, C.n, B.n, A.c, C.c, B.c);
      } else {
        T.triN(A.p, D.p, B.p, A.n, D.n, B.n, A.c, D.c, B.c);
        T.triN(B.p, D.p, C.p, B.n, D.n, C.n, B.c, D.c, C.c);
      }
    }
  const add = (id: string, px: number, py: number, pz: number, rot: number, sc: number, c: RGB = [1, 1, 1]): void => {
    let a = inst.get(id);
    if (!a) inst.set(id, (a = []));
    a.push(px, py, pz, rot, sc, c[0], c[1], c[2]);
  };
  if (!self) return;
  const open4 = [[0, 1], [0, -1], [1, 0], [-1, 0]] as const;
  for (const [dx, dz] of open4) {
    if (geo.klass(x + dx, y + dz) === 'out' || geo.isRock(x + dx, y + dz)) continue;
    const px = x + 0.5 + dx * 0.5, pz = y + 0.5 + dz * 0.5;
    const hv = hash2(x + dx, y + dz, 81);
    // Estalactitas colgando de la corona de la pared.
    if (hv < 0.3) add('stalac', px + dx * 0.04 + (hash2(x, y, 82) - 0.5) * 0.5 * (dz !== 0 ? 1 : 0), H(px, pz) - 0.02, pz + dz * 0.04 + (hash2(x, y, 83) - 0.5) * 0.5 * (dx !== 0 ? 1 : 0), hv * 20, 0.7 + hash2(x, y, 84) * 0.8);
    // Raíces colgantes y goteo desde la corona de la pared.
    if (hv >= 0.3 && hv < 0.4 && geo.rough > 0.8) add('rootsHang', px + dx * 0.04, H(px, pz) - 0.02, pz + dz * 0.04, Math.atan2(dx, dz), 0.8 + hash2(x, y, 88) * 0.6);
    if (hv < 0.3 && hash2(x, y, 89) < 0.3) spots.push({ k: 'drip', x: px - dx * 0.35, y: geo.heightAt(px - dx * 0.35, pz - dz * 0.35) + 0.02, z: pz - dz * 0.35, s: hash2(x, y, 90) });
    // Cristales brotando de la roca.
    if (geo.rough > 0.8 && hash2(x + dx, y + dz, 85) < (battle ? 0.012 : 0.045)) {
      const hue = hash2(x, y, 86);
      const tint: RGB = hue < 0.6 ? [1, 1, 1] : hue < 0.85 ? [1.05, 0.55, 1.1] : [0.6, 1.05, 0.75];
      const ph = H(px - dx * 0.2, pz - dz * 0.2);
      add('crystal', px - dx * 0.2, ph - 0.05, pz - dz * 0.2, hv * 12, 0.9 + hash2(x, y, 87) * 0.7, tint);
      lights.push({ x: px, y: ph + 0.4, z: pz, r: 0.3 * tint[0], g: 0.8 * tint[1], b: tint[2], rad: 3.6, k: 'crystal' });
    }
    // Antorchas clavadas en la pared.
    if (hash2(x, y, 12) < 0.08 && geo.g.kind !== 'town' && !battle) {
      const ty = H(px - dx * 0.1, pz - dz * 0.1) - 0.55;
      add('torch', px - dx * 0.08, ty, pz - dz * 0.08, Math.atan2(dx, dz), 1);
      lights.push({ x: px + dx * 0.25, y: ty + 0.7, z: pz + dz * 0.25, r: 1, g: 0.62, b: 0.25, rad: 6.2, k: 'fire' });
      return;
    }
  }
}

function topAt(tops: [number, number, number, number], tx: number, ty: number, vx: number, vy: number): number {
  const ix = vx - tx, iy = vy - ty;
  return tops[iy === 0 ? ix : ix === 1 ? 2 : 3]!;
}

function placeObject(geo: Geo, obj: string, x: number, y: number, gy: number, h1: number, h2: number, h3: number, add: (id: string, x: number, y: number, z: number, rot: number, sc: number, c?: RGB) => void, lights: Light[]): void {
  const cx = x + 0.5, cz = y + 0.5;
  const tint: RGB = [0.92 + h2 * 0.16, 0.92 + h3 * 0.16, 0.92 + h1 * 0.12];
  // Interiores: mueble según el oficio de la sala + complementos (platos, sillas, velas...).
  let base: string | null = obj;
  if (geo.g.kind === 'interior') {
    const f = furnitureFor(obj, interiorCtx(geo, x, y));
    base = f.base ?? obj;
    for (const it of f.extra) add(it.id, x + it.dx, gy, y + it.dz, it.rot, it.sc);
    if (f.light && obj !== 'hearth') lights.push({ x: cx, y: gy + f.light.dy, z: cz, r: f.light.r, g: f.light.g, b: f.light.b, rad: f.light.rad });
  }
  // Variantes de bioma de los obstáculos de la rejilla (árbol nevado, roca musgosa, cactus alto...).
  const alt = geo.g.kind !== 'interior' ? treeVariant(obj, geo.biome, hash2(x, y, 1250)) : null;
  if (alt) {
    add(alt, cx + (h2 - 0.5) * 0.25, gy, cz + (h3 - 0.5) * 0.25, h2 * 6.28, 0.85 + h3 * 0.4, tint);
    return;
  }
  switch (obj) {
    case 'tree': {
      const px = cx + (h2 - 0.5) * 0.3, pz = cz + (h3 - 0.5) * 0.3, sc = 0.8 + h3 * 0.4;
      add(`tree${h1 < 0.28 ? 0 : h1 < 0.5 ? 1 : h1 < 0.74 ? 2 : h1 < 0.86 ? 3 : h1 < 0.93 ? 4 : 5}`, px, gy, pz, h2 * 6.28, sc, tint);
      if (hasRoots(obj, geo.biome, hash2(x, y, 1251))) add('treeroots', px, gy, pz, h1 * 6.28, sc * 1.1, tint);
      break;
    }
    case 'pine': {
      const px = cx + (h2 - 0.5) * 0.25, pz = cz + (h3 - 0.5) * 0.25, sc = 0.78 + h3 * 0.42;
      add(`pine${Math.floor(h1 * 2)}`, px, gy, pz, h2 * 6.28, sc, tint);
      if (hasRoots(obj, geo.biome, hash2(x, y, 1251))) add('treeroots', px, gy, pz, h1 * 6.28, sc * 0.9, tint);
      break;
    }
    case 'snowpine': add('snowpine', cx + (h2 - 0.5) * 0.25, gy, cz + (h3 - 0.5) * 0.25, h2 * 6.28, 0.78 + h3 * 0.38, tint); break;
    case 'rock': add(`rock${Math.floor(h1 * 3)}`, cx, gy, cz, h2 * 6.28, 0.9 + h3 * 0.5, tint); break;
    case 'pebbles': case 'scrub': case 'log': add(obj, cx + (h2 - 0.5) * 0.3, gy, cz + (h3 - 0.5) * 0.3, h1 * 6.28, 0.85 + h2 * 0.4, tint); break;
    case 'fence': {
      const hx = geo.spriteAt(x - 1, y) === 'fence' || geo.spriteAt(x + 1, y) === 'fence';
      const hz = geo.spriteAt(x, y - 1) === 'fence' || geo.spriteAt(x, y + 1) === 'fence';
      if (hx) add('fenceX', cx, gy, cz, 0, 1);
      if (hz) add('fenceZ', cx, gy, cz, 0, 1);
      if (!hx && !hz) add('fenceP', cx, gy, cz, 0, 1);
      break;
    }
    case 'doorframe': {
      const vert = geo.isBlock(x, y - 1) || geo.isBlock(x, y + 1);
      add('doorframe', cx, gy, cz, vert ? 0 : Math.PI / 2, 1);
      break;
    }
    case 'sign': add(`sign${Math.floor(h2 * 3)}`, cx, gy, cz, h1 < 0.5 ? 0 : Math.PI, 1); break;
    case 'lamp': add('lamp', cx, gy, cz, 0, 1); lights.push({ x: cx, y: gy + 1.1, z: cz, r: 1, g: 0.75, b: 0.4, rad: 5 }); break;
    case 'streetlamp': add('streetlamp', cx, gy, cz, 0, 1); lights.push({ x: cx, y: gy + 1.7, z: cz, r: 1, g: 0.78, b: 0.45, rad: 6.5 }); break;
    case 'campfire': add('campfire', cx, gy, cz, 0, 1); lights.push({ x: cx, y: gy + 0.5, z: cz, r: 1, g: 0.55, b: 0.2, rad: 7, k: 'fire' }); break;
    case 'hearth': add(base && geo.spriteAt(x - 1, y) === 'hearth' ? `${base}b` : base ?? 'hearth', cx, gy, cz, 0, 1); lights.push({ x: cx, y: gy + 0.5, z: cz + 0.2, r: 1, g: 0.5, b: 0.2, rad: base === 'forge' ? 6.5 : 5.5, k: 'fire' }); break;
    case 'altar': add('altar', cx, gy, cz, 0, 1); lights.push({ x: cx, y: gy + 1, z: cz, r: 1, g: 0.9, b: 0.5, rad: 4.5 }); break;
    case 'barrel': case 'table': case 'bed': add(base ?? obj, cx, gy, cz, obj === 'barrel' ? h1 * 6 : 0, 1, base === obj ? tint : undefined); break;
    default: add(base ?? obj, cx, gy, cz, 0, 1, tint);
  }
}

/** Número de chunks por lado de una zona. */
export function chunkCounts(w: number, h: number): { nx: number; nz: number } {
  return { nx: Math.ceil(w / CHUNK), nz: Math.ceil(h / CHUNK) };
}

/** Chunks (cx,cz) cuyo cuadrado intersecta el círculo (x,z,radio). */
export function chunksInRadius(w: number, h: number, x: number, z: number, r: number): Array<[number, number]> {
  const { nx, nz } = chunkCounts(w, h);
  const out: Array<[number, number]> = [];
  for (let cz = 0; cz < nz; cz++)
    for (let cx = 0; cx < nx; cx++) {
      const qx = Math.max(cx * CHUNK, Math.min(x, (cx + 1) * CHUNK)), qz = Math.max(cz * CHUNK, Math.min(z, (cz + 1) * CHUNK));
      if ((qx - x) ** 2 + (qz - z) ** 2 <= r * r) out.push([cx, cz]);
    }
  return out;
}

/**
 * Faldón de terreno fuera de la zona: bandas planas con el color del borde que se funden con la
 * niebla, para que el mapa no acabe de golpe en el vacío (no se genera en recintos cerrados).
 */
export function buildSkirt(geo: Geo, ext = 90): Float32Array {
  const M = new MeshBuilder();
  const W = geo.w, H = geo.h;
  const colAt = (x: number, y: number): RGB => {
    let sx = Math.min(W - 1, Math.max(0, x)), sy = Math.min(H - 1, Math.max(0, y));
    // Las salidas (caminos) no se prolongan como una cuña: se toma el suelo de al lado.
    const PATHY = new Set(['dirt', 'cobble', 'bridge', 'dock', 'stoneFloor']);
    if (PATHY.has(geo.spriteAt(sx, sy))) {
      // Se toma el color del borde de al lado (a lo largo del propio borde).
      const alongX = sy === 0 || sy === H - 1;
      search: for (let k = 1; k <= 12; k++) {
        for (const sg of [1, -1]) {
          const qx = alongX ? sx + sg * k : sx, qy = alongX ? sy : sy + sg * k;
          if (qx >= 0 && qy >= 0 && qx < W && qy < H && !PATHY.has(geo.spriteAt(qx, qy))) { sx = qx; sy = qy; break search; }
        }
      }
    }
    const d = t3(geo.spriteAt(sx, sy));
    return shade(col(d.c === 'ground' ? d.col : geo.snowy ? SN : G), 0.92);
  };
  const up = [0, 1, 0];
  const quad = (a: number[], b: number[], c2: number[], d: number[], ca: RGB, cb: RGB, cc: RGB, cd: RGB): void => {
    M.triN(a, b, c2, up, up, up, ca, cb, cc);
    M.triN(a, c2, d, up, up, up, ca, cc, cd);
  };
  const side = (nx: number, nz: number, along: 'x' | 'z'): void => {
    const n = along === 'x' ? W : H;
    for (let i = 0; i < n; i++) {
      const p = (k: number): { x: number; z: number; h: number } => {
        const a = k;
        if (along === 'x') return nz < 0 ? { x: a, z: 0, h: geo.vert(a, 0) } : { x: a, z: H, h: geo.vert(a, H) };
        return nx < 0 ? { x: 0, z: a, h: geo.vert(0, a) } : { x: W, z: a, h: geo.vert(W, a) };
      };
      const a = p(i), b = p(i + 1);
      const c0 = along === 'x' ? colAt(i, nz < 0 ? 0 : H - 1) : colAt(nx < 0 ? 0 : W - 1, i);
      const far = (q: { x: number; z: number }, d: number): number[] => [q.x + nx * d, 0, q.z + nz * d];
      const A = [a.x, a.h, a.z], B = [b.x, b.h, b.z];
      const A1 = far(a, 6), B1 = far(b, 6), A2 = far(a, ext), B2 = far(b, ext);
      const m2 = shade(c0, 0.96);
      quad(A, B, B1, A1, c0, c0, m2, m2);
      quad(A1, B1, B2, A2, m2, m2, m2, m2);
    }
  };
  side(0, -1, 'x'); side(0, 1, 'x'); side(-1, 0, 'z'); side(1, 0, 'z');
  // Esquinas.
  const corner = (cx: number, cz: number, sx: number, sz: number): void => {
    const c0 = shade(colAt(cx === 0 ? 0 : W - 1, cz === 0 ? 0 : H - 1), 0.96);
    const hh = geo.vert(cx, cz);
    quad([cx, hh, cz], [cx + sx * 6, 0, cz], [cx + sx * 6, 0, cz + sz * 6], [cx, 0, cz + sz * 6], c0, c0, c0, c0);
    quad([cx + sx * 6, 0, cz], [cx + sx * ext, 0, cz], [cx + sx * ext, 0, cz + sz * ext], [cx + sx * 6, 0, cz + sz * ext], c0, c0, c0, c0);
    quad([cx, 0, cz + sz * 6], [cx + sx * 6, 0, cz + sz * 6], [cx + sx * 6, 0, cz + sz * ext], [cx, 0, cz + sz * ext], c0, c0, c0, c0);
  };
  corner(0, 0, -1, -1); corner(W, 0, 1, -1); corner(0, H, -1, 1); corner(W, H, 1, 1);
  return M.toArray();
}
