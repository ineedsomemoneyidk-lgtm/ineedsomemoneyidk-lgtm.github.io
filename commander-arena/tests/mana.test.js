/* Maná: tierras duales, costes híbridos, X, giro automático. */
const test = require('node:test'),
  assert = require('node:assert/strict');
const { loadModules, get, norm } = require('../tools/load-modules');
const ctx = loadModules(),
  vm = require('vm'),
  run = (c) => norm(vm.runInContext(c, ctx));
const card = (n, t, o, extra) =>
  run(
    `CACHE[${JSON.stringify(n)}]=${JSON.stringify(Object.assign({ n, t, o: o || '', im: '' }, extra || {}))}`
  );
card('Dual', 'Land — Plains Island', '({T}: Add {W} or {U}.)');
card('Tri', 'Land', '{T}: Add {W}, {U}, or {B}.');
card('Plains', 'Basic Land — Plains', '({T}: Add {W}.)');
card('Island', 'Basic Land — Island', '({T}: Add {U}.)');
card('Sol Ring', 'Artifact', '{T}: Add {C}{C}.');
card('Command Tower', 'Land', "{T}: Add one mana of any color in your commander's color identity.");
card(
  'Treasure Token',
  'Token Artifact — Treasure',
  '{T}, Sacrifice this artifact: Add one mana of any color.'
);
card('Grizzly', 'Creature — Bear', '');
card('Cmd', 'Legendary Creature', '', { ci: ['W', 'U', 'B'] });
const mOpts = (n, p) => get(ctx, 'mOpts')(n, p, null);
const pool = (o) => Object.assign({ W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }, o);
const player = (...names) => ({
  cns: ['Cmd'],
  mana: pool(),
  hand: [],
  gy: [],
  bf: names.map((c, i) => ({ id: i + 1, c, tap: false })),
});

test('tierra dual: puede dar W o U', () => assert.deepEqual(mOpts('Dual'), [['W'], ['U']]));
test('tierra de tres colores: W, U o B', () =>
  assert.deepEqual(mOpts('Tri'), [['W'], ['U'], ['B']]));
test('tierra básica: un solo color', () => assert.deepEqual(mOpts('Plains'), [['W']]));
test('Sol Ring da {C}{C} a la vez', () => assert.deepEqual(mOpts('Sol Ring'), [['C', 'C']]));
test('Command Tower: solo la identidad del comandante', () =>
  assert.deepEqual(mOpts('Command Tower', player()), [['W'], ['U'], ['B']]));
test('Command Tower con dos comandantes: la unión de sus identidades', () => {
  card('Cmd2', 'Legendary Creature', '', { ci: ['R'] });
  const p = player();
  p.cns = ['Cmd', 'Cmd2'];
  assert.deepEqual(mOpts('Command Tower', p), [['W'], ['U'], ['B'], ['R']]);
});
test('Tesoro: cualquier color', () => assert.equal(mOpts('Treasure Token', player()).length, 5));
test('una criatura sin habilidad de maná no produce', () => assert.equal(mOpts('Grizzly'), null));

const trySpend = (p, mc, x, apply, X) => get(ctx, 'trySpend')(p, mc, x, apply, X);
test('coste híbrido {W/B}{W/B}: vale con B+B, con W+B y no con G+G', () => {
  assert.ok(trySpend(pool({ B: 2 }), '{W/B}{W/B}'));
  assert.ok(trySpend(pool({ W: 1, B: 1 }), '{W/B}{W/B}'));
  assert.equal(trySpend(pool({ G: 2 }), '{W/B}{W/B}'), false);
});
test('coste genérico y coloreado: {2}{G}', () => {
  assert.ok(trySpend(pool({ G: 1, C: 2 }), '{2}{G}'));
  assert.equal(trySpend(pool({ G: 1, C: 1 }), '{2}{G}'), false);
});
test('apply descuenta el maná gastado y deja el sobrante', () => {
  const p = pool({ G: 1, C: 3 });
  assert.ok(trySpend(p, '{2}{G}', 0, true));
  assert.equal(p.C, 1);
  assert.equal(p.G, 0);
});
test('impuesto de comandante como genérico extra', () => {
  assert.ok(trySpend(pool({ R: 1, C: 2 }), '{R}', 2));
  assert.equal(trySpend(pool({ R: 1, C: 1 }), '{R}', 2), false);
});
test('{X}{X} con X=2 cuesta 4', () => {
  assert.ok(trySpend(pool({ C: 4 }), '{X}{X}', 0, false, 2));
  assert.equal(trySpend(pool({ C: 3 }), '{X}{X}', 0, false, 2), false);
});

const planTaps = (p, mc, x, X) => get(ctx, 'planTaps')(p, mc, x, X);
test('plan: {W}{U} con dual + Plains → la dual da U y Plains da W', () => {
  const plan = planTaps(player('Dual', 'Plains'), '{W}{U}');
  assert.ok(plan);
  const by = Object.fromEntries(plan.map(([m, alt]) => [m.c, alt.join('')]));
  assert.deepEqual(by, { Plains: 'W', Dual: 'U' });
});
test('plan: {W}{W} con dual + Plains funciona', () =>
  assert.ok(planTaps(player('Dual', 'Plains'), '{W}{W}')));
test('plan: {U}{U} con dual + Plains NO funciona', () =>
  assert.equal(planTaps(player('Dual', 'Plains'), '{U}{U}'), null));
test('plan: dos colores con una sola dual NO funciona', () =>
  assert.equal(planTaps(player('Dual'), '{W}{U}'), null));
test('plan: genérico usa lo que sobre, también Sol Ring', () => {
  const plan = planTaps(player('Sol Ring', 'Island'), '{1}{U}');
  assert.ok(plan);
  assert.equal(plan.length, 2);
});
test('plan: usa maná ya flotante antes de girar tierras', () => {
  const p = player('Plains');
  p.mana.W = 1;
  const plan = planTaps(p, '{W}');
  assert.deepEqual(plan, []);
});
test('plan: híbrido {W/U} se paga con cualquiera de las dos', () =>
  assert.ok(planTaps(player('Island'), '{W/U}')));
test('maxX: con 2 tierras y {X}{X} → X=1', () => {
  run('S={P:[null]}');
  run('S.P[0]=' + JSON.stringify(player('Plains', 'Island')));
  assert.equal(get(ctx, 'maxX')(0, '{X}{X}', 0, true), 1);
});
