/* Combos infinitos: solo se descubren si el jugador hace la secuencia a mano; al completarla (y dejar algo a favor) se ofrece
   repetirla N veces, eligiendo entre todos los combos usables. Motor + interfaz en Node (con stubs del DOM). node --test tests/ */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');
let shown = null;
const el = () => ({
  classList: { add() {}, remove() {}, toggle() {} },
  set innerHTML(v) {
    shown = v;
  },
  get innerHTML() {
    return '';
  },
  style: {},
  dataset: {},
  value: '',
  querySelector: () => null,
});
const ctx = loadModules(['utils', 'storage', 'data', 'bracket', 'parser', 'fxblocks', 'keywords', 'targeting', 'combat', 'engine', 'ui'], {
  render() {},
  toast() {},
  hidePop() {},
  document: {
    getElementById: () => el(),
    addEventListener() {},
    querySelectorAll: () => [],
    querySelector: () => el(),
    createElement: () => el(),
  },
  window: {},
});
const run = (c) => norm(vm.runInContext(c, ctx));
vm.runInContext('render=()=>{}', ctx);
const card = (n, t, o, mc) =>
  run(`CACHE[${JSON.stringify(n)}]=${JSON.stringify({ n, t, o: o || '', im: '', mc: mc || '' })};PAR={};FXDB={}`);

/* «{T}: Add 4 · {3}: Untap» deja +1 maná por vuelta; con 3 de maná de salida el combo es neutro (Basalt Monolith de verdad) */
card('Monolito+', 'Artifact', '{T}: Add {C}{C}{C}{C}.\n{3}: Untap Monolito+.', '{3}');
card('Monolito++', 'Artifact', '{T}: Add {C}{C}{C}{C}{C}.\n{4}: Untap Monolito++.', '{3}');
card('Monolito', 'Artifact', '{T}: Add {C}{C}{C}.\n{3}: Untap Monolito.', '{3}');
card('Sol Ring', 'Artifact', '{T}: Add {C}{C}.', '{1}');
card('Isla', 'Basic Land — Island', '{T}: Add {U}.');
card('Cmd', 'Legendary Creature', '');

const game = (names) => {
  run(
    `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:1,man:false,auto:true,pr:null,P:[{n:'J',owner:'o0',life:40,lib:['Isla','Isla','Isla'],hand:[],` +
      `bf:${JSON.stringify(names.map((c, i) => ({ id: i + 1, c, tap: false, tc: 1, x: 0, y: 0, ct: {} })))},gy:[],ex:[],` +
      `cns:['Cmd'],cz:[],ct:{},cd:[{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:3},` +
      `{n:'D',owner:'dummy',life:40,lib:['Isla'],hand:[],bf:[],gy:[],ex:[],cns:['Cmd'],cz:[],ct:{},cd:[{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:3}]};` +
      `HUD=0;CID='o0';NET={role:'host',code:'T',room:null};CBH={s:null,h:{}};CBK=null;CBSEL=null;CBN=10`
  );
  shown = null;
};
const pool = () => run('S.P[0].mana.C');
const tapped = (i = 0) => run(`S.P[0].bf[${i}].tap`);
const combos = () => run('S.P[0].cmb||[]');
const last = () => run('S.log[0][0]');
/* lo que haría el jugador a mano: girar la carta y pagar su habilidad de enderezar (1 = índice de «{n}: Untap») */
const loop = (id) => {
  run(`doAct('o0','tap',[0,${id}])`);
  run(`doAct('o0','useAb',[0,${id},1,null,0,null,null,null,null,null])`);
  if (run('!!S.pr')) run("doAct('o0','chainPass',[S.pr.wait])");
};

test('hacer a mano la secuencia «girar + pagar {3}: enderezar» descubre un combo con +1 maná por vuelta', () => {
  game(['Monolito+']);
  loop(1);
  assert.equal(combos().length, 1);
  assert.equal(combos()[0].name, 'Monolito+');
  assert.equal(combos()[0].g.m, 1);
  assert.equal(combos()[0].n, 2, 'dos acciones');
  assert.equal(run('S.cbm.q'), 0, 'el menú se abre para quien hizo la secuencia');
  assert.equal(run('S.cbm.ok[S.cbm.sel]'), true);
  assert.equal(pool(), 1, 'la vuelta manual ya dejó +1');
  assert.equal(tapped(), false);
});

