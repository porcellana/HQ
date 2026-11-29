import { describe, it, expect } from 'vitest';
import { captureOdds, rollCapture, lowChanceReason, captureTip } from '@/game/pets/capture';
import * as Pets from '@/game/pets/pets';
import { Rng } from '@/engine/rng';

type R = 'comun' | 'raro' | 'epico';
const od = (rarity: R, hpRatio: number, extra: Partial<Parameters<typeof captureOdds>[0]> = {}) => captureOdds({ rarity, hpRatio, level: 3, playerLevel: 3, ...extra });
const sim = (chance: number, n = 6000): number => {
  const rng = new Rng(12345);
  let ok = 0;
  for (let i = 0; i < n; i++) if (rollCapture(chance, rng).success) ok++;
  return ok / n;
};

describe('v0.26 captura: probabilidad', () => {
  it('con PV < 20 % la probabilidad es alta (simulada)', () => {
    for (const hp of [0.05, 0.1, 0.19]) {
      expect(sim(od('comun', hp).chance)).toBeGreaterThan(0.75);
      expect(sim(od('raro', hp).chance)).toBeGreaterThan(0.5);
      expect(sim(od('epico', hp).chance)).toBeGreaterThan(0.35);
    }
  });
  it('sube de forma monótona al bajar los PV y baja con la rareza', () => {
    for (const r of ['comun', 'raro', 'epico'] as R[]) {
      let prev = 0;
      for (const hp of [1, 0.8, 0.6, 0.4, 0.2, 0.05]) { const c = od(r, hp).chance; expect(c).toBeGreaterThanOrEqual(prev); prev = c; }
    }
    expect(od('comun', 0.5).chance).toBeGreaterThan(od('raro', 0.5).chance);
    expect(od('raro', 0.5).chance).toBeGreaterThan(od('epico', 0.5).chance);
  });
  it('lo simulado coincide con lo mostrado (±2 %)', () => {
    for (const hp of [0.1, 0.5, 1]) { const c = od('raro', hp).chance; expect(Math.abs(sim(c, 20000) - c)).toBeLessThan(0.02); }
  });
  it('nivel, estados y runa influyen; nivel muy superior limita', () => {
    expect(od('comun', 0.3, { level: 8 }).chance).toBeLessThan(od('comun', 0.3).chance);
    expect(od('comun', 0.3, { level: 8 }).chance).toBeGreaterThan(od('comun', 0.3).chance - 0.31);
    expect(od('comun', 0.5, { statuses: ['aturdido'] }).chance).toBeGreaterThan(od('comun', 0.5).chance);
    expect(od('comun', 0.5, { runeBonus: 0.1 }).chance).toBeCloseTo(od('comun', 0.5).chance + 0.1, 6);
    const h = od('comun', 0.02, { level: 20 });
    expect(h.hopeless).toBe(true);
    expect(h.chance).toBeLessThanOrEqual(0.12);
  });
  it('el desglose suma exactamente la probabilidad', () => {
    for (const hp of [0.05, 0.4, 0.9]) {
      const o = od('raro', hp, { level: 6, statuses: ['veneno'], alert: 'patrulla', runeBonus: 0.05 });
      const sum = o.base + o.parts.reduce((a, p) => a + p.delta, 0);
      expect(o.chance).toBeCloseTo(Math.max(0.03, Math.min(0.95, sum)), 6);
    }
  });
  it('mínimo por PV muy bajos aparece en el desglose', () => {
    const o = od('epico', 0.2, { level: 10 });
    expect(o.chance).toBeGreaterThanOrEqual(Pets.LOW_HP_FLOOR.epico);
    expect(o.parts.some((p) => p.label.includes('mínimo'))).toBe(true);
  });
  it('mensajes: motivo de probabilidad baja y consejo tras fallar', () => {
    expect(lowChanceReason(od('comun', 1), 1)).toContain('PV');
    expect(lowChanceReason(od('comun', 0.1), 0.1)).toBeNull();
    expect(lowChanceReason(od('comun', 0.3, { level: 20 }), 0.3)).toContain('nivel muy superior');
    expect(captureTip(0.62, 1)).toContain('Probabilidad era 62 %');
  });
});

// ------------------------------------------------------------------ misiones de caza
import { ENEMIES, LOOT_TABLES, QUESTS } from '@/data/registry';
import { activeWants, biasedWeight, dropsItem, huntBias, questDropRolls, HUNT_TARGET_MULT, HUNT_NEIGHBOR_MULT, PITY_AFTER, QUEST_DROP_CHANCE } from '@/game/quests/hunt';
import * as Quests from '@/game/quests/quests';
import { activateGenWorld, assignQuests, emptyGen } from '@/game/world/procgen';
import { CORE_CELLS, cellId, isSettlement, placeAt, plannedNeighbors } from '@/game/world/procgen/plan';
import { testState } from './helpers';

function dropperAndItem(): { enemy: string; item: string } {
  for (const e of ENEMIES.values()) {
    const t = e.lootTable ? LOOT_TABLES.get(e.lootTable) : undefined;
    const en = t?.entries.find((x) => 'item' in x);
    if (en && 'item' in en) return { enemy: e.id, item: en.item };
  }
  throw new Error('sin drops');
}

