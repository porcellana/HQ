/**
 * MISIONES GENERADAS: ligadas a zonas reales del mundo procedural.
 * Cada misión apunta a una zona cercana que se genera (y fija su nivel) al crearla.
 * Tipos: matar, recolectar, visitar, entregar (hablar con un PNJ lejano) y jefe de mazmorra.
 * Escolta (v0.14): llevar a un PNJ que te sigue hasta un asentamiento; se cobra allí, con su alcalde.
 */
import { LOOT_TABLES, NPCS, ORES, getEnemy, getItem } from '@/data/registry';
import type { NpcLook, QuestDef, QuestEnding, QuestObjective, ZoneDef } from '@/data/schema';
import WG from '@/data/worldgen/nombres';
import { CHAINS, DEFAULT_FLAVOR, ENDINGS, FLAVOR, SINGLES, type EndingTpl } from '@/data/worldgen/misiones';
import { Rng, hashString } from '@/engine/rng';
import { cellId, hasUnderground, isSettlement, parseZoneId, placeAt, plannedNeighbors, subId } from './plan';

export interface QuestCtx {
  seed: number;
  /** Zona del PNJ que da las misiones. */
  zone: ZoneDef;
  giver: string;
  count: number;
  /** Genera (si falta) y devuelve una zona del mundo. */
  ensure: (id: string) => ZoneDef | undefined;
}

/** Celdas a distancia (en saltos de salida) 1..max de `from`, por orden de cercanía. */
export function cellsAround(seed: number, from: string, max: number): Array<{ id: string; dist: number }> {
  const seen = new Set<string>([from]);
  const out: Array<{ id: string; dist: number }> = [];
  let frontier = [from];
  for (let d = 1; d <= max; d++) {
    const next: string[] = [];
    for (const f of frontier) {
      for (const n of plannedNeighbors(seed, f)) {
        if (seen.has(n)) continue;
        seen.add(n);
        next.push(n);
        out.push({ id: n, dist: d });
      }
    }
    frontier = next;
  }
  return out;
}

/** Grupos de una zona con peso relevante (>= 15 %): los objetivos de misión salen de aquí para que abunden. */
export function commonGroups<G extends { weight: number }>(groups: readonly G[]): G[] {
  const tot = groups.reduce((a, g) => a + g.weight, 0) || 1;
  const big = groups.filter((g) => g.weight / tot >= 0.15);
  return big.length ? big : [...groups].sort((a, b) => b.weight - a.weight).slice(0, 1);
}

const fill = (t: string, v: Record<string, string | number>): string => t.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

type Kind = 'kill' | 'collect' | 'visit' | 'deliver' | 'boss' | 'escort' | 'investigacion' | 'rastro' | 'recado' | 'rescate' | 'riesgo';
type Vars = Record<string, string | number>;
const fillEnding = (e: EndingTpl, v: Vars): QuestEnding => ({
  id: e.id, label: fill(e.label, v), text: fill(e.text, v),
  ...(e.xpMult ? { xpMult: e.xpMult } : {}), ...(e.goldMult ? { goldMult: e.goldMult } : {}), ...(e.attitude ? { attitude: e.attitude } : {}), ...(e.flag ? { flag: e.flag } : {}),
});