test('Monolito sin extras (+0 neto): no es un combo', () => {
  game(['Monolito']);
  loop(1);
  assert.equal(combos().length, 0);
  assert.equal(run('S.cbm'), undefined);
});

test('girar solo una fuente de maná (sin volver a un estado anterior): no es un combo', () => {
  game(['Sol Ring']);
  run("doAct('o0','tap',[0,1])");
  assert.equal(combos().length, 0);
  assert.equal(run('S.cbm'), undefined);
});

test('sin haber hecho la secuencia no hay combos: comboOpen avisa y no abre nada', () => {
  game(['Monolito+']);
  run("doAct('o0','comboOpen',[0])");
  assert.equal(run('S.cbm'), undefined);
  assert.ok(run('S.err.m').includes('Aún no descubriste'));
});

test('repetir: N vueltas reales dejan N manás más y la carta enderezada', () => {
  game(['Monolito+']);
  loop(1);
  const id = run('S.cbm.sel');
  run(`doAct('o0','comboRun',[0,${id},5])`);
  assert.equal(pool(), 1 + 5);
  assert.equal(tapped(), false);
  assert.equal(run('S.cbm'), null, 'el menú se cierra');
  assert.match(last(), /repite «Monolito\+» 5 veces/);
  assert.equal(run('S.log.length < 10'), true, 'un solo resumen en el registro, no una línea por vuelta');
});

test('repetir 1 vez usa el singular y el contador se limita a 10 000', () => {
  game(['Monolito+']);
  loop(1);
  const id = run('S.cbm.sel');
  run(`doAct('o0','comboRun',[0,${id},1])`);
  assert.match(last(), /1 vez/);
  assert.equal(pool(), 2);
  game(['Monolito+']);
  loop(1);
  const id2 = run('S.cbm.sel');
  const t = Date.now();
  run(`doAct('o0','comboRun',[0,${id2},999999])`);
  assert.equal(pool(), 1 + 10000);
  assert.ok(Date.now() - t < 5000, 'no se cuelga con 10 000 vueltas');
});

test('el estado sigue siendo JSON puro (se envía a los demás jugadores)', () => {
  game(['Monolito+']);
  loop(1);
  assert.doesNotThrow(() => JSON.parse(run('JSON.stringify(S)') && vm.runInContext('JSON.stringify(S)', ctx)));
});

test('no se puede repetir si la carta ya no está como al empezar la secuencia', () => {
  game(['Monolito+']);
  loop(1);
  const id = run('S.cbm.sel');
  run('S.cbm=null;S.P[0].bf[0].tap=true');
  run("doAct('o0','comboOpen',[0])");
  assert.equal(run('S.cbm.ok[' + id + ']'), false);
  assert.equal(run('S.cbm.sel'), null);
  run(`doAct('o0','comboRun',[0,${id},5])`);
  assert.equal(pool(), 1, 'no cambió nada');
  assert.equal(tapped(), true);
});

test('con la pila ocupada no se abre ni se repite', () => {
  game(['Monolito+']);
  loop(1);
  const id = run('S.cbm.sel');
  run("S.cbm=null;S.stack.push({k:'trig',q:0,src:'x',fx:[],modes:null,e:{}})");
  run("doAct('o0','comboOpen',[0])");
  assert.equal(run('S.cbm'), null);
  run(`doAct('o0','comboRun',[0,${id},3])`);
  assert.equal(pool(), 1);
});

test('solo el dueño puede repetir su combo', () => {
  game(['Monolito+']);
  loop(1);
  const id = run('S.cbm.sel');
  run(`doAct('intruso','comboRun',[0,${id},5])`);
  assert.equal(pool(), 1);
});

