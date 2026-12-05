/* Analizador de brackets: reglas oficiales (Game Changers, masivo, turnos extra, combos) y estimaciones. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModules, get } = require('../tools/load-modules');
const ctx = loadModules();
const analyze = get(ctx, 'analyzeBracket');
const issues = get(ctx, 'bracketIssues');
const GC = get(ctx, 'GAME_CHANGERS');

const DB = {
  'Sol Ring': { o: '{T}: Add {C}{C}.', cost: 1 },
  'Rhystic Study': {
    o: 'Whenever an opponent casts a spell, you may draw a card unless that player pays {1}.',
    cost: 3,
  },
  'Demonic Tutor': {
    o: 'Search your library for a card, put that card into your hand, then shuffle.',
    cost: 2,
  },
  'Worldly Tutor': {
    o: 'Search your library for a creature card, reveal it, then shuffle and put the card on top.',
    cost: 1,
  },
  Cultivate: {
    o: 'Search your library for up to two basic land cards, reveal those cards, put one onto the battlefield tapped and the other into your hand, then shuffle.',
    cost: 3,
  },
  'Time Warp': { o: 'Target player takes an extra turn after this one.', cost: 5 },
  Armageddon: { o: 'Destroy all lands.', cost: 4 },
  "Thassa's Oracle": {
    o: "When Thassa's Oracle enters the battlefield, look at the top X cards of your library...",
    cost: 2,
  },
  'Demonic Consultation': { o: 'Name a card. Exile the top six cards of your library...', cost: 1 },
  'Kiki-Jiki, Mirror Breaker': { o: 'Haste', cost: 5 },
  Pestermite: { o: 'Flash\nFlying', cost: 3 },
  'Diabolic Tutor': {
    o: 'Search your library for a card, put that card into your hand, then shuffle.',
    cost: 4,
  },
  'Dark Tutor': {
    o: 'Search your library for a creature card, reveal it, put it into your hand, then shuffle.',
    cost: 3,
  },
  'Vampiric Tutor': {
    o: 'Search your library for a card, then shuffle and put that card on top.',
    cost: 1,
  },
  'Mystical Tutor': {
    o: 'Search your library for an instant or sorcery card, reveal it, then shuffle and put the card on top.',
    cost: 1,
  },
  'Enlightened Tutor': {
    o: 'Search your library for an artifact or enchantment card, reveal it, then shuffle and put the card on top.',
    cost: 1,
  },
  'Mana Crypt': { o: '{T}: Add {C}{C}.', cost: 0 },
};
const names = (...n) => n.map((x) => ({ n: x, q: 1 }));
const run = (cards, cmds = []) => {
  ctx.__db = DB;
  return JSON.parse(
    JSON.stringify(
      require('vm').runInContext('(c,m)=>analyzeBracket(c,m,n=>__db[n]||{o:"",cost:2})', ctx)(
        cards,
        cmds
      )
    )
  );
};

test('la lista oficial tiene 53 Game Changers sin duplicados', () => {
  assert.equal(GC.length, 53);
  assert.equal(new Set(GC).size, 53);
});

test('mazo sin nada especial pero con algún tutor: bracket 2 (precon)', () => {
  const r = run(names('Sol Ring', 'Cultivate', 'Diabolic Tutor', 'Dark Tutor'));
  assert.equal(r.bracket, 2);
  assert.equal(r.gc.length, 0);
  assert.deepEqual(
    r.tutors,
    ['Diabolic Tutor', 'Dark Tutor'],
    'buscar tierras básicas no es un tutor'
  );
});

test('mazo mínimo, sin tutores ni maná rápido ni nada: bracket 1', () => {
  assert.equal(run(names('Cultivate')).bracket, 1);
});

test('1–3 Game Changers: bracket 3; 4 o más: bracket 4', () => {
  assert.equal(run(names('Rhystic Study')).bracket, 3);
  assert.equal(run(names('Rhystic Study', 'Demonic Tutor', 'Mana Crypt')).bracket >= 3, true);
  assert.equal(
    run(names('Rhystic Study', 'Demonic Tutor', 'Worldly Tutor', 'Cyclonic Rift')).bracket,
    4
  );
});

test('los comandantes también cuentan como Game Changers', () => {
  const r = run(names('Sol Ring'), ['Tergrid, God of Fright']);
  assert.deepEqual(r.gc, ['Tergrid, God of Fright']);
  assert.equal(r.bracket, 3);
});

test('detecta tutores (no de tierras) y turnos extra', () => {
  const r = run(names('Worldly Tutor', 'Cultivate', 'Time Warp'));
  assert.deepEqual(r.tutors, ['Worldly Tutor']);
  assert.deepEqual(r.extra, ['Time Warp']);
  assert.ok(r.bracket >= 2, 'turno extra: no cabe en el bracket 1');
});

test('destrucción masiva de tierras: mínimo bracket 4', () => {
  const r = run(names('Armageddon'));
  assert.deepEqual(r.mld, ['Armageddon']);
  assert.equal(r.bracket, 4);
});

test('combo de 2 cartas: temprano = 4, tardío = 3', () => {
  const early = run(names("Thassa's Oracle", 'Demonic Consultation'));
  assert.equal(early.combos.length, 1);
  assert.equal(early.combos[0].early, true);
  assert.ok(early.bracket >= 4);
  const late = run(names('Kiki-Jiki, Mirror Breaker', 'Pestermite'));
  assert.equal(late.combos[0].early, false);
  assert.equal(late.bracket, 3);
});

test('nombres con acentos, comillas curvas o cara doble se reconocen', () => {
  const r = run(names('Mishra’s Workshop', 'Boom // Bust'));
  assert.deepEqual(r.gc, ['Mishra’s Workshop']);
  assert.deepEqual(r.mld, ['Boom // Bust']);
});

test('bracketIssues: razones por las que un mazo supera el bracket objetivo', () => {
  const an = run(names('Rhystic Study', 'Time Warp'));
  assert.equal(issues(an, 4).length, 0);
  assert.equal(issues(an, 2).length > 0, true);
  assert.deepEqual(issues(an, 0), []);
});

test('perfil competitivo muy cargado: bracket 5 (estimado)', () => {
  const cards = names(
    'Mana Crypt',
    'Chrome Mox',
    'Mana Vault',
    'Mox Diamond',
    'Jeweled Lotus',
    "Lion's Eye Diamond",
    'Demonic Tutor',
    'Vampiric Tutor',
    'Mystical Tutor',
    'Worldly Tutor',
    'Enlightened Tutor',
    'Rhystic Study',
    'Cyclonic Rift',
    'Force of Will'
  );
  const r = run(cards);
  assert.equal(r.bracket, 5);
  assert.equal(r.estimated, true);
});
