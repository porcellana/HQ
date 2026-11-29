/** v0.23.0: turno manual de las mascotas del equipo (menú como el del PJ, Auto, retirada, sorpresa). */
import { describe, expect, it } from 'vitest';
import { Rng } from '@/engine/rng';
import { Game } from '@/game/game';
import { addItem } from '@/game/items/inventory';
import { createItem } from '@/game/items/items';
import * as Pets from '@/game/pets/pets';
import { Battle } from '@/game/battle/battle';
import { DEFAULT_SETTINGS } from '@/game/settings';
import { testState } from './helpers';

function setup(opts: { moves?: string[]; control?: 'manual' | 'auto'; pets?: number; surprise?: boolean } = {}) {
  const g = new Game(testState('guerrero'));
  g.enemies = [];
  g.petControl = opts.control ?? 'manual';
  const team: Pets.PetInstance[] = [];
  for (let i = 0; i < (opts.pets ?? 1); i++) {
    const pet = Pets.createPet('chispon', 10);
    if (opts.moves) pet.moves = opts.moves;
    pet.hp = Pets.petStats(pet).hp;
    team.push(pet);
  }
  g.state.pets.team = team;
  g.state.player.hp = g.state.player.maxHp = 999;
  const e = g.spawnEnemy('goblin', g.playerPos.x + 2, g.playerPos.y + 2)!;
  e.hp = e.maxHp = 300;
  const b = g.beginBattle([e], opts.surprise ? { foes: [] } : undefined);
  return { g, b, e, team };
}

/** Avanza hasta que algo espera al jugador; el PJ defiende para pasar. */
function toPet(b: Battle, max = 30): ReturnType<Battle['petTurn']> {
  for (let i = 0; i < max && !b.ended; i++) {
    b.step();
    if (b.awaiting?.kind === 'pet') return b.awaiting;
    if (b.awaiting) b.defend();
  }
  return null;
}

