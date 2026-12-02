/** v0.37.1 · Jefes de nivel 12-20: mazmorras generadas y Acto II («el Abismo nunca duerme del todo»). */
import type { EnemyDef } from '../schema';

export default [
  {
    id: 'senor_cripta', name: 'Hueso Mayor, Señor de la Cripta', family: 'no-muerto', level: 12, hp: '16d10+32', ac: 17, speed: 1, movement: 4, sight: 9, ai: 'boss', boss: true,
    attack: { name: 'Maza de fémures', toHit: 10, dice: '3d8+5', damageType: 'contundente', range: 1 },
    spells: [{ id: 'llamada_huesos', name: 'Llamada de huesos', kind: 'summon', summon: { enemy: 'esqueleto_arquero', count: 2 }, range: 0, cooldown: 8 }],
    phases: [
      { hpBelow: 0.6, message: 'Los huesos del suelo se levantan.', summon: { enemy: 'caballero_esqueleto', count: 1 } },
      { hpBelow: 0.3, message: 'Hueso Mayor ruge y se endurece.', toHitBonus: 2, damageBonus: 3 },
    ],
    resist: ['necrotico', 'perforante'], vulnerable: ['sagrado', 'contundente'], immune: ['veneno'],
    xp: 2600, description: 'Un caudillo muerto que no aceptó el descanso.',
    look: { shape: 'esqueleto', main: '#cfc6b0', dark: '#4a4438', accent: '#a02a2a', eye: '#ff6020', crown: true }, lootTable: 'jefe',
  },
  {
    id: 'heraldo_abismo', name: 'El Heraldo del Abismo', family: 'humano', level: 15, hp: '22d10+66', ac: 18, speed: 1, movement: 5, sight: 10, ai: 'boss', boss: true,
    attack: { name: 'Hoja de sombra', toHit: 12, dice: '3d10+6', damageType: 'necrotico', range: 1 },
    spells: [
      { id: 'grito_vacio', name: 'Grito del vacío', kind: 'damage', dice: '6d8', damageType: 'necrotico', range: 6, radius: 1, save: 'SAB', dc: 18, cooldown: 3 },
      { id: 'llamar_sombras', name: 'Llamar a las sombras', kind: 'summon', summon: { enemy: 'sombra_abismo', count: 1 }, range: 0, cooldown: 7 },
    ],
    phases: [
      { hpBelow: 0.66, message: '«Velkar sólo fue la puerta. Yo soy la voz.»', summon: { enemy: 'acolito_abismo', count: 2 } },
      { hpBelow: 0.33, message: 'El Heraldo se desgarra y el Abismo respira por él.', heal: 0.12, toHitBonus: 2, damageBonus: 4 },
    ],
    resist: ['necrotico'], vulnerable: ['sagrado'], immune: ['veneno', 'aturdido'],
    xp: 5200, description: 'Lo que Velkar invocó, y que sobrevivió a su caída.',
    look: { shape: 'humanoide', overlay: 'guerrero', main: '#2a2236', dark: '#0a0610', accent: '#9a30d0', eye: '#ff40ff', crown: true }, lootTable: 'jefe_heraldo',
  },
  {
    id: 'titan_hueco', name: 'Titán Hueco', family: 'orco', level: 18, hp: '28d12+84', ac: 19, speed: 1, movement: 4, sight: 9, ai: 'boss', boss: true,
    attack: { name: 'Puño vacío', toHit: 14, dice: '4d10+8', damageType: 'contundente', range: 1 },
    spells: [{ id: 'temblor', name: 'Temblor', kind: 'damage', dice: '6d8', damageType: 'contundente', range: 4, radius: 2, save: 'DES', dc: 19, applyStatus: { id: 'aturdido', chance: 0.4, turns: 1 }, cooldown: 3 }],
    phases: [
      { hpBelow: 0.6, message: 'La armadura se resquebraja: dentro sólo hay oscuridad.', toHitBonus: 1, damageBonus: 4 },
      { hpBelow: 0.3, message: 'El Titán golpea el suelo y el techo cae.', summon: { enemy: 'engendro_abismo', count: 1 }, damageBonus: 4 },
    ],
    resist: ['cortante', 'perforante'], immune: ['veneno', 'sangrado'],
    xp: 7400, description: 'Una armadura gigante habitada por nada.',
    look: { shape: 'humanoide', overlay: 'guerrero', main: '#5a5a6a', dark: '#1a1a24', accent: '#7a2aa0', eye: '#c060ff', crown: true }, lootTable: 'jefe',
  },
  {
    id: 'corazon_abismo', name: 'Nyx\'Ahar, Corazón del Abismo', family: 'bestia', level: 20, hp: '34d12+136', ac: 20, speed: 1, movement: 4, sight: 12, ai: 'boss', boss: true,
    attack: { name: 'Tentáculos de vacío', toHit: 16, dice: '4d10+10', damageType: 'necrotico', range: 2, applyStatus: { id: 'sangrado', chance: 0.4, turns: 3 } },
    spells: [
      { id: 'noche_eterna', name: 'Noche eterna', kind: 'damage', dice: '8d8', damageType: 'necrotico', range: 7, radius: 2, save: 'CON', dc: 20, cooldown: 3 },
      { id: 'brotar', name: 'Brotar', kind: 'summon', summon: { enemy: 'devorador_abismo', count: 1 }, range: 0, cooldown: 9 },
    ],
    phases: [
      { hpBelow: 0.75, message: 'El suelo late. Algo enorme abre un ojo.', summon: { enemy: 'vigia_abismo', count: 2 } },
      { hpBelow: 0.5, message: '«NUNCA DUERMO.» El Corazón se alimenta de la cueva.', heal: 0.1, toHitBonus: 2, damageBonus: 4 },
      { hpBelow: 0.25, message: 'Nyx\'Ahar se desgarra: todo el Abismo la sostiene.', summon: { enemy: 'segador_abismo', count: 1 }, damageBonus: 6 },
    ],
    resist: ['necrotico', 'frio'], vulnerable: ['sagrado'], immune: ['veneno', 'aturdido'],
    xp: 12000, description: 'El Abismo, hecho carne. Velkar sólo quiso despertarlo; tú lo has encontrado.',
    look: { shape: 'medusa', main: '#3a1a4a', dark: '#0a0412', accent: '#d050ff', eye: '#ffe040', crown: true }, lootTable: 'jefe_corazon',
  },
] satisfies EnemyDef[];
