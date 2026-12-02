/** v0.37.3 · Acto II. Corazón del Abismo: entrada en paso_gris (salida '6'), abierta por la bandera `acto2_corazon`. */
import type { DungeonDef } from '../schema';

export default {
  id: 'corazon_abismo',
  name: 'Corazón del Abismo',
  description: 'Las paredes laten. Cada paso resuena como un latido enorme.',
  level: 16,
  floors: 4,
  width: 48,
  height: 48,
  rooms: [10, 13],
  wallTile: 'muro_cripta',
  floorTile: 'suelo_cripta',
  darkness: 0.4,
  surface: { zone: 'paso_gris', arrive: '6' },
  requiresFlag: 'acto2_corazon',
  lockedText: 'Una grieta late bajo las rocas del Paso Gris, pero aún no sabes cómo cruzarla.',
  floorEncounters: [
    {
      initial: 5, perStepChance: 0.012, maxActive: 11, minDistance: 7,
      groups: [
        { enemy: 'sombra_abismo', weight: 3, min: 1, max: 2 },
        { enemy: 'caballero_abismo', weight: 3, min: 1, max: 2 },
        { enemy: 'vigia_abismo', weight: 2, min: 1, max: 2 },
      ],
    },
    {
      initial: 5, perStepChance: 0.012, maxActive: 12, minDistance: 7,
      groups: [
        { enemy: 'segador_abismo', weight: 3, min: 1, max: 1 },
        { enemy: 'vigia_abismo', weight: 3, min: 1, max: 2 },
        { enemy: 'engendro_abismo', weight: 2, min: 1, max: 1 },
      ],
    },
    {
      initial: 6, perStepChance: 0.012, maxActive: 12, minDistance: 7,
      groups: [
        { enemy: 'engendro_abismo', weight: 3, min: 1, max: 2 },
        { enemy: 'segador_abismo', weight: 3, min: 1, max: 2 },
        { enemy: 'devorador_abismo', weight: 2, min: 1, max: 1 },
      ],
    },
    {
      initial: 6, perStepChance: 0.012, maxActive: 13, minDistance: 7,
      groups: [
        { enemy: 'devorador_abismo', weight: 3, min: 1, max: 1 },
        { enemy: 'vigia_abismo', weight: 3, min: 2, max: 2 },
        { enemy: 'segador_abismo', weight: 2, min: 1, max: 2 },
        { enemy: 'caballero_abismo', weight: 2, min: 1, max: 2 },
      ],
    },
  ],
  chestLoot: 'cofre',
  chestsPerFloor: [3, 4],
  lockedChance: 0.5,
  trapsPerFloor: [3, 6],
  traps: ['fuego', 'dardos', 'pinchos'],
  oresPerFloor: [1, 3],
  ores: ['plata', 'gema'],
  boss: {
    enemy: 'corazon_abismo',
    guards: [{ enemy: 'vigia_abismo', x: 6, y: 8 }, { enemy: 'vigia_abismo', x: 15, y: 8 }],
    map: [
      '######################',
      '##########11##########',
      '##########..##########',
      '######..........######',
      '#####............#####',
      '####..##......##..####',
      '####..............####',
      '###................###',
      '###.......X........###',
      '###................###',
      '####..##......##..####',
      '####..............####',
      '#####............#####',
      '######..........######',
      '##########..##########',
      '##########33##########',
      '######################',
    ],
  },
} satisfies DungeonDef;
