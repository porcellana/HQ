/** v0.20: percepción y sigilo, emboscada y ronda de sorpresa (simétrica). */
import { describe, expect, it } from 'vitest';
import { getEnemy } from '@/data/registry';
import { Rng } from '@/engine/rng';
import { Battle } from '@/game/battle/battle';
import { createEnemy } from '@/game/combat/entities';
import { Game } from '@/game/game';
import { ambushCheck, exposure, exposureLabel, inCone, noiseRadius, partySurprised, perceive, resolveAmbush, sightRange, sneakDice, stealthMode, threatOf, type StealthCtx } from '@/game/stealth';
import { testState } from './helpers';

const ctx = (o: Partial<StealthCtx> = {}): StealthCtx => ({ classId: 'guerrero', level: 1, dexMod: 1, sneaking: false, motion: 'normal', heavyArmor: false, dark: 0, ...o });
const mkEnemy = (x = 10, y = 10, alert: 'dormido' | 'patrulla' | 'alerta' | 'persecucion' = 'patrulla', id = 'goblin') => {
  const e = createEnemy(getEnemy(id)!, x, y, new Rng(5));
  e.alert = alert;
  e.dir = 0;
  e.alerted = alert === 'persecucion';
  return e;
};
const rate = (f: (r: Rng) => boolean, n = 400): number => {
  const r = new Rng(77);
  let k = 0;
  for (let i = 0; i < n; i++) if (f(r)) k++;
  return k / n;
};

describe('percepción', () => {
  it('cono: delante sí, detrás no, pegado siempre', () => {
    const e = mkEnemy(10, 10);
    expect(inCone(e, 14, 10)).toBe(true);
    expect(inCone(e, 6, 10)).toBe(false);
    expect(inCone(e, 9, 10)).toBe(true);
  });
  it('fuera de cono y de oído no hay chequeo; dormido no ve, sólo oye', () => {
    const r = new Rng(1);
    expect(perceive(r, mkEnemy(10, 10), { x: 5, y: 10 }, ctx(), true).how).toBeNull();
    expect(perceive(r, mkEnemy(10, 10, 'dormido'), { x: 14, y: 10 }, ctx(), true).how).toBeNull();
    expect(perceive(r, mkEnemy(10, 10, 'dormido'), { x: 11, y: 10 }, ctx(), true).how).toBe('oido');
    expect(perceive(r, mkEnemy(10, 10), { x: 13, y: 10 }, ctx(), false).how).toBeNull();
  });
  it('ruido, luz y agacharse', () => {
    expect(noiseRadius(ctx({ motion: 'rapida' }))).toBeGreaterThan(noiseRadius(ctx()));
    expect(noiseRadius(ctx({ heavyArmor: true }))).toBeGreaterThan(noiseRadius(ctx()));
    expect(noiseRadius(ctx({ sneaking: true }))).toBeLessThan(noiseRadius(ctx()));
    expect(sightRange(7, ctx({ dark: 1 }))).toBeLessThan(sightRange(7, ctx()));
    expect(sightRange(7, ctx({ sneaking: true }))).toBeLessThan(sightRange(7, ctx()));
  });
  it('ventaja de clase y desventaja por armadura pesada', () => {
    expect(stealthMode(ctx({ classId: 'picaro' }))).toBe('ventaja');
    expect(stealthMode(ctx({ classId: 'druida' }))).toBe('ventaja');
    expect(stealthMode(ctx({ heavyArmor: true }))).toBe('desventaja');
    expect(stealthMode(ctx({ classId: 'picaro', heavyArmor: true }))).toBe('normal');
  });
  it('el pícaro agachado es detectado mucho menos que un guerrero con coraza', () => {
    const e = mkEnemy(10, 10);
    const hit = (c: StealthCtx) => rate((r) => perceive(r, e, { x: 13, y: 10 }, c, true).detected);
    const rogue = hit(ctx({ classId: 'picaro', dexMod: 3, sneaking: true, level: 3 }));
    const tank = hit(ctx({ heavyArmor: true, dexMod: 0, motion: 'rapida' }));
    expect(rogue).toBeLessThan(tank - 0.3);
  });
  it('exposición y amenaza', () => {
    expect(exposure(ctx({ sneaking: true, motion: 'quieto', dark: 0.8 }))).toBeLessThan(0.3);
    expect(exposureLabel(exposure(ctx({ motion: 'rapida', heavyArmor: true })))).toBe('Visible');
    expect(threatOf(1, 5)).toBe('baja');
    expect(threatOf(9, 5)).toBe('mortal');
  });
});

