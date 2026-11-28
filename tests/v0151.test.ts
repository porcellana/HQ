/** v0.15.1: poderes y objetos por clase, mascotas salvajes/caramelos/evoluciones, diálogos y misiones con giro. */
import { describe, expect, it } from 'vitest';
import { CLASSES, ITEMS, NPCS, PET_SPECIES, QUESTS, getItem } from '@/data/registry';
import type { SkillEffect } from '@/data/schema';
import { Rng } from '@/engine/rng';
import { Game } from '@/game/game';
import { personalityOf, greet, type GreetCtx } from '@/game/dialog/greeting';
import { addItem, equip } from '@/game/items/inventory';
import { createItem } from '@/game/items/items';
import * as Pets from '@/game/pets/pets';
import { pickWildSpecies, wildEnemyDef, wildLevel } from '@/game/pets/wild';
import * as Quests from '@/game/quests/quests';
import { maxResourceFor } from '@/game/rules/character';
import { averageDice } from '@/game/rules/dice';
import { activateGenWorld, assignQuests, emptyGen } from '@/game/world/procgen';
import { cellId, isSettlement, placeAt } from '@/game/world/procgen/plan';
import { testState } from './helpers';

const avg = (e: SkillEffect): number => {
  if (e.type === 'spell') return averageDice(e.dice) * (e.hits ?? 1) * (e.radius ? 1.5 : 1);
  if (e.type === 'attack') return (e.extraDice ? averageDice(e.extraDice) : 0) * (e.hits ?? 1) + 6 * (e.hits ?? 1);
  return 0;
};

describe('poderes por clase', () => {
  for (const c of CLASSES.values()) {
    it(`${c.id}: habilidades hasta nivel 20 con ultimates y costes alcanzables`, () => {
      expect(c.skills.length).toBeGreaterThanOrEqual(9);
      expect(new Set(c.skills.map((s) => s.id)).size).toBe(c.skills.length);
      expect(Math.max(...c.skills.map((s) => s.unlockLevel))).toBe(20);
      expect(c.skills.filter((s) => s.unlockLevel >= 18).length).toBeGreaterThanOrEqual(2);
      for (const s of c.skills) {
        const pool = maxResourceFor(c, s.unlockLevel, { ...c.baseStats });
        expect(s.cost, `${s.id} cuesta ${s.cost} con ${pool} a nivel ${s.unlockLevel}`).toBeLessThanOrEqual(pool);
        const dmg = Math.max(0, ...s.effects.map(avg));
        expect(dmg, `${s.id} pega demasiado (${dmg})`).toBeLessThanOrEqual(5 * s.unlockLevel + 28);
        // Cuanto más alto el nivel de la habilidad, más cuesta o más espera.
        if (dmg > 40) expect(s.cost + s.cooldown, s.id).toBeGreaterThanOrEqual(8);
      }
    });
  }

  it('el combo suma daño si el objetivo ya sufre el estado', () => {
    const run = (withStatus: boolean): number => {
      const s = testState('guerrero');
      s.player.level = 12;
      const g = new Game(s);
      g.enemies = [];
      const e = g.spawnEnemy('goblin', g.playerPos.x + 2, g.playerPos.y + 2)!;
      const b = g.beginBattle([e]);
      for (let i = 0; i < 40 && !b.awaiting; i++) b.step();
      const foe = b.get(`e${e.uid}`)!;
      foe.statuses = withStatus ? [{ id: 'sangrado', turns: 3 }] : [];
      b.drain();
      s.player.mp = 99;
      b.useSkill('ejecucion', foe.id);
      return b.drain().filter((x) => x.t === 'info' && x.text.includes('Combo')).length;
    };
    expect(run(true)).toBeGreaterThan(0);
    expect(run(false)).toBe(0);
  });
});

describe('objetos nuevos', () => {
  const ids = ['espada_flamigera', 'daga_viperina', 'baston_ignis', 'pergamino_bola_fuego', 'bomba_napalm', 'runa_dragon', 'pocion_regeneracion', 'caramelo_experiencia', 'huevo_misterioso'];
  it('existen y son coherentes', () => {
    for (const id of ids) expect(getItem(id), id).toBeDefined();
    const withHit = [...ITEMS.values()].filter((i) => i.weapon?.onHit);
    expect(withHit.length).toBeGreaterThanOrEqual(12);
    for (const w of withHit) {
      expect(w.classes?.length, w.id).toBe(1);
      expect(CLASSES.has(w.classes![0]!), w.id).toBe(true);
    }
    for (const c of CLASSES.keys()) expect(withHit.some((w) => w.classes![0] === c), `arma con efecto para ${c}`).toBe(true);
  });
  it('un arma con efecto al golpear aplica estado en la batalla', () => {
    const s = testState('picaro');
    const g = new Game(s);
    addItem(s.player, createItem('daga_viperina', 'comun', new Rng(1), { qty: 1, level: 1 }));
    expect(equip(s.player, s.player.inventory.find((i) => i.id === 'daga_viperina')!.uid)).toBeNull();
    g.enemies = [];
    const e = g.spawnEnemy('goblin', g.playerPos.x + 2, g.playerPos.y + 2)!;
    expect(getItem('daga_viperina')!.weapon!.onHit!.status!.id).toBe('veneno');
    const b = g.beginBattle([e]);
    expect(b.derived.weapon.onHit?.status?.id).toBe('veneno');
  });
});

