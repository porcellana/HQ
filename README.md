# Ecos del Abismo

RPG de mazmorreo por turnos con reglas inspiradas en D&D 5e (d20, CA, salvaciones,
críticos y pifias), mundo y batallas **100 % en 3D suave** (WebGL2, modelos redondeados generados por código) y controles táctiles. Pensado para
Android en vertical (se juega con una mano) y probable en el navegador como PWA.

> La carpeta `heroquest/` es un prototipo anterior independiente; el juego nuevo no la usa.

---

## Estado

| Hito | Contenido | Estado |
|------|-----------|--------|
| 1 | Motor base, mapa, movimiento, HUD y guardado | ✅ v0.0.1 |
| 2 | Creación de personaje, 4 clases y características | ✅ v0.0.2 |
| 3 | Combate por turnos, enemigos, XP y niveles | ✅ v0.0.3 |
| 4 | Inventario, equipo y botín | ✅ v0.0.4 |
| 5 | Pueblos, tiendas, comercio y misiones | ✅ v0.0.5 |
| 6 | Mazmorras procedurales, minería y jefes | ✅ v0.0.6 |
| 7 | Historia principal, pulido y APK final | ✅ **v0.1.0** |

**La v0.1.0 es la primera versión completa**: la historia se puede jugar de principio a
fin y después se sigue jugando (misiones del gremio, mazmorras rejugables, nivel 20).

### Plan v0.2: «que cada decisión importe»

Tras probar la v0.1.0 el juego resultaba monótono (ir y volver, matar y recoger). La
v0.2 se centra en el estilo Baldur's Gate / D&D en tres fases:

| Fase | Contenido | Estado |
|------|-----------|--------|
| A | **Personaje con identidad**: trasfondos, tiradas de habilidad en diálogos con consecuencias, dilemas morales, talentos al subir de nivel y compañeros | ✅ **v0.2.0** |
| B | **Mundo con sorpresas**: eventos al viajar (emboscadas, viajeros, mercaderes raros) resueltos con tiradas, misiones con varios finales, mapa del mundo con viaje rápido | ⏳ |
| — | **v0.2.1**: joystick arreglado, diario con ficha y misión seguida, guía GPS opcional y mapa grande | ✅ |
| — | **v0.3.0 Mascotas**: criaturas que luchan contigo, aprenden, evolucionan y entrenan en el establo | ✅ |
| — | **v0.8.0**: mundo procedural por semilla (biomas, aldeas/ciudades, cuevas, mazmorras y misiones generadas al explorar) | ✅ |
| — | **v0.7.0**: batalla por turnos estilo Final Fantasy en escena aparte (lógica pura en `src/game/battle`) | ✅ |
| — | **v0.4.0**: combate turno a turno (paso a paso, barra de turnos, cartel de acción, menú de acciones, Defender), seguimiento de misiones estilo WoW, mascotas fáciles de encontrar y como recompensa | ✅ |
| C | **Expediciones roguelike**: elegir camino entre salas (combate, tesoro, evento, tienda), recompensas a elegir y mejoras que se conservan aunque mueras | ⏳ |

### Gráficos 3D suaves (v0.10 → v0.11)

Todo se dibuja en 3D con WebGL2 puro (`src/gfx/world3d/`); la lógica sigue siendo por casillas. **No hay renderizador 2D ni respaldo 2D**: sin WebGL 2 se muestra un mensaje claro. Un lienzo 2D transparente encima (el de entrada) sólo pinta nombres, números flotantes y trazos vectoriales de batalla.

- **Geometría redondeada** (`mesh.ts`): primitivas con normales por vértice —`ball` (elipsoide con ruido para follaje y rocas), `rbox` (caja biselada con normales exactas), `lathe` (sólidos de revolución), `limb` (cápsulas), `ribbon` (hojas/hierba) y `smooth`—. `models.ts`: árboles, rocas, casas, props y rigs (humanoides por clase con sombrero y arma, cuadrúpedos, arañas, serpientes, voladores, medusas, escarabajos, brotes) sin aristas. `terrain.ts`: relieve con interpolación curva y normales del terreno, muros y tejados con bisel y esquinas redondeadas por normales, tejas en franjas y faldón de terreno fuera del mapa.
- **Iluminación y cielo** (`shaders.ts`, `style.ts`): luz envolvente con rampa suave, contraluz, hemisférica, niebla por bioma/hora, **cielo con degradado, sol, nubes y estrellas**, agua con espuma, hierba que se mece, halos de luz aditivos (bloom ligero) y MSAA. Sombras blandas bajo las criaturas (blob) + AO horneado en vértices; sin shadow map (fluidez en móviles medios). El héroe oculto tras un árbol o tejado se ve como **silueta translúcida** (no hay recortes a trozos).
- **Animación** (`anim.ts`, pura): idle, caminar, atacar (melee, lanzar, arco o bestia), recibir golpe, morir, celebrar y defender; `rigMatrices` convierte la pose en una matriz por pieza. La comparten el mapa, la batalla y los retratos.
- **Señalización diegética** (`signals.ts`): ni haz de luz ni flechas ni ❗/💬 planos. Cristales giratorios sobre los PNJ (dorado: misión; verde: entrega; azul: tienda; rojo: peligro, con runa en el suelo), chispas en cofres y vetas, anillos de runas en salidas y destinos y, para la misión seguida, un **cristal violeta con runa en el destino y un espíritu (luciérnaga) que flota por delante siguiendo el camino**. Se activa o desactiva en Ajustes («Espíritu guía de misión»). El nombre de zona al entrar es una pastilla pequeña integrada en la interfaz.
- **Retratos 3D** (`studio.ts`): un contexto WebGL fuera de pantalla renderiza héroes, PNJ, mascotas y criaturas (con silueta para lo no visto) en lienzos cacheados para menús, ficha, diálogos, mascotas y lista de turnos. Los iconos de objetos son **vectoriales** (`gfx/items.ts`, degradados y brillos, nada de píxeles); los mapas de la interfaz usan una imagen suave de la zona (`gfx/mapImage.ts`).
- **Batalla 3D** (`battle3d.ts`, `ui/battleScene.ts`): diorama del bioma con cielo, grupo a la derecha y enemigos a la izquierda como modelos animados, sombras, aura de estado y anillo de turno/objetivo, cámara suave (respira y sigue ligeramente al que actúa, sin zoom brusco), proyectiles 3D (esferas de energía y flechas con estela), **partículas luminosas 3D** (`fx3d.ts`, pura: chispas, brasas, esquirlas, curación, mejoras, explosiones elementales, onda de choque, críticos) con trazos vectoriales de tajo/estocada encima, hit-stop corto, números flotantes con estilo y **desintegración 3D** (ruido con borde brillante en el shader). La lógica de `src/game/battle` no cambia.
- **Calidad** Baja/Media/Alta (`quality.ts`; Media por defecto; `AdaptiveQuality` baja y vuelve a subir sola con histéresis). Resolución interna, radio de dibujado, densidad de decorado, luces y partículas dependen de ella; instancing para el decorado.
- Decisiones (sin preguntar): sombras = blob + AO horneado; WebGL2 obligatorio; bloom = halos aditivos (sin postproceso a pantalla completa, ahorra batería); los trazos de ataque (arcos de tajo, estocadas, ondas, estrellas) siguen siendo vectoriales 2D sobre la escena 3D por ser suaves y baratos.
- Nuevo contenido de datos: clases `barbaro`, `explorador`, `druida`, `bardo` (con talentos y equipo propios en `data/items/clases_brumavela.ts`; con modelo 3D propio: casco con cuernos, sombrero con pluma, corona de hojas y gorra con pluma).
- Mundo: ríos (con puentes) y costas (con muelles) en zonas salvajes generadas con bioma de agua; `Game.travelEvent` (eventos al viajar) y `Game.contextAction` (botón Interactuar).
- Dev: `window.__dev.newGame(clase, zona?)` para pruebas visuales con Playwright (`--use-gl=swiftshader --enable-unsafe-swiftshader`).

### Botín y comercio v0.9.4
Objetos en `src/data/items/*.ts` (campos `classes`, `reqLevel`, `set`, `unique`, `quest`, `use.damage`), conjuntos en `src/data/sets`, tablas en `src/data/loot_tables` (`drop_<bioma>` = materiales extra; `jefe_<id>` = único del jefe; pools `equipo|armas|armaduras|accesorios|consumibles|magia|sets`), curva en `src/game/economy/curve.ts`, nombres de afijos en `src/data/config/affixnames.ts`. Tiendas: `kind`, `upgrades`, `gamble`, `minRarity`. Iconos nuevos: añade la forma en `src/gfx/items.ts`.

### Mascotas v0.9.1: especies, ramas y poderes

- **42 especies, 8 tipos** (fuego, agua, planta, tierra, sombra, luz, hielo, rayo) con hábitats por zona, bioma (`bioma:<id>`) o lugar (`lugar:cueva|mazmorra|ruinas`); etapas 2 y 3 sólo en zonas de nivel 8+ / 16+.
- **Evoluciones ramificadas** (`evolutions` en `src/data/pets`): nivel + vínculo, naturaleza u objeto (piedras de trueno/escarcha/solar, en el establo).
- **Movimientos** (`src/data/pet_moves`): estados, golpes múltiples (`hits`), drenaje (`drain`), limpiar (`cleanse`) y apoyo (`teamBuff`). **Pasivas** por especie (`passive`): regen, cuidador, furia, tenaz, vigía, cazador.
- **Naturalezas** (`src/data/config/pet_natures.ts`, ±10 %) y **vínculo** con 4 niveles; acariciar da +3 cada 30 min. Nivel máximo 30. Guardado v10.

### Mascotas (v0.3)

Criaturas originales que te acompañan, luchan, aprenden movimientos y evolucionan:

- **Primera mascota**: habla con **Tobías**, el cuidador junto al corral de Brumaroja, y
  elige entre **Chispón** (fuego), **Gotín** (agua) o **Brotín** (planta).
- **Cómo se capturan**: al elegir la inicial, Tobías te regala **3 Runas de vínculo** y te
  da la misión **«Tu primera captura»**. Busca una **criatura salvaje** (lleva una 🐾 encima y
  la etiqueta «salvaje»), debilítala peleando y pulsa **🔮 Vincular** cuando le quede poca
  vida: la probabilidad (que ves en el botón) sube cuanto menos vida tenga. Más runas: Pim
  (tienda de la aldea), el alquimista de Puerto Ceniza y algún botín de goblin. Si ya llevas
  3 mascotas en el equipo, la nueva va a la granja de Tobías (con un aviso).
- **Runas de vínculo (v0.29.0)**: «Usar» una runa en la Mochila (o 🐾 Vincular en ✨ Habilidad) cierra la
  Mochila y apunta a la criatura vinculable con más probabilidad (si hay una sola, lanza sola tras 0,9 s;
  si no hay ninguna a tiro, un mensaje explica por qué y dónde está la más cercana). La captura se
  reproduce SOBRE EL MAPA (cámara encuadrando, runa en arco, absorción, sacudidas) y termina en
  «¡Capturado!» (mini-ficha) o «¡Se ha escapado! ¡A combatir!» (batalla sin sorpresa). Escala:
  básica (común), plata, oro, abismo, primigenia (legendaria); calma, caza, 8 de tipo y Red de luz
  (no se pierde al fallar). Cada una: bonus, mínimo con PV ≤ 50 %, alcance 5-8 y niveles extra que
  aguanta. Decisiones: sin reputación de tiendas (se reparten por nivel de la ciudad); el fallo
  convierte la emboscada en batalla normal aunque la bestia durmiera; la tirada se hace al lanzar y la
  cinemática sólo la reproduce.
- **Dónde viven** (siempre hay al menos una al entrar en su zona, hasta 3 a la vez):

  | Especie | Tipo | Dónde |
  |---|---|---|
  | Guijarrín | tierra | Bosque Sombrío, Paso Gris |
  | Destellín | luz | Paso Gris, Galerías de Seda |
  | Roquedón | tierra | Galerías de Seda |
  | Umbrín | sombra | Cueva de los Colmillos, Cripta de Velkar |
  | Umbracán | sombra | Cripta de Velkar |
  | Aurelión | luz | Cripta de Velkar (y recompensa final) |

  Las iniciales (Chispón, Gotín, Brotín) y sus evoluciones sólo se consiguen con Tobías.
  El bestiario y la ficha de cada especie dicen «Dónde vive» o cómo se consigue.
- **Mascotas de recompensa**: «La Cueva de los Colmillos» regala un **Umbrín**, «Hilos en la
  oscuridad» un **Destellín** y el epílogo «Amanecer en Brumaroja» un **Aurelión** (épico).
- **En combate** sólo llevas una. Actúa en su turno con su IA (elige el movimiento más
  eficaz según el tipo del enemigo, cura o protege si hace falta). Toca su barra 🐾 en el
  panel (o a ella en el mapa) para darle una **orden** para el siguiente turno. Si cae,
  queda debilitada y se recupera fuera de combate.
- **Crece**: gana XP (el jugador gana un 10 % menos mientras te acompaña), sube de nivel
  (máximo: tu nivel + 2), aprende movimientos (máximo 4: al quinto eliges cuál olvidar) y
  **evoluciona** con una animación que puedes detener (se vuelve a ofrecer al subir otro nivel).
- **Equipo y granja (v0.19)**: llevas hasta **3 mascotas** (`PET_TEAM_MAX` en `data/config/pet_team.ts`) y todas las que estén en pie combaten a la vez. El resto vive en la **granja/establo** de Tobías (hasta 60). **Establo**: deja mascotas con Tobías. **Siguen entrenando con el tiempo real**
  aunque no juegues (XP por hora con un tope de 8 horas por día y sin pasar de tu nivel).
- **Tipos**: fuego, agua, planta, tierra, sombra y luz (x2 contra lo que son fuertes, x0,5
  contra lo que son débiles). Cada familia de enemigos tiene un tipo (no-muertos = sombra,
  arañas = planta, bestias y goblins = tierra, humanos = sombra, orcos = fuego).
- **Ficha y bestiario**: en la Ficha → «Mascotas y bestiario» (mote editable, estadísticas,
  movimientos, línea evolutiva con siluetas de lo que no has visto).

### La historia (sin destripes)

Una niebla rojiza cubre la Aldea de Brumaroja y los goblins del Bosque Sombrío se han
vuelto demasiado audaces. Alguien los guía: en sus armas aparece la marca de un ojo
dentro de un abismo. Siete capítulos te llevan de la aldea a Puerto Ceniza, a través de
la Cueva de los Colmillos y las Galerías de Seda, hasta la cripta del responsable.

