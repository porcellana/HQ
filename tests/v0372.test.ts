/** v0.37.3 · tablón del gremio (aceptar/entregar/renovar), rangos y Acto II. */
import { beforeEach, describe, expect, it } from 'vitest';
import { ENEMIES, ITEMS, NPCS, QUESTS, getEnemy, getZoneDef } from '@/data/registry';
import { BOARD_PERIOD, GUILD_RANKS } from '@/data/worldgen/gremio';
import { Game } from '@/game/game';
import { guildStatus, makeBoard, periodOf, rankOfLevel, rankOfRep } from '@/game/guild/board';
import { createItem } from '@/game/items/items';
import { addItem } from '@/game/items/inventory';
import * as Quests from '@/game/quests/quests';
import { Rng } from '@/engine/rng';
import { activateGenWorld, emptyGen, ensureZone, refreshBoard } from '@/game/world/procgen';
import { testState } from './helpers';

/** Cumple todos los objetivos de una misión (sin jugarla). */
function fulfil(g: Game, id: string): void {
  const q = QUESTS.get(id)!;
  const s = g.state;
  for (const o of q.objectives) {
    if (o.type === 'kill') for (let i = 0; i < o.count; i++) Quests.onKill(s, o.enemy ? getEnemy(o.enemy)! : [...ENEMIES.values()].find((e) => e.family === o.family)!);
    else if (o.type === 'visit') Quests.onVisit(s, o.zone);
    else if (o.type === 'talk') Quests.onTalk(s, o.npc);
    else if (o.type === 'collect') addItem(s.player, createItem(o.item, 'comun', new Rng(1), { qty: o.count }));
    else if (o.type === 'escort') Quests.onEscortArrive(s, o.zone);
  }
}

describe('rangos del gremio', () => {
  it('rango por reputación y por nivel crecen sin saltos raros', () => {
    expect(rankOfRep(0)).toBe(0);
    expect(rankOfRep(GUILD_RANKS[3]!.rep)).toBe(3);
    expect(rankOfRep(10_000)).toBe(5);
    expect(rankOfLevel(1)).toBe(0);
    expect(rankOfLevel(20)).toBe(5);
    expect(guildStatus(50).letter).toBe('C');
    for (let i = 1; i < GUILD_RANKS.length; i++) expect(GUILD_RANKS[i]!.rep).toBeGreaterThan(GUILD_RANKS[i - 1]!.rep);
  });
});

describe('tablón del gremio', () => {
  beforeEach(() => activateGenWorld(77, emptyGen()));

  it('hay contratos para cada nivel 1-20 (con rango máximo) y escalan con el nivel', () => {
    const lines: string[] = [];
    let prevGold = 0;
    for (let L = 1; L <= 20; L++) {
      const q = makeBoard({ seed: 77, zone: { id: 'puerto_ceniza', name: 'Puerto Ceniza' }, giver: 'tablon_ceniza', place: 'ciudad', level: L, period: 1, repRank: 5, ensure: (id) => ensureZone(id, L) });
      lines.push(`nv ${String(L).padStart(2)}: ${q.length} contratos · ${q.map((x) => x.name.slice(0, 3)).join(' ')}`);
      expect(q.length, `contratos nv ${L}`).toBeGreaterThanOrEqual(3);
      expect(new Set(q.map((x) => x.id)).size).toBe(q.length);
      for (const x of q) {
        expect(x.board).toBeTruthy();
        expect(x.giver).toBe('tablon_ceniza');
        expect(Quests.validateQuest(x, (i) => ITEMS.has(i))).toEqual([]);
        if (x.zoneHint) expect(x.zoneHint.length).toBeGreaterThan(0);
      }
      const gold = Math.max(...q.map((x) => x.rewards.gold));
      if (L % 5 === 0) { expect(gold).toBeGreaterThan(prevGold); prevGold = gold; }
    }
    console.log(lines.join('\n'));
  });

  it('es determinista y respeta el rango del gremio', () => {
    const mk = (rank: number) => makeBoard({ seed: 5, zone: { id: 'puerto_ceniza', name: 'P' }, giver: 'tablon_ceniza', place: 'ciudad', level: 14, period: 2, repRank: rank, ensure: (id) => ensureZone(id, 14) });
    expect(mk(5).map((q) => q.id + q.name)).toEqual(mk(5).map((q) => q.id + q.name));
    for (const q of mk(1)) expect(q.board!.rank).toBeLessThanOrEqual(1);
    expect(Math.max(...mk(5).map((q) => q.board!.rank))).toBeGreaterThanOrEqual(2);
  });

  it('aceptar, cumplir, entregar: da oro, XP y reputación; sube de rango con premio', () => {
    const g = new Game(testState('guerrero', 77));
    g.state.player.level = 6;
    g.state.turn = BOARD_PERIOD * 2 + 5;
    const npc = NPCS.get('tablon_ceniza')!;
    g.greeting(npc);
    const offers = Quests.questsForNpc(g.state, 'tablon_ceniza').filter((x) => x.quest.board);
    expect(offers.length).toBeGreaterThanOrEqual(3);
    // Entrega todos los que no sean escolta.
    let done = 0;
    for (const { quest } of offers) {
      if (quest.objectives.some((o) => o.type === 'escort')) continue;
      expect(g.acceptQuest(quest.id)).toBeNull();
      fulfil(g, quest.id);
      const gold = g.state.player.gold;
      expect(g.turnInQuest(quest.id, quest.turnIn ?? quest.giver)).toBeNull();
      expect(g.state.player.gold).toBeGreaterThan(gold);
      done++;
    }
    expect(done).toBeGreaterThanOrEqual(2);
    expect(Number(g.state.flags['gremio:rep'])).toBeGreaterThan(0);
    // Premio de ascenso.
    g.state.flags['gremio:rep'] = GUILD_RANKS[1]!.rep - 1;
    const before = g.state.player.gold;
    const extra = offers.find((o) => !o.quest.objectives.some((x) => x.type === 'escort') && Quests.questStatus(g.state, o.quest.id) === 'disponible');
    if (extra) {
      g.acceptQuest(extra.quest.id); fulfil(g, extra.quest.id); g.turnInQuest(extra.quest.id, extra.quest.giver);
      expect(g.guildStatus().rank).toBeGreaterThanOrEqual(1);
      expect(g.state.player.gold).toBeGreaterThan(before);
    }
  });

  it('se renueva con el tiempo: la tanda vieja deja de ofrecerse y llega otra', () => {
    const g = new Game(testState('guerrero', 77));
    g.state.player.level = 8;
    g.state.turn = BOARD_PERIOD * 3 + 1;
    const npc = NPCS.get('tablon_ceniza')!;
    g.greeting(npc);
    const first = Quests.questsForNpc(g.state, 'tablon_ceniza').map((x) => x.quest.id);
    expect(first.length).toBeGreaterThan(0);
    const keep = first[0]!;
    g.acceptQuest(keep);
    g.state.turn += BOARD_PERIOD;
    expect(periodOf(g.state.turn)).toBe(4);
    g.greeting(npc);
    const second = Quests.questsForNpc(g.state, 'tablon_ceniza').map((x) => x.quest.id);
    expect(second).toContain(keep); // la aceptada sigue en curso
    const offered = second.filter((id) => id !== keep);
    expect(offered.length).toBeGreaterThan(0);
    for (const id of first.slice(1)) expect(offered).not.toContain(id);
    for (const id of offered) expect(id).toContain(':4:');
  });

  it('refreshBoard no duplica la tanda y también existe en asentamientos generados', () => {
    const gen = emptyGen();
    activateGenWorld(77, gen);
    const a = refreshBoard('puerto_ceniza', 'tablon_ceniza', 5, 700, 0, () => false);
    const b = refreshBoard('puerto_ceniza', 'tablon_ceniza', 5, 700, 0, () => false);
    expect(a.length).toBeGreaterThan(0);
    expect(b).toEqual([]);
    expect(Object.keys(gen.quests).filter((k) => k.startsWith('gb:'))).toHaveLength(a.length);
  });
});

