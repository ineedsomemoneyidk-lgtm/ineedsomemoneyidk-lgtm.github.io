/* Girar a mano activa siempre el efecto de {T}: uno solo → directo; 2 o más → popup para elegir; Trazyn ofrece las
   habilidades de las cartas de su cementerio. Motor + interfaz en Node (con stubs del DOM). node --test tests/ */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');
let shown = null,
  closed = 0;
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

card('Isla', 'Basic Land — Island', '{T}: Add {U}.');
card('Sol Ring', 'Artifact', '{T}: Add {C}{C}.', '{1}');
card('Mind Stone', 'Artifact', '{T}: Add {C}.\n{1}, {T}, Sacrifice Mind Stone: Draw a card.', '{2}');
card('Sig', 'Artifact', '{T}: Add one mana of any color.', '{2}');
card('Pinger', 'Creature — Wizard', '{T}: Draw a card.');
card('Pili-Pala', 'Artifact Creature', 'Flying\n{2}, {Q}: Add one mana of any color. ({Q} is the untap symbol.)', '{2}');
card(
  'Trazyn the Infinite',
  'Legendary Artifact Creature — Necron',
  'Deathtouch\nPrismatic Gallery — As long as Trazyn the Infinite is on the battlefield, it has all activated abilities of all artifact cards in your graveyard.',
  '{4}{B}{B}'
);
card('Cmd', 'Legendary Creature', '');
card('Converter', 'Artifact', '{1}, {T}: Add {C}{C}.', '{2}');
card('Converter2', 'Artifact', '{2},{T}, Pay 1 life: Add one mana of any color.', '{2}');

const game = (names, gy) => {
  run(
    `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:1,man:false,pr:null,P:[{n:'J',owner:'o0',life:40,lib:['Isla','Isla','Isla'],hand:[],` +
      `bf:${JSON.stringify(names.map((c, i) => ({ id: i + 1, c, tap: false, tc: 1, x: 0, y: 0, ct: {} })))},gy:${JSON.stringify(gy || [])},ex:[],` +
      `cns:['Cmd'],cz:[],ct:{},cd:[{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:3}]};HUD=0;CID='o0';NET={role:'host',code:'T',room:null};`
  );
  shown = null;
};
const pool = () => run('S.P[0].mana');
const tapped = (i) => run(`S.P[0].bf[${i}].tap`);

test('tapEffects: Mind Stone tiene maná + robar; Sol Ring solo maná', () => {
  game(['Mind Stone', 'Sol Ring']);
  const e = run('tapEffects(0,S.P[0].bf[0])');
  assert.equal(e.segs.length, 1);
  assert.equal(e.abs.length, 1);
  assert.equal(run('tapEffects(0,S.P[0].bf[1])').abs.length, 0);
});

test('un solo efecto de maná: se gira directo, sin popup', () => {
  game(['Sol Ring']);
  run('tapClick(0,1)');
  assert.equal(shown, null);
  assert.equal(pool().C, 2);
});

test('un solo efecto que no es maná («{T}: Draw a card»): al girar se activa la habilidad', () => {
  game(['Pinger'], []);
  run('S.P[0].bf[0].tc=1;S.P[0].tn=5');
  run('tapClick(0,1)');
  assert.equal(shown, null, 'sin popup');
  assert.ok(tapped(0), 'se giró para pagar {T}');
  assert.equal(run('S.stack.length'), 1, 'la habilidad está en la pila');
});

test('2 o más efectos: abre el popup grande con maná y habilidad', () => {
  game(['Mind Stone', 'Isla', 'Isla']);
  run('tapClick(0,1)');
  assert.match(shown, /mnbig/);
  assert.match(shown, /Producir C/);
  assert.match(shown, /Draw a card|Robas/i);
  assert.equal(tapped(0), false, 'todavía no se giró: hay que elegir');
});

test('Trazyn: el popup lista las cartas del cementerio con sus habilidades', () => {
  game(['Trazyn the Infinite'], ['Sol Ring', 'Mind Stone', 'Pili-Pala', 'Isla']);
  const e = run('tapEffects(0,S.P[0].bf[0])');
  assert.deepEqual(e.segs.map((s) => s.src).sort(), ['Mind Stone', 'Sol Ring']);
  assert.deepEqual(e.abs.map((x) => x.src), ['Mind Stone'], '{Q} de Pili-Pala no cuenta como {T}');
  run('tapClick(0,1)');
  assert.match(shown, /mnsrc/);
  assert.match(shown, /Sol Ring/);
  assert.match(shown, /Mind Stone/);
  assert.doesNotMatch(shown, /Isla/, 'la tierra no es artefacto');
});

test('Trazyn gira por el maná de la carta elegida del cementerio', () => {
  game(['Trazyn the Infinite'], ['Sol Ring', 'Mind Stone']);
  run("tap(0,1,'CC',0,'Sol Ring')");
  assert.equal(pool().C, 2);
  assert.ok(tapped(0));
  game(['Trazyn the Infinite'], ['Mind Stone']);
  run("tap(0,1,'CC',0,'Sol Ring')");
  assert.equal(pool().C, 0, 'Sol Ring no está en el cementerio');
  assert.equal(tapped(0), false);
});

test('Trazyn con una sola carta de maná fija en el cementerio gira directo con su maná', () => {
  game(['Trazyn the Infinite'], ['Sol Ring']);
  run('tapClick(0,1)');
  assert.equal(shown, null);
  assert.equal(pool().C, 2);
});