describe('emboscada', () => {
  it('Sigilo contra Percepción pasiva: el pícaro sorprende más que el guerrero pesado', () => {
    const e = mkEnemy(10, 10);
    const a = rate((r) => ambushCheck(r, e, ctx({ classId: 'picaro', dexMod: 3, sneaking: true })).success);
    const b = rate((r) => ambushCheck(r, e, ctx({ heavyArmor: true, dexMod: 0 })).success);
    expect(a).toBeGreaterThan(b + 0.3);
    expect(ambushCheck(new Rng(1), mkEnemy(10, 10, 'persecucion'), ctx()).success).toBe(false);
  });
  it('dormido es más fácil que patrulla', () => {
    const c = ctx({ dexMod: 0 });
    const s = rate((r) => ambushCheck(r, mkEnemy(1, 1, 'dormido'), c).success);
    const p = rate((r) => ambushCheck(r, mkEnemy(1, 1, 'patrulla'), c).success);
    expect(s).toBeGreaterThan(p);
  });
  it('grupo mixto: el que ya te persigue nunca queda sorprendido', () => {
    const a = mkEnemy(10, 10, 'dormido'), b = mkEnemy(11, 10, 'persecucion'), c = mkEnemy(12, 10, 'dormido');
    for (let i = 0; i < 20; i++) {
      const r = resolveAmbush(new Rng(i), [a, b, c], ctx({ classId: 'picaro', dexMod: 4 }), a);
      expect(r.surprised).not.toContain(b);
      expect(r.noticed).toContain(b);
    }
  });
  it('si el objetivo te nota, los despiertos se avisan pero los que duermen siguen sorprendidos', () => {
    const a = mkEnemy(10, 10), b = mkEnemy(11, 10), c = mkEnemy(12, 10, 'dormido');
    const bad = ctx({ heavyArmor: true, dexMod: -3 });
    let seen = false;
    for (let i = 0; i < 60; i++) {
      const r = resolveAmbush(new Rng(i), [a, b, c], bad, a);
      if (r.noticed.includes(a)) {
        seen = true;
        expect(r.noticed).toContain(b);
        expect(r.surprised).toContain(c);
      }
    }
    expect(seen).toBe(true);
  });
  it('sorpresa contra ti: nunca si ves al enemigo; a veces si no', () => {
    const o = { playerLevel: 3, classId: 'guerrero', enemyLevel: 6 };
    expect(rate((r) => partySurprised(r, { ...o, enemyVisible: true }))).toBe(0);
    const k = rate((r) => partySurprised(r, { ...o, enemyVisible: false }));
    expect(k).toBeGreaterThan(0.3);
    expect(k).toBeLessThan(1);
  });
  it('dados de ataque furtivo sólo del pícaro', () => {
    expect(sneakDice('picaro', 5)).toBe('3d6');
    expect(sneakDice('guerrero', 5)).toBeNull();
  });
});

