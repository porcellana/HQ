/**
 * MUNDO PROCEDURAL EN PARTIDA
 * Las zonas se generan al descubrirlas (cruzar una salida), con la semilla de la partida y un
 * nivel = nivel del jugador ±1 que queda fijado y guardado. Todo lo generado vive en
 * `state.world.gen` (se serializa con la partida) y se registra en el registro de contenido.
 */
import { NPCS, clearGenerated, registerGenerated } from '@/data/registry';
import { ensureBagStock } from './bagstock';
import type { NpcDef, QuestDef, ShopDef, ZoneDef } from '@/data/schema';
import { hashString } from '@/engine/rng';
import { generateCell } from './generate';
import { cellId, levelBand, parseZoneId } from './plan';
import { cellsAround, escortLook, makeQuests } from './quests';
import { makeBoard, periodOf } from '../../guild/board';
import { rankOfRep } from '../../guild/board';
import WG from '@/data/worldgen/nombres';
import { Rng } from '@/engine/rng';
import { isSettlement, placeAt } from './plan';

export interface GenWorld {
  zones: Record<string, ZoneDef>;
  npcs: Record<string, NpcDef>;
  shops: Record<string, ShopDef>;
  quests: Record<string, QuestDef>;
  /** Zonas cuyo reparto de misiones ya se hizo. */
  assigned: Record<string, true>;
}

export const MAX_ZONE_LEVEL = 20;

export function emptyGen(): GenWorld {
  return { zones: {}, npcs: {}, shops: {}, quests: {}, assigned: {} };
}

const boardTried = new Set<string>();
let active: { seed: number; gen: GenWorld } | null = null;

/** Activa el mundo generado de una partida (al crearla o cargarla): registra sus PNJ, tiendas y misiones. */
export function activateGenWorld(seed: number, gen: GenWorld): void {
  clearGenerated();
  boardTried.clear();
  active = { seed, gen };
  for (const sh of Object.values(gen.shops)) ensureBagStock(sh);
  registerGenerated({ npcs: Object.values(gen.npcs), shops: Object.values(gen.shops), quests: Object.values(gen.quests) });
}

export function deactivateGenWorld(): void {
  clearGenerated();
  boardTried.clear();
  active = null;
}

export const genZoneDef = (id: string): ZoneDef | undefined => active?.gen.zones[id];
export const activeSeed = (): number => active?.seed ?? 0;

/** Nivel con el que se descubre una zona: el del jugador ±1 (determinista por semilla y zona). */
export function zoneLevelFor(seed: number, id: string, playerLevel: number): number {
  const off = (hashString(`${seed}:lvl:${id}`) % 3) - 1;
  const p = parseZoneId(id);
  const band = p ? levelBand(p.cx, p.cy) : { lo: 1, hi: MAX_ZONE_LEVEL };
  return Math.max(1, Math.min(MAX_ZONE_LEVEL, Math.max(band.lo, Math.min(band.hi, playerLevel + off))));
}

/** Genera (si falta) una zona del mundo con el nivel de jugador dado y devuelve su definición. */
export function ensureZone(id: string, playerLevel: number): ZoneDef | undefined {
  if (!active) return undefined;
  const have = active.gen.zones[id];
  if (have) return have;
  const p = parseZoneId(id);
  if (!p) return undefined;
  const { seed, gen } = active;
  const base = cellId(p.cx, p.cy);
  if (!gen.zones[base]) {
    const level = zoneLevelFor(seed, base, playerLevel);
    const bundle = generateCell(seed, p.cx, p.cy, level);
    for (const z of bundle.zones) gen.zones[z.id] = z;
    for (const n of bundle.npcs) gen.npcs[n.id] = n;
    for (const s of bundle.shops) gen.shops[s.id] = s;
    registerGenerated({ npcs: bundle.npcs, shops: bundle.shops });
  }
  return gen.zones[id];
}

