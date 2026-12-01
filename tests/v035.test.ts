import { describe, expect, it } from 'vitest';
import { DUNGEONS, ENEMIES, ORES, QUESTS, ZONES } from '@/data/registry';
import type { QuestDef, ZoneDef } from '@/data/schema';
import { dropsItem } from '@/game/quests/hunt';
import { enemyMatches, zoneWithEnemy, itemSourceZone } from '@/game/quests/guide';
import { CORE_CELLS, cellId, placeAt, isSettlement } from '@/game/world/procgen/plan';
import { activateGenWorld, assignQuests, emptyGen, ensureZone } from '@/game/world/procgen';

/** Enemigos que viven en una zona (grupos + jefe + guardias). */
function residents(z: ZoneDef): Set<string> {
  const s = new Set<string>((z.encounters?.groups ?? []).map((g) => g.enemy));
  if (z.bossSpawn) { s.add(z.bossSpawn.enemy); for (const g of z.bossSpawn.guards ?? []) s.add(g.enemy); }
  return s;
}

/** Lista de problemas de una misión respecto a la zona donde se cumple. */
function problems(q: QuestDef, z: ZoneDef | undefined): string[] {
  const out: string[] = [];
  for (const o of q.objectives) {
    if (o.type !== 'kill' && o.type !== 'collect') continue;
    if (!z) { out.push(`${q.id}: zona ${q.zoneHint} no existe`); continue; }
    const res = residents(z);
    if (o.type === 'kill') {
      if (![...res].some((id) => enemyMatches(o, id))) out.push(`${q.id}: ${o.enemy ?? o.family} no vive en ${z.id}`);
      else if (!(z.bossSpawn && enemyMatches(o, z.bossSpawn.enemy)) && z.encounters) {
        const tot = z.encounters.groups.reduce((a, g) => a + g.weight, 0);
        const w = z.encounters.groups.filter((g) => enemyMatches(o, g.enemy)).reduce((a, g) => a + g.weight, 0);
        if (w / tot < 0.1) out.push(`${q.id}: ${o.enemy ?? o.family} pesa ${(w / tot).toFixed(2)} en ${z.id}`);
      }
    } else {
      const ore = ORES.get('hierro');
      const byOre = ore?.item === o.item && (z.features ?? []).some((f) => f.kind === 'mineral' && f.ore === ore.id);
      const byDrop = [...res].some((id) => { const d = ENEMIES.get(id); return !!d && dropsItem(d, o.item); });
      if (!byOre && !byDrop) out.push(`${q.id}: nadie suelta ${o.item} en ${z.id}`);
    }
  }
  return out;
}

