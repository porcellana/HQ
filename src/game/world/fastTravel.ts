/**
 * VIAJE RÁPIDO Y ATLAS (lógica pura, sin DOM).
 * Solo se viaja entre zonas del mundo ya visitadas, siguiendo caminos que unen zonas visitadas.
 * Coste: 25 turnos de tiempo por casilla de ruta y 2 de oro por casilla; entre «puntos de viaje»
 * (aldeas, pueblos, ciudades) el viaje es gratis y va por caminos reales (mitad de tiempo).
 */
import { BIOMES, getZoneDef } from '@/data/registry';
import type { PlaceKind } from '@/data/schema';
import { CORE_CELLS, levelBand, biomeAt, cellName, inWorld, isSettlement, parseZoneId, placeAt, plannedNeighbors, WORLD_RADIUS, zoneSizeAt } from './procgen/plan';

/** Vecinos de una zona exterior: los enlaces generados y, en el núcleo fijo, las zonas fijas contiguas. */
export function neighborsOf(seed: number, id: string): string[] {
  const out = plannedNeighbors(seed, id);
  const core = CORE_CELLS.find((c) => c.zone === id);
  if (core) for (const o of CORE_CELLS) if (Math.abs(o.cx - core.cx) + Math.abs(o.cy - core.cy) === 1) out.push(o.zone);
  return out;
}

export const TURNS_PER_STEP = 25;
export const GOLD_PER_STEP = 2;

/** Id de la zona exterior de una zona o subzona (`w_1_2.d` → `w_1_2`). */
export const baseZoneId = (id: string): string => id.replace(/\.[dh]\d*$/, '');

export const isUnderground = (id: string): boolean => /\.d$/.test(id);

export interface AtlasPlace {
  id: string;
  cx: number;
  cy: number;
  name: string;
  biome: string;
  biomeName: string;
  place: PlaceKind | 'nucleo';
  /** Aldea, pueblo o ciudad: punto de viaje destacado (santuario / hoguera). */
  waypoint: boolean;
  /** Tiene cueva o mazmorra bajo la zona. */
  underground: PlaceKind | null;
  discovered: boolean;
  /** Ancho×alto en casillas (el real si la zona ya existe; si no, el planeado por la semilla). */
  size: { w: number; h: number };
  /** Banda de nivel recomendada por la distancia al origen (anillo de dificultad). */
  band: { lo: number; hi: number };
}

const CORE_PLACE: Record<string, PlaceKind> = { aldea_brumaroja: 'aldea', puerto_ceniza: 'ciudad', bosque_sombrio: 'wild', paso_gris: 'wild' };

export function coreCellOf(id: string) {
  return CORE_CELLS.find((c) => c.zone === id);
}

/** Celda de una zona exterior (fija o generada), o null. */
export function cellOfZone(id: string): { cx: number; cy: number } | null {
  const b = baseZoneId(id);
  const core = coreCellOf(b);
  if (core) return { cx: core.cx, cy: core.cy };
  const p = parseZoneId(b);
  return p ? { cx: p.cx, cy: p.cy } : null;
}

/** Ficha de un lugar del mundo (sin generar nada). */
export function placeInfo(seed: number, id: string, coreName: (id: string) => string, discovered: boolean): AtlasPlace | null {
  const b = baseZoneId(id);
  const c = cellOfZone(b);
  if (!c) return null;
  const core = coreCellOf(b);
  const biome = core ? core.biome : biomeAt(seed, c.cx, c.cy);
  const gp = core ? CORE_PLACE[b] ?? 'wild' : placeAt(seed, c.cx, c.cy);
  const place: PlaceKind = gp;
  const def = getZoneDef(b);
  const size = def ? { w: def.map.reduce((m, r) => Math.max(m, r.length), 0), h: def.map.length } : core ? { w: 30, h: 28 } : (({ w, h }) => ({ w, h }))(zoneSizeAt(seed, c.cx, c.cy));
  return {
    size,
    id: b, cx: c.cx, cy: c.cy,
    name: core ? coreName(b) : cellName(seed, c.cx, c.cy),
    band: levelBand(c.cx, c.cy),
    biome, biomeName: BIOMES.get(biome)?.name ?? biome,
    place: core && gp === 'wild' ? 'nucleo' : place,
    waypoint: isSettlement(place),
    underground: place === 'cueva' || place === 'mazmorra' ? place : null,
    discovered,
  };
}

