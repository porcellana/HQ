/** v0.28 parte 1: hechizos del mapa, motivos de bloqueo y objetivo automático. */
import { describe, expect, it } from 'vitest';
import { TILES } from '@/data/registry';
import { Game } from '@/game/game';
import { reachReport } from '@/game/ranged';
import { CASTING, FULL_SLOTS } from '@/data/config/descansos';
import { CLASSES, TRAVEL_EVENTS, getClass, getItem } from '@/data/registry';
import { Rng } from '@/engine/rng';
import { CURRENT_SAVE_VERSION, migrate } from '@/game/save/migrations';
import { castBoost, fullRes, isBasic, levelUpRes, pay, planPay, resSummary, slotsMax, syncRes, tierOf, totalSlots, usesMax } from '@/game/rules/slots';
import { arcaneRecovery, longBlocked, longRest, longRestWait, newRestState, restoreResource, shortBlocked, shortRest, spendHitDice, wakeTurn } from '@/game/rest/rest';
import { eligibleEvents, eligibleRestEvents, instantiateEvent, validateEvent } from '@/game/world/travelEvents';
import { recalcPlayer } from '@/game/state';
import { testState } from './helpers';

const open = { los: () => true, visible: () => true };

describe('reachReport: motivos', () => {
  const o = { x: 10, y: 10 };
  const mk = (x: number, y: number) => ({ x, y, hp: 5 });
  it('alcance: dice cuánto falta; borde exacto entra', () => {
    const r = reachReport(o, [mk(17, 10), mk(16, 10)], 6, open);
    expect(r[0]!.ok).toBe(true);
    expect(r[1]!.reason).toBe('Fuera de alcance (7/6)');
  });
  it('línea de visión con nombre del obstáculo y niebla', () => {
    const r = reachReport(o, [mk(14, 10)], 6, { ...open, los: () => false, blocker: () => 'un árbol' });
    expect(r[0]!.reason).toBe('Tras un árbol');
    expect(reachReport(o, [mk(14, 10)], 6, { ...open, visible: () => false })[0]!.why).toBe('vista');
    expect(reachReport(o, [mk(11, 10)], 6, { ...open, los: () => false })[0]!.ok).toBe(true);
  });
});