describe('v0.26 misiones de caza', () => {
  it('peso de spawn: ×4 en la zona objetivo, ×2 en vecinas, 1 lejos', () => {
    const wants = [{ quest: 'q', zone: 'w_1_1', enemies: new Set(['lobo']) }];
    const nb = (id: string) => (id === 'w_1_1' ? ['w_2_1'] : []);
    expect(huntBias(wants, 'w_1_1', nb).get('lobo')).toBe(HUNT_TARGET_MULT);
    expect(huntBias(wants, 'w_1_1.d', nb).get('lobo')).toBe(HUNT_TARGET_MULT);
    expect(huntBias(wants, 'w_2_1', nb).get('lobo')).toBe(HUNT_NEIGHBOR_MULT);
    expect(huntBias(wants, 'w_5_5', nb).size).toBe(0);
    const m = huntBias(wants, 'w_1_1', nb);
    expect(biasedWeight(10, 'lobo', m)).toBe(40);
    expect(biasedWeight(10, 'rata', m)).toBe(10);
  });

  it('el sesgo hace que los buscados salgan mucho más (simulado)', () => {
    const rng = new Rng(3);
    const groups = [{ enemy: 'a', weight: 10 }, { enemy: 'b', weight: 10 }, { enemy: 'c', weight: 10 }];
    const bias = new Map([['a', HUNT_TARGET_MULT]]);
    let a = 0;
    for (let i = 0; i < 3000; i++) if (rng.weighted(groups, (g) => biasedWeight(g.weight, g.enemy, bias)).enemy === 'a') a++;
    expect(a / 3000).toBeGreaterThan(0.6);
  });

  it('drop de misión: ≥ 40 % por baja y pity seguro', () => {
    const { enemy, item } = dropperAndItem();
    const wants = [{ quest: 'q', zone: 'z', enemies: new Set([enemy]), item }];
    const rng = new Rng(9);
    const pity: Record<string, number> = {};
    let got = 0, dry = 0, maxDry = 0;
    const N = 4000;
    for (let i = 0; i < N; i++) {
      const r = questDropRolls(wants, { id: enemy }, new Set(), pity, rng)[0]!;
      if (r.give) { got++; maxDry = Math.max(maxDry, dry); dry = 0; } else dry++;
    }
    expect(got / N).toBeGreaterThanOrEqual(QUEST_DROP_CHANCE);
    expect(maxDry).toBeLessThanOrEqual(PITY_AFTER);
    // Si el botín normal ya lo dio, no se duplica y el contador se reinicia.
    expect(questDropRolls(wants, { id: enemy }, new Set([item]), pity, rng)).toEqual([]);
    expect(pity[item]).toBe(0);
    // Otro enemigo no cuenta.
    expect(questDropRolls(wants, { id: 'otro' }, new Set(), pity, rng)).toEqual([]);
  });

  it('activeWants lee kill/collect pendientes de misiones activas', () => {
    const { enemy, item } = dropperAndItem();
    const q = { id: 'tq_hunt', name: 'x', kind: 'secundaria', giver: 'g', description: '', completeText: '', objectives: [{ type: 'collect', item, count: 3, label: 'c' }, { type: 'kill', enemy, count: 2, label: 'k' }], rewards: { xp: 1, gold: 1 }, zoneHint: 'w_1_1' } as never;
    (QUESTS as Map<string, unknown>).set('tq_hunt', q);
    try {
      const s = testState('guerrero', 1);
      s.quests['tq_hunt'] = { status: 'activa', progress: [0, 0], completions: 0 };
      const w = activeWants(s, () => null);
      expect(w.length).toBe(2);
      expect(w.every((x) => x.zone === 'w_1_1' && x.enemies.has(enemy))).toBe(true);
      expect(w.some((x) => x.item === item)).toBe(true);
      expect(dropsItem(ENEMIES.get(enemy)!, item)).toBe(true);
    } finally { (QUESTS as Map<string, unknown>).delete('tq_hunt'); }
  });

  it('misiones generadas: el enemigo/objeto pedido aparece en la zona objetivo y las cantidades son 3-6', () => {
    let checked = 0;
    for (const seed of [77, 5, 321, 42]) {
      const gen = emptyGen();
      activateGenWorld(seed, gen);
      const towns: string[] = [];
      for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (!CORE_CELLS.some((c) => c.cx === x && c.cy === y) && isSettlement(placeAt(seed, x, y))) towns.push(cellId(x, y));
      for (const id of towns.slice(0, 6)) {
        for (const q of assignQuests(id, 6)) {
          const target = q.zoneHint ? gen.zones[q.zoneHint] : undefined;
          if (!target) continue;
          const ids = new Set([...(target.encounters?.groups ?? []).map((g) => g.enemy), ...(target.bossSpawn ? [target.bossSpawn.enemy] : [])]);
          for (const o of q.objectives) {
            if (o.type === 'kill' && o.enemy && q.objectives.length === 1 && !q.chain && !ENEMIES.get(o.enemy)?.boss) {
              expect(ids.has(o.enemy), `${q.id} ${o.enemy}`).toBe(true);
              expect(o.count).toBeGreaterThanOrEqual(3);
              expect(o.count).toBeLessThanOrEqual(6);
              checked++;
            }
            if (o.type === 'collect' && !q.chain) {
              const ore = (target.features ?? []).some((f) => f.kind === 'mineral');
              const drop = [...ids].some((e) => ENEMIES.get(e) && dropsItem(ENEMIES.get(e)!, o.item));
              expect(ore || drop, `${q.id} ${o.item} no se consigue en ${target.id}`).toBe(true);
              expect(o.count).toBeGreaterThanOrEqual(3);
              expect(o.count).toBeLessThanOrEqual(6);
              checked++;
            }
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
    void Quests; void plannedNeighbors;
  });
});
