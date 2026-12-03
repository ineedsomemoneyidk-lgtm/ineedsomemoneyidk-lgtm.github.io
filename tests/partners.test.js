/* Partners: leer dos comandantes de una lista, compatibilidad entre parejas e identidad de color combinada. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules, get } = require('../tools/load-modules');
const ctx = loadModules();
const parseList = get(ctx, 'parseList');
const partnerCheck = get(ctx, 'partnerCheck');
const partnerQuery = get(ctx, 'partnerQuery');
const cmdsOf = get(ctx, 'cmdsOf');
const cidOf = get(ctx, 'cidOf');
const vm = require('vm');

const card = (n, t, o, ci = []) =>
  vm.runInContext(
    `CACHE[${JSON.stringify(n)}]=${JSON.stringify({ n, t, o, ci, cost: 3, mc: '' })}`,
    ctx
  );
const PARTNER = 'Partner (You can have two commanders if both have partner.)';
card('Tymna the Weaver', 'Legendary Creature — Human Cleric', 'Lifelink\n' + PARTNER, ['W', 'B']);
card('Thrasios, Triton Hero', 'Legendary Creature — Merfolk Wizard', '{4}: Scry 1.\n' + PARTNER, [
  'G',
  'U',
]);
card(
  'Pir, Imaginative Rascal',
  'Legendary Creature — Human',
  'Partner with Toothy, Imaginative Friend (When this creature enters, target player may put Toothy into their hand from their library.)',
  ['G']
);
card(
  'Toothy, Imaginative Friend',
  'Legendary Creature — Illusion',
  'Partner with Pir, Imaginative Rascal (When this creature enters...)',
  ['U']
);
card('Krav, the Unredeemed', 'Legendary Creature — Demon', 'Partner with Regna, the Redeemer', [
  'B',
]);
card(
  'Atraxa, Praetors’ Voice',
  'Legendary Creature — Phyrexian Angel Horror',
  'Flying, vigilance, deathtouch, lifelink',
  ['G', 'W', 'U', 'B']
);
card(
  'Wilson, Refined Grizzly',
  'Legendary Creature — Bear Warrior',
  'Vigilance\nChoose a Background',
  ['G']
);
card(
  'Cultist of the Absolute',
  'Legendary Enchantment — Background',
  'Commander creatures you own have "Whenever this creature attacks, ..."',
  ['B']
);
card('Rhodri, Friend', 'Legendary Creature — Human', 'Friends forever', ['R']);
card('Stan, Friend', 'Legendary Creature — Human', 'Friends forever', ['U']);
card(
  'Bruse Tarl, Boorish Herder',
  'Legendary Creature — Human Warrior',
  'Oxen you control have double strike.\nPartner—Survivors',
  ['R', 'W']
);
card('Rick, Survivor', 'Legendary Creature — Human', 'Partner—Survivors', ['G']);
card('The Tenth Doctor', 'Legendary Creature — Time Lord Doctor', 'Doctor’s companion', ['W']);

test('lee dos comandantes de la sección «Commander»', () => {
  const r = parseList(
    'Commander\n1 Tymna the Weaver\n1 Thrasios, Triton Hero\n\nDeck\n1 Sol Ring\n1 Island'
  );
  assert.equal(r.cmd, 'Tymna the Weaver');
  assert.equal(r.cmd2, 'Thrasios, Triton Hero');
  assert.deepEqual(
    r.main.map((c) => c.n),
    ['Sol Ring', 'Island']
  );
});

test('«Commander: X» repetido también da dos comandantes, y nunca más de dos', () => {
  const r = parseList('Commander: A\nCommander: B\nCommander: C\n1 Sol Ring');
  assert.deepEqual([r.cmd, r.cmd2], ['A', 'B']);
});

test('con un solo comandante, cmd2 es null', () => {
  const r = parseList('Commander\n1 Atraxa, Praetors’ Voice\n\nDeck\n1 Sol Ring');
  assert.equal(r.cmd2, null);
});

test('formato Moxfield «SB:»: el primero es comandante y el resto quedan como candidatos a pareja', () => {
  const r = parseList('1 Sol Ring\nSB: 1 Tymna the Weaver\nSB: 1 Thrasios, Triton Hero');
  assert.equal(r.cmd, 'Tymna the Weaver');
  assert.deepEqual(r.sb, ['Thrasios, Triton Hero']);
  assert.deepEqual(
    r.main.map((c) => c.n),
    ['Sol Ring']
  );
});

test('Partner con Partner es válido', () => {
  assert.equal(partnerCheck('Tymna the Weaver', 'Thrasios, Triton Hero').ok, true);
});

test('Partner con un comandante sin Partner no es válido', () => {
  const r = partnerCheck('Tymna the Weaver', 'Atraxa, Praetors’ Voice');
  assert.equal(r.ok, false);
  assert.match(r.why, /Partner/);
});

test('«Partner with» solo vale con la pareja nombrada', () => {
  assert.equal(partnerCheck('Pir, Imaginative Rascal', 'Toothy, Imaginative Friend').ok, true);
  assert.equal(partnerCheck('Pir, Imaginative Rascal', 'Thrasios, Triton Hero').ok, false);
  assert.equal(partnerCheck('Pir, Imaginative Rascal', 'Tymna the Weaver').ok, false);
});

test('Friends forever, Fondo y Partner—Survivors', () => {
  assert.equal(partnerCheck('Rhodri, Friend', 'Stan, Friend').ok, true);
  assert.equal(partnerCheck('Wilson, Refined Grizzly', 'Cultist of the Absolute').ok, true);
  assert.equal(partnerCheck('Cultist of the Absolute', 'Wilson, Refined Grizzly').ok, true);
  assert.equal(partnerCheck('Wilson, Refined Grizzly', 'Tymna the Weaver').ok, false);
  assert.equal(partnerCheck('Bruse Tarl, Boorish Herder', 'Rick, Survivor').ok, true);
  assert.equal(partnerCheck('Bruse Tarl, Boorish Herder', 'Tymna the Weaver').ok, false);
  assert.equal(partnerCheck('The Tenth Doctor', 'Rhodri, Friend').ok, false);
});

test('la misma carta dos veces no es una pareja', () => {
  assert.equal(partnerCheck('Tymna the Weaver', 'Tymna the Weaver').ok, false);
});

test('si faltan datos de Scryfall no se bloquea (unknown)', () => {
  const r = partnerCheck('Tymna the Weaver', 'Carta desconocida');
  assert.equal(r.ok, true);
  assert.equal(r.unknown, true);
});

test('partnerQuery: consulta para buscar a la pareja compatible, o null si no admite', () => {
  assert.equal(partnerQuery('Atraxa, Praetors’ Voice'), null);
  assert.match(partnerQuery('Tymna the Weaver'), /keyword:partner/);
  assert.equal(partnerQuery('Pir, Imaginative Rascal'), '!"Toothy, Imaginative Friend"');
  assert.equal(partnerQuery('Wilson, Refined Grizzly'), 't:background');
  assert.match(partnerQuery('Cultist of the Absolute'), /Choose a Background/);
  assert.match(partnerQuery('Rhodri, Friend'), /Friends forever/);
});

test('cmdsOf e identidad de color combinada (unión en orden WUBRG)', () => {
  assert.deepEqual(cmdsOf({ cmd: 'A', cmd2: 'B' }), ['A', 'B']);
  assert.deepEqual(cmdsOf({ cmd: 'A', cmd2: null }), ['A']);
  assert.deepEqual(cmdsOf({ cards: [] }), []);
  assert.deepEqual(cidOf(['Tymna the Weaver', 'Thrasios, Triton Hero']), ['W', 'U', 'B', 'G']);
});
