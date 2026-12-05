/* Intérprete de texto Oracle: efectos sin automatizar, modos («Choose one/two/one or both/any number»)
   y «al girar la carta eliges solo 1 efecto». Motor en Node, sin navegador. node --test tests/ */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, get, norm } = require('../tools/load-modules');
const ctx = loadModules(undefined, { render() {}, toast() {}, hidePop() {}, modal() {} });
const run = (c) => norm(vm.runInContext(c, ctx));
const parse = get(ctx, 'parse');
const P = (n, t, o) => parse({ n, t, o });

/* ---------- parser ---------- */
test('«Choose two»: la carta guarda sus modos y exige exactamente 2', () => {
  const p = P(
    'Cryptic Command',
    'Instant',
    "Choose two —\n• Counter target spell.\n• Return target permanent to its owner's hand.\n• Tap all creatures your opponents control.\n• Draw a card."
  );
  assert.deepEqual(p.spell, [], 'los modos NO se ejecutan todos a la vez');
  assert.equal(p.spellModes.min, 2);
  assert.equal(p.spellModes.max, 2);
  assert.equal(p.spellModes.opts.length, 4);
  assert.deepEqual(p.spellModes.opts[0].fx, ['counter 1']);
  assert.deepEqual(p.spellModes.opts[3].fx, ['draw 1']);
  assert.deepEqual(p.spellModes.opts[2].fx, [], 'un modo que no entiende queda marcado sin efecto');
});

test('cuántos modos permite el texto', () => {
  const mk = (h) => P('X', 'Sorcery', h + ' —\n• Draw a card.\n• You gain 2 life.\n• Draw two cards.').spellModes;
  const r = (m) => [m.min, m.max];
  assert.deepEqual(r(mk('Choose one')), [1, 1]);
  assert.deepEqual(r(mk('Choose two')), [2, 2]);
  assert.deepEqual(r(mk('Choose one or both')), [1, 2]);
  assert.deepEqual(r(mk('Choose one or more')), [1, 3]);
  assert.deepEqual(r(mk('Choose any number')), [0, 3]);
});

test('modesOk valida la elección contra lo que dice el texto', () => {
  const m = (min, max) => ({ min, max, opts: [{}, {}, {}] });
  const ok = get(ctx, 'modesOk');
  assert.equal(ok(m(1, 1), [0]), true);
  assert.equal(ok(m(1, 1), [0, 1]), false, 'solo 1 si el texto no dice más');
  assert.equal(ok(m(1, 1), []), false);
  assert.equal(ok(m(2, 2), [0, 2]), true);
  assert.equal(ok(m(1, 2), [1, 2]), true);
  assert.equal(ok(m(0, 3), []), true);
  assert.equal(ok(m(1, 1), [5]), false);
  assert.equal(ok(m(2, 2), [1, 1]), false, 'sin repetir modos');
});

test('habilidad con {T} y modos: el efecto fijo y los modos van separados', () => {
  const a = P(
    'Rock',
    'Artifact',
    '{T}: Choose one —\n• Draw a card.\n• You gain 2 life.\n{2}, {T}: Each opponent loses 1 life.'
  ).ab;
  assert.equal(a.length, 2, 'todas las habilidades cuentan');
  assert.equal(a[0].tap, true);
  assert.equal(a[0].modes.opts.length, 2);
  assert.deepEqual(a[1].fx, ['dmgopp 1']);
});

test('disparador con modos (ETB)', () => {
  const t = P(
    'Charm Guy',
    'Creature — Wizard',
    'When Charm Guy enters the battlefield, choose one —\n• Draw a card.\n• You gain 3 life.'
  ).tr[0];
  assert.equal(t.on, 'etb');
  assert.equal(t.modes.opts.length, 2);
});

test('nuevos verbos: todos roban, descartar, arrasar, daño a cada criatura, sacrificio', () => {
  assert.deepEqual(P('Hechizo a', 'Sorcery', 'Each player draws two cards.').spell, ['drawall 2']);
  assert.deepEqual(P('Hechizo b', 'Sorcery', 'Target player discards two cards.').spell, ['disctarget 2']);
  assert.deepEqual(P('Hechizo c', 'Sorcery', 'Each opponent discards a card.').spell, ['discopp 1']);
  assert.deepEqual(P('Wrath', 'Sorcery', "Destroy all creatures. They can't be regenerated.").spell, [
    'wipe creature',
  ]);
  assert.deepEqual(P('Hechizo e', 'Sorcery', 'Destroy all nonland permanents.').spell, ['wipe nonland']);
  assert.deepEqual(P('Hechizo f', 'Sorcery', 'Pyro deals 2 damage to each creature.').spell, ['dmgeach 2']);
  assert.deepEqual(P('Hechizo g', 'Sorcery', 'Each opponent sacrifices a creature.').spell, ['edict 1']);
});

