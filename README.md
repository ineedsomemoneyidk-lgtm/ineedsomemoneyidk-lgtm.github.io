# Commander Arena

Simulador de Commander (EDH) para jugar en el navegador: mazos desde Scryfall/EDHREC/Archidekt/Moxfield, motor de reglas con fases, pila, maná, cadenas y reacciones, combate con bloqueos, planeswalkers, contadores, fichas, tutores, compañeros, sandbox y modo manual. Multijugador local (varias pestañas) o real con un servidor WebSocket.

## Cómo usarlo

| Quiero…                             | Hago…                                                                                                       |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Jugar ya, solo o en varias pestañas | Abrir `index.html` en el navegador (funciona como archivo, sin instalar nada)                               |
| Unirme a una sala | **Unirse a partida**: ves la lista de salas (anfitrión, plazas, comandantes, estado; con búsqueda y filtro) y al elegir una escribes su **código**, que es la contraseña. También puedes escribir el código directamente arriba. Con códigos incorrectos repetidos el servidor te frena un minuto |
| Poner contraseña a mi sala | **Crear partida → 🔒 Contraseña de la sala**: viene una al azar (6 caracteres) y puedes cambiarla (4 a 12 letras o números). La lista de salas nunca muestra el código; solo lo ves tú, como anfitrión, dentro de la sala (👁 ocultar, 📋 copiar) |
| Jugar con amigos de verdad          | `cd server && npm install && npm start`, y abrir `http://tu-ip:8080` (el servidor también sirve el cliente) |
| Jugar online subiendo solo los archivos a un hosting estático (Netlify, GitHub Pages, etc.) | Subir la carpeta tal cual. Al crear la partida deja marcado **🌐 Partida online** y pasa el código de 4 letras; tus amigos usan **Unirse a partida → código**. Conexión directa entre navegadores (WebRTC con PeerJS, necesita internet; el anfitrión mantiene su pestaña abierta) |
| Poner mi propio fondo | **Fondo → 🖼 Imagen propia** (inicio, ☰ o Accesibilidad): sube una imagen o pega una URL y ajusta zoom, posición (también arrastrando la vista previa) y oscurecido; avisa si el encuadre deja bordes o recorta demasiado |
| Poner mi playmat (cada tablero con el de su dueño) | **🎴 Mi playmat** (inicio, ☰ o Accesibilidad): sube una imagen o pega una URL y ajusta zoom, posición y oscurecido. Se ve en **tu** tablero y, online, los demás jugadores lo ven en el tuyo (y tú ves el suyo en el suyo). Es independiente del Fondo de la interfaz. Puedes silenciar los playmats ajenos en el mismo editor. Con una URL que no permite compartir la imagen (CORS) solo lo ves tú: súbela como archivo |
| Volver al menú inicial | Botón **🏠 Inicio** arriba en los menús, y **🏠** (o ☰ → *Volver al menú inicial*) dentro de la partida |
| Lanzar una carta arrastrándola | Arrastrar la carta desde la mano hasta el tablero y soltar: se lanza en el punto donde la sueltas (fuera del tablero o con **Esc** se cancela). Con el dedo, arrastra hacia arriba. El clic / doble clic sigue funcionando y la carta entra en la primera casilla libre, sin encimarse |
| Usar el efecto de enderezar de una carta girada | Pasar el mouse sobre ella y pulsar **T** (o doble clic): si tiene un efecto con {Q} se activa; si tiene varios, eliges cuál |
| Repetir un combo infinito | Hacer la secuencia **a mano una vez** (girar/activar hasta que el tablero quede igual y salgas ganando maná, vida o daño): sale el menú «¡Encontraste un combo infinito!» con un contador de veces. Si tienes varios combos usables eliges uno. Para volver a abrirlo: **C** o ☰ → *Combos infinitos* |
| Añadir o corregir el efecto de una carta | ☰ → **🧩 Efectos de cartas** → pestaña **✏ Editar o añadir efecto**: eliges la carta y armas bloques (cuándo · condición · acciones; para maná: colores, cantidad, «por cada…», requisito y coste). En partida activa los demás jugadores lo votan; en 🧪 Sandbox se aplica al instante. Queda en **📁 Guardados** (corregir, volver a aplicar, exportar/importar JSON) |
| Pasar lo guardado a la base del juego | Exportar desde 📁 Guardados y correr `node tools/apply-saved.js efectos-guardados.json` (añade la carta a `db/overrides.json`; `--dry` solo muestra el resultado) |
| Resolver a mano una carta que el juego no automatiza | **☰ → ✋ Modo manual** (con varios jugadores se vota entrar). Sin reglas: robar, mirar/mover la biblioteca (arriba, fondo, moler, exiliar), fichas a mano, fase y turno a elección, pasar fase sin pila, nadie queda eliminado. Sale **a voluntad** con el botón **✋ Manual → Salir** (al salir vuelven las reglas) |
| Poner mi vida exacta | Clic en el número de vida (barra o tablero) y escribe el valor (`23`, o `+5` / `-3` para sumar/restar) |
| Otros contadores | ⌄ junto a tu vida: veneno, energía, experiencia, ☢ radiación, 🔥 tormenta, 💍 Anillo (0-4), 🚀 velocidad (0-4), 🏙 bendición de la ciudad, 🌗 día/noche, impuesto de comandante. Clic en el valor para escribirlo |
| Probar un mazo sin rival            | En el inicio, **🧪 Sandbox**: un jugador, turnos infinitos y un dummy                                       |
| Correr los tests                    | `node --test tests/*.test.js` (Node 18+, sin dependencias)                                                  |
| Tests de navegador                  | `npm i && npx playwright install chromium && npm run test:browser`                                          |
| Formatear el código                 | `npm run format` (Prettier; `npm run format:check` para verificar)                                          |
| Generar la base de efectos          | `node tools/build-effects.js` (ver abajo)                                                                   |

> Al abrirlo como archivo (`file://`) el navegador no deja leer `db/*.json`; el juego parsea las cartas en vivo y funciona igual. Con el servidor (o cualquier servidor estático) también se usa `db/`.

## Estructura

