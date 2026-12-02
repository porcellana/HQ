/** v0.37.5 · encuentros con sentido: grupos mixtos, campamentos, élites, minijefes, hora, clima y herida. */
import { describe, expect, it } from 'vitest';
import { AFFIX_IDS, MINIBOSS_NAMES, TIERS } from '@/data/encounters/afijos';
import { BIOME_LIST, ENEMIES, getEnemy } from '@/data/registry';
import { Rng } from '@/engine/rng';
import { MAX_GROUP, applyTier, encounterPlan, maxSizeFor, planGroup, roleOf, type PlanCtx } from '@/game/encounters/plan';
import { groupsFor } from '@/game/world/procgen/generate';
import { Game } from '@/game/game';
import { activateGenWorld, emptyGen, ensureZone } from '@/game/world/procgen';
import { testState } from './helpers';

const ctxFor = (biome: string, level: number, over: Partial<PlanCtx> = {}): PlanCtx => {
  const b = BIOME_LIST.find((x) => x.id === biome)!;
  return { pool: groupsFor(b.enemies, level), getDef: getEnemy, level, night: 0, hpFrac: 1, ...over };
};

describe('encuentros: generación', () => {
  it('muchas semillas × biomas × niveles × horas: grupos válidos, acotados y coherentes', () => {
    const kinds = new Set<string>();
    let n = 0;
    for (const b of BIOME_LIST) for (let L = 1; L <= 20; L += 1) for (const night of [0, 0.9]) for (let s = 0; s < 12; s++) {
      const rng = new Rng(s * 7919 + L);
      const c = ctxFor(b.id, L, { night, respawn: s % 2 === 0 });
      const g = planGroup(c, rng);
      expect(g, `${b.id} nv${L}`).not.toBeNull();
      n++;
      kinds.add(g!.kind);
      expect(g!.members.length).toBeGreaterThanOrEqual(1);
      expect(g!.members.length).toBeLessThanOrEqual(MAX_GROUP);
      expect(g!.members.length).toBeLessThanOrEqual(Math.max(maxSizeFor(L), 3));
      for (const m of g!.members) {
        expect(c.pool.some((p) => p.enemy === m.enemy), `${m.enemy} fuera del bioma ${b.id}`).toBe(true);
        expect(getEnemy(m.enemy)).toBeTruthy();
        if (L < 3) { expect(m.tier).toBeUndefined(); expect(m.affix).toBeUndefined(); }
        if (m.tier === 'minijefe') expect(Object.values(MINIBOSS_NAMES).flat()).toContain(m.name);
      }
      expect(g!.threat).toBeGreaterThan(0);
      if (L < 5) expect(g!.kind).not.toBe('minijefe');
      if (g!.kind === 'ronda') expect(night).toBeGreaterThan(0.5);
      if (g!.kind === 'emboscada') expect(c.respawn).toBe(true);
    }
    expect(n).toBeGreaterThan(1000);
    for (const k of ['manada', 'patrulla', 'campamento', 'guarida', 'horda', 'elite', 'minijefe', 'ronda', 'emboscada']) expect(kinds, k).toContain(k);
  });

  it('hay variedad: grupos mixtos por rol, no sólo «N iguales»', () => {
    let mixed = 0, total = 0;
    for (let s = 0; s < 300; s++) {
      const g = planGroup(ctxFor('montana', 10, { respawn: true }), new Rng(s))!;
      total++;
      if (new Set(g.members.map((m) => m.role)).size >= 2 && new Set(g.members.map((m) => m.enemy)).size >= 2) mixed++;
    }
    expect(mixed / total).toBeGreaterThan(0.4);
    for (const id of ['goblin_chaman', 'esqueleto_arquero', 'orco_bruto']) expect(['apoyo', 'distancia', 'frontal']).toContain(roleOf(getEnemy(id)!));
  });

  it('de noche abundan los no-muertos; de día, los humanos', () => {
    const share = (night: number, fam: string) => {
      let a = 0, t = 0;
      for (let s = 0; s < 400; s++) for (const m of planGroup(ctxFor('desierto', 5, { night }), new Rng(s))!.members) { t++; if (getEnemy(m.enemy)!.family === fam) a++; }
      return a / t;
    };
    expect(share(0.9, 'no-muerto')).toBeGreaterThan(share(0, 'no-muerto'));
    expect(share(0, 'humano')).toBeGreaterThan(share(0.9, 'humano'));
  });

  it('herido: sin élites ni minijefes ni hordas y menos grupos', () => {
    for (let s = 0; s < 300; s++) {
      const g = planGroup(ctxFor('bosque', 12, { hpFrac: 0.3, respawn: true }), new Rng(s))!;
      expect(['elite', 'minijefe', 'horda', 'emboscada']).not.toContain(g.kind);
      for (const m of g.members) expect(m.tier).toBeUndefined();
    }
    const full = encounterPlan(ctxFor('bosque', 12), new Rng(1), 8, 99).length;
    const hurt = encounterPlan(ctxFor('bosque', 12, { hpFrac: 0.2 }), new Rng(1), 8, 99).length;
    expect(hurt).toBeLessThan(full);
  });

  it('tormenta favorece emboscadas; tope de rendimiento y un solo minijefe por plan', () => {
    const count = (w?: string) => { let k = 0; for (let s = 0; s < 600; s++) if (planGroup(ctxFor('bosque', 4, { respawn: true, ...(w ? { weather: w } : {}) }), new Rng(s))!.kind === 'emboscada') k++; return k; };
    expect(count('tormenta')).toBeGreaterThan(count());
    for (let s = 0; s < 80; s++) {
      const plan = encounterPlan(ctxFor('nieve', 15), new Rng(s), 12, 12);
      expect(plan.reduce((a, g) => a + g.members.length, 0)).toBeLessThanOrEqual(12 + MAX_GROUP);
      expect(plan.filter((g) => g.kind === 'minijefe').length).toBeLessThanOrEqual(1);
    }
  });

  it('afijos y categorías: más vida, daño y XP, botín mejor, mismo id (las misiones siguen contando)', () => {
    const base = getEnemy('orco_bruto')!;
    for (const affix of AFFIX_IDS) {
      const e = applyTier(base, 1, { tier: 'elite', affix });
      expect(e.def.id).toBe(base.id);
      expect(e.def.name).not.toBe(base.name);
      expect(e.def.xp).toBe(Math.round(base.xp * TIERS.elite.xp));
      expect(e.def.lootTable).toBe('elite');
      expect(e.hpMul).toBeGreaterThan(0.9);
      expect(e.def.ac).toBeGreaterThanOrEqual(base.ac);
    }
    expect(applyTier(base, 1, { tier: 'elite', affix: 'blindado' }).def.ac).toBe(base.ac + 1 + 3);
    expect(applyTier(base, 1, { tier: 'elite', affix: 'venenoso' }).def.attack.applyStatus?.id).toBe('veneno');
    expect(applyTier(base, 1, { tier: 'elite', affix: 'espectral' }).def.resist).toContain('cortante');
    const mj = applyTier(base, 1, { tier: 'minijefe', affix: 'furioso', name: 'Drogg' });
    expect(mj.def.name).toContain('Drogg');
    expect(mj.def.xp).toBeGreaterThan(applyTier(base, 1, { tier: 'elite' }).def.xp);
    expect(mj.hpMul).toBeGreaterThan(2.5);
    expect(mj.def.lootTable).toBe('minijefe');
    expect(applyTier(base, 1.3, {}).hpMul).toBe(1.3);
  });
});