test('un hechizo con texto que no entiende queda marcado como pendiente; con modos, no', () => {
  const card = (n, t, o) =>
    run(`CACHE[${JSON.stringify(n)}]=${JSON.stringify({ n, t, o, im: '' })};PAR={};FXDB={}`);
  card('Rareza', 'Sorcery', 'Target creature phases out until your next turn begins.');
  card('Charm', 'Instant', 'Choose one —\n• Draw a card.\n• You gain 2 life.');
  assert.equal(run("isUnk('Rareza')"), true);
  assert.equal(run("isUnk('Charm')"), false);
});

test('las palabras clave de un hechizo no cuentan como texto sin entender', () => {
  const p = P('Spell', 'Instant', 'Flash\nDraw a card.\nFlashback {3}{U}');
  assert.deepEqual(p.man, []);
  assert.deepEqual(p.spell, ['draw 1']);
});

/* ---------- motor ---------- */
const Z = () => ({ W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 });
function card(n, t, o, extra) {
  run(
    `CACHE[${JSON.stringify(n)}]=${JSON.stringify(Object.assign({ n, t, o, im: '', cost: 0, mc: '' }, extra || {}))};PAR={};FXDB={}`
  );
}
function game(hand0 = [], bf0 = []) {
  run(
    `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:2,target:1,auto:true,man:false,sbx:false,turn:3,` +
      `P:[0,1].map(i=>({n:'J'+i,owner:'o'+i,life:40,lib:Array(10).fill('Isla'),hand:[],bf:[],gy:[],ex:[],cns:[],cz:[],ct:{},` +
      `cd:[{},{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:3}))};` +
      `CID='o0';HUD=0;NET={role:'host',code:'T',room:null};`
  );
  run(`S.P[0].hand=${JSON.stringify(hand0)}`);
  run(`S.P[0].bf=${JSON.stringify(bf0.map((c, i) => ({ id: 100 + i, c, tap: false, tc: 1, t: 0, x: 0, y: 0 })))}`);
}
/* resuelve la cadena: nadie responde */
const settle = () => run('(()=>{let g=0;while(S.pr&&g++<20)chainPass(S.pr.wait);return 1})()');
const S = (e) => run('S.' + e);

card('Isla', 'Basic Land — Island', '{T}: Add {U}.');
card('Roca', 'Artifact', '{T}: Choose one —\n• Draw a card.\n• You gain 2 life.');
card('Roca doble', 'Artifact', '{T}: Draw a card.\n{T}: You gain 2 life.');
card('Roca todo', 'Artifact', '{T}: Draw a card and you gain 2 life.');

test('girar una carta con modos: sin elegir no pasa; con 2 modos tampoco si el texto dice «one»', () => {
  game([], ['Roca']);
  run('useAb(0,100,0,null,0,null,null,null)');
  assert.match(S('err.m'), /elige exactamente 1 modo/);
  assert.equal(S('P[0].bf[0].tap'), false, 'no se gira si la elección es inválida');
  run('S.err=null;useAb(0,100,0,null,0,null,null,[0,1])');
  assert.match(S('err.m'), /elige exactamente 1 modo/);
  assert.equal(S('P[0].hand.length'), 0);
});

test('girar una carta con modos: elegir 1 ejecuta solo ese efecto', () => {
  game([], ['Roca']);
  run('useAb(0,100,0,null,0,null,null,[1])');
  settle();
  assert.equal(S('P[0].life'), 42, 'ganó 2 de vida');
  assert.equal(S('P[0].hand.length'), 0, 'no robó: el otro modo no se ejecuta');
  assert.equal(S('P[0].bf[0].tap'), true);
});

test('varias habilidades con {T}: todas cuentan, pero al girar solo se usa UNA', () => {
  game([], ['Roca doble']);
  const ab = run("info('Roca doble').ab");
  assert.equal(ab.length, 2);
  run('useAb(0,100,0,null,0,null,null,null)');
  settle();
  assert.equal(S('P[0].hand.length'), 1, 'robó');
  run('S.err=null;useAb(0,100,1,null,0,null,null,null)');
  assert.match(S('err.m'), /girada/);
  assert.equal(S('P[0].life'), 40, 'la segunda no se ejecutó');
});

