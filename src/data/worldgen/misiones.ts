/**
 * Plantillas de misiones generadas con giro (v0.15.1): cadenas de 2-3 pasos y encargos con riesgo.
 * No es una carpeta que cargue el registro: la importa `game/world/procgen/quests.ts`.
 * Marcadores: {giver} quien encarga, {npc} contacto real de otro asentamiento, {zone} lugar del
 * objetivo, {home} asentamiento del que encarga, {town} asentamiento del contacto, {enemy}, {boss},
 * {item}, {n}, {amenaza} y {rastro} (color del bioma).
 */
export interface BiomeFlavor { amenaza: string; rastro: string; gente: string }

export const FLAVOR: Record<string, BiomeFlavor> = {
  nieve: { amenaza: 'la ventisca', rastro: 'huellas que se pierden en la nieve', gente: 'los leñadores helados' },
  montana: { amenaza: 'los desprendimientos', rastro: 'surcos en la roca suelta', gente: 'los mineros' },
  costa: { amenaza: 'las mareas', rastro: 'marcas de arrastre en la arena', gente: 'los pescadores' },
  desierto: { amenaza: 'el calor y las dunas', rastro: 'pisadas medio cubiertas de arena', gente: 'las caravanas' },
  pantano: { amenaza: 'la niebla del cenagal', rastro: 'barro removido y juncos aplastados', gente: 'los cazadores de ranas' },
  bosque: { amenaza: 'la espesura', rastro: 'ramas partidas y pelos en la corteza', gente: 'los leñadores' },
  pradera: { amenaza: 'los pastos altos', rastro: 'hierba aplastada en largas franjas', gente: 'los pastores' },
};
export const DEFAULT_FLAVOR: BiomeFlavor = FLAVOR['pradera']!;

export interface ChainText {
  /** Título de la cadena (se muestra en el diario). */
  title: string[];
  steps: Array<{ name: string[]; desc: string[]; clue: string[]; done: string[] }>;
}

export const CHAINS = {
  investigacion: {
    title: ['Luces en la noche', 'Lo que vio {npc}', 'El rumor de {zone}'],
    steps: [
      { name: ['Pregunta a {npc}', 'Un testigo en {town}'], desc: ['Alguien ronda cerca de {zone} y nadie se atreve a mirar. {npc}, de {town}, dice haber visto algo. Habla con él o ella antes de que lo olvide.', 'Los rumores sobre {zone} no me dejan dormir. {npc}, en {town}, sabe más de lo que cuenta. Ve a preguntarle por mí.'], clue: ['{npc} vive en {town}.'], done: ['Gracias por venir. Sí... vi cosas. Ahora te lo cuento.'] },
      { name: ['Registra {zone}', 'La pista de {zone}'], desc: ['{npc} vio luces y movimiento en {zone}, entre {amenaza}. Ve a mirar con tus propios ojos y vuelve a contárselo.', 'Según {npc}, algo se mueve en {zone}. Encuentra {rastro} y regresa.'], clue: ['Busca {rastro} en {zone}.'], done: ['Lo que cuentas confirma mis temores. Alguien tiene que acabar con esto.'] },
      { name: ['Cara a cara con {enemy}', 'El fin de la amenaza'], desc: ['Era {enemy}, como temíamos. {npc} confía en que acabes con ello y se lo cuentes a {giver}, en {home}.', 'Acaba con {enemy} en {zone}. Luego vuelve con {giver}, que espera noticias en {home}.'], clue: ['{enemy} aguarda en {zone}. Después, vuelve con {giver} en {home}.'], done: ['Entonces es cierto. Has hecho un servicio enorme a todos.'] },
    ],
  },
  rastro: {
    title: ['El rastro de la bestia', 'Caza mayor', 'Sangre en {zone}'],
    steps: [
      { name: ['Un rastro en {zone}', 'Huellas sospechosas'], desc: ['Mis ganados aparecen destrozados. Dicen que hay {rastro} cerca de {zone}. Ve a verlo con tus propios ojos.'], clue: ['Sigue {rastro} hasta {zone}.'], done: ['Entonces es lo que temía: no es una sola criatura.'] },
      { name: ['Limpiar el cubil de {zone}', 'La manada'], desc: ['Es una manada de {enemy}. Reduce su número en {zone} para que el rastro no crezca.'], clue: ['Caza {enemy} en {zone}.'], done: ['Bien, la manada ya no es la que era. Pero queda su líder...'] },
      { name: ['El líder de la manada', 'La presa mayor'], desc: ['Queda la mayor de todas. Si cae, la zona respirará. Acaba con ella en {zone}.'], clue: ['El líder de {enemy} merodea por {zone}.'], done: ['Se acabó. {giver} te debe más de lo que puede pagar.'] },
    ],
  },
  recado: {
    title: ['Un recado de confianza', 'Cartas entre {home} y {town}'],
    steps: [
      { name: ['Un paquete para {npc}', 'Recado a {town}'], desc: ['Lleva este paquete a {npc}, en {town}. No lo abras, ni lo pierdas, ni lo vendas. ¿Entendido?'], clue: ['{npc} te espera en {town}.'], done: ['¡Por fin! Llevaba días esperándolo. Mira, tengo algo para {giver}.'] },
      { name: ['La respuesta para {giver}', 'Vuelve con la respuesta'], desc: ['{npc} te ha dado una respuesta para {giver}. Llévasela a {home} sin demora.'], clue: ['Vuelve con {giver} en {home}.'], done: ['La respuesta que esperaba. Te lo agradezco de corazón.'] },
    ],
  },
} satisfies Record<string, ChainText>;

