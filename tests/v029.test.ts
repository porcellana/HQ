/** v0.29.0: escala de runas, usar la runa desde la Mochila, cinemática de captura sobre el mapa. */
import { describe, expect, it } from 'vitest';
import { Rng } from '@/engine/rng';
import { ITEMS, PET_SPECIES } from '@/data/registry';
import { addItem } from '@/game/items/inventory';
import { createItem, itemDef, itemValue } from '@/game/items/items';
import { Game } from '@/game/game';
import { captureOdds, attemptCapture } from '@/game/pets/capture';
import { recommendRune, runeChoices } from '@/game/pets/captureInfo';
import { runeSpec, runesOf, type RuneSpec } from '@/game/pets/runes';
import * as Pets from '@/game/pets/pets';
import { mapCapFrame, mapTimeline } from '@/gfx/world3d/mapcap';
import { testState } from './helpers';

const spec = (id: string): RuneSpec => runeSpec(ITEMS.get(id)!)!;
const RUNES = [...ITEMS.values()].filter((d) => d.use?.bind);
const giveRune = (g: Game, id: string, n = 1) => addItem(g.state.player, createItem(id, 'comun', new Rng(1), { qty: n }));

const mk = (next?: number) => {
  const g = new Game(testState());
  g.enemies = [];
  if (next !== undefined) (g as unknown as { rng: { next(): number } }).rng.next = () => next;
  const p = g.playerPos;
  const spots = [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, 2], [2, -2], [-2, -2]].map(([dx, dy]) => ({ x: p.x + dx!, y: p.y + dy! })).filter((q) => g.freeForEnemy(q.x, q.y) && g.los(p, q));
  return { g, spots };
};
const runeUid = (g: Game): string => g.state.player.inventory.find((x) => x.id.startsWith('runa_vinculo'))!.uid;
const run = (g: Game) => { for (let i = 0; i < 300 && g.mapCap; i++) g.update(0.1); };

describe('escala de runas (datos)', () => {
  it('hay una escala común→legendaria con ids únicos, icono y rareza fija', () => {
    expect(RUNES.length).toBeGreaterThanOrEqual(15);
    const tiers = new Set(RUNES.map((d) => d.use!.bindTier));
    for (const t of [1, 2, 3, 4, 5]) expect(tiers.has(t)).toBe(true);
    const rar = new Set(RUNES.map((d) => d.fixedRarity ?? 'comun'));
    for (const r of ['comun', 'poco_comun', 'raro', 'epico', 'legendario']) expect(rar.has(r as 'comun')).toBe(true);
    for (const d of RUNES) { expect(d.icon.shape.startsWith('runa_')).toBe(true); expect(d.description).toBeTruthy(); }
  });
  it('las runas mejores valen más, llegan más lejos y aguantan más nivel', () => {
    const order = ['runa_vinculo', 'runa_vinculo_plata', 'runa_vinculo_oro', 'runa_vinculo_abismo', 'runa_vinculo_primigenia'].map(spec);
    for (let i = 1; i < order.length; i++) {
      expect(order[i]!.bonus).toBeGreaterThan(order[i - 1]!.bonus);
      expect(order[i]!.floor).toBeGreaterThan(order[i - 1]!.floor);
      expect(order[i]!.levels).toBeGreaterThan(order[i - 1]!.levels);
      expect(ITEMS.get(order[i]!.id)!.value).toBeGreaterThan(ITEMS.get(order[i - 1]!.id)!.value);
    }
    expect(spec('runa_vinculo_oro').reach).toBeGreaterThan(spec('runa_vinculo').reach);
  });
  it('la rareza fija se respeta al crear y no multiplica el precio', () => {
    const it = createItem('runa_vinculo_oro', 'comun', new Rng(1));
    expect(it.rarity).toBe('raro');
    expect(itemValue(it)).toBe(itemDef(it).value);
  });
});

