/**
 * Colocación de decorado por bioma (puro y determinista). Dada una casilla y su vecindad devuelve las
 * instancias que se añaden encima del suelo. Todo es VISUAL: no cambia la lógica (colisiones, caminos
 * ni conectividad), así que nunca bloquea nada; aun así evita las casillas de camino y los pasos
 * (`road`) con lo grande y prefiere los bordes (agua, muros, montaña).
 */
import { hash2, vnoise } from './mesh';

export type BiomeId = 'prado' | 'bosque' | 'desierto' | 'nieve' | 'pantano' | 'cueva';
export type RGBt = [number, number, number];

export interface DecoCtx {
  biome: BiomeId;
  /** Tipo de zona (`town`, `wild`, `world`, `dungeon`, `interior`). */
  kind: string;
  /** Sprite de la casilla. */
  sp: string;
  x: number;
  y: number;
  seed: number;
  /** Densidad por calidad (0.3 baja, 0.7 media, 1 alta). */
  dens: number;
  /** Agua en las 4 casillas vecinas / a 2 casillas. */
  water4: boolean;
  water2: boolean;
  /** Muelle o puente a 2 casillas. */
  deck2: boolean;
  /** Muros o tejados en las 4 vecinas. */
  walls: number;
  /** Casilla de camino (adoquín, tierra pisada): no se pone nada grande. */
  road: boolean;
  /** Hay montaña a 1 casilla. */
  mount: boolean;
  /** Paso entre dos muros: 'x' si los muros están al norte y al sur (se pasa de este a oeste), 'z' si están al este y al oeste. */
  corridor?: 'x' | 'z' | null;
}

export interface DecoItem { id: string; dx: number; dz: number; rot: number; sc: number; tint?: RGBt; dy?: number }

const TAU = Math.PI * 2;

/** Selección ponderada determinista. */
function pick<T>(r: number, list: ReadonlyArray<readonly [T, number]>): T {
  let t = 0;
  for (const [, w] of list) t += w;
  let a = r * t;
  for (const [v, w] of list) { if ((a -= w) < 0) return v; }
  return list[list.length - 1]![0];
}

/** Calidad de ruido «claro»: parches grandes donde hay más o menos decorado, para evitar repartos uniformes. */
export function patchiness(x: number, y: number, seed: number, scale = 0.12): number {
  return vnoise(x * scale, y * scale, seed + 311);
}