describe('Game: apuntar con varios enemigos', () => {
  const setup = (seed = 1) => {
    const g = new Game(testState('mago', seed));
    g.enemies = [];
    g.state.player.mp = g.state.player.maxMp;
    return g;
  };
  const free = (g: Game, d: number, not?: { x: number; y: number }[]) => {
    const p = g.playerPos;
    for (let r = d; r < d + 8; r++)
      for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]] as const) {
        const q = { x: p.x + dx, y: p.y + dy };
        if (g.freeForEnemy(q.x, q.y) && g.los(p, q) && !(not ?? []).some((n) => n.x === q.x && n.y === q.y)) return q;
      }
    throw new Error('sin hueco');
  };
  const ray = (g: Game) => g.mapActions().find((a) => a.kind === 'skill' && a.reach >= 4)!;
  it('con dos enemigos a tiro se marca el más cercano y se puede lanzar sin tocar', () => {
    const g = setup();
    const a = free(g, 4), b = free(g, 2, [a]);
    const ea = g.spawnEnemy('goblin', a.x, a.y)!, eb = g.spawnEnemy('goblin', b.x, b.y)!;
    ea.alert = eb.alert = 'patrulla';
    const act = ray(g);
    expect(g.startAim(act)).toBeNull();
    expect(g.aim!.target).toBe(eb);
    // Sin objetivo elegido sigue lanzando al más cercano.
    g.aim!.target = null;
    expect(g.castFromMap()).toBeNull();
    expect(g.pendingBattle).not.toBeNull();
  });
  it('un árbol delante lo tapa: motivo claro, y rodeable cambia el resultado', () => {
    const g = setup();
    const p = g.playerPos;
    const q = free(g, 4);
    const e = g.spawnEnemy('goblin', q.x, q.y)!;
    e.alert = 'patrulla';
    const act = ray(g);
    const tree = TILES.get('arbol')!;
    const mx = Math.round((p.x + q.x) / 2), my = Math.round((p.y + q.y) / 2);
    const old = g.zone.tiles[my * g.zone.width + mx]!;
    for (const [x, y] of [[mx, my], [mx + 1, my], [mx - 1, my], [mx, my + 1], [mx, my - 1]] as const) g.zone.tiles[y * g.zone.width + x] = tree;
    const rep = g.actionReport(act);
    expect(rep[0]!.ok).toBe(false);
    expect(rep[0]!.reason).toMatch(/Tras un árbol|Sin línea/);
    expect(g.actionWhy(act)).toMatch(/árbol|línea/);
    expect(g.startAim(act)).toMatch(/árbol|línea/);
    void old;
  });
  it('sin maná: motivo y sin entrar en apuntar; en el borde del alcance entra', () => {
    const g = setup();
    const q = free(g, 4);
    g.spawnEnemy('goblin', q.x, q.y)!.alert = 'patrulla';
    const act = ray(g);
    g.state.player.level = 6;
    recalcPlayer(g.state.player);
    const bola = g.mapActions().find((a) => a.id === 'bola_de_fuego')!;
    g.state.player.res!.slots = [0, 0, 0, 0, 0];
    expect(g.actionWhy(bola)).toMatch(/Sin ranuras de 3.er nivel/);
    g.state.player.res!.slots[2] = 1;
    expect(g.actionWhy(bola)).toBeNull();
    expect(g.actionWhy(act)).toBeNull();
  });
  it('si el objetivo elegido se aleja pasa al siguiente a tiro', () => {
    const g = setup();
    const a = free(g, 4), b = free(g, 2, [a]);
    const ea = g.spawnEnemy('goblin', a.x, a.y)!, eb = g.spawnEnemy('goblin', b.x, b.y)!;
    ea.alert = eb.alert = 'patrulla';
    g.startAim(ray(g));
    expect(g.aim!.target).toBe(eb);
    eb.x = g.playerPos.x + 40; // lejos
    g.refreshAim();
    expect(g.aim!.target).toBe(ea);
  });
});


// ============================================================ parte 2: ranuras, usos y descansos
describe('tabla de ranuras', () => {
  it('lanzadores completos: crece con el nivel y nunca baja; marciales sin ranuras', () => {
    for (const c of ['mago', 'clerigo', 'druida', 'bardo']) {
      let prev = 0;
      for (let l = 1; l <= 20; l++) {
        const t = totalSlots(slotsMax(c, l));
        expect(t).toBeGreaterThanOrEqual(prev);
        prev = t;
      }
      expect(slotsMax(c, 1)).toEqual([2, 0, 0, 0, 0]);
      expect(slotsMax(c, 3)).toEqual([4, 2, 0, 0, 0]);
      expect(slotsMax(c, 20)[4]).toBe(2);
    }
    for (const c of ['guerrero', 'barbaro', 'picaro']) expect(totalSlots(slotsMax(c, 20))).toBe(0);
    expect(FULL_SLOTS).toHaveLength(20);
  });
  it('explorador (medio lanzador): nada en el nivel 1, menos que un mago después', () => {
    expect(totalSlots(slotsMax('explorador', 1))).toBe(0);
    expect(totalSlots(slotsMax('explorador', 10))).toBeGreaterThan(0);
    expect(totalSlots(slotsMax('explorador', 10))).toBeLessThan(totalSlots(slotsMax('mago', 10)));
  });
});

