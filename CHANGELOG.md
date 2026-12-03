# Registro de cambios

Formato: versión · fecha · cambios. La versión también aparece en el menú principal.

## v0.38.3 · 2026-12-03 — Pulido visual

- Batalla: nombres de combatientes más largos (columna ancha), menú menos apagado mientras espera.
- Mochila: «Sin mochila» sin texto cortado; solo se dibujan los huecos hasta completar la fila + una de reserva y se resume «+N huecos libres».

## v0.38.2 · 2026-12-02 — Compilación del APK más robusta

- El paso «Compilar APK» de GitHub Actions reintenta hasta 4 veces con espera creciente cuando Maven Central responde 429 o falla la red (antes un fallo puntual dejaba la Release sin publicar). Sin cambios en el juego.

## v0.38.1 · 2026-12-02 — Arreglo: el mapa y la batalla se rompían con el clima

- **Causa** (informe de Diagnóstico: «Failed to set the 'length' property on 'Array': Invalid array length»): si el reloj daba un paso de tiempo negativo o no finito (p. ej. al reanudar), la intensidad del clima 2D (`WeatherFx.level`) quedaba por debajo de 0 y el recuento de gotas era negativo. Eso lanzaba una excepción en cada fotograma, dejaba el mapa o la batalla sin dibujar y la app se reiniciaba al abrir el mapa.
- Corregido: `dt` saneado (≥ 0, finito, ≤ 0,25 s) en el clima, el renderer del mapa y la escena de batalla; intensidad y número de gotas acotados. Tests nuevos para todos los climas.

## v0.38.0 · 2026-12-02 — Mochilas, bolsas y scroll de tiendas

- **Más capacidad**: base 30 huecos (antes 24). Nuevos `maxStack`: pociones/elixires 20, comida 50, runas 30, materiales y minerales 99, ayudas de mascota 50.
- **Mochilas** (`data/items/mochilas.ts`, ranura `mochila`; precios por `bagPrice` en `economy/curve.ts`): Bolsa de tela 36, Mochila de viaje 45, reforzada 55, de explorador 70 (+4 materiales), de aventurero 85 (+4 pociones), de gremio 105 (+6 pociones, +4 runas, −5 % en tiendas), rúnica 135 (bolsillos de todo, −5 %) y Bolsa sin fondo 200 (+10 de cada tipo, −10 %).
- **Bolsas especializadas** (ranuras `bolsa1/bolsa2`): runas, hierbas/materiales, bombas y pociones (8 y 20 huecos) que solo admiten su tipo.
- Cambiar a una mochila menor se bloquea con aviso del exceso; botón «Soltar N y cambiar» deja en el suelo lo más barato (nunca misiones). Las viejas se venden.
- **Botín sin pérdidas**: lo que no cabe tras una batalla queda en el suelo con aviso (`BattleResult.left`, evento `bagFull`); el botón 🎒 muestra «!» al estar casi llena.
- **Disponibilidad**: tiendas fijas (ultramarinos, Fabio), generadas (`procgen/bagstock.ts`, por tipo de vendedor y nivel; las partidas antiguas lo reciben al cargar), cofres, jefes, ascensos del gremio y mercado negro.
- **UI Mochila**: barra de capacidad fija con alerta, tarjeta de mochila equipada («Mejorar» abre la tienda de mochilas de la zona), filtros Todo/Equipo/Consum./Mater./Runas/Misión, ordenar y «Apilar y ordenar». Tiendas: filtro «Mochilas» con ▲/▼ de huecos.
- **Scroll de tiendas y hojas**: un único desplazable por pantalla (`.shop-head` fija, `.shop-body`, `.shop-foot` con «Salir»), hijos de `.screen` sin encogerse (los filtros ya no se cortan) y el arrastre para cerrar la hoja respeta el desplazable real (`scrollerAt`).
- Tests `v038`. No hay peso ni acceso rápido en el cinturón (queda como idea).


## v0.37.7 · 2026-12-02 — La vida ya no se regenera sola

- **Sin regeneración pasiva:** el jugador ya no recupera PV caminando ni esperando, y las mascotas tampoco. La vida se queda como acabó la pelea hasta que te curas (pociones, hechizos de curación, descanso corto o largo, posada o templo).
- **Subir de nivel restaura TODA la vida** del jugador y de cada mascota (antes las mascotas solo ganaban la diferencia).
- Las mascotas a 0 siguen sin poder combatir pero **no mueren**: se curan con objetos, habilidades, descansos o con el cuidador.

## v0.37.6 · 2026-12-02 — Encuentros con sentido: grupos mixtos, campamentos, élites y minijefes

- **Tipos de encuentro** (`game/encounters/plan.ts`, datos en `data/encounters/afijos.ts`): grupo, patrulla (se mueven juntos tras su líder), campamento (hoguera, tiendas, botín y centinelas; el resto duerme), guarida de bestias con alfa, emboscada coordinada (al explorar; más con tormenta), horda, élite, minijefe errante con nombre propio y ronda nocturna (no-muertos de noche, humanos de día).
- **Roles**: frontal, distancia, apoyo y escaramuza; los grupos mezclan roles en lugar de «N iguales». Al ver al jugador, el grupo entero acude (hasta 8 casillas).
- **Élites** con afijo (Furioso, Blindado, Espectral, Venenoso): más vida/CA/daño, XP ×1,75 (minijefe ×3,2) y tablas de botín `elite`/`minijefe`. Mismo id de enemigo: las misiones de caza siguen contando y la garantía de objetivos no cambia.
- Dificultad adaptativa suave: herido (<50 % PV) no salen élites, minijefes, hordas ni emboscadas y hay menos grupos; sin élites antes del nivel 3.
- Mapa: etiqueta ⚠/☠ y mayor tamaño en élites y minijefes; la ficha rápida muestra categoría, afijo y tipo de encuentro.
- Tests `v0373`: miles de combinaciones bioma × nivel × hora × semilla (coherencia, tope de tamaño, variedad, hora, clima, herida, afijos) e integración en `Game.spawnGroup`.
## v0.37.5 · 2026-12-02 — Batalla amplia, captura más larga y hoja de resultado

- **Formaciones** (`game/battle/formation.ts`, pura): grupo en arco escalonado a la derecha (héroe al frente, compañero y mascotas detrás), enemigos por filas a la izquierda (grandes y jefes detrás), relajación con separación mínima = suma de radios + margen. Cámara más alta (inclinación 0,40) y más abierta según nº de combatientes (`crowdScale`).
- **Etiquetas**: con más de 6, solo el actor/objetivo muestra el nombre; el resto, nivel y barra (`compactLabels`).
- **Panel del grupo** en rejilla 2×2 (héroe a ancho completo): ~60 px menos de alto.
- **Captura**: Completa ≈5 s con 2 sacudidas (+1 s), Corta +1 s; el panel del grupo y el menú se atenúan mientras dura; ficha-hoja redondeada con retrato mayor y 3 botones en rejilla. **Victoria**: oculta las filas del grupo (sin solapes).
- Dev: `__dev.fight(..., party)` y `__dev.catchDemo`. Tests `v037`.

## v0.37.4 · 2026-12-02 — Tablón del gremio y Acto II

- **Tablón del gremio**: contratos de rango E-S (caza, recolección, escolta, rescate, investigación, cazarrecompensas) que se renuevan cada 300 turnos y escalan con tu nivel; reputación y ascensos con premio. En Puerto Ceniza y en los pueblos/ciudades generados.
- **Acto II «El Abismo nunca duerme del todo»**: 5 misiones principales (niveles 10-20) tras vencer a Velkar, con la Grieta del Abismo (bajo Puerto Ceniza), el Corazón del Abismo (Paso Gris), el Heraldo y el jefe final Nyx'Ahar; dos finales alternativos.
- Tests `v0372` (tablón: aceptar/entregar/renovar/rangos; Acto II completable) y columna de misiones en la matriz de cobertura.

## v0.37.3 · 2026-12-02 — Progresión hasta el nivel 20: enemigos, jefes, equipo y anillo de dificultad

- **Huecos hallados** (auditoría `tests/v0371.test.ts`): no había enemigos de nivel 11-20 (máx. 10), ningún jefe por encima de 10, equipo escaso en 18-20 y las zonas generadas eran siempre «tu nivel ±1» (el mapa lejano no ofrecía reto propio).
- **35 enemigos nuevos de nivel 8-20** (`data/enemies/abismo.ts`): 7 del Abismo (acólito, sombra, caballero, segador, engendro, vigía, devorador) y 4 por bioma (huargo/gigante de hielo/bruja/wyrm de escarcha, troll/ogro/quimera/gigante de la tormenta, corsario/kraken/banshee/hidra, gusano/sacerdote momia/esfinge/djinn, hidra/bruja/troll/devorador del cieno, ent/licántropo/dríada/guardián, capitán/ogro/caballero renegado/mago renegado) con resistencias, estados, hechizos de área y curación.
- **Jefes** (`jefes_abismo.ts`): Hueso Mayor (12), El Heraldo del Abismo (15), Titán Hueco (18, también jefe de mazmorras generadas) y Nyx'Ahar, Corazón del Abismo (20) con 2-3 fases; botín propio.
- **18 objetos de equipo nivel 12-20** (`items/equipo_abismo.ts`) y los biomas y subsuelo (cuevas/mazmorras generadas) incluyen ya enemigos hasta el 20.
- **Anillo de dificultad**: el nivel de una zona generada es el del jugador ±1 limitado a la banda de su distancia al origen (`levelBand`): cerca, suave; lejos, hasta el 20. El atlas muestra «Recomendado Nv X–Y» (también en regiones sin explorar).
- Tests `v0371`: matriz nivel×(zonas, enemigos, jefes, equipo) y cobertura por bioma/subsuelo.
## v0.36.1 · 2026-12-01 — Arreglo: enemigos abatidos en el mapa reaparecían con la barra vacía

- **Causa**: tras un golpe lanzado desde el mapa (`castNow`) la batalla se reutiliza con los enemigos muertos dentro; la escena los dibujaba como vivos (`dead:false`) con 0 PV, sin poder seleccionarlos y aun en la victoria. Ahora nacen retirados (desvanecidos) y fuera de la formación.
- PV siempre enteros (`setHp` redondea) y los PV heredados fraccionarios/inválidos se normalizan al empezar. Tests `v037`.

## v0.37.2 · 2026-12-02 — Runas con nombres nuevos y Tobías vende todas

- **Nombres de la escala de runas de vínculo:** Runa (básica) → **Súper runa** → **Ultra runa** → **Mega runa** → **Giga runa** (antes: de vínculo, de plata, de oro, del abismo, primigenia). Las especiales siguen: Runa de calma, de caza, de fuego/agua/bosque/tierra/sombra/luz/escarcha/tormenta y Red de luz. Los ids no cambian, así que tus partidas siguen igual.
- **Tobías (domador del principio) vende TODAS las runas** (Runa, Súper, Ultra, Mega, Giga y las especiales; las más fuertes con stock limitado) y caramelos de experiencia. Opción «Comprar» en su diálogo.

## v0.36.0 · 2026-12-01 — Elegir objetivo y daño inmediato desde el mapa

- **Selección clara**: al apuntar, tocar a un enemigo a tiro lo SELECCIONA (anillo destacado; los demás, tenue). Barra con ◀ ▶, nombre, nivel, PV (barra), debilidades/resistencias, daño estimado (min–máx con tus dados y sus defensas), salvación y, en hechizos de área, cuántos caen dentro. «Lanzar» grande o segundo toque sobre el elegido. Runa de vínculo igual (1.er toque elige).
- **Daño inmediato**: el hechizo/ataque se resuelve EN EL MAPA al pulsar Lanzar (`Battle.castNow`, mismas reglas: tirada, crítico, salvación, área, estados, coste una vez, sorpresa ×1,5), con proyectil, impacto y números flotantes (tocar salta la animación). Después la batalla empieza con los enemigos YA heridos y con sus estados; el golpe no se repite. Si mueren todos: victoria directa (XP, botín en fichas, misiones, +25 % XP por emboscada) sin escena de batalla.
- Barra fina de PV sobre el enemigo herido en el mapa; el daño se conserva si huyes y se regenera despacio (+4 % cada 3 turnos si no te persigue).
- Sin cambio de guardado. Tests `v036`.

## v0.35.3 · 2026-12-01 — Arreglo del cuelgue al abrir batalla

- **Causa real** (gracias al informe de Diagnóstico: «Maximum call stack size exceeded»): la pasiva «furia» de las mascotas (p. ej. Brasalón) hacía que `maxHp` y `petStatsNow` se llamaran entre sí sin fin al crear cualquier batalla con esa mascota en el equipo. No era memoria gráfica.
- Corregido, con tests de estrés (3 mascotas + 6 enemigos + apertura, y todas las especies con pasiva).

## v0.35.2 · 2026-12-01 — Cierres observables y modo seguro

- Detector de cierre inesperado (`game/diag/phases.ts`, `CrashGuard`): la fase (mapa, iniciando-batalla, batalla, volviendo-al-mapa, descanso…) y la etapa se anotan en localStorage ANTES de ejecutarse (+ espejo en Preferences en Android). Si el arranque siguiente encuentra una fase peligrosa sin cierre limpio (`pagehide`, `visibilitychange`, `beforeunload`, `appStateChange`/`pause`, «Guardar y salir»), se activa el modo seguro persistente y se avisa con código (`GPU-CRS-n`). Cubre pantalla en negro/congelada y reinicio del WebView (la fase «volviendo-al-mapa» sólo se da por buena tras 24 fotogramas de mapa).
- Modo seguro (Ajustes → Modo seguro Auto/Sí/No; «Batalla: Auto/3D/Simple»): calidad Baja, sin bloom/sombras/MSAA, dpr 1, clima/efectos mínimos, batalla simple 2D, retratos 96 px. Los ajustes del jugador no se tocan (ajustes efectivos). Auto también entra solo en dispositivos con ≤2 GB o textura máx. <4096.
- Límites por dispositivo (`diag/profile.ts`): gama baja (≤4 GB, GPU/WebView débil) → sin MSAA, sombras 1024², dpr batalla 1,5, retratos 128.
- Batalla escalonada: `Battle3D` ya no se construye de golpe; shaders en paralelo (`KHR_parallel_shader_compile`), un chunk/fondo/modelo por tarea con 5 ms de presupuesto por fotograma, primer dibujo de calentamiento y fundido negro hasta estar lista. Watchdog: arranque >14 s, error de construcción o 3 fotogramas >0,7 s → modo simple automático (`GPU-WDG/OOM/SLO`).
- `openBattle` (también lanzar desde el mapa con apertura): guarda, suspende el mapa, libera el estudio de retratos, espera 2 fotogramas y sólo entonces crea la batalla; con modo simple preferido en dispositivos justos. Al volver, el mapa reparte la reconstrucción de chunks entre fotogramas.
- Recuperación: durante la batalla el guardado principal se queda en el punto «pre-batalla»; tras un cierre en batalla el menú ofrece «Continuar antes del combate» (enemigo vivo, hechizo sin gastar).
- Diagnóstico (Ajustes → Ayuda técnica): versión, WebView, memoria, núcleos, GPU, textura máx., perfil y últimos 40 eventos (fases, etapas, tiempos de arranque de batalla, errores `onerror`/`unhandledrejection`, fallbacks) con Copiar y Compartir.
- Dev: `__dev.gpu()` informa bytes aproximados (búferes+texturas+retratos+canvas). `scripts/diag-e2e.mjs`. Tests `v0352`. Sin cambio de guardado (v14).