/** Zonas exteriores visitadas (sin subzonas ni casas). */
export function discoveredBases(visited: readonly string[]): Set<string> {
  const s = new Set<string>();
  for (const id of visited) {
    const b = baseZoneId(id);
    if (cellOfZone(b)) s.add(b);
  }
  return s;
}

/** Lugares del atlas: descubiertos y los vecinos aún por descubrir (niebla). */
export function atlasPlaces(seed: number, visited: readonly string[], coreName: (id: string) => string): AtlasPlace[] {
  const disc = discoveredBases(visited);
  const out = new Map<string, AtlasPlace>();
  for (const id of disc) {
    const p = placeInfo(seed, id, coreName, true);
    if (p) out.set(id, p);
  }
  for (const id of disc) {
    for (const n of neighborsOf(seed, id)) {
      const b = baseZoneId(n);
      if (disc.has(b) || out.has(b)) continue;
      const c = cellOfZone(b);
      if (!c || !inWorld(c.cx, c.cy)) continue;
      const p = placeInfo(seed, b, coreName, false);
      if (p) out.set(b, p);
    }
  }
  return [...out.values()];
}

/** Caminos entre zonas descubiertas contiguas (cada enlace una sola vez). */
export function atlasRoads(seed: number, visited: readonly string[]): Array<[string, string]> {
  const disc = discoveredBases(visited);
  const seen = new Set<string>();
  const out: Array<[string, string]> = [];
  for (const a of disc) {
    for (const n of neighborsOf(seed, a)) {
      const b = baseZoneId(n);
      if (b === a || !disc.has(b)) continue;
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push([a, b]);
    }
  }
  return out;
}

/** Ruta más corta (BFS) entre zonas visitadas por enlaces entre zonas visitadas; null si no hay. */
export function fastTravelRoute(seed: number, visited: readonly string[], from: string, to: string): string[] | null {
  const disc = discoveredBases(visited);
  const a = baseZoneId(from), b = baseZoneId(to);
  if (!disc.has(a) || !disc.has(b)) return null;
  if (a === b) return [a];
  const prev = new Map<string, string>([[a, '']]);
  const q = [a];
  for (let i = 0; i < q.length; i++) {
    const cur = q[i]!;
    for (const n of neighborsOf(seed, cur)) {
      const nb = baseZoneId(n);
      if (!disc.has(nb) || prev.has(nb)) continue;
      prev.set(nb, cur);
      if (nb === b) {
        const path = [b];
        let k = cur;
        while (k) { path.push(k); k = prev.get(k)!; }
        return path.reverse();
      }
      q.push(nb);
    }
  }
  return null;
}

export interface TravelCost {
  steps: number;
  turns: number;
  gold: number;
  /** Entre puntos de viaje: gratis y más rápido. */
  free: boolean;
}

/** Tiempo y oro de una ruta (por número de casillas recorridas). */
export function travelCost(seed: number, route: readonly string[], coreName: (id: string) => string = (i) => i): TravelCost {
  const steps = Math.max(0, route.length - 1);
  const a = placeInfo(seed, route[0] ?? '', coreName, true);
  const b = placeInfo(seed, route[route.length - 1] ?? '', coreName, true);
  const free = steps > 0 && !!a?.waypoint && !!b?.waypoint;
  return { steps, free, turns: Math.round(steps * TURNS_PER_STEP * (free ? 0.5 : 1)), gold: free ? 0 : steps * GOLD_PER_STEP };
}

export interface TravelCtx {
  seed: number;
  visited: readonly string[];
  /** Zona actual (id de zona, con sufijos). */
  here: string;
  kind: string;
  inBattle: boolean;
  inCombat: boolean;
  dead: boolean;
  gold: number;
  to: string;
}

export interface TravelCheck {
  ok: boolean;
  reason?: string;
  route?: string[];
  cost?: TravelCost;
}

/** ¿Se puede viajar ahora a `to`? Devuelve la ruta y el coste o el motivo de rechazo. */
export function checkFastTravel(c: TravelCtx): TravelCheck {
  const dest = baseZoneId(c.to);
  if (c.dead) return { ok: false, reason: 'No puedes viajar ahora.' };
  if (c.inBattle || c.inCombat) return { ok: false, reason: 'No puedes viajar en pleno combate.' };
  if (c.kind === 'dungeon' || isUnderground(c.here)) return { ok: false, reason: 'Sal de la cueva o mazmorra para viajar.' };
  if (!discoveredBases(c.visited).has(dest)) return { ok: false, reason: 'Aún no has estado allí.' };
  const from = baseZoneId(c.here);
  if (from === dest) return { ok: false, reason: 'Ya estás aquí.' };
  const route = fastTravelRoute(c.seed, c.visited, from, dest);
  if (!route) return { ok: false, reason: 'No conoces un camino hasta allí.' };
  const cost = travelCost(c.seed, route);
  if (cost.gold > c.gold) return { ok: false, reason: `Te faltan monedas (${cost.gold} 🪙).`, route, cost };
  return { ok: true, route, cost };
}

