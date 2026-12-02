/** Inventario por huecos (no por peso: más claro en móvil) y equipo. */
import { BAG_CATS, BAG_SLOTS, EQUIP_SLOTS, type BagCat, type EquipSlot, type ItemDef } from '@/data/schema';
import { equipBlock, itemDef, itemValue, slotsFor, type ItemInstance } from './items';

/** Huecos de uso general SIN mochila equipada (antes 24; v0.38: 30). */
export const BASE_SLOTS = 30;
/** Compatibilidad: huecos base. La capacidad real depende de la mochila equipada: `capacity(c)`. */
export const INVENTORY_SLOTS = BASE_SLOTS;

export type Equipment = Partial<Record<EquipSlot, ItemInstance>>;

export interface Carrier {
  inventory: ItemInstance[];
  equipment: Equipment;
  classId?: string;
  level?: number;
}

/** Tipo de bolsillo especializado al que pertenece un objeto (null = sólo uso general). */
export function bagCatOf(def: ItemDef): BagCat | null {
  if (def.kind === 'material') return 'material';
  if (def.kind !== 'consumible' || !def.use) return null;
  if (def.use.bind) return 'runa';
  if (def.use.damage) return 'municion';
  if (def.use.heal || def.use.restore || def.use.cleanse || def.use.buff || def.use.petRevive) return 'pocion';
  return null;
}

export const BAG_CAT_NAME: Record<BagCat, string> = { pocion: 'pociones', runa: 'runas y vínculo', material: 'hierbas y materiales', municion: 'bombas y munición' };

/** Datos de la mochila principal equipada, si la hay. */
export function packOf(c: Pick<Carrier, 'equipment'>): ItemInstance | undefined {
  return c.equipment.mochila;
}

/** Descuento (%) en tiendas por las mochilas/bolsas equipadas. */
export function bagDiscount(c: Pick<Carrier, 'equipment'>): number {
  let d = 0;
  for (const sl of BAG_SLOTS) { const it = c.equipment[sl]; if (it) d += itemDef(it).bag?.discount ?? 0; }
  return d;
}

/** Huecos de uso general (con mochila: su total; sin ella: la base). */
export function generalCap(c: Pick<Carrier, 'equipment'>): number {
  const pk = c.equipment.mochila;
  return pk ? (itemDef(pk).bag?.total ?? BASE_SLOTS) : BASE_SLOTS;
}

/** Huecos reservados por tipo (mochila + bolsas especializadas). */
export function pocketCaps(c: Pick<Carrier, 'equipment'>): Record<BagCat, number> {
  const out: Record<BagCat, number> = { pocion: 0, runa: 0, material: 0, municion: 0 };
  for (const sl of BAG_SLOTS) {
    const it = c.equipment[sl];
    const pk = it ? itemDef(it).bag?.pockets : undefined;
    if (pk) for (const k of BAG_CATS) out[k] += pk[k] ?? 0;
  }
  return out;
}

/** Capacidad total (general + bolsillos). */
export function capacity(c: Pick<Carrier, 'equipment'>): number {
  const pk = pocketCaps(c);
  return generalCap(c) + BAG_CATS.reduce((a, k) => a + pk[k], 0);
}

export interface Usage {
  /** Pilas que ocupan huecos de uso general. */
  general: number;
  generalCap: number;
  /** Por tipo: pilas de ese tipo y bolsillos que tienes. */
  cats: Record<BagCat, { used: number; cap: number }>;
  /** Pilas totales. */
  total: number;
  capacity: number;
}

/** Cuenta cómo se reparten las pilas: primero los bolsillos de su tipo, el resto al uso general. */
export function usageOf(c: Pick<Carrier, 'equipment'>, inv: readonly ItemInstance[]): Usage {
  const caps = pocketCaps(c);
  const cats = { pocion: { used: 0, cap: caps.pocion }, runa: { used: 0, cap: caps.runa }, material: { used: 0, cap: caps.material }, municion: { used: 0, cap: caps.municion } };
  let plain = 0;
  for (const it of inv) {
    const k = bagCatOf(itemDef(it));
    if (k) cats[k].used++;
    else plain++;
  }
  let general = plain;
  for (const k of BAG_CATS) general += Math.max(0, cats[k].used - cats[k].cap);
  return { general, generalCap: generalCap(c), cats, total: inv.length, capacity: capacity(c) };
}

/** Pilas que sobran (no caben) con esta mochila y este contenido. */
export function overflowOf(c: Pick<Carrier, 'equipment'>, inv: readonly ItemInstance[]): number {
  const u = usageOf(c, inv);
  return Math.max(0, u.general - u.generalCap);
}

