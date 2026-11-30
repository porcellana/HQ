/** Pantalla de ayuda: controles, HUD, combate, botín y misiones. */
import { h } from './dom';

const SECTIONS: Array<[string, string[]]> = [
  ['🕹️ Moverse', [
    'Toca una casilla del mapa y tu personaje camina hasta allí.',
    'Toca el minimapa (arriba a la derecha, redondo, con tu zona dibujada como un mapa) para abrir el mapa grande: pellizca o arrastra para moverte, toca un punto para ir allí. Abajo, los filtros muestran u ocultan gente, tiendas, cofres, minerales, misiones, salidas, peligro y mascotas; la línea de puntos verde es el camino a tu misión. En Ajustes, el minimapa puede girar con la cámara.',
    'La brújula verde del borde te lleva a tu objetivo (se puede desactivar en Ajustes → Guía de misión). Las salidas se ven brillar en dorado y en el minimapa.',
    'Barra de abajo (una línea): ⏳ Esperar, ✨ Habilidad (se despliega con tus habilidades y la poción), 🎒 Mochila, 📜 Ficha, 📖 Misiones y ⚙ Ajustes. En Ajustes también están Guardar partida, esta ayuda y Guardar y salir.',
    'Sigilo y emboscada: los enemigos pueden estar dormidos (💤), patrullando (❔) o en alerta (❗); su halo marca la amenaza (verde baja, ámbar media, naranja alta, rojo mortal). Toca uno lejano para ver su ficha. Si aún no te ha visto, acércate o usa «Emboscar»: tu Sigilo (Destreza + competencia; pícaro, explorador y druida con ventaja) contra su Percepción. Si lo logras, atacas primero con ventaja y +50 % de daño (el pícaro suma dados furtivos) y los sorprendidos pierden su primera acción. Con el botón 🥷 vas agachado: más lento pero mucho más difícil de ver. La armadura pesada, correr y la luz te delatan; en Ajustes puedes mostrar su cono de visión. Si te ven y no los veías, ¡te sorprenden a ti!',
    'Criaturas vinculables: las bestias que puedes vincular con una Runa llevan un hilo de luz turquesa y ámbar en espiral y una huella flotante sobre la cabeza (dorada y con destellos si son raras o ✨). Los no-muertos, humanoides y jefes no. Toca a una criatura para ver su ficha: si es vinculable, rareza, especie, probabilidad actual (se sube debilitándola) y si es nueva en tu colección. En batalla, su etiqueta lleva un anillo que se llena con la probabilidad y la Runa de vínculo se resalta en Objeto. Se oculta en Ajustes → Señalar criaturas vinculables.',
    'Vincular desde el mapa: con una Runa de vínculo aparece «🐾 Vincular» en ✨ Habilidad (atenuada si no hay criatura vinculable a tiro, alcance 5 y línea de visión). Elígela y la ficha muestra la probabilidad con su desglose: PV bajos, dormida (+30 %), sin notarte (+8 %), estados (aturdida, ralentizada, envenenada...), nivel (más de 2 niveles por encima resta hasta −30 %; con 8 o más es casi imposible), un mínimo con PV ≤ 20 % y la runa. La runa se gasta siempre. Éxito: cinemática y la criatura va a tu equipo o a la granja. Fallo: se enfurece y empieza la batalla (si no te había visto, empiezas con ventaja de emboscada).',
    'Lanzar desde el mapa: en ✨ Habilidad, los hechizos y poderes ofensivos, el ataque con tu arco/ballesta/varita y las bombas se ven con su alcance dibujado en el suelo (anillo del color del elemento; se apaga donde no hay visión). Elígelos para apuntar: los enemigos a tiro se marcan, toca uno y pulsa «Lanzar». Empieza la batalla y esa acción se resuelve primero, sin gastar tu turno; si el enemigo no te había notado, además lo sorprendes (+50 % de daño). Se paga una sola vez. Se puede ocultar en Ajustes → Mostrar rango de alcance.',
    'Opcional: joystick virtual en Ajustes (sigue a la cámara).',
    'Música y ambiente cambian con el lugar, la hora y las batallas (se oyen tras tu primer toque). En Ajustes: Sonido general, Música, Efectos y Ambiente por separado. Al salir de la app, todo calla.',
    'Cámara con dos dedos: pellizca para acercar o alejar, tuerce para girar, arrastra arriba/abajo para inclinar; doble toque con dos dedos (o ⟲) la recentra. Un dedo solo toca: camina, habla o interactúa. Ajustes → Cámara: invertir giro y sensibilidad.',
    'Niebla de exploración: lo que no has visto está cubierto de bruma y se despeja al acercarte (más lejos si eres explorador; menos de noche). Lo explorado queda atenuado y se guarda; el minimapa y el mapa grande solo muestran lo explorado. Se puede apagar en Ajustes.',
    'El botón dorado «Interactuar» aparece cuando tienes cerca a alguien, un cofre, una veta o botín: hablar, abrir, minar o recoger. El cristal violeta marca el sitio de tu objetivo.',
    'Ajustes → Gráficos: Calidad Baja/Media/Alta (si el móvil va justo, el juego baja la calidad solo y la recupera cuando va bien). En Alta hay sombras reales y resplandor (bloom, desactivable). «Contador de fps» muestra el rendimiento.',
    'El día y la noche se ven: amanecer y atardecer dorados, luna y estrellas, ventanas encendidas, luciérnagas en el bosque y sombras que giran con el sol. La batalla hereda la hora del mapa.',
    'Al viajar por zonas salvajes pueden pasar cosas: una bolsa olvidada, un manantial, un frasco… o un suceso con elecciones y tiradas (viajero herido, mercader ambulante, emboscada, tesoro oculto, tormenta, santuario). Las recompensas y las dificultades dependen del nivel de la zona.',
    'Las casas de aldeas, pueblos y ciudades se pueden entrar por la puerta: dentro están las tiendas, la posada, la herrería, el templo y los vecinos, con cofres y muebles. El techo se desvanece al entrar y la luz es cálida.',
    'Misiones de escolta: tu protegido te sigue (con su barra de vida), sale en las batallas y los enemigos pueden atacarle. Si cae, la misión falla; si llega a su destino, cobras con su alcalde.',
    'El mundo es enorme: al cruzar los bordes de la aldea, el bosque, el paso o el puerto se generan zonas nuevas (praderas, bosques, montañas, nieve, desierto, pantano, costa) con aldeas, pueblos, ciudades, campamentos, ruinas, cuevas y mazmorras. Cada zona nace a tu nivel ±1 y se queda así. El botón «Mundo» del mapa grande abre el atlas: toca un lugar para ver su ficha.',
    'Viaje rápido: en la ficha de un lugar ya visitado pulsa «Viajar» (cuesta 1 h y 2 monedas por tramo; gratis entre aldeas, pueblos y ciudades). Solo por caminos que ya conoces, nunca en combate ni dentro de cuevas o mazmorras. Tu compañero, mascota y protegido te acompañan.',
    'Al entrar en una zona, el rótulo muestra qué hay: 🛒 tienda, 💬 gente, ❗ misión, ⚔ peligro, ⛏ minerales (es un aviso discreto de la interfaz).',
    'Las zonas tienen tamaños muy distintos: claros y cuevas de 10×10, campamentos y ruinas pequeños, bosques y montañas de decenas de casillas y ciudades enormes de 100 a más de 200 por lado, con calles, murallas, plaza y mercado (sólo se pueden visitar los 15 edificios más céntricos). Lo bajo (matorrales, guijarros, troncos caídos, arbustos, hierba) se pisa; sólo bloquean los troncos, rocas grandes, montañas, agua profunda, muros y edificios, y siempre hay un paso hasta salidas, PNJ y cofres. Si te quedas atrapado, el juego te lleva solo a un lugar despejado. El mapa del mundo muestra el tamaño de cada lugar.',
    'Atajo de mascotas: el botón 🐾 bajo el minimapa muestra cuántas llevas (rojo = hay heridas, azul = pueden evolucionar). Toca para el panel rápido (curar, revivir, evolucionar, cuántas te siguen, Equipo, Granja y Bestiario); mantén pulsado o desliza para abrir Mascotas completa. Se oculta en Ajustes → «Atajo de mascotas».',
    'Zoom del mapa: pellizca con dos dedos, o usa los botones + y − bajo el minimapa (⟲ vuelve al normal). En PC: rueda del ratón o teclas + − 0.',
  ]],
  ['❤️ Barras', [
    'Roja: puntos de vida (PV). Si llega a 0, caes.',
    'Azul/naranja/verde/amarilla: tu recurso para habilidades (maná, vigor, energía o fe).',
    'Fina dorada: experiencia hasta el siguiente nivel.',
    'Ajustes: Velocidad de movimiento (Lenta, Normal o Rápida) cambia lo deprisa que caminas por el mapa.',
    'Fuera de combate recuperas vida y recurso poco a poco al caminar.',
  ]],
  ['⚔️ Batalla por turnos', [
    'Fuera de batalla caminas libre. Cuando un enemigo te ve (o lo embistes) aparece un «!» y se abre la batalla en una escena aparte: tu grupo (tú, compañero y hasta 3 mascotas) a la DERECHA y los enemigos a la IZQUIERDA. El fondo cambia según la zona.',
    'Mantén pulsado un combatiente (o toca ⓘ y luego a uno) para ver su nombre, nivel, PV, estados y debilidades. Cada familia de enemigo ataca y muere a su manera, y los jefes irrumpen en escena y rugen al cambiar de fase.',
    'Los turnos van por iniciativa (DES + bonos): los rápidos, como el lobo, actúan antes. Arriba, una barra compacta con los retratos muestra quién actúa y quién va después.',
    'En TU TURNO, el menú de una sola línea: ⚔ Atacar (toca al enemigo), ✨ Habilidad (se despliega con tus habilidades y su coste; al final, 🐾 Mascota si alguna está en Auto), 🎒 Objeto (pociones, Runa de vínculo…), 🛡 Defender (+2 CA hasta tu próximo turno) y 🏃 Huir (te dice la probabilidad). MANTÉN PULSADO cualquier habilidad, objeto, orden, estado o combatiente (también en Mochila, Ficha y Tienda) para ver su efecto con dados y números; al soltar no se ejecuta. Atajos: 1-5 y Esc.',
    'Los hechizos de área golpean a todos los enemigos. Curas y mejoras te dejan elegir aliado tocándolo (en el escenario o en su fila de abajo). Si sólo hay un objetivo posible, se elige solo.',
    'No hay casillas ni alcance: todo objetivo vale. El compañero actúa solo. Las MASCOTAS esperan tu orden en su turno (Ajustes → «Control de mascotas»: Manual por defecto o Automático): aparece su barra (retrato, nivel, PV, estados) y el MISMO menú: 🐾 Atacar, ✨ Movimientos (coste/recarga, ★ = lo que haría la IA; mantén pulsado para ver efectos), 🎒 Objeto (pociones sobre ella o un aliado), 🛡 Defender y 🚪 Retirada (sale del combate y queda a salvo, sin heridas). «Auto» hace que esa mascota actúe sola el resto del combate; «Todas», todas. En modo Automático siguen valiendo las órdenes de Mascotas. Las mascotas que caen quedan heridas (💤): cúralas desde Mascotas (objeto, habilidad, posada o Tobías). El equipo es de 3; las demás van a la granja de Tobías y se cambian desde Mascotas. En Mascotas (pestañas Equipo, Granja, Evolución y Bestiario) ves cada tarjeta con su retrato, PV, XP y vínculo, reordenas con las flechas, curas o revives, cambias con la granja y eliges cuántas te siguen por el mapa (por defecto 1).',
    'Ataque = d20 + bonificador contra la CA. Un 20 natural es crítico; un 1, pifia. Huir es una tirada de DES contra 10 + el nivel del enemigo más fuerte; de un jefe no se huye. Al huir vuelves al mapa con unos pasos de inmunidad.',
    'Al ganar: XP (repartida si llevas compañero o mascota), oro y botín directo a la mochila, y el enemigo desaparece del mapa. Si caes, despiertas en el templo.',
    'El escenario de batalla es limpio: suelo liso con detalles pequeños (hierba, guijarros, flores, setas) y el decorado sólo al fondo; sin fogatas ni rocas que tapen. Sobre la cabeza de cada combatiente ves su nombre, su barra de PV (cambia de color según la vida) y sus estados; los objetivos elegibles se resaltan.',
    'Cada especie de mascota y cada forma evolucionada tiene su propio aspecto: las crías son pequeñas y redondeadas; las formas jóvenes ganan cuernos, aletas, hojas, cristales o llamas según su elemento; las finales son imponentes (alas, armadura, aura). Las ramas de una evolución se distinguen a simple vista y las raras ✨ tienen otra paleta.',
    'Ajustes: Velocidad de batalla (Normal o Rápida) y Efectos de batalla (Completos, Reducidos o Mínimos).',
  ]],
  ['🐾 Mascotas', [
    'Tobías, junto al corral de Brumaroja, te da tu primera mascota y Runas de vínculo.',
    'Las criaturas salvajes llevan 🐾. Debilítalas y usa 🎒 Objeto → Runa de vínculo en batalla: cuanta menos vida les quede, más fácil.',
    'Al vincular se ve una pequeña cinemática: la runa vuela, absorbe a la bestia y se sacude 1-3 veces (más sacudidas = más cerca). Dura unos 2-3 s y termina con un cartel «¡Capturado!» o «¡Se ha escapado!» con la probabilidad que había. Toca para saltarla; en Ajustes puedes ponerla Corta o Sin. Si sale bien, una ficha te deja enviarla a la granja, ponerla en el equipo o renombrarla.',
    'Solo llevas una; las demás entrenan en el establo aunque no juegues.',
    'Hay 42 especies de 8 tipos (❄ hielo y ⚡ rayo incluidos); cada bioma tiene las suyas. Sus movimientos salen en el menú ✨ Movimientos cuando le toca el turno.',
    'Hay más criaturas por el mundo: cada bioma y hora tiene las suyas (de noche salen más las de sombra y hielo), con un aviso discreto 🐾 al acercarte. Algunas son variantes raras ✨ (otros colores, +8 % de estadísticas). También hay huevos 🥚 (úsalos para criar una cría) y crías en eventos del camino.',
    '🍬 Caramelo de experiencia: sube un nivel a una mascota (tiendas, cofres, eventos). En Mascotas → 🧬 Evoluciones ves el árbol de cada especie, qué necesita cada rama y qué tan cerca están tus mascotas de evolucionar.',
    'Evolucionan por nivel, vínculo, naturaleza, piedra, hora del día, bioma, lugar o aliado en el equipo. Al pulsar 🧬 Evolucionar (Mascotas) ves una ficha que compara las ramas (estadísticas antes → después, movimientos, requisitos y «Te falta: …»); elige una o di «Todavía no». La evolución se ve en una ceremonia 3D (toca para saltarla; Ajustes → Animación de evolución). Las formas especiales ✦ (Ignivor, Leviatán, Silvarrey) piden nivel 30, vínculo 100, una Reliquia ancestral (establo) y un lugar o momento concreto. Acaricia a tu mascota (cada 30 min) para subir el vínculo: a 50 se recarga antes y a 80 resiste un golpe mortal.',
  ]],
  ['🎒 Botín y equipo', [
    'Lo que sueltan los enemigos brilla en el suelo con el color de su rareza: písalo para recogerlo.',
    'En la Mochila toca un objeto para ver qué mejora (▲) o empeora (▼) antes de equiparlo.',
    'Vende lo que no uses en las tiendas; el Carisma mejora los precios. «Vender basura» vende de golpe el equipo común y los materiales que ninguna misión pide. Lo vendido se puede Recomprar (+10 %).',
    'Rarezas: común, poco común, raro, épico y legendario. Raro o mejor lleva afijos en el nombre («Hacha del Oso»). Los jefes sueltan equipo raro o mejor y objetos únicos; hay conjuntos de 4 piezas (Alba, Ónix, Cometa, Vigilia) con bonos a 2 y 4 piezas.',
    'Algunos objetos exigen clase o nivel (🔒 en la tienda). Los herreros mejoran equipo hasta +3 y el mercado negro vende equipo raro y bolsas misteriosas 🎲. Comprar mucho en una tienda te da hasta un 10 % de descuento.',
    'Las bombas (🧨) y los pergaminos de ataque se lanzan a un enemigo en batalla; las runas (filo, guardia, acierto) y los elixires dan bonos temporales. Cada clase tiene armas con efecto al golpear (fuego, veneno, sangrado...) y habilidades hasta nivel 20 con ultimates y combos (p. ej. «Ejecución» pega más si el enemigo sangra). Tu compañero usa pociones y bombas de tu mochila si hace falta.',
  ]],
  ['📜 Misiones', [
    'Misiones de matar o conseguir objetos: en la zona objetivo (y las vecinas) aparecen más a menudo esos enemigos, y los objetos de misión caen con frecuencia (seguro tras unas pocas bajas). El diario indica «Aparecen en: …».',
    'Las señales son cristales flotantes: dorado, el PNJ tiene una misión; verde, puedes entregarla; azul, vende cosas; rojo, peligro. Los anillos de runas en el suelo marcan salidas y destinos.',
    'Abajo, sobre la barra, ves una línea con la misión que sigues (qué hacer y dónde). Tócala para abrir el menú de misiones.',
    'Algunos encargos son cadenas de 2-3 pasos (🔗 encargo → pista → confrontación, rastros de bestias, recados entre pueblos, rescates, recolección con riesgo). El diario muestra el paso actual y una 🧭 pista de dónde ir; al terminar muchas te dejan elegir cómo cerrar el asunto, y eso cambia la recompensa y cómo te trata la gente (📖 Historia). Los PNJ tienen personalidad, te saludan según la hora, tu reputación y tu clase, y recuerdan que has hablado. Toca el texto del diálogo para saltar la animación.',
    '📖 Misiones (barra de abajo): para cada misión ves qué te falta (▶), lo que ya llevas (✓ y «Tienes 2 de 5»), a dónde ir con la ruta y la recompensa. Con ❗ en el botón hay una lista para entregar.',
  ]],
  ['🏰 Mazmorras', [
    'Los cofres dan botín; algunos están cerrados (el Pícaro los abre mejor).',
    'Las trampas detectadas se ven con borde rojo: tócalas para desactivarlas y ganar XP.',
    'Con un pico equipado puedes picar vetas de mineral.',
    'Al vencer al jefe, la mazmorra se renueva para la próxima vez.',
  ]],
  ['💾 Guardado', [
    'Se guarda solo al cambiar de zona, cada pocos turnos y al salir. También en la posada.',
    'Ajustes → Exportar partida: copia de seguridad o pasarla entre la web y el APK.',
  ]],
];

export function helpScreen(onClose: () => void): HTMLElement {
  return h('div', { class: 'screen help' }, [
    h('h2', { text: 'Cómo se juega' }),
    ...SECTIONS.map(([title, lines]) => h('div', { class: 'panel' }, [h('h3', { text: title }), h('ul', { class: 'help-list' }, lines.map((l) => h('li', { text: l })))])),
    h('div', { class: 'menu-buttons' }, [h('button', { class: 'primary', text: 'Entendido', onClick: onClose })]),
  ]);
}
