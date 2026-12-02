/**
 * Tiendas. Precio de compra = valor del objeto × priceMult (± carisma).
 * El stock se genera al abrir la tienda y se renueva cada `restockTurns` turnos.
 *  - { item, qty: [mín, máx], chance } objeto concreto.
 *  - { pool, count: [mín, máx] } equipo aleatorio (con rareza) de nivel ≈ `level`.
 */
import type { ShopDef } from '../schema';

export default [
  {
    // v0.37.2: el domador del principio vende TODAS las runas de vínculo (Runa, Súper, Ultra, Mega, Giga y especiales).
    id: 'establo_tobias', name: 'Establo de Tobías', kind: 'general', priceMult: 1, restockTurns: 250, level: 1,
    buys: ['consumible'],
    stock: [
      { item: 'runa_vinculo', qty: [4, 8] },
      { item: 'runa_vinculo_plata', qty: [2, 4] },
      { item: 'runa_vinculo_oro', qty: [1, 2], chance: 0.8 },
      { item: 'runa_vinculo_abismo', qty: [1, 1], chance: 0.6 },
      { item: 'runa_vinculo_primigenia', qty: [1, 1], chance: 0.35 },
      { item: 'runa_calma', qty: [1, 3] },
      { item: 'runa_caza', qty: [1, 3] },
      { item: 'runa_red_luz', qty: [1, 2], chance: 0.7 },
      ...(['fuego', 'agua', 'planta', 'tierra', 'sombra', 'luz', 'hielo', 'rayo'] as const).map((t) => ({ item: `runa_tipo_${t}`, qty: [1, 2] as [number, number], chance: 0.75 })),
      { item: 'caramelo_experiencia', qty: [1, 2], chance: 0.5 },
    ],
  },
  {
    id: 'herreria_brumaroja', name: 'Herrería de Brumaroja', kind: 'herrero', upgrades: true, priceMult: 1, restockTurns: 300, level: 2,
    buys: ['arma', 'armadura', 'secundaria', 'herramienta', 'material'],
    stock: [
      { pool: 'armas', count: [2, 3] },
      { pool: 'armaduras', count: [2, 3] },
      { item: 'pico_hierro', chance: 1 },
      { item: 'escudo_madera', chance: 0.7 },
    ],
  },
  {
    id: 'tienda_brumaroja', name: 'Tienda de ultramarinos', priceMult: 1, restockTurns: 250, level: 1,
    stock: [
      { item: 'pocion_curacion', qty: [3, 5] },
      { item: 'pocion_mana', qty: [1, 3] },
      { item: 'antidoto', qty: [1, 3] },
      { item: 'pan', qty: [5, 10] },
      { item: 'carne_seca', qty: [3, 6] },
      { item: 'pico_hierro', chance: 0.5 },
      { item: 'runa_vinculo', qty: [2, 4] },
      { item: 'bolsa_tela' }, { item: 'mochila_viaje', chance: 0.6 }, { item: 'cinturon_pociones', chance: 0.6 }, { item: 'bolsa_hierbas', chance: 0.5 },
      { pool: 'accesorios', count: [0, 1] },
    ],
  },
  {
    id: 'forja_ancla', name: 'Forja del Ancla', kind: 'herrero', upgrades: true, priceMult: 1.15, restockTurns: 300, level: 5,
    buys: ['arma', 'armadura', 'secundaria', 'herramienta', 'material'],
    stock: [
      { pool: 'armas', count: [3, 4] },
      { pool: 'armaduras', count: [3, 4] },
      { item: 'pico_acero', chance: 1 },
      { item: 'escudo_hierro', chance: 0.8 },
    ],
  },
  {
    id: 'alquimista_ceniza', name: 'Alquimista Vela Verde', kind: 'alquimista', priceMult: 0.9, restockTurns: 200, level: 3,
    buys: ['consumible', 'material'],
    stock: [
      { item: 'pocion_curacion', qty: [4, 8] },
      { item: 'pocion_curacion_mayor', qty: [1, 3] },
      { item: 'pocion_mana', qty: [3, 6] },
      { item: 'antidoto', qty: [2, 4] },
      { item: 'elixir_fuerza', qty: [1, 2] },
      { item: 'runa_vinculo', qty: [3, 6] },
      { item: 'runa_vinculo_plata', qty: [1, 2], chance: 0.7 },
      { item: 'runa_calma', chance: 0.4 },
      { item: 'runa_caza', chance: 0.4 },
      { item: 'tonico_vital', qty: [1, 3] },
      { item: 'elixir_defensa', chance: 0.6 },
      { item: 'bomba_fuego', qty: [1, 3], chance: 0.7 },
      { item: 'bomba_acida', qty: [1, 2], chance: 0.5 },
      { item: 'pergamino_escudo', chance: 0.5 },
      { item: 'caramelo_experiencia', qty: [1, 2], chance: 0.6 },
      { item: 'runa_filo', chance: 0.4 },
    ],
  },
  {
    id: 'mercado_ceniza', name: 'Puesto de Fabio', kind: 'general', priceMult: 1.1, restockTurns: 250, level: 4,
    stock: [
      { item: 'pan', qty: [5, 10] },
      { item: 'carne_seca', qty: [4, 8] },
      { item: 'pico_hierro', chance: 0.6 },
      { item: 'tomo_arcano', chance: 0.5 },
      { item: 'simbolo_sagrado', chance: 0.5 },
      { item: 'mochila_viaje' }, { item: 'mochila_reforzada', chance: 0.7 }, { item: 'mochila_explorador', chance: 0.35 }, { item: 'bolsa_runas', chance: 0.5 }, { item: 'carcaj_bombas', chance: 0.4 },
      { pool: 'accesorios', count: [1, 2] },
    ],
  },
] satisfies ShopDef[];