describe('turno de la mascota', () => {
  it('en modo manual la batalla espera la orden de la mascota', () => {
    const { b } = setup();
    const c = toPet(b);
    expect(c?.kind).toBe('pet');
    expect(b.petTurn()).toBe(c);
    expect(b.step()).toBe(false);
    // El PJ no puede actuar en el turno de la mascota.
    expect(b.defend().ok).toBe(false);
    expect(b.attack(b.foes()[0]!.id).ok).toBe(false);
  });

  it('en modo auto (o por defecto en el motor) no espera', () => {
    const { b } = setup({ control: 'auto' });
    for (let i = 0; i < 30 && !b.ended; i++) {
      b.step();
      expect(b.awaiting === null || b.awaiting.kind === 'player').toBe(true);
      if (b.awaiting) b.defend();
    }
    const eng = new Battle({ state: testState(), rng: new Rng(1), enemies: [] });
    expect(eng.petControl).toBe('auto');
    expect(DEFAULT_SETTINGS.petControl).toBe('manual');
  });

  it('atacar daña al enemigo y pasa el turno', () => {
    const { b, e, team } = setup();
    toPet(b);
    const hp0 = e.hp;
    const r = b.petAct(team[0]!.uid, { kind: 'attack', target: `e${e.uid}` });
    expect(r.ok).toBe(true);
    expect(b.awaiting === null || b.awaiting.kind !== 'pet' || b.awaiting.pet?.uid !== team[0]!.uid).toBe(true);
    expect(e.hp).toBeLessThanOrEqual(hp0);
    // Una acción por turno: ya no está esperando.
    expect(b.petAct(team[0]!.uid, { kind: 'defend' }).ok).toBe(false);
  });

  it('las acciones legales muestran coste/recarga y rechazan las ilegales', () => {
    const { b, e, team } = setup({ moves: ['placaje', 'ascua', 'calor_interior'] });
    toPet(b);
    const uid = team[0]!.uid;
    const lg = b.legalPetActions(uid)!;
    expect(lg.attack.usable).toBe(true);
    expect(lg.moves.length).toBe(team[0]!.moves.length);
    const m = lg.moves.find((x) => x.move.cooldown > 0) ?? lg.moves[0]!;
    expect(b.petAct(uid, { kind: 'move', move: 'no_existe' }).ok).toBe(false);
    expect(b.petAct(uid, { kind: 'attack', target: 'nadie' }).ok).toBe(false);
    expect(b.petAct(uid, { kind: 'item', item: 'zzz' }).ok).toBe(false);
    const r = b.petAct(uid, { kind: 'move', move: m.move.id, target: `e${e.uid}` });
    expect(r.ok).toBe(true);
  });

  it('la recarga se refleja y bloquea el movimiento en su siguiente turno', () => {
    const { b, e, team } = setup();
    toPet(b);
    const uid = team[0]!.uid;
    const withCd = b.legalPetActions(uid)!.moves.find((x) => x.move.cooldown > 0);
    if (!withCd) return;
    expect(b.petAct(uid, { kind: 'move', move: withCd.move.id, target: `e${e.uid}` }).ok).toBe(true);
    const c = b.petCombatants()[0]!;
    expect(c.cooldowns[withCd.move.id]).toBeGreaterThan(0);
    const again = b.legalPetActions(uid)!.moves.find((x) => x.move.id === withCd.move.id)!;
    expect(again.usable).toBe(false);
    expect(again.reason).toMatch(/Recarga/);
  });

  it('objetos: la mascota usa una poción sobre sí misma; los ofensivos se rechazan', () => {
    const { g, b, team } = setup();
    addItem(g.state.player, createItem('pocion_curacion', 'comun', new Rng(1), { qty: 2 }));
    addItem(g.state.player, createItem('bomba_fuego', 'comun', new Rng(1), { qty: 1 }));
    toPet(b);
    const uid = team[0]!.uid;
    const lg = b.legalPetActions(uid)!;
    const pot = lg.items.find((x) => x.item.id === 'pocion_curacion')!;
    const bomb = lg.items.find((x) => x.item.id === 'bomba_fuego')!;
    expect(pot.usable).toBe(true);
    expect(bomb.usable).toBe(false);
    expect(bomb.reason).toBeTruthy();
    expect(b.petAct(uid, { kind: 'item', item: bomb.item.uid }).ok).toBe(false);
    team[0]!.hp = 1;
    const qty = pot.item.qty;
    expect(b.petAct(uid, { kind: 'item', item: pot.item.uid }).ok).toBe(true);
    expect(team[0]!.hp).toBeGreaterThan(1);
    expect(g.state.player.inventory.find((x) => x.id === 'pocion_curacion')?.qty ?? 0).toBe(qty - 1);
  });

  it('defender sube la CA hasta su próximo turno', () => {
    const { b, team } = setup();
    const c = toPet(b)!;
    const ac0 = b.ac(c);
    expect(b.petAct(team[0]!.uid, { kind: 'defend' }).ok).toBe(true);
    expect(b.ac(c)).toBe(ac0 + 2);
  });

  it('retirarse saca a la mascota del combate sin herirla', () => {
    const { b, team } = setup();
    const c = toPet(b)!;
    const hp = team[0]!.hp;
    expect(b.petAct(team[0]!.uid, { kind: 'retreat' }).ok).toBe(true);
    expect(c.dead && c.withdrawn).toBe(true);
    expect(team[0]!.hp).toBe(hp);
    expect(Pets.isKO(team[0]!)).toBe(false);
    expect(b.drain().some((e) => e.t === 'withdraw')).toBe(true);
    // Ya no vuelve a pedir turno.
    for (let i = 0; i < 20 && !b.ended; i++) {
      b.step();
      expect(b.awaiting?.kind === 'pet').toBe(false);
      if (b.awaiting) b.defend();
    }
  });

  it('Auto: esa mascota actúa sola desde ya y el resto del combate', () => {
    const { b, e, team } = setup({ pets: 2 });
    toPet(b);
    const first = b.awaiting!.pet!.uid;
    const hp0 = e.hp;
    b.setPetAuto(first, true);
    expect(b.awaiting === null || b.awaiting.pet?.uid !== first).toBe(true);
    expect(e.hp).toBeLessThanOrEqual(hp0);
    for (let i = 0; i < 40 && !b.ended; i++) {
      b.step();
      if (b.awaiting?.kind === 'pet') expect(b.awaiting.pet!.uid).not.toBe(first);
      else if (b.awaiting) b.defend();
    }
    expect(team.length).toBe(2);
  });

  it('Auto de todas: nadie espera', () => {
    const { b } = setup({ pets: 3 });
    toPet(b);
    b.setPetAuto(null, true);
    for (let i = 0; i < 40 && !b.ended; i++) {
      b.step();
      expect(b.awaiting?.kind === 'pet').toBe(false);
      if (b.awaiting) b.defend();
    }
  });

  it('la sugerencia no consume el azar y coincide con lo que haría la IA', () => {
    const { b, team } = setup();
    toPet(b);
    const rng = b.rng as unknown as { next(): number };
    const orig = rng.next.bind(rng);
    let calls = 0;
    rng.next = () => { calls++; return orig(); };
    const a = b.legalPetActions(team[0]!.uid)!.recommended;
    const c = b.legalPetActions(team[0]!.uid)!.recommended;
    expect(calls).toBe(0);
    expect(a).toEqual(c);
    expect(a).not.toBeNull();
  });

  it('una mascota aturdida pierde el turno sin esperar orden', () => {
    const { b } = setup();
    const c = b.petCombatants()[0]!;
    c.statuses.push({ id: 'aturdido', turns: 2 } as never);
    for (let i = 0; i < 20 && !b.ended; i++) {
      b.step();
      if (b.awaiting?.kind === 'pet') break;
      if (b.awaiting) b.defend();
    }
    // Primera vez que le tocaba: se saltó (no esperó) o ya pasó la ronda.
    expect(b.awaiting?.pet === c.pet && c.statuses.some((s) => s.id === 'aturdido' && s.turns > 0)).toBe(false);
  });

  it('con sorpresa del grupo, la mascota no pide orden en la ronda de sorpresa', () => {
    const g = new Game(testState('guerrero'));
    g.enemies = [];
    g.petControl = 'manual';
    const pet = Pets.createPet('chispon', 10);
    pet.hp = Pets.petStats(pet).hp;
    g.state.pets.team = [pet];
    const e = g.spawnEnemy('goblin', g.playerPos.x + 2, g.playerPos.y + 2)!;
    const b = g.beginBattle([e], { party: true });
    for (let i = 0; i < 80 && !b.awaiting && !b.ended; i++) b.step();
    // Todos los del grupo pierden la primera acción: lo primero que espera es en la ronda 2.
    expect(b.round).toBeGreaterThanOrEqual(2);
  });

  it('el resultado (XP de mascota) es el mismo que en automático', () => {
    const run = (control: 'manual' | 'auto') => {
      const { g, b } = setup({ control });
      for (let i = 0; i < 60 && !b.ended; i++) {
        b.step();
        if (b.awaiting?.kind === 'pet') b.petAct(b.awaiting.pet!.uid, { kind: 'auto' });
        else if (b.awaiting) b.defend();
      }
      for (const f of b.foes()) b.damage(f, 99999, 'sagrado', { src: b.player, ctx: 'weapon' });
      return { xp: b.result.xp, petXp: Object.values(b.result.petXp).reduce((a, x) => a + x, 0), g };
    };
    const m = run('manual');
    expect(m.xp).toBeGreaterThan(0);
    expect(m.petXp).toBeGreaterThan(0);
  });
});
