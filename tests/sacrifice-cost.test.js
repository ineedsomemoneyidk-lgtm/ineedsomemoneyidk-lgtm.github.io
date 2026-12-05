/* Costes de sacrificio: «another creature or a land», «other than ~» y disparadores «you may sacrifice… If you do, …». */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, get, norm } = require('../tools/load-modules');
const ctx = loadModules(undefined, { render() {}, toast() {}, hidePop() {}, modal() {} });
const run = (c) => norm(vm.runInContext(c, ctx));
const parse = get(ctx, 'parse');
const P = (n, t, o) => parse({ n, t, o });

function card(n, t, o, extra) {
  run(`CACHE[${JSON.stringify(n)}]=${JSON.stringify(Object.assign({ n, t, o, im: '', cost: 0, mc: '' }, extra || {}))};PAR={};FXDB={}`);
}
function game({ hand = [], bf = [] } = {}) {
  run(
    `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:2,target:1,auto:true,man:false,sbx:false,turn:3,` +
      `P:[0,1].map(i=>({n:'J'+i,owner:'o'+i,life:40,lib:Array(10).fill('Isla'),hand:[],bf:[],gy:[],ex:[],cns:[],cz:[],ct:{},` +
      `cd:[{},{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:3}))};CID='o0';HUD=0;NET={role:'host',code:'T',room:null};`
  );
  run(`S.P[0].hand=${JSON.stringify(hand)}`);
  run(`S.P[0].bf=${JSON.stringify(bf.map((c, i) => ({ id: 100 + i, c, tap: false, tc: 1, t: 0, x: 0, y: 0 })))}`);
}
const xcOf = (o) => P('X', 'Creature — Elf', o).ab[0].xc;

card('Isla', 'Basic Land — Island', '{T}: Add {U}.');
card('Goblin', 'Creature — Goblin', '', { cost: 1 });
card('Oso', 'Creature — Bear', '', { cost: 2 });

test('«another creature or a land» acepta tierras (antes quedaba «creature|a land»)', () => {
  const xc = xcOf('{T}, Sacrifice another creature or a land: Add {G}{G}{G}.');
  assert.equal(xc.ty, 'creature|land');
  assert.equal(xc.oth, 1);
  assert.ok(new RegExp(xc.ty, 'i').test('Basic Land — Forest'));
});

test('«a creature other than ~» = otra criatura', () => {
  const xc = xcOf('Sacrifice a creature other than ~: Draw a card.');
  assert.equal(xc.ty, 'creature');
  assert.equal(xc.oth, 1);
});

test('el coste adicional de un hechizo «creature or land» incluye tierras', () => {
  const p = P('Hex', 'Sorcery', 'As an additional cost to cast this spell, sacrifice a creature or land.\nDraw three cards.');
  assert.equal(p.ac.ty, 'creature|land');
});

test('el parser separa «you may sacrifice… If you do, …» del efecto', () => {
  const p = P('Dem', 'Creature — Demon', 'At the beginning of your upkeep, you may sacrifice another creature. If you do, draw a card.');
  assert.equal(p.tr[0].xc.k, 'sac');
  assert.equal(p.tr[0].xc.oth, 1);
  assert.deepEqual(p.tr[0].fx, ['draw 1']);
});

test('disparador: sin nada que sacrificar, el efecto NO ocurre', () => {
  card('Demonio', 'Creature — Demon', 'At the beginning of your upkeep, you may sacrifice another creature. If you do, draw a card.');
  game({ bf: ['Demonio'] });
  run("emit({type:'upkeep',p:0});resolveTop(1)");
  assert.equal(run('S.P[0].hand.length'), 0);
  assert.equal(run('S.P[0].bf.length'), 1);
});

test('disparador «you may»: el jugador elige qué sacrificar (menú) y luego recibe el efecto', () => {
  game({ bf: ['Demonio', 'Oso', 'Goblin'] });
  run("emit({type:'upkeep',p:0});resolveTop(1)");
  assert.equal(run('S.ch.k'), 'sac');
  assert.equal(run('S.P[0].hand.length'), 0, 'aún no se ha pagado');
  /* la fuente (id 100) no es válida; un id inexistente tampoco: se ignora */
  run('sacDone(0,true,[100])');
  assert.equal(run('S.ch.k'), 'sac');
  run('sacDone(0,true,[101])'); /* Oso */
  assert.ok(!run('S.ch'));
  assert.equal(run('S.P[0].hand.length'), 1);
  assert.deepEqual(run('S.P[0].bf.map(z=>z.c)'), ['Demonio', 'Goblin']);
  assert.deepEqual(run('S.P[0].gy'), ['Oso']);
});

test('disparador «you may»: «No pagar» no sacrifica ni da el efecto', () => {
  game({ bf: ['Demonio', 'Oso', 'Goblin'] });
  run("emit({type:'upkeep',p:0});resolveTop(1)");
  run('sacDone(0,false)');
  assert.ok(!run('S.ch'));
  assert.equal(run('S.P[0].hand.length'), 0);
  assert.equal(run('S.P[0].bf.length'), 3);
});

test('dummy: paga solo (la ficha / lo más barato) sin menú', () => {
  game({ bf: ['Demonio', 'Oso', 'Goblin'] });
  run("S.P[0].owner='dummy';emit({type:'upkeep',p:0});resolveTop(1)");
  assert.ok(!run('S.ch'));
  assert.equal(run('S.P[0].hand.length'), 1);
  assert.deepEqual(run('S.P[0].gy'), ['Goblin']);
});

