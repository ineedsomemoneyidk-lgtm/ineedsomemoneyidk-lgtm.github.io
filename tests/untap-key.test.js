/* T sobre una carta GIRADA activa sus efectos de enderezar ({Q}: Pili-Pala, Trazyn…): uno solo → directo; varios → popup;
   ninguno → sigue sin pasar nada. Motor + interfaz en Node (con stubs del DOM). node --test tests/ */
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

card('Pili-Pala', 'Artifact Creature — Scarecrow', 'Flying\n{2}, {Q}: Add one mana of any color. ({Q} is the untap symbol.)', '{2}');
card('Sol Ring', 'Artifact', '{T}: Add {C}{C}.', '{1}');
card('Doble', 'Artifact Creature', '{1}, {Q}: Add {C}.\n{2}, {Q}: Draw a card.', '{3}');
card(
  'Trazyn the Infinite',
  'Legendary Artifact Creature — Necron',
  'Deathtouch\nPrismatic Gallery — As long as Trazyn the Infinite is on the battlefield, it has all activated abilities of all artifact cards in your graveyard.',
  '{4}{B}{B}'
);
card(
  'Grim Monolith',
  'Artifact',
  'Grim Monolith enters the battlefield tapped.\nYou may choose not to untap Grim Monolith during your untap step.\n{T}: Add {C}{C}{C}.\n{4}: Untap Grim Monolith.',
  '{2}'
);
card(
  'Staff of Domination',
  'Artifact',
  '{1}: Untap Staff of Domination.\n{2}, {T}: You gain 1 life.\n{3}, {T}: Untap target creature.\n{4}, {T}: Tap target creature.\n{5}, {T}: Draw a card.',
  '{3}'
);
card('Isla', 'Basic Land — Island', '{T}: Add {U}.');
card('Cmd', 'Legendary Creature', '');

const game = (names, gy) => {
  run(
    `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:1,man:false,auto:true,pr:null,P:[{n:'J',owner:'o0',life:40,lib:['Isla','Isla','Isla'],hand:[],` +
      `bf:${JSON.stringify(names.map((c, i) => ({ id: i + 1, c, tap: false, tc: 1, x: 0, y: 0, ct: {} })))},gy:${JSON.stringify(gy || [])},ex:[],` +
      `cns:['Cmd'],cz:[],ct:{},cd:[{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:3},` +
      `{n:'D',owner:'dummy',life:40,lib:['Isla'],hand:[],bf:[],gy:[],ex:[],cns:['Cmd'],cz:[],ct:{},cd:[{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:3}]};HUD=0;CID='o0';NET={role:'host',code:'T',room:null}`
  );
  shown = null;
};
const tapped = (i = 0) => run(`S.P[0].bf[${i}].tap`);
const total = () => Object.values(run('S.P[0].mana')).reduce((a, b) => a + b, 0);
const setMana = (c) => run(`S.P[0].mana.C=${c}`);

test('untapEffects: solo existe con la carta girada y lista habilidades con {Q}', () => {
  game(['Pili-Pala', 'Sol Ring']);
  assert.equal(run('untapEffects(0,S.P[0].bf[0]).length'), 0, 'enderezada: nada');
  run('S.P[0].bf[0].tap=true;S.P[0].bf[1].tap=true');
  assert.equal(run('untapEffects(0,S.P[0].bf[0]).length'), 1);
  assert.equal(run('untapEffects(0,S.P[0].bf[0])[0].a.uq'), true);
  assert.equal(run('untapEffects(0,S.P[0].bf[1]).length'), 0, 'Sol Ring no tiene {Q}');
});

test('T sobre Pili-Pala girada: paga {2}, se endereza y da 1 maná', () => {
  game(['Pili-Pala']);
  run('S.P[0].bf[0].tap=true');
  setMana(2);
  run('tapClick(0,1)');
  assert.equal(shown, null, 'un solo efecto: sin popup');
  assert.equal(tapped(), false);
  assert.equal(total(), 1);
});

test('T sobre Pili-Pala girada sin maná para {2}: sigue girada', () => {
  game(['Pili-Pala']);
  run('S.P[0].bf[0].tap=true');
  setMana(1);
  run('tapClick(0,1)');
  assert.equal(tapped(), true);
  assert.equal(total(), 1);
});

test('T sobre Pili-Pala ENDEREZADA: solo la gira (el efecto de enderezar exige estar girada)', () => {
  game(['Pili-Pala']);
  setMana(2);
  run('tapClick(0,1)');
  assert.equal(tapped(), true, 'se giró');
  assert.equal(total(), 2, 'no pagó nada');
});

test('T sobre una carta girada sin efectos de enderezar: no pasa nada (sigue bloqueada)', () => {
  game(['Sol Ring']);
  run('S.P[0].bf[0].tap=true');
  run('tapClick(0,1)');
  assert.equal(tapped(), true);
  assert.equal(shown, null);
  assert.equal(run('S.P[0].mana.C'), 0);
});

test('dos efectos de enderezar: abre el popup y no paga nada hasta elegir', () => {
  game(['Doble']);
  run('S.P[0].bf[0].tap=true');
  setMana(5);
  run('tapClick(0,1)');
  assert.match(shown, /mnbig/);
  assert.match(shown, /Está girada/);
  assert.equal(tapped(), true);
  assert.equal(total(), 5);
});

test('popup de enderezar: elegir la habilidad la usa y endereza la carta', () => {
  game(['Doble']);
  run('S.P[0].bf[0].tap=true');
  setMana(5);
  run('tapClick(0,1)');
  const i = run('untapEffects(0,S.P[0].bf[0])[0].i');
  run(`mnAb(${i})`);
  assert.equal(tapped(), false);
  assert.equal(total(), 5, 'gasta {1}, recibe {C}');
});

