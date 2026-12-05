/* ¿Se parsean bien las cartas? node --test tests/ */
const test = require('node:test'),
  assert = require('node:assert/strict');
const { loadModules, get, norm } = require('../tools/load-modules');
const ctx = loadModules(),
  parse = get(ctx, 'parse'),
  run = (c) => norm(require('vm').runInContext(c, ctx));
const P = (n, t, o) => parse({ n, t, o });

test('Blood Artist: dispara cuando muere cualquier criatura, drena 1 y gana 1', () => {
  const p = P(
    'Blood Artist',
    'Creature — Vampire',
    'Whenever Blood Artist or another creature dies, target player loses 1 life and you gain 1 life.'
  );
  assert.equal(p.tr.length, 1);
  assert.equal(p.tr[0].on, 'dies');
  assert.deepEqual(p.tr[0].fx.sort(), ['dmgtarget 1', 'gain 1']);
  assert.equal(p.man.length, 0, 'no debe quedar sin automatizar');
});
test('Soul Warden: disparador al entrar otra criatura', () => {
  const p = P(
    'Soul Warden',
    'Creature — Human Cleric',
    'Whenever another creature enters the battlefield, you gain 1 life.'
  );
  assert.equal(p.tr[0].on, 'etb');
  assert.equal(p.tr[0].other, 1);
  assert.deepEqual(p.tr[0].fx, ['gain 1']);
});
test('Counterspell: instantáneo que anula', () => {
  const p = P('Counterspell', 'Instant', 'Counter target spell.');
  assert.deepEqual(p.spell, ['counter 1']);
  assert.equal(p.kw.fast, true);
});
test('Flash cuenta como velocidad instantánea', () =>
  assert.equal(P('Gilded Goose', 'Creature — Bird', 'Flash\nFlying').kw.fast, true));
test('Chaos Warp: baraja el permanente objetivo', () =>
  assert.ok(
    P(
      'Chaos Warp',
      'Instant',
      "The owner of target permanent shuffles it into their library, then reveals the top card of their library. If it's a permanent card, they put it onto the battlefield."
    ).spell.includes('chaos 1 permanent')
  ));