/** Huecos libres de uso general (conservador: no cuenta bolsillos de otros tipos). */
export function freeSlots(c: Carrier): number {
  const u = usageOf(c, c.inventory);
  return u.generalCap - u.general;
}

/** ¿Cabe una pila nueva de este objeto? (bolsillo de su tipo libre o hueco general). */
export function hasRoom(c: Pick<Carrier, 'equipment' | 'inventory'>, def: ItemDef): boolean {
  const u = usageOf(c, c.inventory);
  const k = bagCatOf(def);
  if (k && u.cats[k].used < u.cats[k].cap) return true;
  return u.general < u.generalCap;
}

/**
 * Añade un objeto apilando si se puede. Devuelve la cantidad que NO cupo
 * (0 si entró todo).
 */
export function addItem(c: Carrier, it: ItemInstance): number {
  const def = itemDef(it);
  let left = it.qty;
  if (def.stackable) {
    const max = def.maxStack ?? 99;
    for (const s of c.inventory) {
      if (left <= 0) break;
      if (s.id !== it.id || s.qty >= max) continue;
      const add = Math.min(max - s.qty, left);
      s.qty += add;
      left -= add;
    }
    while (left > 0 && hasRoom(c, def)) {
      const add = Math.min(max, left);
      c.inventory.push({ ...it, uid: `${it.uid}${c.inventory.length}`, qty: add, affixes: [] });
      left -= add;
    }
    return left;
  }
  if (!hasRoom(c, def)) return it.qty;
  c.inventory.push(it);
  return 0;
}

/** Une pilas parciales del mismo objeto (libera huecos). Devuelve cuántos huecos se liberaron. */
export function consolidate(c: Carrier): number {
  const before = c.inventory.length;
  const out: ItemInstance[] = [];
  for (const it of c.inventory) {
    const def = itemDef(it);
    if (!def.stackable) { out.push(it); continue; }
    const max = def.maxStack ?? 99;
    let q = it.qty;
    for (const s of out) {
      if (q <= 0) break;
      if (s.id !== it.id || s.qty >= max) continue;
      const add = Math.min(max - s.qty, q);
      s.qty += add;
      q -= add;
    }
    if (q > 0) out.push({ ...it, qty: q });
  }
  c.inventory.splice(0, c.inventory.length, ...out);
  return before - out.length;
}

export type SortMode = 'tipo' | 'rareza' | 'valor' | 'nombre';
const KIND_ORDER = ['arma', 'armadura', 'secundaria', 'accesorio', 'herramienta', 'mochila', 'consumible', 'material'];
const RARITY_ORDER = ['legendario', 'epico', 'raro', 'poco_comun', 'comun'];

/** Apila y ordena la mochila (estable). */
export function sortInventory(c: Carrier, mode: SortMode): void {
  consolidate(c);
  const key = (it: ItemInstance) => {
    const d = itemDef(it);
    return { kind: KIND_ORDER.indexOf(d.kind), rar: RARITY_ORDER.indexOf(it.rarity), val: itemValue(it) * it.qty, name: d.name };
  };
  const cmp: Record<SortMode, (a: ItemInstance, b: ItemInstance) => number> = {
    tipo: (a, b) => key(a).kind - key(b).kind || key(a).name.localeCompare(key(b).name, 'es'),
    rareza: (a, b) => key(a).rar - key(b).rar || key(a).kind - key(b).kind,
    valor: (a, b) => key(b).val - key(a).val,
    nombre: (a, b) => key(a).name.localeCompare(key(b).name, 'es'),
  };
  const sorted = c.inventory.map((it, i) => ({ it, i })).sort((a, b) => cmp[mode](a.it, b.it) || a.i - b.i).map((x) => x.it);
  c.inventory.splice(0, c.inventory.length, ...sorted);
}

/** Cuenta unidades de un objeto en la mochila. */
export function countItem(c: Carrier, id: string): number {
  return c.inventory.filter((s) => s.id === id).reduce((a, s) => a + s.qty, 0);
}

/** Quita `qty` unidades de una pila concreta. */
export function removeQty(c: Carrier, uid: string, qty = 1): boolean {
  const i = c.inventory.findIndex((s) => s.uid === uid);
  const s = c.inventory[i];
  if (!s || s.qty < qty) return false;
  s.qty -= qty;
  if (s.qty <= 0) c.inventory.splice(i, 1);
  return true;
}