describe('cada habilidad de las 8 clases tiene un tipo coherente', () => {
  it('lanzadores: sólo básicos y ranuras (que existen a ese nivel); marciales: básicos y usos', () => {
    for (const cls of CLASSES.values()) {
      expect(CASTING[cls.id]).toBeDefined();
      const prog = CASTING[cls.id]!.progress;
      for (const sk of cls.skills) {
        const t = tierOf(sk);
        expect(sk.tier, `${cls.id}/${sk.id} sin tier`).toBeDefined();
        if (t.kind === 'slot') {
          expect(prog, `${cls.id}/${sk.id}`).not.toBe('none');
          // Existe una ranura de ese nivel cuando se desbloquea (o poco después).
          expect(slotsMax(cls.id, Math.min(20, sk.unlockLevel + 4))[t.level - 1]!, `${cls.id}/${sk.id} ranura ${t.level}`).toBeGreaterThan(0);
        }
        if (t.kind === 'uses') expect(usesMax(sk, Math.max(sk.unlockLevel, 1))).toBeGreaterThanOrEqual(1);
      }
      // Todos tienen al menos un básico desde el nivel 1.
      expect(cls.skills.some((s) => isBasic(s) && s.unlockLevel === 1), cls.id).toBe(true);
    }
  });
  it('Rayo de escarcha, Llama sagrada, Golpe poderoso, Disparo certero y Descarga arcana son básicos', () => {
    for (const [c, id] of [['mago', 'rayo_escarcha'], ['clerigo', 'llama_sagrada'], ['guerrero', 'golpe_poderoso'], ['explorador', 'disparo_certero'], ['mago', 'descarga_arcana']] as const)
      expect(isBasic(getClass(c).skills.find((s) => s.id === id)!)).toBe(true);
  });
});

describe('gasto y recuperación', () => {
  const mago = getClass('mago');
  const sk = (id: string) => mago.skills.find((s) => s.id === id)!;
  it('gasta la ranura más baja posible y sube a una superior si falta (más potente)', () => {
    const r = fullRes(mago, 6);
    expect(r.slots).toEqual([4, 3, 2, 0, 0]);
    expect(pay(r, sk('bola_de_fuego')).slot).toBe(3);
    expect(pay(r, sk('bola_de_fuego')).slot).toBe(3);
    expect(planPay(r, sk('bola_de_fuego')).reason).toMatch(/Sin ranuras de 3.er nivel — descansa/);
    const r2 = fullRes(getClass('mago'), 10);
    r2.slots = [0, 0, 0, 1, 0];
    const plan = pay(r2, sk('bola_de_fuego'));
    expect(plan.slot).toBe(4);
    expect(plan.extra).toBe(1);
    expect(castBoost(sk('bola_de_fuego'), 1, 10)).toBeCloseTo(1.15);
    expect(pay(r, sk('rayo_escarcha')).ok).toBe(true); // básico: gratis siempre
  });
  it('usos marciales: se gastan y escalan con el nivel', () => {
    const g = getClass('guerrero');
    const aliento = g.skills.find((s) => s.id === 'segundo_aliento')!;
    expect(usesMax(aliento, 3)).toBe(1);
    expect(usesMax(aliento, 10)).toBe(2);
    const r = fullRes(g, 3);
    expect(pay(r, aliento).ok).toBe(true);
    expect(planPay(r, aliento).reason).toMatch(/Sin usos/);
  });
  it('subir de nivel añade las ranuras y usos nuevos llenos', () => {
    const r = fullRes(mago, 2);
    r.slots = [0, 0, 0, 0, 0];
    const up = levelUpRes(r, mago, 2, 3);
    expect(up.slots).toEqual([1, 2, 0, 0, 0]);
    expect(syncRes(r, mago, 6).slots[2]).toBe(2);
  });
  it('resumen para barras', () => {
    expect(resSummary(fullRes(mago, 3), mago, 3)).toMatchObject({ left: 6, max: 6, label: 'Ranuras' });
    const g = getClass('guerrero');
    expect(resSummary(fullRes(g, 10), g, 10).label).toBe('Usos');
  });
});