test('Trazyn: elegir una habilidad heredada la activa', () => {
  game(['Trazyn the Infinite', 'Isla', 'Isla'], ['Mind Stone']);
  run('S.P[0].bf[0].tc=1;S.P[0].tn=5;S.P[0].mana.U=1');
  run('tapClick(0,1)');
  assert.match(shown, /mnsrc/);
  const i = run('tapEffects(0,S.P[0].bf[0]).abs[0].i');
  run(`mnAb(${i})`);
  assert.equal(run('S.stack.length'), 1);
});

test('modo manual: girar sigue siendo solo girar', () => {
  game(['Mind Stone']);
  run('S.man=true;tapClick(0,1)');
  assert.ok(tapped(0));
  assert.equal(pool().C, 0);
});

test('«{1}, {T}: Add {C}{C}»: el maná antes de {T} es un coste, no una fuente gratis', () => {
  game(['Converter']);
  assert.deepEqual(run("mSegs('Converter',S.P[0],S.P[0].bf[0])"), []);
  assert.equal(run("mOpts('Converter',S.P[0],S.P[0].bf[0])"), null);
  const e = run('tapEffects(0,S.P[0].bf[0])');
  assert.equal(e.segs.length, 0);
  assert.equal(e.abs.length, 1, 'se ofrece como habilidad con {T} y coste');
  assert.equal(e.abs[0].a.k, 'mana');
  assert.equal(e.abs[0].a.cost, '{1}');
});

test('«{1}, {T}: Add {C}{C}» sin maná para pagar: no gira ni produce', () => {
  game(['Converter']);
  run('tapClick(0,1)');
  assert.equal(tapped(0), false);
  assert.equal(pool().C, 0);
});

test('«{1}, {T}: Add {C}{C}» paga {1}, se gira y produce {C}{C} sin usar la pila', () => {
  game(['Converter']);
  run('S.P[0].mana.C=1;S.P[0].bf[0].tc=1;S.P[0].tn=5');
  run('tapClick(0,1)');
  assert.ok(tapped(0));
  assert.equal(pool().C, 2, 'gasta 1 y recibe 2');
  assert.equal(run('S.stack.length'), 0);
});

test('«{2},{T}, Pay 1 life: Add one mana of any color» también exige el coste de maná', () => {
  game(['Converter2']);
  assert.deepEqual(run("mSegs('Converter2',S.P[0],S.P[0].bf[0])"), []);
  assert.equal(run('tapEffects(0,S.P[0].bf[0]).abs.length'), 1);
});

/* ===== autopago con fuentes convertidoras ===== */
card('Big', 'Sorcery', '', '{3}{G}{G}');
card('Selva', 'Basic Land — Forest', '{T}: Add {G}.');
card('Mox', 'Artifact', '{T}: Add {G}.', '{0}');
const autoGame = (names, mana) => {
  game(names);
  run(`S.P[0].bf.forEach(m=>{m.tc=1});S.P[0].tn=5;S.P[0].at=true;S.P[0].mana=Object.assign(S.P[0].mana,${JSON.stringify(mana || {})})`);
};

test('autopago: usa la convertidora «{1},{T}: Add {C}{C}» cuando hay maná para su coste', () => {
  autoGame(['Converter', 'Selva', 'Selva', 'Selva']);
  /* coste {1}{G}{G}... 3 Selvas dan GGG; con la convertidora pagando {1} con una G se llega a {C}{C} + GG */
  assert.equal(run("canPay(0,'{2}{G}{G}',0)"), true, 'GGG→ paga {1}, +CC: G G CC = {2}{G}{G}');
  assert.equal(run("autoPayMc(0,'{2}{G}{G}',0)"), true);
  assert.equal(run('S.P[0].bf[0].tap'), true);
  assert.deepEqual(Object.values(pool()).reduce((a, b) => a + b, 0), 0, 'se gasta todo exacto');
});

test('autopago: la convertidora sin maná que la pague no cuenta como fuente', () => {
  autoGame(['Converter']);
  assert.equal(run("canPay(0,'{1}',0)"), false);
});

test('autopago: no usa una convertidora que no produce más de lo que cuesta', () => {
  card('Neutral', 'Artifact', '{1}, {T}: Add {C}.', '{1}');
  autoGame(['Neutral', 'Selva']);
  assert.equal(run("canPay(0,'{2}',0)"), false);
});

test('autopago de su propia habilidad: la convertidora no se paga a sí misma', () => {
  autoGame(['Converter']);
  run("S.P[0].mana.C=0");
  run('useAb(0,1,0,null,1)');
  assert.equal(tapped(0), false);
  assert.equal(pool().C, 0);
});

test('Trazyn: el popup ofrece la convertidora de una carta del cementerio', () => {
  game(['Trazyn the Infinite', 'Isla'], ['Converter', 'Sol Ring']);
  const e = run('tapEffects(0,S.P[0].bf[0])');
  assert.deepEqual(e.segs.map((s) => s.src), ['Sol Ring']);
  assert.deepEqual(e.abs.map((x) => x.src), ['Converter']);
  run('tapClick(0,1)');
  assert.match(shown, /mnsrc/);
  assert.match(shown, /Converter/);
  assert.match(shown, /Sol Ring/);
});