## v0.35.1 · 2026-12-01 — Batalla que siempre arranca (memoria gráfica)

- Causa: la batalla crea su propio contexto WebGL2 mientras el del mapa conserva sombras PCF 1536², bloom con FBO MSAA, niebla y chunks (más el contexto de retratos); en móviles con poca memoria el 3.er contexto fallaba y `openBattle` dejaba `game.battle` activo sin escena (bloqueo).
- El mapa libera sombras, bloom/MSAA, niebla, chunks y el búfer del canvas al abrir la batalla (`Renderer3D.suspend/resume`, perezoso) en todas las rutas (encuentro normal, emboscada, lanzar desde el mapa).
- Escalera automática (`gfx/world3d/gpumem.ts`): calidad pedida con tope de memoria (AA off con <=4 GB, píxel máx. 2/1,5) → Baja sin AA a 0,7× → modo simple 2D (degradado + siluetas, misma cámara, menú y lógica). Sin diálogo bloqueante; aviso informativo.
- Liberación completa (`trackGl`/`releaseGl`: contadores, borrado de todo lo vivo y `loseContext`), contexto perdido en batalla → modo simple; en el mapa → autoguardado y recarga al restaurarse.
- Autoguardado justo antes de cada batalla; «Continuar»/«Recargar» devuelve al mapa con esa partida.
- Menos partículas con muchos combatientes. Dev: `__dev.gpu()`; regresión `scripts/battle-leak.mjs` (20 batallas, `--oom`). Tests `v0351`. Sin cambio de guardado (v14).

## v0.35.0 · 2026-12-01 — Objetivos de misión que no faltan

- Auditoría (tests `v035`): todas las misiones fijas y las generadas (8 semillas × 3 niveles) tienen su objetivo en la zona objetivo con peso >= 10 %. Arreglado: Paso Gris (esqueleto y cultista pesaban 1/13 → 3), Bosque Sombrío (araña gigante 1 → 3) y el generador de misiones (`commonGroups`: sólo elige enemigos con >= 15 % del peso; antes salían osos pardos de peso 1/13).
- Garantía en el motor (`quests/hunt.ts`): si el enemigo buscado no vive en la zona objetivo se inyecta como grupo sintético (nivel de la zona/jugador ±1); al entrar hay `min(pendientes, 4)` objetivos vivos repartidos aunque `initial` sea 0.
- Reaparición ágil: con objetivos pendientes y < 3 vivos, probabilidad por paso ×3 (tope 16 %) y +2 de `maxActive`; temporizador cada 6 turnos; al volver tras una ausencia reaparece 1 grupo por cada 25 turnos (`state.world.left`, opcional, sin migración); aparición desde 5 casillas y, en zonas grandes, a 8–20 casillas fuera de la vista.
- Zonas grandes: `initial`/`maxActive`/probabilidad escalan con `sqrt(área/1600)` (tope 24 activos).
- Feedback: la línea de misión dice «quedan N; reaparecen pronto» dentro de la zona objetivo cuando no hay ninguno vivo; el diario muestra «Aparecen en» también en misiones fijas; el minimapa marca con un punto ámbar los objetivos ya vistos.
- Sin cambio de guardado (v14).

## v0.34.2 · 2026-11-30 — Mundo por biomas, interiores y cuevas

- Decorado por bioma (`biomedeco.ts`, determinista, sólo visual: no toca colisiones ni caminos): nieve (pinos y árboles muertos nevados, peñascos), desierto (ondulaciones de arena, cactus alto/redondo, agave, rocas erosionadas, palmeras bajas en oasis), pantano (hierba alta, espadañas, burbujas, troncos, corros de setas), bosque (raíces visibles, helechos, setas, troncos caídos con musgo, flores), prado/costa (flores en 5 colores, arbustos floridos, conchas, madera varada), ruinas (arcos, columnas, escombros), montaña (peñascos y pinos).
- Agua: nenúfares con flor, espadañas en orillas, boyas, barcas amarradas, pilotes y faroles marinos en muelles (sólo existe `puerto_ceniza`; el mundo procedural aún no genera muelles), cascadas con rocío donde hay acantilado junto al agua.
- Interiores por oficio (`interiordeco.ts`): camas con manta y almohadas, mesas con platos y velas, sillas, alfombras con orla, estanterías de libros/pociones, cuadros, cortinas, vidrieras, fragua con brasas, chimeneas con troncos, jarras en la barra, mercancías en el mostrador, bancos de capilla, candelabros, vigas en el techo.
- Cuevas y mazmorras: estratos de roca, hongos luminosos, telarañas, huesos, charcos con goteo y ondas, cristales agrupados, raíces colgantes, polvo flotando.
- Sombras de contacto horneadas y alargadas contra el sol (`contact.ts`) bajo árboles, rocas y muros; más suaves con shadow map (Alta).
- `RBoxOpts.lite` (cajas redondeadas de ~108 en vez de 300 triángulos) para mobiliario.
- Rendimiento (Media, kilotris/llamadas, antes → después): aldea 226/133 → 241/143; bosque 222/132 → 265/149; desierto 134/80 → 142/86; costa 164/163 → 167/169; ciudad 146/156 → 146/156; cueva 44/78 → 51/97; interior 54/37 → 64/52. Baja ≤ 207k; Alta bosque 925k → 1138k (con shadow map).
- Tests `v034w`. Sin cambio de guardado.

## v0.34.1 · 2026-11-30 — Personajes, criaturas y batalla (pasada de arte)

- PNJ por oficio (`gfx/npcstyle.ts`: `tradeOf`, `npcHumanLook`): herrero (delantal, martillo), posadera (jarra), guardia (yelmo, lanza, escudo), mercader (mochila), niño, anciano (bastón, barba), sacerdotisa, pescador (caña, sombrero); variación determinista por id (altura, tono de ropa, pelo, piel). Usado en el mapa y en el diálogo.
- Retratos: pose por clase/oficio (`classPortraitPose`), contraluz de color y fondo radial por clase (`portraitstyle.ts`), respiración leve (CSS).
- Enemigos: rasgos por familia y jefe (`EnemyDeco` en `beastRig`: cota de malla, colmillos y hombreras en orcos, bandolera y daga en goblins, trapos, hombrera y llamas de alma en no-muertos, cresta dorsal en bestias, manchas en arañas; jefes con corona, pinchos y aura de esquirlas). Rango élite/jefe con motas orbitando (`rankOf`, `TIER_AURA`).
- Batalla: fondo lejano por bioma (`backdrop.ts`: montañas con nieve, colinas, bosques lejanos, dunas, velas), detalles del suelo (briznas, flores, guijarros, nieve, juncos, huesos; escala con la calidad), sombra de contacto doble, números de daño con rebote elástico, escala según el golpe, contorno doble y crítico dorado.
- UI: `microfx.ts` + `v034.css`: hojas con rebote, tarjetas, entrada lateral de pestañas, estela en barras que bajan, oro que cuenta, marcos por rareza con barrido en épicos/legendarios; respeta `prefers-reduced-motion`.
- Dev: `__dev.gallery2('enemigos'|'pnj'|'clases', desde, n, columnas)` (rejilla que sí funciona) y `__dev.fight(bioma, [enemigos], tema, noche)`.
- Rendimiento (batalla de bosque, 3 enemigos): Baja 163k tris/81 llamadas, Media 173k/82, Alta 180k/82 (el fondo suma ~2k y los detalles 1,7k/4,9k/7,7k según calidad).
- No hecho: shadow map en batalla (siguen los blobs), parpadeo animado de retratos, retratos de mascotas con fondo por tipo.

## v0.33.4 · 2026-11-30 — Mundo más bonito (hito 2)

- Llamas con forma real (`flames.ts`: lenguas de sprites con degradado, parpadeo y viento) en hogueras/antorchas/braseros/chimeneas; humo de chimenea animado; chispas.
- Aldeas: toldos de colores, jardineras, cajas y carros delante de las casas (transitables), carteles con símbolo de oficio, almenas y banderines en murallas.
- Cielo: segunda capa de nubes con parallax, bordes dorados y rayos de sol baratos.
- Rendimiento (aldea inicial, Media): 217k tris/116 llamadas antes, 224k/134 después; Baja 184k; Alta 444k/231.
- Pendiente: cascadas, nubes con sombra en Baja, ambiente interior, hierba instanciada más densa, migración de LOD de árboles.

## v0.33.3 · 2026-11-30 — Mundo más bonito (hito 1)

- Terreno: mezcla orgánica por vértice (`groundblend.ts`: bordes irregulares con ruido, parches de tono por material, oclusión compartida), subdivisión 4 (2 en Baja), detalle del suelo por bioma (hojas, brotes, helechos, setas, tocones, hierba en 4 tonos), shader con micro-detalle, estratos y musgo en pendientes, charcos con ondas tras la lluvia, sombras de nubes, luz cálida/sombra fría.
- Agua: dos campos de olas + onda fina, fresnel con reflejo de cielo, turquesa en orilla, espuma de encaje, destellos del sol, ondas al caminar por agua poco profunda.
- Props nuevos (`props2.ts`): toldos, carteles de oficio, banderines, jardineras, cajas, carro, barco, columnas, almenas, raíces, rocas con musgo/nieve, dunas, arbustos floridos, árbol muerto nevado, pino nevado; flores más ligeras.
- Pendiente: colocar los props de arquitectura, llamas reales, cielo/nubes/rayos, hierba instanciada.

## v0.33.2 · 2026-11-30 — Táctil y scroll fiables en todos los menús

- `ui/touch.ts` (lógica pura + DOM): `isTap` (umbral 10 px), `HoldGuard` (pulsación larga cancelada al mover >8 px o al hacer scroll), `decideSheetDrag`/`sheetShouldClose`, `makeScrollable`, `tapGuard`, `sheetDrag`, `installKeyboardGuard` (teclado virtual: `--kb`, campo centrado). Tests `v0321`.
- Hojas: arrastre para cerrar desde el asa o desde el contenido solo si la lista está arriba y el gesto va hacia abajo (no roba el scroll); cierre por velocidad; fondo/veil con `tapGuard` (no cierra al empezar un scroll); `dvh` y relleno inferior con área segura.
- Batalla: la captura del puntero en la cabecera ya no rompe el toque de las pestañas; pestañas y celdas ≥40–48 px en pantallas táctiles; sin `scroll-behavior: smooth` ni máscaras en listas táctiles.
- Rendimiento táctil: sin `backdrop-filter` sobre el WebGL en dispositivos `pointer: coarse` (hojas, modales, batalla).
- CSS `v032.css`: `touch-action: pan-y` y `overscroll-behavior: contain` en listas, `manipulation` en botones.
- `scripts/touch-audit.mjs` (Playwright, gestos CDP reales; no va al CI): scroll al final, toque tras scroll, arrastre sobre botón, pulsación larga, hoja de batalla, fugas (50 ciclos). Sin cambio de guardado.

## v0.33.3b · 2026-11-30 — Polvo de pasos y capas de druida/bardo

- Polvo/hierba/nieve/salpicadura al pisar (`BurstStyle 'dust'`, `stepDustColor`, sin luz). Druida (verde) y bardo (ciruela) con capa. Tests `v033`. Pendiente: fondos de batalla, retratos por clase, ropa de PNJ.

## v0.33.1 · 2026-11-30 — Criaturas con mirada, inercia y «juice» de recompensas

- CRIATURAS: ojos con brillo especular en todas las formas (`glintEye`), araña con manchas en el abdomen y colmillos, serpiente con rombos en el lomo, lobos/ratas con mechones de pelaje.
- ANIMACIÓN (`secondaryMotion`, pura): cola y cabeza siguen al cuerpo con retraso, pasos con peso (inclinación y hundimiento), el humano en reposo mira a los lados y cambia de pie, el impacto aplasta al cuerpo (squash), 3 variantes de celebración por semilla.
- JUICE (`fx3d.styledBurst`, `BurstStyle`): monedas que rebotan (`bounceCurve`), cofre con resplandor y monedas, botín con motas por rareza, hojas al recoger hierbas, esquirlas al minar, confeti suave al subir de nivel, sello dorado al completar misión (`Fx.burst.style`).
- ICONOS: acabado común (`finishIcon`: degradado de volumen y reflejo). `ui/v033.css`: brillo en botón principal, pulsación, barras con brillo y halo en marcos épico/legendario (`data-rarity`).
- Sin cambio de guardado. Tests `v033`. No incluido (queda pendiente): escenarios de batalla, retratos con pose, ropa por oficio de PNJ, polvo de pasos.

## v0.32.0 · 2026-11-30 — Pasada de arte 3D: clima visible, héroes con capa y cara, más árboles y destellos

- CLIMA (`gfx/world3d/weather.ts` + `weatherDraw.ts`, puro): lluvia, tormenta (relámpagos), nevada, niebla y tormenta de arena, deterministas por zona y día (bosque/pradera: lluvia, tormenta, niebla; nieve: nevada y niebla; desierto: arena; pantano: más niebla y lluvia; cuevas e interiores: nunca). Tiñe niebla y cielo, apaga el sol, espesa la bruma y acelera el viento de la vegetación; rayas de lluvia/copos/granos sobre la escena con densidad según calidad. La batalla hereda el clima del mapa. Ajuste «Clima (lluvia, nieve, niebla)» (sí/no).
- PERSONAJES: cabeza un 13 % mayor, ojos con esclerótica, iris y brillo, cejas y boca, manos con pulgar y guantes de cuero, botas con caña y puntera, cinturón con hebilla, 4 peinados estables según el color del pelo (corto, melena, coleta, rizos) y capa ondulante por clase (guerrero rojo, pícaro oscura, explorador verde, mago azul, clérigo clara, bárbaro de piel) que se balancea y se abre al caminar (`PartAnim 'cape'`).
- ÁRBOLES: abedul (tronco blanco), roble otoñal y sauce llorón con cortinas, mezclados con los anteriores (`tree3..5`, con versión `@lo`).
- DESTELLOS (`burstSprites`, pura): los «burst» del mapa (botín, hierbas, mejoras) lanzan chispas con gravedad; la subida de nivel añade anillo de luz en el suelo y columna de motas.
- ATMÓSFERA: viñeta suave cacheada en Media/Alta.
- Tests `v032` (clima, mallas válidas con normales unitarias, capas, burst). Sin cambio de guardado (el ajuste nuevo tiene valor por defecto).

## v0.31.0 · 2026-11-30 — Mapas con sentido: rótulos junto a su icono, vista centrada y diseño más bonito