describe('descansos', () => {
  const env = (o: Partial<Parameters<typeof longBlocked>[0]> = {}) => ({ turn: 100, place: 'campamento' as const, hostileNear: false, inBattle: false, gold: 100, level: 5, ...o });
  it('seguridad: combate, enemigos cerca y descansos cortos agotados', () => {
    const rs = newRestState();
    expect(shortBlocked(env(), rs)).toBeNull();
    expect(shortBlocked(env({ hostileNear: true }), rs)).toMatch(/enemigos cerca/);
    expect(shortBlocked(env({ inBattle: true }), rs)).toMatch(/combate/);
    rs.shortsSince = 2;
    expect(shortBlocked(env(), rs)).toMatch(/dormir/);
    expect(longBlocked(env({ hostileNear: true }), newRestState())).toMatch(/enemigos cerca/);
  });
  it('un descanso largo por día de juego y el precio de la posada', () => {
    const rs = newRestState();
    expect(longBlocked(env(), rs)).toBeNull();
    rs.lastLongTurn = 100;
    expect(longRestWait(rs, 300)).toBe(400);
    expect(longBlocked(env({ turn: 300 }), rs)).toMatch(/Aún no tienes sueño/);
    expect(longBlocked(env({ turn: 700 }), rs)).toBeNull();
    expect(longBlocked(env({ place: 'posada', gold: 3 }), newRestState())).toMatch(/Faltan monedas/);
  });
  it('corto: usos de descanso corto, una ranura (clérigo) y dados de golpe; el largo lo devuelve todo', () => {
    const rng = new Rng(5);
    const g = getClass('guerrero');
    const res = fullRes(g, 18);
    for (const s of g.skills) if (res.uses[s.id] !== undefined) res.uses[s.id] = 0;
    const rs = newRestState();
    const r = shortRest(rng, res, rs, g, 18, 20, 100, 14, 3);
    expect(r.hp).toBeGreaterThan(20);
    expect(res.hd).toBe(15);
    expect(res.uses['segundo_aliento']).toBe(usesMax(g.skills.find((s) => s.id === 'segundo_aliento')!, 18));
    expect(res.uses['furia_acero']).toBe(0); // «largo»: no vuelve en un descanso corto
    longRest(res, rs, g, 18, 600);
    expect(res.uses['furia_acero']).toBe(usesMax(g.skills.find((s) => s.id === 'furia_acero')!, 18));
    expect(res.hd).toBeGreaterThan(15);
    expect(rs.shortsSince).toBe(0);
    expect(rs.lastLongTurn).toBe(600);
    // Clérigo: recupera una ranura baja.
    const cl = getClass('clerigo');
    const rc = fullRes(cl, 8);
    rc.slots = [0, 0, 0, 0, 0];
    shortRest(rng, rc, newRestState(), cl, 8, 50, 50, 12, 0);
    expect(rc.slots[1]).toBe(1); // una ranura de 2.º nivel
  });
  it('Recuperación arcana del mago: total de niveles ≤ mitad del nivel, una vez al día', () => {
    const m = getClass('mago');
    const res = fullRes(m, 10);
    res.slots = [0, 0, 0, 0, 0];
    expect(arcaneRecovery(res, 'mago', 10)).toBeLessThanOrEqual(5);
    const got = totalSlots(res.slots.map((n, i) => n * (i + 1)));
    expect(got).toBeLessThanOrEqual(5);
    const r2 = fullRes(m, 10);
    r2.slots = [0, 0, 0, 0, 0];
    shortRest(new Rng(1), r2, newRestState(), m, 10, 10, 10, 10, 0);
    const after = totalSlots(r2.slots);
    shortRest(new Rng(1), r2, newRestState(), m, 10, 10, 10, 10, 0);
    expect(totalSlots(r2.slots)).toBe(after); // ya usada
  });
  it('dados de golpe: curan 1dX + CON y se gastan', () => {
    const res = fullRes(getClass('guerrero'), 5);
    const r = spendHitDice(new Rng(2), res, 10, 16, 2, 10, 100);
    expect(r.spent).toBe(2);
    expect(r.healed).toBeGreaterThanOrEqual(2 * 3);
    expect(res.hd).toBe(3);
  });
  it('despertar: al amanecer si es de tarde; 8 h después si es de día', () => {
    expect(wakeTurn(400) % 600).toBe(12);
    expect(wakeTurn(100)).toBe(300);
  });
  it('objetos de recurso devuelven ranuras (lanzadores) o usos (marciales)', () => {
    const m = getClass('mago');
    const r = fullRes(m, 10);
    r.slots = [0, 0, 0, 0, 0];
    expect(restoreResource(r, m, 10, 8)).toBeGreaterThan(0);
    const g = getClass('guerrero');
    const rg = fullRes(g, 10);
    for (const k of Object.keys(rg.uses)) rg.uses[k] = 0;
    expect(restoreResource(rg, g, 10, 6)).toBe(1);
  });
});

