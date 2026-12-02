/**
 * TABLÓN DEL GREMIO (v0.37.3). Puro y determinista: de (semilla, asentamiento, nivel, tanda, rango)
 * sale la lista de contratos. Los objetivos apuntan a zonas reales del mundo cuyo nivel encaja con el del jugador
 * (banda de dificultad por distancia), así que al subir siempre hay encargos a tu medida.
 * Reputación: bandera `gremio:rep` (sin cambiar el formato de guardado).
 */
import { LOOT_TABLES, NPCS, getEnemy, getItem } from '@/data/registry';
import type { QuestDef, QuestObjective, ZoneDef } from '@/data/schema';
import { BOARD_PERIOD, BOARD_SIZE, CONTRACTS, GUILD_RANKS, REP_PER_CONTRACT } from '@/data/worldgen/gremio';
import WG from '@/data/worldgen/nombres';
import { Rng, hashString } from '@/engine/rng';
import { cellId, hasUnderground, isSettlement, levelBand, parseZoneId, placeAt, subId } from '../world/procgen/plan';
import { cellsAround, commonGroups, escortLook } from '../world/procgen/quests';

export const periodOf = (turn: number): number => Math.floor(turn / BOARD_PERIOD);
export const turnsToRenew = (turn: number): number => (periodOf(turn) + 1) * BOARD_PERIOD - turn;

/** Rango del gremio (índice 0-5) según la reputación. */
export function rankOfRep(rep: number): number {
  let r = 0;
  GUILD_RANKS.forEach((k, i) => { if (rep >= k.rep) r = i; });
  return r;
}
/** Rango «de nivel» (índice 0-5) según tu nivel: el mayor cuyo nivel mínimo ya tienes. */
export function rankOfLevel(level: number): number {
  let r = 0;
  GUILD_RANKS.forEach((k, i) => { if (level >= k.minLevel) r = i; });
  return r;
}

export interface GuildStatus { rep: number; rank: number; title: string; letter: string; next: { letter: string; rep: number } | null }
export function guildStatus(rep: number): GuildStatus {
  const rank = rankOfRep(rep);
  const k = GUILD_RANKS[rank]!;
  const n = GUILD_RANKS[rank + 1];
  return { rep, rank, title: k.title, letter: k.letter, next: n ? { letter: n.letter, rep: n.rep } : null };
}

export interface BoardCtx {
  seed: number;
  zone: { id: string; name: string };
  giver: string;
  place: string;
  /** Nivel del jugador al abrir la tanda. */
  level: number;
  period: number;
  /** Rango del gremio (índice). */
  repRank: number;
  /** Genera (si falta) y devuelve una zona del mundo. */
  ensure: (id: string) => ZoneDef | undefined;
}

const fill = (t: string, v: Record<string, string | number>): string => t.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
type Kind = keyof typeof CONTRACTS;

export const boardQuestId = (zone: string, period: number, i: number): string => `gb:${zone}:${period}:${i}`;