test('Trazyn girado con Pili-Pala en el cementerio: T usa la habilidad {Q} heredada', () => {
  game(['Trazyn the Infinite'], ['Pili-Pala']);
  run('S.P[0].bf[0].tap=true');
  setMana(2);
  run('tapClick(0,1)');
  assert.equal(tapped(), false);
  assert.equal(total(), 1);
});

test('modo manual: T sobre una carta girada solo alterna el giro', () => {
  game(['Pili-Pala']);
  run('S.man=true;S.P[0].bf[0].tap=true');
  setMana(2);
  run('tapClick(0,1)');
  assert.equal(tapped(), false);
  assert.equal(total(), 2, 'sin pagar {2}');
});

/* Combos reales de Trazyn (Commander Spellbook): «Untap ~» de una carta del cementerio endereza a Trazyn */
test('Trazyn girado: T ofrece «{1}: Untap ~» de Staff of Domination (sin {Q}) y lo endereza', () => {
  game(['Trazyn the Infinite'], ['Staff of Domination']);
  run('S.P[0].bf[0].tap=true');
  setMana(1);
  assert.equal(run('untapEffects(0,S.P[0].bf[0]).length'), 1);
  run('tapClick(0,1)');
  if (run('!!S.pr')) run("doAct('o0','chainPass',[S.pr.wait])");
  assert.equal(tapped(), false, 'Trazyn se endereza');
  assert.equal(total(), 0, 'pagó {1}');
});

test('Trazyn + Grim Monolith + Staff of Domination: el combo se repite con T las veces que haga falta y se detecta', () => {
  game(['Trazyn the Infinite'], ['Grim Monolith', 'Staff of Domination']);
  for (let i = 1; i <= 4; i++) {
    run('tapClick(0,1)'); /* gira con el maná de Grim Monolith (popup: dos cartas) */
    if (run('!!MNS')) run("mnFixed(0,'CCC')");
    assert.equal(tapped(), true, 'vuelta ' + i + ': girado');
    run('tapClick(0,1)'); /* girado: popup con los efectos de enderezar */
    assert.equal(run('!!MNS'), true, 'vuelta ' + i + ': el segundo T ofrece efectos, no se bloquea');
    const k = run('MNS.ab.find(x=>x.src==="Staff of Domination").i');
    run(`mnAb(${k})`);
    if (run('!!S.pr')) run("doAct('o0','chainPass',[S.pr.wait])");
    assert.equal(tapped(), false, 'vuelta ' + i + ': enderezado');
    assert.equal(run('S.P[0].mana.C'), 2 * i, 'vuelta ' + i + ': +2 neto');
  }
  assert.equal(run('(S.P[0].cmb||[]).length'), 1, 'combo descubierto');
});

test('Trazyn + Sol Ring + Pili-Pala en el cementerio: se repite con T sin bloquearse', () => {
  game(['Trazyn the Infinite'], ['Sol Ring', 'Pili-Pala']);
  for (let i = 1; i <= 4; i++) {
    run('tapClick(0,1)');
    assert.equal(tapped(), true, 'vuelta ' + i);
    run('tapClick(0,1)');
    assert.equal(tapped(), false, 'vuelta ' + i + ': Pili-Pala lo endereza');
    assert.equal(total(), i, 'vuelta ' + i + ': +1 neto');
  }
});

test('una carta girada sin efectos de enderezar sigue bloqueada', () => {
  game(['Trazyn the Infinite'], ['Sol Ring']);
  run('S.P[0].bf[0].tap=true');
  assert.equal(run('untapEffects(0,S.P[0].bf[0]).length'), 0);
});

/* Regresión: tras descubrir un combo con Trazyn, el menú de combos seguía abierto y tapaba la cadena de cualquier otro efecto
   heredado (robar, ganar vida…): Trazyn «no podía usar ningún otro efecto». Ahora el efecto cierra el menú y se resuelve. */
test('Trazyn: tras el combo (menú abierto) otro efecto heredado de Staff of Domination se puede usar', () => {
  game(['Trazyn the Infinite'], ['Grim Monolith', 'Staff of Domination']);
  for (let i = 1; i <= 2; i++) {
    run('tapClick(0,1)');
    if (run('!!MNS')) run("mnFixed(0,'CCC')");
    run('tapClick(0,1)');
    run(`mnAb(${run('MNS.ab.find(x=>x.src==="Staff of Domination"&&/Untap ~/.test(x.a.txt)).i')})`);
    if (run('!!S.pr')) run("doAct('o0','chainPass',[S.pr.wait])");
  }
  assert.equal(run('(S.P[0].cmb||[]).length'), 1, 'combo descubierto');
  assert.equal(run('!!S.cbm'), true, 'menú de combos abierto');
  setMana(10);
  run('tapClick(0,1)');
  assert.equal(run('!!MNS'), true, 'T sobre Trazyn ofrece sus efectos');
  run(`mnAb(${run('MNS.ab.find(x=>x.src==="Staff of Domination"&&/Draw/.test(x.a.txt)).i')})`);
  assert.equal(run('S.cbm'), null, 'el menú de combos se cierra solo');
  assert.equal(run('S.stack.length'), 1, 'el efecto está en la pila');
  assert.equal(run('!!S.pr'), true, 'ventana de cadena abierta (visible)');
  run("doAct('o0','chainPass',[S.pr.wait])");
  assert.equal(run('S.P[0].hand.length'), 1, 'robó la carta');
  assert.equal(run('S.err&&S.err.m'), undefined);
});