/** Decorado de los sitios abiertos al aire libre. */
export function biomeDeco(c: DecoCtx): DecoItem[] {
  const out: DecoItem[] = [];
  if (c.kind === 'interior' || c.kind === 'dungeon') return out;
  const r = (s: number): number => hash2(c.x, c.y, 700 + s);
  const rx = (s: number): number => 0.14 + r(s) * 0.72;
  const rz = (s: number): number => 0.14 + r(s + 1) * 0.72;
  const add = (id: string, s: number, sc: number, tint?: RGBt, dy = 0): void => {
    const it: DecoItem = { id, dx: rx(s), dz: rz(s), rot: r(s + 2) * TAU, sc, dy };
    if (tint) it.tint = tint;
    out.push(it);
  };
  const d = c.dens;
  const town = c.kind === 'town';
  const patch = patchiness(c.x, c.y, c.seed);
  const free = !c.road && c.walls === 0;
  const sp = c.sp;
  const soil = sp === 'grass' || sp === 'flowers' || sp === 'dirt' || sp === 'gravel';

  // ---------- agua: orillas
  if (c.water4 && !c.road && (soil || sp === 'sand' || sp === 'mud' || sp === 'snow')) {
    if (r(1) < 0.4 * d) add(c.biome === 'pantano' || r(9) < 0.5 ? 'cattailc' : 'reed', 2, 0.85 + r(5) * 0.5);
    if (c.biome === 'desierto' && r(6) < 0.25 * d) add('palmlow', 7, 0.9 + r(8) * 0.4);
    if (c.biome === 'pantano' && r(10) < 0.3 * d) add('tallgrass', 11, 1 + r(12) * 0.4);
  }
  if (sp === 'sand' && c.water2 && c.biome !== 'desierto' && !c.road) {
    // Playa: conchas, madera varada y rocas mojadas.
    if (r(13) < 0.1 * d) add('shell', 14, 0.9 + r(15) * 0.6);
    if (r(16) < 0.035 * d) add('driftwood', 17, 0.8 + r(18) * 0.5);
    if (r(19) < 0.03 * d) add(`rock${Math.floor(r(20) * 3)}`, 21, 0.45 + r(22) * 0.45, [0.82, 0.86, 0.9]);
  }
  if (c.deck2 && !c.road && c.water2) {
    if (r(23) < 0.04 * d) add('harborcrates', 24, 0.9 + r(25) * 0.3);
    if (r(26) < 0.025 * d) add('fishnet', 27, 1);
  }

  // ---------- ruinas: arcos en los pasos, columnas junto a los muros y escombros
  if (!town && (sp === 'stoneFloor' || sp === 'cobble') && !c.water4) {
    if (c.corridor && r(50) < 0.3) out.push({ id: 'ruinarch', dx: 0.5, dz: 0.5, rot: c.corridor === 'x' ? Math.PI / 2 : 0, sc: 1 });
    else if (c.walls > 0 && r(52) < 0.09 * d) add(r(53) < 0.5 ? 'column0' : 'column1', 54, 0.8 + r(55) * 0.25);
    else if (r(56) < 0.06 * d) add('rubble', 57, 0.8 + r(58) * 0.5);
    return out;
  }

  if (!free || town) {
    return out;
  }

  // ---------- por bioma (suelo transitable)
  switch (c.biome) {
    case 'nieve':
      if (sp === 'snow' || sp === 'ice') {
        if (r(30) < 0.035 * d * (0.5 + patch)) add('boulder', 31, 0.55 + r(32) * 0.5, [0.95, 0.97, 1]);
        if (r(33) < 0.02 * d * patch) add('pinesnow', 34, 0.34 + r(35) * 0.16);
        if (r(36) < 0.01 * d) add('deadsnow', 37, 0.5 + r(38) * 0.3);
        if (r(39) < 0.012 * d) add('bushf2', 40, 0.7, [0.9, 0.95, 1]);
      }
      break;
    case 'desierto':
      if (sp === 'sand') {
        if (r(30) < 0.06 * d * (0.4 + patch)) add('ripples', 31, 0.9 + r(32) * 0.9);
        if (r(33) < 0.028 * d) add('cactus2', 34, 0.55 + r(35) * 0.4);
        if (r(36) < 0.025 * d) add('cactus3', 37, 0.8 + r(38) * 0.6);
        if (r(39) < 0.02 * d) add('sandrock', 40, 0.8 + r(41) * 0.7);
        if (r(42) < 0.02 * d) add('agave', 43, 0.7 + r(44) * 0.5);
        if (c.water2 && r(45) < 0.25 * d) add(r(46) < 0.5 ? 'palmlow' : 'cattailc', 47, 0.9 + r(48) * 0.4);
      }
      break;
    case 'pantano':
      if (sp === 'mud' || sp === 'grass' || sp === 'flowers' || sp === 'dirt') {
        if (r(30) < 0.1 * d * (0.4 + patch)) add('tallgrass', 31, 0.9 + r(32) * 0.6, [0.8 + r(33) * 0.2, 0.95, 0.75]);
        if (r(34) < 0.04 * d) add('fallenlog', 35, 0.8 + r(36) * 0.5);
        if (r(37) < 0.03 * d) add('mossrock2', 38, 0.6 + r(39) * 0.5);
        if (r(40) < 0.05 * d) add('mushring', 41, 0.7 + r(42) * 0.4);
        if (c.water2 && r(43) < 0.2 * d) add('cattailc', 44, 0.9 + r(45) * 0.4);
      }
      break;
    case 'bosque':
      if (soil) {
        if (r(30) < 0.04 * d * (0.3 + patch)) add('fernbig', 31, 0.8 + r(32) * 0.6, [0.85 + r(33) * 0.3, 1, 0.85]);
        if (r(34) < 0.02 * d) add('fallenlog', 35, 0.8 + r(36) * 0.5);
        if (r(37) < 0.016 * d) add('mushring', 38, 0.7 + r(39) * 0.5);
        if (r(40) < 0.012 * d) add('toadstool', 41, 0.6 + r(42) * 0.5);
        if (r(43) < 0.025 * d) add('mossrock2', 44, 0.6 + r(45) * 0.5);
        if (r(46) < 0.03 * d * patch) add(pick(r(47), [['fl_blue', 2], ['fl_white', 2], ['fl_purple', 1]]), 48, 0.8 + r(49) * 0.5);
      }
      break;
    default: // prado y costa
      if (soil) {
        const f = r(30);
        if (f < 0.07 * d * (0.3 + patch * 1.4)) add(pick(r(31), [['fl_yellow', 3], ['fl_white', 3], ['fl_red', 1.5], ['fl_blue', 2], ['fl_purple', 1.5]]), 32, 0.8 + r(33) * 0.6);
        if (r(34) < 0.018 * d) add(`bushf${Math.floor(r(35) * 3)}`, 36, 0.7 + r(37) * 0.4);
        if (r(38) < 0.008 * d) add('toadstool', 39, 0.6 + r(40) * 0.4);
        if (r(41) < 0.012 * d) add('mossrock2', 42, 0.5 + r(43) * 0.4);
      }
  }
  return out;
}