describe('probabilidad con runa', () => {
  const base = { rarity: 'raro' as const, hpRatio: 0.5, level: 5, playerLevel: 5 };
  it('el bonus, el mínimo y el nombre de la runa salen en el desglose', () => {
    const o = captureOdds({ ...base, rune: spec('runa_vinculo_oro') });
    expect(o.rune).toBe('Runa de oro');
    expect(o.parts.some((p) => p.label === 'Runa de oro' && p.delta === 0.16)).toBe(true);
    expect(o.chance).toBeGreaterThan(captureOdds(base).chance);
    expect(captureOdds({ ...base, hpRatio: 0.45, rune: spec('runa_vinculo_abismo') }).chance).toBeGreaterThanOrEqual(0.78);
  });
  it('especializadas: calma (dormida), caza (PV bajos) y tipo', () => {
    const calma = spec('runa_calma'), caza = spec('runa_caza');
    expect(captureOdds({ ...base, alert: 'dormido', rune: calma }).chance).toBeGreaterThan(captureOdds({ ...base, alert: 'dormido', rune: spec('runa_vinculo') }).chance + 0.2);
    expect(captureOdds({ ...base, rune: calma }).parts.some((p) => p.label === 'Calma')).toBe(false);
    expect(captureOdds({ ...base, hpRatio: 0.3, rune: caza }).parts.some((p) => p.label === 'Presa debilitada')).toBe(true);
    expect(captureOdds({ ...base, hpRatio: 0.9, rune: caza }).parts.some((p) => p.label === 'Presa debilitada')).toBe(false);
    const t = spec('runa_tipo_fuego');
    expect(captureOdds({ ...base, petType: 'fuego', rune: t }).chance).toBeGreaterThan(captureOdds({ ...base, petType: 'agua', rune: t }).chance + 0.15);
  });
  it('límite de nivel: la runa mejor penaliza menos a una criatura de nivel superior', () => {
    const hi = { ...base, level: 11 };
    const a = captureOdds({ ...hi, rune: spec('runa_vinculo') }), b = captureOdds({ ...hi, rune: spec('runa_vinculo_oro') });
    expect(b.chance).toBeGreaterThan(a.chance);
    const hopeless = { ...base, level: 14, hpRatio: 0.1 };
    expect(captureOdds({ ...hopeless, rune: spec('runa_vinculo') }).hopeless).toBe(true);
    expect(captureOdds({ ...hopeless, rune: spec('runa_vinculo_abismo') }).hopeless).toBe(false);
  });
  const sim = (rarity: 'comun' | 'raro' | 'epico', hpRatio: number, rune: RuneSpec | undefined, n = 4000): number => {
    const o = captureOdds({ rarity, hpRatio, level: 5, playerLevel: 5, ...(rune ? { rune } : {}) });
    const rng = new Rng(77);
    const sp = [...PET_SPECIES.values()].find((s) => s.rarity === rarity)!;
    let ok = 0;
    for (let i = 0; i < n; i++) if (attemptCapture({ pets: Pets.emptyPets(), species: sp, level: 5, shiny: false, hpRatio, chance: o.chance, rng, now: 0 }).success) ok++;
    return ok / n;
  };
  it('equilibrio: la básica vale para comunes débiles; raras y épicas piden runas mejores', () => {
    const basic = spec('runa_vinculo');
    expect(sim('comun', 0.15, basic)).toBeGreaterThan(0.65);
    expect(sim('comun', 1, basic)).toBeLessThan(0.3);
    expect(sim('epico', 1, basic)).toBeLessThan(0.15);
    expect(sim('epico', 0.5, basic)).toBeLessThan(0.45);
    expect(sim('epico', 1, spec('runa_vinculo_abismo'))).toBeGreaterThan(sim('epico', 1, basic) + 0.2);
    expect(sim('epico', 0.4, spec('runa_vinculo_abismo'))).toBeGreaterThan(0.75);
    expect(sim('raro', 0.4, spec('runa_vinculo_oro'))).toBeGreaterThan(sim('raro', 0.4, basic) + 0.08);
    expect(sim('epico', 0.4, spec('runa_vinculo_primigenia'))).toBeGreaterThan(0.88);
  });
});