- COLOCACIÓN DE RÓTULOS (`game/world/mapLayout.ts`, pura): `placeLabels` pone cada nombre DEBAJO de su propio icono (si no cabe: arriba, derecha, izquierda…), dentro del visor (se desplaza hacia dentro, nunca recortado), sin pisar otros rótulos ni iconos. Prioridad: tu lugar > objetivo de misión > ficha abierta > ciudades > pueblos > aldeas > resto; los nombres largos pasan a 2 líneas (`labelVariants`) y, como último recurso, se abrevian o se descartan los menos importantes. Si un rótulo queda lejos de su icono se dibuja una línea guía fina.
- ICONO SEGÚN EL TIPO REAL (`iconForKind`): aldea = casitas, pueblo = casas, ciudad = castillo, puerto = ancla, bosque, claro (árbol + hierba), cueva, mazmorra, ruinas, campamento, montaña, pantano, desierto, nieve y costa; los lugares salvajes ya no se dibujan como un punto ni como castillo. Tamaño relativo al de la zona.
- VISTA INICIAL CENTRADA (`fitBounds`): el mapa del mundo encuadra TODO lo descubierto (+ margen) centrado en el visor, con tope de zoom si hay pocos lugares (no se amplía un único sitio) y mínimo legible (si no cabe, centra en ti). El mapa de zona encuadra la zona completa centrada (cueva 10×8 o aldea 30×30), con niebla encuadra lo explorado, y en ciudades enormes (200×190) centra en el jugador con zoom legible. Botones nuevos «Ver todo» (zoom para ver todo) en ambos; «Mi posición» ya no cambia el zoom de golpe.
- MAPA DE ZONA: una sola etiqueta por salida con nombre unificado («→ Puerto Ceniza», «→ Tierras del oeste»), centrada en las casillas de la salida y hacia dentro si está en un borde; los edificios con puerta muestran su nombre (Tienda, Herrería, Capilla, Casa del alcalde) en la puerta; insignias de salida más pequeñas para no tapar casas. Cabecera: nombre + tipo + nivel + tamaño.
- DISEÑO: marco ornamental (filetes dobles, rombos, esquinas de filigrana, viñeta quemada con manchas de tinta; capa cacheada), brújula con marcas, escala legible sobre cartela, rótulos tipo cinta con sombra suave y filete, pergamino con fibras y manchas de humedad, iconos con sombra de suelo, flecha dorada animada «Estás aquí», terreno del atlas con bordes difuminados (sin «caja»), bruma con «?», leyenda más compacta con más iconos, ficha de lugar con su icono y etiquetas serif, entrada suave del mapa. Botones inferiores sin desbordes a 360 px.
- Tests `v031` (centrado exacto, ningún rótulo fuera de límites ni solapado incluso aleatorio y con el caso de 13 lugares, icono por tipo, nombres largos y de salida). Sin cambio de guardado.

## v0.30.0 · 2026-11-30 — Hechizos que sí se pueden lanzar, básicos/ranuras/usos y descansos con escena de campamento

- Arreglo «hechizo desactivado cerca de enemigos»: con 2+ enemigos a tiro no se elegía ninguno y «Lanzar» quedaba apagado (y con `inCombat` ni se podía apuntar). Ahora al apuntar se marca solo el más cercano a tiro y «Lanzar» siempre vale (o lanza al más cercano si no hay elegido); si el objetivo se aleja se pasa al siguiente (`Game.refreshAim`). La línea de tiro es más generosa (`shotLos`: vale la ida o la vuelta del trazado). Nueva `reachReport` (pura): por cada enemigo, a tiro o el motivo exacto («Fuera de alcance (7/6)», «Tras un árbol», «Fuera de tu vista»). El desplegable de habilidades y la barra de apuntar muestran SIEMPRE por qué algo está atenuado («Nadie a tiro», «Sin ranuras de 3.er nivel — descansa»…) y las criaturas que no llegan llevan una marca roja con su motivo en la barra.
- BÁSICOS / RANURAS / USOS (`SkillDef.tier`): los trucos y ataques de clase (Proyectil mágico, Rayo de escarcha, Descarga arcana, Llama sagrada, Látigo de espinas, Golpe poderoso, Tajo salvaje, Ataque furtivo, Disparo certero…) son ∞ y gratis, y mejoran solos con el nivel (+40 % a los niveles 5, 11 y 17). Los hechizos de mago, clérigo, druida y bardo gastan una ranura de 1.º a 5.º (tabla 5e simplificada en `data/config/descansos.ts`; el explorador es medio lanzador); con una ranura superior son +15 % por nivel. Guerrero, bárbaro, pícaro (y el explorador, en parte) tienen N usos por descanso corto o largo que crecen con el nivel (Segundo aliento, Furia, Sigilo…). Barra ◆◇ en el HUD, en el menú de batalla y en la hoja; insignias ∞ / ◆N / ×N y tarjetas con el coste. Lógica pura en `game/rules/slots.ts`. El maná/FE/VIG ya no se usa: los objetos y talentos de «recurso» devuelven ranuras o usos.
- DESCANSOS (`game/rest/rest.ts`, hoja «Descansar» en ✨ Habilidad y con el posadero). Corto (≈ 1 h, hasta 2 entre noches, sin enemigos cerca): usos de «descanso corto», Recuperación arcana (mago, una vez al día), una ranura baja (clérigo, druida, bardo) y dados de golpe (1dX + CON). Largo (≈ 8 h, una vez por día de juego, en posada de pago, casa, campamento con hoguera o campo con riesgo): todo vuelve, curas también a la compañía y a las mascotas, y el reloj avanza hasta el amanecer.
- EVENTOS NOCTURNOS (`data/events/descansos.ts`, 20 eventos con tiradas, CD y premios escalados): sueño profético, viajero junto al fuego (escolta), emboscada nocturna (sorpresa sobre ti si falla la guardia), animal curioso (mascota/huevo), cena con el compañero, charla, estrella fugaz, tormenta, visita del cuidador, mercader nocturno, hallazgo al amanecer, pesadilla, noche helada/mosquitos/desierto por bioma, trovador de posada, ladrón y susurros en la casa. Nuevos efectos `boon` (bono para el próximo combate), `bond`, `slots`, `ambush.surprise`; nuevas habilidades de diálogo Percepción y Supervivencia. ~30 % en campamento, ~13 % en posada.
- ESCENA 3D de campamento (`gfx/world3d/camp3d.ts` + `ui/restScene.ts`): cámara que rodea la hoguera, héroe/compañero/mascotas sentados, el cielo del reloj del día (atardecer → noche estrellada con estrella fugaz → amanecer), chispas, barrita «Descansando…» y resultado; se salta con un toque. Corto = versión breve. Ajuste «Animación de descanso» (Completa/Corta/Sin). Sin WebGL2 cae al resultado en texto.
- Guardado v14 (`player.res`, `state.rest`): las partidas antiguas convierten el recurso que tenían en la misma fracción de ranuras/usos. Tests `v028` (ranuras por clase y nivel, gasto, descansos, límite diario, seguridad, eventos, migración, balance).

## v0.29.0 · 2026-11-30 — Runas de vínculo: usarlas desde la Mochila, cinemática en el mapa y escala de runas

- Arreglo de raíz: «Usar» sobre una runa en la Mochila devolvía «se usa en batalla» y no hacía nada. Ahora `Game.useRune` entra en modo apuntar (cierra la Mochila, preselecciona la criatura vinculable con más probabilidad; si hay una sola, lanza tras 0,9 s) o explica por qué no (nada vinculable, no vinculables con su motivo, o la más cercana con distancia y rumbo + anillo de pista). Mismo camino desde 🐾 Vincular y desde el desplegable.
- Cinemática SOBRE EL MAPA (sin entrar antes en batalla): cámara que encuadra jugador y bestia, runa en arco con estela, absorción en espiral con el color del tipo, caída y 1-3 sacudidas según la tirada real; éxito = círculo de runas, confeti y mini-ficha «¡Capturado! Nombre Nv X → Equipo/Granja»; fallo = esquirlas, la bestia reaparece con aura roja y «¡Se ha escapado! ¡A combatir!» y la batalla empieza sin sorpresa (decisión: aunque dormiría, al despertarse con la runa ya te ha visto). Resultado ≥1,5 s, toque para saltar, ajuste `captureAnim` (completa/corta/sin = sólo cartel). Puro: `gfx/world3d/mapcap.ts`; capa DOM `ui/mapCapture.ts`; la tirada sigue siendo `foeOdds`/`attemptCapture`.
- Escala de runas en datos (`items/runas_vinculo.ts`): básica, plata, oro, abismo, primigenia (común→legendaria, color e icono vectorial propios), calma, caza, 8 de tipo y Red de luz (no se pierde al fallar). `use.bindBonus/bindFloor/bindReach/bindLevels/bindFocus/bindKeep`, `ItemDef.fixedRarity`. `captureOdds` aplica bonus, mínimo con PV ≤ 50 %, especialización y niveles que aguanta, y el desglose lleva el nombre de la runa. Selector compacto al apuntar con la probabilidad de cada runa y ⭐ la recomendada (la más barata que casi iguala a la mejor). Conseguirlas: alquimista, magos, mercado negro (por nivel de la ciudad), cofres, jefes, misión secundaria y evento «Cazadora de runas». Sin cambio de guardado. Tests `v029`.

## v0.27.1 · 2026-11-30 — Atajo de mascotas en el mapa

- Botón redondo 🐾 junto al zoom (a mano del pulgar) con insignia (mascotas, o «en pie/total» si hay heridas) y punto de alerta: rojo = herida, azul = evolución lista, ámbar = novedad pendiente.
- Toque corto: panel «Mis mascotas» sobre la barra inferior (hasta 3 tarjetas con retrato 3D, nivel, PV, Curar/Revivir/Evolucionar en un toque, «En el mapa: Ninguna/1/Todas») y botones Equipo, Granja y Bestiario (vistas 12/45). Toque largo o deslizar: pantalla Mascotas. Tocar un retrato abre su ficha. Sin mascotas, el panel invita a vincular.
- Ajuste «Atajo de mascotas en el mapa» (Sí por defecto). Se quita el chip 🐾 del panel superior.

## v0.26.0 · 2026-11-29 — HUD compacto, capturas claras y misiones de caza

- HUD superior más pequeño: sin tarjetas de mascotas (sólo un chip 🐾n), retrato y barras finas; el minimapa ya nunca se corta (360/393 px).
- Captura: secuencia más corta (≈2,5 s + resultado ≥1,5 s; «Corta» ≈1,4 s) con cartel «¡Capturado!» / «¡Se ha escapado!» y la probabilidad usada. Probabilidad más generosa (PV ≤ 20 %: mínimo 70/52/38 % según rareza), nivel superior penaliza menos, ficha, etiqueta, menú y tirada usan exactamente la misma cuenta (antes ignoraban estados/runa). Tras fallar: «Probabilidad era X %» y el motivo si es baja.
- Misiones de matar/conseguir objetos: la zona objetivo genera ×4 sus enemigos (×2 en vecinas); objetos de misión con ≥40 % por baja y drop seguro tras 3 bajas sin él; diario «Aparecen en: …». Lógica pura `quests/hunt.ts`. Tests `v026`. Sin cambio de guardado.

## v0.25.1 · 2026-11-29 — Pantalla de Mascotas rediseñada

- Corregido el desbordamiento horizontal de la hoja de Mascotas (texto cortado, segmentado fuera de pantalla, línea sobrante) en todas las pestañas.
- Nuevo diseño «Pergamino y cristal»: pestañas con iconos, tarjetas de equipo con retrato 3D grande en marco por elemento/rareza (brillo shiny), barras PV/XP numeradas, vínculo en corazones, acciones claras con iconos, hueco vacío punteado, segmentado «Ninguna/Una/Todas» a ancho completo, ficha con mote editable, estadísticas en rejilla, movimientos como tarjetas, granja en rejilla con mensaje de Tobías. Animación de entrada suave.
- Lógica pura `game/pets/cardView.ts`; tests `v0251`. Sin cambio de guardado.

## v0.25.0 · 2026-11-29 — Evolucionar es un momento especial

- **Ceremonia 3D** (`ui/evoScene.ts`, `gfx/world3d/evo3d.ts`, escena propia saltable con un toque): el mundo se atenúa y la mascota se eleva; capullo de hélices de luz y anillos de runas del color de su elemento, partículas por elemento (ascienden, remolino, deriva, chispas); su silueta se vuelve luz, crece y gira cada vez más rápido, y en el pico del destello cambia la malla a la forma nueva; destello radial, pose de presentación y ficha compacta «antes → después» (PV/Ataque/Defensa/Velocidad/Magia con flechas verdes, cambio de tipo, movimientos y pasiva nuevos, +PV curados, +vínculo). Variaciones por elemento, rama y rareza (épicas y ✦ especiales: más larga, más anillos, jingle más épico). Sonidos `evo_*` (inicio, crescendo, destello, fanfarria, épico). Ajuste **Animación de evolución** (Completa por defecto / Corta / Sin; en calidad Baja la completa pasa a corta).
- **Decisión con sentido**: al pulsar «Evolucionar» (pestaña 🧬 Evoluciones, ficha de la mascota o aviso al subir de nivel) sale una ficha que compara todas las ramas: retrato 3D, estadísticas antes → después, movimientos nuevos, pasiva, requisitos con ✓/✗, ventajas y desventajas, «Te falta: …» y botón **Evolucionar** (confirmación si es permanente). **Todavía no** la detiene (se vuelve a ofrecer al subir de nivel). Aviso discreto 🧬 en el HUD y mensaje cuando una mascota puede evolucionar ya.
- **Condiciones nuevas** (`PetEvolution`): `time` (día/noche), `biome`, `place` (ruinas, cueva…), `ally` (especie o `tipo:X` en el equipo). Usadas: Umbracán→Noctámbulo de noche, Aurelión→Serafón de día. No hay clima en el motor, así que no hay condición de tormenta.
- **Formas especiales** (ritual: nivel 30 + vínculo 100 + 🔮 Reliquia ancestral —se compra en el establo, 600— + condición): **Ignivor** (desde Volcandor, en ruinas), **Leviatán** (desde Tritonal, en la costa de noche), **Silvarrey** (desde Bosquerón, en el bosque con un aliado de agua). Aura propia, color distinto y un movimiento firma cada una (Ignición ancestral, Marea ancestral, Corteza del mundo).
- **Progreso** en la ficha: «Nv 14/16 · Vínculo 35/70 · Piedra ✓» con barra por rama. Tras evolucionar: +30 % de PV máximos curados, +5 de vínculo, movimientos nuevos (los que no caben quedan para elegir), colección `pets.evolved` y mensaje de logro discreto.
- Lógica pura `game/pets/evolution.ts` (`evoRequirements`, `previewEvolution`, `evolutionProgress`, `readyBranches`), `Pets.evolveDetailed`, `Game.requestEvolution/evoCtx/evoReady/scanEvolutions`. Test que recorre todas las cadenas y comprueba que ninguna rama es imposible. Guardado: sin cambio de versión (`pets.evolved` es opcional). Tests: `v025`.

