/* 0.8.9.1 · Habilidades activadas con modos y objetivos distintos («Choose two — destroy target creature / target player draws…»):
   cada modo elegido pide y usa SU objetivo (antes todos compartían uno). node --test tests/ */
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
});
const ctx = loadModules(['utils', 'storage', 'data', 'bracket', 'parser', 'fxblocks', 'keywords', 'targeting', 'combat', 'engine', 'ui'], {
  render() {},
  toast() {},
  hidePop() {},
  modal(h) {
    shown = h;
  },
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

card('Prueba Modal', 'Artifact', '{2}, {T}: Choose two —\n• Destroy target creature.\n• Target player draws a card.\n• You gain 2 life.', '{2}');
card('Oso', 'Creature — Bear', '', '{1}{G}');
card('Guardián', 'Creature — Human', 'Ward {2}', '{1}{W}');
card('Isla', 'Basic Land — Island', '{T}: Add {U}.');

const mk = (i, bf) => ({
  n: 'J' + i,
  owner: 'o' + i,
  life: 40,
  lib: ['Isla', 'Isla', 'Isla', 'Isla'],
  hand: [],
  bf,
  gy: [],
  ex: [],
  cns: [],
  cz: [],
  ct: {},
  cd: [{}, {}],
  dead: false,
  mana: { W: 0, U: 0, B: 0, R: 0, G: 0, C: i === 0 ? 2 : 0 },
  tn: 5,
});
const bf = (id, c) => ({ id, c, tap: false, tc: 1, x: 0, y: 0, ct: {} });
const game = (oppBf) => {
  run(
    `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:2,target:1,auto:true,man:false,sbx:false,pr:null,tk:3,` +
      `P:[${JSON.stringify(mk(0, [bf(1, 'Prueba Modal')]))},${JSON.stringify(mk(1, oppBf || [bf(2, 'Oso')]))}]};HUD=0;CID='o0';NET={role:'host',code:'T',room:null};`
  );
  shown = null;
};
const settle = () => run('for(let k=0;k<8&&S.stack.length;k++){ pass(0); pass(1); }');

test('el parser lee la habilidad como «elige dos» con objetivos de tipos distintos', () => {
  game();
  const a = run(`info('Prueba Modal').ab[0]`);
  assert.equal(a.modes.min, 2);
  assert.deepEqual(run(`tkAll(fxOf('Prueba Modal', info('Prueba Modal').ab[0]), info('Prueba Modal').ab[0].modes, [0,1])`), [
    [0, 'creature'],
    [1, 'player'],
  ]);
});

test('useClick pide un objetivo por modo y cada efecto usa el suyo (criatura del rival, jugador = uno mismo)', () => {
  game();
  run('useClick(0,1,0)'); /* abre el menú de modos */
  assert.match(shown, /Confirmar/);
  run('mdTog(0);mdTog(1);mdOk()'); /* modos 0 y 1 */
  assert.match(shown, /Elige objetivo/);
  assert.match(shown, /destroy target creature/, 'primero el objetivo del modo «destroy»');
  run('tgDone(0)'); /* la única criatura: Oso del rival */
  assert.match(shown, /Elige objetivo/);
  assert.match(shown, /target player draws a card/, 'después el del modo «draws»');
  run('tgDone(0)'); /* jugador 0: uno mismo */
  settle(); /* con 2 jugadores la pila se resuelve sola */
  assert.equal(run('S.P[0].bf[0].tap'), true, 'la habilidad se activó');
  assert.equal(run('S.P[1].bf.length'), 0, 'el Oso fue destruido');
  assert.deepEqual(run('S.P[1].gy'), ['Oso']);
  assert.equal(run('S.P[0].hand.length'), 1, 'robó el jugador elegido en el 2.º objetivo');
  assert.equal(run('S.P[1].hand.length'), 0, 'el rival NO robó (antes todos compartían el 1.er objetivo)');
});

test('con un solo modo con objetivo se pide un único objetivo, como antes', () => {
  game();
  run('useClick(0,1,0)');
  run('mdTog(0);mdTog(2);mdOk()'); /* destroy + gain: solo uno apunta */
  assert.match(shown, /Elige objetivo/);
  run('tgDone(0)');
  settle();
  assert.equal(run('S.P[0].bf[0].tap'), true);
  assert.equal(run('S.P[1].bf.length'), 0);
  assert.equal(run('S.P[0].life'), 42);
});

test('useAb valida cada objetivo con el tipo de su modo', () => {
  game();
  const bad = `{t:'b',q:1,id:2,by:{0:{t:'b',q:1,id:2},1:{t:'b',q:1,id:2}}}`; /* el modo «draws» no admite una criatura */
  run(`useAb(0,1,0,null,0,null,${bad},[0,1])`);
  settle();
  assert.match(run('S.err.m'), /Objetivo inválido/, 'se rechaza');
  assert.equal(run('S.P[0].mana.C'), 2, 'sin pagar');
  assert.equal(run('S.P[0].bf[0].tap'), false);
  assert.equal(run('S.P[1].bf.length'), 1);
  const ok = `{t:'b',q:1,id:2,by:{0:{t:'b',q:1,id:2},1:{t:'p',q:1}}}`;
  run(`useAb(0,1,0,null,0,null,${ok},[0,1])`);
  settle();
  assert.equal(run('S.P[0].bf[0].tap'), true, 'con los tipos correctos se acepta');
  assert.equal(run('S.P[1].bf.length'), 0);
  assert.equal(run('S.P[1].hand.length'), 1);
  assert.equal(run('S.P[0].hand.length'), 0);
});

test('Resguardo: con varios objetivos se suma el de cada permanente rival distinto (una vez cada uno)', () => {
  game([bf(2, 'Guardián'), bf(3, 'Oso')]);
  assert.equal(run(`wardTax(0,{t:'b',q:1,id:2}).mana`), '{2}');
  assert.equal(run(`wardTax(0,{t:'b',q:1,id:2,by:{0:{t:'b',q:1,id:2},1:{t:'b',q:1,id:2}}}).mana`), '{2}', 'el mismo permanente no cobra dos veces');
  assert.equal(run(`wardTax(0,{t:'b',q:1,id:3,by:{0:{t:'b',q:1,id:3},1:{t:'p',q:1}}}).mana`), '', 'sin Resguardo no cobra');
  /* la habilidad con el Guardián como objetivo del modo «destroy» cuesta {2} + {2} de Resguardo: con 2 de maná no alcanza */
  const tg = `{t:'b',q:1,id:2,by:{0:{t:'b',q:1,id:2},1:{t:'p',q:0}}}`;
  run(`useAb(0,1,0,null,0,null,${tg},[0,1])`);
  assert.equal(run('S.P[0].bf[0].tap'), false, 'sin maná para el Resguardo: no se activa');
  assert.equal(run('S.P[0].mana.C'), 2);
  run('S.P[0].mana.C=4');
  run(`useAb(0,1,0,null,0,null,${tg},[0,1])`);
  settle();
  assert.equal(run('S.P[0].bf[0].tap'), true);
  assert.equal(run('S.P[0].mana.C'), 0, 'pagó {2} + {2} de Resguardo');
});