describe('elegir runa', () => {
  it('runeChoices ordena por nivel y recomienda la más barata que casi iguala a la mejor', () => {
    const { g } = mk();
    giveRune(g, 'runa_vinculo', 3); giveRune(g, 'runa_vinculo_oro', 1); giveRune(g, 'runa_vinculo_plata', 2);
    const foe = { def: { family: 'bestia', level: 5, pet: { species: [...PET_SPECIES.values()].find((s) => s.rarity === 'comun')!.id, level: 5 } }, hp: 1, maxHp: 10 };
    const ch = runeChoices(foe as never, g.state);
    expect(ch.map((c) => c.spec.id)[0]).toBe('runa_vinculo_oro');
    expect(ch.filter((c) => c.recommended)).toHaveLength(1);
    // PV mínimos: todas rondan el mismo valor → gana la básica (no malgastar).
    expect(recommendRune(foe as never, g.state)!.spec.id).not.toBe('runa_vinculo_abismo');
    const epic = { def: { family: 'bestia', level: 5, pet: { species: [...PET_SPECIES.values()].find((s) => s.rarity === 'epico')!.id, level: 5 } }, hp: 10, maxHp: 10 };
    expect(recommendRune(epic as never, g.state)!.spec.id).toBe('runa_vinculo_oro');
    expect(runesOf(g.state)).toHaveLength(3);
  });
  it('el selector del apuntado cambia la runa y se usa al lanzar', () => {
    const { g, spots } = mk(0);
    giveRune(g, 'runa_vinculo', 2); giveRune(g, 'runa_vinculo_plata', 2);
    const e = g.spawnWildPet('guijarrin', spots[0]!)!;
    e.hp = 1;
    g.startAim(g.mapActions().find((a) => a.bind)!);
    expect(g.aim?.target).toBe(e);
    const basic = g.state.player.inventory.find((x) => x.id === 'runa_vinculo')!.uid;
    g.setAimRune(basic);
    expect(g.aim?.runeUid).toBe(basic);
    expect(g.castFromMap()).toBeNull();
    expect(g.mapCap?.rune.id).toBe('runa_vinculo');
    run(g);
    expect(g.state.player.inventory.find((x) => x.id === 'runa_vinculo')?.qty).toBe(1);
    expect(g.state.player.inventory.find((x) => x.id === 'runa_vinculo_plata')?.qty).toBe(2);
  });
  it('la red de luz no se pierde al fallar (sí al acertar)', () => {
    const f = mk(0.999);
    giveRune(f.g, 'runa_red_luz', 1);
    f.g.spawnWildPet('guijarrin', f.spots[0]!);
    f.g.startAim(f.g.mapActions().find((a) => a.bind)!);
    f.g.castFromMap();
    expect(f.g.state.player.inventory.find((x) => x.id === 'runa_red_luz')?.qty).toBe(1);
    const s = mk(0);
    giveRune(s.g, 'runa_red_luz', 1);
    const e = s.g.spawnWildPet('guijarrin', s.spots[0]!)!; e.hp = 1;
    s.g.startAim(s.g.mapActions().find((a) => a.bind)!);
    s.g.castFromMap();
    expect(s.g.state.player.inventory.some((x) => x.id === 'runa_red_luz')).toBe(false);
  });
});

