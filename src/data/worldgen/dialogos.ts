/**
 * Textos de personalidad y saludos (v0.15.1). No es una carpeta que cargue el registro:
 * la importa `game/dialog/greeting.ts`. Marcadores: {nombre} (del jugador no se usa), {clase}, {trasfondo}.
 */
export type Personality = 'amable' | 'seco' | 'charlatan' | 'desconfiado' | 'solemne' | 'bromista';
export type Mood = 'neutral' | 'feliz' | 'serio' | 'triste' | 'enfadado' | 'asustado' | 'astuto';

export const MOOD_ICON: Record<Mood, string> = { neutral: '💬', feliz: '😊', serio: '😐', triste: '😔', enfadado: '😠', asustado: '😨', astuto: '😏' };
export const PERSONALITY_MOOD: Record<Personality, Mood> = { amable: 'feliz', seco: 'serio', charlatan: 'feliz', desconfiado: 'astuto', solemne: 'serio', bromista: 'astuto' };

/** Palabras del título que fijan la personalidad (si no, se reparte por el id). */
export const TITLE_PERSONALITY: Array<[RegExp, Personality]> = [
  [/herrer|armer/i, 'seco'], [/sacerdot|templ|alcald|lider|líder|jefe|capit/i, 'solemne'], [/posader|tabern|tender|mercader|cliente/i, 'charlatan'],
  [/trafic|ladr|contraband|viajero herido/i, 'desconfiado'], [/bardo|juglar|criador/i, 'bromista'],
];

type Bank = {
  dia: string[]; noche: string[]; vuelve: string[]; frio: string[]; calido: string[]; lista: string[]; encurso: string[]; despide: string[];
};

export const BANKS: Record<Personality, Bank> = {
  amable: {
    dia: ['¡Buenos días, viajero!', 'Qué alegría verte por aquí.'],
    noche: ['Anda, a estas horas... pasa, pasa, que hace fresco.', 'Buenas noches. Ten cuidado ahí fuera.'],
    vuelve: ['¡Has vuelto! Me alegra verte de una pieza.', 'Otra vez por aquí, qué gusto.'],
    frio: ['No esperaba verte con buena cara... pero te escucho.'], calido: ['Para ti siempre hay un hueco, amigo.', 'Eres de los buenos, lo sé.'],
    lista: ['¿Ya lo tienes? ¡Cuéntame, cuéntame!'], encurso: ['¿Cómo va ese encargo? Sin prisa, pero ánimo.'], despide: ['Que el camino te sea leve.'],
  },
  seco: {
    dia: ['Hmm. Habla.', 'Di lo que quieras, tengo trabajo.'],
    noche: ['Es tarde. Sé breve.', 'De noche, poco negocio. Dime.'],
    vuelve: ['Otra vez tú.', 'Has vuelto. Ve al grano.'],
    frio: ['No me caes bien. Pero pagas, así que habla.'], calido: ['Eres de fiar. Eso es raro. Dime.'],
    lista: ['¿Está hecho? Enséñamelo.'], encurso: ['Aún no. Vuelve cuando esté hecho.'], despide: ['Cierra la puerta al salir.'],
  },
  charlatan: {
    dia: ['¡Ah, un cliente... digo, un amigo! Pasa, pasa.', '¡Qué día más bueno! ¿Te cuento lo último que se dice por aquí?'],
    noche: ['¡A estas horas! Con la noche que hace, mejor dentro, ¿eh?', 'Se oyen cosas raras de noche, ¿lo sabías?'],
    vuelve: ['¡Otra vez por aquí! Ya te tomo cariño.', '¡El de siempre! Bueno, casi siempre.'],
    frio: ['Bueno, bueno, no hace falta mirar así...'], calido: ['¡Mi mejor cliente! Para ti, el mejor trato.'],
    lista: ['¡Dime que sí! ¡Dime que has terminado!'], encurso: ['¿Qué tal el asunto? Se habla mucho de ti, ¿sabes?'], despide: ['¡Vuelve pronto, y trae amigos!'],
  },
  desconfiado: {
    dia: ['¿Quién eres y qué quieres?', 'Mira bien por dónde pisas, forastero.'],
    noche: ['Buena hora para no ser visto. ¿Qué buscas?', 'Baja la voz. ¿Qué quieres?'],
    vuelve: ['Otra vez tú... ¿Te sigue alguien?', 'Vuelves. Eso me dice que algo quieres.'],
    frio: ['Te tengo calado. Habla, y rápido.'], calido: ['Contigo puedo hablar claro. Pocos me caen bien.'],
    lista: ['¿Lo tienes? Enséñalo con cuidado.'], encurso: ['¿Ya está? No. Entonces, ¿a qué vienes?'], despide: ['No me has visto.'],
  },
  solemne: {
    dia: ['Que la luz te acompañe, viajero.', 'Sé bienvenido. ¿Qué te trae ante mí?'],
    noche: ['La noche es larga. Que su sombra no te alcance.', 'A tales horas, sólo los asuntos graves vienen a mi puerta.'],
    vuelve: ['Vuelves ante mí. Habla.', 'Tu nombre empieza a oírse por aquí.'],
    frio: ['Tu fama te precede... y no es buena.'], calido: ['Tu honor es conocido aquí. Eres bienvenido.'],
    lista: ['Veo en tu rostro que cumpliste. Cuéntamelo.'], encurso: ['El asunto sigue en tus manos. Confío en ti.'], despide: ['Ve con paz.'],
  },
  bromista: {
    dia: ['¡Ah, un rostro nuevo para mis chistes!', '¿Sabes por qué el goblin cruzó el camino? Ni yo, pero cuéntame tú.'],
    noche: ['¡De noche todos los gatos son pardos, y los aventureros también!', 'A estas horas sólo salen los valientes... o los despistados.'],
    vuelve: ['¡El mismo héroe, pero con más polvo!', '¡Otra vez! Debo de caerte bien.'],
    frio: ['Uy, qué humor. Y yo que venía de buenas.'], calido: ['¡Mi aventurero favorito! No se lo digas a los demás.'],
    lista: ['¡Dime que lo hiciste y me bebo tu salud!'], encurso: ['¿Aún en ello? Los héroes de verdad no tienen prisa, ¿no?'], despide: ['¡Y que los goblins te sean leves!'],
  },
};