describe('v0.35 auditoría de misiones: el objetivo existe en su zona', () => {
  it('misiones fijas: algún enemigo/fuente existe en alguna zona', () => {
    const bad: string[] = [];
    for (const q of QUESTS.values()) {
      for (const o of q.objectives) {
        if (o.type === 'kill') {
          const bossZone = [...DUNGEONS.values()].some((d) => enemyMatches(o, d.boss.enemy));
          if (!zoneWithEnemy((id) => enemyMatches(o, id)) && !bossZone && !(q.zoneHint)) bad.push(`${q.id}: ${o.enemy ?? o.family}`);
        } else if (o.type === 'collect') {
          if (!itemSourceZone(o.item)) bad.push(`${q.id}: ${o.item}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('misiones generadas: el objetivo vive en la zona objetivo (varias semillas)', () => {
    const bad: string[] = [];
    let n = 0;
    for (const seed of [1, 7, 42, 1234, 99999, 5, 77, 2024]) {
      for (const lvl of [1, 6, 14]) {
        activateGenWorld(seed, emptyGen());
        const R = 4;
        for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
          if (CORE_CELLS.some((c) => c.cx === x && c.cy === y)) continue;
          const id = cellId(x, y);
          const place = placeAt(seed, x, y);
          if (!isSettlement(place) && place !== 'campamento') continue;
          for (const q of assignQuests(id, lvl)) {
            n++;
            bad.push(...problems(q, q.zoneHint ? ensureZone(q.zoneHint, lvl) : undefined).map((s) => `${seed}/${lvl} ${s}`));
          }
        }
      }
    }
    expect(n).toBeGreaterThan(50);
    expect([...new Set(bad)]).toEqual([]);
  }, 120000);
});

describe('v0.35 fijas: peso razonable en la zona donde se cumple', () => {
  it('cada objetivo de kill/collect pesa >= 10 % en su zona fija', () => {
    const bad: string[] = [];
    for (const q of QUESTS.values()) for (const o of q.objectives) {
      if (o.type !== 'kill' && o.type !== 'collect') continue;
      const match = (id: string) => (o.type === 'kill' ? enemyMatches(o, id) : (() => { const d = ENEMIES.get(id); return !!d && dropsItem(d, o.item); })());
      const zid = zoneWithEnemy(match);
      const z = zid ? ZONES.get(zid) : undefined;
      if (!z?.encounters) continue; // mazmorras: pisos con varias tablas
      const tot = z.encounters.groups.reduce((a, g) => a + g.weight, 0);
      const w = z.encounters.groups.filter((g) => match(g.enemy)).reduce((a, g) => a + g.weight, 0);
      if (w / tot < 0.1) bad.push(`${q.id}: ${w}/${tot} en ${z.id}`);
    }
    expect(bad).toEqual([]);
  });
});

// ---------------------------------------------------------------- lógica pura
import {
  ABSENCE_TURNS, ACTIVE_CAP, EMPTY_PLAN, HUNT_ALIVE_MIN, HUNT_GUARANTEE, HUNT_TICK, areaScale, encounterRates, entryPlan, groupsWithHunt, huntLacking,
  huntPlan, huntStatus, huntTickDue, isGoalZone, type Want,
} from '@/game/quests/hunt';

const want = (enemies: string[], zone: string, remaining: number, item?: string): Want => ({ quest: 'q', zone, enemies: new Set(enemies), remaining, ...(item ? { item } : {}) });
const GROUPS = [{ enemy: 'lobo', weight: 4 }, { enemy: 'goblin', weight: 3 }];

describe('v0.35 caza: plan, inyección y ritmos', () => {
  it('isGoalZone: misma zona, subzona sí, casas no', () => {
    expect(isGoalZone('w_1_1', 'w_1_1')).toBe(true);
    expect(isGoalZone('w_1_1', 'w_1_1.d')).toBe(true);
    expect(isGoalZone('w_1_1', 'w_1_1.h2')).toBe(false);
    expect(isGoalZone('w_1_1', 'w_2_1')).toBe(false);
    expect(isGoalZone('w_1_1.d', 'w_1_1')).toBe(false);
  });
  it('inyecta un grupo sintético si el buscado no vive en la zona', () => {
    const plan = huntPlan([want(['esqueleto'], 'z', 3)], 'z', GROUPS, 3);
    expect(plan.targets).toEqual([{ enemy: 'esqueleto', remaining: 3, inGroups: false }]);
    const gs = groupsWithHunt(GROUPS, plan);
    expect(gs.length).toBe(3);
    expect(gs[2]!.enemy).toBe('esqueleto');
  });
  it('no inyecta si ya vive allí y no cuenta misiones de otras zonas ni jefes', () => {
    const plan = huntPlan([want(['lobo'], 'z', 2), want(['goblin'], 'otra', 2), want(['rey_goblin'], 'z', 1)], 'z', GROUPS, 3);
    expect(plan.targets).toEqual([{ enemy: 'lobo', remaining: 2, inGroups: true }]);
    expect(groupsWithHunt(GROUPS, plan).length).toBe(2);
  });
  it('collect: elige a quien suelta el objeto y reserva más bajas', () => {
    const plan = huntPlan([want(['esqueleto', 'zombi'], 'z', 3, 'polvo_hueso')], 'z', GROUPS, 3);
    expect(plan.remaining).toBe(5);
    expect(plan.match.has('zombi')).toBe(true);
  });
  it('garantía al entrar y topes', () => {
    const plan = huntPlan([want(['lobo'], 'z', 9)], 'z', GROUPS, 3);
    expect(entryPlan({ initial: 0, maxActive: 8, absent: null, plan }).guaranteed).toBe(HUNT_GUARANTEE);
    expect(entryPlan({ initial: 0, maxActive: 8, absent: null, plan: huntPlan([want(['lobo'], 'z', 2)], 'z', GROUPS, 3) }).guaranteed).toBe(2);
    expect(entryPlan({ initial: 3, maxActive: 8, absent: null, plan: EMPTY_PLAN }).guaranteed).toBe(0);
  });
  it('reaparición por ausencia: más grupos cuanto más tiempo, con tope', () => {
    const base = { initial: 3, maxActive: 10, plan: EMPTY_PLAN };
    expect(entryPlan({ ...base, absent: 0 }).regular).toBe(3);
    expect(entryPlan({ ...base, absent: ABSENCE_TURNS * 2 }).regular).toBe(5);
    expect(entryPlan({ ...base, absent: 99999 }).regular).toBe(6);
    expect(entryPlan({ ...base, absent: null }).regular).toBe(3);
  });
  it('ritmos: sin objetivos no cambian; con objetivos faltantes suben; tope de rendimiento', () => {
    const enc = { initial: 4, perStepChance: 0.04, maxActive: 8 };
    const plan = huntPlan([want(['lobo'], 'z', 5)], 'z', GROUPS, 3);
    expect(encounterRates(enc, 1200)).toEqual(enc);
    expect(encounterRates(enc, 1200, { plan: EMPTY_PLAN, alive: 0 })).toEqual(enc);
    const lack = encounterRates(enc, 1200, { plan, alive: 0 });
    expect(lack.perStepChance).toBeCloseTo(0.12, 5);
    expect(lack.maxActive).toBe(10);
    expect(encounterRates(enc, 1200, { plan, alive: HUNT_ALIVE_MIN })).toEqual(enc);
    const huge = encounterRates({ initial: 6, perStepChance: 0.035, maxActive: 22 }, 200 * 190, { plan, alive: 0 });
    expect(huge.maxActive).toBeLessThanOrEqual(ACTIVE_CAP + 2);
    expect(huge.initial).toBeLessThanOrEqual(12);
    expect(areaScale(100)).toBe(1);
    expect(areaScale(AREA_BASE_X4)).toBeCloseTo(2, 5);
    expect(encounterRates(enc, AREA_BASE_X4).maxActive).toBe(16);
  });
  it('lacking, tick y pista', () => {
    const plan = huntPlan([want(['lobo'], 'z', 5)], 'z', GROUPS, 3);
    expect(huntLacking(plan, 0)).toBe(true);
    expect(huntLacking(plan, 3)).toBe(false);
    expect(huntLacking(EMPTY_PLAN, 0)).toBe(false);
    expect(huntTickDue(HUNT_TICK - 1)).toBe(false);
    expect(huntTickDue(HUNT_TICK)).toBe(true);
    expect(huntStatus(plan, 0)).toContain('quedan 5');
    expect(huntStatus(plan, 2)).toBeNull();
  });
});
const AREA_BASE_X4 = 6400;

// ---------------------------------------------------------------- integración con Game
import { Game } from '@/game/game';
import { registerGenerated } from '@/data/registry';
import * as Quests from '@/game/quests/quests';
import { testState } from './helpers';

function huntGame(enemy: string, zone: string, count = 6) {
  const q: QuestDef = {
    id: `t35:${enemy}:${zone}`, name: 'Prueba caza', kind: 'secundaria', giver: 'alcalde', description: '',
    objectives: [{ type: 'kill', enemy, count, label: 'cazar' }], rewards: { xp: 1, gold: 1 }, zoneHint: zone,
  };
  const st = testState('guerrero', 3);
  const g = new Game(st);
  g.petControl = 'auto';
  registerGenerated({ quests: [q] });
  Quests.accept(st, q.id);
  return { g, q };
}

describe('v0.35 Game: objetivos garantizados y reaparición', () => {
  it('al entrar hay objetivos aunque no vivan en la zona (inyección)', () => {
    const { g } = huntGame('esqueleto', 'bosque_sombrio');
    expect(getZoneDefIds('bosque_sombrio')).not.toContain('esqueleto');
    g.enterZone('bosque_sombrio', null);
    expect(g.huntAlive()).toBeGreaterThanOrEqual(HUNT_GUARANTEE);
    expect(g.huntInfo().remaining).toBeGreaterThan(0);
  });
  it('un enemigo de la zona también se garantiza aunque initial sea 0', () => {
    const { g } = huntGame('lobo', 'bosque_sombrio');
    const enc = g.zone.def.encounters ?? ZONES.get('bosque_sombrio')!.encounters!;
    const save = enc.initial;
    enc.initial = 0;
    try {
      g.enterZone('bosque_sombrio', null);
      expect(g.enemies.filter((e) => e.def.id === 'lobo').length).toBeGreaterThanOrEqual(HUNT_GUARANTEE);
    } finally { enc.initial = save; }
  });
  it('sin misión no hay objetivos extra; al matarlos se reponen por tiempo', () => {
    const { g } = huntGame('esqueleto', 'bosque_sombrio', 20);
    g.enterZone('bosque_sombrio', null);
    g.enemies = g.enemies.filter((e) => e.def.id !== 'esqueleto');
    expect(g.huntAlive()).toBe(0);
    for (let i = 0; i < 60 && g.huntAlive() < HUNT_ALIVE_MIN; i++) { g.state.turn += 1; (g as unknown as { maybeSpawnEncounter(): void }).maybeSpawnEncounter(); }
    expect(g.huntAlive()).toBeGreaterThanOrEqual(1);
  });
  it('salir y volver repuebla con objetivos y guarda la ausencia', () => {
    const { g } = huntGame('esqueleto', 'bosque_sombrio');
    g.enterZone('bosque_sombrio', null);
    g.enemies = [];
    g.state.turn += 300;
    g.enterZone('bosque_sombrio', null);
    expect(g.state.world.left!['bosque_sombrio']).toBeDefined();
    expect(g.huntAlive()).toBeGreaterThanOrEqual(HUNT_GUARANTEE);
    expect(g.enemies.length).toBeGreaterThan(HUNT_GUARANTEE);
  });
  it('sin misión activa no se inyecta nada', () => {
    const g = new Game(testState('guerrero', 3));
    g.enterZone('bosque_sombrio', null);
    expect(g.huntAlive()).toBe(0);
    expect(g.enemies.some((e) => e.def.id === 'esqueleto')).toBe(false);
  });
});
function getZoneDefIds(id: string): string[] { return (ZONES.get(id)?.encounters?.groups ?? []).map((g) => g.enemy); }