## v0.24.1 · 2026-11-29 — Lanzar al tocar al enemigo

- Al apuntar un hechizo o ataque a distancia desde el mapa, **tocar a un enemigo a tiro lo elige y lanza al instante** (antes con varios objetivos hacía falta un segundo toque o el botón y parecía que «no pasaba nada»). La Runa de vínculo sigue pidiendo confirmar para ver antes la probabilidad.
- Zona de toque generosa: al apuntar se elige el enemigo a tiro más cercano al dedo (~64 px) y las criaturas tienen un radio mínimo de toque más cómodo.
- Si el lanzamiento falla (sin recurso, objetivo fuera de alcance…) ahora sale el motivo.

## v0.24.0 · 2026-11-29 — Colisiones con sentido y zonas de tamaño variable

- **Colisiones**: lo bajo ya no bloquea. Nuevos decorados que se pisan (`guijarros`, `matorral`, `tronco` caído; `arbusto` ahora también se pisa) repartidos por todos los biomas; sólo bloquean troncos de árbol (una casilla por árbol, copas un 20 % más pequeñas), rocas grandes, montañas, agua profunda, muros y edificios. Los árboles salen en **grupos con huecos**: como mucho 2 vecinas bloqueantes y nunca más de 3 seguidos en línea ni en diagonal (sin muros). Las montañas son **macizos** de ruido (cobertura exacta por bioma: p. ej. 20 % en montaña, 6-10 % en el resto) en vez de casillas sueltas, y el borde de la costa ya no es de rocas. El movimiento sigue siendo por casillas con **deslizamiento** en diagonal; ni compañeros, mascotas ni escoltas bloquean (se intercambian el sitio) y no existe bloqueo por altura.
- **Conectividad garantizada** (`procgen/layout.ts`): tras generar cada zona, un buscador de caminos (Dijkstra con coste: suelo 1, talar un obstáculo blando 4, puente sobre agua 9) une al centro todas las salidas, PNJ, puertas y entradas que hayan quedado aislados y abre las bolsas de suelo cercadas por árboles; cofres y vetas sólo se colocan donde bloquear la casilla no parte el paso (`canBlock`, prueba local rigurosa) ni deja sin acceso a otro elemento. Los caminos que cruzan agua pasan a puentes. **Atasco**: `Game.isStuck/unstick` lleva al jugador a la casilla libre más cercana si no puede moverse.
- **Zonas de tamaño propio** (`src/data/worldgen/tamanos.ts`; `plan.zoneSizeAt/undergroundSizeAt`, puras y deterministas por semilla): cada zona tiene su ancho×alto, no cuadrado: claros y bocas de cueva desde 10×8, campamentos 12-30, ruinas 14-40, bosques/llanuras/montañas 28-120 (×1,1 según bioma), aldeas 22-44, pueblos 44-90, **ciudades de 70×60 a 220×190**; las plantas subterráneas van de gruta (16×14) a complejo (84×76) con salas, cofres y trampas proporcionales al área. Encuentros, cofres, vetas y estanques escalan con la superficie.
- **Ciudades grandes**: plaza y mercado (tiendas de campaña), avenidas y retícula de calles, río o canal con puentes, **murallas con torres y puertas** (donde llegan los caminos), cientos de edificios pegados a las calles y hasta 30 aldeanos; sólo los 15 edificios más céntricos tienen puerta e interior (letras griegas).
- **Salidas proporcionales**: los bordes largos tienen salidas más anchas (2 a 8 casillas) y, al cruzarlas, apareces en la casilla equivalente de la zona vecina aunque mida otra cosa (`Zone.arrivalPoint(digit, frac)`, `exitFraction`).
- **Resto del motor**: pisos pequeños de mazmorra (`dungeonGen` reintenta con salas más pequeñas), A* con presupuesto según el área (`pathNodeBudget`), cartografía con lienzo acotado en zonas enormes, faldón del terreno sin cuña en las salidas, suelo de los decorados con el color del terreno (nieve, arena). **Atlas**: ficha con tamaño («Enorme · 210×156») e icono más grande en lugares mayores (`placeInfo.size`, `sizeLabel`, `sizeIconScale`).
- **Guardado**: sin cambio de formato (las zonas ya generadas conservan su tamaño); los sobres de más de 120 kB se guardan comprimidos (gzip, prefijo `Z1:`; se lee igual el formato antiguo). Tests: `v024`.

## v0.23.0 · 2026-11-29 — Turno manual de las mascotas

- **Tú decides lo que hace cada mascota**: cuando llega el turno de una mascota del equipo la batalla espera y muestra el MISMO menú que al personaje, adaptado a ella: una barra compacta con su retrato 3D, nombre, nivel, tipo, PV y estados (con propiedades al mantener pulsado), el icono resaltado en el marcador de turnos y el menú teñido con el color de su tipo.
- **Acciones**: 🐾 Atacar (ataque natural, siempre disponible), ✨ Movimientos (por tipo: Ataque/Apoyo, recarga ⏳/↻, tipo, ★ «recomendado» = lo que elegiría la IA; mantén pulsado para ver el efecto), 🎒 Objeto (pociones sobre ella o un aliado; atenuado con motivo si no sirve), 🛡 Defender (+2 CA) y 🚪 Retirada (sale del combate y queda a salvo, sin heridas; sólo cobra la parte de reserva del XP). Selector de objetivo igual que el del PJ (enemigos o aliados).
- **Auto**: botón «Auto» (esa mascota actúa sola el resto del combate) y «Todas». Ajuste **Control de mascotas** (Manual por defecto / Automático); las órdenes de Mascotas siguen valiendo en automático. Una mascota aturdida, dormida o sorprendida pierde el turno con un mensaje pequeño. El compañero no cambia.
- Lógica pura en `Battle`: `legalPetActions(uid)`, `petAct(uid, acción)`, `setPetAuto`, `petTurn`, `petManual`; la IA se reutiliza (`petChoose`) y la sugerencia no consume el azar. Apoyos de mascota (curar/proteger/mejora de equipo) ahora pueden ir a cualquier aliado. Sin cambios de guardado. Tests: `v023`.

## v0.22.1 · 2026-11-29 — Señalar criaturas vinculables

- **Mapa 3D**: las criaturas vinculables llevan un hilo de luz turquesa/ámbar que serpentea en espiral por sus patas, motas lentas y una **huella flotante** sobre la cabeza (a un lado del icono de alerta); las raras y ✨ con tercer hilo, destellos dorados y emblema dorado con estrellas orbitando. Pulsa cuando la probabilidad es alta («buen momento»). Convive con el halo de amenaza del suelo. Los no vinculables no llevan aura.
- **Ficha rápida y ficha ⓘ de batalla**: «Vinculable» (rareza, especie, ¡Nueva!/Ya la tienes, barra de probabilidad verde/ámbar/roja y consejo) o «🔒 No vinculable · motivo» (es un no-muerto / persona / jefe...).
- **Batalla**: anillo con huella junto a la etiqueta que se llena con la probabilidad actual (pulsa y brilla si es buen momento); la Runa de vínculo se resalta en Objeto con la probabilidad, o se atenúa con motivo si no hay criatura vinculable.
- **Vincular desde el mapa**: con una Runa de vínculo aparece «🐾 Vincular» en ✨ Habilidad (atenuada con motivo si no hay criatura vinculable a tiro). Modo apuntar con anillo turquesa; la ficha muestra la probabilidad con **desglose en chips** (PV, dormida +30 %, sin notarte +8 %, estados hasta +20 %, nivel ±, runa) y aviso de «nivel muy superior: casi imposible» (tope 5 % con 6+ niveles de diferencia). La runa es la acción de apertura de la batalla: éxito = cinemática de captura y la criatura va al equipo o granja; fallo = la runa se pierde, la criatura se enfurece y sigue la batalla (con emboscada a tu favor si no te había visto). La misma probabilidad rige también dentro de la batalla (`captureOdds`).
- Ajuste «Señalar criaturas vinculables» (Sí por defecto). Lógica pura `game/pets/captureInfo.ts` (`captureInfo`). Sin cambios de guardado (se usan `pets.seen/caught`). Tests: `v0221`.

## v0.21.1 · 2026-11-29 — Captura de bestias cinematográfica

- **Secuencia 3D de 3-6 s, saltable con un toque** (sin carteles grandes): la cámara se desplaza y gira suavemente hacia la bestia, el escenario y el resto de combatientes se oscurecen y la bestia tiembla; el héroe alza la runa. La runa vuela en arco con estela de motas, al impactar la bestia **se disuelve en luz del color de su tipo y se absorbe en espiral** dentro de la runa, que cae, rebota y **se sacude 1-3 veces** (tic con tono creciente, brillo pulsante y luz del color de la rareza).
- **Éxito**: destello, confeti de estrellas, **anillo de runas** que se expande (doble y dorado en raras/épicas y brillantes, con lluvia de destellos), la runa se abre y sale la **mascota en miniatura saltando**; jingle breve (más grande si es rara). Ficha compacta con retrato 3D, nivel, etapa (cría/joven/forma final), tipo y rareza, y botones **Enviar a la granja / Poner en el equipo**, **Renombrar** y Continuar (equipo completo: ya va a la granja, con aviso pequeño). **Fallo**: la runa vibra y estalla en esquirlas, la bestia reaparece con un estallido y un aura roja de enfado y un consejo discreto.
- **Variaciones**: forma de la runa por clase (runa tallada: guerrero/bárbaro; orbe: mago/clérigo/bardo; red de hilos de luz: druida/explorador/pícaro); color y movimiento de la absorción por tipo (fuego sube y chisporrotea, agua gira ancha, planta deriva, hielo cristaliza, rayo zigzaguea, sombra se enrosca, luz irradia, tierra cae en guijarros) y más espectáculo por rareza.
- **Ajuste «Animaciones de captura»**: Completa (por defecto) / Corta / Sin. Con calidad Baja, menos partículas y sin luces dinámicas.
- **Lógica pura y testeable** (`game/pets/capture.ts`): `rollCapture`/`attemptCapture` resuelven la tirada y aplican el resultado al equipo o la granja; las sacudidas se calculan de la probabilidad (fallo: más cerca de lograrlo = más sacudidas; éxito: 2 si era fácil, 3 si fue por los pelos). La batalla emite un evento `capture` y la escena sólo lo anima.
- Sin cambios de guardado. Tests: `tests/v0211.test.ts`.

## v0.21.0 · 2026-11-29 — Lanzar desde el mapa y rango visible

- **Hechizos y ataques a distancia desde el mapa**: en ✨ Habilidad las habilidades ofensivas (daño, estados, área), el ataque con arco/ballesta/varita/bastón y las bombas dejan de estar atenuadas con «batalla»: si hay un enemigo a tiro (radio, visto y con línea de visión) se pueden usar; si no, se atenúan con «sin objetivo». Modo **apuntar** (enemigos a tiro marcados, uno solo se elige solo; toca uno y «Lanzar» o toca de nuevo para confirmar).
- **Apertura**: la acción es la primera de la batalla, con las reglas reales (tirada, coste, daño, recarga) y consumida una sola vez, sin gastar tu turno. Si el enemigo no te había notado, hay emboscada (sorprendido: ventaja, +50 %, pierde su primera acción); si ya te perseguía, no hay sorpresa pero la acción inicial es igualmente gratis. Hechizos de área alcanzan al grupo cercano; compañero y mascotas se unen. Proyectil en el mapa antes de la escena. El botón contextual pasa a «Disparar a …» con arma a distancia.
- **Rango visible**: anillo en el suelo 3D (relleno suave, borde fino, muescas rúnicas y motas que orbitan), de color por elemento (fuego, hielo, sagrado, rayo, veneno, arcano, neutro), pegado al relieve y atenuado sin línea de visión o bajo la niebla. Los enemigos a tiro llevan anillo y marcador; los demás se atenúan. Ajuste «Mostrar rango de alcance» (Sí por defecto).
- Sin cambios de guardado. Tests: `tests/v021.test.ts`.

## v0.20.0 · 2026-11-29 — Sigilo, percepción y emboscadas

- **Ver mejor a los enemigos**: halo suave por amenaza (verde/ámbar/naranja/rojo según nivel y grupo), tamaño algo mayor, nombre y nivel al acercarte o tocarlos, icono de estado sobre la cabeza (💤 dormido, ❔ patrulla, ❗ alerta, ❗❗ te ha visto), ficha rápida al tocar un enemigo lejano (nombre, nivel, tipo, grupo, amenaza, estado) y cámara con mirada adelantada. Ajuste «Mostrar visión de enemigos» (cono tenue).
- **Percepción y sigilo (reglas 5e adaptadas)**: estados dormido/patrulla/alerta/persecución; cono de visión (140°), radio de oído, ruido (correr, armadura pesada), luz (noche/cueva) y Sigilo (Destreza + competencia; ventaja del pícaro, explorador y druida) contra Percepción pasiva. Botón 🥷 **Sigilo** (más lento, más difícil de ver) con indicador Oculto/Discreto/Visible.
- **Emboscada**: con «Emboscar» (o tocando al enemigo, o a distancia con arma a distancia) tiras Sigilo por cada enemigo del grupo; los que no te notan quedan **sorprendidos**: pierden su primera acción, actúas primero con ventaja, +50 % de daño, crítico más probable y dados furtivos del pícaro. Si te notan, no hay ventaja.
- **Simétrico**: si un enemigo te detecta sin que lo vieras y supera tu Percepción pasiva, «¡Te sorprenden!»: ellos actúan primero y los tuyos pierden su primera acción. Avisos discretos y icono 😮 en etiquetas y marcador de turnos.
- Sin cambios de guardado (los enemigos no se guardan).

## v0.19.0 · 2026-11-29 — Equipo de mascotas, heridas y marcador de turnos

- **Equipo de hasta 3 mascotas** (constante en datos) que combaten a la vez: modelos 3D, etiquetas, iniciativa, IA y órdenes propias. XP completa a las que luchan y mitad a las del equipo que no. El excedente va a la **granja de Tobías** (equipo ↔ granja desde la pantalla de Mascotas). Migración save v13.
- **Heridas**: a 0 PV una mascota queda herida (no combate ni cuenta como aliada) hasta curarla; nunca muere.
- **Curar mascotas**: objetos (pociones, vendajes, hierbas, Ceniza vital, Pluma de fénix), habilidades de curación y **Plegaria de vida** (Clérigo), posada, cuidador y regeneración lenta al caminar. Menú de batalla con objetivo mascota.
- **Mapa**: ajuste «Mascotas que me siguen» (Ninguna / 1 / Todas, por defecto 1); las que se ven te siguen en fila.
- **Marcador de turnos** nuevo: ronda actual sin repeticiones + 2 de la siguiente, transición suave, color por bando, nivel y toque para ver la ficha.

## v0.18.2 · 2026-11-28 — Velocidades de movimiento