| Capítulo | Dónde | Nivel orientativo |
|---|---|---|
| 1. Sombras sobre Brumaroja | Aldea → Bosque Sombrío | 1-2 |
| 2. El rastro del Abismo | Paso Gris → Puerto Ceniza | 2-3 |
| 3. La Cueva de los Colmillos | Norte del bosque | 3-4 |
| 4. Hilos en la oscuridad | Galerías de Seda (este del Paso Gris) | 5-7 |
| 5. La reja de las runas | Puerto Ceniza y alrededores | 7 |
| 6. El corazón del Abismo | Cripta (suroeste de Puerto Ceniza) | 8-10 |
| 7. Amanecer en Brumaroja | Vuelta a la aldea | — |

El objetivo actual aparece bajo el panel de vida («📜 Objetivo: …» y la zona donde
cumplirlo) y la **flecha verde con ★** señala la salida que te acerca a él.

El workflow de GitHub Actions compila el APK en cada push (ver más abajo).

---

**v0.34.1**: PNJ por oficio con variación por semilla, retratos con pose/contraluz por clase, rasgos por familia y jefes con aura, fondos lejanos y detalles de suelo en batalla, números de daño con rebote y microanimaciones de UI (ver CHANGELOG). Galería de pruebas en dev: `__dev.gallery2('enemigos'|'pnj'|'clases')` y `__dev.fight(bioma, [enemigos])`.

## Probar en 1 minuto (navegador)