/** Encargos de un solo paso pero con riesgo o con historia. */
export const SINGLES = {
  rescate: {
    name: ['Rescate en {zone}', 'El desaparecido de {home}', 'Traer de vuelta a {name}'],
    desc: ['{name} salió a por leña y no ha vuelto. Los de {zone} se lo llevaron, o algo peor. Acaba con quienes lo retienen ({enemy}) y visita el lugar.', '{name} lleva tres noches sin aparecer. Se oyen gritos hacia {zone}. Elimina a {enemy} y ve a buscar al desaparecido.'],
    clue: ['Los gritos venían de {zone}.'],
    done: ['¡Está a salvo, gracias a ti! La familia no sabe cómo agradecértelo.'],
  },
  riesgo: {
    name: ['{item} con riesgo', 'Cosecha peligrosa', 'La veta custodiada'],
    desc: ['Necesito {n} × {item}, pero el único sitio donde se encuentran, {zone}, está plagado de {enemy}. Despeja la zona y trae el encargo.', 'Hay {item} en {zone}, mas {enemy} lo custodia. Reúne {n} y quítalos de en medio.'],
    clue: ['{item} se encuentra en {zone}; ten cuidado con {enemy}.'],
    done: ['Y con todos los dientes en su sitio. Buen trabajo.'],
  },
} as const;

/** Finales alternativos genéricos (se elige al entregar). */
export interface EndingTpl { id: string; label: string; text: string; xpMult?: number; goldMult?: number; attitude?: number; flag?: string }
export const ENDINGS: Record<string, EndingTpl[]> = {
  honesto: [
    { id: 'honesto', label: 'Contarlo todo, con humildad', text: '{giver} agradece tu franqueza y te mira con respeto.', attitude: 2, xpMult: 1.1 },
    { id: 'regatear', label: 'Pedir un extra por el riesgo', text: '{giver} frunce el ceño, pero paga. Algo se enfría entre vosotros.', goldMult: 1.5, attitude: -1 },
  ],
  trofeo: [
    { id: 'trofeo', label: 'Entregar el trofeo a la aldea', text: 'La aldea cuelga el trofeo en la plaza: tu nombre se repetirá en las tabernas.', attitude: 3, xpMult: 1.15 },
    { id: 'vender', label: 'Vender las pieles por tu cuenta', text: 'Las pieles se venden bien. A {giver} no le sienta del todo bien.', goldMult: 1.6, attitude: -2 },
  ],
  rescate: [
    { id: 'familia', label: 'Devolverlo a su familia sin pedir nada', text: 'La familia llora de alegría. Te llevas bendiciones... y más amigos de los que contabas.', attitude: 3, xpMult: 1.2, goldMult: 0.7 },
    { id: 'cobrar', label: 'Aceptar la recompensa completa', text: 'Cobras lo pactado. Nadie te regala nada, ¿no?', goldMult: 1.3 },
  ],
  confidencia: [
    { id: 'confidencia', label: 'Contar todo lo que viste a {giver}', text: '{giver} confía en ti de ahora en adelante.', attitude: 2, xpMult: 1.1 },
    { id: 'callar', label: 'Guardar para ti un detalle', text: 'Decides callar lo que viste junto a {zone}. Quizá algún día sea útil.', goldMult: 1.25, flag: 'secreto_misiones' },
  ],
};