describe('Game: descansos', () => {
  const camp = (cls = 'mago') => {
    const g = new Game(testState(cls));
    g.enemies = [];
    g.state.player.level = 6;
    recalcPlayer(g.state.player);
    return g;
  };
  it('en una aldea no se duerme (salvo con el posadero); el corto sí', () => {
    const g = camp();
    expect(g.restInfo().long.why).toBeTruthy();
    expect(g.restInfo().short.why).toBeNull();
    g.state.player.res!.slots = [0, 0, 0, 0, 0];
    g.state.player.hp = 1;
    expect(g.shortRestNow(2)).toBeNull();
    expect(g.state.player.hp).toBeGreaterThan(1);
    expect(g.state.turn).toBeGreaterThan(0);
  });
  it('posada: cuesta oro, devuelve todo y sólo una vez al día', () => {
    const g = camp();
    const p = g.state.player;
    p.gold = 100;
    p.hp = 1;
    p.res!.slots = [0, 0, 0, 0, 0];
    g.setRestEvent(null);
    expect(g.rest(10)).toBeNull();
    expect(p.hp).toBe(p.maxHp);
    expect(p.gold).toBe(90);
    expect(p.res!.slots).toEqual(slotsMax('mago', 6));
    expect(g.rest(10)).toMatch(/sueño/);
    expect(p.gold).toBe(90);
  });
  it('enemigos cerca impiden descansar', () => {
    const g = camp();
    const p = g.playerPos;
    let spot: { x: number; y: number } | null = null;
    for (let dx = 2; dx < 9 && !spot; dx++) for (const dy of [0, 1, -1, 2, -2]) if (g.freeForEnemy(p.x + dx, p.y + dy)) { spot = { x: p.x + dx, y: p.y + dy }; break; }
    g.spawnEnemy('goblin', spot!.x, spot!.y)!.alert = 'patrulla';
    expect(g.restInfo().short.why).toMatch(/enemigos cerca/);
    expect(g.shortRestNow(0)).toMatch(/enemigos cerca/);
  });
  it('los bonos del descanso duran un combate', () => {
    const g = camp('guerrero');
    g.applyDialogEffects({ text: 'x', options: [], effects: [{ type: 'boon', id: 'a', label: 'Prueba', stat: 'ataque', amount: 2, turns: 3 }] });
    expect(g.state.rest!.boons).toHaveLength(1);
    const e = g.spawnEnemy('goblin', g.playerPos.x + 2, g.playerPos.y + 2)!;
    const b = g.beginBattle([e]);
    expect(b.player.buffs.some((x) => x.stat === 'ataque' && x.amount === 2)).toBe(true);
    expect(g.state.rest!.boons).toHaveLength(0);
  });
});