export function makeQuests(ctx: QuestCtx): QuestDef[] {
  const { seed, zone } = ctx;
  const level = zone.level;
  const rng = new Rng(hashString(`${seed}:quests:${zone.id}`));
  const around = cellsAround(seed, zone.id, 5);
  const placeOf = (id: string) => {
    const p = parseZoneId(id);
    return p && !p.sub ? { p, place: placeAt(seed, p.cx, p.cy) } : null;
  };
  const kinds: Kind[] = ['kill', 'collect', 'visit', 'deliver', 'boss', 'escort', 'investigacion', 'rastro', 'recado', 'rescate', 'riesgo'];
  for (let i = kinds.length - 1; i > 0; i--) { const j = rng.int(0, i); [kinds[i], kinds[j]] = [kinds[j]!, kinds[i]!]; }
  const out: QuestDef[] = [];
  const reward = (mult: number, items: QuestDef['rewards']['items']): QuestDef['rewards'] => ({
    xp: Math.round(35 * Math.pow(level, 1.15) * mult), gold: Math.round((12 + 6 * level) * mult), ...(items ? { items } : {}),
  });
  const zoneNm = (z: ZoneDef) => z.name;


  // ===== v0.15.1: cadenas y encargos con giro =====
  const giverName = NPCS.get(ctx.giver)?.name ?? 'el alcalde';
  const homeName = zone.name;
  const contact = () => {
    const dests = around.filter((a) => a.dist <= 4 && a.id !== zone.id).map((a) => placeOf(a.id)).filter((x): x is NonNullable<typeof x> => !!x && isSettlement(x.place));
    if (!dests.length) return null;
    const t = rng.pick(dests);
    const z = ctx.ensure(cellId(t.p.cx, t.p.cy));
    const npc = z ? NPCS.get(`${z.id}:alcalde`) : undefined;
    return z && npc ? { z, npc } : null;
  };
  const strongest = (z: ZoneDef) => {
    const list = commonGroups(z.encounters?.groups ?? []).map((g) => getEnemy(g.enemy)).filter((e): e is NonNullable<typeof e> => !!e);
    return list.sort((a, b) => b.level - a.level)[0];
  };
  const flavorOf = (z: ZoneDef) => FLAVOR[z.generated?.biome ?? ''] ?? DEFAULT_FLAVOR;
  const lootItems = (qty: number): QuestDef['rewards']['items'] => (level >= 3 ? [{ item: 'caramelo_experiencia', qty: 1 }, { item: 'pocion_curacion', qty }] : [{ item: 'pocion_curacion', qty }]);

  /** Cadena de 2-3 pasos: cada paso es una misión con `requires` del anterior. */
  const buildChain = (kind: 'investigacion' | 'rastro' | 'recado', slot: number): QuestDef[] | null => {
    const tpl = CHAINS[kind];
    const chainId = `gc:${zone.id}:${slot}`;
    const title0 = rng.pick(tpl.title);
    let c: ReturnType<typeof contact> = null;
    let target: ZoneDef | undefined;
    let enemyName = '';
    let bossName = '';
    const steps: Array<Omit<QuestDef, 'id' | 'chain' | 'kind' | 'minLevel' | 'requires' | 'description' | 'name' | 'rewards' | 'completeText'> & { mult: number; i: number }> = [];
    let vars: Vars = { giver: giverName, home: homeName, amenaza: '', rastro: '' };
    if (kind === 'investigacion') {
      c = contact();
      if (!c) return null;
      const special = around.filter((a) => a.dist <= 4).map((a) => placeOf(a.id)).filter((x): x is NonNullable<typeof x> => !!x && x.place !== 'wild' && !isSettlement(x.place));
      const t = special.length ? rng.pick(special) : rng.pick(outdoorNear(3).length ? outdoorNear(3) : []);
      if (!t) return null;
      const cell = ctx.ensure(cellId(t.p.cx, t.p.cy));
      const sub = hasUnderground(t.place) ? ctx.ensure(subId(t.p.cx, t.p.cy)) : cell;
      if (!cell || !sub) return null;
      target = sub;
      const boss = sub.bossSpawn ? getEnemy(sub.bossSpawn.enemy) : undefined;
      const e = boss ?? strongest(sub) ?? strongest(cell);
      if (!e) return null;
      enemyName = e.name; bossName = e.name;
      const fl = flavorOf(cell);
      vars = { ...vars, npc: c.npc.name, town: c.z.name, zone: zoneNm(sub).replace(' · Interior', ''), enemy: e.name, amenaza: fl.amenaza, rastro: fl.rastro };
      steps.push(
        { i: 0, mult: 0.6, giver: ctx.giver, turnIn: c.npc.id, objectives: [{ type: 'talk', npc: c.npc.id, label: `Hablar con ${c.npc.name}` }], zoneHint: c.z.id },
        { i: 1, mult: 0.8, giver: c.npc.id, turnIn: c.npc.id, objectives: [{ type: 'visit', zone: sub.id, label: `Llegar a ${zoneNm(sub)}` }], zoneHint: sub.id },
        { i: 2, mult: 1.7, giver: c.npc.id, turnIn: ctx.giver, objectives: [{ type: 'kill', enemy: e.id, count: boss ? 1 : rng.int(3, 4), label: `Derrotar ${boss ? e.name : e.name.toLowerCase()}` }], zoneHint: sub.id },
      );
    } else if (kind === 'rastro') {
      const cands = outdoorNear(2);
      if (!cands.length) return null;
      const t = rng.pick(cands);
      const z = ctx.ensure(cellId(t.p.cx, t.p.cy));
      const e = z ? strongest(z) : undefined;
      if (!z || !e) return null;
      target = z;
      enemyName = e.name.toLowerCase();
      const fl = flavorOf(z);
      vars = { ...vars, zone: zoneNm(z), enemy: enemyName, amenaza: fl.amenaza, rastro: fl.rastro };
      steps.push(
        { i: 0, mult: 0.6, giver: ctx.giver, objectives: [{ type: 'visit', zone: z.id, label: `Seguir el rastro hasta ${zoneNm(z)}` }], zoneHint: z.id },
        { i: 1, mult: 0.9, giver: ctx.giver, objectives: [{ type: 'kill', enemy: e.id, count: rng.int(3, 4), label: `Derrotar ${enemyName}` }], zoneHint: z.id },
        { i: 2, mult: 1.6, giver: ctx.giver, objectives: [{ type: 'kill', enemy: e.id, count: 2, label: `Abatir al líder: ${enemyName}` }], zoneHint: z.id },
      );
    } else {
      c = contact();
      if (!c) return null;
      vars = { ...vars, npc: c.npc.name, town: c.z.name, zone: c.z.name };
      steps.push(
        { i: 0, mult: 0.5, giver: ctx.giver, turnIn: c.npc.id, objectives: [{ type: 'talk', npc: c.npc.id, label: `Entregar el paquete a ${c.npc.name}` }], zoneHint: c.z.id },
        { i: 1, mult: 0.8, giver: c.npc.id, turnIn: ctx.giver, objectives: [{ type: 'talk', npc: ctx.giver, label: `Dar la respuesta a ${giverName}` }], zoneHint: zone.id },
      );
    }
    void target; void bossName;
    const total = steps.length;
    const title = fill(title0, vars);
    const defs: QuestDef[] = [];
    for (const st of steps) {
      const tx = tpl.steps[st.i]!;
      const last = st.i === total - 1;
      const id = st.i === 0 ? `gq:${zone.id}:${slot}` : `gq:${zone.id}:${slot}${'bcd'[st.i - 1]}`;
      const endTpl = last ? (kind === 'rastro' ? ENDINGS['trofeo'] : kind === 'investigacion' ? ENDINGS['confidencia'] : ENDINGS['honesto']) : undefined;
      defs.push({
        id, name: cap(fill(rng.pick(tx.name), vars)), kind: 'secundaria', giver: st.giver, description: fill(rng.pick(tx.desc), vars),
        completeText: fill(rng.pick(tx.done), vars), objectives: st.objectives,
        ...(st.turnIn ? { turnIn: st.turnIn } : {}),
        rewards: reward(st.mult * (last ? 1 : 0.8), last ? lootItems(1 + Math.floor(level / 4)) : undefined),
        minLevel: Math.max(1, level - 3), ...(st.zoneHint ? { zoneHint: st.zoneHint } : {}),
        clue: fill(rng.pick(tx.clue), vars),
        chain: { id: chainId, title, step: st.i + 1, of: total },
        ...(st.i > 0 ? { requires: [defs[st.i - 1]!.id] } : {}),
        ...(endTpl ? { endings: endTpl.map((e) => fillEnding(e, vars)) } : {}),
      });
    }
    return defs;
  };

  /** Encargos de un solo paso con giro: rescate y recolección con riesgo. */
  const buildSingle = (kind: 'rescate' | 'riesgo', slot: number): QuestDef[] | null => {
    const c = outdoorNear(2);
    if (!c.length) return null;
    const t = rng.pick(c);
    const z = ctx.ensure(cellId(t.p.cx, t.p.cy));
    const e = z ? strongest(z) : undefined;
    if (!z || !e) return null;
    const tpl = SINGLES[kind];
    const id = `gq:${zone.id}:${slot}`;
    if (kind === 'rescate') {
      const name = rng.pick(WG.firstNames);
      const v: Vars = { name, zone: zoneNm(z), home: homeName, enemy: e.name.toLowerCase(), giver: giverName };
      const n = rng.int(3, 4);
      return [{
        id, name: cap(fill(rng.pick(tpl.name), v)), kind: 'secundaria', giver: ctx.giver, description: fill(rng.pick(tpl.desc), v), completeText: fill(rng.pick(tpl.done), v),
        objectives: [{ type: 'kill', enemy: e.id, count: n, label: `Derrotar ${e.name.toLowerCase()}` }, { type: 'visit', zone: z.id, label: `Buscar a ${name} en ${zoneNm(z)}` }],
        rewards: reward(1.5, lootItems(1 + Math.floor(level / 4))), minLevel: Math.max(1, level - 3), zoneHint: z.id, clue: fill(rng.pick(tpl.clue), v),
        endings: ENDINGS['rescate']!.map((x) => fillEnding(x, v)),
      }];
    }
    // riesgo: recolectar un material de la zona con enemigos que lo custodian
    const drops: string[] = [];
    for (const g of z.encounters?.groups ?? []) {
      const tid = getEnemy(g.enemy)?.lootTable;
      for (const en of (tid ? LOOT_TABLES.get(tid)?.entries : undefined) ?? []) if ('item' in en && getItem(en.item)?.kind === 'material') drops.push(en.item);
    }
    const item = drops.length ? rng.pick(drops) : undefined;
    const def = item ? getItem(item) : undefined;
    if (!item || !def) return null;
    const n = rng.int(3, 4);
    const m = rng.int(2, 3);
    const v: Vars = { item: def.name.toLowerCase(), n, zone: zoneNm(z), enemy: e.name.toLowerCase(), giver: giverName };
    return [{
      id, name: cap(fill(rng.pick(tpl.name), v)), kind: 'secundaria', giver: ctx.giver, description: fill(rng.pick(tpl.desc), v), completeText: fill(rng.pick(tpl.done), v),
      objectives: [{ type: 'kill', enemy: e.id, count: m, label: `Despejar la zona de ${e.name.toLowerCase()}` }, { type: 'collect', item, count: n, label: `Reunir ${def.name.toLowerCase()}` }],
      rewards: reward(1.4, undefined), minLevel: Math.max(1, level - 3), zoneHint: z.id, clue: fill(rng.pick(tpl.clue), v),
      endings: ENDINGS['honesto']!.map((x) => fillEnding(x, v)),
    }];
  };

  const outdoorNear = (maxDist: number) => around.filter((a) => a.dist <= maxDist).map((a) => placeOf(a.id)).filter((x): x is NonNullable<typeof x> => !!x && !isSettlement(x.place));

  const build = (kind: Kind): { name: string; desc: string; objectives: QuestObjective[]; hint: string; mult: number; turnIn?: string; items?: QuestDef['rewards']['items'] } | null => {
    if (kind === 'kill') {
      const c = outdoorNear(2);
      if (!c.length) return null;
      const target = rng.pick(c);
      const z = ctx.ensure(cellId(target.p.cx, target.p.cy));
      const grp = z?.encounters?.groups;
      if (!z || !grp?.length) return null;
      const e = getEnemy(rng.weighted(commonGroups(grp), (g) => g.weight).enemy);
      if (!e) return null;
      const n = rng.int(3, 5);
      const v = { enemy: e.name.toLowerCase(), zone: zoneNm(z), n };
      return { name: cap(fill(rng.pick(WG.quest.killName), v)), desc: fill(rng.pick(WG.quest.killDesc), v), hint: z.id, mult: 1,
        objectives: [{ type: 'kill', enemy: e.id, count: n, label: `Derrotar ${e.name.toLowerCase()}` }] };
    }
    if (kind === 'collect') {
      const c = outdoorNear(2);
      if (!c.length) return null;
      const target = rng.pick(c);
      const z = ctx.ensure(cellId(target.p.cx, target.p.cy));
      if (!z) return null;
      let item: string | undefined;
      const ore = (z.features ?? []).find((f) => f.kind === 'mineral' && f.ore === 'hierro');
      if (ore) item = ORES.get('hierro')?.item;
      if (!item) {
        const drops: string[] = [];
        for (const g of z.encounters?.groups ?? []) {
          const tid = getEnemy(g.enemy)?.lootTable;
          for (const en of (tid ? LOOT_TABLES.get(tid)?.entries : undefined) ?? []) {
            if ('item' in en && getItem(en.item)?.kind === 'material') drops.push(en.item);
          }
        }
        if (drops.length) item = rng.pick(drops);
      }
      const def = item ? getItem(item) : undefined;
      if (!item || !def) return null;
      const n = rng.int(3, 4);
      const v = { item: def.name.toLowerCase(), zone: zoneNm(z), n };
      return { name: cap(fill(rng.pick(WG.quest.collectName), v)), desc: fill(rng.pick(WG.quest.collectDesc), v), hint: z.id, mult: 1,
        objectives: [{ type: 'collect', item, count: n, label: `Reunir ${def.name.toLowerCase()}` }] };
    }
    if (kind === 'visit') {
      const special = around.filter((a) => a.dist <= 3).map((a) => placeOf(a.id)).filter((x): x is NonNullable<typeof x> => !!x && x.place !== 'wild' && !isSettlement(x.place));
      const pool = special.length ? special : outdoorNear(3);
      if (!pool.length) return null;
      const t = rng.pick(pool);
      const cell = ctx.ensure(cellId(t.p.cx, t.p.cy));
      const z = hasUnderground(t.place) ? ctx.ensure(subId(t.p.cx, t.p.cy)) : cell;
      if (!z || !cell) return null;
      const v = { zone: zoneNm(cell) };
      return { name: cap(fill(rng.pick(WG.quest.visitName), v)), desc: fill(rng.pick(WG.quest.visitDesc), v), hint: z.id, mult: 0.8,
        objectives: [{ type: 'visit', zone: z.id, label: `Llegar a ${zoneNm(z)}` }] };
    }
    if (kind === 'deliver') {
      const t = around.map((a) => placeOf(a.id)).find((x) => !!x && isSettlement(x.place));
      if (!t) return null;
      const z = ctx.ensure(cellId(t.p.cx, t.p.cy));
      const npc = z ? NPCS.get(`${z.id}:alcalde`) : undefined;
      if (!z || !npc) return null;
      const v = { npc: npc.name, zone: zoneNm(z) };
      return { name: cap(fill(rng.pick(WG.quest.deliverName), v)), desc: fill(rng.pick(WG.quest.deliverDesc), v), hint: z.id, mult: 0.8,
        objectives: [{ type: 'talk', npc: npc.id, label: `Hablar con ${npc.name}` }] };
    }
    if (kind === 'escort') {
      const dests = around.filter((a) => a.dist <= 4).map((a) => placeOf(a.id)).filter((x): x is NonNullable<typeof x> => !!x && isSettlement(x.place));
      if (!dests.length) return null;
      const t = rng.pick(dests);
      const z = ctx.ensure(cellId(t.p.cx, t.p.cy));
      const mayor = z ? NPCS.get(`${z.id}:alcalde`) : undefined;
      if (!z || !mayor) return null;
      const name = rng.pick(WG.firstNames);
      const v = { npc: name, zone: zoneNm(z) };
      return { name: cap(fill(rng.pick(WG.quest.escortName), v)), desc: fill(rng.pick(WG.quest.escortDesc), v), hint: z.id, mult: 1.25, turnIn: mayor.id,
        objectives: [{ type: 'escort', zone: z.id, name, look: escortLook(rng), label: `Escoltar a ${name} hasta ${zoneNm(z)}` }] };
    }
    // boss
    const t = around.filter((a) => a.dist <= 5).map((a) => placeOf(a.id)).find((x) => !!x && x.place === 'mazmorra');
    if (!t) return null;
    ctx.ensure(cellId(t.p.cx, t.p.cy));
    const z = ctx.ensure(subId(t.p.cx, t.p.cy));
    const boss = z?.bossSpawn ? getEnemy(z.bossSpawn.enemy) : undefined;
    if (!z || !boss) return null;
    const v = { enemy: boss.name, zone: zoneNm(z).replace(' · Interior', '') };
    return { name: cap(fill(rng.pick(WG.quest.bossName), v)), desc: fill(rng.pick(WG.quest.bossDesc), v), hint: z.id, mult: 3,
      objectives: [{ type: 'kill', enemy: boss.id, count: 1, label: `Derrotar a ${boss.name}` }], items: [{ item: 'pocion_curacion_mayor', qty: 1 }] };
  };

  let slot = 0;
  for (const kind of kinds) {
    if (slot >= ctx.count) break;
    if (kind === 'investigacion' || kind === 'rastro' || kind === 'recado') {
      const chain = buildChain(kind, slot + 1);
      if (!chain) continue;
      out.push(...chain);
      slot++;
      continue;
    }
    if (kind === 'rescate' || kind === 'riesgo') {
      const one = buildSingle(kind, slot + 1);
      if (!one) continue;
      out.push(...one);
      slot++;
      continue;
    }
    const b = build(kind);
    if (!b) continue;
    const i = slot + 1;
    const ev: Vars = { giver: giverName, zone: zoneNm(zone) };
    const endTpl = kind === 'kill' || kind === 'boss' ? ENDINGS['trofeo'] : kind === 'collect' ? ENDINGS['honesto'] : undefined;
    out.push({
      id: `gq:${zone.id}:${i}`, name: b.name, kind: 'secundaria', giver: ctx.giver, description: b.desc,
      completeText: rng.pick(WG.quest.complete), objectives: b.objectives,
      ...(b.turnIn ? { turnIn: b.turnIn } : {}),
      rewards: reward(b.mult, b.items ?? [{ item: 'pocion_curacion', qty: 1 + Math.floor(level / 4) }]),
      minLevel: Math.max(1, level - 3), zoneHint: b.hint,
      ...(endTpl ? { endings: endTpl.map((e) => fillEnding(e, ev)) } : {}),
    });
    slot++;
  }
  return out;
}

/** Aspecto de un PNJ protegido (determinista por el Rng dado). */
export function escortLook(rng: Rng): NpcLook {
  const cloth = rng.pick([['#6a5a8a', '#3a2f52'], ['#8a6a3a', '#523f22'], ['#4a7a6a', '#2a463c'], ['#8a4a4a', '#522a2a']] as const);
  return { cloth: cloth[0], clothDark: cloth[1], pants: '#2a2a3a', hair: rng.pick(['#3a2418', '#a8642c', '#c8c0c8', '#d8b050']), skin: rng.pick(['#d9a67a', '#c08a60', '#f0c8a0', '#8a5a3a']) };
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