- Desaparece la velocidad «Rápida» antigua (demasiado rápida). Ahora: **Rápida** = la antigua Normal (0,17 s/casilla), **Normal** = la antigua Lenta (0,225 s, por defecto) y **Lenta** nueva (0,29 s). Tu ajuste guardado se traslada solo para que sigas a la misma velocidad.

## v0.18.1 · 2026-11-28 — Sin espíritu guía

- Quitado el destello/luciérnaga que flotaba por delante guiando al objetivo (y su ajuste). El cristal violeta y el anillo de runas siguen marcando la meta de la misión.

## v0.18.0 · 2026-11-28 — Mapas de pergamino y viaje rápido

- **Mapa de zona cartográfico** (`gfx/carto.ts`, `ui/zoneMap.ts`): el terreno real dibujado como mapa de fantasía sobre pergamino: relieve sombreado, agua con orilla y olas, caminos con borde, puentes con tablones, copas redondeadas con sombra, pinos, palmeras, cactus, picos de montaña, tejados con cumbrera y muros de roca con rayado en cuevas y mazmorras. Niebla integrada: lo no explorado queda como pergamino en blanco, lo recordado en sepia. Marco ornamental, rosa de los vientos, barra de escala, insignias vectoriales (`gfx/mapIcons.ts`) para gente, tiendas, cofres, minerales, misiones, salidas, mascotas y peligro con **leyenda y filtros de capas** (se recuerdan), etiquetas con fondo que no se cortan ni se pisan, zoom y arrastre con inercia, marcador del jugador animado, **ruta de misión punteada** y vista previa de la ruta al tocar un punto.
- **Minimapa redondo** más grande (104 px) con marco dorado, el mismo mapa cartográfico con niebla, puntos de interés, flecha en el borde hacia el objetivo y norte marcado. Ajuste «Minimapa gira con la cámara».
- **Mapa del mundo / atlas** (`gfx/atlas.ts`, `ui/worldMap.ts`): biomas en acuarela con transiciones suaves y decorado de tinta, caminos entre zonas conectadas, símbolos de aldea, pueblo, ciudad, cueva, mazmorra, ruinas y campamento, puntos de viaje destacados, bruma en lo inexplorado, tu posición y el objetivo de misión, zoom y arrastre suaves y **ficha de lugar** (nombre, bioma, nivel, qué hay, ruta y coste).
- **Viaje rápido** a zonas ya visitadas (`game/world/fastTravel.ts`, `Game.fastTravel`): botón «Viajar» en la ficha. Coste: 1 h (25 turnos) y 2 monedas por tramo; gratis y el doble de rápido entre aldeas, pueblos y ciudades. No en combate, ni dentro de cuevas o mazmorras, ni a sitios sin visitar o sin camino conocido. Llegas al punto seguro con compañero, mascota y escolta; al llegar puede saltar un evento de viaje como siempre. Transición: la ruta se dibuja sobre el pergamino con tu marcador moviéndose, la cámara lo sigue y un fundido suave da paso a la zona (toca para saltarla).
- Tests: `tests/atlas.test.ts` (rutas, coste, reglas, atlas, capas, geometría, `Game.fastTravel`).

## v0.17.1 · 2026-11-28 — Menú de batalla rehecho y propiedades al mantener pulsado

- **Hoja de Habilidad/Objeto/Mascota** anclada justo sobre la barra de botones (sin solaparse con el estado del grupo, que se oculta limpio mientras está abierta): altura máxima ~38 % de la pantalla con scroll interno y desvanecido en los bordes, rejilla de 2 columnas con nombre completo (hasta 2 líneas, sin «…»), insignias de coste/recarga/cantidad, **pestañas por categoría** (Ataque/Magia/Apoyo/Ultimate; Curar/Ofensivos/Otros; solo las que tienen contenido; recuerda la última), elementos no utilizables atenuados con el motivo, cierre tocando fuera, con Esc o arrastrando la cabecera hacia abajo. No crece aunque haya muchas más habilidades u objetos.
- **Propiedades al mantener pulsado (350 ms, vibración + destello)** sobre habilidades, hechizos, objetos, órdenes de mascota, estados alterados, el ataque, Huir y combatientes: tarjeta flotante con descripción, objetivo, coste y recarga, **efecto numérico con dados** (`Daño 1d8+3 fuego`, `Cura 2d4+2`, `CD 13 salvación DES`, `Ataque +5`), rango mín–máx y media, estados con probabilidad y duración, chips verde/rojo/ámbar. Soltar la cierra sin ejecutar. Calculado con tus estadísticas reales (característica, nivel, equipo, talentos) en `game/battle/describe.ts` (pura). También en la **Mochila, la Ficha (habilidades y talentos) y la Tienda**.
- **Menú principal**: botón activo marcado, atajos 1-5 y Esc, vibración, **Huir con confirmación** y probabilidad estimada (`fleeChance`), barra «Elige objetivo ✕ Cancelar» pequeña, estado del grupo en una sola línea por miembro con ▶ turno actual, iconos de estado pulsables y nivel.
- **Nivel de cada combatiente** en la etiqueta sobre su cabeza («Araña · Nv 3», verde/ámbar/rojo según la diferencia con tu nivel en enemigos), en el panel del grupo y en la ficha ⓘ (`levelOf`, `levelTone`).
- Tests: `tests/v017.test.ts`.

## v0.16.0 · 2026-11-28 — Batalla limpia, etiquetas sobre cada combatiente y criaturas distintas

- **Escenario de batalla limpio** (`battle3d.ts`, `terrain.ts` con `BuildOpts.battle`): la zona de combate es suelo liso (sin «tablero»: color con ruido suave, relieve plano) con detalles pequeños según bioma (hierba, flores, guijarros, setas y juncos en pantano, nieve, arena); nada de rocas, árboles ni muros delante: el decorado vive al fondo y a los lados lejanos. **Sin braseros, antorchas, fogatas ni lámparas** ni luces amarillas (antes los biomas exteriores se construían como «mazmorra» y heredaban sus braseros). Variantes de suelo por bioma del mundo (nieve, desierto, pantano). Cuevas, criptas y galerías: pared de roca y estalactitas al fondo, luz fría suave y cristales pequeños. Iluminación propia: luz clave (sol/luna según la hora heredada), relleno y dos contraluces fríos; sin halos de fuego. Conserva hora del día y clima.
- **Etiquetas sobre cada combatiente** (`battleScene.drawLabels`, `ui/labelLayout.ts`): nombre + barra de PV fina (color por porcentaje, estela de daño) + estados como iconos, ancladas a la cabeza proyectada del modelo (su punto más alto real), tamaño constante en pantalla, separación automática para que no se solapen, movimiento suave, siempre sobre la escena. Los objetivos elegibles se resaltan con placa de color. Formaciones de 2, 3 y 4 enemigos en zigzag, con los modelos algo menores cuando son muchos.
- **Criaturas distintas por especie y forma** (`data/petforms.ts`, `gfx/world3d/petform.ts`, `PetTraits` en el esquema): rasgos deducidos de etapa, elemento, rama y id (o escritos a mano en `look.traits`). Crías: pequeñas, redondas, cabeza grande. Jóvenes: cuernos, adorno del lomo por elemento (llamas, aletas, hojas, placas de roca, cristales, rayos, pinchos) y punta de cola propia. Finales: mayor tamaño, coronas o astas, alas, armadura, aura (brasas, halo, orbes, volutas). Las ramas hermanas se diferencian en complexión, alas, armadura o cuernos. Las ✨ raras cambian de paleta y brillan. Se aplica al mapa, la batalla, los retratos y la pestaña 🧬 Evoluciones.
- Tests: `tests/v016.test.ts` (mallas distintas por forma y cadena, tamaño creciente, ramas distintas, rarezas, escenario sin obstáculos ni fuegos, separación de etiquetas).

## v0.15.1 · 2026-11-28 — Conversaciones y misiones con historia, más mascotas, más poderes

- **Diálogos más vivos**: retrato 3D con emoción (😊😠😨...) que reacciona, texto con efecto de máquina de escribir (tócalo para saltarlo), opciones con icono y chips de tirada (`🎲 Persuasión · CD 12 · 65 %`, coloreados por probabilidad), **personalidad** por PNJ (amable, seco, charlatán, desconfiado, solemne, bromista, según su oficio) y **saludos** distintos por hora, reputación, misión activa/lista, **memoria** de charlas anteriores y reacciones a tu clase, trasfondo y nivel (`game/dialog/greeting.ts`, textos en `data/worldgen/dialogos.ts`; la memoria va en banderas, sin cambiar el guardado).
- **Misiones con giro** (`data/worldgen/misiones.ts`, `procgen/quests.ts`): **cadenas de 2-3 pasos** (investigación: encargo → testigo → pista → confrontación; rastro de bestia: huellas → manada → líder; recado de ida y vuelta entre dos asentamientos) con PNJ reales de otro pueblo, texto coherente con el bioma, recompensas escaladas (la última da más y un 🍬), **rescate** y **recolección con riesgo** (2 objetivos), y **finales alternativos** al entregar (honesto / regatear / trofeo / vender / callar...) que cambian oro, XP, actitud del PNJ y el diario. Diario: paso actual («🔗 Paso 2 de 3» con barra), 🧭 pista de dónde ir, historia con lo hecho y el final elegido. Campos nuevos opcionales en `QuestDef`: `clue`, `chain`, `endings`.
- **Mascotas**: más criaturas salvajes (aparición 25→40 %, hasta 4 a la vez, a veces 2 al entrar), elegidas por rareza, bioma y **hora** (sombra/hielo de noche, luz/fuego/planta de día), **variantes raras ✨** (1/40; otros colores, +8 % de estadísticas), **crías cerca de evolucionar** (30 % salen un nivel antes), aviso discreto al acercarte, **huevos** 🥚 (objeto, cofres, eventos) y 3 eventos al viajar nuevos (nido, criador ambulante, cría herida). **🍬 Caramelo de experiencia** (tiendas, cofres, eventos; botón en la ficha y el establo). Pantalla **🧬 Evoluciones**: tus mascotas con lo que les falta y el árbol de cada especie con sus condiciones. La evolución gira en 3D con brillo.
- **Poderes**: 5 habilidades más por clase (hasta nivel 20, con 2 ultimates por clase), efecto **combo** (`combo: { status, dice }`: daño extra si el objetivo ya sufre un estado), 16 armas con **efecto al golpear** (`weapon.onHit`: daño elemental y/o estado), accesorios por clase, pociones, pergaminos de ataque (bola de fuego, rayo, luz sagrada, ventisca), bombas (sagrada, humo, brea) y runas de combate (filo, guardia, acierto, dragón); a la venta en alquimistas y magos generados y en los cofres. El compañero usa pociones y bombas de tu mochila.
- Tests: `tests/v0151.test.ts` (balance de habilidades por clase, combos, armas con efecto, mascotas, diálogos, cadenas y finales).

## v0.15.0 · 2026-11-28 — Movimiento fluido y HUD pulido

- Movimiento: pasos continuos con aceleración/frenado suaves y velocidad constante al encadenar (sin parones con joystick ni rutas), visual con seguimiento amortiguado (esquinas redondeadas), giro del modelo y cámara amortiguados, animación de caminar ligada a la velocidad real, seguidores a la misma cadencia. Ajuste «Velocidad de movimiento»: Lenta (por defecto, ≈62 % de la anterior) / Normal / Rápida.
- HUD: retrato circular con insignia de nivel, barras con brillo, estela de daño, destello al curar y alerta con poca vida; minimapa con marco y «N»; barra inferior con iconos vectoriales, estado activo, insignia y ondas táctiles en todos los botones; joystick, botón Interactuar y zoom refinados; safe areas laterales; encabezados y menú más cuidados.

## v0.14.0 · 2026-11-28 — Casas con interior, escoltas, eventos al viajar y batalla más viva

- **Interiores de casas**: cada edificio de las aldeas, pueblos y ciudades generados tiene puerta (un carácter de salida extra, letras griegas α-ο) y un interior entrable, generado por semilla (`procgen/interiors.ts`, puro y con tests): habitaciones con muebles 3D (cama, mesa, chimenea con fuego, estanterías, barriles, mostrador, yunque, altar, alfombras), cofres con botín por nivel y siempre alcanzables. Las tiendas, la posada, la herrería, el alquimista, el templo, el gremio, la torre de magos y la trastienda están **dentro** de su edificio, con su residente (a veces un cliente); las casas corrientes tienen un vecino con su oficio y un vecino con un favor que reparte misiones. Datos en `src/data/worldgen/casas.ts`. Las casas fijas de Brumaroja y Puerto Ceniza ya eran entrables; la casa del alcalde y la taberna tienen ahora un cofre.
- **Techo recortable y luz cálida**: al entrar, un techo de madera cubre la sala y se desvanece; el interior usa luz cálida de hogar (hogueras, ámbar) en vez de la oscuridad de las mazmorras, y la cámara se inclina hacia el centro de la sala. **Transición suave** al cruzar cualquier puerta o salida (fundido).
- **Misiones de escolta**: nuevo objetivo `escort` (misiones generadas y evento del viajero herido). El PNJ protegido te sigue por el mapa (con barra de vida), sale en las batallas como aliado que los enemigos pueden atacar, y la misión **falla** si cae (queda en «Hechas» como fallida y no se repite). Al llegar al destino la escolta se da por cumplida y se cobra con el alcalde de allí.
- **Eventos al viajar con elecciones** (`src/data/events`, `game/world/travelEvents.ts`): viajero herido (puede pedir escolta), mercader ambulante, emboscada, tesoro oculto, tormenta y santuario. Diálogos con tiradas de d20 (CD +½ nivel de la zona) y recompensas escaladas al nivel de la zona (±1 del jugador). Efectos nuevos de diálogo: `hurt`, `restore`, `ambush`, `treasure`, `escort`; `perLevel` en oro y XP.
- **Batalla**: animaciones propias por familia de enemigo (goblinoides nerviosos con doble puñalada, no-muertos rígidos que se desmoronan, bestias que saltan, arañas que se alzan y se vuelcan, orcos con mazazo pesado), **jefes con entrada** (emergen y rugen) y **rugido de cambio de fase**. **Información de combatientes**: mantén pulsado un combatiente (o toca ⓘ y luego a uno) para ver nombre, nivel, familia, PV, CA, estados, debilidades, resistencias e inmunidades. El panel de victoria ya usaba las fichas de botín (`lootSummary`).
- **Partidas**: save v12 (`escort`). Los asentamientos que ya generaste en una partida antigua no tienen casas con interior (solo los nuevos).
- Tests nuevos: `tests/interiors.test.ts`, `tests/travel.test.ts`, `tests/battle_v014.test.ts`.

## v0.13.0 · 2026-11-28 — Sombras reales, bloom, cuevas orgánicas y ciclo de día y noche

