/**
 * PANTALLA DE MOCHILA Y EQUIPO
 * Arriba: ranuras de equipo + resumen (CA, ataque, daño). Abajo: mochila.
 * Al tocar un objeto se abre su ficha con la comparación respecto a lo que
 * llevas puesto en esa ranura y los botones Equipar / Usar / Soltar.
 */
import { BAG_CATS, BAG_SLOTS, EQUIP_SLOTS, type EquipSlot } from '@/data/schema';
import type { Game } from '@/game/game';
import { BAG_CAT_NAME, BASE_SLOTS, bagCatOf, capacity, bagDiscount, bagGain, usageOf, type SortMode } from '@/game/items/inventory';
import { SETS } from '@/data/registry';
import { describeBonuses, displayName, equipBlock, itemBonuses, itemDef, itemValue, rarityOf, slotsFor, type ItemInstance } from '@/game/items/items';
import { formatMod } from '@/game/rules/character';
import { averageDice } from '@/game/rules/dice';
import { derive, type Derived } from '@/game/rules/derived';
import { itemIconElement } from '@/gfx/items';
import { describeItem } from '@/game/battle/describe';
import { attachHold } from './propCard';
import { h } from './dom';
import { runeBlurb, runeSpec } from '@/game/pets/runes';
import type { PlayerState } from '@/game/state';

const SLOT_LABEL: Record<EquipSlot, { name: string; icon: string }> = {
  cabeza: { name: 'Cabeza', icon: 'casco' },
  pecho: { name: 'Pecho', icon: 'pecho' },
  manos: { name: 'Manos', icon: 'guantes' },
  piernas: { name: 'Piernas', icon: 'piernas' },
  pies: { name: 'Pies', icon: 'botas' },
  arma: { name: 'Arma', icon: 'espada' },
  secundaria: { name: 'Mano izq.', icon: 'escudo' },
  herramienta: { name: 'Herramienta', icon: 'pico' },
  accesorio1: { name: 'Accesorio', icon: 'anillo' },
  accesorio2: { name: 'Accesorio', icon: 'amuleto' },
  mochila: { name: 'Mochila', icon: 'mochila' },
  bolsa1: { name: 'Bolsa', icon: 'bolsita' },
  bolsa2: { name: 'Bolsa', icon: 'bolsita' },
};

const KIND_LABEL: Record<string, string> = {
  arma: 'Arma', armadura: 'Armadura', secundaria: 'Mano secundaria', herramienta: 'Herramienta',
  accesorio: 'Accesorio', consumible: 'Consumible', material: 'Material', mochila: 'Mochila',
};

type BagFilter = 'todo' | 'equipo' | 'consumible' | 'material' | 'runas' | 'mision';
const BAG_FILTERS: Array<[BagFilter, string]> = [['todo', 'Todo'], ['equipo', 'Equipo'], ['consumible', 'Consum.'], ['material', 'Mater.'], ['runas', 'Runas'], ['mision', 'Misión']];
const GEAR_KINDS = ['arma', 'armadura', 'secundaria', 'accesorio', 'herramienta', 'mochila'];

/** ¿Pertenece la pila a esta pestaña de la mochila? */
export function matchesBagFilter(it: ItemInstance, f: BagFilter): boolean {
  const d = itemDef(it);
  const rune = bagCatOf(d) === 'runa' || !!d.use?.egg || !!d.use?.candy || d.id.startsWith('piedra_') || d.id === 'reliquia_ancestral';
  switch (f) {
    case 'todo': return true;
    case 'equipo': return GEAR_KINDS.includes(d.kind);
    case 'consumible': return d.kind === 'consumible' && !rune && !d.quest;
    case 'material': return d.kind === 'material' && !d.quest && !rune;
    case 'runas': return rune;
    case 'mision': return !!d.quest;
  }
}