Requisitos: [Node.js 22](https://nodejs.org) o superior.

```bash
npm install
npm run dev
```

Abre la URL que muestra (p. ej. `http://localhost:5173`). Para probar en el móvil,
conéctalo a la misma wifi y abre la dirección `Network:` que aparece en la consola.
En Chrome de escritorio, pulsa F12 → icono de móvil para emular un teléfono.

Otros comandos:

| Comando | Qué hace |
|---------|----------|
| `npm test` | Tests de lógica (dados, XP, guardado, rutas, mapas…) |
| `npm run build` | Comprueba tipos y genera `dist/` (la PWA) |
| `npm run preview` | Sirve `dist/` para probar la versión compilada |
| `npm run android:prepare` | Genera/actualiza el proyecto Android en `android/` |

### Controles

- **Tocar una casilla**: el personaje va hasta ella por el camino más corto.
- **Joystick virtual** (opcional, en Ajustes): moverse en 8 direcciones mientras lo
  mantienes; empujarlo contra un enemigo le ataca. Va en el lado de tu mano dominante,
  encima de la barra de habilidades.
- **Zoom del mapa**: pellizca con dos dedos o usa los botones **+ −** bajo el minimapa
  (**⟲** vuelve al normal). En PC: rueda del ratón o teclas `+` `−` `0`.
- **Esperar**: pasa un turno sin moverte.
- **Interfaz «Pergamino y cristal» (v0.11)**: paneles de cristal redondeados con transparencias, iconos sobre fichas, animaciones de entrada, **hojas inferiores deslizables** (Mochila, Ficha, Misiones, Mascotas, Tienda, Ajustes: arrastra el asa hacia abajo o toca fuera para cerrar), barra inferior compacta de una línea y menú de batalla con selector de objetivo (nombre y nivel sobre cada enemigo elegible). Estilos en `src/ui/styles.css` (tokens en `:root`).
- **Menú**: pausa, guardar, ajustes y salir. En Android, el botón *Atrás* abre/cierra la pausa.
- **Menú de batalla y propiedades (v0.17.1)**: la hoja de Habilidad/Objeto/Mascota se ancla sobre los botones (máx. ~38 % de pantalla, 2 columnas, pestañas por categoría, scroll con desvanecido, cierre tocando fuera/arrastrando). **Mantén pulsado ~350 ms** cualquier habilidad, objeto, orden, estado o combatiente (también en Mochila, Ficha y Tienda) para ver su tarjeta con efecto numérico (`describeEffect` → `game/battle/describe.ts`, pura y testeada). Decisiones: «ultimate» = coste ≥ 10 o recarga ≥ 5; el estado del grupo se oculta mientras la hoja está abierta; Huir pide confirmación con probabilidad (no en jefes); nivel visible en etiquetas.
- **Batalla por turnos estilo Final Fantasy (v0.7.0)**: cuando un enemigo te ve (aparece un
  «!» sobre él) o lo embistes con el joystick, se entra en una **escena aparte** (transición
  breve). Tu grupo —jugador, compañero y mascota— a la **derecha** y los enemigos a la
  **izquierda**, como modelos 3D animados; el escenario 3D (cielo, árboles, muros, suelo,
  luz de la hora) depende de la zona (pradera, bosque, montaña, cueva,
  cripta, galerías, puerto, aldea, interior).
  - **Turnos por iniciativa**: 10 + 2×mod(DES) + bonos (talento *Pies ligeros*, trasfondo
    *Cazador*); aliados y mascota según su perfil; enemigos 6 + 5×`speed` + nivel/4 (−4 si
    `slow`). Ralentizado resta 5 y actúa uno de cada dos turnos. Una **barra de orden**
    compacta arriba muestra los que quedan por actuar en la ronda actual (el que actúa, grande y dorado), un separador y 2 atenuados de la siguiente.
  - **Menú en una línea**: ⚔ Atacar (tocas al enemigo) · ✨ Habilidad (desplegable con coste;
    incluye 🐾 Órdenes a la mascota) · 🎒 Objeto (pociones, Runa de vínculo…) · 🛡 Defender
    (+2 CA hasta tu próximo turno) · 🏃 Huir (DES + competencia vs 10 + nivel máximo; los
    jefes no te dejan). Hechizos de **área** = todos los enemigos; curas y mejoras = eliges
    aliado; un único objetivo posible se elige solo. No hay casillas ni alcance.
  - **Animaciones**: el atacante avanza y vuelve, destello, números flotantes, partículas por
    tipo de daño (`src/gfx/particles.ts`), desintegración al morir, sacudida suave; mensajes
    cortos con el nombre de la acción («Bola de fuego»). Sin carteles grandes, sin zoom de
    cámara, sin tarjeta de duelo.
  - **Al ganar**: XP escalada por nivel (repartida con compañero/mascota), oro y botín directo
    a la mochila, progreso de misiones, subida de nivel y jefe/mazmorra completados; el
    enemigo se quita del mapa. **Al huir** vuelves al mapa con 8 turnos de inmunidad. **Al
    caer** despiertas en el templo como siempre.
  - **Velocidad de batalla** (Ajustes): *Normal* o *Rápida*; **Efectos de batalla**:
    Completos / Reducidos / Mínimos.
  - Fuera de batalla todo sigue igual: caminas libre y los enemigos deambulan por el mapa.
    Compañero y mascota te siguen. ✨ Habilidad en el mapa sólo sirve para las curativas.
  - *Decisiones de diseño (v0.7.0)*: el grupo que entra son los enemigos a ≤3 casillas del que
    te vio (máx. 4); iniciativa fija por ronda (sin tirada); los enemigos eligen objetivo al
    azar ponderado (jugador 3, compañero 2, mascota 1; el sigilo te saca de la lista); el
    suelo ardiendo (talento) pasa a ser **quemadura**; *Carnicería* da un golpe gratis a otro
    enemigo; el compañero caído se levanta al acabar y la mascota se recupera en el mapa.
- **Habilidades** en el mapa: desplegable encima de la barra inferior (sólo curativas).
- Toca a un enemigo lejano para ver su nivel, vida y peligro. El número sobre su
  barra de vida es su nivel (rojo con ☠ = mortal para ti).
- En PC: flechas/WASD para moverse, espacio para esperar,
  C ficha, I mochila, J diario, Q poción, Esc pausa.
- **Barra de abajo (una línea):** ⏳ Esperar · ✨ Habilidad (desplegable con tus habilidades,
  la poción rápida) · 🎒 Mochila · 📜 Ficha ·
  📖 Misiones (menú claro: qué falta, qué llevas, dónde ir y la recompensa) · ⚙ Ajustes (aquí también están Guardar partida, Cómo se juega y Guardar y salir).
- Las casillas que brillan en dorado son **salidas** a otras zonas (rotuladas cuando estás
  cerca). Ya no hay flechas doradas en el borde: la única flecha es la **brújula verde** de
  la guía de misión (desactivable en Ajustes).
- **Toca el minimapa** para abrir el **mapa grande** de la zona: arrastra para moverte,
  pellizca o usa −/+ para el zoom, ◎ centra en ti. Toca un punto (o una salida, o un PNJ)
  y pulsa **Ir**: el personaje camina solo hasta allí. En las mazmorras sólo se ve lo
  explorado. Tecla M en PC.
- **Guía de misión (GPS)**: una brújula verde pequeña con el icono del paso (💬 hablar,
  ⚔ cazar, ✋ conseguir, 📍 ir) señala el objetivo de la misión que sigues; cuando lo tienes a la vista, un marcador flota encima del PNJ, enemigo o veta.
  Se desactiva en **Ajustes → Guía de misión**.
- **Mochila**: equipo, objetos y comparación. 🧪 en la barra = beber poción de curación.
- El botín cae al suelo (brilla con el color de su rareza): písalo para recogerlo.
- **PNJ**: tócalos para hablar (si están lejos, caminas hasta ellos). ❗ = tiene una
  misión para ti; ❓ = puedes entregarle una misión.
- **Diario de misiones**: en la Ficha (o tecla J). Toca una misión para leer su historia,
  objetivos, recompensas, quién la da, a quién se entrega y dónde se cumple. **Seguir
  esta misión** la marca (★) para la guía; por defecto se sigue la principal.
- **Seguimiento de misiones (estilo WoW)**: bajo el panel de vida, sólo texto. «Misiones ▾»
  pliega o despliega. Desplegado: todas las misiones activas (hasta 4; «+N más» abre el
  diario), cada una con sus objetivos en una línea corta («⚔ Goblins 2/5 · Bosque Sombrío»,
  ✓ en verde los cumplidos, «💬 Entregar · Alcalde Ortun» cuando está lista). Plegado: sólo la
  seguida y su objetivo actual. **Toca el nombre** de una misión para seguirla; **doble toque
  o mantener pulsado** abre su ficha. En combate se pliega sola. Se oculta si desactivas la
  guía de misión.
- **Posada**: descansar cura todo y guarda. **Templo**: sanación por un donativo; si
  caes, despiertas en el último templo donde pediste sanación (al principio, la capilla
  de la aldea).
- **Exportar/Importar partida** (en Ajustes): copia tu partida como código de texto para
  pasarla entre la web y el APK, o guardar una copia de seguridad.
- **Mazmorras**: entradas en el Bosque Sombrío (Cueva de los Colmillos, norte), el Paso
  Gris (Galerías de Seda, este) y Puerto Ceniza (Cripta, abajo a la izquierda; sellada
  hasta que avance la historia). Las escaleras llevan de piso en piso; al fondo está el
  jefe. Tras vencerlo se abre la salida a la superficie.
- **Cofres**: tócalos estando al lado. Los que tienen cerradura (gris) hay que abrirlos
  (DES) o forzarlos (FUE); el Pícaro es experto.
- **Trampas**: al acercarte tiras Percepción (SAB) para verlas (borde rojo). Rodéalas o
  tócalas para desactivarlas (DES, da XP). Si pisas una que no viste, salta.
- **Minería**: equipa un pico (ranura Herramienta) y toca una veta varias veces. Pico de
  hierro → hierro; de acero → plata; de mithril → gemas.

---

## Jugar y actualizar en el móvil

Cada `git push` lanza el workflow **«APK Android (debug)»**, que en unos 3 minutos:

1. Pasa los tests y compila la web.
2. Publica la **versión web** en GitHub Pages.
3. Compila el **APK** y lo publica como *Release* (y como artefacto de Actions, 7 días).

### Opción A — Versión web (la más rápida para probar)

- Dirección: **https://porcellana.github.io/HQ/**
- Ábrela en Chrome del móvil → menú ⋮ → **Añadir a pantalla de inicio**.
- Se actualiza sola: al abrirla tras un push verás la versión nueva (si no, ciérrala y ábrela otra vez).
- Su partida guardada es independiente de la del APK.
- **Activar una sola vez:** en GitHub, *Settings → Pages → Build and deployment →
  Source: «Deploy from a branch» → Branch: `gh-pages` / `(root)` → Save*.

### Opción B — APK con actualizaciones automáticas (Obtainium)

- Enlace fijo al último APK: **https://github.com/porcellana/HQ/releases/latest/download/ecos-del-abismo.apk**
- Mejor aún: instala [Obtainium](https://github.com/ImranR98/Obtainium) (gratis, código abierto),
  pulsa **Añadir app**, pega `https://github.com/porcellana/HQ` y guarda. Te avisará de
  cada versión nueva y la instala con un toque.
- La primera vez Android pedirá permitir **«Instalar aplicaciones de origen desconocido»**
  (y Play Protect puede avisar: *Más detalles → Instalar de todas formas*).
- Las versiones nuevas se instalan **encima** sin desinstalar y conservan la partida
  (todos los APK se firman con la misma clave de depuración de `android-keystore/`).

### Opción C — A mano desde Actions

*Actions → APK Android (debug) →* última ejecución con ✅ *→ Artifacts*: descarga el
`.zip`, extrae el `.apk` e instálalo. También puedes lanzar una compilación con **Run workflow**.

### Compilar en local (opcional)

Si algún día instalas Android Studio:

```bash
npm run android:prepare      # build web + genera android/ + sincroniza
cd android && ./gradlew assembleDebug
# APK en android/app/build/outputs/apk/debug/app-debug.apk
```

La carpeta `android/` **no se versiona**: se genera con `scripts/prepare-android.mjs`,
que fija la orientación vertical, la versión y los iconos. Si necesitas cambiar algo
nativo, hazlo en ese script para que sea reproducible.

---

## Estructura del proyecto

```
.github/workflows/android-apk.yml   CI: tests + build + APK como artefacto
android-keystore/                   Clave de depuración fija (no secreta)
public/                             manifest PWA, service worker, iconos
resources/android/                  Iconos del lanzador Android
scripts/
  gen-icons.mjs                     Genera los iconos PNG desde pixel art en texto
  prepare-android.mjs               Genera/parchea el proyecto Capacitor
src/
  main.ts                           Punto de entrada
  app.ts                            Controlador: menús, partida, autoguardado, ciclo de vida
  engine/                           Motor genérico, NO conoce el contenido
    rng.ts                          Aleatorio con semilla (mulberry32)
    pathfinding.ts                  A* en rejilla (8 direcciones)
    camera.ts  input.ts  loop.ts  events.ts
  game/                             Reglas y estado de la partida (sin DOM, testeable)
    state.ts                        GameState: todo lo que se guarda
    game.ts                         Mapa, zonas, salidas, encuentros y entrada/salida de batalla
    battle/                         Batalla por turnos (battle.ts, biome.ts): lógica pura
    settings.ts                     Ajustes del jugador
    rules/dice.ts                   Dados D&D (1d20, 2d6+3…), modificadores
    rules/progression.ts            Curva de XP y niveles
    save/                           Guardado versionado + migraciones + almacenes
    world/zone.ts                   Mapa ASCII → rejilla de tiles
  gfx/                              Gráficos 3D por código (WebGL2) y utilidades de aspecto
    world3d/                        mesh, models, anim, terrain, shaders, renderer3d, battle3d, fx3d, signals, studio
    look.ts  viewconst.ts  items.ts (iconos vectoriales)  mapImage.ts  battleFx.ts
  ui/                               Interfaz DOM: HUD, minimapa, joystick, menús, diálogos
  data/                             *** TODO EL CONTENIDO *** (ver abajo)
    schema.ts                       Tipos de todo el contenido
    registry.ts                     Carga automática de las carpetas de datos
    config/                         tiles.ts, progression.json
    towns/  wilds/                  Zonas con mapa fijo
    classes/ items/ enemies/ quests/ dungeons/ loot_tables/   (hitos siguientes)
tests/                              Vitest
```

---

## Cómo añadir contenido

**Regla de oro:** el contenido se añade creando o editando archivos en `src/data/`.
`registry.ts` carga automáticamente cualquier `.ts` o `.json` nuevo de cada carpeta;
no hay que registrarlo en ningún sitio. Después, ejecuta `npm test`: los tests de
contenido detectan mapas rotos, ids duplicados, salidas sin destino, etc.

### Añadir un pueblo o zona salvaje

1. Copia `src/data/towns/aldea_brumaroja.ts` (o `src/data/wilds/bosque_sombrio.ts`)
   con otro nombre y cambia `id`, `name`, `kind`, `level` y `description`.
2. Dibuja el mapa en `map`: una fila de texto por línea, **todas del mismo ancho**.
   Caracteres disponibles (definidos en `src/data/config/tiles.ts`):

   | Car. | Tile | | Car. | Tile |
   |---|---|---|---|---|
   | `,` | hierba | | `T` | árbol |
   | `"` | flores | | `Y` | pino oscuro |
   | `=` | camino | | `B` | arbusto |
   | `p` | adoquines | | `R` | roca |
   | `.` | suelo de piedra | | `M` | tejado rojo |
   | `#` | muro de piedra | | `N` | tejado de pizarra |
   | `~` | agua | | `W` | pared de madera |
   | `b` | puente | | `+` | puerta |
   | `f` | valla | | `w` | pozo |
   | `s` | cartel | | `l` | farol |
   | `t` | lápida | | `C` | entrada de cueva |
   | `@` | inicio de partida | | `1`–`9` | salidas |

3. Las salidas son dígitos en el mapa y se configuran en `exits`:
   ```ts
   exits: {
     '1': { to: 'aldea_brumaroja', arrive: '2', label: 'Volver a la aldea' },
   },
   ```
   `arrive` es el dígito de la salida de la otra zona donde aparecerás. Para que se
   pueda volver, pon en la otra zona una salida con ese dígito que apunte aquí.
   Si `to` apunta a una zona que todavía no existe, el juego dice «está bloqueado
   por ahora» (útil para dejar caminos preparados).
4. Opcional: `darkness: 0.2` oscurece la zona y el héroe lleva un halo de luz.

### Añadir un tipo de casilla

1. Añade una entrada en `src/data/config/tiles.ts` con un `char` libre.
2. Si quieres un dibujo nuevo, crea un generador en `src/gfx/tiles.ts` (función que
   pinta 16×16 píxeles) y añádelo a `TILE_GENERATORS`.

### Ajustar la curva de experiencia

Edita `src/data/config/progression.json`:
XP para pasar del nivel N al N+1 = `round(xpBase × N^xpExponent)`.
Con los valores actuales (200 y 1,6): nivel 2 → 200 XP, nivel 3 → 606 más, etc.
`tests/balance.test.ts` simula la historia completa y avisa si la progresión se sale
de lo previsto (Cueva 3-5, Galerías 5-7, Cripta 7+, final 8-11).

### Añadir o modificar una clase

Cada clase es un archivo en `src/data/classes/` (mira `guerrero.ts`). Campos clave:

- `baseStats`: características iniciales; el jugador reparte 3 puntos más (máx. 17).
- `hitDie`: dado de golpe (PV = dado + CON al nivel 1, luego dado/2+1+CON por nivel).
- `resource`: nombre, abreviatura y crecimiento del recurso (maná, vigor…).
- `armorBonus`, `weapon`, `critRange`, `startingGold`, `traits`.
- `look.overlay`: plantilla de clase del modelo 3D (`KNOWN_OVERLAYS` en `src/gfx/look.ts`: guerrero, picaro, mago, clerigo, barbaro, explorador, druida, bardo) y colores.
- `skills`: habilidades con `unlockLevel`, `cost`, `cooldown`, `range` y `effects`
  (`attack`, `spell`, `heal`, `buff`, `stealth`, `cleanse`; ver `schema.ts`).

Cambiar los números de una clase también afecta a las partidas guardadas (los PV y
el recurso máximos se recalculan al cargar).

### Trasfondos (v0.2)

En `src/data/backgrounds/`. Se eligen al crear el personaje:

```ts
{ id: 'soldado', name: 'Soldado', icon: '🛡️', description: '...', feature: 'Reconoces insignias...',
  statBonus: { FUE: 1 }, proficiencies: ['atletismo', 'intimidacion'],
  startingItems: [{ item: 'casco_hierro' }], gold: 10 }
```

`hidden: true` lo oculta en la creación (lo usan las partidas antiguas: «aventurero»).

### Diálogos con tiradas, condiciones y consecuencias (v0.2)

Las opciones de diálogo de los PNJ (`src/data/npcs/*.ts`) admiten:

- `check: { skill, dc, success, failure, crit?, fumble? }`: tirada de **habilidad**
  (`persuasion`, `intimidacion`, `engano`, `perspicacia`, `arcanos`, `atletismo`, `sigilo`,
  `juego_manos`). Bonificador = modificador de la característica + competencia si la clase
  (`skillProficiencies`) o el trasfondo la dan. Un 20 natural siempre acierta y un 1 siempre
  falla. La opción muestra la CD y tu probabilidad de éxito.
- Condiciones: `ifFlag` (`!bandera` = que no esté), `ifQuest`, `ifBackground`, `ifClass`,
  `ifCompanion`, `ifGold`, `ifAttitude: { npc, min }`.
- Los nodos pueden tener `effects` (se aplican al entrar; con `once: 'bandera'` sólo la
  primera vez): `gold`, `item`, `xp`, `flag`, `discount` (en una tienda), `fight` (aparecen
  enemigos), `approval` (de un compañero), `attitude` (de un PNJ), `recruit`, `heal`, `quest`.
- `reply(texto, efectos, once)` y `BACK` en `src/data/helpers.ts` ahorran escritura.
- Un PNJ puede ocultarse con `hideIfFlag` o aparecer con `showIfFlag`.

Ejemplo:

```ts
extraOptions: [
  { label: 'Estos precios son de ladrón...', check: { skill: 'persuasion', dc: 12, success: 'ok', failure: 'ko' }, ifFlag: '!pim_regateo' },
],
extraNodes: {
  ok: reply('Un 10 % menos para ti.', [{ type: 'discount', shop: 'tienda_brumaroja', pct: 10 }, { type: 'flag', flag: 'pim_regateo' }], 'pim_regateo'),
  ko: reply('Ni una moneda menos.', [{ type: 'flag', flag: 'pim_regateo' }]),
},
```

### Talentos (v0.2)

En `src/data/talents/`. Al subir de nivel eliges 1 de 3 (de ramas distintas si se puede);
puedes decidir más tarde desde la Ficha. Cada clase tiene 3 ramas (Mago: Piromante,
Criomante, Arcanista; Guerrero: Berserker, Guardián, Maestro de armas; Pícaro: Asesino,
Envenenador, Acróbata; Clérigo: Sanador, Inquisidor, Guardián de la Luz) y hay talentos
genéricos repetibles (`classId: 'todas'`).

```ts
{ id: 'mago_suelo_llamas', classId: 'mago', branch: 'Piromante', icon: '🔥', name: 'Suelo en llamas',
  minLevel: 6, description: '...', effects: [{ type: 'skillMod', skill: 'bola_de_fuego', burnGround: 3 }] }
```

Efectos disponibles (los interpreta `game.ts` en sus «ganchos»):

| Efecto | Qué hace |
|---|---|
| `stat` | Bono pasivo (`FUE`…`CAR`, `ca`, `ataque`, `daño`, `pv`, `recurso`) |
| `onKill` | Al matar: `restore` recurso, `heal` vida, `stealth` turnos ocultos, `cleave` golpe gratis a otro adyacente |
| `onCrit` | Tus críticos con arma aplican un estado |
| `critRange` | Críticos con 1 número menos (19-20, 18-20…) |
| `counter` | Probabilidad de contraatacar si te fallan cuerpo a cuerpo |
| `dodge` | Probabilidad de esquivar un golpe que te iba a dar |
| `thorns` | Daño a quien te golpea cuerpo a cuerpo |
| `berserk` | +daño con poca vida |
| `poisonStrike` | Tus ataques con arma pueden envenenar |
| `stealthStun` | El primer ataque desde sigilo aturde |
| `lifesteal` | Recuperas un % del daño de tu arma |
| `regen` | Vida cada N turnos en combate |
| `immune` | Inmunidad a un estado |
| `spellPower` | +daño a hechizos de un tipo |
| `skillMod` | Cambia una habilidad: `extraDice`, `damageType`, `applyStatus`, `costDelta`, `radiusDelta`, `hitsDelta`, `bounce` (salta a N enemigos), `burnGround` (suelo ardiendo N turnos) |
| `healSmite` | Tus curaciones dañan a los no-muertos cercanos |

### Compañeros (v0.2)

En `src/data/companions/`: nombre, aspecto, `role` (`melee`/`ranged`), vida, CA, ataque y
**comentarios** por momento (`recluta`, `mazmorra`, `jefe`, `nivel`, `aprueba`,
`desaprueba`, `caido`, `victoria`, `mata`). Se reclutan con el efecto `recruit` desde el
diálogo de su PNJ (`npc`), que tiene `hideIfFlag: 'reclutado_<id>'` y opciones con
`ifCompanion` para cuando te acompaña (opinión, misión personal, separarse). Sólo uno a
la vez. Sube contigo de nivel, cae (no muere) a 0 PV y se levanta al acabar el combate;
descansar le cura. Su **aprobación** (−10..10) cambia con los efectos `approval`.

### Mascotas: especies, movimientos, tipos y zonas de captura (v0.3)

- **Especies** en `src/data/pets/` (`PetSpeciesDef`): `type`, `stage` (1-3), `base` y
  `growth` (PV, ataque, defensa, velocidad, magia; valor = base + crecimiento × (nivel − 1)),
  `learnset` (`{ level, move }`), `evolvesTo` (`{ species, level }`), `rarity`
  (`comun`/`raro`/`epico`, afecta a la captura), `habitats` (ids de zona o de mazmorra
  donde aparece salvaje), `catchable`, `starter` y `look` (forma de `src/gfx/pets.ts`:
  `lagarto`, `nutria`, `brote`, `armadillo`, `murcielago`, `hada`, y colores).
- **Movimientos** en `src/data/pet_moves/` (`PetMoveDef`): `kind` `daño` (`dice` + 1/3 de
  `stat`, `range`, `radius`, `accuracy`, `applyStatus`), `curar` (`heal`, `self`), `proteger`
  (`shield`: +CA al jugador) o `mejora` (`buff` de la mascota); `cooldown` en turnos.
- **Tipos y eficacia** en `src/data/config/pet_types.ts` (`strong`/`weak`) y el tipo de cada
  familia de enemigos en `FAMILY_TYPE`.
- **Probabilidad de aparición** de criaturas salvajes: `WILD_PET_CHANCE` en `game.ts` (18 %
  de los encuentros de una zona con hábitat). Fórmula de vínculo y del establo en
  `src/game/pets/pets.ts` (`captureChance`, `stableXpPerHour`, `STABLE_HOURS_PER_DAY`).

### Añadir un enemigo

Crea o edita un archivo en `src/data/enemies/` (cada archivo exporta una lista):

```ts
{
  id: 'kobold', name: 'Kobold', family: 'goblinoide', level: 1,
  hp: '2d6', ac: 12, speed: 1, sight: 6, ai: 'melee',
  attack: { name: 'Lanza', toHit: 4, dice: '1d6', damageType: 'perforante', range: 1 },
  xp: 15, description: 'Pequeño reptil traicionero.',
  look: { shape: 'goblin', main: '#a05a2a', dark: '#5a2a10', accent: '#3a3a3a', eye: '#ffd040' },
},
```

- `ai`: `melee`, `ranged` (mantiene distancia), `caster` (usa `spells`), `skirmisher`
  (rápido) o `boss` (usa `spells` y `phases`).
- `attack.applyStatus`: `{ id: 'veneno' | 'sangrado' | 'quemado' | 'aturdido' | 'ralentizado', chance, turns }`.
- `resist` / `vulnerable` / `immune`: tipos de daño y estados.
- `look.shape`: `goblin`, `esqueleto`, `lobo`, `rata`, `arana` o `humanoide` (con
  `overlay`: `guerrero`, `picaro`, `mago`, `clerigo`); `crown: true` para jefes. Las
  formas son modelos 3D de `src/gfx/world3d/models.ts` (`BEAST_SHAPES`).
- `phases` (jefes): al bajar de `hpBelow` (0..1) muestra `message`, puede invocar
  (`summon`), curarse (`heal`) o enfurecerse (`toHitBonus`, `damageBonus`).

### Encuentros aleatorios de una zona

En la zona (p. ej. `bosque_sombrio.ts`) añade `encounters`:

```ts
encounters: {
  initial: 4,            // grupos al entrar
  perStepChance: 0.04,   // probabilidad por paso de un grupo nuevo
  maxActive: 8,
  groups: [{ enemy: 'goblin', weight: 4, min: 1, max: 3 }],
},
```

### Mundo procedural (v0.8)
- Rejilla de celdas (`w_<x>_<y>`, radio 8). El núcleo fijo ocupa (0,-1) bosque, (0,0) aldea, (0,1) Paso Gris y (0,2) Puerto Ceniza y tiene salidas extra (dígitos 3/4/5/8/9) hacia las celdas vecinas. `src/game/world/procgen/plan.ts` es puro (semilla + celda → bioma, tipo de lugar, nombre, enlaces); `generate.ts` construye el mapa ASCII, PNJ, tiendas y subterráneo (`w_x_y.d`); `quests.ts` crea las misiones; `index.ts` guarda/activa todo en `state.world.gen`.
- Contenido editable: `src/data/biomes/*.ts` (clima, vecinos —simétricos—, tiles, enemigos, botín, nombres), `src/data/worldgen/nombres.ts` (nombres, diálogos, plantillas de misión, subterráneos y jefes) y los tiles/enemigos/materiales/cofres de bioma.
- Coherencia: el bioma sale del clima (temperatura/humedad/relieve, ruido suave); si choca con un vecino pasa a «praderas» (bioma puente). Los asentamientos siguen una retícula: toda celda tiene exactamente un asentamiento vecino.
- Nivel: al descubrir una zona = nivel del jugador ±1 (determinista por semilla y zona) y queda fijado en el guardado; sus encuentros salen a ese nivel exacto y el jefe de mazmorra a nivel+1.
- *Decisiones (v0.8.0)*: casas y puertas son decorado (sin interiores); tienda/posada/herrero/templo son PNJ junto a su puerta con cartel. Las misiones se reparten la primera vez que entras en el asentamiento y pueden generar (y fijar el nivel de) zonas cercanas. No hay misiones de escolta (no existen PNJ que sigan al jugador). La «música» de bioma es un id (`music`) y un tinte de color; aún no hay pistas de audio. Las zonas generadas no tienen criaturas vinculables propias (hábitats fijos).

### Batalla (v0.7)

La **lógica** vive en `src/game/battle/battle.ts` (sin DOM, determinista con la semilla; la que
usan los tests): `new Battle({ state, rng, enemies })`; `step()` avanza los turnos de IA hasta
el del jugador; los comandos `attack`, `useSkill`, `useItem`, `defend`, `flee` resuelven su
acción; todo lo que pasa se anota en una cola de eventos (`drain()`: `turn`, `say`, `attack`,
`hit`, `miss`, `heal`, `status`, `death`, `summon`, `phase`, `end`…). `Game.startEncounter`
prepara la entrada, `Game.beginBattle` crea la batalla y `Game.finishBattle` aplica el
resultado (XP, mascota, mapa, muerte). La **presentación** es `src/ui/battleScene.ts` (canvas +
menú DOM), con fondos en `src/gfx/battleBg.ts` y bioma en `src/game/battle/biome.ts`.

- **Efectos de batalla** (Ajustes): *Completos* (por defecto), *Reducidos* (menos partículas) y
  *Mínimos* (sin sacudida y casi sin partículas). **Velocidad de batalla**: *Normal* o *Rápida*
  (animaciones al 55 %).
- **Partículas** (`src/gfx/particles.ts`): pool sin crear objetos por fotograma.
  **Para añadir el efecto de un tipo de daño nuevo**: añade el tipo en `DamageType`
  (`src/data/schema.ts`), escribe un emisor en `EMITTERS` (partículas); el sonido va en
  `IMPACT_SFX` (`src/ui/battleScene.ts`) y en `RECIPES` (`src/audio/sfx.ts`).
- **Sonido** en capas, generado por código: silbido al atacar, un impacto distinto por tipo de
  daño, crítico grave, «ding» al curar y acorde ascendente en la victoria.

### Cámara con dos dedos y niebla de exploración (v0.12.1)

- **Gestos** (`src/engine/gestures.ts`, puro y con tests; `Input` solo los reenvía): pellizco = zoom continuo (rango de ±2 pasos, 2 pasos por octava de pellizco); torcer = girar (el mundo gira siguiendo los dedos; `Invertir giro` lo cambia); arrastrar con dos dedos = inclinar (pitch 0,5–1,32). Cada gesto se desbloquea tras un pequeño recorrido (evita giros al pellizcar), y el giro tiene inercia ligera. Un dedo = tocar/caminar, nunca gira. Doble toque con dos dedos o ⟲ = recentrar (⟲ solo aparece si la cámara no es la de por defecto). El joystick y las teclas se reasignan con `remapDir` según el giro.
- **Decisiones**: sensibilidad Baja/Media/Alta = ×0,6/×1/×1,6 sobre giro e inclinación (el zoom va siempre 1:1). Los botones +/− redondean al nivel entero más cercano; el zoom continuo se guarda en Ajustes.
- **Niebla** (`src/game/fog.ts` puro + `Game.markExplored/isVisible/isExplored` + shader en `shaders.ts`): hay niebla en zonas `wild`, `world` y `dungeon` (aldeas e interiores se ven enteros salvo `fog: true`). Radio: 8 (6 en mazmorras, con luz propia), +2 explorador, +1 pícaro, −38 % de noche, −30 % con oscuridad. Línea de visión (Bresenham) en mazmorras y zonas con `darkness ≥ 0,5`. El renderizador sube una textura RGB8 de 1 texel por casilla (R explorado, G visible, B visible antes) solo cuando cambia la visión y la mezcla en el shader durante 0,55 s; el borde se rompe con ruido para parecer nube. Enemigos y PNJ solo se dibujan si están a la vista; botín y cofres, si están explorados. Lo explorado se guarda en `state.world.explored` (1 bit por casilla, base64; save v11). Desactivable en Ajustes → «Niebla de exploración». En calidad Baja no se dibujan las láminas flotantes de bruma.

### Zoom del mapa (v0.5)

- **Cómo se usa**: pellizco con dos dedos (cambia de nivel al superar un umbral, no
  continuamente), botones **+** y **−** bajo el minimapa (**⟲** aparece para volver al nivel
  por defecto), rueda del ratón y teclas `+`, `−` y `0` en PC. Se guarda en Ajustes
  (`zoomStep`: 0 = por defecto, +1 más cerca, −1 más lejos).
- **Niveles enteros** calculados con el ancho real del canvas
  (`src/engine/zoom.ts`; el 3D usa `quality.ts → camDistance`): de ~8 casillas de ancho (muy cerca) a ~30 (muy lejos), con el actual
  (~12) como por defecto. En un móvil típico hay 5-6 niveles; en pantallas diminutas, menos
  (no existen más enteros útiles). Entre niveles el cambio se anima y se fija el entero al
  terminar.
- Con dos dedos se cancelan el toque y la ruta pendientes: soltar no mueve ni ataca.
- **Regla de visión**: el radio con el que ves enemigos (`PLAYER_SIGHT` = 10 casillas, más
  los que te persiguen a su alcance de detección + 2) **no depende del zoom**: alejar el mapa
  enseña más terreno pero no delata criaturas lejanas. Con el mapa alejado, un velo suave más
  allá de ese radio lo explica. El minimapa y el mapa grande no cambian.

### Reglas de combate (resumen)

- **Turno**: movimiento (casillas de la clase, `movement` en `src/data/classes/*.ts`) + 1 acción.
  Moverse no gasta la acción. Decisión: se eligieron 5-6 casillas (≈ 9 m de D&D 5e con
  casillas de 1,5 m) para que en móvil el combate sea ágil; los duelos simulados dan casi la
  misma dificultad que antes (los enemigos llegan antes, pero tú también puedes acercarte y
  atacar en el mismo turno).

- Ataque: d20 + bonificador contra la CA. **20 natural = crítico** (dados de daño ×2) y
  **1 natural = pifia**. Ventaja/desventaja: se tiran 2d20 y se queda el mejor/peor
  (sigilo da ventaja; el veneno, desventaja).
- Hechizos con salvación: el objetivo tira d20 + bonificador contra CD = 8 +
  competencia + modificador; si la supera, recibe la mitad.
- Estados: veneno (1d4/turno y desventaja), sangrado (1d4/turno), quemado
  (1d6/turno), aturdido (pierde el turno), ralentizado (actúa un turno de cada dos, −2 CA).
- XP por enemigo = base × multiplicador por diferencia de nivel: +25 % por nivel por
  encima (máx. ×2) y −20 % por nivel por debajo; 5 o más niveles por debajo = ×0,05.
  Descubrir una zona salvaje da 20 × su nivel.
- Huir: d20 + DES + competencia contra CD 10 + nivel del enemigo más fuerte (no se
  puede huir de un jefe).
- Morir: despiertas en la aldea con la mitad de la vida y pierdes el 10 % del oro.
- Fuera de combate recuperas 1 PV cada 5 turnos y 1 punto de recurso cada 3.

### Añadir un objeto

Los objetos están en `src/data/items/` (armas, armaduras, accesorios y herramientas,
consumibles, materiales). Ejemplo de arma:

```ts
{ id: 'lanza', name: 'Lanza', kind: 'arma', slot: 'arma', level: 2, value: 12,
  icon: { shape: 'espada', color: '#b8bec8' },
  weapon: { type: 'espada', dice: '1d8', stat: 'FUE', damageType: 'perforante', range: 1 } },
```

- `slot`: `cabeza`, `pecho`, `manos`, `piernas`, `pies`, `arma`, `secundaria`,
  `herramienta` o `accesorio` (anillos/amuletos: hay 2 ranuras).
- `armor: { ac, maxDex }` para armaduras y escudos; `stats: { FUE: 1, pv: 5 }` para bonos
  fijos (`FUE…CAR`, `ca`, `ataque`, `daño`, `pv`, `recurso`).
- Consumibles: `stackable: true` y `use: { heal: '2d4+2' }` (también `restore`,
  `cleanse`, `buff`, `outOfCombatOnly`).
- `level`: a partir de qué nivel de botín aparece. `value`: precio base en oro.
- `icon.shape`: una forma de `src/gfx/items.ts` (espada, hacha, arco, baston, daga, maza,
  casco, capucha, pecho, guantes, piernas, botas, escudo, libro, simbolo, pico, anillo,
  amuleto, pocion, pan, carne, colmillo, piel, seda, polvo, mineral, gema, saco) y un color.
- `plain: true`: nunca recibe bonos aleatorios.

**Rarezas** (`src/data/config/rarities.ts`): común, poco común, raro, épico y legendario.
Cada una da más bonos aleatorios, multiplica el precio y suma poder (daño o CA). A más
nivel del botín, más probables las rarezas altas.

### Tablas de botín

En `src/data/loot_tables/` (cada enemigo indica la suya con `lootTable`):

```ts
{ id: 'goblin', rolls: [1, 1], gold: [1, 4], goldChance: 0.7,
  entries: [
    { nothing: true, weight: 40 },
    { item: 'colmillo_goblin', weight: 25, min: 1, max: 2 },
    { pool: 'armas', weight: 7 },        // arma aleatoria de nivel adecuado, con rareza
  ] }
```

`pool` puede ser `equipo`, `armas`, `armaduras` o `accesorios`. El oro se multiplica por el
nivel del enemigo.

### Equipo inicial de una clase

En la clase, `startingItems: [{ item: 'espada_larga', equip: true }, { item: 'pocion_curacion', qty: 2 }]`.

### Añadir un pueblo, un lugar (interior) y un PNJ

1. **Pueblo o ciudad**: igual que cualquier zona (`src/data/towns/`). Las puertas de los
   edificios son salidas con dígito y `door: true`:
   ```ts
   exits: {
     '3': { to: 'mi_tienda', arrive: '1', label: 'Tienda', tile: 'puerta', door: true },
   },
   ```
2. **Interior**: usa el ayudante `interior()` de `src/data/helpers.ts` (mira
   `aldea_interiores.ts`). La salida `1` del interior vuelve a la puerta del pueblo:
   ```ts
   interior('mi_tienda', 'Tienda de Rufo', 'mi_pueblo', '3', [
     '###########',
     '#EEEEEEEEE#',
     '#:::::::::#',
     '#KKKKKK:::#',
     '#:::::::::#',
     '#####1#####',
   ]),
   ```
   Tiles de interior: `:` madera, `r` alfombra, `K` mostrador, `O` mesa, `X` barril,
   `E` estantería, `A` altar, `H` chimenea, `Z` cama, `U` yunque, `D` muelle, `L` farola.
   En un templo, `@` marca dónde reapareces al caer.
3. **PNJ** (`src/data/npcs/`): zona, casilla (`x`, `y` desde 0, transitable), aspecto y
   diálogo. Lo más cómodo es `npcDialog()`:
   ```ts
   {
     id: 'rufo', name: 'Rufo', title: 'Tendero', zone: 'mi_tienda', x: 3, y: 2,
     look: { cloth: '#3a6a4a', clothDark: '#1f3a2a', pants: '#3a3028', hair: '#3a2418' },
     dialog: npcDialog({
       greeting: '¡Bienvenido!',
       shop: 'tienda_rufo',          // abre una tienda
       // inn: 15,                   // posada: descansar por 15 de oro
       // temple: 4,                 // templo: sanación por 4 × nivel de oro
       quests: true,                 // muestra sus misiones
       rumors: ['Dicen que...', 'He oído que...'],
     }),
   },
   ```
   Para un diálogo propio escribe los nodos a mano: `dialog: { inicio: { text, options: [...] } }`.
   Cada opción puede ir a otro nodo (`goto`) o hacer algo (`action`: `shop`, `inn`,
   `temple`, `quests`, `flag`, `end`), y mostrarse sólo si se cumple `ifFlag` o `ifQuest`.
   Un PNJ tras un mostrador se puede hablar a 2 casillas.

### Añadir una tienda

En `src/data/shops/`:

```ts
{ id: 'tienda_rufo', name: 'Tienda de Rufo', priceMult: 1.05, restockTurns: 250, level: 2,
  buys: ['consumible', 'material'],            // qué compra (omitir = todo)
  stock: [
    { item: 'pocion_curacion', qty: [3, 6] },
    { item: 'pico_hierro', chance: 0.5 },
    { pool: 'armas', count: [1, 2] },          // equipo aleatorio con rareza
  ] }
```

- Precio de compra = valor del objeto × `priceMult` × (1 − 2 % por punto de modificador
  de CAR, máx. −10 %).
- Precio de venta = valor × `priceMult` × (35 % + 3 % por punto de CAR, entre 20 % y 50 %).
- Lo que vendes queda a la venta en la tienda (puedes recomprarlo).
- El stock se renueva cada `restockTurns` turnos (dormir en una posada pasa 100 turnos).

### Añadir una misión

En `src/data/quests/` (principal, secundarias o encargos del gremio):

```ts
{ id: 'cazar_ratas', name: 'Ratas', kind: 'secundaria', giver: 'rufo',
  description: 'Rufo tiene ratas en el almacén.',
  objectives: [{ type: 'kill', enemy: 'rata_gigante', count: 5, label: 'Mata ratas' }],
  completeText: '¡Gracias!',
  rewards: { xp: 50, gold: 20, items: [{ item: 'pocion_curacion', qty: 1 }] } }
```

- Objetivos: `kill` (`enemy` o `family`), `collect` (se consumen al entregar), `visit`
  (zona), `talk` (PNJ) y `bind` (vincular criaturas salvajes; `species` opcional).
- `rewards.pet: { species: 'umbrin', level: 4 }`: regala una mascota (va al establo si
  ya llevas una). `requiresFlag`: sólo disponible con esa bandera de historia.
- `turnIn`: a quién se entrega (por defecto, a quien la da). `requires`: misiones previas.
  `minLevel`. `rewards.flag`: pone una bandera de historia.
- `kind: 'repetible'` + `cooldownTurns`: vuelve a estar disponible tras ese tiempo.
- Los PNJ con misión nueva muestran ❗ y con misión para entregar, ❓.

### Añadir una mazmorra

Crea un archivo en `src/data/dungeons/` (mira `cueva_goblin.ts`):

```ts
{ id: 'minas_olvidadas', name: 'Minas olvidadas', description: '...',
  level: 4, floors: 2, width: 40, height: 40, rooms: [7, 10],
  wallTile: 'muro_cueva', floorTile: 'suelo_cueva', darkness: 0.25,
  surface: { zone: 'paso_gris', arrive: '4' },        // salida que lleva aquí
  floorEncounters: [ { initial: 4, perStepChance: 0.012, maxActive: 9, groups: [...] } ],
  chestLoot: 'cofre', chestsPerFloor: [2, 3], lockedChance: 0.4,
  trapsPerFloor: [2, 4], traps: ['pinchos', 'dardos', 'fuego'],
  oresPerFloor: [2, 3], ores: ['hierro', 'plata'],
  boss: { enemy: 'rey_goblin', guards: [{ enemy: 'goblin', x: 5, y: 5 }],
          map: [ /* mapa fijo: '1' subir, '3' salida a la superficie, 'X' el jefe */ ] },
  requiresFlag: 'minas_abiertas', lockedText: 'La entrada está tapiada.' }   // opcional
```

Luego, en la zona de la superficie, pon un dígito en el mapa y en `exits`:
`'4': { to: 'minas_olvidadas', arrive: '1', label: 'Minas olvidadas', tile: 'cueva' }`.
Las zonas de cada piso se llaman `<id>` (piso 1), `<id>__p2`, `<id>__p3`… y `<id>__jefe`.

- **Generación**: cada piso sale de la semilla de la partida + id + piso + reinicio. Es el
  mismo cada vez que entras en esa partida (puedes guardar dentro) y distinto en otra.
  Salas unidas por pasillos, escaleras de subida en la primera sala y de bajada en la más
  lejana; cofres y vetas en esquinas sin cortar el paso; trampas dentro de salas.
- **Rejugar**: tras vencer al jefe, la siguiente vez que entres desde la superficie la
  mazmorra se regenera (nueva semilla, cofres y jefe nuevos).
- **Elementos fijos en cualquier zona**: `features: [{ kind: 'mineral', x, y, ore: 'hierro' },
  { kind: 'cofre', x, y, locked: true, loot: 'cofre', level: 3 }, { kind: 'trampa', x, y, trap: 'pinchos' }]`.
  Fuera de las mazmorras las vetas vuelven a crecer con el tiempo.
- **Trampas** (`src/data/config/traps.ts`) y **minerales** (`src/data/config/ores.ts`):
  CD, daño, estado, objeto que dan, golpes necesarios y nivel de pico.
- **Jefes**: cualquier enemigo con `boss: true` y `phases`. Al vencerlo se pone la
  bandera `boss_<id>` (úsala en misiones o diálogos con `ifFlag`).

---

## Guardado y actualizaciones (para no romper partidas)

- La partida se guarda en un «sobre» con `saveVersion` (formato de datos) y
  `gameVersion` (versión del juego que la guardó).
- **Autoguardado**: al cambiar de zona, cada 40 turnos, al pausar/salir de la app
  (Android `pause`, `visibilitychange` y `pagehide` en navegador) y al salir al menú.
- Antes de sobrescribir se guarda una **copia de seguridad**; si el guardado
  principal está dañado se carga la copia automáticamente.
- En Android se guarda en `Preferences` nativas **y** en `localStorage`; al cargar
  se usa el más reciente.

**Si cambias la forma de `GameState`** (añadir, renombrar o quitar campos):

1. Sube `CURRENT_SAVE_VERSION` en `src/game/save/migrations.ts`.
2. Añade en `MIGRATIONS` una función con clave = versión anterior que convierta
   los datos viejos:
   ```ts
   export const CURRENT_SAVE_VERSION = 2;
   export const MIGRATIONS = {
     1: (s) => ({ ...s, inventory: [] }),
   };
   ```
3. `npm test` falla si falta algún paso de migración.

## Cómo seguir ampliando el juego

Pasos clave (cada uno es editar datos; el motor no se toca):

1. **Contenido nuevo**: añade archivos en `src/data/` (zonas, PNJ, misiones, objetos,
   enemigos, tablas de botín, mazmorras). Las secciones de arriba explican cada tipo.
2. **Ejecuta `npm test`**: los tests de contenido detectan mapas rotos, ids repetidos,
   salidas sin destino, misiones que apuntan a PNJ u objetos inexistentes y saltos en
   la progresión.
3. **Si cambias la forma de la partida guardada**, sube `CURRENT_SAVE_VERSION` y añade una
   migración (ver «Guardado y actualizaciones»).
4. **Prueba en el navegador** (`npm run dev`; en desarrollo `window.__game` y
   `window.__app` permiten saltar a una zona o dar XP desde la consola) y haz push: la web
   y el APK se actualizan solos.

Ideas pendientes para próximas versiones:

- **Mapa del mundo** con viaje rápido entre pueblos visitados.
- **Más ciudades y regiones** (montañas, pantano, desierto) con sus mazmorras.
- **Artesanía**: usar los materiales (mineral, seda, pieles, gemas) en el herrero y el
  alquimista.
- **Durabilidad** y reparación de equipo (opcional según el diseño original).
- **Más habilidades** por clase a niveles 12-20 (los talentos de la v0.2 ya dan subclases).
- Fases B y C del plan v0.2 (ver «Estado»).
- Enemigos que se muevan en grupo, emboscadas y PNJ con rutinas.
- Logros y estadísticas más detalladas.

## Publicar una versión nueva

1. Sube `version` en `package.json` (aparece en el menú principal y en el APK).
2. Añade una entrada arriba del todo en `CHANGELOG.md`.
3. Commit + push → GitHub Actions genera el APK.

---

## Decisiones de diseño

**v0.2, Fase A (identidad del personaje):**

- **Un talento por nivel**, elegido entre 3 de ramas distintas (con la curva actual hay
  pocas subidas, así que se ofrece en todos los niveles). Si no quieres decidir aún, queda
  pendiente en la Ficha. Las partidas antiguas reciben un talento pendiente por nivel.
- **Las tiradas de diálogo se ven siempre** con su CD y tu probabilidad, como en Baldur's
  Gate 3: decidir arriesgarse es parte del juego. Un 20 natural es «éxito crítico» y un 1,
  «desastre» (algunas conversaciones tienen ramas propias para ellos).
- **Un solo compañero a la vez** (Sira, arquera, en La Jarra Roja; Brann, mercenario, en El
  Faro). Al reclutar a otro, el anterior vuelve a su sitio. Se puede hablar con él tocándolo.
- **El compañero no muere**: cae a 0 PV y se levanta al terminar el combate con un 30 % de
  vida (más cómodo en móvil que tener que volver a la posada).
- **Compensación de dificultad**: con compañero, cada enemigo da un 85 % de la XP.
- **Consecuencias en datos**: descuentos permanentes por tienda, actitud de los PNJ y
  aprobación de los compañeros se guardan como números en `flags`/`party`.
- Dilemas: el alcalde Ortun y su trato con los goblins, el desertor Hal junto al puente,
  el cultista encadenado de Puerto Ceniza y el relicario robado que vende Fabio. Otros PNJ
  comentan lo que decidiste.

**v0.1:**

- **WebGL2 puro + DOM en lugar de Phaser (desde v0.11 todo es 3D).** El mapa se dibuja por chunks con instancing; los menús y el HUD
  son HTML/CSS (hojas inferiores deslizables, cristal y pergamino): textos grandes, accesibles y fáciles de maquetar. Sin motor de terceros.
- **Todo es por turnos, estilo roguelike.** Cada paso o acción del jugador consume
  un turno; en el Hito 3 los enemigos actuarán después de cada turno del jugador,
  de modo que el combate ocurre en el mismo mapa sin cambiar de pantalla.
- **Movimiento en 8 direcciones** sin cortar esquinas, con A*.
- **Contenido en TypeScript (o JSON).** Los `.ts` con `satisfies Tipo` dan
  autocompletado y errores en el editor; los `.json` también se aceptan.
- **Mapas fijos en ASCII** (fáciles de editar a mano) y mazmorras procedurales con
  semilla (Hito 6).
- **Pixel art generado por código** (16×16, escala entera): sin assets con copyright
  y con varias variantes por tile para que el suelo no se vea repetido.
- **Proyecto Android generado en CI** con un keystore de depuración fijo, para que
  las actualizaciones del APK se instalen encima sin perder la partida.
- **Nombres de la versión:** cada hito subió el parche (0.0.1 … 0.0.6) y el Hito 7
  completo es la **v0.1.0**.
- La interfaz deja libre el centro: la cámara centra al héroe en el hueco entre el
  HUD superior y la barra de botones inferior.
- **Mundo del Hito 5**: Aldea de Brumaroja (alcalde, capilla, herrería, tienda y
  taberna-posada), Bosque Sombrío al norte, Paso Gris al sur y la ciudad de Puerto
  Ceniza (gremio, templo, Forja del Ancla, alquimista, posada y mercado). Para no repetir
  lugares, la aldea tiene taberna-posada y capilla, y el gremio y el alquimista están en
  la ciudad.
- Los PNJ están quietos en su sitio (más fácil encontrarlos en móvil).
- El stock de las tiendas y el estado de las misiones se guardan en la partida
  (guardado v4). El botín del suelo no se guarda.
- **Mazmorras (Hito 6)**: Cueva de los Colmillos (nivel 2-3, 2 pisos, jefe Gruñaz),
  Galerías de Seda (nivel 5-7, 3 pisos, jefa Mórgala) y Cripta de Velkar (nivel 8-10,
  3 pisos, jefe Velkar). La cripta está sellada con la bandera `cripta_abierta`, que
  pondrá la historia del Hito 7. Se añadieron 3 enemigos para los pisos profundos
  (araña cazadora, caballero esqueleto y espectro).
- Los enemigos, el botín del suelo, las trampas detectadas y los golpes de pico a medias
  no se guardan; sí se guardan los cofres abiertos, las trampas usadas, las vetas
  agotadas y el progreso de cada mazmorra (guardado v5).
- La salida de la sala del jefe se abre con la bandera del jefe; al rejugar una mazmorra
  ya está abierta (comodidad).
- Equilibrio: limpiar una mazmorra a su nivel da ~1 nivel (hay un test que lo vigila).
- Ajustes: joystick, mano dominante (lado del joystick y los botones), velocidad,
  tamaño de interfaz, cuadrícula, vibración, sonido, música, efectos, ambiente y día/noche.
- **Historia (Hito 7)**: 7 capítulos. Las misiones no bloquean por nivel (la
  descripción recomienda uno); el capítulo 5 pone la bandera `cripta_abierta` y el 7, la
  bandera `victoria`, que muestra la pantalla final con estadísticas (guardado v6). Tras
  el final se puede seguir jugando con el mismo personaje.
- **Equilibrio v0.1.0**: curva base 220 → 200 (exponente 1,6 sin tocar); más XP en los
  capítulos 4-7 (2000, 2500, 3000 y 500); jefes más justos: Gruñaz con un escolta menos
  y menos daño en cólera, Mórgala con menos vida y una tejedora en lugar de dos, y Velkar
  con 14d8+14 PV, CA 14, rayo 3d8 cada 2 turnos, menos invocaciones y menos curación (su
  guarida ya no tiene caballero esqueleto). Simulado con un bot: Velkar es muy difícil a
  nivel 8 y asumible a 9-10 con pociones.
- **Sonido**: efectos generados con WebAudio (golpe, crítico, fallo, herida, moneda,
  cofre, misión, nivel, muerte y victoria), sin archivos.
- **Música y ambiente (v0.12)**: todo generado por código con WebAudio (`src/audio`): `compose.ts`
  (puro: escalas, acordes, patrones; determinista por semilla, hora y intensidad), `engine.ts`
  (un temporizador de 150 ms programa un compás por adelantado; fundido cruzado al cambiar de
  zona; ambiente con viento/agua en bucle y sucesos sueltos: pájaros de día, grillos de noche,
  goteo, chasquidos de fuego) y `director.ts` (decide qué suena). Los datos están en
  `src/data/music` (`PROFILES`: una pieza por bioma/lugar —aldea, ciudad, puerto, campamento,
  ruinas, interior, cueva, cripta, sala de jefe— y tres de batalla; `musicIdFor` elige la de una
  zona; `stepSfxFor` los pasos según suelo). La batalla sube tempo y percusión según la vida
  restante; victoria y derrota tienen fanfarria breve. Efectos nuevos: clic de interfaz, compra,
  botín por rareza y pasos (hierba, piedra, arena, nieve, agua, madera). Ajustes: Sonido
  general, Música, Efectos y Ambiente (no cambia el guardado de partida). Se silencia al ir a
  segundo plano y arranca con el primer toque (autoplay móvil). Decisión: sin ficheros de audio.
  Para una pieza nueva, añade una entrada a `PROFILES` (y su id en `biome.music`).
- **Día y noche**: un día dura 600 turnos; de noche los exteriores se oscurecen con un
  tinte azul (se puede desactivar en Ajustes). Interiores y mazmorras no cambian.
- **Guía al objetivo**: la zona del siguiente paso se calcula con una búsqueda en el
  grafo de salidas (`src/game/quests/guide.ts`); dentro de una mazmorra la flecha verde
  baja hacia el jefe o sube hacia la salida.
- **APK**: pantalla de inicio oscura con el héroe (generada en `prepare-android.mjs`, sin
  plugins) y el botón Atrás cierra cualquier pantalla abierta o vuelve al menú principal.
- **v0.2.1**: el joystick no recibía toques porque el HUD deja pasar los toques al mapa
  (`pointer-events: none`); ahora el joystick los captura y va encima de la barra de
  habilidades. El **mapa grande** sustituye al antiguo «tocar el minimapa para ir»: se abre
  con un toque y desde él se elige el destino. La **guía GPS** se calcula a partir de la
  misión seguida (diario → «Seguir esta misión»; por defecto, la principal): primero la
  salida que acerca a la zona del objetivo y, dentro de ella, el PNJ, el enemigo más
  cercano del tipo pedido o la veta. Para «consigue X» busca vetas de ese mineral o
  enemigos cuya tabla de botín lo incluya; si no lo encuentra, guía a quien dio la misión.
  En mazmorras el mapa grande sólo muestra lo explorado (no se guarda: al recargar se
  vuelve a explorar).
- **Mascotas (v0.3)**: todas las criaturas, nombres y sprites son originales. Solo se lleva
  una a la vez, reutilizando el sistema de aliados del compañero (pueden ir compañero y
  mascota juntos). Las criaturas salvajes son enemigos normales con una marca `pet`, así
  que todo el combate se reutiliza. La captura se muestra con el d20 animado contra una
  CD equivalente a la probabilidad. La mascota no supera tu nivel + 2 (y en el establo, tu
  nivel). El entrenamiento del establo usa la hora real del dispositivo (`Date.now`) y se
  aplica al cargar la partida y al abrir el establo. Los **huevos** quedan pendientes.

## v0.13.0 — Gráficos: rendimiento, sombras, bloom, cuevas y día/noche

- **Rendimiento** (`cull.ts`, `quality.ts`, `renderer3d.ts`): contador opcional en Ajustes («Contador de fps»: fps, dibujos, triángulos, chunks, resolución, calidad, memoria; envuelve `drawArrays` sólo mientras está activo). Recorte por frustum por chunk (AABB contra 6 planos), LOD (`instVisible`: decorado diminuto a `decorDist`, objetos medianos a `instDist`, árboles siempre pero con malla `@lo` a más de la mitad), lista de chunks en caché mientras la cámara no se mueva > 2,5 casillas, pool de luces y búferes de uniformes reutilizados. `AdaptiveQuality`: ventanas de 90 fotogramas; < 44 fps dos ventanas seguidas (o < 30 una) → baja resolución dinámica (−12,5 % hasta 75 %) y luego de nivel; ≥ 57 fps durante 4 ventanas (×2 por cada bajada reciente, hasta ×8) → sube. El nivel elegido en Ajustes es el tope.
- **Sombras** (`shadow.ts`): sólo calidad Alta y al aire libre. Mapa de profundidad 1536² (DEPTH_COMPONENT24 con comparación), ortográfico centrado en el jugador (±13–22 casillas según el zoom) y ajustado a texeles; se dibujan terreno, instancias y criaturas cercanos con `polygonOffset`. En `WORLD_FS`, `shadowAt` hace 5 toques PCF y atenúa el sol (y algo el ambiente); la fuerza baja de noche (luna). Sin mapa de sombras: `blobMatrix` alarga y desplaza la sombra blanda según la luz y la altura de la criatura.
- **Bloom** (Alta + ajuste «Resplandor»): FBO multimuestreado → resolve → `BRIGHT_FS` (umbral 0,9 de día, 0,72 en cuevas) a 1/2 → 2×(H+V) `BLUR_FS` a 1/4 → `COMPOSE_FS` (screen + viñeta).
- **Cuevas/mazmorras** (`terrain.ts`): `Geo.isRock/rockAmt/rockH` (campo de roca interpolado con ondulación por ruido determinista) y `rockSkin` (piel 4×4 por casilla bajo y sobre los muros `caveWall` y los de zonas `dungeon`). `caveFloor` ondula. Instancias nuevas `stalag`, `stalag2`, `stalac`, `brazier`; luces con tipo (`fire` parpadea con `flicker`, `crystal` pulsa, `window` sólo de noche). Bruma baja con partículas `bruma`.
- **Día y noche** (`daycycle.ts`, `style.ts`): `dayClock(turno)` → elevación del sol, `warm` (amanecer/ocaso), `night`, dirección del sol y la luna, ventanas, luciérnagas. `envFor(..., clock)` colorea cielo/niebla/ambiente y usa como luz principal el sol o la luna. El cielo dibuja resplandor cálido, estrellas con brillo, nubes que oscurecen de noche y luna. Shaders: las ventanas (`aSway = 3`) se encienden con `uWin`. La batalla (`Battle3D`) recibe el reloj del mapa (en batalla la luna se coloca delante de la cámara con `uBias`).

## v0.14.0 — Casas con interior, escoltas, eventos al viajar y batalla

Decisiones (sin preguntar, como pide el proyecto):
- **Interiores** (`src/game/world/procgen/interiors.ts`): `generateInterior({seed, id, role, level, town, ...})` es pura y determinista; coloca muebles por oficio (`HouseRole` en `data/worldgen/casas.ts`: tienda, posada, herrero, alquimista, armero, templo, gremio, magos, negro, casa), garantiza por BFS que el residente y los cofres son alcanzables y que queda libre la fila de la puerta. `generate.ts` sustituye la casilla `puerta` por un carácter de salida extra (`DOOR_CHARS` = α-ο en `world/zone.ts`; `EXIT_RE` sustituye a `[1-9]`) y registra la zona `w_x_y.hN` (`parseZoneId` devuelve `house`). Los PNJ de servicio pasan a estar dentro (`w_x_y:tienda`…); el alcalde y los aldeanos siguen fuera. El primer `vecino` (casa corriente) reparte las misiones pares (`assignQuests`). Zonas `kind: 'interior'` con `generated` (música `interior`, batalla `interior`).
- **Techo y luz**: `renderer3d.drawCeiling` (programa `blob` con `uTint`) dibuja un plano a 2,3 u. que se desvanece (`roofA`) al entrar; `ZoneStyle.cozy` da fondo y ambiente cálidos; `app.zoneFade` hace el fundido de zona (`.zone-fade`).
- **Escolta**: `QuestObjective {type:'escort', zone, name, look}`; `state.escort` (save v12) con PV propios; `Game.escort` (PetUnit que sigue con `follow`), `startEscort/escortArrive/escortFailed`; `Battle` añade el combatiente `escort` (no actúa, peso de objetivo 2; `BattleResult.escortDied`). Fallida = `QuestProgress.failed`. La generada de misiones (`makeQuests`, tipo `escort`) cobra en `${destino}:alcalde`; el evento del viajero usa `createEscortQuest` (registrada en `gen.quests`, se guarda).
- **Eventos al viajar** (`data/events/*.ts`, `TravelEventDef`): `Game.travelDialog` (17 % al llegar a una zona salvaje generada, rng por semilla+zona+turno) → `instantiateEvent` escala CD (+½ nivel) y `perLevel` → se abre como diálogo de PNJ temporal (`evt:<id>`). Los eventos pasivos de v0.10 (bolsa, manantial, hierbas, emboscada) siguen.
- **Batalla**: `anim.ts` (`AnimVariant` por familia en reposo/ataque/muerte; estados `enter` y `phase` para jefes), `battleScene` pasa `variant` y dispara `enter`/`phase`; `game/battle/info.ts` (`unitInfo`) + pulsación larga (450 ms) o ⓘ para la ficha.
- Añadir un evento: crea un archivo en `src/data/events/` con una lista de `TravelEventDef` (nodos como en los diálogos de PNJ; efectos `perLevel`, `hurt`, `restore`, `ambush`, `treasure`, `escort`). Añadir una casa/oficio: ampliar `HOUSE_KINDS` y el `switch` de `generateInterior`.

### Movimiento y HUD (v0.15.0)
- **Movimiento fluido** (`src/engine/motion.ts`, puro, con tests): cada paso sigue un perfil trapezoidal (arranque suave desde el reposo, velocidad constante al encadenar pasos con joystick o ruta, frenado suave al parar); el tiempo sobrante de un paso se arrastra al siguiente (sin parones) y la posición visual persigue a la lógica con amortiguación exponencial, lo que redondea las esquinas de las rutas. Giro del modelo, cámara y animación de caminar usan suavizado independiente de los fps y la cadencia sigue la velocidad real. Ajustes → **Velocidad de movimiento**: Lenta (defecto, 0,225 s/casilla ≈ 62 % de la antigua), Normal (0,17) o Rápida (0,12). Decisión: quien tenía guardado «Normal» conserva ese valor (ahora algo más lento que antes).
- **HUD**: retrato circular con insignia de nivel, barras con brillo y borde fino, estela al perder, destello al ganar y pulso rojo con ≤30 % de vida; minimapa enmarcado con «N»; barra inferior con iconos SVG (`ui/icons.ts`), ondas táctiles globales (`installRipple`), joystick con marcas y estado activo; márgenes seguros laterales y modo compacto en pantallas bajas.

## v0.15.1 — Conversaciones, misiones con giro, mascotas y poderes

Decisiones (sin preguntar al usuario):
- **8 clases** existen hoy (no 12): se ampliaron esas 8 (5 habilidades nuevas c/u, hasta nivel 20).
- **Memoria de diálogo** en `state.flags` (`charla:<npc>`, `charla_t:<npc>`): no cambia el formato de guardado (sigue v12). Las misiones guardan `ending` opcional en su progreso.
- **Cadenas de misiones** = varias `QuestDef` unidas por `requires` y `chain {id,title,step,of}`; el contacto es el alcalde de otro asentamiento real (`ctx.ensure`). Un asentamiento cuenta una cadena como un hueco de misión.
- **Variantes raras (shiny)**: `PetInstance.shiny` y `EnemyDef.pet.shiny` opcionales; el color se calcula girando el tono (`Pets.shinyColor`), sin ficheros.
- **Evolución 3D**: transformación CSS 3D sobre los retratos 3D (`.evo3d` en `ui/v015.css`); los estilos nuevos van en `src/ui/v015.css` (importado por los módulos de UI) para no tocar `styles.css`.
- **Armas con efecto**: `weapon.onHit {dice,type,status}` (sólo el jugador). **Combos**: `SkillEffect.combo`.
- Añadir una habilidad = una entrada en `skills` de la clase; un arma con efecto = `weapon.onHit` en `data/items/poderes.ts`; una plantilla de misión = `data/worldgen/misiones.ts`; un saludo = `data/worldgen/dialogos.ts`.

## v0.16.0 — Batalla limpia, etiquetas y criaturas distintas

Decisiones (sin preguntar al usuario):
- **Escenario de batalla propio**: `Geo(grid, battle=true)` y `buildChunk(..., {battle:true})` dan suelo plano, ruido suave y detalles pequeños; las instancias de fuego (`torch/brazier/campfire/lamp/streetlamp/hearth/altar`) se descartan y sólo se conservan luces `crystal` atenuadas. Los biomas exteriores usan `kind:'town'` (antes `'dungeon'`, que añadía braseros y roca). Luces: contraluces fríos + relleno (`addStageLights`) y `battleEnv` (cuevas frías sin caer a negro).
- **Zona de combate** x∈[5,31), y≥8 sin objetos (test lo garantiza). Variante de suelo por `generated.biome` (nieve, desierto, pantano, costa).
- **Etiquetas**: canvas 2D sobre el 3D (nunca ocultas por la escena), `separateLabels` puro. Se muestran también para aliados.
- **Formas de criatura**: `look.traits` se rellena al cargar el registro (`applyPetTraits`) salvo que la especie lo defina; `beastRig` añade piezas (cuernos, lomo, cola, alas, armadura, aura) y proporciones (`sx/sy/sz`) al rig base. Para ajustar una especie concreta, escribe `look.traits` completo en su ficha.
- **Retratos**: encuadre por tamaño real del modelo (`studio.extent`), así alas o astas no se recortan.
- Dev: `__dev.gallery(ids, shiny)` muestra una rejilla de retratos de especies.


## v0.18.0 — Mapas de pergamino y viaje rápido

Decisiones (sin preguntar al usuario):
- **Render de mapas en canvas 2D** (no WebGL aparte): `ZoneCarto` pinta una vez por zona un lienzo de 12-24 px/casilla (según tamaño) con estilo de cartografía; el mapa grande y el minimapa lo reutilizan (`drawImage` de una ventana). La niebla es una capa aparte que solo se repinta al cambiar `Game.fogVersion`. Cero coste por frame salvo copiar y dibujar insignias.
- **Capas** (`MAP_LAYERS`): gente, tiendas, cofres, minerales, misiones, salidas, peligro, mascotas; el filtro se guarda en `localStorage` (`ecos.maplayers`). Una tienda se detecta por la acción `shop` del diálogo del PNJ. Los enemigos solo se muestran si están a la vista o alerta (no se regalan).
- **Viaje rápido**: solo entre zonas *exteriores visitadas* unidas por una cadena de zonas visitadas contiguas (`fastTravelRoute`, BFS). Coste por tramo: `TURNS_PER_STEP=25` turnos (1 h) y `GOLD_PER_STEP=2`; entre asentamientos (`waypoint`) gratis y mitad de tiempo. Subzonas y casas cuentan como su zona exterior (la cueva/mazmorra se alcanza por su entrada). No hay cambio de formato de guardado (se usa `visitedZones`).
- Núcleo fijo: las zonas fijas contiguas de la rejilla (bosque, aldea, paso, puerto) se enlazan en `neighborsOf` porque `plannedNeighbors` solo conoce las generadas.
- Minimapa: radio 11 casillas; opcional `minimapRot` (gira con la cámara con `rotate(yaw)`).
- Archivos: `src/gfx/{carto,atlas,mapIcons,mapFrame}.ts`, `src/ui/{zoneMap,worldMap,mapView,minimap}.ts`, `src/game/world/fastTravel.ts`. `gfx/mapImage.ts` queda sin uso.
- Pendiente: puntos de viaje con santuarios propios dentro de las aldeas (hoy son las propias poblaciones), mostrar la hora de llegada en la ficha, viaje desde la ficha de un lugar con cueva a la entrada exacta de la cueva.

## v0.19.0 — Equipo de mascotas, heridas y marcador de turnos

Decisiones (sin preguntar):
- **Equipo**: `PetsState.team` (máx. `PET_TEAM_MAX = 3`) sustituye a `active`; `stable` pasa a ser la granja (60). Migración save v13: la activa pasa a ser la primera del equipo y el resto sigue en la granja. Pantalla de Mascotas: tarjetas del equipo (nivel, PV, estado, ▲▼ para ordenar, «A la granja»), ficha de la seleccionada, curar y panel de la granja con «Al equipo» / «Cambiar por…» (cómodo desde cualquier sitio, sin ir al establo).
- **Excedente**: ganar una mascota con el equipo lleno la manda a la granja con el aviso «Tu equipo está completo: X se queda en la granja de Tobías» (vínculo en batalla, huevos, eventos, recompensas). Sigue entrenando allí.
- **Batalla**: cada mascota en pie es un combatiente (`pet:<uid>`) con su iniciativa, IA, órdenes (pestañas por mascota en 🐾 Mascota), pasivos y «Inseparable» propios; «Vigía» suma el mejor del equipo. XP: `splitPetXp` — las que luchan reciben la XP completa (según su nivel y los enemigos que cayeron con ellas en pie); las del equipo que no lucharon (heridas) la mitad.
- **Heridas**: 0 PV = herida (💤): no combate, no cuenta como aliada y no se recupera sola; nunca muere. Se cura al instante con la posada, el cuidador (gratis, `PET_CARE_PRICE`), un objeto de revivir o «Plegaria de vida».
- **Curar**: pociones, vendajes y hierbas (`use.heal`) sobre mascotas desde Mascotas → «Curar con objeto» y en batalla (se elige aliado); habilidades de curación de la clase («Con habilidad»; fuera de batalla), incluida la nueva **Plegaria de vida** del Clérigo (`heal.revive`); objetos nuevos `vendaje_criatura`, `hierba_sanadora`, `ceniza_vital` (25 %) y `pluma_fenix` (60 %, `use.petRevive`). Regeneración al caminar: 1 PV cada 4 pasos. El establo vende los cuidados.
- **Mapa**: por indicación posterior, NO siguen las 3. Ajuste «Mascotas que me siguen en el mapa» (Ninguna / 1 / Todas; por defecto 1 = la primera del equipo; en Ajustes y en la pantalla de Mascotas). Las que se ven te siguen en fila (cada una detrás de la anterior), sin bloquear el paso (se cambian de sitio contigo). En batalla participan todas las del equipo con PV > 0, se vean o no.
- **Marcador de turnos**: `battle/turnbar.ts` (`turnBarPlan`) + `Battle.timeline()`: solo la ronda actual (sin repetir) + separador + 2 de la siguiente atenuados; icono actual más grande y dorado, desplazamiento suave (los que actúan salen por la izquierda), borde por bando (aliado azul, enemigo rojo, mascota verde), nivel pequeño, difuminado a la derecha; tocar un icono abre su ficha ⓘ.
- Tests: `tests/v019.test.ts`.

## v0.20.0 — Sigilo, percepción y emboscadas

Decisiones (sin preguntar):
- **Lógica pura** en `src/game/stealth.ts` (`perceive`, `ambushCheck`, `resolveAmbush`, `partySurprised`, `exposure`, `threatOf`). Estados en `Enemy.alert` (`dormido`/`patrulla`/`alerta`/`persecucion`; `alerted` antiguo = persecución) y `Enemy.dir` (mirada); ~26 % de los no-jefes nacen dormidos (hash de la casilla, sin tocar el RNG).
- **Detección por turno**: vista (cono ±70°, alcance `sight` reducido por oscuridad y por ir agachado, línea de visión) u oído (radio 2; +2 correr, +2 armadura pesada, ½ agachado, −1 quieto). Tirada d20 + Destreza + competencia (+3 agachado) contra 10 + nivel/3 (+1 si ve lejos; −5 dormido; +3 en alerta; +3 a ≤2 casillas). Ventaja para pícaro/explorador/druida y en oscuridad ≥ 0,6; desventaja con coraza (`maxDex ≤ 2`). Vista = batalla; oído = «alerta» (se acerca 5 turnos) o despierta al dormido.
- **Emboscada**: `Game.startEncounter(e, 'player')` (toque adyacente, empujar el joystick, ruta hasta él, botón «Emboscar» ≤1,5 casillas o ≤6 con arma a distancia y línea de visión). Cada enemigo del grupo tira por separado; el objetivo que te nota avisa a los despiertos (los dormidos siguen sorprendidos). `BattleOptions.surprise` → `Combatant.surprised`: pierde su primera acción, en ronda 1 el bando que sorprende va primero, ataques contra él con ventaja, ×1,5 de daño (`SURPRISE_DMG`, en `Battle.damage`), crítico −1 y `sneakDice` (⌈nivel/2⌉d6) del pícaro. Simétrico: `partySurprised` (enemigo no visible para ti y su Sigilo ≥ tu Percepción pasiva 10 + nivel/3, +3 explorador) → «¡Te sorprenden!».
- **Vista**: halo en `renderer3d.drawSignals` (sprites), icono de estado en las etiquetas, cono opcional `showVision`, mirada adelantada de la cámara (2,4 casillas; 1 en interiores), ficha rápida `HUD.showEnemy` (primer toque inspecciona, segundo camina/dispara). Tests: `tests/v020.test.ts`.
- Pendiente: persecución real por el mapa y que los grupos se alerten entre sí a distancia, sonido de alerta.

## v0.21.0 — Lanzar desde el mapa y rango visible

Decisiones (sin preguntar):
- **Lógica pura** en `src/game/ranged.ts`: `mapActions` (ataque a distancia si `weapon.range > 1`, habilidades con efecto `attack`/`spell`, objetos con `use.damage`), `skillReach` (`range ≤ 1` → 1,5; tope 8 casillas; arrojadizos 5), `reachTargets` (**radio euclídeo** —un círculo, no el cuadrado de Chebyshev—, enemigo visto, línea de visión salvo pegado), `elementOf` + `ELEMENT_COLOR`, `actionBlocked`.
- **Game**: `mapActions/actionTargets/startAim/cancelAim/castFromMap/rangeView/rangeVis/setPreview`; `aim` (acción + objetivo) y `preview` (anillo por defecto con el desplegable abierto: el arma a distancia o, si no hay, la habilidad que más llega). En modo apuntar el toque a un enemigo a tiro lo marca (segundo toque = lanzar); moverse lo cancela. `startEncounter(e,'player',opener,element)` lanza un proyectil `bolt` en el mapa (0,45 s) y `pendingBattle.opener` pasa a `BattleOptions.opener`.
- **Apertura** (`Battle.runOpener`, en el primer `step()` para que la escena la anime tras la entrada): usa `useSkill/attack/useItem` reales (maná/FE, tirada, recarga una vez) pero **sin gastar tu turno**: tras ella viene la ronda 1 normal (con sorpresa, la ronda de sorpresa simétrica). Decisión: con el enemigo ya en persecución no hay sorpresa pero la acción inicial sigue siendo gratis; el área golpea a todo el grupo (los que están a ≤3 casillas del objetivo). Si falla (sin recurso) avisa y la batalla sigue normal.
- **Rango 3D**: `gfx/world3d/rangefx.ts` (malla polar 96×16 pegada al relieve, con visibilidad por vértice calculada sólo al cambiar de casilla/zona/alcance; shader propio con relleno radial, borde fino de ancho constante en casillas, muescas, anillo discontinuo y 14 motas, mezcla aditiva y desvanecido por distancia). Marcadores de objetivo en `renderer3d.drawSignals` (anillo y rombo flotante; los de fuera, halo al 30 %). Ajuste `showRange` (el modo apuntar siempre marca los objetivos).
- UI: barra `.aim-bar` (`ui/v021.css`), entradas del desplegable con color de elemento y motivo «sin objetivo». Tests: `tests/v021.test.ts`.
- Pendiente: objetos arrojadizos con alcance propio por objeto, apuntar con vista previa del radio del área, ataques a distancia de mascotas desde el mapa.

## v0.21.1 — Captura de bestias cinematográfica

Decisiones (sin preguntar):
- **Separación**: `src/game/pets/capture.ts` (puro) resuelve el intento (`rollCapture` con RNG, `attemptCapture` aplica a equipo/granja) y calcula las **sacudidas** (`shakesFor`: fallo = 1-3 según `probabilidad/tirada`; éxito = 2 si p ≥ 0,6, si no 3). `Battle.bind` emite el evento `capture` (en lugar de `attack`+`death`) y la escena lo reproduce.
- **Escena**: `src/ui/captureScene.ts` (`CaptureDirector`: guion por fases, ficha DOM, salto con un toque) y `src/gfx/world3d/capture3d.ts` (puro: estilos por clase/tipo/rareza, línea de tiempo, trayectorias, espiral de absorción, mallas de la runa y esquirlas). `Battle3D` admite en `Frame` piezas sueltas (`props`), luces dinámicas, `sceneDim` (oscurece escenario y deja a los protagonistas), giro/desplazamiento/empuje de cámara y `UnitDraw.dim`. `BattleScene.playCapture` sólo engancha el director (campos `aura`/`dissolveCol` por unidad y etiquetas ocultas durante la secuencia).
- **Ajuste** `captureAnim` (completa/corta/sin) y calidad Baja = versión reducida. Sonidos nuevos `cap_*` (lanzamiento, absorción, tic con tono creciente, rotura, jingle normal y de rara).
- La ficha usa `speciesPortrait` y mueve la mascota con `depositPet`/`withdrawPet`; se sincroniza `result.boundTeamPet` para que el mapa muestre o no a la mascota.
- Pendiente: usar la Runa de vínculo desde el mapa con esta misma cinemática, variantes de runa por objeto (runas mejores).

## v0.22.1 — Señalar criaturas vinculables

Decisiones (sin preguntar): vinculable = la regla real de `Battle.bind` (`def.pet`); el resto da un motivo por familia/jefe (`whyNot`). `captureInfo` (pura, `game/pets/captureInfo.ts`) usa `Pets.captureChance`. «Nueva/Ya la tienes» sale de `pets.caught` + equipo + granja (sin migración). Mapa: `Renderer3D.drawBond` con sprites instanciados (sin mallas nuevas). Batalla: anillo de probabilidad en la etiqueta y resalte de la runa en el menú Objeto (`bindCell`). Ajuste `showBindable`. La Runa «mejora la probabilidad» no existe aún en las reglas, por eso el consejo no la menciona.

Vincular desde el mapa (decisiones): la runa se lanza como **apertura** de la batalla (reutiliza `runOpener`, aim y cinemática de v0.21); `Game.castFromMap` anota `Enemy.bindAlert` (dormida / sin notarte) antes de iniciar. `captureOdds` (pura, `pets/capture.ts`) = base por PV y rareza + modificadores aditivos; `use.bindBonus` permite runas mejores (hoy todas 0). La runa se consume siempre (éxito o fallo). Un grupo cercano (≤3 casillas) también entra en la batalla si falla o si hay otros enemigos. Sin crítico especial en el fallo. Pendiente: usar la runa desde la Mochila y runas mejores en tiendas.

## v0.23.0 — Turno manual de las mascotas

Decisiones (sin preguntar): por defecto (ajuste `petControl` = manual) la mascota del equipo en pie pide orden: `beginTurn` pone `awaiting` en su combatiente y `Battle.petAct(uid, acción)` ejecuta Atacar/Movimiento/Objeto/Defender/Retirada/Auto (una acción por turno; el PJ no puede actuar en ese turno). En el motor `petControl` vale `auto` por defecto (tests y batallas sin interfaz no esperan); `Game.petControl` lo toma del ajuste. Atacar = «ataque natural» 1d4 + ATQ/3 del tipo de la especie. Retirada = `dead+withdrawn` sin tocar PV (evento `withdraw`, la escena la disuelve en motas del color del tipo); la mascota no cobra XP por kills posteriores, sí la parte de reserva. Objetos: sólo curar/purificar/mejorar (no bombas ni runas, ni restaurar recursos del PJ). Los apoyos de mascota pueden dirigirse a cualquier aliado (antes sólo al PJ). Recomendado = `petChoose(peek)` (IA sin consumir azar; las probabilidades se redondean a 0,5). «Auto» por mascota o «Todas» dura el resto del combate. UI: `.b-petbar` (v023.css) sustituye al panel del grupo mientras la mascota actúa, que reaparece al elegir aliado. Pendiente: compañero controlable, y órdenes múltiples por turno.

## v0.24.0 — Colisiones con sentido y zonas de tamaño variable

Decisiones (sin preguntar): el movimiento sigue siendo por casillas (el motor, la niebla, el sigilo y las batallas lo asumen), así que «la colisión sigue la silueta» se resuelve así: cada obstáculo ocupa una sola casilla y lo bajo (`arbusto`, `guijarros`, `matorral`, `tronco`, hierba, flores) es transitable; los árboles se colocan con un límite de vecinas y de hileras (sin muros), las montañas son macizos por cuantil de ruido y el relieve nunca bloquea (no hay «bloqueo por altura»). Las zonas fijas ASCII no se tocan (sólo se comprueba su conectividad en tests). `roca` (peñasco) y `pena` siguen bloqueando porque las zonas fijas las usan de muro.

Conectividad: `layout.ensureConnected/openPockets` (Dijkstra con coste; talar blando 4, puente 9) corrigen cada zona tras generarla; `canBlock` es la prueba local de que cerrar una casilla no parte el paso. Los tests (`v024`) recorren 5 semillas × ~140 celdas.

Tamaños: `data/worldgen/tamanos.ts` (clases con peso y rango de ancho y alto por tipo; límites 8..240) + `plan.zoneSizeAt` (el atlas lo conoce sin generar). Para ciudades de 200+ casillas se limita el edificio visitable a 15 (letras griegas) y el resto son fachadas. Cartografía: lienzo máximo ~2400 px. Guardado: no cambia de forma; si el sobre pasa de 120 kB se comprime con gzip (`Z1:`). Las mazmorras de historia (`DungeonDef`) conservan su tamaño (se regeneran por semilla y cambiarlas rompería partidas). Pendiente: chunks de terreno por streaming ya existen, falta medir fps en ciudades de 200×190 en un móvil real; variaciones de tamaño por piso en mazmorras de historia.

## v0.25.0 — Evolucionar es un momento especial

Decisiones (sin preguntar): toda evolución pasa por `Game.requestEvolution` (valida requisitos con el entorno —hora, bioma, lugar, equipo—, consume el objeto, cura un 30 %, +5 de vínculo, registra `pets.evolved`) y devuelve un `EvolveResult` que la ceremonia 3D (`evoScene.ts`) pinta; no hay camino de evolución automática, así que todo pasa por la ceremonia (si hubiera uno, bastaría llamar a `playEvolution`). La ceremonia usa un `EvoStage` WebGL2 propio (como los retratos, pero animado) con silueta de luz vía `uFlash`, anillos `runeRingMesh` de la captura y una hélice emisiva; las partículas son 2D proyectadas. «Sin» muestra directamente la ficha final; la calidad Baja usa la versión corta. No hay clima en el motor: sin condición de tormenta. Formas especiales: stage 3 con `special: true` en la rama (los tests aceptan stage igual en ese caso). El aviso «puede evolucionar» sólo abre la ficha solo tras subir de nivel; los cambios por hora/lugar avisan con un mensaje 🧬 y la marca en el HUD. `pets.evolved` es opcional (sin migración).

## v0.26.0 — HUD compacto, capturas claras, misiones de caza

Panel superior reducido (mascotas sólo como chip 🐾n; el estado está en Mascotas y en batalla). Captura: cinemática ≈2,5 s, cartel de resultado ≥1,5 s, probabilidad idéntica en ficha/etiqueta/tirada y más generosa con PV bajos (decisión: mínimos 70/52/38 % con PV ≤ 20 %). Misiones de matar/recoger sesgan el spawn (×4 zona, ×2 vecinas) y garantizan drops (40 % + pity a 3). Ayuda: «Vincular» explica el desglose.

## v0.25.1 — Mascotas más claras y bonitas

Decisiones (sin preguntar): se rehízo `ui/pets.ts` con estilos propios en `ui/v025.css` (prefijo `pv-`) para móvil vertical (320–430 px) sin desbordamiento horizontal. Pestañas Equipo · Granja · Evolución · Bestiario con iconos vectoriales. Equipo: 3 tarjetas grandes con retrato 3D en marco (degradado por elemento, borde por rareza, brillo si es shiny), PV/XP con número, vínculo en corazones, etiquetas (herida, puede evolucionar, en el mapa) y acciones rotuladas (subir/bajar redondos, Curar/Revivir principal, A la granja); hueco vacío punteado con «Traer de la granja»; «Mascotas que me siguen en el mapa» como segmentado a ancho completo. Ficha: retrato grande, mote editable con lápiz, insignias, barras PV/XP/Vínculo/Evolución, estadísticas en rejilla, movimientos como tarjetas con elemento, pasiva y acciones en 2 columnas. Granja en rejilla de 2 con mensaje de Tobías. Sin cambio de guardado ni de funcionalidad. No se añadió arrastrar para reordenar (opcional). Lógica pura testeable en `game/pets/cardView.ts`.

## v0.27.1 — Atajo de mascotas

Decisiones (sin preguntar): botón circular en la columna de zoom (derecha, bajo el minimapa) en vez de hueco en el dock (ya lleno) o chip pequeño; `game/pets/dock.ts` (`petDock`, puro) da contadores/alertas; `ui/petDock.ts` + `ui/v0271.css` (panel anclado sobre la barra inferior, 3 tarjetas, no toca el centro). Curar usa el primer objeto válido de la mochila; Evolucionar/Novedad abren la pantalla Mascotas en la pestaña/ficha correspondiente (`petScreen(..., {tab, uid})`). Ajuste `petDock`. Sin cambio de guardado.

## v0.30.0 — Ranuras, usos y descansos

Decisiones (sin preguntar):
- El maná/vigor/fe desaparece como recurso de habilidades: tres tipos de coste por habilidad (`tier`): **básica** (gratis, ∞), **ranura** (1.º–5.º; subir la ranura da +15 % por nivel) y **usos** por descanso corto/largo. Los lanzadores completos usan la tabla 5e simplificada (`FULL_SLOTS`), el explorador la mitad. Los trucos escalan con el nivel como en 5e.
- Los descansos largos son una vez por día de juego (600 turnos); el corto, dos entre noches. El corto no recupera ranuras salvo rasgos de clase (arcana del mago; una baja para clérigo/druida; bardo desde el nivel 5). El largo avanza el reloj hasta el amanecer (o 8 h si es de día).
- Los eventos nocturnos reutilizan el sistema de eventos al viajar (`rest` en `TravelEventDef`) y los bonos temporales (`boon`) duran un combate. La emboscada nocturna fuerza la sorpresa sobre ti salvo que la guardia (Percepción/Sigilo) lo evite.
- Los compañeros siguen con su ataque simple; las mascotas mantienen su sistema (heridas, cuidador).
- Versión 0.30.0 (0.29.0 ya la usó la rama de runas).



## Mapas (v0.31)

Los mapas del mundo y de la zona se abren **centrados** (`fitBounds`): todo lo descubierto, o la zona entera, con margen homogéneo; en zonas enormes se centra en el jugador con zoom legible y «Ver todo» aleja. Cada rótulo va **junto a su icono** (`placeLabels`, sin solapes ni recortes, 2 líneas o abreviado si hace falta) y cada lugar usa el icono de su tipo (`iconForKind`). Decisión: el encuadre inicial del mundo no amplía por encima de ×2,6 (×1,6 con 1–2 lugares) ni baja de ×0,5 para mantener legibilidad.

## Arte 3D (v0.32)
Decisiones (sin preguntar): el clima es una capa 2D sobre el GL (rayas/copos/relámpago en el overlay de mapa y batalla) más cambios de entorno (niebla, cielo, sol, viento); así cuesta casi nada en móvil y no toca shaders. `pickWeather` usa hash(zona, día) para que mapa y batalla coincidan; `getActiveWeather()` lo comparte. Dev: `__app.renderer.weatherForce = 'tormenta'`, `__dev.heroes()`. Las partículas escalan con la calidad (Baja 0,35; Media 0,7; Alta 1) y la viñeta no se dibuja en Baja. Pendiente de esta pasada (no hecha): charcos brillantes, olas con espuma, casas con más detalle, retratos con pose por clase, sombras de shadow map en batalla, desenfoque de fondo.

## Criaturas y «juice» (v0.33.1)
Decisiones: ojos con brillo en todas las criaturas; inercia/gestos como movimiento secundario puro (`secondaryMotion`); recompensas con estilo (`Fx.burst.style`: monedas con rebote, cofre, hojas, esquirlas, confeti de nivel, sello de misión); acabado común de iconos; CSS `ui/v033.css`. Pendiente: fondos de batalla, retratos por clase, ropa de PNJ por oficio, polvo de pasos.

## Táctil (v0.33.2)

Política única en `src/ui/touch.ts` (toque = <10 px sin scroll; pulsación larga se cancela al desplazar; hojas se cierran desde el asa o desde lo alto de la lista). Auditoría: `npx vite --port 5175` y `node scripts/touch-audit.mjs`. Decidido sin preguntar: quitar el desenfoque en móviles táctiles por rendimiento.

## Mundo por biomas (v0.34.2)

Decorado por bioma, agua con vida, interiores por oficio, ambiente de cuevas y sombras de contacto horneadas. Todo es visual y determinista (no cambia colisiones). Detalle en `CHANGELOG.md` y `CLAUDE.md`. Decisión: los muelles procedurales quedan pendientes; hoy sólo `puerto_ceniza` los tiene.

## Objetivos de misión garantizados (v0.35.0)

Auditoría de datos + garantía en motor + reaparición ágil (ver `CHANGELOG.md`). Decisiones sin preguntar: garantía de 4 objetivos vivos al entrar, reposición hasta 3, tick de 6 turnos, 25 turnos de ausencia = 1 grupo, base de área 1600 y tope de 24 enemigos; los jefes y criaturas vinculables no se inyectan; en objetivos `collect` se reservan ×1,5 bajas por la probabilidad de drop. Sin cambio de guardado (`world.left` es opcional).

## Batalla robusta frente a falta de memoria gráfica (v0.35.1)
Decisión: en vez de compartir un único contexto (reescritura grande), el mapa se **suspende** al abrir la batalla (libera FBOs de sombra/bloom/MSAA, niebla, chunks y reduce el canvas a 2×2) y se restaura de forma perezosa al cerrar; así nunca hay dos contextos pesados a la vez. La escena de batalla prueba una escalera de planes (`stagePlans`: pedida con topes → Baja sin AA → modo simple 2D sin WebGL) y nunca bloquea. Todo recurso GL se cuenta y se libera (`trackGl`, `gpuReport`, `__dev.gpu()`); `scripts/battle-leak.mjs` comprueba que 20 batallas no hacen crecer contextos ni recursos. Se autoguarda al empezar cada batalla.


## Cierres observables y modo seguro (v0.35.2)

Decisiones:
- Sin saber aún si el fallo del usuario es OOM, cierre del WebView, negro/congelado o bucle, se hizo todo observable: `game/diag/*` (puro: `phases` máquina de fases, `profile` decisión/caps, `log` anillo de 40 + informe, `budget` reparto por presupuesto/cronómetro/watchdog; `runtime.ts` conecta localStorage/Preferences/errores globales).
- La marca de fase se escribe antes de cada etapa (`diag.stage`), así el informe tras el cierre dice la última alcanzada. Cierre limpio = `pagehide/visibilitychange hidden/beforeunload/appStateChange/pause`; al volver al primer plano se vuelve a ensuciar (`resumed`).
- El modo seguro es una marca persistente (`ecos.diag.safe`) + ajustes efectivos (`effectiveSettings`), no cambia lo guardado por el jugador. «No» la borra.
- Durante la batalla `autosave` ignora todo salvo `pre-batalla`: el guardado principal es el punto de recuperación (no hace falta un segundo slot ni migración).
- `Battle3D` se construye con `WorkQueue` (5 ms/fotograma); `ready` + fundido negro; la batalla simple (2D) es un `StagePlan` más.
- Medición (Pixel 5, CPU x6, SwiftShader): antes, 5 tareas largas de 0,8–1,1 s al abrir batalla; ahora pasos de 40–170 ms (el más lento 70 ms). Queda una tarea nativa larga en el primer fotograma real (software GL, no atribuible a JS). Memoria en batalla ≈ 9 MB GL + retratos 0,3 MB (`__dev.gpu().mb`).
- Compartir usa `navigator.share` (sin plugin nativo nuevo para no tocar el proyecto Android); si no existe, sólo Copiar.
- No se limitó el nº de unidades dibujadas (alteraría la jugabilidad visible): el modo seguro usa 2D y menos partículas.

## Elegir objetivo y daño inmediato (v0.36.0)
- `game/mapcast.ts` (puro): `castEstimate` (daño min–máx con defensas), `areaMembers/areaTiles/actionRadius` (área geométrica), `cycleTarget`, `summarizeCast`. `Game.cycleAim/aimPreview/aimTargets`, `aim.picked`; barra `.aim-sel` en `ui/hud.ts` + `ui/v036.css`.
- Decisiones: el lanzamiento se resuelve con `Battle.castNow` (se crea la `Battle` real en el mapa, se resuelve la acción y esa misma `Battle` se reutiliza al empezar la escena: vida, estados, cooldowns y recursos ya aplicados). `BattleOptions.opener` sigue existiendo para tests pero `Game` ya no lo usa. Área en el mapa: radio 1 = enemigos a ≤2 casillas del elegido, radio ≥2 = todo el grupo (≤3). Victoria directa: `finishBattle` con la batalla ya terminada, evento `strikeWon` (ficha de botín) y +25 % XP si fue emboscada. `Enemy.hurtT` muestra la barra de PV unos segundos; regeneración lenta fuera de combate en `startPlayerTurn`.
- Dev: tocar durante la animación la salta.

## Progresión hasta el nivel 20, tablón del gremio y Acto II (v0.37.3)

Decisiones (sin preguntas): el tope de nivel sigue en **20**; al llegar a él el contenido sigue escalando por rango del gremio (S) y por los contratos, sin ampliar la curva. Si algún día sube el tope, `levelBand` y `GUILD_RANKS` son las únicas tablas a ampliar.
- **Auditoría** (`tests/v0371.test.ts`): imprime la matriz nivel × (zonas, enemigos, jefes, equipo, misiones) y falla si algún nivel 1-20 queda corto. Huecos hallados y rellenados: enemigos 11-20 (había 0) → 35 nuevos en `data/enemies/abismo.ts`; jefes >10 (0) → `jefes_abismo.ts` (Hueso Mayor 12, Heraldo 15, Titán Hueco 18, Nyx'Ahar 20); equipo 18-20 (3) → `items/equipo_abismo.ts`; misiones ≥7 (0 fijas) → Acto II + tablón; zonas generadas siempre «nivel±1» → anillo de dificultad.
- **Anillo de dificultad**: `levelBand(cx,cy)` (plan.ts): centro 1+2,4·d (d = distancia Chebyshev al origen), banda [c−5, c+4] limitada a 1..20. `zoneLevelFor` = nivel del jugador ±1 dentro de la banda. El atlas muestra «Recomendado Nv X–Y» (también en regiones sin explorar).
- **Tablón del gremio** (`game/guild/board.ts`, `data/worldgen/gremio.ts`): NPC «Tablón del gremio» en el gremio de Puerto Ceniza y en pueblos/ciudades generados. Cada tanda (300 turnos) genera 3-6 contratos deterministas: caza, recolección, escolta, rescate, investigación y cazarrecompensas (jefe de mazmorra). Apuntan a zonas reales cuya banda encaja con tu nivel. Reputación en `flags['gremio:rep']` (sin migración); rangos E-D-C-B-A-S con premio al ascender. Los contratos sin aceptar de tandas viejas se retiran; los aceptados siguen.
- **Acto II** (`data/quests/acto2.ts`, dungeons `grieta_abismo` y `corazon_abismo`): 5 misiones principales tras `victoria` (niveles 10-20), dos finales alternativos, entradas en Puerto Ceniza (salida 9) y Paso Gris (salida 6).
- Matriz de cobertura actual (zonas·enemigos·jefes·equipo·misiones): nv1 26·21·1·28·6, nv10 160·19·3·83·9, nv20 120·10·2·20·7.

## Batalla amplia y captura (v0.37.5)
- Decisiones: formaciones puras (`formation.ts`) con relajación en píxeles; la cámara se aleja con el nº de combatientes en vez de encoger los modelos; etiquetas compactas con >6; el resultado de captura/victoria se muestra como hoja y oculta el panel del grupo. Bug de PV (v0.36.1): enemigos abatidos con `castNow` reaparecían como vivos en la escena.
- Pendiente: probar fondos con más profundidad/iluminación y la captura desde el mapa (`mapCapture.ts`, sin tocar) en dispositivo real.
## Encuentros con sentido (v0.37.6)

`encounterPlan/planGroup(ctx, rng)` (puro) devuelve grupos con tipo, roles, afijos y nombre propio; `Game.spawnGroup` los materializa (campamento = hoguera/tiendas en `zone.tiles` + botín en el suelo; guarida/campamento → `Enemy.home`; patrulla → `Enemy.leader/groupId`). Decisiones: la caza de misión (`opts.hunt`) usa siempre la ruta clásica para no romper la garantía de objetivos; los afijos sólo cambian el `EnemyDef` (id intacto); sin élites antes del nivel 3; un único minijefe vivo por zona. No hecho: eventos de zona tipo carro asaltado/caravana/ritual (siguen los eventos al viajar existentes), huida al caer el líder y petición de refuerzos más allá de «el grupo entero acude», formaciones de apoyo en batalla (es la zona del otro agente).

## Mochilas y bolsas (v0.38.0)

Base de 30 huecos; la mochila equipada (ranura `mochila`) fija los huecos generales (36…200) y trae bolsillos por tipo; las bolsas (`bolsa1/2`) añaden huecos solo para runas, materiales, bombas o pociones. Decisiones: sin peso, el tipo de un objeto sale de `bagCatOf`; las mochilas son `kind: 'mochila'` en `data/items/mochilas.ts` con precio por `bagPrice`; para añadir una, copia una entrada y ponla en un `stock` de tienda o tabla de botín. Si el botín no cabe, queda en el suelo.