- **Rendimiento**: contador opcional (Ajustes → «Contador de fps», oculto por defecto) con fps, llamadas de dibujo, triángulos, chunks dibujados/cargados, resolución, calidad y memoria JS. Recorte por frustum por chunk (`cull.ts`), detalle por distancia (decorado diminuto y objetos medianos sólo cerca; árboles lejanos con malla de menos polígonos `@lo`), lista de chunks en caché, luces y búferes reutilizados (sin asignaciones por fotograma). **Calidad adaptativa con histéresis** (`AdaptiveQuality`): si los fps caen baja primero la resolución dinámica (hasta 75 %) y luego el nivel; si se mantienen altos varias ventanas, los recupera, sin pasar nunca del nivel elegido, y cada bajada tras una subida reciente alarga la espera. Ya no sobrescribe el ajuste del jugador.
- **Sombras reales (calidad Alta)**: mapa de sombras con PCF suave (5 toques bilineales), matriz de luz ajustada a texeles (sin «nadar»), de personajes, árboles, casas y muros según el sol de día y la luna de noche. En Media/Baja, sombra blanda alargada y desplazada según la dirección de la luz + oclusión en el color del terreno.
- **Bloom a pantalla completa (Alta, opcional en Ajustes)**: escena multimuestreada (4x MSAA) → umbral → desenfoque separable a 1/2 y 1/4 de resolución → composición con viñeta suave; más fuerte de noche y en cuevas.
- **Cuevas y mazmorras**: los muros en bloque biselado se sustituyen por roca orgánica redondeada (piel suave de 4x4 por casilla con ruido determinista por semilla, pie y corona redondeados, musgo y humedad), suelo de cueva irregular y suave, estalactitas, estalagmitas, cristales luminosos de varios tonos (pulsan), antorchas clavadas en la roca y braseros con llama (luz parpadeante + chispas), bruma baja y la lámpara del héroe ilumina las paredes cercanas.
- **Día y noche visibles** (`daycycle.ts`): el sol cruza el cielo de este a oeste y de noche la luz y las sombras pasan a la luna; amanecer y atardecer coloreados (cielo, niebla, luz y resplandor en el horizonte), estrellas que titilan, luna con halo, luciérnagas de noche en bosques y pantanos, ventanas de las casas encendidas de noche (cristal oscuro de día). **La batalla hereda la hora** (cielo, luna, estrellas, ventanas y sombras) del mapa.
- Ajustes nuevos: «Resplandor (calidad alta)» y «Contador de fps». Tests nuevos en `tests/gfx_v013.test.ts` (frustum, LOD, calidad adaptativa, ciclo de día, sombras, roca).
- Notas técnicas: un `sampler2DShadow` necesita siempre una textura con comparación enlazada en su unidad (si no, WebGL falla con «dos texturas de distinto tipo»): `initWorldSamplers` deja una de relleno en la unidad 2 en el mapa, la batalla y los retratos.

## v0.12.1 · 2026-11-28 — Cámara con dos dedos y niebla de exploración

- **Cámara (como los mapas móviles)**: pellizco = zoom continuo; torcer con dos dedos = girar (el mundo sigue a los dedos, con inercia ligera); arrastrar con dos dedos arriba/abajo = inclinar (con límites). Un dedo solo toca para caminar/interactuar, ya no gira. Doble toque con dos dedos o el botón ⟲ recentran. El joystick sigue la cámara. Ajustes: «Cámara: invertir giro», «Cámara: sensibilidad» (Baja/Media/Alta) y «Recentrar cámara». Lógica pura en `src/engine/gestures.ts` con tests.
- **Niebla de exploración 3D**: lo desconocido se cubre de bruma oscura y volumétrica (ruido animado + dos láminas flotantes) con bordes suaves que se despejan al acercarte; lo explorado queda atenuado (se ve el terreno, no los enemigos/PNJ lejanos). Radio de visión según clase, hora y zona, con línea de visión en mazmorras y cuevas. Una textura de visibilidad de 1 texel por casilla se sube solo cuando cambia (nada por casilla en cada fotograma). Minimapa y mapa grande muestran solo lo explorado. Se guarda (save v11, `world.explored`). Ajustes: «Niebla de exploración» Sí/No. Aldeas e interiores no tienen niebla.

## v0.12.0 · 2026-11-28 — Música y ambiente procedurales

- **Música generada por código** (WebAudio, sin ficheros: el APK no engorda): una pieza distinta por bioma y lugar (campiña, bosque, montaña, nieve, costa, desierto, ciénaga, aldea, ciudad, puerto, campamento, ruinas, interior, cueva, cripta y sala de jefe), con fundido cruzado al cambiar de zona, variaciones por semilla de partida y más lenta/grave de noche.
- **Batalla**: música normal, oscura (cuevas, mazmorras, ciénaga) y de jefe; el tempo y la percusión suben según avanza el combate. Fanfarrias breves de victoria y derrota.
- **Ambiente**: viento, agua, pájaros de día, grillos de noche, goteo en cuevas y fuego en aldeas/campamentos.
- **Efectos nuevos**: pasos según el suelo, clic suave de interfaz, compra y sonido de botín por rareza.
- **Ajustes**: Sonido general, Música, Efectos y Ambiente por separado. Silencio al pasar a segundo plano; el audio arranca con el primer toque.
- Lógica de composición pura y con tests (`tests/music.test.ts`); datos en `src/data/music`.

## v0.11.0 · 2026-11-28 — Todo en 3D suave, señalización diegética e interfaz nueva

- **Adiós al 2D**: eliminados el renderizador 2D, el respaldo 2D del mapa, los sprites de personajes/criaturas/mascotas, los tiles pixel art y el sistema de partículas 2D. Sin WebGL 2 se muestra un mensaje claro. Menos código y APK más ligero.
- **Geometría y luz suaves**: primitivas redondeadas con normales por vértice (elipsoides, cajas biseladas, revoluciones, cápsulas, cintas), árboles/rocas/arbustos orgánicos, casas con bisel y esquinas redondeadas, tejados con tejas, relieve de curvas suaves, cielo con degradado, nubes y estrellas, luz envolvente con contraluz, halos de luz, MSAA y faldón de terreno fuera del mapa. El héroe tapado se ve como silueta translúcida.
- **Modelos animados**: todos los personajes, PNJ, compañeros, mascotas, enemigos y jefes son modelos 3D con idle, caminar, atacar (melee, lanzar, arco, bestia), recibir golpe, morir, celebrar y defender. Cada una de las 8 clases tiene sombrero/casco, capa y arma propios.
- **Batalla 100 % 3D**: escenario del bioma con cielo, combatientes animados, sombras, auras de estado, anillos de turno/objetivo, cámara suave sin zoom brusco, proyectiles 3D con estela, partículas luminosas por elemento, explosiones, curación, mejoras, críticos, onda de choque, hit-stop, números flotantes con estilo y desintegración 3D con borde brillante.
- **Señalización diegética**: cristales giratorios sobre PNJ (misión, entrega, tienda, peligro), chispas en cofres y vetas, anillos de runas en salidas y destinos y un espíritu luminoso que guía hacia la misión seguida (opcional en Ajustes). Fuera el haz de luz, la flecha y los ❗/💬 planos; el nombre de zona es una pastilla pequeña.
- **Interfaz nueva «Pergamino y cristal»**: paneles de cristal, hojas inferiores deslizables para Mochila/Ficha/Misiones/Mascotas/Tienda/Ajustes, barra inferior compacta, menú principal y de batalla renovados, retratos 3D, iconos de objetos vectoriales, animaciones de entrada.
- **Rendimiento**: calidad Baja/Media/Alta (Media por defecto, baja sola si caen los fps), instancing, retratos cacheados.
- Ajustes: desaparecen «Gráficos» y «Volumen 3D». Sin cambios de guardado.

## v0.10.0 · 2026-11-28 — Mundo en 3D («Brumavela» + Ecos del Abismo)

- **Gráficos 3D (WebGL2, sin librerías)** en `src/gfx/world3d/`: las casillas de cada zona (a mano o generadas) se extruyen a terreno con relieve suave, **agua animada con orillas y espuma**, árboles, pinos, palmeras, rocas, montañas por altura, casas con tejado a dos aguas y ventanas, muros, antorchas, faroles, hogueras y cristales (con luz puntual), vegetación que se mece con el viento, AO horneado y sombras suaves bajo las criaturas, niebla y luz por **bioma y hora del día**, partículas ambientales (polen, luciérnagas, nieve, polvo, esporas) y «ver a través» de lo que tapa al jugador.
- **Criaturas low-poly animadas** (humanoides por clase con sombrero/casco/capa, cuadrúpedos, arañas, serpientes, voladores, medusas, escarabajos y brotes), compañero, mascota, PNJ con ❗/❓ y nombre, cofres, vetas brillantes y botín con el color de su rareza. Etiquetas y números flotantes proyectados.
- **Cámara inclinada** con giro (arrastra con un dedo o botón ↻), zoom (pellizco/botones/rueda) y seguimiento suave; el joystick y las teclas siguen a la cámara. **Toca una criatura u objeto** para ir hasta él.
- **Ajustes → Gráficos** (3D / 2D clásico, con respaldo automático si falla WebGL) y **Calidad** Baja/Media/Alta (Media por defecto; **baja sola** si los fps caen). Batalla: el escenario del bioma es un diorama 3D con los sprites de siempre encima.
- **Jugabilidad**: botón contextual **Interactuar** (hablar, abrir, minar, recoger), haz de luz y flecha 3D hacia la misión, **4 clases nuevas** (Bárbaro, Explorador, Druida y Bardo, con habilidades, talentos y equipo), **ríos, puentes y costas** en el mundo procedural, **eventos al viajar** (bolsa, frasco, manantial, emboscada), exportar/importar también desde el menú principal, joystick activado por defecto en instalaciones nuevas.
- Sin cambios de guardado.

## v0.9.5 · 2026-11-27 — Fichas de botín

- Al ganar una batalla, el botín sale como fichas con icono, color de rareza y destello.

## v0.9.4 · 2026-11-27 — Botín, economía, comercio y +130 objetos

- **Objetos**: ~135 nuevos (armas por clase y nivel hasta 19, armaduras y escudos por clase, anillos y amuletos, pociones, elixires, pergaminos, **bombas** con estados, comida, materiales, minerales, hierbas y objetos de misión). Requisitos de **clase y nivel** (`classes`, `reqLevel`), 7 iconos nuevos (varita, lanza, ballesta, bomba, lingote, pergamino, llave).
- **Rarezas con afijos con nombre** («Feroz Hacha de guerra del Oso»), **conjuntos** de 4 piezas (Bastión del Alba, Sombra de Ónix, Vestiduras del Cometa, Vigilia Solar) y de 3 (Furia del Dragón) con bonos a 2/4 piezas, y **únicos de jefe** siempre legendarios (Gruñaz, Mórgala, Velkar y jefes generados).
- **Botín**: tablas por bioma (`drop_<bioma>`), jefes con equipo raro o mejor y un único casi garantizado, favorece el equipo de tu clase, cofres cerrados con más suerte; destello y texto de rareza al recoger, ✦ en el resumen de batalla.
- **Oro y XP**: oro × (1 + 6 % por nivel) × dificultad (enemigo por encima de tu nivel paga hasta +50 %, por debajo casi nada); bonus de XP por grupos numerosos (hasta +40 %) y jefes (+25 %). Sumideros: mejora de equipo +1..+3 en herreros, bolsa misteriosa y posada.
- **Comercio**: herrería, alquimia, armería, arcanos y **mercado negro** en pueblos y ciudades generados; stock rotativo por semilla y tiempo; reputación (hasta −10 % por lo gastado); **recompra**, filtros por tipo, orden, flechas ▲▼ y 🔒, **venta de basura**.
- Sin cambios de guardado (campos opcionales `plus` y `buyback`).

## v0.9.3 · 2026-11-27 — Batalla más espectacular

- **Ataques con carácter**: tajos con estela, estocadas, golpes contundentes con onda de choque y salto, garras, flechas con trayectoria en arco, proyectiles y **explosiones por elemento** (fuego, hielo con esquirlas, rayo quebrado, veneno, luz sagrada, sombra, arcano); carga de energía al lanzar y salvas a varios objetivos.
- **Impacto**: hit-stop corto, sacudida, destello, deformación del sprite; **críticos** con estrella, destello de pantalla y doble tajo; vibración también al crítico propio.
- **Números de daño con estilo** (crítico dorado con pop, resistido gris, vulnerable naranja ↑, curación verde, fallo cursivo que se desliza), barras de vida con estela de daño y color por nivel.
- **Curaciones** con columna de luz, **mejoras** con aura de anillos, entrada de enemigos (los jefes caen con temblor y destello), muerte con destello y desintegración (más larga en jefes), aura de color bajo los pies según el estado.
- **Escenarios**: parallax suave, partículas ambientales por bioma en dos capas (hojas, nieve, brasas, esporas, niebla, burbujas, polvo), viñeta y tinte de iluminación. Código en `gfx/battleFx.ts` (lógica pura, con tests) y `ui/battleFxDraw.ts`.

## v0.9.1 · 2026-11-27 — Mascotas: especies, evoluciones ramificadas y poderes

- **42 especies** (antes 15) con sprites nuevos (zorro, pájaro, serpiente, escarabajo y medusa) y dos tipos nuevos, **hielo** ❄️ y **rayo** ⚡ (8 tipos con su tabla de eficacia). Hábitats también en el mundo procedural: `bioma:<id>` (nieve, montaña, costa, desierto, pantano, bosque, pradera) y `lugar:<cueva|mazmorra|ruinas>`; las etapas 2 y 3 sólo salen en zonas de nivel 8+ y 16+.
- **Evoluciones ramificadas**: por nivel, **vínculo** (p. ej. Escarchín → Auroral con vínculo 60), **naturaleza** (Venenal → Sombralisco) u **objeto** (piedras de trueno, escarcha y solar, que se compran en el establo). Si hay varias ramas, eliges el camino. Más líneas de etapa 3 (Montañón, Cristalón, Noctámbulo, Serafón…).
- **~36 movimientos nuevos** por tipo con estados (ralentizar, aturdir, veneno, sangrado, quemar), golpes múltiples, drenaje de vida, limpiar estados y apoyo al jugador (+CA, +daño, +ataque). Aparecen en ✨ Habilidad → Órdenes a la mascota y la IA los usa sola.
- **Poderes pasivos** por especie en batalla: regeneración, cuidador (cura al jugador), furia, tenaz, vigía (+CA) y cazador.
- **Naturalezas** (8, ±10 % a dos estadísticas) y **vínculo** con 4 niveles (Amistosa, Leal: recargas −1 turno, Inseparable: resiste un golpe mortal por combate). Se sube luchando, ganando XP y **acariciando** (+3 cada 30 min).
- Nivel máximo 30 y crecimiento propio por especie. Ficha con naturaleza, poder, ramas y botón de piedra. Guardado v10 (migración: naturaleza a las mascotas existentes).

## v0.8.0 · 2026-11-27 — Mundo procedural por semilla