test('una acción que no es girar/activar corta el registro de la secuencia', () => {
  game(['Monolito+']);
  run("doAct('o0','tap',[0,1])");
  assert.equal(run('CBH.h[0].length'), 2);
  run("doAct('o0','setOpt',[0,'at',false])");
  assert.equal(run('Object.keys(CBH.h).length'), 0);
});

test('modo manual: no se detectan combos', () => {
  game(['Monolito+']);
  run('S.man=true');
  loop(1);
  assert.equal(combos().length, 0);
});

test('varios combos: el menú los lista todos y se puede elegir cuál repetir', () => {
  game(['Monolito+', 'Monolito++']);
  loop(1);
  assert.equal(combos().length, 1);
  run('S.cbm=null');
  run("doAct('o0','tap',[0,2])");
  run("doAct('o0','useAb',[0,2,1,null,0,null,null,null,null,null])");
  if (run('!!S.pr')) run("doAct('o0','chainPass',[S.pr.wait])");
  assert.equal(combos().length, 2);
  assert.deepEqual(combos().map((c) => c.g.m), [1, 1]);
  const [a, b] = combos().map((c) => c.id);
  assert.deepEqual(run('S.cbm.ok'), { [a]: true, [b]: true });
  run('renderChain()');
  assert.match(shown, /¡Encontraste un combo infinito!/);
  assert.match(shown, /Tienes 2 combos/);
  assert.match(shown, /Monolito\+\+/);
  /* elegir el primero y repetirlo 7 veces */
  const p0 = pool();
  run(`cbPick(${a})`);
  run('cbSet(7,1)');
  run('cbGo()');
  assert.equal(pool(), p0 + 7);
  assert.equal(tapped(0), false);
  assert.equal(tapped(1), false);
});