export function makeBoard(ctx: BoardCtx): QuestDef[] {
  const { seed, level } = ctx;
  const rng = new Rng(hashString(`${seed}:board:${ctx.zone.id}:${ctx.period}:${level}`));
  const around = cellsAround(seed, ctx.zone.id, 8);
  const size = BOARD_SIZE[ctx.place] ?? 3;
  const top = Math.min(rankOfLevel(level), ctx.repRank);
  const kinds: Kind[] = ['caza', 'recoleccion', 'escolta', 'rescate', 'investigacion', 'jefe', 'caza', 'rescate'];
  for (let i = kinds.length - 1; i > 0; i--) { const j = rng.int(0, i); [kinds[i], kinds[j]] = [kinds[j]!, kinds[i]!]; }

  const placeOf = (id: string) => { const p = parseZoneId(id); return p && !p.sub && p.house === undefined ? { p, place: placeAt(seed, p.cx, p.cy) } : null; };
  /** Celdas de interés cuya banda encaja con el nivel (cercanas primero); si no hay, las de banda más alta. */
  const cells = (pred: (pl: ReturnType<typeof placeOf> & object) => boolean) => {
    const all = around.map((a) => ({ a, pl: placeOf(a.id) })).filter((x): x is { a: typeof x.a; pl: NonNullable<typeof x.pl> } => !!x.pl && pred(x.pl));
    const fit = all.filter((x) => { const b = levelBand(x.pl.p.cx, x.pl.p.cy); return b.lo <= level + 1 && b.hi >= level - 1; });
    const pool = fit.length ? fit : [...all].sort((a, b) => levelBand(b.pl.p.cx, b.pl.p.cy).hi - levelBand(a.pl.p.cx, a.pl.p.cy).hi).slice(0, 4);
    return pool.slice(0, 8);
  };
  const outdoor = () => cells((x) => !isSettlement(x.place));
  const strongest = (z: ZoneDef) => commonGroups(z.encounters?.groups ?? []).map((g) => getEnemy(g.enemy)).filter((e): e is NonNullable<typeof e> => !!e).sort((a, b) => b.level - a.level)[0];

  type Built = { name: string; desc: string; done: string; objectives: QuestObjective[]; hint: string; mult: number; turnIn?: string; items?: QuestDef['rewards']['items'] };
  const build = (kind: Kind, rank: number): Built | null => {
    const T = CONTRACTS[kind];
    if (kind === 'caza' || kind === 'rescate') {
      const c = outdoor();
      if (!c.length) return null;
      const t = rng.pick(c);
      const z = ctx.ensure(cellId(t.pl.p.cx, t.pl.p.cy));
      if (!z?.encounters?.groups.length) return null;
      const e = z ? (rank >= 2 ? strongest(z) : getEnemy(rng.weighted(commonGroups(z.encounters?.groups ?? []), (g) => g.weight).enemy)) : undefined;
      if (!z || !e) return null;
      const n = rng.int(3, 5) + Math.min(3, rank);
      const npcName = rng.pick(WG.firstNames);
      const v = { enemy: e.name.toLowerCase(), zone: z.name, n, npc: npcName };
      const objectives: QuestObjective[] = [{ type: 'kill', enemy: e.id, count: n, label: `Derrotar ${e.name.toLowerCase()}` }];
      if (kind === 'rescate') objectives.push({ type: 'visit', zone: z.id, label: `Buscar a ${npcName} en ${z.name}` });
      return { name: fill(rng.pick(T.name), v), desc: fill(rng.pick(T.desc), v), done: fill(rng.pick(T.done), v), objectives, hint: z.id, mult: kind === 'rescate' ? 1.5 : 1 };
    }
    if (kind === 'recoleccion') {
      const c = outdoor();
      if (!c.length) return null;
      const tt = rng.pick(c);
      const z = ctx.ensure(cellId(tt.pl.p.cx, tt.pl.p.cy));
      if (!z) return null;
      const drops: string[] = [];
      for (const g of z.encounters?.groups ?? []) {
        const tid = getEnemy(g.enemy)?.lootTable;
        for (const en of (tid ? LOOT_TABLES.get(tid)?.entries : undefined) ?? []) if ('item' in en && getItem(en.item)?.kind === 'material') drops.push(en.item);
      }
      const item = drops.length ? rng.pick(drops) : undefined;
      const def = item ? getItem(item) : undefined;
      if (!item || !def) return null;
      const n = rng.int(3, 4) + Math.min(2, rank);
      const v = { item: def.name.toLowerCase(), zone: z.name, n };
      return { name: fill(rng.pick(T.name), v), desc: fill(rng.pick(T.desc), v), done: fill(rng.pick(T.done), v), hint: z.id, mult: 0.9,
        objectives: [{ type: 'collect', item, count: n, label: `Reunir ${def.name.toLowerCase()}` }] };
    }
    if (kind === 'escolta') {
      const dests = around.filter((a) => a.dist >= 2 && a.dist <= 6).map((a) => placeOf(a.id)).filter((x): x is NonNullable<typeof x> => !!x && isSettlement(x.place));
      if (!dests.length) return null;
      const t = rng.pick(dests);
      const z = ctx.ensure(cellId(t.p.cx, t.p.cy));
      const mayor = z ? NPCS.get(`${z.id}:alcalde`) : undefined;
      if (!z || !mayor) return null;
      const name = rng.pick(WG.firstNames);
      const v = { npc: name, zone: z.name };
      return { name: fill(rng.pick(T.name), v), desc: fill(rng.pick(T.desc), v), done: fill(rng.pick(T.done), v), hint: z.id, mult: 1.25, turnIn: mayor.id,
        objectives: [{ type: 'escort', zone: z.id, name, look: escortLook(rng), label: `Escoltar a ${name} hasta ${z.name}` }] };
    }
    if (kind === 'investigacion') {
      const c = cells((x) => x.place !== 'wild' && !isSettlement(x.place));
      if (!c.length) return null;
      const t = rng.pick(c);
      const cell = ctx.ensure(cellId(t.pl.p.cx, t.pl.p.cy));
      const sub = hasUnderground(t.pl.place) ? ctx.ensure(subId(t.pl.p.cx, t.pl.p.cy)) : cell;
      if (!cell || !sub) return null;
      const e = strongest(sub) ?? strongest(cell);
      if (!e) return null;
      const n = rng.int(3, 4) + Math.min(2, rank);
      const v = { zone: cell.name, enemy: e.name.toLowerCase() };
      return { name: fill(rng.pick(T.name), v), desc: fill(rng.pick(T.desc), v), done: fill(rng.pick(T.done), v), hint: sub.id, mult: 1.6,
        objectives: [{ type: 'visit', zone: sub.id, label: `Llegar a ${sub.name.replace(' · Interior', '')}` }, { type: 'kill', enemy: e.id, count: n, label: `Derrotar ${e.name.toLowerCase()}` }] };
    }
    // jefe
    const c = cells((x) => x.place === 'mazmorra');
    if (!c.length) return null;
    const t = rng.pick(c);
    ctx.ensure(cellId(t.pl.p.cx, t.pl.p.cy));
    const z = ctx.ensure(subId(t.pl.p.cx, t.pl.p.cy));
    const boss = z?.bossSpawn ? getEnemy(z.bossSpawn.enemy) : undefined;
    if (!z || !boss) return null;
    const v = { enemy: boss.name, zone: z.name.replace(' · Interior', '') };
    return { name: fill(rng.pick(T.name), v), desc: fill(rng.pick(T.desc), v), done: fill(rng.pick(T.done), v), hint: z.id, mult: 3,
      objectives: [{ type: 'kill', enemy: boss.id, count: 1, label: `Derrotar a ${boss.name}` }], items: [{ item: level >= 12 ? 'pocion_curacion_suprema' : 'pocion_curacion_mayor', qty: 1 }] };
  };

  const out: QuestDef[] = [];
  let slot = 0;
  for (const kind of kinds) {
    if (slot >= size) break;
    // El primer contrato es del rango más alto disponible; el resto, de ese o del anterior.
    const rank = slot === 0 ? top : Math.max(0, top - rng.int(0, 1));
    if (kind === 'jefe' && (rank < 1 || level < 5)) continue;
    const b = build(kind, rank);
    if (!b) continue;
    const k = GUILD_RANKS[rank]!;
    const id = boardQuestId(ctx.zone.id, ctx.period, slot);
    const items: NonNullable<QuestDef['rewards']['items']> = [...(b.items ?? [{ item: 'pocion_curacion', qty: 1 + Math.floor(level / 4) }])];
    if (rank >= 2 && getItem('caramelo_experiencia')) items.push({ item: 'caramelo_experiencia', qty: 1 });
    const m = b.mult * k.mult;
    out.push({
      id, name: `[${k.letter}] ${cap(b.name)}`, kind: 'secundaria', giver: ctx.giver, ...(b.turnIn ? { turnIn: b.turnIn } : {}),
      description: `Contrato de rango ${k.letter}. ${b.desc}`, completeText: b.done, objectives: b.objectives,
      rewards: { xp: Math.round(35 * Math.pow(level, 1.15) * m), gold: Math.round((12 + 6 * level) * m), items },
      minLevel: Math.max(1, level - 4), zoneHint: b.hint, board: { zone: ctx.zone.id, period: ctx.period, rank },
    });
    slot++;
  }
  return out;
}

/** Reputación que da entregar un contrato. */
export const repForQuest = (q: QuestDef): number => (q.board ? REP_PER_CONTRACT(q.board.rank) : 0);