describe('encuentros en el juego', () => {
  it('spawnGroup crea grupos con categoría, campamentos con hoguera y botín, y mantiene la caza de misión', () => {
    activateGenWorld(77, emptyGen());
    const g = new Game(testState('guerrero', 77));
    g.state.player.level = 9;
    const z = ensureZone('w_1_0', 9)!;
    g.enterZone(z.id, '3');
    g.enemies = [];
    const kinds = new Map<string, number>();
    let camps = 0;
    for (let i = 0; i < 90; i++) {
      g.enemies = [];
      const out = g.spawnGroup({ respawn: i % 2 === 0 });
      for (const e of out) { kinds.set(e.kind ?? 'legacy', (kinds.get(e.kind ?? 'legacy') ?? 0) + 1); if (e.home) camps++; }
      for (const e of out) {
        expect(g.zone.isWalkable(e.x, e.y)).toBe(true);
        if (e.tier) expect(e.def.name.length).toBeGreaterThan(2);
      }
    }
    expect(kinds.size).toBeGreaterThanOrEqual(4);
    expect(camps).toBeGreaterThan(0);
    const fires = g.zone.tiles.filter((t) => t.id === 'fogata').length;
    expect(fires).toBeGreaterThan(0);
    // Con caza de misión, el grupo de objetivo sigue siendo el que pide la misión.
    g.enemies = [];
    const hunted = g.spawnGroup({ hunt: true });
    for (const e of hunted) expect(e.kind).toBeUndefined();
  });

  it('el resumen de un élite muestra su categoría y afijo', () => {
    activateGenWorld(77, emptyGen());
    const g = new Game(testState('guerrero', 77));
    g.state.player.level = 9;
    g.enterZone(ensureZone('w_1_0', 9)!.id, '3');
    let found = false;
    for (let i = 0; i < 200 && !found; i++) {
      g.enemies = [];
      for (const e of g.spawnGroup({ respawn: true })) if (e.tier) { found = true; expect(g.enemyBrief(e).state).toMatch(/Élite|Minijefe/); expect(e.def.xp).toBeGreaterThan(getEnemy(e.def.id)!.xp); }
    }
    expect(found).toBe(true);
    expect([...ENEMIES.keys()].length).toBeGreaterThan(60);
  });
});
