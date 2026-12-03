/* Formatos de lista de mazo. */
const test = require('node:test'),
  assert = require('node:assert/strict');
const { loadModules, get } = require('../tools/load-modules');
const parseList = get(loadModules(), 'parseList'),
  names = (r) => r.main.map((c) => c.n + '×' + c.q);

test('texto de Moxfield/Archidekt con secciones, códigos de edición y números de colección', () => {
  const r = parseList(
    "Commander\n1 Atraxa, Praetors' Voice\n\nCompanion\n1 Lurrus of the Dream-Den\n\nDeck\n1 Sol Ring\n2 Forest\n1 Command Tower (CMD) 123\n"
  );
  assert.equal(r.cmd, "Atraxa, Praetors' Voice");
  assert.equal(r.comp, 'Lurrus of the Dream-Den');
  assert.deepEqual(names(r), ['Sol Ring×1', 'Forest×2', 'Command Tower×1']);
});
test('"Commander: X" y "Companion: X" en una línea, cantidades 1x/3, y sideboard ignorado', () => {
  const r = parseList(
    'Commander: Krenko, Mob Boss\nCompanion: Kaheera, the Orphanguard\n1x Lightning Bolt\nSB: 1 Counterspell\n3 Mountain'
  );
  assert.equal(r.cmd, 'Krenko, Mob Boss');
  assert.equal(r.comp, 'Kaheera, the Orphanguard');
  assert.deepEqual(names(r), ['Lightning Bolt×1', 'Mountain×3']);
});
test('CSV con cabecera Count,Name,Edition', () =>
  assert.deepEqual(names(parseList('Count,Name,Edition\n1,Sol Ring,CMD\n2,Island,M21')), [
    'Sol Ring×1',
    'Island×2',
  ]));
test('comentarios y sección Sideboard se ignoran', () =>
  assert.deepEqual(names(parseList('1 Sol Ring\n// comentario\n\nSideboard\n1 Duress\n')), [
    'Sol Ring×1',
  ]));
test('sin comandante devuelve cmd nulo', () => assert.equal(parseList('1 Sol Ring').cmd, null));
test('líneas vacías o basura no rompen', () => assert.deepEqual(parseList('\n\n   \n').main, []));