test('Demonic Tutor: busca cualquier carta y va a la mano', () => {
  const s = P(
    'Demonic Tutor',
    'Sorcery',
    'Search your library for a card, put that card into your hand, then shuffle.'
  ).spell[0];
  assert.ok(s.startsWith('tutor '));
  const t = JSON.parse(decodeURIComponent(s.slice(6)));
  assert.equal(t.n, 1);
  assert.equal(t.d, '');
  assert.deepEqual(t.dst, ['hand']);
});
test("Kodama's Reach: dos básicas, una girada al campo y otra a la mano", () => {
  const t = JSON.parse(
    decodeURIComponent(
      P(
        "Kodama's Reach",
        'Sorcery',
        'Search your library for up to two basic land cards, reveal those cards, put one onto the battlefield tapped and the other into your hand, then shuffle.'
      ).spell[0].slice(6)
    )
  );
  assert.equal(t.n, 2);
  assert.equal(t.d, 'basic land');
  assert.deepEqual(t.dst, ['bft', 'hand']);
});
test('Worldly Tutor: solo criaturas, encima del mazo', () => {
  const t = JSON.parse(
    decodeURIComponent(
      P(
        'Worldly Tutor',
        'Instant',
        'Search your library for a creature card, reveal it, then shuffle and put the card on top.'
      ).spell[0].slice(6)
    )
  );
  assert.equal(t.d, 'creature');
  assert.deepEqual(t.dst, ['top']);
});
test('Walking Ballista: quitar contador paga el coste y hace 1 de daño a cualquier objetivo', () => {
  const p = P(
    'Walking Ballista',
    'Artifact Creature — Construct',
    'Walking Ballista enters the battlefield with X +1/+1 counters on it.\n{4}: Put a +1/+1 counter on Walking Ballista.\nRemove a +1/+1 counter from Walking Ballista: It deals 1 damage to any target.'
  );
  const rm = p.ab.find((a) => a.rm);
  assert.deepEqual(rm.rm, { n: 1, ty: '+1/+1' });
  assert.deepEqual(rm.fx, ['dmgany 1 any']);
  assert.deepEqual(p.ab.find((a) => a.cost === '{4}').fx, ['cnt 1 +1/+1']);
});
test('Lightning Greaves: Equip {0}', () => {
  const e = P(
    'Lightning Greaves',
    'Artifact — Equipment',
    'Equipped creature has haste and shroud.\nEquip {0}'
  ).ab[0];
  assert.equal(e.k, 'equip');
  assert.equal(e.cost, '{0}');
});
test('Jace: habilidades de lealtad con su coste', () => {
  const ab = P(
    'Jace, the Mind Sculptor',
    'Legendary Planeswalker — Jace',
    "+2: Look at the top card of target player's library.\n0: Draw three cards, then put two cards from your hand on top of your library in any order.\n−1: Return target creature to its owner's hand.\n−12: Exile all cards from target player's library."
  ).ab;
  assert.deepEqual(
    ab.map((a) => a.d),
    [2, 0, -1, -12]
  );
  assert.ok(ab[2].fx.includes('bouncet 1 creature'));
});
test('Fichas: criatura y artefacto (Tesoro)', () => {
  assert.deepEqual(
    P('Raise the Alarm', 'Instant', 'Create two 1/1 white Soldier creature tokens.').spell,
    ['token 2 1/1 Soldier']
  );
  assert.deepEqual(
    P(
      'Dockside Extortionist',
      'Creature',
      'When Dockside Extortionist enters the battlefield, create X Treasure tokens.'
    ).tr[0].fx,
    ['token X - Treasure']
  );
});
test('Coste con elección: Fauna/Bombardment descartar y sacrificar', () => {
  assert.equal(
    P(
      'Goblin Bombardment',
      'Enchantment',
      'Sacrifice a creature: Goblin Bombardment deals 1 damage to any target.'
    ).ab[0].xc.k,
    'sac'
  );
  assert.equal(
    P(
      'Blood',
      'Token Artifact — Blood',
      '{1}, {T}, Discard a card, Sacrifice this artifact: Draw a card.'
    ).ab[0].xc.k,
    'discard'
  );
});
test('Jerarquía de efectos: db/overrides.json gana al parser', () => {
  run(
    `CACHE['Test Card']={n:'Test Card',t:'Instant',o:'Draw a card.',oid:'abc'};PAR={};OVR={'abc':{spell:['gain 5']}}`
  );
  assert.deepEqual(run("info('Test Card').spell"), ['gain 5']);
  run(`FXUSR['Test Card']={tr:[],spell:['gain 9'],ig:0};PAR={}`);
  assert.deepEqual(run("info('Test Card').spell"), ['gain 9'], 'lo del jugador gana a todo');
});

/* 0.8.9 · «You draw X cards and you lose Y life» (verbo en 2.ª persona): la pérdida de vida es propia, no se ignora */
test("Night's Whisper: roba 2 y pierdes 2 de vida", () => {
  const p = P("Night's Whisper", 'Sorcery', 'You draw two cards and you lose 2 life.');
  assert.deepEqual(p.spell, ['draw 2', 'loseme 2']);
  assert.equal(p.man.length, 0);
});
test('Phyrexian Arena: en tu mantenimiento roba 1 y pierdes 1', () => {
  const p = P('Phyrexian Arena', 'Enchantment', 'At the beginning of your upkeep, you draw a card and you lose 1 life.');
  assert.deepEqual(p.tr[0].fx, ['draw 1', 'loseme 1']);
});
test('«you draw a card and lose 1 life» y «Draw two cards. You lose 2 life.» también', () => {
  assert.deepEqual(P('Foo Bar', 'Instant', 'You draw a card and lose 1 life.').spell, ['draw 1', 'loseme 1']);
  assert.deepEqual(P('Baz Qux', 'Sorcery', 'Draw two cards. You lose 2 life.').spell, ['draw 2', 'loseme 2']);
});
test('«Target player draws two cards and loses 2 life» sigue siendo al objetivo (no se duplica en loseme)', () => {
  assert.deepEqual(P('Quux Corge', 'Instant', 'Target player draws two cards and loses 2 life.').spell, ['drawt 2', 'dmgtarget 2']);
});