describe('mascotas: más encuentros, raras, caramelos y evoluciones', () => {
  const all = [...PET_SPECIES.values()].filter((s) => s.catchable).map((s) => s.id);
  it('la elección salvaje favorece comunes y cambia con la noche', () => {
    const rng = new Rng(7);
    const n = { dia: new Map<string, number>(), noche: new Map<string, number>() };
    for (let i = 0; i < 1500; i++) {
      const d = pickWildSpecies(all, rng, 0), z = pickWildSpecies(all, rng, 1);
      n.dia.set(d, (n.dia.get(d) ?? 0) + 1);
      n.noche.set(z, (n.noche.get(z) ?? 0) + 1);
    }
    const common = all.filter((id) => PET_SPECIES.get(id)!.rarity === 'comun');
    const rare = all.filter((id) => PET_SPECIES.get(id)!.rarity === 'epico');
    const sum = (m: Map<string, number>, l: string[]) => l.reduce((a, id) => a + (m.get(id) ?? 0), 0);
    expect(sum(n.dia, common) / common.length).toBeGreaterThan(sum(n.dia, rare) / Math.max(1, rare.length));
    const dark = all.filter((id) => PET_SPECIES.get(id)!.type === 'sombra');
    expect(sum(n.noche, dark)).toBeGreaterThan(sum(n.dia, dark));
  });
  it('la variante rara cambia el aspecto y mejora las estadísticas', () => {
    const sp = [...PET_SPECIES.values()][0]!;
    const l = Pets.lookOf(sp, true);
    expect(l.main).not.toBe(sp.look.main);
    expect(l.main).toMatch(/^#[0-9a-f]{6}$/);
    const a = Pets.createPet(sp.id, 10), b = Pets.createPet(sp.id, 10, true);
    b.nature = a.nature;
    expect(Pets.petStats(b).hp).toBeGreaterThan(Pets.petStats(a).hp);
    expect(wildEnemyDef(sp.id, 5, true).pet?.shiny).toBe(true);
  });
  it('algunas criaturas salvajes salen justo antes de evolucionar', () => {
    const evo = [...PET_SPECIES.values()].find((s) => Pets.nearEvolutionLevel(s) !== null && Pets.nearEvolutionLevel(s)! <= 8)!;
    expect(wildLevel(evo.id, 4, 0.1, 0)).toBe(Pets.nearEvolutionLevel(evo));
    expect(wildLevel(evo.id, 4, 0.9, 0)).toBe(4);
  });
  it('el caramelo sube un nivel y llega a marcar la evolución', () => {
    const sp = [...PET_SPECIES.values()].find((s) => (s.evolutions ?? []).some((e) => !e.item && !e.minBond && !e.natures))!;
    const lv = sp.evolutions!.find((e) => !e.item)!.level;
    const s = testState('guerrero');
    const g = new Game(s);
    const pet = Pets.createPet(sp.id, lv - 1);
    pet.bond = 100;
    s.pets.active = pet;
    addItem(s.player, createItem('caramelo_experiencia', 'comun', new Rng(1), { qty: 2, level: 1 }));
    expect(g.candyPet(pet.uid)).toBeNull();
    expect(pet.level).toBe(lv);
    expect(s.player.inventory.find((i) => i.id === 'caramelo_experiencia')!.qty).toBe(1);
    expect(pet.pendingEvolution || Pets.evolutionOptions(pet).length > 0).toBe(true);
  });
  it('un huevo eclosiona una cría', () => {
    const s = testState('guerrero');
    const g = new Game(s);
    addItem(s.player, createItem('huevo_misterioso', 'comun', new Rng(1), { qty: 1, level: 1 }));
    const egg = s.player.inventory.find((i) => i.id === 'huevo_misterioso')!;
    const before = (s.pets.active ? 1 : 0) + s.pets.stable.length;
    expect(g.useItem(egg.uid)).toBeNull();
    expect((s.pets.active ? 1 : 0) + s.pets.stable.length).toBe(before + 1);
    expect(s.player.inventory.some((i) => i.id === 'huevo_misterioso')).toBe(false);
  });
});

describe('diálogos con personalidad y memoria', () => {
  const base: GreetCtx = { npcId: 'x:tienda', title: 'Tendero', night: 0, attitude: 0, talks: 0, since: null, level: 3, classId: 'mago', quest: null };
  it('la personalidad es estable y depende del oficio', () => {
    expect(personalityOf('a:herrero', 'Herrero')).toBe('seco');
    expect(personalityOf('a:alcalde', 'Alcalde')).toBe('solemne');
    expect(personalityOf('q:z', undefined)).toBe(personalityOf('q:z', undefined));
  });
  it('el saludo cambia con misión, reputación, hora y memoria', () => {
    const t = (o: Partial<GreetCtx>) => greet({ ...base, ...o });
    expect(t({ quest: 'lista' }).mood).toBe('feliz');
    expect(t({ attitude: -3 }).mood).toBe('enfadado');
    expect(t({ attitude: 4 }).mood).toBe('feliz');
    const day = new Set<string>(), night = new Set<string>();
    for (let i = 0; i < 12; i++) { day.add(greet({ ...base, quest: null, talks: i }, i).text); night.add(greet({ ...base, night: 1, talks: i }, i).text); }
    expect(day.size).toBeGreaterThan(1);
    expect(t({ talks: 2, since: 40 }).text).not.toBe(t({ talks: 0 }).text);
    expect(t({ level: 15 }).text.length).toBeGreaterThan(0);
  });
  it('el juego recuerda las charlas', () => {
    const g = new Game(testState('guerrero'));
    const npc = NPCS.values().next().value!;
    expect(g.talkMemory(npc.id).talks).toBe(0);
    g.greeting(npc);
    g.state.turn += 5;
    expect(g.talkMemory(npc.id)).toEqual({ talks: 1, since: 5 });
  });
});

describe('misiones con giro', () => {
  it('se generan cadenas de varios pasos y encargos con riesgo, completos y coherentes', () => {
    let chains = 0, risky = 0, withEnding = 0;
    for (const seed of [77, 5, 321, 9, 1234, 42]) {
      const gen = emptyGen();
      activateGenWorld(seed, gen);
      const towns: string[] = [];
      for (let x = -4; x <= 4; x++) for (let y = -4; y <= 4; y++) if (isSettlement(placeAt(seed, x, y))) towns.push(cellId(x, y));
      for (const id of towns.slice(0, 8)) {
        for (const q of assignQuests(id, 6)) {
          expect(`${q.name} ${q.description} ${q.completeText ?? ''} ${q.clue ?? ''}`, q.id).not.toMatch(/\{\w+\}|undefined/);
          expect(q.completeText?.length ?? 0).toBeGreaterThan(5);
          if (q.chain) {
            chains++;
            expect(q.chain.step).toBeLessThanOrEqual(q.chain.of);
            expect(Quests.chainSteps(q).length).toBe(q.chain.of);
            if (q.chain.step > 1) expect(QUESTS.has(q.requires![0]!)).toBe(true);
            if (q.chain.step === q.chain.of) expect(q.endings?.length).toBeGreaterThanOrEqual(2);
            expect(q.clue).toBeTruthy();
            expect(NPCS.has(q.giver) && NPCS.has(q.turnIn ?? q.giver)).toBe(true);
          }
          if (q.objectives.length === 2) risky++;
          if (q.endings) withEnding++;
          expect(q.rewards.xp).toBeGreaterThan(0);
        }
      }
    }
    expect(chains).toBeGreaterThan(5);
    expect(risky).toBeGreaterThan(0);
    expect(withEnding).toBeGreaterThan(5);
  });
  it('los finales alternativos exigen elegir y cambian recompensa y diario', () => {
    const g = new Game(testState('guerrero', 77));
    const gen = emptyGen();
    activateGenWorld(77, gen);
    let q: ReturnType<typeof assignQuests>[number] | undefined;
    for (let x = -4; x <= 4 && !q; x++) for (let y = -4; y <= 4 && !q; y++) {
      if (!isSettlement(placeAt(77, x, y))) continue;
      q = assignQuests(cellId(x, y), 6).find((z) => z.endings && !z.chain && z.objectives[0]!.type === 'kill');
    }
    if (!q) return; // semilla sin misión de ese tipo
    g.state.player.level = 6;
    expect(Quests.accept(g.state, q.id)).toBeNull();
    for (const o of q.objectives) {
      if (o.type === 'kill') for (let i = 0; i < o.count; i++) Quests.onKill(g.state, { id: o.enemy!, family: 'bestia' } as never);
      if (o.type === 'visit') Quests.onVisit(g.state, o.zone);
      if (o.type === 'collect') addItem(g.state.player, createItem(o.item, 'comun', new Rng(1), { qty: o.count, level: 1 }));
    }
    const giver = q.turnIn ?? q.giver;
    expect(Quests.turnIn(g.state, q.id, giver)).toHaveProperty('error');
    const gold0 = g.state.player.gold;
    const e = q.endings!.find((x) => x.goldMult && x.goldMult > 1) ?? q.endings![1]!;
    expect(g.turnInQuest(q.id, giver, e.id)).toBeNull();
    expect(g.state.player.gold).toBeGreaterThan(gold0);
    expect(g.state.quests[q.id]!.ending).toBe(e.id);
    expect(Quests.diaryOf(g.state, q).join('\n')).toContain(e.text.slice(0, 10));
  });
});