/* ---------- «unless you pay» / «or» ---------- */
test('parser: «sacrifice ~ unless you pay {2}» guarda coste de maná y castigo', () => {
  const p = P('Cum', 'Enchantment', 'At the beginning of your upkeep, sacrifice ~ unless you pay {2}.');
  assert.equal(p.tr[0].mana, '{2}');
  assert.deepEqual(p.tr[0].pen, ['sacself']);
  assert.deepEqual(p.tr[0].fx, []);
});

test('parser: «sacrifice a creature other than ~ or ~ deals 3 damage to you»', () => {
  const p = P('Dem3', 'Creature — Demon', 'At the beginning of your upkeep, sacrifice a creature other than ~ or ~ deals 3 damage to you.');
  assert.equal(p.tr[0].xc.oth, 1);
  assert.equal(p.tr[0].xc.ty, 'creature');
  assert.deepEqual(p.tr[0].pen, ['loseme 3']);
});

test('parser: «you lose 2 life unless you sacrifice a land»', () => {
  const p = P('Tax', 'Enchantment', 'At the beginning of your upkeep, you lose 2 life unless you sacrifice a land.');
  assert.equal(p.tr[0].xc.ty, 'land');
  assert.deepEqual(p.tr[0].pen, ['loseme 2']);
});

test('«sacrifice ~ unless you pay {2}»: pagando se queda; sin pagar se sacrifica', () => {
  card('Cumulo', 'Enchantment', 'At the beginning of your upkeep, sacrifice ~ unless you pay {2}.');
  game({ bf: ['Cumulo', 'Isla', 'Isla'] });
  run("emit({type:'upkeep',p:0});resolveTop(1)");
  assert.equal(run('S.ch.k'), 'sac');
  run('sacDone(0,true,[])');
  assert.deepEqual(run('S.P[0].bf.map(z=>z.c)'), ['Cumulo', 'Isla', 'Isla']);
  assert.ok(run('S.P[0].bf.filter(z=>z.tap).length') === 2, 'las tierras se giraron para pagar');
  game({ bf: ['Cumulo', 'Isla', 'Isla'] });
  run("emit({type:'upkeep',p:0});resolveTop(1)");
  run('sacDone(0,false)');
  assert.deepEqual(run('S.P[0].bf.map(z=>z.c)'), ['Isla', 'Isla']);
  assert.deepEqual(run('S.P[0].gy'), ['Cumulo']);
});

test('«sacrifice ~ unless you pay {2}» sin maná disponible: se sacrifica sin preguntar', () => {
  game({ bf: ['Cumulo'] });
  run("emit({type:'upkeep',p:0});resolveTop(1)");
  assert.ok(!run('S.ch'));
  assert.deepEqual(run('S.P[0].gy'), ['Cumulo']);
});

test('«sacrifice another creature or take 3»: sin criaturas, pierdes vida; con criatura, la sacrificas', () => {
  card('Demonio3', 'Creature — Demon', 'At the beginning of your upkeep, sacrifice a creature other than ~ or ~ deals 3 damage to you.');
  game({ bf: ['Demonio3'] });
  const l0 = run('S.P[0].life');
  run("emit({type:'upkeep',p:0});resolveTop(1)");
  assert.equal(run('S.P[0].life'), l0 - 3);
  game({ bf: ['Demonio3', 'Goblin'] });
  run("emit({type:'upkeep',p:0});resolveTop(1)");
  run('sacDone(0,true,[101])');
  assert.equal(run('S.P[0].life'), l0);
  assert.deepEqual(run('S.P[0].gy'), ['Goblin']);
  game({ bf: ['Demonio3', 'Goblin'] });
  run("emit({type:'upkeep',p:0});resolveTop(1)");
  run('sacDone(0,false)');
  assert.equal(run('S.P[0].life'), l0 - 3);
  assert.equal(run('S.P[0].bf.length'), 2);
});

test('«unless you sacrifice a land»: sin tierras pierdes vida; con tierra puedes pagarla', () => {
  card('Impuesto', 'Enchantment', 'At the beginning of your upkeep, you lose 2 life unless you sacrifice a land.');
  game({ bf: ['Impuesto'] });
  const l0 = run('S.P[0].life');
  run("emit({type:'upkeep',p:0});resolveTop(1)");
  assert.equal(run('S.P[0].life'), l0 - 2);
  game({ bf: ['Impuesto', 'Isla'] });
  run("emit({type:'upkeep',p:0});resolveTop(1)");
  run('sacDone(0,true,[101])');
  assert.equal(run('S.P[0].life'), l0);
  assert.deepEqual(run('S.P[0].gy'), ['Isla']);
});

test('sacDone rechaza pagar sin los permanentes necesarios o no pagar un coste obligatorio', () => {
  card('Obligado', 'Creature — Demon', 'At the beginning of your upkeep, sacrifice a land. If you do, draw a card.');
  game({ bf: ['Obligado', 'Isla', 'Isla'] });
  run("emit({type:'upkeep',p:0});resolveTop(1)");
  run('sacDone(0,true,[])');
  run('sacDone(0,false)');
  assert.equal(run('S.ch.k'), 'sac', 'sigue pendiente');
  run('sacDone(0,true,[101])');
  assert.equal(run('S.P[0].hand.length'), 1);
});

test('con la elección pendiente, run() no resuelve más pila', () => {
  game({ bf: ['Demonio', 'Oso'] });
  run("emit({type:'upkeep',p:0});run()");
  assert.equal(run('S.ch.k'), 'sac');
  assert.equal(run('S.stack.length'), 0);
});
