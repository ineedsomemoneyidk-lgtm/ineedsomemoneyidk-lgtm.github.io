/* Coste {Q} (símbolo de enderezar): Pili-Pala, y Trazyn the Infinite heredándolo desde el cementerio. node --test tests/ */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');
const ctx = loadModules(undefined, { render() {}, toast() {}, hidePop() {}, modal() {} });
const run = (c) => norm(vm.runInContext(c, ctx));
const card = (n, t, o, mc) =>
  run(`CACHE[${JSON.stringify(n)}]=${JSON.stringify({ n, t, o: o || '', im: '', mc: mc || '' })}`);

card('Pili-Pala', 'Artifact Creature — Scarecrow', 'Flying\n{2}, {Q}: Add one mana of any color. ({Q} is the untap symbol.)', '{2}');
card(
  'Trazyn the Infinite',
  'Legendary Artifact Creature — Necron',
  'Deathtouch\nPrismatic Gallery — As long as Trazyn the Infinite is on the battlefield, it has all activated abilities of all artifact cards in your graveyard.',
  '{4}{B}{B}'
);
card('Sol Ring', 'Artifact', '{T}: Add {C}{C}.', '{1}');
card('Cmd', 'Legendary Creature', '');

const game = (names, gy) => {
  run(
    `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:1,man:false,pr:null,auto:true,P:[{n:'J',owner:'o0',life:40,lib:[],hand:[],` +
      `bf:${JSON.stringify(names.map((c, i) => ({ id: i + 1, c, tap: false, tc: 1, x: 0, y: 0, ct: {} })))},gy:${JSON.stringify(gy || [])},ex:[],` +
      `cns:['Cmd'],cz:[],ct:{},cd:[{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:3}]};HUD=0;`
  );
};
const bf = () => run('S.P[0].bf[0]');
const total = () => Object.values(run('S.P[0].mana')).reduce((a, b) => a + b, 0);
const setMana = (c) => run(`S.P[0].mana.C=${c}`);

test('parser: «{2}, {Q}: Add…» es una habilidad de maná con coste {2} y {Q}', () => {
  const a = run("info('Pili-Pala').ab");
  assert.equal(a.length, 1);
  assert.equal(a[0].k, 'mana');
  assert.equal(a[0].uq, true);
  assert.equal(a[0].tap, false);
  assert.equal(a[0].cost, '{2}');
  assert.deepEqual(a[0].fx, ['manaany 1']);
});

test('Pili-Pala no es una fuente de maná que se gire gratis', () => {
  game(['Pili-Pala']);
  assert.equal(run("mOpts('Pili-Pala',S.P[0],S.P[0].bf[0])"), null);
});

test('Pili-Pala girada: paga {2}, se endereza y da 1 maná', () => {
  game(['Pili-Pala']);
  run('S.P[0].bf[0].tap=true');
  setMana(2);
  run('useAb(0,1,0)');
  assert.equal(bf().tap, false, 'se endereza');
  assert.equal(total(), 1, 'gasta 2 y recibe 1');
  assert.equal(run('S.P[0].mana.C'), 0);
});

test('Pili-Pala enderezada: no se puede pagar {Q}', () => {
  game(['Pili-Pala']);
  setMana(2);
  run('useAb(0,1,0)');
  assert.equal(total(), 2, 'no gasta nada');
  assert.equal(bf().tap, false);
});

test('Pili-Pala girada sin maná suficiente: no pasa nada', () => {
  game(['Pili-Pala']);
  run('S.P[0].bf[0].tap=true');
  setMana(1);
  run('useAb(0,1,0)');
  assert.equal(bf().tap, true);
  assert.equal(total(), 1);
});

test('Pili-Pala con mal de invocación no puede pagar {Q}', () => {
  game(['Pili-Pala']);
  run('S.P[0].bf[0].tap=true;S.P[0].bf[0].tc=3');
  setMana(2);
  run('useAb(0,1,0)');
  assert.equal(bf().tap, true);
  assert.equal(total(), 2);
});

test('Trazyn hereda la habilidad {Q} de Pili-Pala desde el cementerio', () => {
  game(['Trazyn the Infinite'], ['Pili-Pala']);
  assert.equal(run('abOf(0,S.P[0].bf[0]).length'), 1);
  assert.equal(run('abOf(0,S.P[0].bf[0])[0].uq'), true);
  run('S.P[0].bf[0].tap=true');
  setMana(2);
  run('useAb(0,1,0)');
  assert.equal(bf().tap, false, 'Trazyn se endereza');
  assert.equal(total(), 1);
});

test('Trazyn sin Pili-Pala en el cementerio no tiene la habilidad', () => {
  game(['Trazyn the Infinite'], ['Sol Ring']);
  assert.equal(run('abOf(0,S.P[0].bf[0]).filter(a=>a.uq).length'), 0);
});

test('Trazyn hereda el {T}: Add de Sol Ring desde el cementerio', () => {
  game(['Trazyn the Infinite'], ['Sol Ring']);
  run('S.P[0].bf[0].tc=1');
  run('tap(0,1)');
  assert.equal(run('S.P[0].mana.C'), 2);
});
