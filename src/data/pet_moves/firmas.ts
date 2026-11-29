/** Movimientos firma de las formas finales especiales (v0.25). */
import type { PetMoveDef } from '../schema';

export default [
  { id: 'ignicion_ancestral', name: 'Ignición ancestral', icon: '☄️', type: 'fuego', kind: 'daño', dice: '3d6', stat: 'mag', range: 3, radius: 1, cooldown: 4,
    description: 'Firma de Ignivor: una columna de fuego antiguo que arrasa el área.', applyStatus: { id: 'quemado', chance: 0.5, turns: 3 } },
  { id: 'marea_ancestral', name: 'Marea ancestral', icon: '🌊', type: 'agua', kind: 'curar', heal: '4d6', range: 0, cooldown: 5, cleanse: true,
    description: 'Firma de Leviatán: una marea de luna que cura 4d6 + magia/3 PV y limpia los estados.' },
  { id: 'corteza_del_mundo', name: 'Corteza del mundo', icon: '🌳', type: 'planta', kind: 'proteger', range: 0, cooldown: 6, shield: { amount: 4, turns: 4 },
    description: 'Firma de Silvarrey: te cubre una corteza viva (+4 CA durante 4 turnos).' },
] satisfies PetMoveDef[];
