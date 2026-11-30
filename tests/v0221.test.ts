/** v0.22.1: señalización de criaturas vinculables (captureInfo pura). */
import { describe, expect, it } from 'vitest';
import { Rng } from '@/engine/rng';
import { addItem } from '@/game/items/inventory';
import { createItem } from '@/game/items/items';
import { Game } from '@/game/game';
import { captureOdds } from '@/game/pets/capture';
import { GOOD_CHANCE, captureInfo, toneOf, whyNot } from '@/game/pets/captureInfo';
import * as Pets from '@/game/pets/pets';
import { DEFAULT_SETTINGS } from '@/game/settings';
import { PET_SPECIES } from '@/data/registry';
import { testState } from './helpers';

const sp = [...PET_SPECIES.values()];
const common = sp.find((s) => s.rarity === 'comun')!;
const rare = sp.find((s) => s.rarity !== 'comun')!;
const wild = (id: string, hp: number, max = 10, shiny = false) => ({ def: { family: 'bestia', pet: { species: id, level: 3, shiny } }, hp, maxHp: max });

describe('captureInfo', () => {
  it('la probabilidad coincide con la regla real de captura', () => {
    const st = testState();
    st.player.level = 3;
    for (const hp of [10, 5, 2]) {
      void 0;
      const i = captureInfo(wild(common.id, hp), st);
      expect(i.capturable).toBe(true);
      expect(i.chance).toBeCloseTo(Math.min(0.95, Pets.captureChance('comun', hp / 10) + 0.08), 6); // sin notarte +8 %
      expect(i.rarity).toBe('comun');
    }
  });
  it('más débil = más probable; raras cuestan más', () => {
    const st = testState();
    expect(captureInfo(wild(common.id, 2), st).chance).toBeGreaterThan(captureInfo(wild(common.id, 10), st).chance);
    expect(captureInfo(wild(rare.id, 5), st).chance).toBeLessThan(captureInfo(wild(common.id, 5), st).chance);
  });
  it('sin pet no es vinculable y da motivo', () => {
    const st = testState();
    const mk = (family: string, boss = false) => ({ def: { family, boss }, hp: 5, maxHp: 5 });
    expect(captureInfo(mk('no-muerto'), st)).toMatchObject({ capturable: false, reason: 'es un no-muerto', chance: 0 });
    expect(whyNot({ family: 'humano', boss: true })).toBe('es un jefe');
    expect(captureInfo(mk('humano'), st).reason).toBe('es una persona');
  });
  it('nueva o ya la tienes', () => {
    const st = testState();
    expect(captureInfo(wild(common.id, 5), st).collection).toBe('nueva');
    st.pets.caught.push(common.id);
    const i = captureInfo(wild(common.id, 5), st);
    expect(i.owned).toBe(true);
    expect(i.collection).toBe('ya');
  });
  it('runa, buen momento y brillante', () => {
    const st = testState();
    expect(captureInfo(wild(common.id, 1), st).hasRune).toBe(false);
    expect(captureInfo(wild(common.id, 1), st).tip).toMatch(/Runa/);
    const i = captureInfo(wild(common.id, 1), st);
    expect(i.goodMoment).toBe(i.chance >= GOOD_CHANCE);
    expect(captureInfo(wild(common.id, 5, 10, true), st).shiny).toBe(true);
    addItem(st.player, createItem('runa_vinculo', 'comun', new Rng(1), { qty: 2 }));
    expect(captureInfo(wild(common.id, 1), st).hasRune).toBe(true);
  });
  it('tonos y ajuste por defecto', () => {
    expect(toneOf(0.9)).toBe('alta');
    expect(toneOf(0.4)).toBe('media');
    expect(toneOf(0.1)).toBe('baja');
    expect(DEFAULT_SETTINGS.showBindable).toBe(true);
  });
});

