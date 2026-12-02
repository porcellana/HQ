/** Objetos para curar y revivir mascotas (v0.19). Se usan desde Mascotas → Curar con objeto (o en batalla los de curación). */
import type { ItemDef } from '../schema';

export default [
  {
    id: 'vendaje_criatura', name: 'Vendaje de campaña', kind: 'consumible', level: 1, value: 14, stackable: true, maxStack: 50, plain: true,
    icon: { shape: 'pocion', color: '#e8e0d0' }, use: { heal: '1d8+4' },
    description: 'Recupera 1d8+4 PV a ti o a una mascota. Barato y siempre útil.',
  },
  {
    id: 'hierba_sanadora', name: 'Hierba sanadora', kind: 'consumible', level: 1, value: 9, stackable: true, maxStack: 50, plain: true,
    icon: { shape: 'pocion', color: '#6cc060' }, use: { heal: '1d6+2' },
    description: 'Una cataplasma de hierbas: recupera 1d6+2 PV a ti o a una mascota.',
  },
  {
    id: 'pluma_fenix', name: 'Pluma de fénix', kind: 'consumible', level: 6, value: 220, stackable: true, maxStack: 10, plain: true,
    icon: { shape: 'gema', color: '#ff9040' }, use: { petRevive: 0.6, outOfCombatOnly: true },
    description: 'Revive a una mascota herida con el 60 % de su vida. Se usa desde la pantalla de Mascotas.',
  },
  {
    id: 'ceniza_vital', name: 'Ceniza vital', kind: 'consumible', level: 2, value: 70, stackable: true, maxStack: 20, plain: true,
    icon: { shape: 'polvo', color: '#c0b0a0' }, use: { petRevive: 0.25, outOfCombatOnly: true },
    description: 'Despierta a una mascota herida con el 25 % de su vida. Se usa desde la pantalla de Mascotas.',
  },
] satisfies ItemDef[];
