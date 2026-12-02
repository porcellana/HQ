/** v0.38: mochilas, bolsas especializadas, capacidad, botín sin pérdidas y tiendas. */
import { describe, expect, it } from 'vitest';
import { ITEMS, LOOT_TABLES, SHOPS } from '@/data/registry';
import { Rng } from '@/engine/rng';
import { Game } from '@/game/game';
import { bagPrice } from '@/game/economy/curve';
import { buy, ensureStock, sell, sellsBags } from '@/game/economy/shop';
import { BASE_SLOTS, addItem, bagCatOf, bagGain, capacity, consolidate, equip, excessIfEquipped, overflowOf, pocketCaps, sortInventory, unequip, usageOf } from '@/game/items/inventory';
import { createItem, itemDef, itemValue } from '@/game/items/items';
import { generateCell } from '@/game/world/procgen/generate';
import { ensureBagStock } from '@/game/world/procgen/bagstock';
import { fillState, matchesBagFilter } from '@/ui/inventory';
import { ICON_SHAPES } from '@/gfx/items';
import { testState } from './helpers';

const mk = (id: string, qty = 1) => createItem(id, 'comun', new Rng(1), { qty });
const BAGS = [...ITEMS.values()].filter((d) => d.kind === 'mochila');
const PACKS = BAGS.filter((d) => d.slot === 'mochila').sort((a, b) => a.bag!.total! - b.bag!.total!);

describe('capacidad y mochilas', () => {
  it('la base es ≥ 30 y las mochilas escalan (36…200) con precio por curva', () => {
    expect(BASE_SLOTS).toBeGreaterThanOrEqual(30);
    expect(PACKS.map((d) => d.bag!.total)).toEqual([36, 45, 55, 70, 85, 105, 135, 200]);
    for (const d of BAGS) {
      expect(ICON_SHAPES).toContain(d.icon.shape);
      expect(d.fixedRarity).toBeTruthy();
    }
    let prev = 0;
    for (const d of PACKS) { expect(d.value).toBe(bagPrice(d.bag!.total! - BASE_SLOTS)); expect(d.value).toBeGreaterThan(prev); prev = d.value; }
    expect(PACKS[0]!.value).toBeLessThanOrEqual(60);
    expect(PACKS[7]!.value).toBeGreaterThan(15000);
  });
  it('sin mochila caben 30 pilas; con mochila, su total', () => {
    const s = testState();
    const p = s.player;
    p.inventory = [];
    expect(capacity(p)).toBe(30);
    for (let i = 0; i < 40; i++) addItem(p, mk('daga'));
    expect(p.inventory).toHaveLength(30);
    const bag = mk('mochila_viaje');
    p.inventory.splice(0, 1, bag);
    expect(equip(p, bag.uid)).toBeNull();
    expect(capacity(p)).toBe(45);
    for (let i = 0; i < 40; i++) addItem(p, mk('espada_larga'));
    expect(p.inventory).toHaveLength(45);
  });
  it('bolsas especializadas: sólo admiten su tipo y se suman al total', () => {
    const s = testState();
    const p = s.player;
    p.inventory = [];
    const b = mk('bolsa_runas');
    p.inventory.push(b);
    expect(equip(p, b.uid)).toBeNull();
    expect(pocketCaps(p).runa).toBe(8);
    expect(capacity(p)).toBe(38);
    // Llena el uso general con armas: las runas siguen cabiendo en su bolsa.
    for (let i = 0; i < 40; i++) addItem(p, mk('daga'));
    expect(p.inventory.length).toBe(30);
    for (const id of ['runa_vinculo', 'runa_vinculo_plata', 'runa_vinculo_oro']) expect(addItem(p, mk(id, 3))).toBe(0);
    expect(usageOf(p, p.inventory).cats.runa.used).toBe(3);
    // Pociones NO caben en la bolsa de runas.
    expect(addItem(p, mk('pocion_curacion', 2))).toBe(2);
    expect(bagCatOf(itemDef(mk('bomba_fuego')))).toBe('municion');
  });
  it('cambiar a una mochila menor se bloquea y se informa del exceso', () => {
    const s = testState();
    const p = s.player;
    p.inventory = [];
    const big = mk('mochila_aventurero');
    p.inventory.push(big);
    equip(p, big.uid);
    for (let i = 0; i < 70; i++) addItem(p, mk('daga'));
    expect(p.inventory.length).toBeGreaterThan(40);
    const small = mk('bolsa_tela');
    p.inventory.push(small);
    const ex = excessIfEquipped(p, small.uid);
    expect(ex).toBeGreaterThan(0);
    expect(equip(p, small.uid)).toMatch(/sobran/);
    expect(p.equipment.mochila?.id).toBe('mochila_aventurero');
    expect(unequip(p, 'mochila')).toMatch(/sobran/);
    // Tras soltar el exceso, el cambio es posible.
    const drop = p.inventory.filter((x) => x.id === 'daga').slice(0, ex);
    p.inventory = p.inventory.filter((x) => !drop.includes(x));
    expect(overflowOf({ equipment: { mochila: small } }, p.inventory.filter((x) => x !== small).concat(big))).toBe(0);
    expect(equip(p, small.uid)).toBeNull();
    expect(p.equipment.mochila?.id).toBe('bolsa_tela');
    expect(p.inventory.some((x) => x.id === 'mochila_aventurero')).toBe(true);
  });
  it('bagGain compara huecos y los bolsillos cuentan', () => {
    const s = testState();
    const p = s.player;
    expect(bagGain(p, mk('mochila_viaje'))).toBe(15);
    expect(bagGain(p, mk('bolsa_sin_fondo'))).toBe(200 - 30 + 40);
    expect(bagGain(p, mk('cinturon_pociones'))).toBe(8);
  });
});