/** Reacciones a la clase del jugador (una al azar). */
export const CLASS_REACT: Record<string, string[]> = {
  guerrero: ['Buen acero llevas. Se nota que no es de adorno.', 'Ese porte es de soldado.'],
  barbaro: ['Por todos los dioses, qué corpulencia. Habla bajito, ¿quieres?', 'Hueles a tormenta y sangre vieja.'],
  picaro: ['Tienes manos ágiles. Guardaré bien la bolsa, si no te importa.', 'Mmm, esos ojos lo miden todo.'],
  mago: ['Se nota magia en el aire. Ten cuidado de no chamuscarnos.', 'Un erudito de lo arcano, ¡qué raro verte por aquí!'],
  clerigo: ['Qué paz da ver a alguien de fe por aquí.', 'Que la Llama te guarde, hermano.'],
  druida: ['Hueles a bosque y tierra mojada. Los árboles te hablan, ¿verdad?', 'Los de tu estirpe son poco comunes.'],
  explorador: ['Vienes de caminos largos, por la bota que llevas.', 'Un rastreador. Bien: aquí hace falta ojo.'],
  bardo: ['¿Un bardo? ¡Más tarde, una canción!', 'Esa voz hará fortuna, lo veo venir.'],
};

/** Reacciones al trasfondo del jugador. */
export const BACKGROUND_REACT: Record<string, string[]> = {
  soldado: ['Se te nota la disciplina del cuartel.'], ladron: ['Mira que me suena tu cara de algún callejón...'],
  erudito: ['Hablas como quien ha leído mucho. Eso es raro.'], noble: ['Esos modales no son de aquí. ¿Noble, quizás?'],
  acolito: ['Hay algo sagrado en tu mirada, hijo.'], cazador: ['Tienes pinta de saber seguir un rastro.'],
};

/** Reacciones al nivel (por tramo). */
export const LEVEL_REACT: Array<{ min: number; text: string[] }> = [
  { min: 12, text: ['Tu fama llega hasta las aldeas más remotas.', 'He oído hablar de ti: dicen que eres un héroe de verdad.'] },
  { min: 6, text: ['Has visto mundo, se nota.', 'Pareces curtido ya en la lucha.'] },
  { min: 1, text: ['Eres joven aún... pero con ganas, ¿verdad?', 'Aún tienes mucho camino por delante.'] },
];