test('un solo {T} con dos efectos en el mismo texto: ocurren los dos', () => {
  game([], ['Roca todo']);
  run('useAb(0,100,0,null,0,null,null,null)');
  settle();
  assert.equal(S('P[0].hand.length'), 1);
  assert.equal(S('P[0].life'), 42);
});

card('Dos modos', 'Sorcery', 'Choose two —\n• Draw a card.\n• You gain 2 life.\n• Each opponent loses 3 life.', {
  mc: '{U}',
  cost: 1,
});
card('Ambos', 'Instant', 'Choose one or both —\n• Draw a card.\n• You gain 2 life.', { mc: '{U}', cost: 1 });
card('Cualquiera', 'Instant', 'Choose any number —\n• Draw a card.\n• You gain 2 life.', { mc: '{U}', cost: 1 });

test('hechizo «Choose two»: exactamente 2 modos', () => {
  game(['Dos modos']);
  run('S.P[0].mana.U=1');
  run('playCard(0,0,null,null,null,null,[0])');
  assert.match(S('err.m'), /exactamente 2 modos/);
  assert.equal(S('P[0].hand.length'), 1, 'sigue en la mano');
  assert.equal(S('P[0].mana.U'), 1, 'no se pagó');
  run('S.err=null;playCard(0,0,null,null,null,null,[0,2])');
  settle();
  assert.equal(S('P[1].life'), 37);
  assert.equal(S('P[0].hand.length'), 1, 'robó 1 (la carta lanzada salió de la mano)');
  assert.equal(S('P[0].life'), 40, 'el modo de ganar vida no se eligió');
});

test('«one or both»: 1 o 2 modos, nunca 0', () => {
  game(['Ambos', 'Ambos']);
  run('S.P[0].mana.U=2');
  run('playCard(0,0,null,null,null,null,[])');
  assert.match(S('err.m'), /de 1 a 2 modos/);
  run('S.err=null;playCard(0,0,null,null,null,null,[0,1])');
  settle();
  assert.equal(S('P[0].life'), 42);
});

test('«any number»: se permite no elegir ninguno', () => {
  game(['Cualquiera']);
  run('S.P[0].mana.U=1');
  run('playCard(0,0,null,null,null,null,[])');
  settle();
  assert.equal(S('err'), undefined);
  assert.equal(S('P[0].gy.includes("Cualquiera")'), true);
});

card('Charmer', 'Creature — Wizard', 'When Charmer enters the battlefield, choose one —\n• Draw a card.\n• You gain 3 life.');
card('Doble', 'Creature — Wizard', 'When Doble enters the battlefield, choose two —\n• Draw a card.\n• You gain 3 life.');

test('disparador con modos: la pila espera la elección del controlador', () => {
  game([], ['Charmer']);
  run("emit({type:'etb',p:0,c:'Charmer',id:100})");
  run('run()');
  assert.ok(S('mc'), 'esperando elegir modo');
  assert.equal(S('P[0].life'), 40);
  run('chooseMode(1,[0])');
  assert.ok(S('mc'), 'otro jugador no puede elegir por él');
  run('chooseMode(0,[0,1])');
  assert.ok(S('mc'), 'no se aceptan 2 modos si el texto dice «one»');
  run('chooseMode(0,[1])');
  assert.ok(!S('mc'));
  assert.equal(S('P[0].life'), 43);
  assert.equal(S('P[0].hand.length'), 0);
});

test('disparador con modos obligatorios (todos): se resuelve solo', () => {
  game([], ['Doble']);
  run("emit({type:'etb',p:0,c:'Doble',id:100})");
  run('run()');
  assert.ok(!S('mc'), 'no hay nada que elegir: elige 2 de 2');
  assert.equal(S('P[0].life'), 43);
  assert.equal(S('P[0].hand.length'), 1);
});

test('la pausa por elegir modo bloquea el cambio de fase', () => {
  game([], ['Charmer']);
  run("emit({type:'etb',p:0,c:'Charmer',id:100})");
  run('run()');
  const ph = S('ph');
  run('nextPhase()');
  assert.equal(S('ph'), ph);
});