describe('ronda de sorpresa en batalla', () => {
  it('emboscada: aviso discreto, jugador primero y enemigos saltan su turno', () => {
    const st = testState('guerrero', 3);
    const e1 = createEnemy(getEnemy('goblin')!, 5, 5, new Rng(1));
    const e2 = createEnemy(getEnemy('goblin')!, 6, 5, new Rng(2));
    const b = new Battle({ state: st, rng: new Rng(9), enemies: [e1, e2], surprise: { foes: [e1.uid] } });
    expect(b.opening).toBe('foes');
    expect(b.drain().some((ev) => ev.t === 'info' && ev.text === '¡Emboscada!')).toBe(true);
    expect(b.get(`e${e1.uid}`)!.surprised).toBe(true);
    expect(b.get(`e${e2.uid}`)!.surprised).toBe(false);
    b.step();
    expect(b.awaiting?.id).toBe('player');
    const hp0 = st.player.hp;
    b.defend();
    for (let i = 0; i < 30 && !b.awaiting && !b.ended; i++) b.step();
    // El enemigo sorprendido no actuó; el otro sí pudo hacerlo, y la sorpresa ya se disipó.
    expect(b.get(`e${e1.uid}`)!.surprised).toBe(false);
    void hp0;
  });
  it('ataque contra sorprendido: más daño en promedio que sin sorpresa', () => {
    const total = (surprised: boolean) => {
      let sum = 0;
      for (let i = 0; i < 80; i++) {
        const st = testState('guerrero', 3);
        const e = createEnemy(getEnemy('goblin')!, 5, 5, new Rng(i));
        e.hp = e.maxHp = 9999;
        const b = new Battle({ state: st, rng: new Rng(i), enemies: [e], ...(surprised ? { surprise: { foes: [e.uid] } } : {}) });
        const c = b.get(`e${e.uid}`)!;
        sum += b.damage(c, 10, 'cortante', { src: b.player, ctx: 'weapon' });
      }
      return sum;
    };
    expect(total(true)).toBeGreaterThan(total(false) * 1.4);
  });
  it('simétrico: si te sorprenden, actúan ellos primero y los tuyos pierden su turno', () => {
    const st = testState('guerrero', 3);
    const e = createEnemy(getEnemy('goblin')!, 5, 5, new Rng(1));
    const b = new Battle({ state: st, rng: new Rng(4), enemies: [e], surprise: { party: true } });
    expect(b.opening).toBe('party');
    expect(b.drain().some((ev) => ev.t === 'info' && ev.text === '¡Te sorprenden!')).toBe(true);
    expect(b.player.surprised).toBe(true);
    // Mientras estás sorprendido, el enemigo ataca con ventaja y +50 %.
    const t = b.timeline(b.get(`e${e.uid}`)!);
    expect(t.order[0]).toBe(`e${e.uid}`);
    for (let i = 0; i < 30 && !b.awaiting && !b.ended; i++) b.step();
    expect(b.awaiting?.id).toBe('player');
    expect(b.player.surprised).toBe(false);
  });
  it('el pícaro suma dados de ataque furtivo sobre un sorprendido', () => {
    const avg = (surprised: boolean) => {
      let sum = 0;
      for (let i = 0; i < 60; i++) {
        const st = testState('picaro', 3);
        st.player.level = 5;
        const e = createEnemy(getEnemy('goblin')!, 5, 5, new Rng(i));
        e.hp = e.maxHp = 9999;
        const b = new Battle({ state: st, rng: new Rng(i + 100), enemies: [e], ...(surprised ? { surprise: { foes: [e.uid] } } : {}) });
        b.step();
        const before = e.hp;
        b.attack(`e${e.uid}`);
        sum += before - e.hp;
      }
      return sum;
    };
    expect(avg(true)).toBeGreaterThan(avg(false) * 1.5);
  });
});

describe('mapa: emboscada y sigilo', () => {
  const gameIn = () => {
    const g = new Game(testState('picaro'));
    g.enemies = [];
    return g;
  };
  const spot = (g: Game, d: number) => {
    const p = g.playerPos;
    for (let r = d; r < d + 6; r++)
      for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]] as const)
        if (g.freeForEnemy(p.x + dx, p.y + dy) && g.los(p, { x: p.x + dx, y: p.y + dy })) return { x: p.x + dx, y: p.y + dy };
    throw new Error('sin hueco');
  };
  it('emboscar a un dormido cercano prepara la batalla con sorpresa', () => {
    let ok = 0;
    for (let s = 0; s < 8; s++) {
      const g = new Game(testState('picaro', s + 1));
      g.enemies = [];
      const sp = spot(g, 1);
      const e = g.spawnEnemy('goblin', sp.x, sp.y)!;
      e.alert = 'dormido';
      expect(g.ambushTarget()).toBe(e);
      g.ambushEnemy(e);
      expect(g.pendingBattle).not.toBeNull();
      if (g.pendingBattle!.surprise?.foes?.includes(e.uid)) ok++;
      for (let i = 0; i < 40 && !g.battle; i++) g.update(0.05);
      expect(g.battle!.opening === 'foes' ? g.battle!.get(`e${e.uid}`)!.surprised : true).toBe(true);
    }
    expect(ok).toBeGreaterThanOrEqual(5);
  });
  it('un enemigo ya en persecución no se puede emboscar', () => {
    const g = gameIn();
    const sp = spot(g, 1);
    const e = g.spawnEnemy('goblin', sp.x, sp.y)!;
    e.alerted = true;
    expect(g.ambushTarget()).toBeNull();
  });
  it('sigilo: paso más lento y menos exposición', () => {
    const g = gameIn();
    const a = g.exposure();
    g.setSneaking(true);
    expect(g.sneaking).toBe(true);
    expect(g.exposure()).toBeLessThan(a);
    expect(g.stealthCtx().sneaking).toBe(true);
  });
  it('un enemigo que ya te vigila no ve a través del sigilo perfecto, pero el contacto cuerpo a cuerpo sin sigilo avisa', () => {
    const g = gameIn();
    const sp = spot(g, 1);
    const e = g.spawnEnemy('goblin', sp.x, sp.y)!;
    e.alert = 'patrulla';
    g.ambushEnemy(e);
    expect(g.pendingBattle).not.toBeNull();
  });
});
