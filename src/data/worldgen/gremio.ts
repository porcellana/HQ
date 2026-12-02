/** v0.37.3 · Tablón del gremio: rangos, reputación y textos de los contratos (datos puros). */

/** Turnos que dura una tanda de contratos antes de renovarse. */
export const BOARD_PERIOD = 300;

export interface GuildRank {
  /** Letra del contrato (E, D, C, B, A, S). */
  letter: string;
  /** Título del aventurero en el gremio. */
  title: string;
  /** Nivel de jugador a partir del cual los contratos de este rango tienen sentido. */
  minLevel: number;
  /** Reputación necesaria para tener este rango. */
  rep: number;
  /** Multiplicador de recompensa de los contratos de este rango. */
  mult: number;
  /** Recompensa al ascender a este rango. */
  promo: { gold: number; items: Array<{ item: string; qty?: number }> };
}

export const GUILD_RANKS: readonly GuildRank[] = [
  { letter: 'E', title: 'Novato', minLevel: 1, rep: 0, mult: 1, promo: { gold: 0, items: [] } },
  { letter: 'D', title: 'Aprendiz', minLevel: 4, rep: 15, mult: 1.15, promo: { gold: 100, items: [{ item: 'pocion_curacion', qty: 3 }, { item: 'mochila_reforzada' }] } },
  { letter: 'C', title: 'Veterano', minLevel: 8, rep: 45, mult: 1.3, promo: { gold: 300, items: [{ item: 'pocion_curacion_mayor', qty: 3 }, { item: 'mochila_explorador' }] } },
  { letter: 'B', title: 'Experto', minLevel: 12, rep: 100, mult: 1.5, promo: { gold: 700, items: [{ item: 'pocion_curacion_mayor', qty: 5 }, { item: 'caramelo_experiencia', qty: 1 }, { item: 'mochila_aventurero' }] } },
  { letter: 'A', title: 'Élite', minLevel: 16, rep: 200, mult: 1.75, promo: { gold: 1500, items: [{ item: 'pocion_curacion_suprema', qty: 3 }, { item: 'caramelo_experiencia', qty: 2 }, { item: 'mochila_gremio' }] } },
  { letter: 'S', title: 'Leyenda del gremio', minLevel: 20, rep: 350, mult: 2, promo: { gold: 3000, items: [{ item: 'pocion_curacion_suprema', qty: 5 }, { item: 'caramelo_experiencia', qty: 3 }] } },
];

/** Reputación que da un contrato según su rango. */
export const REP_PER_CONTRACT = (rankIdx: number): number => 4 + 3 * rankIdx;

/** Contratos por tanda según el tipo de asentamiento. */
export const BOARD_SIZE: Record<string, number> = { ciudad: 6, pueblo: 4, aldea: 3 };

export const BOARD_FLAG = 'gremio:rep';

export const BOARD_GREETINGS = [
  'El tablón se renueva con el tiempo: lo que no coges hoy, mañana lo coge otro.',
  'Cada contrato lleva el sello de su rango. Cumple y sube en el gremio.',
  'Encargos de todo tipo. El gremio paga bien y no hace preguntas.',
];

type Tpl = { name: string[]; desc: string[]; done: string[] };
export const CONTRACTS: Record<'caza' | 'recoleccion' | 'escolta' | 'rescate' | 'investigacion' | 'jefe', Tpl> = {
  caza: {
    name: ['Caza: {enemy}', 'Control de plagas: {enemy}', 'Se buscan cazadores de {enemy}'],
    desc: ['Hay {enemy} merodeando por {zone}. El gremio paga por abatir {n} ejemplares.', 'Los viajeros temen a la presencia de {enemy} en {zone}. Reduce su número ({n}).'],
    done: ['Buen trabajo. El gremio anota tu nombre.', 'Los caminos estarán más tranquilos. Aquí tienes tu paga.'],
  },
  recoleccion: {
    name: ['Suministros: {item}', 'Se necesita {item}', 'Encargo de recolección: {item}'],
    desc: ['Un artesano necesita {n} × {item}. Se consiguen en {zone}.', 'El gremio compra {n} × {item}. Prueba en {zone}.'],
    done: ['Justo lo que pedía. El gremio te lo agradece.', 'Material de primera. Toma tu parte.'],
  },
  escolta: {
    name: ['Escolta a {npc}', 'Un viaje seguro a {zone}'],
    desc: ['{npc} debe llegar a {zone} y los caminos no son seguros. Acompáñale.', 'Contrato de escolta: lleva a {npc} a salvo hasta {zone}.'],
    done: ['Llegó de una pieza. El gremio queda en deuda.', 'Un cliente satisfecho vale más que el oro. Aun así, toma el oro.'],
  },
  rescate: {
    name: ['Rescate en {zone}', 'Desaparecido: {npc}'],
    desc: ['{npc} no volvió de {zone}. Despeja la zona de {enemy} y búscale.', 'Se perdió el rastro de {npc} cerca de {zone}. Cuidado: hay {enemy} por allí.'],
    done: ['¡Vivo! Su familia llorará de alegría. Y tú cobrarás doble.', 'Gracias a ti vuelve a casa. El gremio no lo olvida.'],
  },
  investigacion: {
    name: ['Investigación: {zone}', 'Rumores de {zone}'],
    desc: ['Corren rumores extraños sobre {zone}. Ve, investiga y elimina la amenaza ({enemy}).', 'El gremio quiere informes de {zone}. Lleva escolta... o no, tú sabrás.'],
    done: ['Tu informe aclara mucho. Pago completo.', 'Con esto el gremio podrá actuar. Gracias.'],
  },
  jefe: {
    name: ['Cazarrecompensas: {enemy}', 'Se busca: {enemy}', 'Contrato mayor: {enemy}'],
    desc: ['{enemy} ronda por {zone}. El gremio ofrece una recompensa por su cabeza.', 'Un contrato de rango: acaba con {enemy} en {zone}.'],
    done: ['¡Es él! La recompensa es tuya, y el gremio sabrá reconocerlo.', 'Un trabajo digno de leyenda. Toma tu pago.'],
  },
};