/** Reparte las misiones de un asentamiento o campamento (la primera vez que se visita). */
export function assignQuests(id: string, playerLevel: number): QuestDef[] {
  if (!active || active.gen.assigned[id]) return [];
  const zone = ensureZone(id, playerLevel);
  if (!zone?.generated || zone.kind === 'interior') return [];
  const giverId = NPCS.has(`${id}:alcalde`) ? `${id}:alcalde` : NPCS.has(`${id}:mercader`) ? `${id}:mercader` : null;
  active.gen.assigned[id] = true;
  if (!giverId) return [];
  const place = zone.generated.place;
  const count = place === 'ciudad' ? 4 : place === 'pueblo' ? 3 : place === 'aldea' ? 2 : 1;
  const quests = makeQuests({ seed: active.seed, zone, giver: giverId, count, ensure: (zid) => ensureZone(zid, playerLevel) });
  // v0.14: el vecino con un favor (en su casa) reparte las misiones pares.
  const neighbor = `${id}:vecino`;
  if (NPCS.has(neighbor)) quests.filter((q) => !q.chain && q.giver === giverId).forEach((q, i) => { if (i % 2 === 1) q.giver = neighbor; });
  for (const q of quests) active.gen.quests[q.id] = q;
  registerGenerated({ quests });
  return quests;
}

/**
 * Escolta pedida por un viajero (evento al viajar): misión nueva hasta el asentamiento más cercano
 * a `from`, con su alcalde como destinatario. Queda registrada y guardada con la partida.
 */
export function createEscortQuest(seed: number, from: string, turn: number, level: number, playerLevel: number): QuestDef | null {
  if (!active) return null;
  const base = from.replace(/\.[dh]\d*$/, '');
  const dest = cellsAround(seed, base, 6).find((c) => {
    const p = parseZoneId(c.id);
    return !!p && !p.sub && p.house === undefined && isSettlement(placeAt(seed, p.cx, p.cy));
  });
  if (!dest) return null;
  const z = ensureZone(dest.id, playerLevel);
  const mayor = z ? NPCS.get(`${z.id}:alcalde`) : undefined;
  if (!z || !mayor) return null;
  const rng = new Rng(hashString(`${seed}:esc:${from}:${turn}`));
  const name = rng.pick(WG.firstNames);
  const id = `ge:${from}:${turn}`;
  const q: QuestDef = {
    id, name: `Escolta a ${name}`, kind: 'secundaria', giver: mayor.id, turnIn: mayor.id,
    description: `${name}, a quien encontraste herido en el camino, debe llegar sano y salvo a ${z.name}.`,
    completeText: 'Gracias por traerle de una pieza. Toma, es lo mínimo.',
    objectives: [{ type: 'escort', zone: z.id, name, look: escortLook(rng), label: `Escoltar a ${name} hasta ${z.name}` }],
    rewards: { xp: Math.round(40 * Math.pow(level, 1.15)), gold: Math.round(18 + 7 * level), items: [{ item: 'pocion_curacion', qty: 1 + Math.floor(level / 5) }] },
    zoneHint: z.id,
  };
  active.gen.quests[id] = q;
  registerGenerated({ quests: [q] });
  return q;
}

/** Zonas generadas hasta ahora (para el mapa del mundo). */
export function generatedZones(): ZoneDef[] {
  return active ? Object.values(active.gen.zones) : [];
}

export { levelBand, cellId, parseZoneId, plannedNeighbors, plannedName, CORE_CELLS, WORLD_RADIUS } from './plan';

/**
 * Tablón del gremio (v0.37.3): crea la tanda de contratos vigente de un asentamiento si falta y retira las
 * tandas viejas que nadie aceptó. Devuelve los contratos nuevos. `known` dice si el jugador ya tiene esa misión.
 */
export function refreshBoard(zoneId: string, giver: string, playerLevel: number, turn: number, rep: number, known: (id: string) => boolean): QuestDef[] {
  if (!active) return [];
  const { seed, gen } = active;
  const period = periodOf(turn);
  const prefix = `gb:${zoneId}:`;
  for (const [id, q] of Object.entries(gen.quests)) {
    if (id.startsWith(prefix) && q.board && q.board.period < period && !known(id)) delete gen.quests[id];
  }
  if (Object.keys(gen.quests).some((id) => id.startsWith(`${prefix}${period}:`)) || boardTried.has(`${seed}:${zoneId}:${period}`)) return [];
  boardTried.add(`${seed}:${zoneId}:${period}`);
  const zone = ensureZone(zoneId, playerLevel) ?? undefined;
  const place = zone?.generated?.place ?? (zoneId === 'puerto_ceniza' ? 'ciudad' : 'pueblo');
  const quests = makeBoard({
    seed, zone: { id: zoneId, name: zone?.name ?? zoneId }, giver, place, level: playerLevel, period, repRank: rankOfRep(rep),
    ensure: (zid) => ensureZone(zid, playerLevel),
  });
  for (const q of quests) gen.quests[q.id] = q;
  registerGenerated({ quests });
  return quests;
}
