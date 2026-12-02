/**
 * v0.37.3 · ACTO II: «El Abismo nunca duerme del todo» (tras la victoria sobre Velkar; niveles 10-20).
 *  1  Lysa nota que la llama blanca vacila: pregunta al maestre Doran por los informes del gremio.
 *  2  Las sombras brotan por la Grieta del Abismo (bajo Puerto Ceniza; bandera `acto2_grieta`).
 *  3  El Heraldo del Abismo: «Velkar sólo fue la puerta». Al caer, revela dónde late el Corazón (bandera `acto2_corazon`).
 *  4  Ortun guarda un mapa antiguo de los fundadores de Brumaroja: muestra la fisura del Paso Gris.
 *  5  Corazón del Abismo: Nyx'Ahar. Final del Acto II (bandera `acto2_fin`).
 */
import type { QuestDef } from '../schema';

export default [
  {
    id: 'a2_1_vacila', name: 'La llama que vacila', kind: 'principal', giver: 'hermana_lysa', turnIn: 'maestre_doran', requiresFlag: 'victoria', minLevel: 9,
    description: 'Desde la caída de Velkar, la Llama Blanca del templo tiembla cada noche. Lysa teme que el Abismo no haya terminado. Pregunta al maestre Doran por los informes del gremio. (Recomendado: nivel 10.)',
    objectives: [{ type: 'talk', npc: 'maestre_doran', label: 'Habla con el maestre Doran en el gremio' }],
    completeText: 'Lysa te manda a mí, claro. Mira: el tablón se llena de encargos raros. Sombras en los caminos, cazadores que no vuelven... y todos señalan una grieta bajo el puerto. Esa losa se romperá a tu paso: la Llama te reconoce.',
    rewards: { xp: 1800, gold: 250, items: [{ item: 'pocion_curacion_mayor', qty: 3 }], flag: 'acto2_grieta' },
  },
  {
    id: 'a2_2_sombras', name: 'Sombras en la grieta', kind: 'principal', giver: 'maestre_doran', requires: ['a2_1_vacila'], minLevel: 10,
    description: 'La losa cedió: bajo Puerto Ceniza se abre la Grieta del Abismo (rincón suroeste de la ciudad). Abate a las sombras que suben por ella. (Recomendado: nivel 11-12.)',
    zoneHint: 'grieta_abismo',
    objectives: [{ type: 'kill', enemy: 'sombra_abismo', count: 5, label: 'Abate sombras del Abismo en la Grieta' }],
    completeText: 'Son tantas como las que mató Velkar... y más listas. Esto no es un resto: algo las manda. Sigue bajando; el fondo de la grieta tiene dueño.',
    rewards: { xp: 3200, gold: 400, items: [{ item: 'pocion_curacion_mayor', qty: 3 }, { item: 'pocion_mana', qty: 2 }], flag: 'a2_sombras' },
  },
  {
    id: 'a2_3_heraldo', name: 'El Heraldo del Abismo', kind: 'principal', giver: 'maestre_doran', turnIn: 'hermana_lysa', requires: ['a2_2_sombras'], minLevel: 12,
    description: 'Al fondo de la Grieta aguarda el Heraldo del Abismo, el que habló a Velkar. Destrúyelo y lleva la noticia a la Hermana Lysa. (Recomendado: nivel 13-15.)',
    objectives: [{ type: 'kill', enemy: 'heraldo_abismo', count: 1, label: 'Derrota al Heraldo del Abismo' }],
    completeText: '«Velkar sólo fue la puerta»... lo dijo, ¿verdad? Entonces hay algo más profundo. Sus cenizas huelen a una grieta del Paso Gris. Hay que saber más: Ortun, en Brumaroja, guarda los mapas de los fundadores.',
    rewards: { xp: 6000, gold: 700, items: [{ item: 'corona_heraldo' }, { item: 'pocion_curacion_suprema', qty: 2 }], flag: 'a2_heraldo' },
    endings: [
      { id: 'sellar', label: 'Sellar la grieta con la Llama', text: 'Lysa sella la Grieta con la Llama Blanca. Quedará cerrada, aunque ya no habrá botín abajo.', xpMult: 1.0, goldMult: 1.2, flag: 'a2_grieta_sellada' },
      { id: 'guardar', label: 'Dejar la grieta vigilada por el gremio', text: 'El gremio vigilará la Grieta. Habrá encargos, y peligro, durante años.', xpMult: 1.1, items: [{ item: 'pocion_curacion_suprema', qty: 1 }], flag: 'a2_grieta_vigilada' },
    ],
  },
  {
    id: 'a2_4_mapa', name: 'El mapa de los fundadores', kind: 'principal', giver: 'hermana_lysa', turnIn: 'alcalde_ortun', requires: ['a2_3_heraldo'], minLevel: 14,
    description: 'Ortun guarda en Brumaroja el mapa que dibujaron los fundadores de la aldea. Muéstrale el sello del Heraldo. (Recomendado: nivel 15.)',
    objectives: [
      { type: 'visit', zone: 'aldea_brumaroja', label: 'Vuelve a Brumaroja' },
      { type: 'talk', npc: 'alcalde_ortun', label: 'Habla con el alcalde Ortun' },
    ],
    completeText: '¡El sello! Mi abuelo me hablaba de ello: «el Abismo nunca duerme del todo». Los fundadores no huyeron de la niebla roja; la encerraron. Mira el mapa: la fisura mayor está en el Paso Gris, junto a las rocas del este. Allí late su corazón.',
    rewards: { xp: 7500, gold: 800, items: [{ item: 'pocion_curacion_suprema', qty: 3 }, { item: 'pocion_mana', qty: 3 }], flag: 'acto2_corazon' },
  },
  {
    id: 'a2_5_corazon', name: 'Nyx\'Ahar, Corazón del Abismo', kind: 'principal', giver: 'alcalde_ortun', turnIn: 'hermana_lysa', requires: ['a2_4_mapa'], minLevel: 17,
    description: 'La fisura del Paso Gris, junto a las rocas del este, conduce al Corazón del Abismo. Baja los cuatro pisos y acaba con Nyx\'Ahar antes de que despierte del todo. (Recomendado: nivel 18-20.)',
    objectives: [{ type: 'kill', enemy: 'corazon_abismo', count: 1, label: 'Derrota a Nyx\'Ahar, Corazón del Abismo' }],
    completeText: 'El latido se ha parado. No sé si para siempre: el Abismo es paciente. Pero hoy, héroe, has hecho lo que ningún fundador pudo. Brumaroja te dedicará una estatua... y yo, una plegaria cada noche.',
    rewards: { xp: 16000, gold: 3000, items: [{ item: 'cetro_nyx' }, { item: 'armadura_corazon' }, { item: 'pocion_curacion_suprema', qty: 5 }], flag: 'acto2_fin', pet: { species: 'aurelion', level: 20 } },
    endings: [
      { id: 'heroe', label: 'Aceptar la gloria', text: 'Brumaroja te aclama como la salvadora del mundo.', xpMult: 1.0, goldMult: 1.5, attitude: 2, flag: 'a2_gloria' },
      { id: 'guardian', label: 'Hacerte guardián de la grieta', text: 'Juras vigilar el Paso Gris. El gremio te nombrará Guardián del Abismo.', xpMult: 1.15, attitude: 3, flag: 'a2_guardian' },
    ],
  },
] satisfies QuestDef[];