```
commander-arena/
├── index.html            solo el esqueleto visual (carga css/ y js/ en orden)
├── css/
│   ├── base.css          variables, botones, inputs, ventanas y avisos
│   ├── menus.css         inicio, mazos, constructor, salas
│   ├── game.css          tablero, mano, cartas, pila, menús de la partida
│   └── accessibility.css foco visible, movimiento reducido, pantallas táctiles y móviles
├── js/                   scripts clásicos (sin bundler), se cargan en este orden:
│   ├── utils.js          $, esc(), shuf(), ids
│   ├── storage.js        localStorage con control de cuota; mazos, perfil, caché de cartas
│   ├── data.js           Scryfall, EDHREC, Archidekt, Moxfield, listas de mazo, carga de db/
│   ├── bracket.js        analizador de Commander Brackets (Game Changers, masivo, turnos extra, combos)
│   ├── parser.js         texto Oracle → efectos, habilidades y palabras clave
│   ├── fxblocks.js       efectos por bloques: catálogo de acciones, compilador, maná propio, votación y carpeta de guardados
│   ├── keywords.js       habilidades de palabra clave: hasKw(), protección, antimaleficio, resguardo, iconos
│   ├── targeting.js      elegir objetivos, tutores, valor de X
│   ├── combat.js         ataques, bloqueos, daño, estado-based
│   ├── engine.js         fases, pila, maná, acciones del juego, arranque de partida
│   ├── net.js            mensajes entre jugadores (bus local o WebSocket)
│   ├── ui.js             render del DOM: menús, constructor, tablero, mano, menú de carta
│   ├── fxeditor.js       pestaña «Efectos de cartas»: Sin automatizar · Editar o añadir efecto · Guardados · aviso de votación
│   ├── accessibility.js  opciones de accesibilidad y todo lo que no encaja en otro módulo
│   ├── playmat.js        playmat por jugador: editor, pintado por tablero y reparto online (`mat` / `mats`)
│   └── main.js           arranque y navegación entre pantallas
├── db/
│   ├── effects.json      efectos ya procesados, por oracle_id (lo genera tools/build-effects.js)
│   └── overrides.json    correcciones hechas a mano
├── tools/
│   ├── build-effects.js  lee Scryfall y genera db/effects.json
│   ├── apply-saved.js    pasa los efectos guardados (JSON exportado) a db/overrides.json
│   └── load-modules.js   carga js/*.js en Node (lo usan los tests y la herramienta)
├── server/               solo para multijugador real
│   ├── package.json · index.js (WebSocket + cliente estático) · rooms.js · .env.example
└── tests/
    ├── new-cards.test.js  Ad Nauseam, Tainted Pact, Demonic Consultation, Duress, Necropotence, Mana Vault, costes alternativos…
    ├── parser.test.js    ¿Blood Artist se parsea bien? (y tutores, X, fichas, overrides…)
    ├── mana.test.js      tierras duales, costes híbridos, X, plan de giros
    ├── decklist.test.js  formatos de lista
    ├── bracket.test.js   analizador de brackets
    ├── interpreter.test.js intérprete de texto: modos, «al girar eliges 1», disparadores con modos, nuevos verbos
    ├── ability-targets.test.js habilidades con modos y un objetivo por modo; Resguardo con varios objetivos
    ├── mulligan.test.js  mulligan de Londres y maná manual
    ├── mana-sources.test.js Sol Ring, Lotus, «cualquier color», costes a cambio (vida, daño, sacrificio)
    ├── avg-lands.test.js           respaldo EDHREC (36 tierras) y botones de bracket del menú del comandante
    ├── untap-cost.test.js          coste {Q} (Pili-Pala) y Trazyn heredándolo del cementerio
    ├── sacrifice-cost.test.js      costes de sacrificio: «creature or land», «you may sacrifice… If you do», «unless you pay», «or take 3»
    ├── graveyard-sacrifice.test.js sacrificios con recompensa, robar/enderezar/adivinar, reanimar, retrospectiva, unearth
    ├── graveyard-zones.test.js Escape, Disturb, Embalm, permisos del cementerio, Animate Dead, fuerza temporal, Ghave
    ├── keywords.test.js  Volar, primer golpe, doble daño, arrollar, amenaza, antimaleficio, velo, protección, resguardo, indestructible
    ├── tap-effects.test.js girar a mano: efecto único directo, popup con 2+ efectos, Trazyn y su cementerio
    ├── untap-key.test.js   T sobre una carta girada: efectos con {Q} (directo, popup con 2+, Trazyn)
    ├── combo.test.js       combos infinitos: detección al hacer la secuencia a mano, menú con contador, varios combos
    ├── fxblocks.test.js  efectos por bloques: compilar, maná propio, añadir/reemplazar, votación, sandbox, guardados
    ├── fxeditor.test.js  pestaña de efectos: lista sin automatizar, editor, guardados y aviso de votación
    ├── rooms.test.js     salas: código = contraseña, lista pública sin código, diálogo de unión, «código incorrecto»
    ├── rooms-server.test.js servidor de salas (simulando ws): publicar, unirse con/sin código, freno de intentos, cierre
    ├── partners.test.js  parejas de comandantes (Partner, Partner with, Fondo, Friends forever, Doctor)
    └── browser/          pruebas en navegador real (Playwright): motor e interfaz
```

**Regla de módulos:** son scripts clásicos que comparten el ámbito global (para que funcione desde `file://` y con los `onclick` del HTML). El orden de `<script>` en `index.html` importa: un módulo solo puede ejecutar al cargar lo que está _antes_; dentro de las funciones puede usar cualquier otro. Si añades un módulo, regístralo en `index.html` y, si es lógica pura, en `tools/load-modules.js`.

## Comandantes con pareja (Partner)

Un mazo guarda `cmd` y, si lo tiene, `cmd2`. En la partida cada comandante tiene su propia zona de mando, su propio impuesto y su propio daño de comandante (21 de **uno** mata; 12 + 12 de dos distintos no). La identidad de color es la unión de los dos. El constructor solo ofrece parejas compatibles (Partner, «Partner with» la carta nombrada, Partner—Survivors, Friends forever, Fondo + «Choose a Background», Doctor + su compañero) y avisa si una pareja no lo es. Los mazos importados con dos comandantes (secciones «Commander», Archidekt, Moxfield, líneas `SB:`) se leen enteros.

## Habilidades de palabra clave

`js/keywords.js` es el único sitio que decide si una permanente tiene una habilidad (`hasKw(q, m, 'trample')`): mira su texto Oracle (solo líneas de palabras clave, sin texto recordatorio), las concedidas «hasta el final del turno», equipos/auras («Equipped creature has…») y señores («Other creatures you control have…»). Se muestran como iconos en la carta.

| Habilidad | Efecto en el motor |
| --- | --- |
| Volar / Alcance / Miedo / Intimidar / Escabullirse / Sombra / «no puede ser bloqueada» | restringen quién puede bloquear |
| Amenaza | un bloqueo con una sola criatura se retira al repartir daño |
| Daño de primer golpe / Doble daño | dos pasos de daño, con comprobación de estado entre ambos |
| Arrollar, Toque mortal, Vínculo vital | como antes, ahora también en el paso de primer golpe |
| Indestructible | sobrevive al daño letal, al toque mortal y a «Destroy» (no a resistencia 0 ni a sacrificar/exiliar) |
| Antimaleficio / Velo / «Hexproof from X» | no se puede apuntar (Antimaleficio solo a los rivales) |
| Protección | no se puede apuntar, bloquear ni dañar desde fuentes de ese color/tipo |
| Resguardo (ward) | `{N}` se suma al coste del hechizo/habilidad; «Pay N life» se paga; otros costes se avisan en el registro |
| Prisa / Vigilancia / Defensor | ahora también concedidos por equipos y señores |