describe('apilado y nuevos maxStack', () => {
  it('pociones 20, comida 50, runas 30, materiales 99', () => {
    expect(ITEMS.get('pocion_curacion')!.maxStack).toBe(20);
    expect(ITEMS.get('pan')!.maxStack).toBe(50);
    expect(ITEMS.get('runa_vinculo')!.maxStack).toBe(30);
    expect(ITEMS.get('lingote_hierro')!.maxStack).toBe(99);
    const s = testState();
    const p = s.player;
    p.inventory = [];
    expect(addItem(p, mk('lingote_hierro', 150))).toBe(0);
    expect(p.inventory.map((x) => x.qty)).toEqual([99, 51]);
  });
  it('apilar y ordenar libera huecos', () => {
    const s = testState();
    const p = s.player;
    p.inventory = [{ ...mk('pan', 10), uid: 'a' }, { ...mk('daga'), uid: 'b' }, { ...mk('pan', 12), uid: 'c' }];
    expect(consolidate(p)).toBe(1);
    sortInventory(p, 'tipo');
    expect(p.inventory.find((x) => x.id === 'pan')!.qty).toBe(22);
    expect(p.inventory[0]!.id).toBe('daga');
  });
});

describe('botín con la mochila llena', () => {
  it('no se pierde: queda en el suelo con aviso y se recoge al hacer sitio', () => {
    const g = new Game(testState());
    const p = g.state.player;
    p.inventory = [];
    for (let i = 0; i < 30; i++) addItem(p, mk('daga'));
    expect(usageOf(p, p.inventory).general).toBe(30);
    const msgs: string[] = [];
    g.events.on('message', (m) => msgs.push(m.text));
    g.dropLoot(g.playerPos.x, g.playerPos.y, [mk('espada_larga')], 0);
    (g as unknown as { pickupHere(): void }).pickupHere();
    expect(msgs.some((m) => /llena/i.test(m))).toBe(true);
    expect(g.ground.some((l) => l.items.some((x) => x.id === 'espada_larga'))).toBe(true);
    p.inventory.pop();
    (g as unknown as { pickupHere(): void }).pickupHere();
    expect(p.inventory.some((x) => x.id === 'espada_larga')).toBe(true);
  });
  it('el resultado de batalla devuelve lo que no cupo', () => {
    const g = new Game(testState());
    const p = g.state.player;
    p.inventory = [];
    for (let i = 0; i < 30; i++) addItem(p, mk('daga'));
    const rest = addItem(p, mk('pocion_curacion', 3));
    expect(rest).toBe(3);
  });
  it('equipDroppingExcess suelta lo más barato y cambia', () => {
    const g = new Game(testState());
    const p = g.state.player;
    p.inventory = [];
    const big = mk('mochila_viaje');
    p.inventory.push(big);
    g.equipItem(big.uid);
    for (let i = 0; i < 44; i++) addItem(p, mk(i % 2 ? 'daga' : 'espada_larga'));
    const small = mk('bolsa_tela');
    p.inventory.push(small);
    const n = g.bagExcess(small.uid);
    expect(n).toBeGreaterThan(0);
    expect(g.equipDroppingExcess(small.uid)).toBeNull();
    expect(p.equipment.mochila?.id).toBe('bolsa_tela');
    expect(g.ground.reduce((a, l) => a + l.items.length, 0)).toBe(n);
  });
});