/** Decorado de casillas de agua: nenúfares con flor, espadañas en los bordes, burbujas de pantano, boyas. */
export function waterDeco(c: DecoCtx, shallow: boolean): DecoItem[] {
  const out: DecoItem[] = [];
  const r = (s: number): number => hash2(c.x, c.y, 900 + s);
  const d = c.dens;
  const add = (id: string, s: number, sc: number, tint?: RGBt): void => {
    const it: DecoItem = { id, dx: 0.15 + r(s) * 0.7, dz: 0.15 + r(s + 1) * 0.7, rot: r(s + 2) * TAU, sc };
    if (tint) it.tint = tint;
    out.push(it);
  };
  if (c.sp === 'swampWater') {
    if (r(1) < 0.12 * d) add('lilyf', 2, 0.8 + r(5) * 0.6);
    if (r(6) < 0.07 * d) add('bubbles', 7, 0.8 + r(8) * 0.5);
    if (r(9) < 0.08 * d) add('cattailc', 10, 0.8 + r(11) * 0.5);
    return out;
  }
  if (shallow && r(1) < 0.1 * d) add('lilyf', 2, 0.8 + r(5) * 0.6);
  if (shallow && c.biome !== 'desierto' && c.biome !== 'nieve' && r(12) < 0.05 * d) add('cattailc', 13, 0.8 + r(14) * 0.5);
  if (c.deck2 && !shallow && r(15) < 0.06 * d) add('buoy', 16, 0.9 + r(17) * 0.3);
  return out;
}

/** Decorado de montaña (no transitable: puede ser grande): peñascos, pinos y nieve en las cimas. */
export function mountainDeco(c: DecoCtx, height: number): DecoItem[] {
  const out: DecoItem[] = [];
  const r = (s: number): number => hash2(c.x, c.y, 1100 + s);
  const d = c.dens;
  const snowy = c.biome === 'nieve';
  const high = height > 1.9;
  const add = (id: string, s: number, sc: number, tint?: RGBt): void => {
    const it: DecoItem = { id, dx: 0.1 + r(s) * 0.8, dz: 0.1 + r(s + 1) * 0.8, rot: r(s + 2) * TAU, sc };
    if (tint) it.tint = tint;
    out.push(it);
  };
  if (r(1) < 0.4 * d) add(snowy || high ? 'boulder' : `rock${Math.floor(r(2) * 3)}`, 3, 0.8 + r(4) * 0.8, snowy || high ? [0.96, 0.98, 1] : [0.92, 0.9, 0.95]);
  if (!high && r(5) < 0.3 * d) add(snowy ? 'pinesnow' : c.biome === 'desierto' ? 'sandrock' : 'pine0', 6, 0.7 + r(7) * 0.5);
  if (c.biome === 'desierto' && r(8) < 0.2 * d) add('sandrock', 9, 1 + r(10) * 0.8);
  return out;
}

/** Elige la variante de un árbol de la rejilla (`tree`, `pine`, ...) según el bioma. */
export function treeVariant(sp: string, biome: BiomeId, h1: number): string | null {
  if (sp === 'dead' || sp === 'deadTree') return biome === 'nieve' ? 'deadsnow' : null;
  if (sp === 'snowpine') return h1 < 0.5 ? 'pinesnow' : null;
  if (sp === 'rock') return biome === 'nieve' ? 'boulder' : biome === 'desierto' ? 'sandrock' : biome === 'bosque' || biome === 'pantano' ? (h1 < 0.55 ? 'mossrock2' : null) : null;
  if (sp === 'cactus') return h1 < 0.4 ? 'cactus2' : h1 < 0.6 ? 'cactus3' : null;
  if (sp === 'palm') return h1 < 0.3 ? 'palmlow' : null;
  return null;
}

/** ¿Este árbol lleva raíces a la vista? */
export function hasRoots(sp: string, biome: BiomeId, h: number): boolean {
  return (sp === 'tree' || sp === 'pine') && (biome === 'bosque' || biome === 'pantano' ? h < 0.55 : h < 0.2);
}