describe('Usar una runa desde la Mochila', () => {
  it('con una criatura vinculable a tiro entra en modo apuntar y lanza solo tras el encuadre', () => {
    const { g, spots } = mk(0);
    giveRune(g, 'runa_vinculo', 2);
    const e = g.spawnWildPet('guijarrin', spots[0]!)!; e.hp = 2;
    const uid = g.state.player.inventory.find((x) => x.id === 'runa_vinculo')!.uid;
    expect(g.useRune(uid)).toEqual({ started: true, msg: null });
    expect(g.aim?.target).toBe(e);
    expect(g.aim?.act.bind).toBe(true);
    expect(g.aim?.auto).toBeGreaterThan(0);
    expect(g.mapCap).toBeNull();
    for (let i = 0; i < 20 && !g.mapCap; i++) g.update(0.1);
    expect(g.mapCap).not.toBeNull();
    expect(g.pendingBattle).toBeNull();
  });
  it('useItem sobre una runa hace lo mismo (ya no devuelve «se usa en batalla»)', () => {
    const { g, spots } = mk(0);
    giveRune(g, 'runa_vinculo', 1);
    g.spawnWildPet('guijarrin', spots[0]!);
    const uid = g.state.player.inventory.find((x) => x.id === 'runa_vinculo')!.uid;
    expect(g.useItem(uid)).toBeNull();
    expect(g.aim).not.toBeNull();
  });
  it('varias criaturas: se preselecciona la de mejor probabilidad y no lanza sola', () => {
    const { g, spots } = mk(0);
    giveRune(g, 'runa_vinculo', 3);
    const a = g.spawnWildPet('guijarrin', spots[0]!)!, b = g.spawnWildPet('guijarrin', spots[1]!)!;
    a.hp = a.maxHp; b.hp = 1;
    const uid = runeUid(g);
    expect(g.useRune(uid).started).toBe(true);
    expect(g.aim?.target).toBe(b);
    expect(g.aim?.auto).toBeUndefined();
    g.tapTile(a.x, a.y);
    expect(g.aim?.target).toBe(a);
  });
  it('sin criaturas: mensaje claro', () => {
    const { g } = mk();
    giveRune(g, 'runa_vinculo', 1);
    const r = g.useRune(runeUid(g));
    expect(r.started).toBe(false);
    expect(r.msg).toMatch(/No hay criaturas vinculables/);
    expect(g.aim).toBeNull();
  });
  it('criaturas no vinculables: lo dice y explica por qué', () => {
    const { g, spots } = mk();
    giveRune(g, 'runa_vinculo', 1);
    g.spawnEnemy('esqueleto', spots[0]!.x, spots[0]!.y);
    const r = g.useRune(runeUid(g));
    expect(r.started).toBe(false);
    expect(r.msg).toMatch(/no se pueden vincular/);
    expect(r.msg).toMatch(/no-muerto/);
  });
  it('vinculable pero lejos: distancia y dirección, con anillo de pista', () => {
    const { g } = mk();
    giveRune(g, 'runa_vinculo', 1);
    const p = g.playerPos;
    let far = null;
    for (let d = 8; d < 14 && !far; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]] as const) if (!far && g.freeForEnemy(p.x + dx, p.y + dy)) far = { x: p.x + dx, y: p.y + dy };
    expect(far).not.toBeNull();
    g.spawnWildPet('guijarrin', far!);
    const r = g.useRune(runeUid(g));
    expect(r.started).toBe(false);
    expect(r.msg).toMatch(/casillas al (este|oeste|norte|sur)/);
    expect(r.msg).toMatch(/Acércate|línea de visión/);
    expect(g.preview?.bind).toBe(true);
  });
  it('una runa de más alcance llega a quien la básica no', () => {
    const { g } = mk();
    giveRune(g, 'runa_vinculo', 1); giveRune(g, 'runa_vinculo_oro', 1);
    const p = g.playerPos;
    const spot = [[6, 0], [-6, 0], [0, 6], [0, -6]].map(([dx, dy]) => ({ x: p.x + dx!, y: p.y + dy! })).find((q) => g.freeForEnemy(q.x, q.y) && g.los(p, q));
    if (!spot) return;
    g.spawnWildPet('guijarrin', spot);
    const inv = g.state.player.inventory;
    expect(g.useRune(inv.find((x) => x.id === 'runa_vinculo')!.uid).started).toBe(false);
    expect(g.useRune(inv.find((x) => x.id === 'runa_vinculo_oro')!.uid).started).toBe(true);
  });
});