card('Cataclismo', 'Sorcery', "Destroy all creatures. They can't be regenerated.", { mc: '{U}', cost: 1 });
card('Oso', 'Creature — Bear', '', { pt: '2/2' });
card('Mente podrida', 'Sorcery', 'Target player discards two cards.', { mc: '{U}', cost: 1 });
card('Vaina', 'Sorcery', 'Each opponent sacrifices a creature.', { mc: '{U}', cost: 1 });

test('nuevos verbos en el motor: destruir todas las criaturas', () => {
  game(['Cataclismo'], ['Oso']);
  run("S.P[1].bf=[{id:200,c:'Oso',tap:false,tc:1,t:0,x:0,y:0}]");
  run('S.P[0].mana.U=1;playCard(0,0)');
  settle();
  assert.equal(S('P[0].bf.length'), 0);
  assert.equal(S('P[1].bf.length'), 0);
  assert.equal(S('P[1].gy.length'), 1);
});

test('nuevos verbos en el motor: descartar y sacrificar', () => {
  game(['Mente podrida', 'Vaina']);
  run("S.P[1].hand=['Oso','Isla','Roca'];S.P[1].bf=[{id:200,c:'Oso',tap:false,tc:1,t:0,x:0,y:0}]");
  run('S.P[0].mana.U=2;playCard(0,0,null,null,null,{t:"p",q:1})');
  settle();
  run('pickDone(1,0);pickDone(1,0)'); /* el rival elige las 2 cartas que descarta */
  settle();
  assert.equal(S('P[1].hand.length'), 1, 'descartó 2');
  run('playCard(0,0)');
  settle();
  assert.equal(S('P[1].bf.length'), 0, 'sacrificó la criatura');
});

/* ---------- maná: varias habilidades «{T}: Add» ---------- */
card('Tierra dolor', 'Land', '{T}: Add {C}.\n{T}: Add {W} or {U}. ~ deals 1 damage to you.');

test('tierra de dolor: todas las opciones cuentan; las gratis primero y el color con daño al final', () => {
  const o = get(ctx, 'mOpts')('Tierra dolor', null, null);
  assert.deepEqual(o, [['C'], ['W'], ['U']]);
  assert.equal(run("mOpts('Tierra dolor',null,null)[1].dmg"), 1);
  assert.equal(run("mOpts('Tierra dolor',null,null)[0].dmg"), undefined);
});

test('tierra de dolor: girar por un color paga 1 de vida; por {C} no', () => {
  game([], ['Tierra dolor', 'Tierra dolor']);
  run("tap(0,100,'C')");
  assert.equal(S('P[0].mana.C'), 1);
  assert.equal(S('P[0].life'), 40);
  run("tap(0,101,'W')");
  assert.equal(S('P[0].mana.W'), 1);
  assert.equal(S('P[0].life'), 39);
});

/* ---------- límite de mano al final del turno ---------- */
const hand = (n) => Array.from({ length: n }, (_, i) => (i % 2 ? 'Isla' : 'Oso'));

test('fin de turno con 9 cartas: no avanza y pide descartar 2', () => {
  game(hand(9));
  run('S.ph=6');
  run('nextPhase()');
  assert.deepEqual(S('dc'), { q: 0, n: 2 });
  assert.equal(S('ph'), 6, 'el turno no pasa todavía');
  assert.equal(S('ap'), 0);
});

test('con 7 cartas o menos el turno pasa sin preguntar', () => {
  game(hand(7));
  run('S.ph=6');
  run('nextPhase()');
  assert.ok(!S('dc'));
  assert.equal(S('ap'), 1);
});

test('descarte: cantidad exacta, índices válidos y solo su dueño', () => {
  game(hand(9));
  run('S.ph=6;nextPhase()');
  run('discardHand(0,[0])');
  run('discardHand(0,[0,0])');
  run('discardHand(0,[0,99])');
  run('discardHand(1,[0,1])');
  assert.equal(S('P[0].hand.length'), 9, 'ninguna elección inválida descarta');
  assert.equal(S('ap'), 0);
  run('nextPhase()');
  assert.ok(S('dc'), 'mientras tanto no se puede pasar de fase');
  run('discardHand(0,[0,4])');
  assert.equal(S('P[0].hand.length'), 7);
  assert.equal(S('P[0].gy.length'), 2);
  assert.ok(!S('dc'));
  assert.equal(S('ap'), 1, 'tras descartar el turno continúa');
});