/**
 * Equipa un objeto de la mochila. Lo que estuviera en esa ranura vuelve a la
 * mochila. Un arma a dos manos libera la mano secundaria y viceversa.
 * Devuelve un mensaje de error o null.
 */
export function equip(c: Carrier, uid: string, preferred?: EquipSlot): string | null {
  const idx = c.inventory.findIndex((s) => s.uid === uid);
  const it = c.inventory[idx];
  if (!it) return 'Ese objeto no está en tu mochila.';
  const def = itemDef(it);
  const slots = slotsFor(def);
  if (slots.length === 0) return 'Eso no se puede equipar.';
  if (c.classId) {
    const block = equipBlock(def, c.classId, c.level ?? 1);
    if (block) return block;
  }
  const slot = preferred && slots.includes(preferred) ? preferred : (slots.find((s) => !c.equipment[s]) ?? slots[0]!);

  // Qué hay que quitar para ponerse esto
  const toRemove: EquipSlot[] = [];
  if (c.equipment[slot]) toRemove.push(slot);
  if (slot === 'arma' && def.weapon?.twoHanded && c.equipment.secundaria) toRemove.push('secundaria');
  if (slot === 'secundaria' && c.equipment.arma && itemDef(c.equipment.arma).weapon?.twoHanded) toRemove.push('arma');
  // Simula el resultado: lo que te quitas vuelve a la mochila y la capacidad puede cambiar.
  const nextInv = c.inventory.filter((_, i) => i !== idx).concat(toRemove.map((r) => c.equipment[r]!));
  const nextEq: Equipment = { ...c.equipment, [slot]: it };
  for (const r of toRemove) if (r !== slot) delete nextEq[r];
  const over = overflowOf({ equipment: nextEq }, nextInv);
  if (over > 0) {
    return def.bag ? `Esa bolsa es menor: te sobran ${over} ${over === 1 ? 'pila' : 'pilas'}. Vende o suelta ${over === 1 ? 'una' : over} para cambiarla.` : 'No tienes sitio en la mochila para lo que te quitas.';
  }

  c.inventory.splice(idx, 1);
  for (const s of toRemove) {
    c.inventory.push(c.equipment[s]!);
    delete c.equipment[s];
  }
  c.equipment[slot] = it;
  return null;
}

/** Quita un objeto equipado y lo guarda en la mochila. */
export function unequip(c: Carrier, slot: EquipSlot): string | null {
  const it = c.equipment[slot];
  if (!it) return null;
  const nextEq: Equipment = { ...c.equipment };
  delete nextEq[slot];
  const over = overflowOf({ equipment: nextEq }, [...c.inventory, it]);
  if (over > 0) return itemDef(it).bag ? `Si te quitas eso te sobran ${over} pilas. Vende o suelta algo antes.` : 'La mochila está llena.';
  delete c.equipment[slot];
  c.inventory.push(it);
  return null;
}

export function equippedItems(c: Carrier): ItemInstance[] {
  return EQUIP_SLOTS.map((s) => c.equipment[s]).filter((x): x is ItemInstance => !!x);
}

/** Pilas que sobran si te pusieras esta mochila (0 = cabe). Sirve para avisar antes de cambiar. */
export function excessIfEquipped(c: Carrier, uid: string): number {
  const it = c.inventory.find((s) => s.uid === uid);
  if (!it) return 0;
  const slots = slotsFor(itemDef(it));
  if (!slots.length) return 0;
  const slot = slots.find((s) => !c.equipment[s]) ?? slots[0]!;
  const nextEq: Equipment = { ...c.equipment, [slot]: it };
  const nextInv = c.inventory.filter((s) => s.uid !== uid).concat(c.equipment[slot] ? [c.equipment[slot]!] : []);
  return overflowOf({ equipment: nextEq }, nextInv);
}

/** Las pilas más baratas que no son de misión (para soltar el exceso al cambiar a una mochila menor). */
export function cheapestStacks(c: Carrier, n: number, keepUid?: string): ItemInstance[] {
  return c.inventory
    .filter((s) => s.uid !== keepUid && !itemDef(s).quest)
    .sort((a, b) => itemValue(a) * a.qty - itemValue(b) * b.qty)
    .slice(0, n);
}

/** Huecos que ganas (+) o pierdes (−) al equipar esta mochila o bolsa (0 si no es una). */
export function bagGain(c: Carrier, it: ItemInstance): number {
  const def = itemDef(it);
  if (!def.bag) return 0;
  const slots = slotsFor(def);
  const slot = slots.find((s) => !c.equipment[s]) ?? slots[0]!;
  return capacity({ equipment: { ...c.equipment, [slot]: it } }) - capacity(c);
}
