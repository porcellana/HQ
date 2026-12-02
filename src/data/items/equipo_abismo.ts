/** v0.37.1 · Equipo de nivel 12-20 (botín de zonas lejanas y jefes del Acto II). */
import type { ItemDef } from '../schema';

type W = ItemDef['weapon'];
const wp = (id: string, name: string, lv: number, value: number, shape: string, color: string, weapon: NonNullable<W>, stats?: ItemDef['stats'], description?: string): ItemDef => ({
  id, name, kind: 'arma', slot: 'arma', level: lv, value, icon: { shape, color } as ItemDef['icon'], weapon, ...(stats ? { stats } : {}), ...(description ? { description } : {}),
  ...(lv >= 6 ? { reqLevel: lv - 2 } : {}),
});
const ar = (id: string, name: string, slot: 'cabeza' | 'pecho' | 'manos' | 'piernas' | 'pies' | 'secundaria', lv: number, value: number, shape: string, color: string, ac: number, stats?: ItemDef['stats'], maxDex?: number, description?: string): ItemDef => ({
  id, name, kind: slot === 'secundaria' ? 'secundaria' : 'armadura', slot, level: lv, value, icon: { shape, color } as ItemDef['icon'], armor: { ac, ...(maxDex !== undefined ? { maxDex } : {}) },
  ...(stats ? { stats } : {}), ...(description ? { description } : {}), ...(lv >= 6 ? { reqLevel: lv - 2 } : {}),
});

export default [
  wp('espada_acero_negro', 'Espada de acero negro', 12, 520, 'espada', '#4a4a5a', { type: 'espada', dice: '2d6', stat: 'FUE', damageType: 'cortante', range: 1 }, { FUE: 1 }),
  wp('hacha_gigante', 'Hacha de gigante', 13, 600, 'hacha', '#8a909c', { type: 'hacha', dice: '2d8', stat: 'FUE', damageType: 'cortante', range: 1, twoHanded: true }),
  wp('maza_albor', 'Maza del albor', 14, 640, 'maza', '#e8d890', { type: 'maza', dice: '2d6', stat: 'FUE', damageType: 'sagrado', range: 1 }, { SAB: 1 }, 'Brilla ante los no-muertos.'),
  wp('daga_vacio', 'Daga del vacío', 15, 700, 'daga', '#6a40a0', { type: 'daga', dice: '1d8', stat: 'DES', damageType: 'necrotico', range: 1, critRange: 19 }, { DES: 2 }),
  wp('arco_trueno_alto', 'Arco de tormenta', 16, 820, 'arco', '#6a90c8', { type: 'arco', dice: '2d8', stat: 'DES', damageType: 'rayo', range: 6, twoHanded: true }, { DES: 1 }),
  wp('baston_eclipse', 'Bastón del eclipse', 17, 900, 'baston', '#4a2a7a', { type: 'baston', dice: '2d6', stat: 'FUE', damageType: 'arcano', range: 1, twoHanded: true }, { INT: 2, recurso: 3 }),
  wp('espada_alba_rota', 'Espada del Alba Rota', 18, 1200, 'espada', '#f0e0a0', { type: 'espada', dice: '3d6', stat: 'FUE', damageType: 'sagrado', range: 1 }, { FUE: 2, CAR: 1 }, 'Forjada contra el Abismo.'),
  wp('lanza_corazon', 'Lanza del Corazón', 19, 1500, 'espada', '#c060ff', { type: 'espada', dice: '3d8', stat: 'DES', damageType: 'necrotico', range: 1 }, { DES: 2, FUE: 1 }),
  wp('cetro_nyx', 'Cetro de Nyx', 20, 2200, 'baston', '#d050ff', { type: 'baston', dice: '3d8', stat: 'FUE', damageType: 'arcano', range: 1, twoHanded: true }, { INT: 3, SAB: 1, recurso: 4 }, 'Aún susurra.'),
  ar('yelmo_abismal', 'Yelmo abismal', 'cabeza', 14, 380, 'casco', '#3a3048', 2, { CON: 1 }),
  ar('peto_acero_negro', 'Peto de acero negro', 'pecho', 13, 700, 'pecho', '#4a4a5a', 6, { CON: 1 }, 1),
  ar('manto_sombras', 'Manto de sombras', 'pecho', 15, 640, 'pecho', '#2a1a3a', 3, { DES: 2, INT: 1 }),
  ar('grebas_vigia', 'Grebas del vigía', 'piernas', 16, 460, 'piernas', '#5a5a6a', 3, { CON: 1 }),
  ar('botas_cierzo', 'Botas del viento', 'pies', 16, 420, 'botas', '#7aa0c8', 1, { DES: 2 }),
  ar('guanteletes_titan', 'Guanteletes del titán', 'manos', 18, 600, 'guantes', '#8a8a9a', 2, { FUE: 2 }),
  ar('escudo_alba', 'Escudo del Alba', 'secundaria', 17, 900, 'escudo', '#f0e0a0', 4, { CON: 1, SAB: 1 }),
  ar('armadura_corazon', 'Armadura del Corazón', 'pecho', 20, 2600, 'pecho', '#7a2aa0', 8, { CON: 2, FUE: 1 }, 1, 'Late como algo vivo.'),
  ar('corona_heraldo', 'Corona del Heraldo', 'cabeza', 19, 1800, 'casco', '#9a30d0', 3, { INT: 2, CAR: 1 }),
] satisfies ItemDef[];