Los hechizos de solo palabras clave («Target creature you control gains hexproof and indestructible until end of turn», Heroic Intervention) se interpretan. Al cambiar el parser sube `PV`: ejecuta `node tools/build-effects.js` para regenerar `db/effects.json`.

## Girar a mano: siempre se activa el efecto

Al girar una permanente (doble clic, `T` o «Girar») el motor mira todo lo que hace con {T} (`tapEffects` en `js/engine.js`): sus manás, sus demás habilidades con {T} y lo que hereda del cementerio.

- **Un solo efecto:** se usa directo (maná, o su habilidad con objetivos/modos).
- **Dos o más** (Mind Stone: maná o robar; pain lands; Trazyn): popup grande para elegir un solo efecto. Las habilidades que no puedes pagar salen deshabilitadas.
- **Trazyn the Infinite & co.** («has all activated abilities of all artifact cards in your graveyard»): el popup muestra cada carta de tu cementerio con sus habilidades; `tap(q, id, col, si, src)` valida el maná contra la carta `src`.
- **Modo manual:** girar sigue siendo solo girar.

## Cartas giradas bloqueadas

Una permanente girada **no se puede enderezar a mano** (ni girándola otra vez, ni con «Enderezar» del menú, ni con «Enderezar todo»): solo se endereza en el paso de enderezar de tu turno o con una carta/efecto que lo haga (`untapM`: «untap target…», Pili-Pala con {Q}, etc.). Antes, girarla de nuevo la enderezaba y devolvía el maná flotante; ya no. En **modo manual** girar y enderezar siguen siendo libres.

## Mulligan y modo manual

- **Mulligan de Londres** (`doMull`, `doKeep`, `doBottom` en `js/engine.js`): el primero es gratis (Commander); desde el segundo robas 7 y pones 1, 2… cartas al fondo (`mneed`). Se valida que las cartas al fondo sean posiciones distintas de tu mano. Mientras algún jugador no haya mantenido, la partida no empieza.
- **Sandbox**: en el inicio, las casillas «Empezar con mulligan» (marcada por defecto) y «Modo manual». Sin mulligan el sandbox arranca directo en la fase principal.
- **Maná a mano** (botones de maná y clic derecho para restar): sumar solo funciona en modo manual; fuera de él, el maná sale de girar tierras y de las cartas. Restar siempre se puede.

## Maná de artefactos y tierras

Al girar un permanente (doble clic, `T` o «Girar» en su menú) el motor lee sus habilidades «{T}[, coste]: Add …» (`mSegs` en `js/engine.js`):