describe('cinemática sobre el mapa', () => {
  const geo = { hand: [0, 1, 0] as [number, number, number], chest: [5, 0.6, 0] as [number, number, number], ground: [5, 0, 0] as [number, number, number] };
  it('el resultado dura ≥ 1,5 s en todos los modos y las fases se encadenan', () => {
    for (const mode of ['completa', 'corta', 'sin'] as const) for (const sh of [1, 2, 3] as const) {
      const tl = mapTimeline(sh, mode);
      expect(tl.result).toBeGreaterThanOrEqual(1.5);
      expect(tl.at.total).toBeCloseTo(tl.at.result + tl.result, 6);
      if (mode === 'sin') expect(tl.at.result).toBe(0);
    }
    expect(mapTimeline(3, 'completa').at.total).toBeGreaterThan(mapTimeline(3, 'corta').at.total);
  });
  it('la runa vuela de la mano a la bestia, cae al suelo y la bestia vuelve en el fallo', () => {
    const plan = { mode: 'completa' as const, shakes: 2 as const, success: false, chance: 0.3 };
    const tl = mapTimeline(2, 'completa');
    const f0 = mapCapFrame(plan, 0.01, geo);
    expect(f0.phase).toBe('frame');
    expect(f0.orb.vis).toBe(true);
    const mid = mapCapFrame(plan, tl.at.throwT + tl.throwT * 0.5, geo);
    expect(mid.phase).toBe('throw');
    expect(mid.orb.pos[0]).toBeGreaterThan(0.5);
    expect(mid.orb.pos[1]).toBeGreaterThan(1.2);
    const ab = mapCapFrame(plan, tl.at.absorb + tl.absorb * 0.9, geo);
    expect(ab.foe.scale).toBeLessThan(0.3);
    const sh = mapCapFrame(plan, tl.at.shake + 0.2, geo);
    expect(sh.foe.hidden).toBe(true);
    expect(sh.orb.pos[1]).toBeCloseTo(0.2, 1);
    const res = mapCapFrame(plan, tl.at.result + 1, geo);
    expect(res.inResult).toBe(true);
    expect(res.shardK).toBeGreaterThan(0);
    expect(res.foe.hidden).toBe(false);
    expect(res.foe.angry).toBeGreaterThan(0.5);
    expect(res.ringK).toBe(-1);
  });
  it('éxito: anillo y mascota; la bestia no reaparece', () => {
    const plan = { mode: 'corta' as const, shakes: 3 as const, success: true, chance: 0.8 };
    const tl = mapTimeline(3, 'corta');
    const res = mapCapFrame(plan, tl.at.result + 0.8, geo);
    expect(res.ringK).toBeGreaterThan(0);
    expect(res.petK).toBeGreaterThan(0);
    expect(res.foe.hidden).toBe(true);
    expect(res.shardK).toBe(-1);
    expect(mapCapFrame(plan, 0.1, geo).camK).toBeGreaterThan(0);
  });
  it('Game: cartel ≥ 1,5 s; un toque salta al resultado y otro lo cierra sólo pasado ese tiempo', () => {
    const { g, spots } = mk(0);
    giveRune(g, 'runa_vinculo', 1);
    const e = g.spawnWildPet('guijarrin', spots[0]!)!; e.hp = 1;
    g.startAim(g.mapActions().find((a) => a.bind)!);
    const seen: string[] = [];
    g.events.on('mapCapResult', () => seen.push('res'));
    g.events.on('mapCapEnd', () => seen.push('end'));
    g.castFromMap();
    g.update(0.05);
    g.skipMapCap();
    expect(g.mapCap!.t).toBeGreaterThanOrEqual(g.mapCap!.tl.at.result);
    expect(seen).toEqual(['res']);
    g.skipMapCap();
    expect(g.mapCap).not.toBeNull();
    g.update(1.0);
    g.skipMapCap();
    expect(g.mapCap).not.toBeNull();
    g.update(0.6);
    g.skipMapCap();
    expect(g.mapCap).toBeNull();
    expect(seen).toEqual(['res', 'end']);
  });
  it('en modo «sin» sólo hay cartel (sin animación) y también resuelve', () => {
    const { g, spots } = mk(0.999);
    g.captureMode = 'sin';
    giveRune(g, 'runa_vinculo', 1);
    const e = g.spawnWildPet('guijarrin', spots[0]!)!;
    g.startAim(g.mapActions().find((a) => a.bind)!);
    g.castFromMap();
    expect(g.mapCap!.tl.at.result).toBe(0);
    run(g);
    expect(g.mapCap).toBeNull();
    expect(g.pendingBattle?.enemies).toContain(e);
  });
});
