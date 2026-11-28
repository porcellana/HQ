/** Eventos al viajar con mascotas (v0.15.1): huevos, crías abandonadas y criadores. */
import type { DialogOption, TravelEventDef } from '../schema';

const END: DialogOption = { label: 'Seguir tu camino', action: { type: 'end' } };
const fin = (text: string, effects: NonNullable<TravelEventDef['dialog'][string]['effects']> = []): TravelEventDef['dialog'][string] => ({ text, effects, options: [END] });

export default [
  {
    id: 'nido_huevo', name: 'Nido abandonado', icon: '🥚', weight: 8,
    npc: { name: 'Nido', title: 'Entre las raíces', look: { cloth: '#8a7a5a', clothDark: '#5a4a3a', pants: '#3a2f22', hair: '#3a2418', skin: '#d9a67a' } },
    dialog: {
      inicio: {
        text: '(Entre las raíces hay un nido con un huevo tibio. No se ve a la madre por ninguna parte.)',
        options: [
          { label: 'Llevarte el huevo con cuidado', check: { skill: 'perspicacia', dc: 9, success: 'ok', failure: 'ko' } },
          { label: 'Esperar a ver si vuelve la madre', check: { skill: 'sigilo', dc: 12, success: 'madre', failure: 'nada' } },
          END,
        ],
      },
      ok: fin('(El huevo vibra y se calma en tus manos.) Te lo guardas: nacerá cuando lo uses.', [{ type: 'item', item: 'huevo_misterioso' }, { type: 'xp', amount: 8, perLevel: true }]),
      ko: fin('(El huevo se te escurre y se parte... pero dentro asoma una cría curiosa.)', [{ type: 'pet', egg: true, shinyChance: 0.05 }]),
      madre: fin('(Una criatura cae del cielo, te mira, deja a su cría a tus pies y se aleja.)', [{ type: 'pet', nearEvo: true, shinyChance: 0.06 }, { type: 'xp', amount: 10, perLevel: true }]),
      nada: fin('(Pasa un buen rato. Nadie vuelve. Te llevas el huevo por si acaso.)', [{ type: 'item', item: 'huevo_misterioso' }]),
    },
  },
  {
    id: 'criador_ambulante', name: 'Criador ambulante', icon: '🐾', weight: 7, minLevel: 3,
    npc: { name: 'Mirta la criadora', title: 'Criadora ambulante', look: { cloth: '#5a8a5a', clothDark: '#3a5a3a', pants: '#4a3a2a', hair: '#8a5a2a', skin: '#d9a67a' } },
    dialog: {
      inicio: {
        text: ['(Una mujer con cestas de mimbre te saluda.) Crío bichitos para quien los trata con respeto. ¿Te interesa algo?', '(Un trino sale de una de sus cestas.) ¿Buscas compañía de cuatro patas... o de alas?'],
        options: [
          { label: 'Comprar un caramelo de experiencia (80 oro)', ifGold: 80, goto: 'caramelo' },
          { label: 'Comprar un huevo (150 oro)', ifGold: 150, goto: 'huevo' },
          { label: 'Preguntarle por las evoluciones', goto: 'consejo' },
          END,
        ],
      },
      caramelo: fin('Dáselo a quien más lo merezca. Un nivel de golpe.', [{ type: 'gold', amount: -80 }, { type: 'item', item: 'caramelo_experiencia' }]),
      huevo: fin('Cuídalo bien. Nadie sabe qué saldrá de él.', [{ type: 'gold', amount: -150 }, { type: 'item', item: 'huevo_misterioso' }]),
      consejo: {
        text: 'Hay quienes cambian con el nivel, otros con el cariño, otros con una piedra. Mira la pestaña «Evoluciones» de tus mascotas: allí verás qué necesita cada una.',
        options: [{ label: 'Gracias, Mirta', goto: 'inicio' }, END],
      },
    },
  },
  {
    id: 'cria_herida', name: 'Cría herida', icon: '🩹', weight: 6,
    npc: { name: 'Cría herida', title: 'Gime bajito', look: { cloth: '#a08060', clothDark: '#604830', pants: '#302820', hair: '#3a2418', skin: '#d9a67a' } },
    dialog: {
      inicio: {
        text: '(Una cría tiembla entre unos matorrales, con una pata atrapada en una trampa de cazador.)',
        options: [
          { label: 'Liberarla con cuidado', check: { skill: 'juego_manos', dc: 11, success: 'libre', failure: 'mordisco' } },
          { label: 'Calmarla con una poción de curación', ifGold: 0, goto: 'calmar' },
          END,
        ],
      },
      libre: fin('(Se frota contra tu pierna y decide seguirte.)', [{ type: 'pet', nearEvo: true, shinyChance: 0.08 }]),
      mordisco: fin('(Te muerde, asustada, pero acaba cediendo.)', [{ type: 'hurt', pct: 6 }, { type: 'pet', shinyChance: 0.04 }]),
      calmar: fin('(La criatura se deja ayudar y huye, agradecida. Deja un caramelo brillante entre las hojas.)', [{ type: 'item', item: 'caramelo_experiencia' }]),
    },
  },
] satisfies TravelEventDef[];
