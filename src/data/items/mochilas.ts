/**
 * MOCHILAS Y BOLSAS (v0.38).
 *  - Mochila principal (ranura `mochila`): sus `total` huecos de uso general SUSTITUYEN a los 30 base.
 *    Las altas traen bolsillos (`pockets`) reservados a un tipo de objeto.
 *  - Bolsas especializadas (ranuras `bolsa1`/`bolsa2`): huecos SÓLO para un tipo (pociones, runas, materiales, bombas).
 *  - Precios con la curva `bagPrice` (game/economy/curve.ts).
 */
import type { BagCat, ItemDef, Rarity } from '../schema';
import { bagPrice } from '../../game/economy/curve';

const BASE = 30;

const pack = (id: string, name: string, level: number, total: number, rarity: Rarity, color: string, shape: string, description: string, pockets: Partial<Record<BagCat, number>> = {}, discount = 0, perks = ''): ItemDef => ({
  id, name, kind: 'mochila', slot: 'mochila', level, value: bagPrice(total - BASE), plain: true, fixedRarity: rarity,
  icon: { shape, color }, description, bag: { total, pockets, ...(discount ? { discount } : {}), ...(perks ? { perks } : {}) },
});

const pouch = (id: string, name: string, level: number, cat: BagCat, slots: number, rarity: Rarity, color: string, shape: string, description: string): ItemDef => ({
  id, name, kind: 'mochila', slot: 'bolsa', level, value: bagPrice(slots, true), plain: true, fixedRarity: rarity,
  icon: { shape, color }, description, bag: { pockets: { [cat]: slots } },
});

export default [
  pack('bolsa_tela', 'Bolsa de tela', 1, 36, 'comun', '#b8a078', 'mochila', 'Un zurrón de lona remendada. Mejor que nada.'),
  pack('mochila_viaje', 'Mochila de viaje', 2, 45, 'comun', '#a07040', 'mochila', 'Correas anchas y dos bolsillos laterales.'),
  pack('mochila_reforzada', 'Mochila reforzada', 4, 55, 'poco_comun', '#6a8a50', 'mochila', 'Cuero doble y costuras de hilo encerado.'),
  pack('mochila_explorador', 'Mochila de explorador', 6, 70, 'poco_comun', '#4a8a7a', 'mochila', 'Con funda para el pico y cuerdas. Incluye un bolsillo para muestras.', { material: 4 }, 0, '+4 huecos de materiales'),
  pack('mochila_aventurero', 'Mochila de aventurero', 9, 85, 'raro', '#4a78c8', 'mochila', 'La favorita de quien sobrevive a su tercer calabozo. Trae una bandolera de frascos.', { pocion: 4 }, 0, '+4 huecos de pociones'),
  pack('mochila_gremio', 'Mochila de gremio', 12, 105, 'epico', '#a050c0', 'mochila', 'Con el sello del gremio: los comerciantes te respetan más.', { pocion: 6, runa: 4 }, 5, '+6 pociones · +4 runas · 5 % de descuento en tiendas'),
  pack('mochila_runica', 'Mochila rúnica', 15, 135, 'epico', '#e0a030', 'mochila', 'Grabada con runas de expansión: por dentro es mucho más grande.', { runa: 10, material: 10, pocion: 6, municion: 4 }, 5, '+10 runas · +10 materiales · +6 pociones · +4 bombas · 5 % de descuento'),
  pack('bolsa_sin_fondo', 'Bolsa sin fondo', 18, 200, 'legendario', '#f0d060', 'mochila', 'Nadie sabe dónde acaba. Nadie ha vuelto a perder nada en ella.', { pocion: 10, runa: 10, material: 10, municion: 10 }, 10, '+10 de cada tipo · 10 % de descuento en tiendas'),

  pouch('bolsa_runas', 'Bolsa de runas', 3, 'runa', 8, 'poco_comun', '#9060e0', 'bolsita', 'Bolsillos acolchados para runas y objetos de vínculo.'),
  pouch('bolsa_runas_grande', 'Bolsa de runas del domador', 10, 'runa', 20, 'raro', '#b070ff', 'bolsita', 'Un estuche de domador: runas siempre a mano.'),
  pouch('bolsa_hierbas', 'Bolsa de hierbas y materiales', 2, 'material', 10, 'comun', '#70a850', 'bolsita', 'Para hierbas, minerales y partes de monstruo.'),
  pouch('bolsa_hierbas_grande', 'Zurrón del recolector', 9, 'material', 30, 'raro', '#50b070', 'bolsita', 'Compartimentos para todo lo que se recoge.'),
  pouch('carcaj_bombas', 'Bandolera de bombas', 3, 'municion', 8, 'poco_comun', '#c05030', 'bolsita', 'Bolsillos acolchados para bombas y munición.'),
  pouch('bandolera_bombas_grande', 'Carcaj del artillero', 10, 'municion', 20, 'raro', '#e07040', 'bolsita', 'Diseñado para que nada explote antes de tiempo.'),
  pouch('cinturon_pociones', 'Cinturón de pociones', 2, 'pocion', 8, 'comun', '#c04060', 'bolsita', 'Frascos al alcance de la mano.'),
  pouch('cinturon_pociones_grande', 'Bandolera de alquimista', 9, 'pocion', 20, 'raro', '#e05080', 'bolsita', 'Tantos frascos que tintinea al andar.'),
] satisfies ItemDef[];
