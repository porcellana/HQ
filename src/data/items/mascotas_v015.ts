/** Caramelo de experiencia y huevos de mascota (v0.15.1). */
import type { ItemDef } from '../schema';

export default [
  {
    id: 'caramelo_experiencia', name: 'Caramelo de experiencia', kind: 'consumible', level: 1, value: 120, stackable: true, maxStack: 20, plain: true,
    icon: { shape: 'gema', color: '#ff80c0' },
    use: { candy: true, outOfCombatOnly: true },
    description: 'Sube un nivel a una mascota. Úsalo con la activa o desde Mascotas → Evoluciones / el establo.',
  },
  {
    id: 'huevo_misterioso', name: 'Huevo misterioso', kind: 'consumible', level: 2, value: 200, stackable: true, maxStack: 5, plain: true,
    icon: { shape: 'gema', color: '#e8e0b0' },
    use: { egg: true, outOfCombatOnly: true },
    description: 'Eclosiona al usarlo: una cría de una especie del lugar donde estés (a veces, una variante rara).',
  },
] satisfies ItemDef[];