- **El mundo se genera al explorar**: la aldea, el bosque, el Paso Gris y Puerto Ceniza siguen siendo el núcleo; ahora tienen salidas extra (oeste/este/norte) hacia una rejilla de zonas generadas (radio 8) con la semilla de la partida (misma semilla = mismo mundo). Cada zona se crea al cruzar la salida y se **guarda en la partida** (migración v8→v9, `world.gen`).
- **Biomas** (en `src/data/biomes`): praderas, bosque, montañas, nieve, desierto, pantano y costa, con tiles nuevos (arena, cactus, palmeras, nieve, pino nevado, hielo, cieno, árbol seco, grava, peñas, tiendas de campaña, fogata, muros en ruinas), enemigos propios (lobo de las nieves, yeti, escorpión, momia, sapo, cangrejo, pirata, bandido, oso, jabalí), botín y materiales propios, tinte de color y ambiente. Los biomas vecinos son siempre compatibles (si chocan, un bioma «puente» los separa).
- **Lugares**: aldeas, pueblos y ciudades (casas, tienda, posada, herrero, templo/gremio y vecinos con nombre y rumores sobre sitios cercanos), campamentos con mercader, ruinas con tumbas, cofres y trampas, cuevas y mazmorras (reutilizan el generador de pisos; la mazmorra acaba en un jefe), cofres y minerales.
- **Niveles**: cada zona nace con el nivel del jugador ±1 y queda fijado; sus enemigos, cofres y jefe escalan a ese nivel (rarezas y afijos según nivel).
- **Misiones generadas** (matar, recolectar, visitar, entregar a un PNJ lejano y jefe de mazmorra) ligadas a zonas reales cercanas, con recompensa acorde. La guía GPS y la brújula funcionan también hacia zonas aún no descubiertas.
- **Mapa del mundo** (botón 🌍 en el mapa grande): zonas descubiertas, salidas sin explorar «?» y objetivo 📍.
- **Rótulo de zona** más pequeño y elegante, con iconos: 🛒 tienda, 💬 gente, ❗ misión, ⚔ peligro, ⛏ minerales.
- Tests nuevos (`tests/procgen.test.ts`): determinismo, coherencia de biomas, conectividad, niveles ±1, serialización/migración y misiones completables.

## v0.7.0 · 2026-11-27 — Batalla por turnos estilo Final Fantasy

- **Escena de batalla aparte** (vista lateral): tu grupo (jugador, compañero y mascota) a la derecha, los enemigos a la izquierda, sprites ampliados con respiración y fondo pixel art según la zona (pradera, bosque, montaña, cueva, cripta, galerías, puerto, aldea, interior). Se entra con una transición breve cuando un enemigo te ve o lo embistes.
- **Turnos por iniciativa** (DES + bonos; el lobo actúa antes que tú) con barra de orden compacta. Menú táctil en una línea: Atacar, Habilidad (con coste y órdenes a la mascota), Objeto (incluye la Runa de vínculo), Defender y Huir. Sin casillas ni alcance; hechizos de área = todos los enemigos; curas y mejoras eligen aliado.
- **Animaciones**: el atacante avanza y vuelve, destello, números flotantes, partículas por tipo de daño, desintegración al morir, sacudida suave y mensajes cortos con el nombre de la acción. Sin carteles grandes, zoom de cámara ni tarjeta de duelo.
- Compañero y mascota actúan solos; jefes con fases e invocaciones, estados, resistencias, talentos, XP escalada, botín, misiones, huir con tirada y muerte/respawn siguen las reglas de siempre. Al ganar el enemigo sale del mapa; al huir vuelves con 8 turnos de inmunidad.
- Ajustes: «Velocidad de batalla» (Normal/Rápida) sustituye a «Velocidad del combate»; «Efectos de batalla».
- Lógica de batalla separada y testeable (`src/game/battle`, sin DOM) con tests nuevos. Eliminado el combate táctico del mapa (movimiento por casillas, tarjeta de duelo, barra de turnos, cinemática de cámara, registro de combate). El guardado no cambia (sin migración).

## v0.6.0 · 2026-11-27 — Volumen pseudo-3D

- Muros, paredes, tejados, árboles, pinos, arbustos y rocas se dibujan con altura (cara frontal oscura + cara superior clara, luz arriba-izquierda) y se ordenan por fila: lo alto tapa lo de detrás y personajes/enemigos/mascotas pasan por delante o detrás.
- Sombras suaves proyectadas abajo-derecha bajo objetos altos y personajes; oclusión ambiental junto a muros y objetos; degradado vertical de luz y viñeta suave; agua con ondas y destellos.
- Todo lo estático va en caché por zona; por fotograma solo entidades y agua (sin shadowBlur). Compatible con oscuridad, halo de luz y día/noche.
- Ajustes: «Volumen 3D» Sí/No (por defecto Sí). Jugabilidad, coordenadas y colisiones sin cambios.

## v0.5.9 · 2026-11-27 — Misiones sin avisos y enemigos a tu nivel

- Quitados los avisos de misión (nueva, progreso) que salían en pantalla; la línea de abajo y el menú 📖 las muestran.
- Los encuentros aleatorios salen a tu nivel ±1 (vida, ataque, daño y CA escalan); los jefes no se escalan.
- Añadido `CLAUDE.md` con el contexto del proyecto para nuevas sesiones.

## v0.5.8 · 2026-11-24 — Menú de misiones claro y desplegable cuadrado

- **Menú de misiones rehecho (📖):** cada misión en curso muestra la tarea de ahora resaltada (▶),
  las hechas (✓) y las que faltan (○) con «Tienes 2 de 5» y una barra, **dónde ir** con la ruta
  desde donde estás («Aldea de Brumaroja → Bosque Sombrío»), la recompensa y los botones
  «Seguir» e «Historia». Pestañas En curso / Hechas, y «Misiones nuevas» con a quién hablar.
  El botón 📖 de la barra muestra ❗ si hay una misión lista para entregar.
- **La lista de misiones de arriba desaparece**: queda una sola línea abajo, sobre la barra
  («⚔ Goblins 0/5 · Bosque Sombrío (+1)»), que abre el menú al tocarla.
- Quitado el enlace a las misiones de la Ficha.
- Arreglado: el desplegable de habilidades se salía por la derecha; ahora ocupa justo el ancho de
  la barra, con dos columnas iguales.

## v0.5.7 · 2026-11-24 — Barra con accesos directos y desplegable de habilidades

- Barra inferior de exploración en una línea con accesos directos: ⏳ Esperar, ✨ Habilidad,
  🎒 Mochila, 📜 Ficha, **📖 Misiones** y **⚙ Ajustes** (sustituyen al botón ☰ Menú; Esc/Atrás
  siguen abriendo la pausa).
- **Habilidades en un desplegable** pegado a la barra (rejilla de 2 columnas con icono, nombre y
  coste): se cierra al elegir y al tocar el mapa. Incluye la poción rápida y, en combate, Correr,
  Vincular y Órdenes. Ya no hay botones redondos sueltos por el mapa.
- Los pasos que te quedan (👣) salen como insignia sobre «Terminar»; desaparece la pastilla
  flotante del centro.
- Ajustes, dentro de una partida: Guardar partida, Cómo se juega y Guardar y salir al menú.
- Arreglado: los botones de zoom se veían por encima de las pantallas completas.

## v0.5.6 · 2026-11-24 — Menú de combate en una línea

- El menú de «Tu turno» pasa de dos filas a **una sola línea**: Atacar, Habilidad, Objeto,
  Defender, Huir y Terminar. Correr, Vincular y las órdenes a la mascota están dentro de
  «Habilidad». El movimiento 👣 y la acción salen en una pastilla pequeña sobre el menú.
- Quitado el cartel grande «TU TURNO» (queda un sonido suave y una vibración corta).

## v0.5.5 · 2026-11-24 — Sin recuadro «En combate»

- Quitado el recuadro rojo «⚔ En combate» que se quedaba arriba a la izquierda durante la pelea.

## v0.5.4 · 2026-11-24 — Sin banner de combate

- Quitado también el cartel grande «⚔ ¡COMBATE!» al empezar un combate (queda sólo un sonido suave).

## v0.5.3 · 2026-11-24 — Sin banner de victoria

- Quitado el cartel grande de «¡VICTORIA!» al acabar el combate. La experiencia (y el oro) salen
  pequeños, flotando sobre el personaje, como al recoger algo.

## v0.5.2 · 2026-11-24 — Mensajes de combate abajo

- La tarjeta de duelo, el cartel de acción y el registro van ahora **abajo, pegados a los botones
  de combate**, en una pila que no tapa el mapa. La tarjeta es una tira fina de dos líneas
  (retratos, acción, d20, cuenta, resultado y daño con su icono).
- Mientras hay tarjeta o cartel, el registro se esconde (no se apilan tres cosas).
- En combate la cámara reserva ese espacio para que el personaje no quede tapado.
- «▶ Siguiente» y «⏩ Saltar ronda» comparten la misma fila inferior.

## v0.5.1 · 2026-11-24 — Retoques de interfaz

- Quitado el zoom de acercamiento a cada golpe en combate (feo): la cámara ya no se acerca ni se desplaza.
- Las misiones desaparecen del todo durante el combate.
- Menos flechas: ya no hay flechas doradas hacia cada salida. Queda sólo la brújula verde de la
  guía de misión (desactivable). Los rótulos de salida sólo salen cuando estás cerca.
- Mensajes de combate más breves: el cartel de acción y la tarjeta de duelo se cierran solos
  (antes en «Paso a paso» se quedaban hasta 60 s); las líneas del registro se desvanecen solas.
- Paneles de abajo rediseñados: dock fino de cristal en exploración, botones de habilidad
  redondos y pequeños, y menú de combate de dos filas (≈ la mitad de alto). Tarjeta de duelo
  más compacta. Un solo aviso al empezar la partida.

## v0.5.0 · 2026-11-24 — Combate cinematográfico y zoom del mapa

