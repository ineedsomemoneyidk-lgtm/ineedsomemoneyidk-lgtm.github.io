# Commander Arena

Simulador de Commander (EDH) para jugar en el navegador: mazos desde Scryfall/EDHREC/Archidekt/Moxfield, motor de reglas con fases, pila, maná, cadenas y reacciones, combate con bloqueos, planeswalkers, contadores, fichas, tutores, compañeros, sandbox y modo manual. Multijugador local (varias pestañas) o real con un servidor WebSocket.

## Cómo usarlo

| Quiero…                             | Hago…                                                                                                       |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Jugar ya, solo o en varias pestañas | Abrir `index.html` en el navegador (funciona como archivo, sin instalar nada)                               |
| Jugar con amigos de verdad          | `cd server && npm install && npm start`, y abrir `http://tu-ip:8080` (el servidor también sirve el cliente) |
| Jugar online subiendo solo los archivos a un hosting estático (Netlify, GitHub Pages, etc.) | Subir la carpeta tal cual. Al crear la partida deja marcado **🌐 Partida online** y pasa el código de 4 letras; tus amigos usan **Unirse a partida → código**. Conexión directa entre navegadores (WebRTC con PeerJS, necesita internet; el anfitrión mantiene su pestaña abierta) |
| Poner mi propio fondo | **Fondo → 🖼 Imagen propia** (inicio, ☰ o Accesibilidad): sube una imagen o pega una URL y ajusta zoom, posición (también arrastrando la vista previa) y oscurecido; avisa si el encuadre deja bordes o recorta demasiado |
| Volver al menú inicial | Botón **🏠 Inicio** arriba en los menús, y **🏠** (o ☰ → *Volver al menú inicial*) dentro de la partida |
| Usar el efecto de enderezar de una carta girada | Pasar el mouse sobre ella y pulsar **T** (o doble clic): si tiene un efecto con {Q} se activa; si tiene varios, eliges cuál |
| Repetir un combo infinito | Hacer la secuencia **a mano una vez** (girar/activar hasta que el tablero quede igual y salgas ganando maná, vida o daño): sale el menú «¡Encontraste un combo infinito!» con un contador de veces. Si tienes varios combos usables eliges uno. Para volver a abrirlo: **C** o ☰ → *Combos infinitos* |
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
│   ├── keywords.js       habilidades de palabra clave: hasKw(), protección, antimaleficio, resguardo, iconos
│   ├── targeting.js      elegir objetivos, tutores, valor de X
│   ├── combat.js         ataques, bloqueos, daño, estado-based
│   ├── engine.js         fases, pila, maná, acciones del juego, arranque de partida
│   ├── net.js            mensajes entre jugadores (bus local o WebSocket)
│   ├── ui.js             render del DOM: menús, constructor, tablero, mano, menú de carta
│   ├── accessibility.js  opciones de accesibilidad y todo lo que no encaja en otro módulo
│   └── main.js           arranque y navegación entre pantallas
├── db/
│   ├── effects.json      efectos ya procesados, por oracle_id (lo genera tools/build-effects.js)
│   └── overrides.json    correcciones hechas a mano
├── tools/
│   ├── build-effects.js  lee Scryfall y genera db/effects.json
│   └── load-modules.js   carga js/*.js en Node (lo usan los tests y la herramienta)
├── server/               solo para multijugador real
│   ├── package.json · index.js (WebSocket + cliente estático) · rooms.js · .env.example
└── tests/
    ├── parser.test.js    ¿Blood Artist se parsea bien? (y tutores, X, fichas, overrides…)
    ├── mana.test.js      tierras duales, costes híbridos, X, plan de giros
    ├── decklist.test.js  formatos de lista
    ├── bracket.test.js   analizador de brackets
    ├── interpreter.test.js intérprete de texto: modos, «al girar eliges 1», disparadores con modos, nuevos verbos
    ├── mulligan.test.js  mulligan de Londres y maná manual
    ├── mana-sources.test.js Sol Ring, Lotus, «cualquier color», costes a cambio (vida, daño, sacrificio)
    ├── avg-lands.test.js           respaldo EDHREC (36 tierras) y botones de bracket del menú del comandante
    ├── untap-cost.test.js          coste {Q} (Pili-Pala) y Trazyn heredándolo del cementerio
    ├── graveyard-sacrifice.test.js sacrificios con recompensa, robar/enderezar/adivinar, reanimar, retrospectiva, unearth
    ├── graveyard-zones.test.js Escape, Disturb, Embalm, permisos del cementerio, Animate Dead, fuerza temporal, Ghave
    ├── keywords.test.js  Volar, primer golpe, doble daño, arrollar, amenaza, antimaleficio, velo, protección, resguardo, indestructible
    ├── tap-effects.test.js girar a mano: efecto único directo, popup con 2+ efectos, Trazyn y su cementerio
    ├── untap-key.test.js   T sobre una carta girada: efectos con {Q} (directo, popup con 2+, Trazyn)
    ├── combo.test.js       combos infinitos: detección al hacer la secuencia a mano, menú con contador, varios combos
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
- Un modo que el intérprete no entiende se puede elegir igual: deja su texto en el registro para resolverlo a mano.

### Sacrificios, costes y cementerio

- **Costes de sacrificio** (`xc.k = 'sac'`): `ty` es una expresión regular sobre el tipo («artifact|creature»), `oth` = «another» (no puede ser la propia carta), `nt` = «nontoken». Una criatura **sí** puede sacrificarse a sí misma con «Sacrifice a creature». `xcSacOk` (en `js/parser.js`) valida igual en motor e interfaz.
- **Maná con coste** (Ashnod's Altar, Krark-Clan Ironworks, Phyrexian Altar): se activa desde el menú de la carta, no usa la pila y la reserva sube al instante.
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
- Combate simplificado: sin daño de primer golpe/doble golpe ni asignación manual de daño; el daño se reparte al salir de la fase de combate.
- Descartar (`discopp`/`disctarget`) descarta solo la carta más barata, y el sacrificio (`edict`) la criatura más barata: el rival no elige.
- El intérprete cubre los verbos listados arriba; efectos como «gana control» quedan «sin interpretar», igual que los cambios de fuerza que escalan («+1/+1 for each…», «where X is…»). Los temporales fijos («gets +2/+2 until end of turn») sí se leen, pero «first strike», «menace», «indestructible» y «hexproof» concedidos solo se anotan: el combate no los aplica.
- Cementerio: retrospectiva solo con coste de maná. Los permisos permanentes se leen del Oracle (Crucible of Worlds, Muldrotha, Karador, Lurrus, Kess, Gisa and Geralf); no están Underworld Breach, Mission Briefing, el flash de Necromancy ni el descuento de Karador. Lo que muere va al cementerio de quien lo controla, no al de su dueño (afecta a lo reanimado del rival).
- «Adivinar» e «inspeccionar» sí se eligen a mano; el color de «un maná de cualquier color» sin {T} (Phyrexian Altar) lo escoge el motor según tu mano.
- Los disparadores automáticos eligen solos el objetivo (el rival seleccionado).
- Las cartas con partes que el intérprete no entiende quedan listadas en 🧩 para definirlas a mano.