const odds = (o: Partial<Parameters<typeof captureOdds>[0]> = {}) => captureOdds({ rarity: 'comun', hpRatio: 0.5, level: 3, playerLevel: 3, ...o });
describe('probabilidad con modificadores', () => {
  it('base = PV y rareza; dormida, estados y runa suman', () => {
    expect(odds().chance).toBeCloseTo(Pets.captureChance('comun', 0.5), 6);
    const sleep = odds({ alert: 'dormido' });
    expect(sleep.chance).toBeCloseTo(odds().chance + 0.3, 6);
    expect(sleep.parts[0]).toMatchObject({ label: 'Dormida', delta: 0.3 });
    expect(odds({ statuses: ['aturdido', 'ralentizado', 'veneno'] }).chance).toBeGreaterThan(odds().chance);
    expect(odds({ runeBonus: 0.1 }).chance).toBeCloseTo(odds().chance + 0.1, 6);
  });
  it('nivel superior penaliza, muy superior es casi imposible, inferior ayuda', () => {
    expect(odds({ level: 6 }).chance).toBeLessThan(odds().chance);
    expect(odds({ level: 1 }).chance).toBeGreaterThan(odds().chance);
    const h = odds({ level: 12, hpRatio: 0.05, alert: 'dormido' });
    expect(h.hopeless).toBe(true);
    expect(h.chance).toBeLessThanOrEqual(0.12);
  });
  it('siempre entre 2 % y 95 %', () => {
    expect(odds({ hpRatio: 0, alert: 'dormido', runeBonus: 0.3, level: 1 }).chance).toBeLessThanOrEqual(0.95);
    expect(odds({ level: 9, hpRatio: 1, rarity: 'epico' }).chance).toBeGreaterThanOrEqual(0.02);
  });
});

describe('vincular desde el mapa', () => {
  const mkGame = (next?: number) => {
    const g = new Game(testState());
    g.enemies = [];
    if (next !== undefined) (g as unknown as { rng: { next(): number } }).rng.next = () => next;
    const p = g.playerPos;
    const spot = [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2]].map(([dx, dy]) => ({ x: p.x + dx!, y: p.y + dy! })).find((q) => g.freeForEnemy(q.x, q.y) && g.los(p, q))!;
    return { g, spot };
  };
  const rune = (g: Game, n = 2) => addItem(g.state.player, createItem('runa_vinculo', 'comun', new Rng(1), { qty: n }));
  const act = (g: Game) => g.mapActions().find((a) => a.bind);
  it('sin runa no hay acción; con runa sólo apunta a criaturas vinculables', () => {
    const { g, spot } = mkGame();
    expect(act(g)).toBeUndefined();
    rune(g);
    const a = act(g)!;
    expect(a.name).toBe('Vincular');
    expect(g.startAim(a)).toMatch(/Nadie a tiro/);
    g.spawnEnemy('esqueleto', spot.x, spot.y);
    expect(g.actionTargets(a)).toHaveLength(0);
    const w = g.spawnWildPet('guijarrin', { x: spot.x, y: spot.y + 1 }) ?? g.spawnWildPet('guijarrin', { x: spot.x + 1, y: spot.y });
    if (w) expect(g.actionTargets(a).every((e) => !!e.def.pet)).toBe(true);
  });
  const finish = (g: Game) => { for (let i = 0; i < 200 && g.mapCap; i++) { g.update(0.1); if (g.mapCap && g.mapCap.t > g.mapCap.tl.at.result + 1.6) g.skipMapCap(); } };
  it('éxito: consume una runa, la criatura va al equipo y no queda enemigo (cinemática en el mapa)', () => {
    const { g, spot } = mkGame(0);
    rune(g, 2);
    const e = g.spawnWildPet('guijarrin', spot)!;
    e.hp = 1;
    expect(g.startAim(act(g)!)).toBeNull();
    expect(g.aim?.target).toBe(e);
    expect(g.castFromMap()).toBeNull();
    expect(e.bindAlert).toBeDefined();
    expect(g.mapCap).not.toBeNull();
    expect(g.pendingBattle).toBeNull();
    finish(g);
    expect(g.state.pets.team[0]?.species).toBe('guijarrin');
    expect(g.state.player.inventory.find((x) => x.id === 'runa_vinculo')?.qty).toBe(1);
    expect(g.enemies).not.toContain(e);
  });
  it('fallo: la runa se pierde, la bestia sigue viva y se entra en batalla sin sorpresa', () => {
    const { g, spot } = mkGame(0.999);
    rune(g, 1);
    const e = g.spawnWildPet('guijarrin', spot)!;
    g.startAim(act(g)!);
    expect(g.castFromMap()).toBeNull();
    finish(g);
    expect(g.state.pets.team).toHaveLength(0);
    expect(g.state.player.inventory.some((x) => x.id === 'runa_vinculo')).toBe(false);
    expect(e.hp).toBeGreaterThan(0);
    expect(g.pendingBattle?.enemies).toContain(e);
    expect(g.pendingBattle?.surprise).toBeUndefined();
  });
});