/** Rectángulo del atlas (en celdas) que contiene los lugares, con margen. */
export function atlasBounds(places: readonly { cx: number; cy: number }[], margin = 1): { x0: number; y0: number; x1: number; y1: number } {
  if (!places.length) return { x0: -1, y0: -1, x1: 1, y1: 1 };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of places) { x0 = Math.min(x0, p.cx); y0 = Math.min(y0, p.cy); x1 = Math.max(x1, p.cx); y1 = Math.max(y1, p.cy); }
  return { x0: Math.max(-WORLD_RADIUS, x0 - margin), y0: Math.max(-WORLD_RADIUS, y0 - margin), x1: Math.min(WORLD_RADIUS, x1 + margin), y1: Math.min(WORLD_RADIUS, y1 + margin) };
}

/** Capas del mapa de zona que se pueden mostrar u ocultar. */
export const MAP_LAYERS = ['pnj', 'tiendas', 'cofres', 'minerales', 'misiones', 'salidas', 'peligro', 'mascotas'] as const;
export type MapLayer = (typeof MAP_LAYERS)[number];
export const LAYER_LABEL: Record<MapLayer, string> = { pnj: 'Gente', tiendas: 'Tiendas', cofres: 'Cofres', minerales: 'Minerales', misiones: 'Misiones', salidas: 'Salidas', peligro: 'Peligro', mascotas: 'Mascotas' };
export const defaultLayers = (): Record<MapLayer, boolean> => ({ pnj: true, tiendas: true, cofres: true, minerales: true, misiones: true, salidas: true, peligro: true, mascotas: true });

/** Lee capas guardadas (JSON) tolerando datos corruptos o incompletos. */
export function parseLayers(raw: string | null): Record<MapLayer, boolean> {
  const out = defaultLayers();
  if (!raw) return out;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    for (const k of MAP_LAYERS) if (typeof o[k] === 'boolean') out[k] = o[k] as boolean;
  } catch { /* se usan los valores por defecto */ }
  return out;
}

/** Vista del mapa que deja caber el rectángulo (px por casilla) y el desplazamiento que lo centra. */
export function fitView(w: number, h: number, contentW: number, contentH: number, pad = 0.92): { scale: number; ox: number; oy: number } {
  const scale = Math.min(w / contentW, h / contentH) * pad;
  return { scale, ox: (w - contentW * scale) / 2, oy: (h - contentH * scale) / 2 };
}

/** Punto a lo largo de una polilínea (t en 0..1, por longitud). */
export function pointAlong(pts: readonly { x: number; y: number }[], t: number): { x: number; y: number; ang: number } {
  if (pts.length === 0) return { x: 0, y: 0, ang: 0 };
  if (pts.length === 1) return { ...pts[0]!, ang: 0 };
  let total = 0;
  const lens: number[] = [];
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y); lens.push(l); total += l; }
  let d = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < lens.length; i++) {
    const l = lens[i]!;
    if (d <= l || i === lens.length - 1) {
      const k = l > 0 ? Math.min(1, d / l) : 0;
      const a = pts[i]!, b = pts[i + 1]!;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, ang: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    d -= l;
  }
  return { ...pts[pts.length - 1]!, ang: 0 };
}

/** Etiqueta de tamaño de un lugar (según el área): pequeño, mediano, grande o enorme. */
export function sizeLabel(size: { w: number; h: number }): string {
  const a = size.w * size.h;
  return a < 400 ? 'Diminuto' : a < 1400 ? 'Pequeño' : a < 3800 ? 'Mediano' : a < 9000 ? 'Grande' : 'Enorme';
}

/** Factor de escala del icono en el atlas según el tamaño (0.8 a 1.45). */
export function sizeIconScale(size: { w: number; h: number }): number {
  return Math.max(0.8, Math.min(1.45, 0.8 + Math.log2(Math.max(1, (size.w * size.h) / 400)) * 0.14));
}
