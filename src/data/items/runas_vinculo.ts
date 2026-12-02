/**
 * Escala de runas de vínculo (v0.29.0): de la básica a la primigenia, más variantes especializadas.
 * Todo en datos: el motor (`game/pets/runes.ts`, `capture.ts`) sólo lee `use.bind*`.
 *  - bindBonus: suma a la probabilidad. bindFloor: mínimo si la criatura está debilitada (PV ≤ 50 %).
 *  - bindLevels: niveles extra que la runa «aguanta» (efectiva hasta nivel tuyo + 2 + N).
 *  - bindReach: alcance de lanzamiento. bindFocus: bonus si la criatura cumple la condición.
 */
import type { ItemDef, PetType, Rarity } from '../schema';

type U = NonNullable<ItemDef['use']>;
const rune = (id: string, name: string, level: number, value: number, rarity: Rarity, shape: string, color: string, use: U, description: string, maxStack = 20): ItemDef => ({
  id, name, kind: 'consumible', level, value, stackable: true, maxStack, plain: true, fixedRarity: rarity,
  icon: { shape, color }, use: { bind: true, ...use }, description,
});

const TYPES: Array<[PetType, string, string]> = [
  ['fuego', 'de fuego', '#ff7a3a'], ['agua', 'de agua', '#4aa8ff'], ['planta', 'de bosque', '#6ccf5a'], ['tierra', 'de tierra', '#c0924a'],
  ['sombra', 'de sombra', '#9a6ad0'], ['luz', 'de luz', '#ffe27a'], ['hielo', 'de escarcha', '#9ae0ff'], ['rayo', 'de tormenta', '#e6d84a'],
];

export default [
  // Escala principal (v0.37.2, nombres): Runa → Súper runa → Ultra runa → Mega runa → Giga runa (ids: runa_vinculo, _plata, _oro, _abismo, _primigenia; no cambian por los guardados). La básica (`runa_vinculo`) está en consumibles.ts.
  rune('runa_vinculo_plata', 'Súper runa', 3, 120, 'poco_comun', 'runa_plata', '#c8d6e8',
    { bindTier: 2, bindBonus: 0.08, bindFloor: 0.45, bindLevels: 1, bindReach: 5 },
    'Súper runa: +8 % y mínimo del 45 % con la criatura debilitada. Efectiva hasta nivel tuyo + 3.'),
  rune('runa_vinculo_oro', 'Ultra runa', 8, 380, 'raro', 'runa_oro', '#f0c040',
    { bindTier: 3, bindBonus: 0.16, bindFloor: 0.6, bindLevels: 3, bindReach: 6 },
    'Ultra runa: +16 %, mínimo del 60 % con la criatura debilitada y alcance 6. Efectiva hasta nivel tuyo + 5.', 10),
  rune('runa_vinculo_abismo', 'Mega runa', 14, 1200, 'epico', 'runa_maestra', '#b070ff',
    { bindTier: 4, bindBonus: 0.28, bindFloor: 0.78, bindLevels: 6, bindReach: 7 },
    'Mega runa: +28 %, mínimo del 78 % con la criatura debilitada y alcance 7. Efectiva hasta nivel tuyo + 8.', 5),
  rune('runa_vinculo_primigenia', 'Giga runa', 20, 3600, 'legendario', 'runa_maestra', '#ff9a3a',
    { bindTier: 5, bindBonus: 0.4, bindFloor: 0.9, bindLevels: 10, bindReach: 8 },
    'Giga runa, la de los primeros vínculos: +40 %, mínimo del 90 % y alcance 8. Casi nada se le resiste (nivel tuyo + 12).', 3),
  // Especializadas.
  rune('runa_calma', 'Runa de calma', 4, 150, 'poco_comun', 'runa_calma', '#8ac8e8',
    { bindTier: 2, bindBonus: 0.03, bindFloor: 0.4, bindLevels: 1, bindFocus: { kind: 'calma', bonus: 0.25 } },
    'Para criaturas dormidas o aturdidas (+25 %).'),
  rune('runa_caza', 'Runa de caza', 4, 150, 'poco_comun', 'runa_caza', '#e87a5a',
    { bindTier: 2, bindBonus: 0.03, bindFloor: 0.5, bindLevels: 1, bindFocus: { kind: 'caza', bonus: 0.22 } },
    'Para criaturas con PV ≤ 35 % (+22 %).'),
  rune('runa_red_luz', 'Red de luz', 9, 420, 'raro', 'runa_red', '#6ff0d8',
    { bindTier: 3, bindBonus: 0.1, bindFloor: 0.5, bindLevels: 2, bindReach: 6, bindKeep: true },
    'Una red de luz que no se pierde al fallar: se recoge y puedes volver a lanzarla.', 10),
  ...TYPES.map(([t, nm, col]) => rune(`runa_tipo_${t}`, `Runa ${nm}`, 5, 190, 'poco_comun', 'runa_tipo', col,
    { bindTier: 2, bindBonus: 0.04, bindFloor: 0.4, bindLevels: 1, bindFocus: { kind: 'tipo', type: t, bonus: 0.22 } },
    `Afinada a criaturas de tipo ${t} (+22 %).`)),
] satisfies ItemDef[];
