/**
 * EVENTOS DE DESCANSO LARGO (v0.28). Ocurren a veces mientras duermes (más al raso que en una posada).
 * Usan el mismo sistema que los eventos al viajar: PNJ temporal, diálogo con elecciones y tiradas, CD y
 * recompensas que escalan con el nivel de la zona. `rest` los marca como nocturnos y dice dónde pueden salir.
 * Efectos nuevos: `boon` (empujón para el próximo combate), `bond` (relación con el compañero), `slots`.
 */
import type { DialogOption, NpcLook, TravelEventDef } from '../schema';

type Node = TravelEventDef['dialog'][string];
const END: DialogOption = { label: 'Volver a dormir', action: { type: 'end' } };
const fin = (text: string | string[], effects: NonNullable<Node['effects']> = [], mood?: Node['mood']): Node => ({ text, effects, options: [END], ...(mood ? { mood } : {}) });
const look = (cloth: string, clothDark: string, extra: Partial<NpcLook> = {}): NpcLook => ({ cloth, clothDark, pants: '#2e2a30', hair: '#2a1d14', skin: '#d9a67a', ...extra });
const ANY = ['campo', 'campamento', 'posada', 'casa'] as const;
const WILD = ['campo', 'campamento'] as const;

export default [
  {
    id: 'sueno_profetico', name: 'Sueño profético', icon: '🌙', weight: 9, rest: { places: [...ANY] },
    npc: { name: 'Voz en el sueño', title: 'Entre dos mundos', look: look('#7a8ad0', '#3a4478', { skin: '#c8d0e8', hair: '#e8e8f8' }) },
    dialog: {
      inicio: {
        mood: 'serio',
        text: ['(Sueñas con una torre de cristal que gira. Una voz sin cara susurra tu nombre y te muestra un sendero entre estrellas.)', '(En el sueño, las estrellas forman una puerta. Al otro lado alguien espera con una luz en la mano.)'],
        options: [
          { label: 'Descifrar el sueño', check: { skill: 'arcanos', dc: 11, success: 'claro', failure: 'borroso', crit: 'claro_crit' } },
          { label: 'Seguir la luz', check: { skill: 'perspicacia', dc: 10, success: 'claro', failure: 'borroso' } },
          { label: 'Despertarte', goto: 'nada' },
        ],
      },
      claro: fin('(Despiertas sabiendo qué hacer. Cada paso del día siguiente te resulta más fácil.)', [{ type: 'boon', id: 'inspiracion', label: 'Inspiración', stat: 'ataque', amount: 2, turns: 6 }, { type: 'xp', amount: 10, perLevel: true }]),
      claro_crit: fin('(La visión es tan nítida que podrías dibujarla. Una certeza cálida te llena.)', [{ type: 'boon', id: 'inspiracion', label: 'Inspiración', stat: 'daño', amount: 3, turns: 6 }, { type: 'xp', amount: 20, perLevel: true }]),
      borroso: fin('(Se deshace como humo al abrir los ojos. Te queda una vaga calma.)', [{ type: 'xp', amount: 4, perLevel: true }]),
      nada: fin('(Despiertas de golpe. Fuera todo está en silencio.)'),
    },
  },
  {
    id: 'viajero_fogata', name: 'Viajero junto a la hoguera', icon: '🧙', weight: 9, minLevel: 2, rest: { places: [...WILD] },
    npc: { name: 'Viajero encapuchado', title: 'Sentado junto al fuego', look: look('#4a3a5a', '#2a1f36', { hair: '#cfc8b8', skin: '#c8a888' }) },
    dialog: {
      inicio: {
        mood: 'astuto',
        text: ['(Al abrir los ojos hay alguien sentado junto a las brasas, calentándose las manos.) No temas, caminante. Sólo busco un poco de calor... y quizá compañía. ¿Te cuento una historia?', '(Una figura encapuchada remueve las ascuas con una rama.) Hacía tiempo que no veía un fuego tan bien cuidado.'],
        options: [
          { label: 'Escuchar su historia', check: { skill: 'perspicacia', dc: 11, success: 'historia', failure: 'embuste' } },
          { label: 'Ofrecerle comida', check: { skill: 'persuasion', dc: 10, success: 'regalo', failure: 'gracias' } },
          { label: 'Preguntarle por su destino', goto: 'destino' },
          { label: 'Pedirle que se marche', check: { skill: 'intimidacion', dc: 12, success: 'se_va', failure: 'gracias' } },
        ],
      },
      historia: fin('(Habla de una ciudad hundida y de un cofre que nadie reclamó. Te señala dónde buscar y desaparece antes de que amanezca.) Ya no lo necesito yo.', [{ type: 'treasure' }, { type: 'xp', amount: 12, perLevel: true }]),
      embuste: fin('(Su historia suena demasiado bien. Al amanecer, comprendes que sólo te ha entretenido para descansar sin pagar.) Gracias por la lumbre.', [{ type: 'xp', amount: 3, perLevel: true }]),
      regalo: fin('(Sonríe bajo la capucha y te deja un frasco.) Un favor merece otro. Bébelo cuando lo necesites.', [{ type: 'item', item: 'pocion_curacion', qty: 2 }, { type: 'xp', amount: 8, perLevel: true }]),
      gracias: fin('(Asiente, agradecido o impasible, y vuelve a mirar el fuego.)', [{ type: 'xp', amount: 3, perLevel: true }]),
      destino: {
        text: '(Señala hacia el horizonte.) Hacia donde hay gente. Pero los caminos no me quieren: ¿me acompañarías hasta el asentamiento más cercano?',
        options: [{ label: 'Acompañarle', goto: 'escolta' }, { label: 'Lo siento, no puedo', goto: 'gracias' }],
      },
      escolta: fin('(Se levanta, recoge su bastón y te sigue en silencio.)', [{ type: 'escort' }]),
      se_va: fin('(Se levanta sin discutir.) Como quieras. Que no te falte el fuego.'),
    },
  },
  {
    id: 'emboscada_campo', name: 'Visitantes en la noche', icon: '🗡', weight: 15, minLevel: 1, rest: { places: ['campo'] },
    npc: { name: 'Sombras', title: 'Algo se mueve entre los árboles', look: look('#3a2c28', '#1c1412', { overlay: 'picaro', skin: '#b89878' }) },
    dialog: {
      inicio: {
        mood: 'asustado',
        text: ['(Un crujido. Otro. Hay pasos en la oscuridad, cada vez más cerca de tu manta...)', '(Sin hoguera, tu campamento es una invitación. Algo ha olido tu comida.)'],
        options: [
          { label: 'Estar atento: ¡guardia!', check: { skill: 'percepcion', dc: 12, success: 'guardia_ok', failure: 'sorpresa', crit: 'guardia_crit', fumble: 'sorpresa' } },
          { label: 'Fingir que duermes y esperar', check: { skill: 'sigilo', dc: 13, success: 'guardia_ok', failure: 'sorpresa' } },
          { label: 'Levantarte de un salto', check: { skill: 'atletismo', dc: 14, success: 'pelea', failure: 'sorpresa' } },
        ],
      },
      guardia_ok: fin('(Los oyes antes de que lleguen. Te incorporas con el arma lista y los gritos los espantan: huyen entre los árboles.)', [{ type: 'xp', amount: 12, perLevel: true }]),
      guardia_crit: fin('(Los ves llegar y les haces una seña. Se miran, dejan caer unas monedas y se pierden en la noche.)', [{ type: 'xp', amount: 16, perLevel: true }, { type: 'gold', amount: 5, perLevel: true }]),
      pelea: { text: '(Te pones en pie justo cuando se lanzan sobre ti.) ¡A él!', effects: [{ type: 'ambush' }], options: [END] },
      sorpresa: { mood: 'asustado', text: '(Te despiertan con un golpe. ¡Te han pillado dormido!)', effects: [{ type: 'ambush', surprise: true }], options: [END] },
    },
  },
  {
    id: 'emboscada_hoguera', name: 'Intrusos junto al fuego', icon: '🔥', weight: 5, minLevel: 3, rest: { places: ['campamento'] },
    npc: { name: 'Merodeadores', title: 'Atraídos por la luz', look: look('#3a2c28', '#1c1412', { overlay: 'picaro', skin: '#b89878' }) },
    dialog: {
      inicio: {
        mood: 'serio',
        text: '(Las llamas bajan de golpe: algo les ha tapado la luz. Entre las brasas ves sombras que se acercan.)',
        options: [
          { label: 'Atizar el fuego y plantar cara', check: { skill: 'intimidacion', dc: 11, success: 'huyen', failure: 'pelea' } },
          { label: 'Avisar a todos', check: { skill: 'percepcion', dc: 10, success: 'pelea', failure: 'sorpresa' } },
        ],
      },
      huyen: fin('(Alzas la antorcha. Las sombras dudan... y se desvanecen.)', [{ type: 'xp', amount: 12, perLevel: true }]),
      pelea: { text: '(Se lanzan contra el campamento.) ¡Defendeos!', effects: [{ type: 'ambush' }], options: [END] },
      sorpresa: { mood: 'asustado', text: '(Cuando miras, ya los tienes encima.)', effects: [{ type: 'ambush', surprise: true }], options: [END] },
    },
  },
  {
    id: 'animal_curioso', name: 'Animal curioso', icon: '🦊', weight: 8, rest: { places: [...WILD] },
    npc: { name: 'Criatura curiosa', title: 'Husmea tu campamento', look: look('#a07040', '#5a3a20', { skin: '#c89868' }) },
    dialog: {
      inicio: {
        text: ['(Al despertar, unos ojos brillantes te observan desde el borde de la luz. Husmea tu morral con ojos de pura curiosidad.)', '(Una criatura pequeña mordisquea una corteza a tu lado. No parece tener miedo.)'],
        options: [
          { label: 'Ofrecerle comida', check: { skill: 'supervivencia', dc: 10, success: 'confia', failure: 'huye', crit: 'confia_crit' } },
          { label: 'Quedarte muy quieto', check: { skill: 'sigilo', dc: 11, success: 'confia', failure: 'huye' } },
          { label: 'Dejar que siga su camino', goto: 'pasa' },
        ],
      },
      confia: fin('(Se acerca despacio, te huele la mano y se queda dormida a tu lado. Cuando amanece, te sigue.)', [{ type: 'pet', shinyChance: 0.04 }, { type: 'xp', amount: 8, perLevel: true }]),
      confia_crit: fin('(Te trae algo en la boca: un huevo tibio. Te lo deja a los pies y se aleja satisfecha.)', [{ type: 'item', item: 'huevo_misterioso' }, { type: 'xp', amount: 12, perLevel: true }]),
      huye: fin('(Da un brinco y desaparece entre los matorrales, con un trozo de tu pan.)'),
      pasa: fin('(Husmea un rato y se va, satisfecha. Le haces un gesto de despedida.)', [{ type: 'xp', amount: 3, perLevel: true }]),
    },
  },
  {
    id: 'banquete_compartido', name: 'Cena compartida', icon: '🍲', weight: 8, rest: { places: [...WILD], companion: true },
    npc: { name: 'Tu compañero', title: 'Remueve el caldero', look: look('#6a8a4a', '#3a4a28') },
    dialog: {
      inicio: {
        mood: 'feliz',
        text: ['(Tu compañero ha cocinado algo con lo que encontró en el camino. El aroma te despierta mejor que cualquier gallo.) Siéntate, anda. Hay para los dos.', '(Alrededor de la hoguera humea un guiso. Tu compañero te tiende un cuenco con una sonrisa cómplice.)'],
        options: [
          { label: 'Comer con ganas y charlar', goto: 'charla' },
          { label: 'Ayudar a sazonar', check: { skill: 'supervivencia', dc: 10, success: 'sabroso', failure: 'charla' } },
        ],
      },
      charla: fin('(Entre bocado y bocado os contáis viejas historias. Os sentís más unidos.)', [{ type: 'boon', id: 'banquete', label: 'Banquete', stat: 'daño', amount: 2, turns: 5 }, { type: 'bond', amount: 2 }], 'feliz'),
      sabroso: fin('(Con tu toque de hierbas, el guiso sabe a gloria. Tu compañero te mira con respeto.) ¡Repite!', [{ type: 'boon', id: 'banquete', label: 'Banquete', stat: 'ca', amount: 2, turns: 6 }, { type: 'bond', amount: 3 }, { type: 'xp', amount: 6, perLevel: true }], 'feliz'),
    },
  },
  {
    id: 'charla_companero', name: 'Charla junto al fuego', icon: '💬', weight: 7, rest: { places: [...ANY], companion: true },
    npc: { name: 'Tu compañero', title: 'No puede dormir', look: look('#5a7a9a', '#2a3a52') },
    dialog: {
      inicio: {
        mood: 'serio',
        text: ['(Tu compañero está sentado, con la mirada perdida en las llamas.) ¿Estás despierto? Tengo cosas en la cabeza... ¿te importa si hablamos?', '(Hay una pausa larga.) A veces me pregunto adónde nos llevará todo esto.'],
        options: [
          { label: 'Escucharle con atención', check: { skill: 'perspicacia', dc: 10, success: 'cerca', failure: 'amable' } },
          { label: 'Animarle con una broma', check: { skill: 'persuasion', dc: 11, success: 'risas', failure: 'amable' } },
          { label: 'Volver a dormir', goto: 'amable' },
        ],
      },
      cerca: fin('(Te cuenta algo que no le había dicho a nadie. Tu confianza vale más que una espada.)', [{ type: 'bond', amount: 4 }, { type: 'xp', amount: 8, perLevel: true }], 'triste'),
      risas: fin('(Acabáis riendo en voz baja como dos críos. Mañana será un buen día.)', [{ type: 'bond', amount: 3 }, { type: 'boon', id: 'animo', label: 'Buen ánimo', stat: 'ataque', amount: 1, turns: 6 }], 'feliz'),
      amable: fin('(Asiente y se acuesta. Es un gesto pequeño, pero lo recordará.)', [{ type: 'bond', amount: 1 }]),
    },
  },
  {
    id: 'estrella_fugaz', name: 'Estrella fugaz', icon: '🌠', weight: 7, rest: { places: [...WILD] },
    npc: { name: 'Estrella fugaz', title: 'Rayó el cielo', look: look('#f0e0a0', '#a08840', { skin: '#fff0c8', hair: '#fff8e0' }) },
    dialog: {
      inicio: {
        mood: 'feliz',
        text: ['(Una estrella cruza el cielo dejando un reguero de luz. Tienes un instante para pedir un deseo.)', '(Algo brilla arriba, veloz como un suspiro. Dicen que concede un deseo a quien lo pide con el corazón.)'],
        options: [
          { label: 'Desear fuerza', goto: 'fuerza' },
          { label: 'Desear protección', goto: 'proteccion' },
          { label: 'Desear fortuna', check: { skill: 'persuasion', dc: 9, success: 'fortuna', failure: 'fortuna_ko' } },
        ],
      },
      fuerza: fin('(Un cosquilleo recorre tus brazos.)', [{ type: 'boon', id: 'deseo', label: 'Deseo de fuerza', stat: 'daño', amount: 2, turns: 6 }, { type: 'xp', amount: 5, perLevel: true }]),
      proteccion: fin('(Te envuelve una calma como una manta.)', [{ type: 'boon', id: 'deseo', label: 'Deseo de abrigo', stat: 'ca', amount: 2, turns: 6 }, { type: 'xp', amount: 5, perLevel: true }]),
      fortuna: fin('(A tus pies, al amanecer, brilla algo.)', [{ type: 'gold', amount: 8, perLevel: true }, { type: 'xp', amount: 5, perLevel: true }]),
      fortuna_ko: fin('(La estrella se apaga sin dejar nada. Pero fue bonito.)', [{ type: 'xp', amount: 3, perLevel: true }]),
    },
  },
  {
    id: 'tormenta_nocturna', name: 'Tormenta nocturna', icon: '⛈', weight: 7, rest: { places: [...WILD] },
    npc: { name: 'La tormenta', title: 'Truenos en mitad de la noche', look: look('#566a92', '#2c3550', { skin: '#c9b8a8', hair: '#c8c0c8' }) },
    dialog: {
      inicio: {
        mood: 'asustado',
        text: ['(Un trueno te sacude de la manta. La lluvia cae a cántaros y el fuego se muere. Hay que buscar refugio.)', '(El viento tumba tu tienda y la noche se llena de relámpagos.)'],
        options: [
          { label: 'Montar un refugio con ramas', check: { skill: 'supervivencia', dc: 11, success: 'seco', failure: 'mojado', crit: 'seco' } },
          { label: 'Correr bajo una roca', check: { skill: 'atletismo', dc: 10, success: 'seco', failure: 'mojado' } },
          { label: 'Aguantar el chaparrón', goto: 'mojado' },
        ],
      },
      seco: fin('(Pasas lo peor de la tormenta a cubierto, escuchando la lluvia. Al amanecer todo huele a tierra mojada.)', [{ type: 'xp', amount: 8, perLevel: true }]),
      mojado: fin('(Acabas calado hasta los huesos, tiritando. Por la mañana el campo brilla, pero tú no.)', [{ type: 'hurt', pct: 8 }, { type: 'boon', id: 'empapado', label: 'Empapado', stat: 'ataque', amount: -1, turns: 4 }]),
    },
  },
  {
    id: 'cuidador_visita', name: 'Visita del cuidador', icon: '🐾', weight: 4, minLevel: 3, rest: { places: ['campamento', 'posada'] },
    npc: { name: 'Tobías', title: 'Cuidador de bestias', look: look('#6a5a3a', '#3a2f1c', { hair: '#7a5a3a' }) },
    dialog: {
      inicio: {
        mood: 'feliz',
        text: ['(Alguien llama con suavidad.) Perdona la hora. Pasaba cerca y vi tu luz: ¿cómo van esas criaturas tuyas? Traigo algo para ellas.', '(Un hombre con una cesta te saluda.) Tengo un caramelo de más, y no hay quien lo merezca como tus compañeras.'],
        options: [
          { label: 'Aceptar el caramelo, agradecido', goto: 'caramelo' },
          { label: 'Preguntarle por sus consejos', check: { skill: 'perspicacia', dc: 9, success: 'consejo', failure: 'caramelo' } },
        ],
      },
      caramelo: fin('(Te deja el dulce con un guiño.) Que lo disfruten.', [{ type: 'item', item: 'caramelo_experiencia' }]),
      consejo: fin('(Charláis un buen rato sobre vínculos y cuidados. Antes de irse te da un caramelo y un secreto.)', [{ type: 'item', item: 'caramelo_experiencia' }, { type: 'xp', amount: 8, perLevel: true }]),
    },
  },
  {
    id: 'mercader_nocturno', name: 'Mercader nocturno', icon: '🛒', weight: 6, rest: { places: [...WILD, 'posada'] },
    npc: { name: 'Mercader nocturno', title: 'Con un farol y una mula', look: look('#8a5a3a', '#4a2f1c', { hair: '#5a3a1c' }) },
    dialog: {
      inicio: {
        mood: 'astuto',
        text: ['(Una mula cargada y un farol se detienen junto a tu fuego.) ¿Quién duerme a estas horas? Yo no, desde luego. ¿Algo del género? Precios de medianoche.', '(Un tintineo de frascos te despierta.) Perdone, perdone. Se me hizo tarde y pensé: «seguro que ahí hay un cliente».'],
        options: [
          { label: 'Comprar dos pociones (30 oro)', ifGold: 30, goto: 'pociones' },
          { label: 'Regatear', check: { skill: 'persuasion', dc: 12, success: 'regateo', failure: 'sin_trato' } },
          { label: 'Despedirle', goto: 'sin_trato' },
        ],
      },
      pociones: fin('(Cuenta las monedas dos veces.) Un placer.', [{ type: 'gold', amount: -30 }, { type: 'item', item: 'pocion_curacion', qty: 2 }]),
      regateo: fin('(Resopla.) Está bien, está bien. Lo que usted diga... pero que no se entere nadie.', [{ type: 'item', item: 'pocion_curacion', qty: 2 }, { type: 'xp', amount: 6, perLevel: true }]),
      sin_trato: fin('(Se encoge de hombros y vuelve a la oscuridad con su mula.)'),
    },
  },
  {
    id: 'tesoro_amanecer', name: 'Hallazgo al amanecer', icon: '🌅', weight: 8, rest: { places: [...WILD] },
    npc: { name: 'Amanecer', title: 'El primer sol revela algo', look: look('#e8a860', '#8a5a28', { skin: '#f0d0a0' }) },
    dialog: {
      inicio: {
        text: ['(La primera luz del día se cuela entre los árboles y arranca un destello a pocos pasos de tu manta.)', '(Al recoger el campamento descubres hierbas jugosas y, entre las raíces, algo que reluce.)'],
        options: [
          { label: 'Buscar hierbas y raíces', check: { skill: 'supervivencia', dc: 10, success: 'hierbas', failure: 'poco', crit: 'tesoro' } },
          { label: 'Cavar donde brilla', check: { skill: 'atletismo', dc: 11, success: 'tesoro', failure: 'poco' } },
        ],
      },
      hierbas: fin('(Reúnes un manojo de hierbas curativas. Con ellas prepararás cataplasmas para el camino.)', [{ type: 'item', item: 'pocion_curacion', qty: 2 }, { type: 'xp', amount: 6, perLevel: true }]),
      tesoro: fin('(Bajo la tierra asoma un cofrecillo olvidado.)', [{ type: 'treasure' }, { type: 'xp', amount: 10, perLevel: true }]),
      poco: fin('(Sólo hay unas piedras bonitas y barro. Pero el amanecer lo compensa.)', [{ type: 'xp', amount: 3, perLevel: true }]),
    },
  },
  {
    id: 'pesadilla', name: 'Pesadilla', icon: '😱', weight: 6, rest: { places: [...ANY] },
    npc: { name: 'La pesadilla', title: 'Un sueño que se te pega', look: look('#3a2a4a', '#1a1024', { skin: '#8a7a98', hair: '#1a1024' }) },
    dialog: {
      inicio: {
        mood: 'asustado',
        text: ['(Sueñas que corres por un pasillo interminable y las puertas se cierran una a una. Algo respira detrás de ti.)', '(Un peso en el pecho te impide gritar. Sombras con ojos de ceniza te rodean.)'],
        options: [
          { label: 'Plantarle cara', check: { skill: 'intimidacion', dc: 11, success: 'vence', failure: 'cansa' } },
          { label: 'Sosegarte y respirar', check: { skill: 'perspicacia', dc: 10, success: 'vence', failure: 'cansa' } },
          { label: 'Despertar de golpe', goto: 'cansa' },
        ],
      },
      vence: fin('(Te enfrentas a la sombra y ésta se rompe como cristal. Despiertas con la certeza de que eres más fuerte.)', [{ type: 'xp', amount: 10, perLevel: true }]),
      cansa: fin('(Amaneces con el corazón en un puño y un cansancio que no se va con agua fría.)', [{ type: 'hurt', pct: 5 }, { type: 'boon', id: 'pesadilla', label: 'Mal dormir', stat: 'ataque', amount: -1, turns: 4 }]),
    },
  },
  {
    id: 'noche_nevada', name: 'Noche helada', icon: '❄', weight: 11, biomes: ['nieve'], rest: { places: [...WILD] },
    npc: { name: 'El frío', title: 'Se cuela bajo la manta', look: look('#a8c8e8', '#5a7898', { skin: '#e8f0f8', hair: '#f0f4ff' }) },
    dialog: {
      inicio: {
        mood: 'serio',
        text: '(Despiertas tiritando: el viento se lleva el calor de las brasas y la nieve ha cubierto la manta.)',
        options: [
          { label: 'Avivar el fuego y juntar leña', check: { skill: 'supervivencia', dc: 12, success: 'calor', failure: 'helado' } },
          { label: 'Hacer ejercicio para entrar en calor', check: { skill: 'atletismo', dc: 11, success: 'calor', failure: 'helado' } },
        ],
      },
      calor: fin('(Con el fuego alto y los músculos cálidos, la noche se vuelve soportable. Al amanecer, el paisaje reluce.)', [{ type: 'xp', amount: 10, perLevel: true }]),
      helado: fin('(Pasas la noche muerto de frío y despiertas entumecido.)', [{ type: 'hurt', pct: 10 }, { type: 'boon', id: 'helado', label: 'Entumecido', stat: 'ataque', amount: -1, turns: 4 }]),
    },
  },
  {
    id: 'noche_pantano', name: 'Mosquitos', icon: '🦟', weight: 11, biomes: ['pantano'], rest: { places: [...WILD] },
    npc: { name: 'El enjambre', title: 'Zumbido insoportable', look: look('#5a6a3a', '#2a3418', { skin: '#8a9a68' }) },
    dialog: {
      inicio: {
        mood: 'enfadado',
        text: '(Un zumbido sin fin. Nubes de mosquitos del pantano te devoran vivo.)',
        options: [
          { label: 'Untarte barro y quemar hierbas', check: { skill: 'supervivencia', dc: 11, success: 'ileso', failure: 'picado' } },
          { label: 'Cubrirte con la manta y aguantar', check: { skill: 'atletismo', dc: 12, success: 'ileso', failure: 'picado' } },
        ],
      },
      ileso: fin('(El humo los espanta. Duermes a ratos, pero sin picaduras.)', [{ type: 'xp', amount: 8, perLevel: true }]),
      picado: fin('(Amaneces hinchado y de mal humor.)', [{ type: 'hurt', pct: 6 }, { type: 'boon', id: 'picaduras', label: 'Picaduras', stat: 'ataque', amount: -1, turns: 4 }]),
    },
  },
  {
    id: 'noche_desierto', name: 'Noche de arena', icon: '🏜', weight: 11, biomes: ['desierto'], rest: { places: [...WILD] },
    npc: { name: 'El desierto', title: 'Frío de noche, fuego de día', look: look('#d8b878', '#8a6a38', { skin: '#e0b888', hair: '#4a3a28' }) },
    dialog: {
      inicio: {
        text: '(El calor del día se ha ido de golpe, pero la arena retiene la sed. Amaneces con la boca como un esparto.)',
        options: [
          { label: 'Buscar agua entre las dunas', check: { skill: 'supervivencia', dc: 12, success: 'agua', failure: 'sed' } },
          { label: 'Racionar lo que llevas', check: { skill: 'perspicacia', dc: 10, success: 'agua', failure: 'sed' } },
        ],
      },
      agua: fin('(Bajo una roca, una gota constante: un manantial diminuto. Bebes hasta saciarte.)', [{ type: 'xp', amount: 10, perLevel: true }, { type: 'item', item: 'pocion_curacion' }]),
      sed: fin('(La sed te acompaña toda la mañana.)', [{ type: 'hurt', pct: 8 }]),
    },
  },
  {
    id: 'trovador_posada', name: 'Trovador de la posada', icon: '🎻', weight: 9, rest: { places: ['posada'] },
    npc: { name: 'Trovador trasnochador', title: 'Afina un laúd en la sala', look: look('#a04a6a', '#5a2a3c', { hair: '#2a1a1a' }) },
    dialog: {
      inicio: {
        mood: 'feliz',
        text: ['(Desde el piso de abajo sube un rasgueo suave de laúd. Un trovador te hace sitio en el banco junto al hogar.) ¿Una canción antes de dormir?', '(Con la última brasa del hogar, un bardo canta baladas de viejos héroes.) ¿Conoces la de la Llama Blanca?'],
        options: [
          { label: 'Pedirle «la de los héroes»', goto: 'balada' },
          { label: 'Cantar con él', check: { skill: 'persuasion', dc: 10, success: 'duo', failure: 'balada' } },
          { label: 'Subir a dormir', action: { type: 'end' } },
        ],
      },
      balada: fin('(Cierras los ojos mientras suena la balada. Te duermes con una sonrisa.)', [{ type: 'boon', id: 'balada', label: 'Balada', stat: 'ataque', amount: 1, turns: 6 }, { type: 'xp', amount: 6, perLevel: true }], 'feliz'),
      duo: fin('(Acabáis cantando a dúo, y la sala entera os aplaude. El posadero te invita a una ronda.)', [{ type: 'boon', id: 'balada', label: 'Balada', stat: 'daño', amount: 2, turns: 6 }, { type: 'xp', amount: 12, perLevel: true }], 'feliz'),
    },
  },
  {
    id: 'ladron_noche', name: 'Manos largas', icon: '🥷', weight: 5, minLevel: 2, rest: { places: ['posada', 'casa', 'campamento'] },
    npc: { name: 'Ladrón', title: 'Una silueta junto a tus cosas', look: look('#2a2a30', '#14141a', { overlay: 'picaro', skin: '#b89878' }) },
    dialog: {
      inicio: {
        mood: 'astuto',
        text: '(Entreabres un ojo: una silueta inclinada hurga en tu morral sin hacer ruido.)',
        options: [
          { label: 'Agarrarle la muñeca', check: { skill: 'juego_manos', dc: 12, success: 'pillado', failure: 'huye' } },
          { label: 'Gritar', check: { skill: 'intimidacion', dc: 10, success: 'asustado', failure: 'huye' } },
          { label: 'Fingir que duermes', goto: 'huye' },
        ],
      },
      pillado: fin('(Lo sujetas antes de que suelte la bolsa. Suplica, devuelve lo que llevaba... y añade algo de su propio bolsillo.)', [{ type: 'gold', amount: 6, perLevel: true }, { type: 'xp', amount: 10, perLevel: true }]),
      asustado: fin('(Tira tu morral y sale huyendo escaleras abajo.)', [{ type: 'xp', amount: 6, perLevel: true }]),
      huye: fin('(Cuando lo notas ya se ha esfumado. Te falta alguna moneda.)', [{ type: 'gold', amount: -4, perLevel: true }]),
    },
  },
  {
    id: 'susurros_casa', name: 'Susurros en la casa', icon: '👻', weight: 5, minLevel: 3, rest: { places: ['casa'] },
    npc: { name: 'Voz del desván', title: 'Algo mueve las tablas', look: look('#c8d0e0', '#7a8498', { skin: '#e0e8f8', hair: '#f0f4ff' }) },
    dialog: {
      inicio: {
        mood: 'triste',
        text: '(Las tablas del desván crujen y una voz apenas audible repite un nombre. No parece enfadada, sino sola.)',
        options: [
          { label: 'Hablarle con suavidad', check: { skill: 'persuasion', dc: 11, success: 'paz', failure: 'frio' } },
          { label: 'Examinarlo con magia', check: { skill: 'arcanos', dc: 12, success: 'paz', failure: 'frio' } },
          { label: 'Taparte la cabeza', goto: 'frio' },
        ],
      },
      paz: fin('(Un suspiro de alivio recorre la casa. Algo se despide con una luz tibia.)', [{ type: 'boon', id: 'bendicion', label: 'Bendición del hogar', stat: 'ca', amount: 2, turns: 6 }, { type: 'xp', amount: 12, perLevel: true }]),
      frio: fin('(Un soplo helado te recorre y a la mañana siguiente la casa parece normal.)', [{ type: 'xp', amount: 3, perLevel: true }]),
    },
  },
] satisfies TravelEventDef[];