- **Tarjeta de duelo** (estilo Baldur's Gate 3) en cada ataque o hechizo: retratos, d20 rodando,
  «14 + 5 = 19 vs CA 16», Impacto / Fallo / ¡Crítico! / ¡Pifia! y daño con su tipo. Una acción con
  varios objetivos es una sola tarjeta con una fila por objetivo.
- **Registro de combate persistente** (últimas líneas, coloreadas por tipo, sin desvanecerse;
  tócalo para ver todo el historial).
- **Cinemática**: zoom de acción hacia el golpe, temblor, hit-stop y cámara lenta en críticos y
  golpes de gracia, viñeta, anticipación y embestida, banners ⚔ ¡COMBATE! y ¡VICTORIA! (con XP,
  oro y objetos) que se encadenan con la pantalla de subida de nivel.
- **Partículas por tipo de daño** (tajo, chispas, fuego, hielo, rayo, veneno, sagrado, sombra),
  proyectiles con estela, curaciones, iconos de estado, enemigos que se desintegran y botín que
  salta con el color de su rareza.
- **Sonido en capas** y ajustes **Efectos de combate** (Completos / Reducidos / Mínimos).
- Ritmo ajustable en `src/data/config/combat_pacing.ts`; ⏩ **Saltar ronda** con 3+ actores.
- **Zoom del mapa controlado por el jugador**: pellizco, botones + − ⟲, rueda y teclas; niveles
  enteros de ~8 a ~30 casillas, guardado en Ajustes. Alejar el mapa no delata enemigos lejanos.

## v0.4.2 · 2026-11-24 — Arreglo de misiones

- Arreglado: no se podían entregar «Carta para la Forja» (Garrik) ni «Tu primera captura»
  (Tobías): sus diálogos no tenían la opción «📜 Misiones».
- Test nuevo que comprueba que todo PNJ que da o recibe una misión puede gestionarla.

## v0.4.1 · 2026-11-23 — Movimiento por turno en combate

- Economía de acciones estilo D&D 5e / Baldur's Gate 3: en tu turno de combate tienes
  **movimiento (casillas) + 1 acción**. Moverte ya no gasta el turno.
- Movimiento por clase (datos): Guerrero, Mago y Clérigo 5; Pícaro 6. +1 con el talento
  «Pies ligeros» y el trasfondo Cazador. Ralentizado = la mitad.
- Casillas alcanzables resaltadas en azul; tocar más lejos avanza lo que puedas.
- Nueva acción **Correr** (doble movimiento) y botón **Terminar turno**. Contador
  «👣 3/5 · ⚔ Acción lista/usada»; los botones de acción se apagan al usarla.
- Enemigos, compañero y mascota se mueven varias casillas (animadas casilla a casilla) y
  atacan en el mismo turno. Lobo 7, arañas 5-6, zombi 2, jefes 4-5 (nuevo campo `movement`).
- «Cómo se juega» explica el combate nuevo y cómo capturar mascotas.

## v0.4.0 · 2026-11-23 — Combate turno a turno, misiones estilo WoW y mascotas a la vista

- **Combate turno a turno**: nueva opción «Velocidad del combate» (Paso a paso por defecto,
  Lenta, Normal). En paso a paso cada compañero, mascota y enemigo actúa de uno en uno y el
  juego espera a que pulses **▶ Siguiente** (o toques la pantalla).
- **Barra de turnos** bajo el HUD con retratos en orden, vida en miniatura y el actor en
  curso resaltado; anillo bajo sus pies y cámara que se acerca si está lejos.
- **Cartel de acción** centrado con lo que hace cada uno (con la tirada), dado animado
  también para los ataques enemigos, animaciones más lentas y números de daño más grandes.
- **Menú de acciones** en tu turno: Atacar (resalta a quién puedes golpear), Habilidad,
  Objeto, **Defender** (nuevo: +2 CA hasta tu próximo turno), Esperar, Huir, Vincular y
  Órdenes a la mascota. Aviso «TU TURNO». En combate, tocar el suelo mueve una casilla.
- **Seguimiento de misiones estilo WoW**: sólo texto bajo el panel, plegable, una línea por
  objetivo con progreso y zona; tocar sigue la misión, doble toque/mantener abre su ficha.
- **Mascotas**: las criaturas salvajes llevan 🐾 y la etiqueta «salvaje», siempre hay al
  menos una al entrar en su hábitat (hasta 3), Aurelión ya vive en la Cripta. Tobías regala
  3 Runas de vínculo y la misión «Tu primera captura» (nuevo objetivo `bind`). Mascotas de
  recompensa: Umbrín (Cueva), Destellín (Mórgala) y Aurelión (epílogo). El bestiario y la
  ficha dicen dónde vive cada especie o cómo se consigue.

## v0.3.1 · 2026-11-23 — Retoques

- Aviso de misión mínimo: una línea con icono, qué/cuántos y zona («⚔ Goblins 2/5 · Bosque Sombrío»).
- Guía de misión: brújula pequeña con icono y punta hacia el objetivo, sin distancia en casillas.
- Arreglado: las pantallas largas (Ajustes, etc.) no dejaban llegar a las opciones de arriba,
  por eso no se podía activar el joystick. Ahora se desplazan enteras.

## v0.3.0 · 2026-11-23 — Mascotas

- **15 criaturas originales** en 6 líneas evolutivas: Chispón → Brasalón → Volcandor
  (fuego), Gotín → Marejón → Tritonal (agua), Brotín → Ramaleón → Bosquerón (planta),
  Guijarrín → Roquedón (tierra), Umbrín → Umbracán (sombra) y Destellín → Aurelión (luz).
  Sprites pixel art propios, más grandes y con brillo en cada etapa.
- **6 tipos** con tabla de eficacia (x2 / x0,5); cada familia de enemigos tiene tipo.
- **23 movimientos**: daño a distancia o en área, estados, curar al jugador o a sí misma,
  escudos (+CA) y mejoras. Máximo 4; al aprender el quinto eliges cuál olvidar.
- **Tobías y el establo** junto al corral de Brumaroja: elige tu mascota inicial (fuego,
  agua o planta), deja o recoge hasta 8 mascotas, cúralas gratis. **Las que se quedan
  entrenan con el tiempo real** (tope de 8 horas por día y hasta tu nivel) y al volver ves
  cuánto han subido.
- **Criaturas salvajes** en el Bosque Sombrío, el Paso Gris y las mazmorras. **Runa de
  vínculo** (tienda, alquimista y botín de goblins): debilita a la criatura y pulsa 🔮; la
  probabilidad se muestra y sube cuanto menos vida le quede.
- **Combate**: la mascota lucha a tu lado con IA por tipos, los enemigos también la atacan,
  y si cae se recupera fuera de combate. Toca su barra 🐾 (o a ella) para darle órdenes.
- **Progresión**: XP por combate (tú ganas un 10 % menos mientras te acompaña), subida de
  nivel, movimientos nuevos y **evolución animada** que se puede detener.
- **Ficha de mascota** (mote editable, estadísticas, movimientos, línea evolutiva con
  siluetas) y **bestiario** de especies vistas y vinculadas.
- Guardado v8 con migración (sin mascotas y establo vacío para partidas antiguas).

## v0.2.1 · 2026-11-23 — Arreglos, diario, guía GPS y mapa grande

- **Joystick arreglado**: no recibía los toques (la capa del HUD los dejaba pasar al
  mapa). Ahora mueve en 8 direcciones, ataca si empujas contra un enemigo, se para al
  soltar, respeta la mano dominante y queda por encima de la barra de habilidades.
- **Diario de misiones nuevo**: lista de misiones en curso y completadas; al tocar una,
  ficha con historia, objetivos y progreso, recompensas, quién la da, a quién se entrega
  y dónde está el siguiente paso. Botón **Seguir esta misión** (★).
- **Guía de misión tipo GPS** (opcional en Ajustes): flecha verde animada con brillo,
  icono del tipo de paso (💬 ⚔ ✋ 📍) y distancia en casillas; al tener el objetivo a la
  vista, marcador flotante sobre el PNJ, el enemigo o la veta. Para «consigue X» guía a
  donde se consigue (vetas o enemigos que lo sueltan) o, si no se sabe, a quien te dio
  la misión. Sigue la misión elegida en el diario.
- **Mapa grande interactivo** al tocar el minimapa: zoom con dos dedos o −/+, arrastrar,
  salidas con nombre, PNJ con ❗/❓, cofres y vetas, enemigos en alerta, objetivo de la
  misión; toca un punto y pulsa **Ir**. En las mazmorras sólo se ve lo explorado.
- Cámara: margen extra abajo para que el jugador y su compañero no queden tapados por
  la barra de habilidades.

## v0.2.0 · 2026-11-21 — Fase A: personaje con identidad

- **Trasfondos** al crear el personaje (Soldado, Ladrón callejero, Erudito, Noble caído,
  Acólito y Cazador del bosque): bono a una característica, competencias, objetos y
  opciones de diálogo exclusivas.
- **Tiradas de habilidad en los diálogos** (Persuasión, Intimidación, Engaño, Perspicacia,
  Arcanos, Atletismo, Sigilo, Juego de manos) con el dado animado, CD y probabilidad
  visibles, éxitos críticos y desastres. Consecuencias reales: descuentos, oro, objetos,
  XP, pistas, peleas, actitud de los PNJ y aprobación de los compañeros.
- Casi todos los PNJ tienen ahora alguna decisión con tirada. **Dilemas**: el secreto del
  alcalde Ortun, Hal el desertor, el cultista encadenado y el relicario robado de la
  capilla; otros PNJ comentan lo que hiciste.
- **Talentos**: al subir de nivel eliges 1 de 3. 3 ramas por clase (Piromante,
  Criomante, Arcanista; Berserker, Guardián, Maestro de armas; Asesino, Envenenador,
  Acróbata; Sanador, Inquisidor, Guardián de la Luz) con efectos que cambian cómo se
  juega: suelo en llamas, hechizos que rebotan, contraataque, esquiva, robo de vida,
  golpes gratis al matar, desvanecerse, críticos que congelan o aturden...
- **Compañeros**: Sira (arquera, en La Jarra Roja) y Brann (mercenario, en El Faro). Luchan
  a tu lado, los enemigos también les atacan, comentan lo que pasa, aprueban o desaprueban
  tus decisiones y tienen misión personal. Mini barra de vida en el HUD.
- Ficha con trasfondo, talentos y habilidades sociales.
- Guardado v7 con migración (las partidas antiguas reciben los talentos pendientes).

## v0.1.0 · 2026-11-21 — Hito 7: historia completa y primera versión completa

- Trama principal de 7 capítulos: tras Gruñaz llegan las Galerías de Seda y Mórgala,
  la reja de las runas que abre la Cripta, el combate final contra Velkar el Nigromante
  y un epílogo en Brumaroja.
- Pantalla final con epílogo y estadísticas (nivel, tiempo, turnos, enemigos, jefes,
  caídas y oro). Después puedes seguir jugando con el mismo personaje.
- Objetivo de la misión siempre visible bajo el panel de vida, con la zona donde
  cumplirlo, y flecha verde con ★ hacia la salida que te acerca al objetivo.
- Pantalla «Cómo se juega» en el menú de pausa.
- Efectos de sonido generados por código (golpes, críticos, monedas, cofres, misiones,
  subida de nivel, muerte y victoria) con ajustes de sonido y volumen.
- Ciclo de día y noche en exteriores (desactivable).
- Equilibrio: curva de XP base 200, más XP en la segunda mitad de la historia y jefes
  más justos; test que simula la progresión completa.
- Interfaz: el HUD ya no tapa al personaje (márgenes que incluyen la barra de
  habilidades y el objetivo) y las salidas no se rotulan en combate.
- APK: pantalla de inicio oscura propia y botón Atrás que vuelve al menú principal.
- Guardado v6 (estadísticas de la partida) con migración.

## v0.0.6 · 2026-11-21 — Hito 6: mazmorras, minería y jefes

- 3 mazmorras procedurales con semilla: Cueva de los Colmillos (entrada al norte del
  Bosque Sombrío), Galerías de Seda (en el Paso Gris) y Cripta de Velkar (bajo Puerto
  Ceniza, sellada hasta el Hito 7). Salas, pasillos, escaleras entre pisos y sala del
  jefe con mapa fijo.
- Jefes en su guarida: Gruñaz, Mórgala y Velkar, con escoltas. Al vencerlos se abre la
  salida a la superficie y la mazmorra se regenera la próxima vez (rejugable).
- Cofres con botín por nivel; algunos con cerradura (DES para abrirla o FUE para
  forzarla; el Pícaro es experto).
- Trampas ocultas (pinchos, dardos venenosos, runas de fuego): se detectan con SAB al
  acercarte, se desactivan con DES (dan XP) o saltan si las pisas.
- Minería: vetas de hierro, plata y gemas en mazmorras, el bosque y el Paso Gris. Hace
  falta un pico del nivel adecuado; fuera de las mazmorras las vetas vuelven a crecer.
- 3 enemigos nuevos: araña cazadora, caballero esqueleto y espectro.
- Misión principal «La Cueva de los Colmillos» y secundaria «Hierro para la forja».
- Nuevos tiles: paredes y suelos de cueva, seda y cripta, escaleras, cofres, trampas y vetas.
- Guardado v5 con migración (progreso de mazmorras y elementos usados). Si guardas dentro
  de una mazmorra, vuelves al mismo piso.

## v0.0.5 · 2026-11-21 — Hito 5: pueblos, comercio y misiones

- Tiendas: comprar y vender por cantidades (−, +, +5, Máx) en una sola operación.
- Subida de nivel más lenta: la curva de XP pasa de base 100 a 220 (exponente 1,6).

- Interiores: las puertas de la aldea llevan a la casa del alcalde, la capilla, la
  herrería, la tienda y la taberna-posada La Jarra Roja.
- Nueva ciudad, Puerto Ceniza (gremio de aventureros, templo, Forja del Ancla,
  alquimista, posada El Faro y mercado en la plaza), unida a la aldea por el Paso Gris,
  una zona salvaje de nivel 3 con encuentros (lobos, goblins, arañas, esqueletos y
  cultistas).
- 14 PNJ con diálogos en datos (saludo, rumores, misiones, servicios) y marcas ❗/❓.
- Tiendas con stock propio que se renueva con el tiempo, precios distintos por ciudad,
  compra y venta con descuento y mejor precio según el carisma, y ficha con comparación.
- Posada (descansar cura todo, pasa la noche y guarda) y templo (sanación por donativo;
  reapareces en el último templo).
- Misiones: 2 de la trama principal (contra Velkar el Nigromante), 5 secundarias y 4
  encargos repetibles del gremio. Objetivos de cazar, recoger, visitar y hablar.
- Diario de misiones (en la Ficha o tecla J) y misión en curso visible en el HUD.
- 12 tipos de casilla nuevos para interiores y la ciudad.
- Guardado v4 con migración (misiones y tiendas). 212 tests.

## v0.0.4 · 2026-11-21 — Hito 4: inventario, equipo y botín

- Mochila de 24 huecos con pilas de consumibles y materiales.
- 10 ranuras de equipo: cabeza, pecho, manos, piernas, pies, arma, mano secundaria,
  herramienta (pico) y 2 accesorios. Armas a dos manos liberan el escudo.
- 60 objetos: armas de 6 tipos (espadas, hachas, arcos, bastones, dagas, mazas),
  armaduras con límite de DES, escudos, tomos, símbolos sagrados, anillos, amuletos,
  picos de 3 niveles, pociones, comida y materiales. Iconos pixel art propios.
- 5 rarezas con bonos aleatorios (características, CA, ataque, daño, PV, recurso),
  más poder y más valor. A más nivel, mejores rarezas.
- Tablas de botín por familia de enemigo y para jefes; el botín cae al suelo y brilla
  con el color de su rareza.
- Pantalla de equipo con comparación de estadísticas (▲/▼) antes de equipar.
- Pociones utilizables en combate (gastan el turno) y botón rápido 🧪.
- Cada clase empieza con su equipo; las partidas antiguas lo reciben al cargar
  (guardado v3 con migración).
- Exportar/importar partida como código de texto (pasar progreso entre web y APK).
- Navegación: flechas doradas hacia las salidas, minimapa táctil, HUD más compacto
  que no tapa el mapa y consejos al empezar.

## v0.0.3 · 2026-11-21 — Hito 3: combate

- Combate por turnos en el propio mapa: atacar, habilidades, esperar y huir.
- Tiradas d20 contra CA con críticos (20) y pifias (1), ventaja y desventaja,
  salvaciones contra CD, resistencias y vulnerabilidades. Animación del d20.
- 12 enemigos en 6 familias (goblinoides, bestias, arañas, no-muertos, humanos,
  orcos) y 3 jefes con fases (Gruñaz, Mórgala, Velkar) listos para las mazmorras.
- IA: cuerpo a cuerpo, a distancia (mantiene la distancia), hechiceros (curan e
  invocan), rápidos (2 casillas) y jefes con fases e invocaciones.
- Estados: veneno, sangrado, quemado, aturdido y ralentizado (para ti y enemigos).
- Encuentros aleatorios en el Bosque Sombrío.
- Experiencia por matar (escalada por diferencia de nivel) y por descubrir zonas.
  Subida de nivel con pantalla propia, PV, recurso, puntos y habilidades nuevas.
- Barra de habilidades con coste y recarga, selección de objetivo con alcance
  resaltado, números de daño flotantes, proyectiles, explosiones y destellos.
- Muerte: despiertas en la aldea perdiendo el 10 % del oro (o cargas la partida).
- Clérigo: Llama sagrada desde nivel 1 y nueva habilidad «Juicio divino».
- 59 tests, incluida una simulación de duelos para equilibrar.

## v0.0.2 · 2026-11-21 — Hito 2: personajes

- Pantalla de creación: elige clase (Guerrero, Pícaro, Mago, Clérigo), nombre
  (con botón 🎲), aspecto (20 combinaciones de piel y pelo) y reparte 3 puntos.
- Características FUE, DES, CON, INT, SAB y CAR con modificadores 5e; PV por dado
  de golpe, CA, bonificador de ataque y de competencia.
- Cada clase con su recurso (Vigor, Energía, Maná, Fe), arma inicial, rasgos y
  5 habilidades que se desbloquean en los niveles 1, 3, 6, 10 y 15.
- Sprites propios por clase (casco y espada, capucha y daga, sombrero y bastón,
  diadema y maza).
- Ficha de personaje (botón «Ficha» o tocar el retrato) con reparto de puntos.
- Guardado v2 con migración: las partidas del Hito 1 pasan a ser guerreros.
- Versión web en GitHub Pages y APK publicado como Release (enlace fijo / Obtainium).

## v0.0.1 · 2026-11-21 — Hito 1: motor base

- Proyecto TypeScript + Vite + Capacitor 8 (Android) y PWA instalable sin conexión.
- Motor en Canvas 2D: mapa por casillas pre-renderizado, cámara, escala entera
  para pixel art nítido, oscuridad ambiental con halo de luz.
- Pixel art generado por código: 22 tipos de casilla con variantes y el héroe.
- Movimiento por turnos: tocar para ir (A* en 8 direcciones), joystick virtual
  opcional, teclado en PC, botón «Esperar».
- Zonas definidas en datos (mapas ASCII): Aldea de Brumaroja y Bosque Sombrío,
  conectadas por salidas. La salida a la Cueva de los Colmillos queda preparada.
- HUD: retrato, nombre, nivel, PV, PM, barra de XP, oro, minimapa, cartel de zona
  y registro de mensajes.
- Menú principal (Continuar con resumen de la partida, Nueva partida, Ajustes,
  versión), menú de pausa y botón Atrás de Android.
- Guardado versionado con migraciones, copia de seguridad automática y doble
  almacén en Android. Autoguardado al cambiar de zona, cada 40 turnos y al salir.
- Reglas base: dados D&D (`2d6+3`, ventaja/desventaja), modificadores de
  característica y curva de XP configurable (`base × nivel^1,6`, niveles 1–20).
- GitHub Actions: tests + APK debug descargable en cada push.
- 30 tests (dados, XP, rutas, guardado/migraciones, validación de mapas, movimiento).