describe('Acto II · el Abismo nunca duerme del todo', () => {
  const A2 = ['a2_1_vacila', 'a2_2_sombras', 'a2_3_heraldo', 'a2_4_mapa', 'a2_5_corazon'];
  it('5 misiones principales encadenadas, tras la victoria, de nivel 9-20', () => {
    A2.forEach((id, i) => {
      const q = QUESTS.get(id)!;
      expect(q.kind).toBe('principal');
      expect(Quests.validateQuest(q, (x) => ITEMS.has(x))).toEqual([]);
      if (i > 0) expect(q.requires).toContain(A2[i - 1]);
    });
    expect(QUESTS.get(A2[0]!)!.requiresFlag).toBe('victoria');
    expect(QUESTS.get(A2[0]!)!.minLevel).toBeGreaterThanOrEqual(9);
    expect(QUESTS.get(A2[4]!)!.minLevel).toBeGreaterThanOrEqual(17);
  });

  it('las mazmorras del Acto II existen, tienen jefe y sus entradas están en el mapa', () => {
    for (const [id, boss, zone, digit] of [['grieta_abismo', 'heraldo_abismo', 'puerto_ceniza', '9'], ['corazon_abismo', 'corazon_abismo', 'paso_gris', '6']] as const) {
      const z = getZoneDef(zone)!;
      expect(z.exits![digit]!.to).toBe(id);
      expect(z.map.some((r) => r.includes(digit))).toBe(true);
      expect(getEnemy(boss)!.boss).toBe(true);
    }
    expect(getEnemy('corazon_abismo')!.level).toBe(20);
    expect((getEnemy('heraldo_abismo')!.phases ?? []).length).toBeGreaterThanOrEqual(2);
  });

  it('la cadena se completa con banderas y recompensas, y no se abre antes de la victoria', () => {
    const g = new Game(testState('guerrero', 77));
    const s = g.state;
    s.player.level = 20;
    expect(Quests.questStatus(s, A2[0]!)).toBe('bloqueada');
    s.flags['victoria'] = true;
    expect(Quests.questStatus(s, A2[0]!)).toBe('disponible');
    for (const id of A2) {
      expect(g.acceptQuest(id), id).toBeNull();
      fulfil(g, id);
      const q = QUESTS.get(id)!;
      expect(g.turnInQuest(id, q.turnIn ?? q.giver, q.endings?.[0]?.id), id).toBeNull();
    }
    expect(s.flags['acto2_grieta']).toBe(true);
    expect(s.flags['acto2_corazon']).toBe(true);
    expect(s.flags['acto2_fin']).toBe(true);
    expect(s.player.inventory.some((i) => i.id === 'cetro_nyx')).toBe(true);
    expect(s.flags['a2_gloria']).toBe(true);
  });
});
