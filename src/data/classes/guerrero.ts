import type { ClassDef } from '../schema';

export default {
  id: 'guerrero',
  name: 'Guerrero',
  role: 'Muro de acero',
  description: 'Veterano de mil escaramuzas. Mucha vida y armadura, y golpes que parten escudos.',
  baseStats: { FUE: 15, DES: 12, CON: 14, INT: 8, SAB: 10, CAR: 11 },
  primary: ['FUE', 'CON'],
  hitDie: 10,
  resource: { name: 'Vigor', short: 'VIG', base: 4, perLevel: 1, stat: 'CON', color: '#d08a3a' },
  armorBonus: 0,
  movement: 5,
  skillProficiencies: ['atletismo', 'intimidacion', 'percepcion'],
  startingItems: [
    { item: 'espada_larga', equip: true }, { item: 'cota_escamas', equip: true }, { item: 'escudo_madera', equip: true },
    { item: 'botas_cuero', equip: true }, { item: 'pocion_curacion', qty: 2 }, { item: 'pan', qty: 2 },
  ],
  critRange: 20,
  startingGold: 30,
  traits: ['Empieza con cota de escamas y escudo', 'Dado de golpe d10: la vida que más crece'],
  look: { overlay: 'guerrero', cloth: '#7a808c', clothDark: '#4e535e', pants: '#3a3340', hat: '#9aa0ac' },
  skills: [
    {
      id: 'golpe_poderoso', name: 'Golpe poderoso', icon: '⚔️', unlockLevel: 1, cost: 2, cooldown: 0, tier: { kind: 'basic' },
      target: 'enemy', range: 1, description: 'Un tajo brutal que suma 1d8 de daño.',
      effects: [{ type: 'attack', extraDice: '1d8' }],
    },
    {
      id: 'segundo_aliento', name: 'Segundo aliento', icon: '💪', unlockLevel: 3, cost: 3, cooldown: 8, tier: { kind: 'uses', rest: 'short', n: 1, per: 10 },
      target: 'self', range: 0, description: 'Recuperas 1d10 + tu nivel de vida.',
      effects: [{ type: 'heal', dice: '1d10', perLevel: 1 }],
    },
    {
      id: 'torbellino', name: 'Torbellino', icon: '🌀', unlockLevel: 6, cost: 4, cooldown: 3, tier: { kind: 'uses', rest: 'short', n: 2, per: 8 },
      target: 'self', range: 1, description: 'Atacas a todos los enemigos adyacentes.',
      effects: [{ type: 'attack', allAdjacent: true }],
    },
    {
      id: 'grito_de_guerra', name: 'Grito de guerra', icon: '📯', unlockLevel: 10, cost: 3, cooldown: 10, tier: { kind: 'uses', rest: 'short', n: 1, per: 10 },
      target: 'self', range: 0, description: '+2 al ataque y +2 al daño durante 4 turnos.',
      effects: [{ type: 'buff', stat: 'ataque', amount: 2, turns: 4 }, { type: 'buff', stat: 'daño', amount: 2, turns: 4 }],
    },
    {
      id: 'golpe_aturdidor', name: 'Golpe aturdidor', icon: '🔨', unlockLevel: 15, cost: 5, cooldown: 4, tier: { kind: 'uses', rest: 'short', n: 1, per: 8 },
      target: 'enemy', range: 1, description: 'Golpe con 2d8 extra que aturde 1 turno (60%).',
      effects: [{ type: 'attack', extraDice: '2d8', applyStatus: { id: 'aturdido', chance: 0.6, turns: 1 } }],
    },
    {
      id: 'tajo_flanco', name: 'Tajo en el flanco', icon: '🩸', unlockLevel: 5, cost: 3, cooldown: 2, tier: { kind: 'basic' },
      target: 'enemy', range: 1, description: 'Golpe con 1d6 extra que hace sangrar (70%).',
      effects: [{ type: 'attack', extraDice: '1d6', applyStatus: { id: 'sangrado', chance: 0.7, turns: 3 } }],
    },
    {
      id: 'muro_acero', name: 'Muro de acero', icon: '🛡️', unlockLevel: 8, cost: 3, cooldown: 6, tier: { kind: 'uses', rest: 'short', n: 1, per: 8 },
      target: 'self', range: 0, description: '+3 a la CA durante 4 turnos.',
      effects: [{ type: 'buff', stat: 'ca', amount: 3, turns: 4 }],
    },
    {
      id: 'ejecucion', name: 'Ejecución', icon: '⚰️', unlockLevel: 12, cost: 5, cooldown: 3, tier: { kind: 'uses', rest: 'short', n: 2, per: 8 },
      target: 'enemy', range: 1, description: 'Golpe con 1d8 extra; +3d8 si el objetivo sangra o arde.',
      effects: [{ type: 'attack', extraDice: '1d8', combo: { status: 'sangrado', dice: '3d8', consume: true } }],
    },
    {
      id: 'furia_acero', name: 'Furia de acero', icon: '⚡', unlockLevel: 18, cost: 9, cooldown: 6, tier: { kind: 'uses', rest: 'long', n: 1, per: 10 },
      target: 'enemy', range: 1, description: 'Ultimate: tres tajos seguidos con 1d8 extra cada uno.',
      effects: [{ type: 'attack', extraDice: '1d8', hits: 3, toHitBonus: 2 }],
    },
    {
      id: 'ultimo_bastion', name: 'Último bastión', icon: '🏰', unlockLevel: 20, cost: 10, cooldown: 12, tier: { kind: 'uses', rest: 'long', n: 1 },
      target: 'self', range: 0, description: 'Ultimate: curas 4d10, +4 a la CA y +3 al daño durante 5 turnos.',
      effects: [{ type: 'heal', dice: '4d10', perLevel: 1 }, { type: 'buff', stat: 'ca', amount: 4, turns: 5 }, { type: 'buff', stat: 'daño', amount: 3, turns: 5 }],
    },
  ],
} satisfies ClassDef;
