/* Playmat por jugador: saneado de lo que llega por la red, a quién se le muestra cada playmat y reparto por el anfitrión.
   Ejecutar: node --test tests/playmat.test.js */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');

const PX = 'data:image/png;base64,iVBORw0KGgo=';
const mk = (extra) => {
  const sent = [];
  const ctx = loadModules(['utils', 'storage', 'playmat'], {
    CID: 'yo',
    NET: { role: 'none', code: '', room: null },
    S: null,
    send: (m) => sent.push(norm(m)),
    toast() {},
    bgCss: () => '',
    bgGeom: () => ({ w: 1, h: 1 }),
    $: () => null,
    innerWidth: 1280,
    innerHeight: 720,
    ...extra,
  });
  return { ctx, sent, run: (e) => norm(vm.runInContext(e, ctx)) };
};
const good = { src: PX, w: 100, h: 50, x: 10, y: 20, z: 150, dim: 40, fit: 'contain' };

test('matClean acepta imágenes data: y recorta los números a su rango', () => {
  const { run, ctx } = mk();
  ctx.__m = { ...good, x: 900, y: -5, z: 9999, dim: 'x', fit: 'otro' };
  const c = run('matClean(__m)');
  assert.equal(c.src, PX);
  assert.deepEqual([c.x, c.y, c.z, c.dim, c.fit], [100, 0, 300, 25, 'cover']);
});

test('matClean rechaza URLs externas, scripts, SVG, enormes y tamaños absurdos (la red no es de fiar)', () => {
  const { run, ctx } = mk();
  const bad = [
    { ...good, src: 'https://evil.example/track.png' },
    { ...good, src: 'javascript:alert(1)' },
    { ...good, src: 'data:image/svg+xml;base64,PHN2Zz4=' },
    { ...good, src: PX + '");background:url(//evil)' },
    { ...good, src: 'data:image/png;base64,' + 'A'.repeat(600001) },
    { ...good, w: 0 },
    { ...good, h: 99999 },
    { ...good, w: 'abc' },
    null,
    'texto',
  ];
  bad.forEach((b, i) => {
    ctx.__m = b;
    assert.equal(run('matClean(__m)'), null, 'caso ' + i);
  });
});

test('matOf: el mío siempre; el de otros solo si hay y si no los silencié', () => {
  const { run, ctx } = mk();
  assert.equal(run("matOf('yo')"), null, 'sin playmat propio');
  ctx.__m = good;
  vm.runInContext('MAT = Object.assign({}, MAT, __m); MATS.ana = matClean(__m)', ctx);
  assert.equal(run("matOf('yo').src"), PX);
  assert.equal(run("matOf('ana').src"), PX);
  assert.equal(run("matOf('beto')"), null, 'sin playmat');
  vm.runInContext('MATSHOW = 0', ctx);
  assert.equal(run("matOf('ana')"), null, 'silenciado');
  assert.equal(run("matOf('yo').src"), PX, 'el propio no se silencia');
});

test('anfitrión: guarda el playmat del invitado (por remitente real) y lo reparte; ignora a quien no es de la sala', () => {
  const { run, ctx, sent } = mk({ NET: { role: 'host', code: 'ABCD', room: { seats: [{ owner: 'yo' }, { owner: 'ana' }] } } });
  ctx.__m = good;
  vm.runInContext("matOnGuest('ana', __m); matOnGuest('intruso', __m); matOnGuest('yo', __m)", ctx);
  assert.deepEqual(Object.keys(run('MATS')), ['ana']);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].t, 'mats');
  assert.deepEqual(Object.keys(sent[0].M), ['ana']);
  vm.runInContext("matOnGuest('ana', { src: 'https://x/y.png', w: 1, h: 1 })", ctx);
  assert.deepEqual(Object.keys(run('MATS')), ['ana'], 'uno inválido no borra ni pisa');
  vm.runInContext("matOnGuest('ana', null)", ctx);
  assert.deepEqual(Object.keys(run('MATS')), [], 'null = quitó su playmat');
  assert.equal(sent.length, 2, 'se repartió el borrado; lo inválido no se reparte');
});

test('invitado: recibe los de los demás, nunca pisa el suyo y descarta lo inválido', () => {
  const { run, ctx } = mk({ NET: { role: 'guest', code: 'ABCD', room: null } });
  ctx.__M = { ana: good, yo: good, beto: { src: 'https://x/y.png', w: 1, h: 1 } };
  vm.runInContext('matOnHost(__M)', ctx);
  assert.deepEqual(Object.keys(run('MATS')), ['ana']);
  ctx.__M = { ana: null };
  vm.runInContext('matOnHost(__M)', ctx);
  assert.deepEqual(Object.keys(run('MATS')), []);
});
