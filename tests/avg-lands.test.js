/* Mazo de respaldo de EDHREC: presupuesto de tierras (antes, en 2+ colores salían 66 o más) y botones de bracket. */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');
const ctx = loadModules(undefined, { render() {}, toast() {}, hidePop() {}, modal() {} });
const run = (c) => norm(vm.runInContext(c, ctx));

const names = (p, n) => Array.from({ length: n }, (_, i) => p + ' ' + (i + 1));
const view = (arr, base) => arr.map((n, i) => ({ name: n, inclusion: base - i }));
/* página de comandante realista: muchísimas tierras con alta inclusión, incluidas básicas */
const lists = () => [
  { tag: 'topcards', cardviews: view(names('Top', 10), 9000) },
  { tag: 'creatures', cardviews: view(names('Criatura', 60), 5000) },
  { tag: 'instants', cardviews: view(names('Instant', 30), 4000) },
  { tag: 'manaartifacts', cardviews: view(names('Rock', 15), 4500) },
  { tag: 'utilitylands', cardviews: view(names('Utility', 25), 6000) },
  {
    tag: 'lands',
    cardviews: view(['Plains', 'Island', 'Command Tower'].concat(names('Dual', 60)), 8000),
  },
];
const build = (colors) => {
  const lines = run(`avgFallback(${JSON.stringify(lists())}, ['Cmdr'], ${colors})`)
    .split('\n')
    .map((l) => l.replace(/^1 /, ''));
  return lines;
};
const isLand = (n) => /^(Utility|Dual|Command Tower)/.test(n);

for (const c of [1, 2, 3, 5]) {
  test(`respaldo EDHREC con ${c} color(es): tierras no básicas con tope y total de 36 tras las básicas`, () => {
    const l = build(c),
      lands = l.filter(isLand).length,
      cap = [6, 8, 14, 18, 22, 24][c];
    assert.equal(lands, cap);
    assert.equal(l.length, 99 - 36 + cap, 'no tierras = 99 − 36');
    assert.ok(!l.some((n) => /^(Plains|Island)$/.test(n)), 'las básicas las pone padBasics, no la lista');
    /* con las básicas del relleno el mazo completo tiene 36 tierras */
    assert.equal(l.length + (99 - l.length), 99);
    assert.equal(lands + (99 - l.length), 36);
  });
}

test('respaldo EDHREC: las cartas de «top/high synergy/new» y el comandante no entran', () => {
  const l = build(3);
  assert.ok(!l.some((n) => /^Top /.test(n)));
  const r = run(
    `avgFallback([{tag:'creatures',cardviews:[{name:'Cmdr',inclusion:9},{name:'Otro',inclusion:8}]}],['Cmdr'],1)`
  );
  assert.equal(r, '1 Otro');
});

test('padBasics en 3 colores deja el mazo en 100 con 36 tierras', () => {
  run(`CACHE['Cmdr']={n:'Cmdr',t:'Legendary Creature',o:'',im:'',ci:['W','U','B']}`);
  const cards = build(3).map((n) => ({ n, q: 1 }));
  const out = run(`padBasics(${JSON.stringify(cards)}, ['Cmdr'])`),
    total = out.reduce((a, c) => a + c.q, 0),
    basics = out.filter((c) => /^(Plains|Island|Swamp)$/.test(c.n)).reduce((a, c) => a + c.q, 0);
  assert.equal(total, 99);
  assert.equal(basics + build(3).filter(isLand).length, 36);
});

test('menú del comandante: botones de bracket 1–5 que piden el mazo promedio de ese bracket de EDHREC', async () => {
  let html = '',
    urls = [];
  const c2 = loadModules(['utils', 'storage', 'data', 'bracket', 'parser', 'fxblocks', 'keywords', 'targeting', 'combat', 'engine', 'ui'], {
    render() {},
    toast() {},
    hidePop() {},
    closeModal() {},
    fetch: async (u) => {
      urls.push(u);
      return { ok: false, status: 404, json: async () => ({}) };
    },
    document: {
      getElementById: () => ({ classList: { add() {}, remove() {}, toggle() {} }, style: {}, dataset: {}, set value(v) {}, set innerHTML(v) { html = v; }, get innerHTML() { return ''; }, set textContent(v) {} }),
      addEventListener() {},
      querySelectorAll: () => [],
      querySelector: () => null,
      createElement: () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} } }),
    },
    window: {},
  });
  const r = (c) => norm(vm.runInContext(c, c2));
  r(`CACHE['Atraxa']={n:'Atraxa',t:'Legendary Creature',o:'',im:'',ci:['W','U','B','G']}`);
  r(`cmdModal('Atraxa')`);
  for (let b = 1; b <= 5; b++) assert.match(html, new RegExp(`onclick="getAvg\\(${b}\\)"`));
  assert.match(html, /onclick="getAvg\(\)"/, 'sigue el botón general (bracket elegido arriba)');
  await vm.runInContext(`getAvg(4)`, c2);
  assert.equal(r('FBR'), 4);
  assert.ok(urls[0].endsWith('/average-decks/atraxa/optimized.json'), urls[0]);
});