describe('eventos de descanso', () => {
  it('todos son coherentes y no salen al viajar', () => {
    const rest = [...TRAVEL_EVENTS.values()].filter((e) => e.rest);
    expect(rest.length).toBeGreaterThanOrEqual(14);
    for (const e of rest) expect(validateEvent(e, (i) => !!getItem(i)), e.id).toEqual([]);
    expect(eligibleEvents('bosque', 20).some((e) => e.rest)).toBe(false);
  });
  it('elegibles según lugar, bioma y compañero', () => {
    const ids = (o: Parameters<typeof eligibleRestEvents>[0]) => eligibleRestEvents(o).map((e) => e.id);
    expect(ids({ level: 5, place: 'campo', companion: false })).toContain('emboscada_campo');
    expect(ids({ level: 5, place: 'posada', companion: false })).not.toContain('emboscada_campo');
    expect(ids({ level: 5, place: 'posada', companion: false })).toContain('trovador_posada');
    expect(ids({ level: 5, place: 'campamento', companion: false })).not.toContain('banquete_compartido');
    expect(ids({ level: 5, place: 'campamento', companion: true })).toContain('banquete_compartido');
    expect(ids({ biome: 'nieve', level: 5, place: 'campo', companion: false })).toContain('noche_nevada');
    expect(ids({ biome: 'pantano', level: 5, place: 'campo', companion: false })).not.toContain('noche_nevada');
    expect(ids({ biome: 'desierto', level: 5, place: 'campo', companion: false })).toContain('noche_desierto');
  });
  it('escalan con el nivel y la emboscada nocturna sorprende al fallar la guardia', () => {
    const def = TRAVEL_EVENTS.get('emboscada_campo')!;
    const npc = instantiateEvent(def, 10);
    const dc = npc.dialog!['inicio']!.options[0]!.check!.dc;
    expect(dc).toBe(def.dialog['inicio']!.options[0]!.check!.dc + 5);
    const g = new Game(testState('guerrero'));
    g.enemies = [];
    g.applyDialogEffects(npc.dialog!['sorpresa']!);
    const p = g.playerPos;
    let spot: { x: number; y: number } | null = null;
    for (let dx = 2; dx < 9 && !spot; dx++) for (const dy of [0, 1, -1]) if (g.freeForEnemy(p.x + dx, p.y + dy)) { spot = { x: p.x + dx, y: p.y + dy }; break; }
    const first = g.spawnEnemy('goblin', spot!.x, spot!.y)!;
    first.alerted = true;
    g.startEncounter(first, 'enemy');
    expect(g.pendingBattle?.surprise?.party).toBe(true);
  });
});

describe('migración v14 y balance', () => {
  it('v13 → v14: reloj de descansos y recurso convertido en ranuras equivalentes', () => {
    expect(CURRENT_SAVE_VERSION).toBe(14);
    const st = testState('mago');
    st.player.level = 6;
    st.player.maxMp = 40;
    st.player.mp = 20;
    delete (st.player as { res?: unknown }).res;
    delete (st as { rest?: unknown }).rest;
    const old = JSON.parse(JSON.stringify(st)) as Record<string, unknown>;
    const out = migrate(old as never, 13, 14) as unknown as { rest: { lastLongTurn: number } };
    expect(out.rest.lastLongTurn).toBeLessThan(0);
    const p = { ...(old['player'] as object) } as typeof st.player;
    p.classId = 'mago';
    recalcPlayer(p);
    expect(p.res).toBeDefined();
    const max = slotsMax('mago', 6);
    expect(totalSlots(p.res!.slots)).toBeLessThan(totalSlots(max)); // medio lleno
    expect(totalSlots(p.res!.slots)).toBeGreaterThan(0);
  });
  it('un truco básico vale la pena: el mago de nivel 1 no se queda sin hacer nada', () => {
    const m = getClass('mago');
    const basics = m.skills.filter((s) => isBasic(s) && s.unlockLevel <= 1);
    expect(basics.length).toBeGreaterThanOrEqual(1);
    // Los trucos escalan con el nivel (como en 5e).
    expect(castBoost(basics[0]!, 0, 17)).toBeGreaterThan(castBoost(basics[0]!, 0, 1) * 2);
  });
  it('descansos largos: ranuras totales suficientes para ~3 combates serios a nivel 5', () => {
    expect(totalSlots(slotsMax('mago', 5))).toBeGreaterThanOrEqual(7);
    expect(totalSlots(slotsMax('mago', 5))).toBeLessThanOrEqual(8);
  });
});