/** Estado de la barra de capacidad: ok / near (≥ 70 %) / high (≥ 90 %) / full. */
export function fillState(used: number, cap: number): 'ok' | 'near' | 'high' | 'full' {
  const r = cap > 0 ? used / cap : 1;
  return used >= cap ? 'full' : r >= 0.9 ? 'high' : r >= 0.7 ? 'near' : 'ok';
}

export function inventoryScreen(game: Game, onClose: () => void, onChanged: () => void, openShop?: (shopId: string) => void): HTMLElement {
  const root = h('div', { class: 'screen inventory' });
  const p = game.state.player;
  let selected: { it: ItemInstance; slot: EquipSlot | null } | null = null;
  let runeNote: string | null = null;
  let note: string | null = null;
  let filter: BagFilter = 'todo';
  let sort: SortMode = 'tipo';

  const cell = (it: ItemInstance | undefined, onClick: () => void, label?: string, placeholder?: string) => {
    const r = it ? rarityOf(it) : null;
    const isSel = !!it && selected?.it.uid === it.uid;
    const btn = h('button', {
      class: `inv-cell${it ? '' : ' empty'}${isSel ? ' sel' : ''}${r ? ` r-${r.id}` : ''}`,
      attrs: { style: r ? `border-color:${r.color}` : '', 'aria-label': it ? itemDef(it).name : (label ?? 'vacío') },
      onClick,
    }, [
      it ? itemIconElement(itemDef(it).icon) : placeholder ? itemIconElement({ shape: placeholder, color: '#3a3644' }, 'item-icon ghost') : null,
      it && it.qty > 1 ? h('span', { class: 'qty', text: `${it.qty}` }) : null,
      label ? h('span', { class: 'slot-label', text: label }) : null,
    ]);
    if (it) attachHold(btn, () => describeItem(p, it));
    return btn;
  };

  const pick = (it: ItemInstance, slot: EquipSlot | null) => { selected = { it, slot }; runeNote = null; note = null; render(); };

  const render = () => {
    const d = derive(p);
    const equipGrid = h('div', { class: 'equip-grid' },
      EQUIP_SLOTS.map((s) => cell(p.equipment[s], () => {
        const it = p.equipment[s];
        selected = it ? { it, slot: s } : null;
        note = null;
        render();
      }, SLOT_LABEL[s].name, SLOT_LABEL[s].icon)),
    );
    const bagSlots = h('div', { class: 'bag-slots' },
      BAG_SLOTS.map((s) => cell(p.equipment[s], () => {
        const it = p.equipment[s];
        selected = it ? { it, slot: s } : null;
        note = null;
        render();
      }, SLOT_LABEL[s].name, SLOT_LABEL[s].icon)),
    );

    // Capacidad: barra siempre visible + bolsillos por tipo.
    const u = usageOf(p, p.inventory);
    const st = fillState(u.total, u.capacity);
    const pct = Math.min(100, Math.round((u.total / Math.max(1, u.capacity)) * 100));
    const pockets = BAG_CATS.filter((k) => u.cats[k].cap > 0);
    const capBar = h('div', { class: `cap-bar st-${st}` }, [
      h('div', { class: 'cap-head' }, [
        h('b', { text: `🎒 ${u.total}/${u.capacity}` }),
        h('span', { class: 'cap-pct', text: st === 'full' ? '¡Llena!' : `${pct} %` }),
      ]),
      h('div', { class: 'cap-track' }, [h('i', { attrs: { style: `width:${pct}%` } })]),
      st === 'full' || st === 'high'
        ? h('div', { class: 'cap-warn', text: st === 'full' ? 'Mochila llena: lo nuevo se quedará en el suelo. Vende, suelta, apila o cambia a una mochila mayor (Mejorar).' : 'Casi llena: te quedan pocos huecos.' })
        : null,
      pockets.length
        ? h('div', { class: 'cap-pockets' }, pockets.map((k) => {
            const c = u.cats[k];
            const over = Math.max(0, c.used - c.cap);
            return h('span', { class: `cap-chip${c.used >= c.cap ? ' full' : ''}`, text: `${BAG_CAT_NAME[k]} ${Math.min(c.used, c.cap)}/${c.cap}${over ? ` (+${over})` : ''}` });
          }))
        : null,
    ]);

    // Tarjeta de la mochila equipada.
    const pack = p.equipment.mochila;
    const pd = pack ? itemDef(pack) : null;
    const extra = pockets.reduce((a, k) => a + u.cats[k].cap, 0);
    const packCard = h('div', { class: 'pack-card' }, [
      pd ? itemIconElement(pd.icon, 'item-icon big') : itemIconElement({ shape: 'mochila', color: '#6a6070' }, 'item-icon big ghost'),
      h('div', { class: 'pack-info' }, [
        h('b', { text: pd ? pd.name : 'Sin mochila', attrs: { style: pack ? `color:${rarityOf(pack).color}` : '' } }),
        h('small', { class: 'muted', text: `${pd ? '' : 'Solo bolsillos · '}${u.generalCap} huecos generales${extra ? ` + ${extra} en bolsillos` : ''}${bagDiscount(p) ? ` · −${bagDiscount(p)} % en tiendas` : ''}` }),
        pd?.bag?.perks ? h('small', { class: 'perk', text: pd.bag.perks }) : null,
      ]),
      h('button', { class: 'mini', text: 'Mejorar', attrs: { 'aria-label': 'Mejorar mochila' }, onClick: () => {
        const shops = game.bagShopsHere();
        if (shops.length && openShop) { openShop(shops[0]!.id); return; }
        note = 'Aquí nadie vende mochilas. Prueba en tiendas generales, armerías, alquimistas y arcanos de pueblos y ciudades, o en el mercado negro.';
        render();
      } }),
    ]);

    const list = p.inventory.filter((it) => matchesBagFilter(it, filter));
    const free = Math.max(0, Math.min(u.capacity, 240) - p.inventory.length);
    // Solo se pintan los huecos hasta completar la fila actual más una fila de reserva; el resto se resume.
    const cols = 6;
    const emptyCount = filter === 'todo' ? Math.min(free, (cols - (p.inventory.length % cols)) % cols + cols) : 0;
    const bag = h('div', { class: 'bag-grid' }, [
      ...list.map((it) => cell(it, () => pick(it, null))),
      ...Array.from({ length: emptyCount }, () => cell(undefined, () => { selected = null; render(); })),
    ]);
    if (filter === 'todo' && free > emptyCount) bag.append(h('p', { class: 'muted bag-more', text: `+${free - emptyCount} huecos libres` }));
    if (!list.length && filter !== 'todo') bag.append(h('p', { class: 'muted bag-empty', text: 'Nada de este tipo.' }));

    const sortSel = h('select', { class: 'chip sort', attrs: { 'aria-label': 'Ordenar' } },
      ([['tipo', 'Tipo'], ['rareza', 'Rareza'], ['valor', 'Valor'], ['nombre', 'A-Z']] as Array<[SortMode, string]>).map(([m, l]) => h('option', { text: `↕ ${l}`, attrs: { value: m, ...(m === sort ? { selected: 'selected' } : {}) } })));
    sortSel.addEventListener('change', () => { sort = sortSel.value as SortMode; });

    const parts: Array<HTMLElement | null> = [
      h('h2', { text: 'Mochila y equipo' }),
      capBar,
      packCard,
      selected ? detail(game, selected.it, selected.slot, d, (msg) => { if (msg) { note = msg; } else { selected = null; runeNote = null; note = null; onChanged(); } render(); }, {
        note: runeNote,
        // Runa de vínculo: con criaturas a tiro cierra la Mochila y entra en modo apuntar; si no, explica por qué.
        use: () => { const r = game.useRune(selected!.it.uid); if (r.started) onClose(); else { runeNote = r.msg; render(); } },
      }) : null,
      note ? h('div', { class: `inv-note${st === 'full' ? ' warn' : ''}`, text: note }) : null,
      h('div', { class: 'panel' }, [
        h('div', { class: 'bag-filters' }, BAG_FILTERS.map(([f, label]) => h('button', { class: `chip${filter === f ? ' on' : ''}`, text: label, onClick: () => { filter = f; render(); } }))),
        h('div', { class: 'bag-tools' }, [
          sortSel,
          h('button', { class: 'chip', text: 'Apilar y ordenar', onClick: () => {
            const freed = game.sortBag(sort);
            note = freed > 0 ? `Mochila ordenada: ${freed} ${freed === 1 ? 'hueco liberado' : 'huecos liberados'} al apilar.` : 'Mochila ordenada.';
            onChanged();
            render();
          } }),
        ]),
        bag,
      ]),
      h('div', { class: 'panel' }, [h('h3', { text: 'Equipado' }), equipGrid, h('h3', { class: 'sub', text: 'Mochila y bolsas' }), bagSlots]),
      h('div', { class: 'derived' }, [
        stat('CA', `${d.ac}`), stat('Ataque', formatMod(d.toHit)), stat('Daño', `${d.weapon.dice}${formatMod(d.damageMod)}`),
        stat('PV', `${p.hp}/${p.maxHp}`), stat('Oro', `${p.gold}`),
      ]),
      h('div', { class: 'menu-buttons' }, [h('button', { class: 'primary', text: 'Cerrar', onClick: onClose })]),
    ];
    root.replaceChildren(...parts.filter((x): x is HTMLElement => !!x));
    // Que la ficha del objeto elegido quede a la vista.
    root.querySelector('.item-detail')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  render();
  return root;
}

function stat(label: string, value: string): HTMLElement {
  return h('div', { class: 'derived-item' }, [h('small', { text: label }), h('b', { text: value })]);
}

/**
 * Información de un objeto: cabecera, estadísticas y (si `compare`) la
 * comparación con lo que llevas en esa ranura. La usan la mochila y las tiendas.
 */
export function itemInfo(p: PlayerState, it: ItemInstance, compare: boolean, current: Derived = derive(p)): HTMLElement[] {
  const def = itemDef(it);
  const r = rarityOf(it);
  const lines: HTMLElement[] = [];
  if (def.weapon) {
    const w = def.weapon;
    lines.push(h('div', { text: `Daño ${w.dice} ${w.damageType} · usa ${w.stat}${w.range > 1 ? ` · alcance ${w.range}` : ''}${w.twoHanded ? ' · a dos manos' : ''}${w.critRange ? ` · crítico ${w.critRange}-20` : ''}` }));
    if (r.powerBonus) lines.push(h('div', { text: `+${r.powerBonus} al daño por rareza` }));
  }
  if (def.armor) lines.push(h('div', { text: `CA +${def.armor.ac + r.powerBonus}${def.armor.maxDex !== undefined ? ` · DES máx. +${def.armor.maxDex}` : ''}` }));
  const bonuses = describeBonuses(itemBonuses(it));
  if (bonuses) lines.push(h('div', { class: 'bonus', text: bonuses }));
  if (def.description) lines.push(h('div', { class: 'muted', text: def.description }));
  const rs = runeSpec(def);
  if (rs) lines.push(h('div', { class: 'rune-stats' }, runeBlurb(rs, p.level).map((t) => h('span', { text: t }))));
  const block = equipBlock(def, p.classId, p.level);
  if (def.classes || def.reqLevel) {
    const clsNames = def.classes ? def.classes.map((c) => c[0]!.toUpperCase() + c.slice(1)).join('/') : '';
    lines.push(h('div', { class: block ? 'down' : 'muted', text: `Requiere: ${[clsNames, def.reqLevel ? `nivel ${def.reqLevel}` : ''].filter(Boolean).join(' · ')}` }));
  }
  const set = def.set ? SETS.get(def.set) : undefined;
  if (set) {
    const worn = new Set(Object.values(p.equipment).filter((x): x is ItemInstance => !!x).map((x) => x.id));
    const n = set.pieces.filter((id) => worn.has(id)).length;
    lines.push(h('div', { class: 'set-info', text: `Conjunto ${set.name} (${n}/${set.pieces.length})` }));
    for (const b of set.bonuses) lines.push(h('div', { class: n >= b.count ? 'bonus' : 'muted', text: `(${b.count}) ${b.text}` }));
  }
  if (def.bag) {
    const bg = def.bag;
    const pk = BAG_CATS.filter((k) => (bg.pockets?.[k] ?? 0) > 0).map((k) => `${bg.pockets![k]} ${BAG_CAT_NAME[k]}`);
    if (bg.total) lines.push(h('div', { class: 'bonus', text: `${bg.total} huecos generales (sustituyen a los ${BASE_SLOTS} base)` }));
    if (pk.length) lines.push(h('div', { class: 'bonus', text: `${bg.total ? 'Bolsillos' : 'Sólo admite'}: ${pk.join(' · ')}` }));
    if (bg.discount) lines.push(h('div', { class: 'bonus', text: `−${bg.discount} % en tiendas` }));
    const g = bagGain(p, it);
    lines.push(h('div', { class: g > 0 ? 'up' : g < 0 ? 'down' : 'muted', text: g === 0 ? 'Misma capacidad que ahora.' : `Capacidad: ${capacity(p)} → ${capacity(p) + g} (${g > 0 ? '▲ +' : '▼ '}${g})` }));
  }
  if (def.unique) lines.push(h('div', { class: 'unique-tag', text: '★ Único de jefe' }));
  if (def.pickaxeTier) lines.push(h('div', { text: `Pico de nivel ${def.pickaxeTier} (minería en las mazmorras)` }));
  lines.push(h('div', { class: 'muted', text: `Nivel ${def.level} · Valor ${itemValue(it)} oro${it.qty > 1 ? ` · ×${it.qty}` : ''}` }));

  // Comparación: simula equiparlo y compara valores derivados
  let cmp: HTMLElement | null = null;
  const slots = slotsFor(def);
  if (compare && slots.length && !def.bag) {
    const target = slots.find((s) => !p.equipment[s]) ?? slots[0]!;
    const sim = { ...p, equipment: { ...p.equipment, [target]: it } as typeof p.equipment };
    if (target === 'arma' && def.weapon?.twoHanded) delete sim.equipment.secundaria;
    if (target === 'secundaria' && p.equipment.arma && itemDef(p.equipment.arma).weapon?.twoHanded) delete sim.equipment.arma;
    const after = derive(sim);
    const rows: Array<[string, number, number]> = [
      ['CA', current.ac, after.ac],
      ['Ataque', current.toHit, after.toHit],
      ['Daño medio', averageDice(current.weapon.dice) + current.damageMod, averageDice(after.weapon.dice) + after.damageMod],
      ['PV máx.', current.maxHp, after.maxHp],
      ['Recurso máx.', current.maxMp, after.maxMp],
      ...(['FUE', 'DES', 'CON', 'INT', 'SAB', 'CAR'] as const).map((k): [string, number, number] => [k, current.stats[k], after.stats[k]]),
    ];
    const changes = rows.filter(([, a, b]) => a !== b);
    const worn = p.equipment[target];
    cmp = h('div', { class: 'compare' }, [
      h('small', { class: 'muted', text: worn ? `Comparado con ${itemDef(worn).name}:` : 'Ranura vacía:' }),
      ...(changes.length
        ? changes.map(([k, a, b]) => h('div', { class: b > a ? 'up' : 'down', text: `${k}: ${fmt(a)} → ${fmt(b)} (${b > a ? '▲' : '▼'} ${fmt(Math.abs(b - a))})` }))
        : [h('div', { class: 'muted', text: 'Sin cambios en tus estadísticas.' })]),
    ]);
  }

  const head = h('div', { class: 'item-head' }, [
    itemIconElement(def.icon, 'item-icon big'),
    h('div', {}, [
      h('b', { text: displayName(it), attrs: { style: `color:${r.color}` } }),
      h('small', { class: 'muted', text: ` ${KIND_LABEL[def.kind] ?? def.kind} · ${r.name}` }),
    ]),
  ]);
  return [head, ...lines, ...(cmp ? [cmp] : [])];
}

/** Ficha de un objeto de la mochila con acciones. */
function detail(game: Game, it: ItemInstance, equippedSlot: EquipSlot | null, current: Derived, done: (err: string | null) => void, rune?: { use: () => void; note: string | null }): HTMLElement {
  const def = itemDef(it);
  const r = rarityOf(it);
  const slots = slotsFor(def);
  const buttons: HTMLElement[] = [];
  if (equippedSlot) {
    buttons.push(h('button', { text: 'Quitar', onClick: () => done(game.unequipSlot(equippedSlot)) }));
  } else {
    const excess = def.bag ? game.bagExcess(it.uid) : 0;
    if (slots.length) buttons.push(h('button', { class: 'primary', text: 'Equipar', disabled: excess > 0, onClick: () => done(game.equipItem(it.uid)) }));
    if (excess > 0) buttons.push(h('button', { class: 'danger', text: `Soltar ${excess} y cambiar`, onClick: () => done(game.equipDroppingExcess(it.uid)) }));
    if (def.use?.bind && rune) buttons.push(h('button', { class: 'primary', text: 'Usar', onClick: rune.use }));
    else if (def.use) buttons.push(h('button', { class: 'primary', text: 'Usar', onClick: () => done(game.useItem(it.uid)) }));
    buttons.push(h('button', { class: 'danger', text: 'Soltar', onClick: () => { game.dropItem(it.uid); done(null); } }));
  }
  return h('div', { class: 'panel item-detail', attrs: { style: `border-color:${r.color}` } }, [
    ...itemInfo(game.state.player, it, !equippedSlot, current),
    rune?.note ? h('div', { class: 'inv-note', text: rune.note }) : null,
    !equippedSlot && def.bag && game.bagExcess(it.uid) > 0
      ? h('div', { class: 'inv-note warn', text: `Esta mochila es menor: te sobrarían ${game.bagExcess(it.uid)} pilas. Vende o suelta ese exceso (o pulsa «Soltar y cambiar»: se dejan en el suelo las más baratas).` })
      : null,
    h('div', { class: 'item-buttons' }, buttons),
  ]);
}

/** 1 = mejora lo que llevas, -1 = peor, 0 = igual/no aplica (para las flechas ▲▼ de las tiendas). */
export function gearDelta(p: PlayerState, it: ItemInstance): -1 | 0 | 1 {
  const def = itemDef(it);
  const slots = slotsFor(def);
  if (!slots.length || equipBlock(def, p.classId, p.level)) return 0;
  const target = slots.find((s) => !p.equipment[s]) ?? slots[0]!;
  const score = (q: PlayerState) => {
    const d = derive(q);
    return d.ac * 3 + d.toHit * 2 + (averageDice(d.weapon.dice) + d.damageMod) * 3 + d.maxHp / 4 + d.maxMp / 6 + Object.values(d.stats).reduce((a, b) => a + b, 0);
  };
  const sim = { ...p, equipment: { ...p.equipment, [target]: it } as typeof p.equipment };
  if (target === 'arma' && def.weapon?.twoHanded) delete sim.equipment.secundaria;
  if (target === 'secundaria' && p.equipment.arma && itemDef(p.equipment.arma).weapon?.twoHanded) delete sim.equipment.arma;
  const diff = score(sim) - score(p);
  return diff > 0.5 ? 1 : diff < -0.5 ? -1 : 0;
}

function fmt(n: number): string {
  return Number.isInteger(n) ? `${n}` : n.toFixed(1);
}