describe('tiendas y botín', () => {
  it('comprar y vender una mochila', () => {
    const s = testState();
    const t = { turn: 0, seed: 3, shops: {} } as never;
    const p = s.player;
    p.gold = 5000;
    const st = ensureStock(t, 'tienda_brumaroja');
    const bag = st.items.find((x) => x.id === 'bolsa_tela')!;
    expect(bag).toBeTruthy();
    expect(buy(t, 'tienda_brumaroja', p, 10, bag.uid, 1)).toBeNull();
    const mine = p.inventory.find((x) => x.id === 'bolsa_tela')!;
    expect(mine).toBeTruthy();
    expect(typeof sell(t, 'tienda_brumaroja', p, 10, mine.uid, 1)).toBe('number');
    expect(itemValue(mine)).toBe(ITEMS.get('bolsa_tela')!.value);
  });
  it('las tiendas fijas generales y los cofres/jefes ofrecen mochilas', () => {
    expect(sellsBags(SHOPS.get('tienda_brumaroja')!)).toBe(true);
    expect(sellsBags(SHOPS.get('mercado_ceniza')!)).toBe(true);
    for (const id of ['cofre', 'jefe']) expect(LOOT_TABLES.get(id)!.entries.some((e) => 'item' in e && ITEMS.get(e.item)?.kind === 'mochila'), id).toBe(true);
  });
  it('tiendas generadas: el nivel de la ciudad desbloquea mochilas mayores', () => {
    const names = (level: number) => {
      const out = new Set<string>();
      for (let x = -6; x <= 6; x++) for (let y = -6; y <= 6; y++) {
        for (const sh of generateCell(7, x, y, level).shops) for (const e of sh.stock) if ('item' in e && ITEMS.get(e.item)?.kind === 'mochila' && (e.chance ?? 1) > 0) out.add(e.item);
      }
      return out;
    };
    const low = names(2), high = names(14);
    expect(low.has('bolsa_tela') || low.has('mochila_viaje')).toBe(true);
    expect(low.has('mochila_gremio')).toBe(false);
    expect(low.has('bolsa_sin_fondo')).toBe(false);
    expect(high.has('mochila_aventurero')).toBe(true);
    expect(high.size).toBeGreaterThan(low.size);
  });
  it('migración: tiendas generadas antiguas reciben mochilas', () => {
    const sh = { id: 'w_1_1:shop_general', name: 'x', priceMult: 1, restockTurns: 250, level: 5, stock: [{ item: 'pan' }] };
    ensureBagStock(sh as never);
    expect(sellsBags(sh as never)).toBe(true);
    const n = sh.stock.length;
    ensureBagStock(sh as never);
    expect(sh.stock.length).toBe(n);
  });
  it('partida antigua: 24 pilas caben y sin mochila equipada', () => {
    const s = testState();
    const p = s.player;
    p.inventory = [];
    for (let i = 0; i < 24; i++) addItem(p, mk('daga'));
    expect(overflowOf(p, p.inventory)).toBe(0);
    expect(p.equipment.mochila).toBeUndefined();
    expect(capacity(p)).toBe(30);
  });
});

describe('UI pura: filtros y alerta', () => {
  it('filtros por categoría', () => {
    expect(matchesBagFilter(mk('daga'), 'equipo')).toBe(true);
    expect(matchesBagFilter(mk('bolsa_tela'), 'equipo')).toBe(true);
    expect(matchesBagFilter(mk('pocion_curacion'), 'consumible')).toBe(true);
    expect(matchesBagFilter(mk('runa_vinculo'), 'runas')).toBe(true);
    expect(matchesBagFilter(mk('runa_vinculo'), 'consumible')).toBe(false);
    expect(matchesBagFilter(mk('lingote_hierro'), 'material')).toBe(true);
  });
  it('estados de la barra', () => {
    expect(fillState(10, 30)).toBe('ok');
    expect(fillState(22, 30)).toBe('near');
    expect(fillState(28, 30)).toBe('high');
    expect(fillState(30, 30)).toBe('full');
  });
});