- **Maná fijo** («Add {C}{C}», «Add {W} or {U}»): se añade directo, sin preguntar.
- **Coste de maná antes del {T}** («{1}, {T}: Add {C}{C}», «{2}, {T}, Pay 1 life: Add…»): `mSegs` ya no lo trata como fuente gratis. Se ofrece como habilidad con {T} (`tapEffects().abs`, `a.cost`) y se activa con `useAb`: paga el coste de maná, gira y añade el maná sin usar la pila. **Autopago:** estas cartas («convertidoras») también cuentan como fuente en `planTaps`: solo si dan más maná del que cuestan (`convOpts`), después de agotar las fuentes gratis, y únicamente si su coste se puede pagar con el maná ya planificado. `tapSrc` paga el coste (`alt.cc`) antes de añadir el maná; una carta nunca se paga a sí misma. No se pueden «desgirar» devolviendo el maná.
- **«Cualquier color»** («one mana of any color», «three mana of any **one** color», «in any combination of {R} and/or {G}», «any color in your commander's color identity»): sale un **minimenú** con tantas casillas como manas crea la carta (X). Con «any one color» al elegir un color se rellenan todas; con «any combination» cada maná se elige aparte. Si el comandante tiene un solo color no hay nada que elegir y gira directo.
- **Lo que cuesta producirlo aparece en el minimenú**: pagar vida («Pay 1 life»), daño a ti («deals 2 damage to you», «Whenever ~ becomes tapped, it deals 1 damage to you» como City of Brass), sacrificio de la propia carta (Black Lotus, Lotus Petal, Treasure) y restricciones de gasto como nota (Jeweled Lotus; solo informativas, no se hacen cumplir).
- El motor valida lo elegido (`mPick`): mismo número de manas que la carta, solo colores permitidos y un único color si dice «any one color». `tap(q, id, 'WWU', i)` recibe las letras y el segmento `i` de `mChoice`.
- El **autopago** nunca pregunta: elige un color con su heurística y deja para el final las fuentes que se sacrifican.

## Límite de mano

Al terminar el turno (tras la fase Final, con la pila vacía), quien tenga más de 7 cartas en mano ve un menú para elegir cuáles descartar: tantas como excedan el 7, ni más ni menos. El turno no avanza hasta que descarta (`S.dc`, acción `discardHand`). No se aplica en modo manual; el Dummy del sandbox descarta solo.

## Brackets

- **Analizador en el constructor** (`js/bracket.js`): estima el bracket 1–5 con la lista oficial de 53 Game Changers (feb-2026), destrucción masiva de tierras, turnos extra y una lista curada de combos de 2 cartas. Los Game Changers, el masivo y los turnos extra son reglas y fijan un _mínimo_; 1 vs 2 y 4 vs 5 son estimaciones por «señales de potencia» (tutores, maná rápido…). Puedes fijar un **bracket objetivo** y el panel te dice qué cartas lo superan.
- **Buscar mazos por bracket**: el selector de la pantalla «Buscar mazos» filtra el mazo promedio de EDHREC (`/average-decks/<comandante>/<exhibition|core|upgraded|optimized|cedh>`) y los mazos de Archidekt (`edhBracket`). El botón «Ver mazos de este bracket» busca sin elegir comandante. Si EDHREC no tiene ese bracket se trae el general y se avisa; si Archidekt no informa el bracket de un mazo no se finge el filtro. Al importar, el analizador comprueba el bracket real.
- **Botones de bracket en el menú del comandante**: al elegir un comandante (o pareja) el menú trae, además del mazo promedio general, cinco botones **B1–B5** que buscan directamente el mazo promedio de EDHREC de ese bracket (`getAvg(b)`; también fija el bracket de búsqueda y el objetivo del constructor). Si EDHREC no tiene ese bracket se trae el general y se avisa.
- **Presupuesto de tierras del mazo de respaldo** (`avgFallback` en `js/data.js`): si EDHREC no devuelve mazo promedio, se arma con la página del comandante separando tierras y no tierras: `100 − comandantes − 36` cartas que no son tierra, las mejores tierras *no básicas* con tope por colores (6, 8, 14, 18, 22, 24 para 0–5 colores; el mazo promedio real de EDHREC de Atraxa trae 36 tierras, 23 no básicas) y `padBasics` rellena con básicas hasta 100 (36 tierras en total). Antes se cogían las 70 cartas de mayor inclusión y, en 2+ colores, las duales/trilands las llenaban (66 o más tierras).
- La lista de Game Changers y las reglas cambian: actualiza `GAME_CHANGERS` en `js/bracket.js` (y `gc` se toma además del campo `game_changer` de Scryfall).

## Base de efectos

Prioridad al resolver una carta (la primera que exista gana):

1. **Efectos del jugador** (pestaña 🧩 del juego, guardados en su navegador)
2. **`db/overrides.json`**: correcciones a mano, por `oracle_id` o nombre exacto. Campos: `tr` (disparadores), `spell`, `ab` (habilidades), `kw` (palabras clave).
3. **`db/effects.json`**: salida de `tools/build-effects.js`
4. **El parser en vivo** (`js/parser.js`)

```
node tools/build-effects.js                     # descarga oracle-cards de Scryfall (legales en Commander)
node tools/build-effects.js --names mazo.txt    # solo las cartas de una lista de mazo
node tools/build-effects.js --input bulk.json   # usa un archivo local; --all incluye no legales
```

### Intérprete de texto (cartas sin efecto automatizado)

Si una carta no está en ninguna base, el juego **lee su texto Oracle** (`js/parser.js`) y lo convierte en efectos; ya no hace falta definirlos a mano salvo que quede alguna parte sin entender (se lista en 🧩 con «Interpretado» / «Sin interpretar»; el texto sin entender también queda en el registro al resolverse). Reglas:

- **Todos los efectos cuentan.** Cada habilidad activada, disparador y línea de hechizo se interpreta; varios efectos en la misma frase ocurren todos.
- **Al girar una carta se elige solo 1.** Si tiene varias habilidades con `{T}` (incluidas varias «{T}: Add …», como las tierras de dolor), todas están disponibles pero girarla paga una sola vez: se usa **una**. Una alternativa de maná que cuesta vida («deals 1 damage to you») paga la vida al elegirla.
- **Modos.** «Choose one —» exige exactamente 1; «two»/«three», exactamente 2/3; «one or both», 1 o 2; «one or more», de 1 a todos; «any number», de 0 a todos. Solo se permite más de uno si el texto lo dice. Los modos se eligen al lanzar el hechizo o activar la habilidad (modal con casillas), y los de un disparador los elige su controlador al resolverse (se saltan si el texto no deja margen).
- **Tutores, descarte y doble cara** (0.8.7.2): `search your library for two cards. Put one into your hand and the other into your graveyard` (Final Parting) ya da `dst: ['hand','gy']` y los números en palabras («two cards») cuentan; el coste «Discard a creature card» (Fauna Shaman) ahora se paga de verdad y solo vale una carta del tipo pedido (`xc.dty`, `xcHandOk`). Una carta jugada al campo ya no vuelve a la mano a voluntad (`bounce` solo en modo manual; el botón «A la mano» solo sale ahí). **Doble cara** (`data.mk`): la carta se lee por su cara de delante y la de atrás va en `bk` (`k: 'm'` MDFC, `'t'` transform; Disturb también la usa). MDFC: `playCard(…, 'back')` juega o lanza la cara de atrás (botón en el menú de la carta de la mano). Transform: `transformM(q, id)` gira el permanente conservando contadores y auras (menú de la carta en el campo). Fuera del campo siempre vuelve a ser la carta de delante (`real()`), y la caché antigua (sin `v: 2`) con caras mezcladas se descarta sola.
- Un modo que el intérprete no entiende se puede elegir igual: deja su texto en el registro para resolverlo a mano.

### Sacrificios, costes y cementerio

- **Costes de sacrificio** (`xc.k = 'sac'`): `ty` es una expresión regular sobre el tipo («artifact|creature»), `oth` = «another» (no puede ser la propia carta), `nt` = «nontoken». Una criatura **sí** puede sacrificarse a sí misma con «Sacrifice a creature». `xcSacOk` (en `js/parser.js`) valida igual en motor e interfaz.
- **Maná con coste** (Ashnod's Altar, Krark-Clan Ironworks, Phyrexian Altar): se activa desde el menú de la carta, no usa la pila y la reserva sube al instante.
- **Disparadores con coste** (0.8.7.1): `parser.gateOf` separa el coste del efecto y lo guarda en el disparador (`xc` sacrificio, `mana` maná, `may` opcional, `pen` castigo si no se paga). Formas reconocidas: «[you may] sacrifice X. If you do, …», «[you may] pay {2}. If you do, …», «CASTIGO unless you pay {2} / sacrifice X» y «sacrifice X or ~ deals N damage to you / you lose N life / sacrifice ~». Al resolverse (`engine.trigGate`): si no se puede pagar, se aplica el castigo (o no pasa nada) sin preguntar; si el controlador es humano y hay algo que decidir (opcional, castigo o más candidatos que el coste) se abre un menú (`S.ch.k === 'sac'`, acción `sacDone(q, pagar, ids)`); un jugador `dummy` paga solo (fichas primero, luego lo más barato). El maná se paga girando fuentes automáticamente. Verbos nuevos: `sacself` y `loseme N`.
- **Coste adicional al lanzar** («As an additional cost…, sacrifice / discard»): el parser lo guarda en `ac`; `playCard(q,i,x,y,X,tg,md,pay,xs,from)` valida y paga `xs` antes de lanzar, y el menú pide elegirlo.
- **Cementerio** (`zone` del disparador, `gy` de la habilidad, `gyActs`, `useGy`): «{B}: Return ~ from your graveyard…», disparadores que funcionan en el cementerio (Bloodghast, Squee), «When ~ dies, return it…», Flashback `playCard(…, 'gy')` (se exilia al resolver) y Unearth (con prisa, se exilia al final del turno o si fuese a irse). Se usan desde **Ver cementerio**.
- **Más salidas del cementerio** (`kw.es/dz/em/et`, `playCard(…, from, xe)`): **Escape** (`'esc'`: maná + exiliar N cartas *más*, `xe` = sus posiciones; entra con «escapes with» y `sacnesc` para Kroxa), **Disturb** (`'dis'`: lanza la cara de atrás, `bk` en la caché; si fuese al cementerio se exilia y en la mano vuelve la de delante), **Embalm/Eternalize** (`useGy(…, 'emb'|'et')`: exilia la carta y crea una ficha zombi copia, 4/4 en Eternalize) y **permisos** (`'gyp'`): temporales `gyperm`/`gyrep`/`recur {dst:['fbk']}` (Yawgmoth's Will, Past in Flames, Snapcaster) y permanentes `gr` leídos del Oracle (`gyRules`, «una vez por turno» o «por tipo»). Los permisos caducan con `S.tk`; todo lo que va al cementerio pasa por `toGy`, que aplica el exilio de Yawgmoth's Will.
- **Reanimar / recuperar**: `recur <json>` abre el selector (`S.ch` con `z: 'gy'` o `'gya'` = cualquier cementerio), `recurall <json>` mueve todas (Rally the Ancestors usa la X pagada) y `selfrecur <destino>` devuelve la propia carta. Cubre Reanimate, Eternal Witness, Regrowth, Animate Dead, Sun Titan… Animate Dead y Necromancy (`att: 1`) quedan **pegadas** a la criatura (`att`/`rb`): dan «Enchanted creature gets -1/-0», se van al cementerio si la criatura se va y, si el aura se va, la criatura se sacrifica.

Formato de efectos: `draw N`, `gain N`, `dmgopp N`, `dmgtarget N`, `dmgany N <any|creature>`, `mill N`, `cnt N <tipo>`, `token N <P/T|-> Nombre`, `destroy|exilet|bouncet 1 <tipo>`, `counter 1`, `chaos 1 permanent`, `mana XYZ`, `tutor <json>`, `drawall N`, `discopp N`, `disctarget N`, `wipe <tipo|nonland>`, `dmgeach N`, `edict 1`, `drawt N`, `discself N`, `cntt N <tipo>`, `untapt 1 <tipo>`, `untapall <tipo>`, `untapn N <tipo>`, `untapself`, `scry N`, `surveil N`, `manaany N`, `recur|recurall <json>`, `selfrecur <destino>`, `pump <P> <T> <ámbito> <palabras|->` (hasta el final del turno; ámbitos `target|mytarget|opptarget|self|att|mine|other|myatk|opp|all`; bonos en `m.tb`, palabras en `m.kg`), `gyperm <json>`, `gyrep`, `sacnesc`. Los costes `xc` incluyen `rmc` («Remove a +1/+1 counter from a creature you control», Ghave: quita `n` contadores de UN permanente tuyo). `X` usa el valor pagado al lanzar. Las habilidades y hechizos con modos llevan además `modes: {min, max, opts:[{txt, fx}]}` (`spellModes` en el hechizo). Las habilidades con coste `{Q}` (Pili-Pala: «{2}, {Q}: Add one mana of any color») llevan `uq: true`: la carta debe estar girada, se endereza al pagarlo y, si es de maná, no usa la pila. Si cambias lo que devuelve `parse()`, sube `PV` en `js/parser.js` para invalidar lo guardado en caché.

## Multijugador

- **Local:** varias pestañas del mismo navegador comparten un bus (`localStorage`).
- **Real:** `server/` reenvía los mensajes a todos los conectados y limpia las salas cuando el anfitrión se va. Variables en `server/.env` (copia `.env.example`). El cliente se conecta solo si la página la sirve el servidor, o con `?ws=ws://host:8080` en la URL, o guardando `edh_ws` en `localStorage`.
- El anfitrión es quien ejecuta las reglas; los demás envían acciones. No hay autoridad anti-trampas.

## Accesibilidad y opciones

Botón **♿ Accesibilidad** en el menú ☰: tocar una carta abre su menú (auto/sí/no), reducir movimiento, botones y texto grandes, zona de tierras, autotapear, fondo, distribución del tablero y lista de atajos. Atajos: `Espacio`/`F` fase, `N` turno, `T` girar, `A` o clic derecho menú de carta, `R` resolver, `V` distribución, `←/→` mano, `Esc` cerrar.

## Limitaciones conocidas

- El analizador de brackets es una ayuda, no un árbitro: la lista de combos es parcial y el sistema oficial sigue en beta; lo que mande tu mesa.
- Combate simplificado: primer golpe y doble daño sí existen, pero no hay ataques a batallas; el daño se reparte al salir de la fase de combate (el atacante humano con 2+ bloqueadores o Arrollar lo reparte a mano, ver más abajo).
- Descartar (`discopp`/`disctarget`) descarta solo la carta más barata, y el sacrificio (`edict`) la criatura más barata: el rival no elige.
- El intérprete cubre los verbos listados arriba; efectos como «gana control» quedan «sin interpretar», igual que los cambios de fuerza que escalan («+1/+1 for each…», «where X is…»). Los temporales fijos («gets +2/+2 until end of turn») sí se leen, y las palabras clave concedidas hasta el final del turno (`m.kg`) las aplica el combate (ver «Habilidades de palabra clave»).
- Cementerio: retrospectiva solo con coste de maná. Los permisos permanentes se leen del Oracle (Crucible of Worlds, Muldrotha, Karador, Lurrus, Kess, Gisa and Geralf); no están Underworld Breach, Mission Briefing, el flash de Necromancy ni el descuento de Karador. Lo que muere va al cementerio de quien lo controla, no al de su dueño (afecta a lo reanimado del rival).
- «Adivinar» e «inspeccionar» sí se eligen a mano; el color de «un maná de cualquier color» sin {T} (Phyrexian Altar) lo escoge el motor según tu mano.
- Los disparadores automáticos eligen solos el objetivo (el rival seleccionado).
- Las cartas con partes que el intérprete no entiende quedan listadas en 🧩 para definirlas a mano. El panel tiene dos vistas (se recuerda la elegida): **Definir una a una** (selector de cuándo/qué efecto por carta) y **Vista de lista** (una fila compacta por carta, con casillas para marcar varias como «sin efecto» de golpe, y «Definir…» para saltar a esa carta en la otra vista).

## Cambios de reglas (revisión 0.8.7.3)

- **Eliminación (800.4a):** al eliminar a un jugador salen de la partida sus permanentes y lo suyo en la pila (`eliminate`).
- **Comandante:** vuelve a la zona de mando desde campo, mano (descartar), biblioteca/cementerio (moler) y al ser anulado (`cmdBack`). Con ♿ → «Comandante vuelve solo…» en **No**, se queda donde esté y se devuelve con 👑 desde el visor de cementerio/exilio. Las fichas copia ya no cuentan como comandante.
- **Veneno:** 10 contadores eliminan; Infectar y Tóxico N en combate; botones ☣ en el panel de daño de comandante.
- **Regla de la leyenda** en `sba()` (se queda el más nuevo, sin elección). **Turnos extra** (`xturn`, el último en añadirse se juega primero). **APNAP** al apilar disparadores.
- **Robar con la biblioteca vacía** elimina sin tocar la vida (`drew0`).
- **Mazos:** avisa si el comandante no puede serlo o no es legal, y respeta «up to N cards named…» (Seven Dwarves, Nazgûl).
- **Red:** el invitado solo acepta `state`/`closed`/`cdata` del anfitrión (dueño del primer asiento); el anfitrión usa el remitente real, no el `cid` del mensaje; `adj`/`cdmg`/`psn` solo sobre el propio asiento; el servidor liga el `from` al socket y solo deja que el socket anfitrión mande el estado de su sala.
- **Ganar control** (`steal`, `stealeot`, `takeControl`): permanente o «hasta el final del turno» (con prisa; vuelve sola en `returnStolen`). Al irse del campo va al cementerio/exilio/mano de su **dueño** (`m.ow`).
- **Atacar planeswalkers:** menú de la carta del rival → 🎯 «Atacar a este planeswalker» (`setAtkPw`); el daño sin bloquear le quita lealtad. Cambiar de rival con `setTarget` limpia el objetivo.
- **Monarca** (`S.mon`): roba al final de su turno; quien le hace daño de combate con una criatura se lo quita. **Energía y experiencia** (`en`, `xp`): el parser lee «you get {E}» y «an experience counter»; botones a mano en el panel de daño de comandante.
- **Clones** (`cloneCands`, `cloneChoose`, `enterBf`): el jugador elige qué copiar en un menú, entre por la pila, reanimado, buscado al campo, Chaos Warp o moviéndolo de zona; el Dummy o una sola opción copian solos. Al morir vuelve la carta Clone.
- **Reparto del daño de combate** (`dmgAsk`, `dmgDone`, `S.ch.k === 'dmg'`): sin orden de bloqueadores (reglas actuales). Con 2+ bloqueadores, o con Arrollar y algún bloqueador, el atacante humano reparte su fuerza con +/− (al jugador solo con Arrollar y letal a todos; Toque mortal = 1 es letal) o pulsa «Automático»; el Dummy reparte solo. El combate espera al reparto y sigue solo al confirmarlo.
- **Iniciativa** (`S.ini`, `venture`, `enterRoom`, `dunPick`): al tomarla, al empezar tu mantenimiento y cuando te la quitan con daño de combate, avanzas en **Undercity completa, con ramas**: Entrada secreta → Forja | Pozo perdido; Forja → ¡Trampa! | Arena; Pozo → Arena | Alijo; ¡Trampa!/Arena/Alijo → Archivos | Catacumbas; → Trono de los Tres Muertos (después se reinicia). El jugador elige la sala, la criatura de Forja/Arena (solo las que puede apuntar: respeta Velo y Antimaleficio), el jugador de ¡Trampa! y la criatura del Trono en un menú (`S.ch.k === 'dun'`); el Dummy y el modo manual eligen solos, y un avance con una única sala posible se resuelve solo (`dunSettle`). Arena **provoca** (`m.gd`, etiqueta 🎯 en la carta): la criatura ataca al empezar el combate (`forceGoad`) a otro rival que no sea quien la provocó, hasta el próximo turno de este. El Trono da Antimaleficio hasta tu próximo turno (`m.ug`), que sí se respeta al elegir objetivos. «Venture into the dungeon» usa también Undercity; las otras mazmorras (Lost Mine of Phandelver, Tomb of Annihilation, Dungeon of the Mad Mage) no existen.
- **Descartar y sacrificar con elección** (`S.ch.k === 'pick'`, `pickDone`): el rival humano elige qué descarta o qué criatura sacrifica; el Dummy y el modo manual siguen usando lo más barato.
- **Estado oculto:** el anfitrión manda a cada invitado su propia copia del estado, con las manos y bibliotecas de los demás reducidas a su tamaño (`redactFor`, mensajes con `to`). El servidor encamina lo dirigido solo a su destinatario y aísla las salas.
- Pendiente: las otras tres mazmorras; `integrity` en PeerJS (pegar el hash en `PEER_SRI` de `js/net.js`; hace falta internet para calcularlo); regenerar `db/effects.json` con `node tools/build-effects.js` (PV 13; hasta entonces el juego parsea en vivo y lo guardado con otra versión se descarta solo).

## Corrección · Spree (Insatiable Avarice)

Las cartas con **Spree** («+ {coste} — efecto») se leían como efectos fijos: se ejecutaban todos a la vez, sin poder elegir y sin sumar costes. Ahora el parser las convierte en modos (`spellModes` con `spree:1`, mínimo 1, máximo todos) cada uno con su `cost`; al lanzarlas se abre el menú de modos (multi-selección, con el coste total) y `playCard` suma el coste de cada modo elegido al del hechizo. Además se entiende «target player draws N cards **and loses M life**» (`drawt` + `dmgtarget` sobre el mismo objetivo, que puede ser uno mismo). Tests: `tests/spree.test.js`. `PV` sube a 17 para regenerar los parseos en caché.

## Novedades 0.8.9.7 · mecánicas que faltaban

- **«Can't be countered»** (`noCounter`, `js/engine.js`): «This spell can't be countered» (texto propio) y «Spells you control can't be countered» (un permanente del controlador, p. ej. Veil of Summer en mesa) hacen que «Counter target spell» no haga nada (queda en el registro). También respeta a Vexing Bauble.
- **Sin máximo de mano** (`noMaxHand`): «You have no maximum hand size» (Reliquary Tower, Thought Vessel, Spellbook…) evita el descarte de fin de turno. El máximo normal (7) ya existía (`HANDMAX`, «Límite de mano»).
- **Crew N (Vehículos)**: menú de la carta → **Tripular…** (eliges criaturas enderezadas; se suma su fuerza, también las que tienen mal de invocación) o **Automático** (las más baratas que alcancen). El Vehículo es criatura artefacto hasta el final del turno (`m.crw`, ver `isCr` en `js/keywords.js`): puede atacar, bloquear, recibir daño y morir, y respeta el mal de invocación si entró este turno.
- **Station (Naves)**: menú de la carta → **Estacionar…**: gira OTRA criatura enderezada tuya y pone tantos contadores de carga (`ct.chg`) como su fuerza; solo en tu fase principal con la pila vacía. Los tramos «STATION N+» dan sus palabras clave y su fuerza/resistencia (la nave es criatura artefacto con el tramo que trae fuerza/resistencia). Las líneas de un tramo no valen antes de alcanzarlo.
- **Palabras clave nuevas** (se muestran como iconos y se ejecutan):

| Habilidad | Efecto en el motor |
| --- | --- |
| Marchitar (Wither) | el daño a criaturas son contadores −1/−1 |
| Destreza (Prowess) | al lanzar un hechizo que no es criatura, +1/+1 hasta el final del turno |
| Exaltado (Exalted) | +1/+1 por cada permanente con Exaltado si una sola criatura tuya ataca |
| Grito de guerra (Battle cry) | +1/+0 a cada OTRO atacante tuyo por cada atacante con la habilidad |
| Melé (Melee) | +1/+1 por cada oponente al que atacaste este combate |
| Bushido N | +N/+N al bloquear o ser bloqueada |
| Flanquear (Flanking) | el bloqueador sin Flanquear recibe −1/−1 |
| Imperecedero / Persistir | al morir, vuelve con un contador +1/+1 / −1/−1 si no tenía ninguno de ese tipo |
| Más allá de la muerte N (Afterlife) | al morir, N espíritus 1/1 con Volar |

  Exaltado, Grito de guerra, Melé, Bushido y Flanquear se calculan en `cbBonus` (`js/combat.js`) mientras dura la declaración de ataques y bloqueos, y se fijan en `m.tb` al repartir el daño para que duren hasta el final del turno.
- **Correcciones**:
  - Un efecto «~ gets +N/+N» de un disparador cuyo evento es de otra carta (lanzar un hechizo, que entre otra criatura…) se aplicaba a nadie o a la carta equivocada (`doPump` miraba `e.id`). Ahora el parser distingue el ámbito `self` («~», la fuente del disparador, `e.sid`) del nuevo `it` («it», la carta del evento: la que entra, ataca, muere…).
  - Un Vehículo tripulado (o una Nave cargada) que muere ahora dispara «whenever a creature dies»: el evento `dies` lleva `cr` (¿era criatura?).
- **Crew y Station usan la pila**: el coste (girar las criaturas) se paga al activar y el efecto (`crewon` / `stationadd`) llega al resolverse, así que el rival puede responder. Los tramos de Station con disparadores o habilidades activadas propias (`st` = N en el parser) solo valen con N o más contadores de carga.
- **Fichas con su propio texto**: `addTok(q, nombre, P/T, palabras clave)` crea una ficha distinta cuando lleva palabras clave («Spirit Token (Flying)» de Más allá de la muerte) en lugar de dar Volar aparte a la «Spirit Token» genérica. `PV` sube a 21.
- Tests: `tests/mechanics.test.js` (23 pruebas).

## Novedades 0.8.9.5

- **Condiciones extra en «Editar o añadir efecto»**: en los bloques de disparador, habilidad activada, lealtad y maná hay una fila **CONDICIONES → ＋ condición** (todas deben cumplirse; cada una puede invertirse con **NO**). Se suman a las de siempre (turno, «controlas N o más», vida, una vez por turno). Tipos:
  - **Fase y turno**: la fase actual es (Enderezar, Mantenimiento, Robo, cualquier Principal, Principal 1/2, Combate, Final), es tu turno, tu número de turno (≥/≤/=), la pila está vacía.
  - **Combate**: hay criaturas atacando, te están atacando (a ti o a tus planeswalkers), esta carta ataca, esta carta bloquea.
  - **Campo**: permanentes de un tipo (tú / algún rival / todos los rivales; al menos / como mucho / exactamente N). El tipo admite `tapped`, `untapped`, `token`, `nontoken` y `other` (p. ej. `untapped creature`); vacío cuenta todas las permanentes.
  - **Zonas**: cartas en cementerio, exilio (con filtro de tipo opcional), mano y biblioteca, de ti, de algún rival o de todos.
  - **Vida**: tu vida / la de algún rival / la de todos los rivales (≥/≤/=), tienes más / menos vida que todos los rivales.
  - **Comandante**: está en la zona de mando, está en el campo, veces que lo has lanzado.
  - **Esta carta**: está girada, tiene N o más contadores de un tipo.
- Técnicamente: el catálogo es `FXB_CX` (`fxblocks.js`); cada condición se guarda en `b.cx` y se compila a `cond.x`. El motor las evalúa en `condOk()` → `cxOk()` (`engine.js`), así que valen igual para disparadores, `useAb`, la lista de habilidades usables, la lealtad y los segmentos de maná (`fxbManaSegs`). Los datos se normalizan con `fxbCxClean` (sirve también para votos e importaciones; máximo 12 condiciones por bloque). Se pasan a bloques y vuelven (`fxbFromInfo`).
- Sigue sin condiciones el bloque «Al resolverse» (hechizos).
- Tests nuevos en `tests/fxblocks.test.js` y `tests/fxeditor.test.js`.

## Novedades 0.8.9

- **«You draw X cards and you lose Y life»** (Night's Whisper, Phyrexian Arena, «you draw a card and lose 1 life», «Draw two cards. You lose 2 life.»): antes solo se aplicaba el robo y la pérdida de vida se ignoraba sin avisar. Ahora el parser añade `loseme N` junto a `draw N` (la versión con «target player … and loses N life» sigue siendo `drawt` + `dmgtarget`). `PV` sube a 18 para re-parsear las cartas en caché.
- **Spree / modos con objetivos distintos** (p. ej. «Destroy target creature» + «Target player draws…»): cada modo elegido pide **su propio objetivo** (`tkAll` en `targeting.js`, `pickTargets` los pide uno tras otro). El objetivo viaja en `tg.by = {origen: objetivo}` (`'f'` = efecto fijo, número = modo); `playCard` valida cada uno con el tipo de su modo y `runFx` ejecuta cada modo con el suyo. Con un solo objetivo todo funciona como antes. Las habilidades activadas con modos se resolvieron en 0.8.9.1 (ver abajo).
- Tests nuevos en `tests/parser.test.js` y `tests/spree.test.js`.

## Novedades 0.8.9.1

- **Habilidades activadas con modos y objetivos distintos** («{2}, {T}: Choose two — • Destroy target creature. • Target player draws a card…»): igual que los hechizos con Spree, cada modo elegido pide **su propio objetivo**. `useClick` (`targeting.js`) usa `tkAll` + `pickTargets`; `useAb` (`engine.js`) valida cada objetivo de `tg.by` con el tipo de su modo; y el menú de X en cadena (`xOk`, `ui.js`) pide los objetivos de los modos que `useAb` elegirá solo (los `min` primeros). Con un único objetivo todo sigue igual.
- **`runFx` también lee `by` en habilidades y disparadores**: en un hechizo el objetivo está en `it.tg`, pero en una habilidad/disparador vive en `it.e.tg`; ahora se lee `ev.tg.by`, que cubre los dos casos (antes `by` solo se aplicaba a hechizos).
- **Resguardo con varios objetivos** (`wardTax`, `keywords.js`): se suma el Resguardo de cada permanente rival distinto (una sola vez por permanente), tanto en habilidades como en hechizos con `tg.by`. Antes solo contaba el primer objetivo.
- **Sigue pendiente**: las habilidades de lealtad de planeswalker con modos (`useAb`, rama `pw`) no validan el tipo de los objetivos (ni los modos) en el motor; y las habilidades con modos activadas desde los menús rápidos de cadena (sin X) se activan sin elegir objetivo, como antes.
- Tests nuevos: `tests/ability-targets.test.js`.

## Novedades 0.8.8

- **Mirage Mirror**: `{2}: becomes a copy of target artifact, creature, enchantment, or land until end of turn` (efecto `becopy`). El permanente guarda su identidad en `m.mm` y la recupera en la limpieza; si muere siendo copia, va al cementerio como Mirage Mirror.
- **Emblema de Tezzeret (−7)**: los emblemas son ahora disparadores permanentes del jugador (`p.em`), que `emit()` recorre igual que los permanentes. Nuevo evento `combat` (inicio de combate). El efecto `robot n` pone contadores en un artefacto tuyo y, si no es criatura, lo convierte en un Robot 0/0 (carta derivada, ver `synth`). La IA elige el artefacto: primero criaturas artefacto, luego la de mayor coste.
- **Deadpool, Trading Card y similares**: el parser entiende `you lose N life.` (frase completa), `each other player draws a card` (`drawoth`) y `As ~ enters, you may exchange its text box and another creature's` (`kw.tx`). El intercambio crea cartas derivadas con el texto cambiado (`txCard`, `applyTx`); el tipo, la fuerza y el nombre no cambian y al ir al cementerio vuelve la carta real. Eliges con quién (o «No intercambiar»); el Dummy intercambia con la criatura más cara.
- Las cartas derivadas se envían a los demás jugadores con `cdata` en partidas en línea.
- **Regla de la leyenda** con elección: si controlas dos permanentes legendarios con el mismo nombre (por nombre real, así cuentan las copias y las cartas con texto cambiado) eliges cuál conservas (`S.ch` `legend` → `legendPick`); el Dummy y el modo manual conservan la más nueva.
- **Annihilator N** (`annih`): al atacar, el jugador defendido sacrifica N permanentes y los elige él (`pick` de tipo `annih`); el Dummy sacrifica los más baratos, y si tiene N o menos los sacrifica todos.
- Mirage Mirror copiando un Aura: el controlador elige qué encanta (regla 303.4i) según su línea «Enchant …» (criatura, artefacto, tierra, permanente, «you control», «opponent controls»), sin poder encantarse a sí mismo; con un solo objeto legal se pega solo. Sin objeto legal va al cementerio como Mirage Mirror. Al acabar el turno deja de encantar. El artefacto del emblema de Tezzeret lo eliges tú cuando hay varios (`pick` de tipo `robot`).
- Limitaciones: el motor no implementa el efecto de las Auras en general, solo el pegado (`m.att`); «Enchant player» no tiene objeto legal. Annihilator contra un planeswalker hace sacrificar al controlador del planeswalker (ya estaba bien).

## Cartas de combo (0.8.7.9)

Efectos nuevos del intérprete (`parser.newFx`, `engine.doFx2`) y sus reglas:

- **Elecciones del jugador** (`S.ch`): `rev` (¿repetir?: Ad Nauseam, Tainted Pact → `revGo`), `nm` (elegir nombre: Demonic Consultation → `nameDone`; incluye «un nombre que no está», que exilia toda la biblioteca) y `look` (mano rival: Duress → `lookDone`). El Dummy y el modo manual resuelven solos. Scheming Symmetry usa el tutor con `dst: ['top']` (tú y el oponente elegido) y Praetor's Grasp el tutor con `lq` (biblioteca ajena).
- **Maná**: `manathr <alto> <base>` (umbral de Cabal Ritual), `manaart n` (Metalworker: revela todos los artefactos de la mano).
- **Costes alternativos** (`kw.alt`): «pay {1}{B} / N life / exile a black card from your hand rather than pay…», con condición «if you control a Swamp» o «if it's not your turn». Botón **Lanzar con coste alternativo** en el menú de la carta de la mano (`playCard(…, 'alt')`). Baleful Mastery hace robar al rival si se pagó {1}{B}.
- **Pagar X vida** (`kw.xl`, Toxic Deluge): menú para elegir X (nunca más de tu vida − 1).
- **Reglas permanentes** (`kw.*`): `nountap` (Mana Vault ya no se endereza solo), `skipdraw` + `discexile` + `necro` (Necropotence), `bauble` (Vexing Bauble anula lo lanzado sin gastar maná), `pwsac` (Phyrexian Devourer se sacrifica con fuerza 7+; su coste «exiliar la carta de arriba» fija X).
- **Eventos nuevos**: `untap` (Mesmeric Orb), `drawstep` (Mana Vault), y los disparadores aceptan `art` (artefacto que entra: Grinding Station, Tezzeret) e `iftap`.
- **Verbos**: `tapt`, `untapcnt`, `topn` (Sensei's Top: reordena con `scryDone`), `selftop`, `millev`, `wipeent` (Force of Despair solo mata lo que entró este turno).

Praetor's Grasp exilia la carta boca abajo en tu zona de exilio y puedes jugarla (hechizo o tierra) desde el visor de Exilio mientras siga allí (`p.xg`, `playCard(…, 'exp')`). Scheming Symmetry te deja elegir los dos jugadores (`S.ch` `pl2` → `symmPick`; con dos jugadores vivos son esos dos, y el Dummy/modo manual usan «tú y el rival»). Force of Despair te deja elegir qué carta negra exiliar (selector en `playAt`, `exbList`). **Aproximaciones que quedan**: la carta de Praetor's Grasp va a *tu* exilio (no al del dueño) y su nombre aparece en tu visor; Scheming Symmetry elige los objetivos al resolverse, no al lanzarse. Mirage Mirror y el emblema de Tezzeret se automatizaron en 0.8.8.

## Novedades · Playmat por jugador

- Cada tablero se pinta con el playmat de **su dueño** (`matApply` en `js/playmat.js`, llamado al final de `renderBoards`). Los tableros grandes, pequeños y de cuadrícula calculan la imagen para su propia caja.
- **Online**: el playmat no va dentro del estado `S` (se reenvía en cada jugada). El invitado manda `{t:'mat'}` al anfitrión, que lo guarda y lo reparte con `{t:'mats'}`; al empezar, `matSendAll()` reparte todos. El dueño es siempre el remitente real del mensaje.
- **Seguridad**: solo se aceptan imágenes `data:` jpeg/png/webp de hasta 600 000 caracteres (`matClean`); nunca URLs de terceros (no se filtra la IP ni se carga contenido remoto de otro jugador). El servidor solo reenvía `mat` de quien ya está en la sala y `mats` solo del anfitrión.
- También: el mismo jugador que pide entrar dos veces a una sala ya no ocupa dos plazas.
- Tests: `tests/playmat.test.js`, `tests/rooms-server.test.js` (reenvío) y `tests/browser/playmat.test.js` (dos navegadores P2P simulados).

## Novedades · Efectos por bloques: ajustes que sí funcionan y más opciones

- **Arreglo**: el editor ofrecía «esta carta» y filtros de tipo en eventos que no tienen carta (mantenimiento, robar, ganar vida, lanzar…), así que el efecto nunca se disparaba. Ahora cada evento muestra solo lo que puede cumplirse (`fxbEvc` en `js/fxblocks.js`): eventos de carta → esta/mía/otra mía/cualquiera + tipo; lanzar → quién lo lanza + tipo del hechizo; robar y ganar vida → tú o cualquiera; fases → en tu turno o en el de cualquiera. Los bloques guardados con un ajuste imposible se leen como el primero válido.
- **Nuevo evento «Al salir del campo»** (`leaves`, con destino: cualquier zona, cementerio, exilio, mano o encima de la biblioteca). Se emite desde `leaveBf` antes de `dies`.
- **Fila «SOLO SI»** en disparadores y habilidades activadas (`condOk` en `js/engine.js`): solo en mi turno / en el de un rival, solo si controlas N o más de un tipo, vida como mucho / al menos N, y «una vez por turno».
- **Acciones nuevas**: «pierdes N vida» y «sacrificas esta carta».
- Tests: `tests/fxblocks.test.js` y `tests/fxeditor.test.js`.