test('menú: contador con − / + / escritura, mínimo 1 y máximo 10 000', () => {
  game(['Monolito+']);
  loop(1);
  run('renderChain()');
  assert.match(shown, /id=\"cbn\"/);
  assert.match(shown, /value=\"10\"/);
  run('cbAdd(1)');
  assert.equal(run('CBN'), 11);
  run('cbSet(0,1)');
  assert.equal(run('CBN'), 1);
  run('cbSet(123456789,1)');
  assert.equal(run('CBN'), 10000);
  run('cbSet("abc",1)');
  assert.equal(run('CBN'), 1);
});

test('menú: «Ahora no» lo cierra sin repetir y el atajo C lo vuelve a abrir', () => {
  game(['Monolito+']);
  loop(1);
  run("doAct('o0','comboClose',[0])");
  assert.equal(run('S.cbm'), null);
  assert.equal(pool(), 1);
  run("doAct('o0','comboOpen',[0])");
  assert.equal(run('S.cbm.q'), 0);
  assert.equal(run('S.cbm.ok[S.cbm.sel]'), true);
});

test('menú: el texto muestra lo que se ganará con el contador elegido', () => {
  game(['Monolito+']);
  loop(1);
  run('renderChain()');
  run('cbSet(25,1)');
  run('renderChain()');
  assert.match(shown, /\+25 maná \(25C\)/);
  assert.match(shown, /2 acciones/);
});

/* Regresión: el menú de combos usaba S.cb, el mismo campo que el combate (S.cb.atk / S.cb.blk). Al detectar el combo, el
   dibujado del tablero (bdg) lanzaba «Cannot read properties of undefined (reading 'some')» y todo se congelaba. */
test('con el menú de combos abierto el tablero se sigue dibujando (bdg) y el combate no se pisa', () => {
  game(['Monolito+']);
  loop(1);
  assert.equal(run('!!S.cbm'), true, 'menú de combos abierto');
  assert.doesNotThrow(() => run('bdg(0,S.P[0].bf[0],1)'));
  assert.equal(run('S.cb'), undefined, 'el campo del combate no se toca');
  /* repetir el combo no borra un combate en curso */
  run('S.cb={atk:[{q:0,id:1,def:1}],blk:[]}');
  const id = run('S.cbm.sel');
  run(`doAct('o0','comboRun',[0,${id},3])`);
  assert.equal(run('S.cb.atk.length'), 1, 'los atacantes declarados siguen ahí');
  assert.equal(run('S.cbm'), null);
});

test('el combo se puede volver a hacer a mano y a repetir varias veces seguidas sin que se trabe', () => {
  game(['Monolito+']);
  loop(1);
  const id = run('S.cbm.sel');
  run(`doAct('o0','comboRun',[0,${id},2])`);
  loop(1);
  assert.doesNotThrow(() => run('bdg(0,S.P[0].bf[0],1)'));
  run(`doAct('o0','comboOpen',[0])`);
  assert.equal(run('!!S.cbm'), true, 'el atajo C reabre el menú');
  run(`doAct('o0','comboRun',[0,${run('S.cbm.sel')},4])`);
  assert.equal(tapped(), false);
  assert.ok(pool() >= 1 + 2 + 1 + 4);
});

/* Regresión: con el menú de combos abierto, activar otro efecto lo dejaba tapando el «¿Encadenar?» y todo lo siguiente se
   denegaba («Hay una cadena abierta»). Ahora cualquier otra acción cierra el menú y se puede seguir jugando. */
test('con el menú de combos abierto, otro efecto a mano lo cierra y no se traba la cadena', () => {
  card('Pozo', 'Artifact', '{2}, {T}: Draw a card.', '{2}');
  game(['Monolito+', 'Pozo']);
  loop(1);
  assert.equal(run('!!S.cbm'), true);
  run('S.P[0].mana.C=6');
  run("doAct('o0','useAb',[0,2,0,null,0,null,null,null,null,null])");
  assert.equal(run('S.cbm'), null, 'el menú se cerró solo');
  assert.equal(run('S.stack.length'), 1, 'el efecto está en la pila');
  run('renderChain()');
  assert.doesNotMatch(shown || '', /¡Encontraste un combo infinito!/);
  run("doAct('o0','chainPass',[S.pr.wait])");
  assert.equal(run('S.stack.length'), 0, 'el efecto se resolvió');
  /* y el combo sigue disponible con el atajo C */
  run("doAct('o0','comboOpen',[0])");
  assert.equal(run('!!S.cbm'), true);
});

test('el menú de combos no tapa una cadena o elección pendiente aunque siga abierto', () => {
  game(['Monolito+']);
  loop(1);
  run("S.pr={wait:0,last:0};S.stack.push({k:'trig',q:0,src:'x',fx:[],modes:null,e:{}})");
  shown = null;
  run('renderChain()');
  assert.doesNotMatch(shown || '', /¡Encontraste un combo infinito!/);
});

/* Si un efecto lanza una excepción al resolverse, el motor no puede quedarse «ocupado»: antes busy quedaba en true y a partir de
   ahí ningún efecto de la pila se aplicaba, sin ningún aviso. */
test('una excepción al resolver la pila no deja el motor atascado y se avisa', () => {
  game(['Monolito+']);
  run("S.stack.push({k:'trig',q:0,src:'x',fx:['gain 1'],modes:null,e:{id:1}})");
  vm.runInContext('var _rf=runFx; runFx=()=>{throw new Error("boom")}', ctx);
  vm.runInContext('console.error=()=>{}', ctx);
  vm.runInContext('try{run()}catch(e){}', ctx); /* la ruta de resolución automática (busy) */
  assert.equal(run('busy'), false, 'busy se libera aunque el efecto falle');
  vm.runInContext('runFx=()=>{throw new Error("boom")}', ctx);
  run("S.stack.push({k:'trig',q:0,src:'x',fx:['gain 1'],modes:null,e:{id:1}})");
  run("doAct('o0','resolveTop',[0])");
  vm.runInContext('runFx=_rf', ctx);
  assert.equal(run('QUIET'), 0);
  assert.match(run('S.log[0][0]') + (run('S.err&&S.err.m') || ''), /Error interno|boom/);
  /* y después todo sigue funcionando */
  run("S.stack.length=0");
  run("S.stack.push({k:'trig',q:0,src:'x',fx:['gain 3'],modes:null,e:{id:1}})");
  const l0 = run('S.P[0].life');
  run('run()');
  assert.equal(run('S.P[0].life'), l0 + 3, 'el efecto siguiente sí se aplica');
});
