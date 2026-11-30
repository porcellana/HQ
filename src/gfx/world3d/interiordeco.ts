/**
 * Decoración de interiores (puro y determinista): deduce el oficio de la sala por sus muebles y
 * elige el modelo de cada mueble (cama con manta, mesa puesta, estantes de libros o pociones,
 * fragua, chimenea, banco...) y los detalles de pared (cuadros, cortinas, vidrieras).
 */
import { hash2 } from './mesh';
import type { DecoItem } from './biomedeco';

export type InteriorRole = 'forja' | 'capilla' | 'taberna' | 'tienda' | 'hogar' | 'otro';

/** Deduce el oficio a partir del recuento de sprites de la sala. */
export function inferRole(count: (sprite: string) => number): InteriorRole {
  if (count('anvil') > 0) return 'forja';
  if (count('altar') > 0) return 'capilla';
  if (count('counter') >= 4 && count('bed') >= 2 && count('hearth') >= 2) return 'taberna';
  if (count('counter') >= 3) return 'tienda';
  if (count('bed') >= 1) return 'hogar';
  return 'otro';
}

export interface InteriorCtx {
  role: InteriorRole;
  x: number;
  y: number;
  seed: number;
  /** ¿La casilla vecina (dx,dz) es suelo libre (transitable y sin mueble)? */
  freeAt(dx: number, dz: number): boolean;
}

const TAU = Math.PI * 2;

/** Modelos que sustituyen al mueble base (y los complementos que se le añaden). */
export function furnitureFor(obj: string, c: InteriorCtx): { base: string | null; extra: DecoItem[]; light?: { r: number; g: number; b: number; rad: number; dy: number } } {
  const h = (s: number): number => hash2(c.x, c.y, 1300 + s);
  const extra: DecoItem[] = [];
  const put = (id: string, dx: number, dz: number, rot: number, sc = 1): void => { extra.push({ id, dx, dz, rot, sc }); };
  switch (obj) {
    case 'bed':
      return { base: `bedcozy${Math.floor(h(1) * 3)}`, extra };
    case 'table': {
      if (c.role === 'capilla') return { base: 'pew', extra };
      // Mesa puesta; en salas de comer, sillas en los costados libres.
      if (c.role !== 'forja') put('tableset', 0.5, 0.5, 0);
      if (c.role === 'taberna' || c.role === 'hogar') {
        if (c.freeAt(0, 1) && h(2) < 0.7) put('chair', 0.5, 1.02, Math.PI);
        if (c.freeAt(0, -1) && h(3) < 0.5) put('chair', 0.5, -0.02, 0);
        if (c.freeAt(-1, 0) && h(4) < 0.4) put('stool', -0.05, 0.5, 0);
      }
      const light = c.role === 'taberna' && h(5) < 0.5 ? { r: 0.6, g: 0.42, b: 0.22, rad: 3, dy: 0.7 } : undefined;
      return light ? { base: 'table', extra, light } : { base: 'table', extra };
    }
    case 'shelf':
      return { base: c.role === 'tienda' && h(6) < 0.4 ? 'potionshelf' : c.role === 'capilla' ? 'bookshelf' : h(7) < 0.7 ? 'bookshelf' : 'shelf', extra };
    case 'hearth':
      return { base: c.role === 'forja' ? 'forge' : 'fireplace', extra, light: { r: 1, g: 0.5, b: 0.2, rad: c.role === 'forja' ? 7 : 6, dy: 0.5 } };
    case 'counter':
      if (c.role === 'taberna') put('mugs', 0.5, 0.5, 0);
      else if (c.role === 'tienda' && h(8) < 0.6) put('shopgoods', 0.5, 0.5, 0);
      return { base: 'counter', extra };
    case 'barrel':
      if (h(9) < 0.25 && c.freeAt(0, 1)) put('basket', 0.5, 1.0, h(10) * TAU);
      return { base: 'barrel', extra };
    case 'altar':
      put('candelabra', -0.1, 0.5, 0);
      put('candelabra', 1.1, 0.5, 0);
      return { base: 'altar', extra };
    default:
      return { base: obj, extra };
  }
}

/** Banco de capilla en vez de mesa. */
export const pewFor = (role: InteriorRole): boolean => role === 'capilla';

/** Detalles de una casilla de suelo de interior (alfombra, vasijas, bancos). */
export function floorDeco(c: InteriorCtx, sp: string, carpetMask: number): DecoItem[] {
  const h = (s: number): number => hash2(c.x, c.y, 1500 + s);
  const out: DecoItem[] = [];
  if (sp === 'carpet') out.push({ id: `rug${carpetMask}`, dx: 0.5, dz: 0.5, rot: 0, sc: 1 });
  else if (sp === 'woodFloor' || sp === 'stoneFloor') {
    if (h(1) < 0.018) out.push({ id: 'vase', dx: 0.2 + h(2) * 0.6, dz: 0.15 + h(3) * 0.2, rot: h(4) * TAU, sc: 1 });
  }
  return out;
}

/** Bit a bit: 1 norte, 2 este, 4 sur, 8 oeste, activos si ese vecino NO es alfombra (lleva orla). */
export function rugMask(isCarpet: (dx: number, dz: number) => boolean): number {
  return (isCarpet(0, -1) ? 0 : 1) | (isCarpet(1, 0) ? 0 : 2) | (isCarpet(0, 1) ? 0 : 4) | (isCarpet(-1, 0) ? 0 : 8);
}

export type WallDeco = { id: string; dx: number; dy: number; dz: number; rot: number; sc: number; light?: { r: number; g: number; b: number } } | null;

/** Qué cuelga de una pared interior con la cara visible hacia el sur (+z). */
export function wallDeco(c: InteriorCtx, hasWindow: boolean): WallDeco[] {
  const h = (s: number): number => hash2(c.x, c.y, 1700 + s);
  const out: WallDeco[] = [];
  if (hasWindow) {
    if (c.role === 'capilla') out.push({ id: 'stained', dx: 0.5, dy: 0.1, dz: 1.03, rot: 0, sc: 1, light: { r: 0.9, g: 0.6, b: 1 } });
    else {
      const k = Math.floor(h(1) * 3);
      out.push({ id: `curtain${k}`, dx: 0.14, dy: 0.28, dz: 1.03, rot: 0, sc: 1 });
      out.push({ id: `curtain${k}`, dx: 0.86, dy: 0.28, dz: 1.03, rot: 0, sc: 1 });
    }
  } else if (h(2) < 0.3) out.push({ id: `painting${Math.floor(h(3) * 3)}`, dx: 0.5, dy: 0.32, dz: 1.03, rot: 0, sc: 1 });
  return out;
}
