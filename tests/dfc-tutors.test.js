/* Tutores que mandan cartas al cementerio, coste de descarte con tipo (Fauna Shaman), cartas de doble cara
   (MDFC: jugar la cara de atrás · transform: girar en el campo) y que lo jugado no vuelva a la mano. Motor en Node. */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, get, norm } = require('../tools/load-modules');
const ctx = loadModules(undefined, { render() {}, toast() {}, hidePop() {}, modal() {} });
const run = (c) => norm(vm.runInContext(c, ctx));
const parse = get(ctx, 'parse');
const mk = get(ctx, 'mk');
const P = (n, t, o) => parse({ n, t, o });

function card(n, t, o, extra) {
  run(
    `CACHE[${JSON.stringify(n)}]=${JSON.stringify(Object.assign({ n, t, o, im: '', cost: 0, mc: '' }, extra || {}))};PAR={};FXDB={}`
  );
}
function game({ hand = [], bf = [], gy = [], lib = null } = {}) {
  run(
    `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:2,target:1,auto:true,man:false,sbx:false,turn:3,` +
      `P:[0,1].map(i=>({n:'J'+i,owner:'o'+i,life:40,lib:Array(10).fill('Isla'),hand:[],bf:[],gy:[],ex:[],cns:[],cz:[],ct:{},` +
      `cd:[{},{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:3}))};` +
      `CID='o0';HUD=0;NET={role:'host',code:'T',room:null};`
  );
  run(`S.P[0].hand=${JSON.stringify(hand)};S.P[0].gy=${JSON.stringify(gy)}`);
  if (lib) run(`S.P[0].lib=${JSON.stringify(lib)}`);
  run(`S.P[0].bf=${JSON.stringify(bf.map((c, i) => ({ id: 100 + i, c, tap: false, tc: 1, t: 0, x: 0, y: 0 })))}`);
}
const settle = () => run('(()=>{let g=0;while(S.pr&&g++<20)chainPass(S.pr.wait);return 1})()');
const S = (e) => run('S.' + e);
const mana = (o) => run(`Object.assign(S.P[0].mana,${JSON.stringify(o)})`);

card('Isla', 'Basic Land — Island', '{T}: Add {U}.');
card('Trasgo', 'Creature — Goblin', '', { cost: 1, mc: '{1}', pw: '1', tg: '1' });
card('Oso', 'Creature — Bear', '', { cost: 2, mc: '{1}{G}', pw: '2', tg: '2' });
card('Reliquia', 'Artifact', '', { cost: 1, mc: '{1}' });

/* ===================== TUTORES AL CEMENTERIO ===================== */
test('Final Parting: busca DOS cartas, una a la mano y la otra al cementerio', () => {
  const fx = P('Final Parting', 'Sorcery', 'Search your library for two cards. Put one into your hand and the other into your graveyard. Then shuffle.').spell[0];
  const o = JSON.parse(decodeURIComponent(fx.split(' ')[1]));
  assert.equal(o.n, 2);
  assert.deepEqual(o.dst, ['hand', 'gy']);
  assert.equal(o.d, '');
});

test('Buried Alive y Entomb: todas al cementerio', () => {
  const b = JSON.parse(
    decodeURIComponent(
      P('Buried Alive', 'Sorcery', 'Search your library for up to three creature cards, put them into your graveyard, then shuffle.').spell[0].split(' ')[1]
    )
  );
  assert.deepEqual(b.dst, ['gy', 'gy', 'gy']);
  assert.equal(b.d, 'creature');
});

test('Entomb se lanza, resuelve y la carta elegida acaba en el cementerio (y se baraja)', () => {
  card('Entomb', 'Instant', 'Search your library for a card, put that card into your graveyard, then shuffle.', { cost: 1, mc: '{B}' });
  game({ hand: ['Entomb'], lib: ['Isla', 'Oso', 'Trasgo', 'Isla'] });
  mana({ B: 1 });
  run('playCard(0,0,0,0)');
  settle();
  assert.equal(S('ch.k'), undefined, 'abre la búsqueda');
  assert.ok(S('ch'), 'hay una elección pendiente');
  run('chooseTut(0,1)'); // Oso
  assert.equal(S('ch'), null);
  assert.ok(S('P[0].gy').includes('Oso'));
  assert.ok(S('P[0].gy').includes('Entomb'));
  assert.equal(S('P[0].lib.length'), 3);
  assert.ok(!S('P[0].lib').includes('Oso'));
});

test('Final Parting resuelto: la 1.ª elegida va a la mano y la 2.ª al cementerio', () => {
  card('Final Parting', 'Sorcery', 'Search your library for two cards. Put one into your hand and the other into your graveyard. Then shuffle.', { cost: 4, mc: '{3}{B}' });
  game({ hand: ['Final Parting'], lib: ['Isla', 'Oso', 'Trasgo', 'Reliquia'] });
  mana({ B: 1, C: 3 });
  run('playCard(0,0,0,0)');
  settle();
  run('chooseTut(0,1)'); // Oso → mano
  assert.ok(S('ch'), 'queda la segunda elección');
  run('chooseTut(0,1)'); // tras sacar Oso, la posición 1 es Trasgo → cementerio
  assert.ok(S('P[0].hand').includes('Oso'));
  assert.ok(S('P[0].gy').includes('Trasgo'));
  assert.equal(S('ch'), null);
});

/* ===================== COSTE DE DESCARTE CON TIPO ===================== */
test('Fauna Shaman: «Discard a creature card» es un coste real y solo vale una criatura', () => {
  const o = '{G}, {T}, Discard a creature card: Search your library for a creature card, reveal it, put it into your hand, then shuffle.';
  const a = P('Fauna Shaman', 'Creature — Elf Shaman Druid', o).ab[0];
  assert.equal(a.xc.k, 'discard');
  assert.equal(a.xc.n, 1);
  assert.match(a.xc.dty, /creature/);
  card('Fauna Shaman', 'Creature — Elf Shaman Druid', o, { cost: 2, mc: '{1}{G}', pw: '2', tg: '2' });
  game({ hand: ['Reliquia', 'Oso'], bf: ['Fauna Shaman'], lib: ['Trasgo', 'Isla'] });
  mana({ G: 1 });
  run('S.P[0].bf[0].tc=0');
  run('useAb(0,100,0,null,0,[0])'); // Reliquia: no es criatura
  assert.equal(S('P[0].hand.length'), 2, 'no se descartó');
  assert.equal(S('P[0].mana.G'), 1, 'no se pagó');
  run('useAb(0,100,0,null,0,[1])'); // Oso
  assert.deepEqual(S('P[0].hand'), ['Reliquia']);
  assert.deepEqual(S('P[0].gy'), ['Oso']);
});

test('xcHandOk: sin tipo vale cualquier carta; «nonland» excluye tierras', () => {
  assert.equal(run('xcHandOk({k:"discard",n:1},"Oso")'), true);
  const nl = P('X', 'Creature', 'Discard a nonland card: Draw a card.').ab[0].xc;
  assert.equal(run(`xcHandOk(${JSON.stringify(nl)},"Isla")`), false);
  assert.equal(run(`xcHandOk(${JSON.stringify(nl)},"Oso")`), true);
});

/* ===================== SIN VOLVER A LA MANO ===================== */
test('Una carta jugada al campo no vuelve a la mano a voluntad (solo en modo manual)', () => {
  game({ bf: ['Oso'] });
  run('bounce(0,100)');
  assert.equal(S('P[0].bf.length'), 1);
  assert.equal(S('P[0].hand.length'), 0);
  assert.match(S('err.m') || '', /no vuelve a la mano/);
  run('S.man=true');
  run('bounce(0,100)');
  assert.equal(S('P[0].bf.length'), 0);
  assert.deepEqual(S('P[0].hand'), ['Oso']);
});

/* ===================== CARTAS DE DOBLE CARA ===================== */
const sfMdfc = {
  name: 'Agadeem Voidmage // Agadeem, the Undercrypt',
  layout: 'modal_dfc',
  cmc: 4,
  color_identity: ['B'],
  card_faces: [
    { name: 'Agadeem Voidmage', type_line: 'Sorcery', mana_cost: '{3}{B}', oracle_text: 'Draw a card.', image_uris: { normal: 'f.jpg' } },
    { name: 'Agadeem, the Undercrypt', type_line: 'Land', mana_cost: '', oracle_text: 'As Agadeem enters, you may pay 3 life.', image_uris: { normal: 'b.jpg' } },
  ],
};
const sfTf = {
  name: 'Delver of Secrets // Insectile Aberration',
  layout: 'transform',
  cmc: 1,
  color_identity: ['U'],
  card_faces: [
    { name: 'Delver of Secrets', type_line: 'Creature — Human Wizard', mana_cost: '{U}', oracle_text: 'At the beginning of your upkeep, look at the top card.', power: '1', toughness: '1', image_uris: { normal: 'f.jpg' } },
    { name: 'Insectile Aberration', type_line: 'Creature — Human Insect', mana_cost: '', oracle_text: 'Flying', power: '3', toughness: '2', image_uris: { normal: 'b.jpg' } },
  ],
};

test('mk: una carta de doble cara se lee por la cara de delante y guarda la de atrás aparte', () => {
  const m = run(`mk(${JSON.stringify(sfMdfc)}, 'Agadeem Voidmage')`);
  assert.equal(m.t, 'Sorcery');
  assert.equal(m.o, 'Draw a card.');
  assert.equal(m.mc, '{3}{B}');
  assert.equal(m.bk.n, 'Agadeem, the Undercrypt');
  assert.equal(m.bk.k, 'm');
  assert.equal(m.bk.t, 'Land');
  const t = run(`mk(${JSON.stringify(sfTf)}, 'Delver of Secrets')`);
  assert.equal(t.bk.k, 't');
  assert.equal(t.bk.cost, 0);
  assert.equal(t.tg, '1');
  /* una carta dividida (card_faces pero sin doble cara) sigue mezclando el texto como antes */
  const sp = run(`mk({name:'Fire // Ice',layout:'split',type_line:'Instant // Instant',cmc:4,card_faces:[{oracle_text:'a'},{oracle_text:'b'}]},'Fire // Ice')`);
  assert.equal(sp.bk, undefined);
  assert.equal(sp.o, 'a\nb');
});

function dfc(sf, key) {
  run(`CACHE[${JSON.stringify(key)}]=mk(${JSON.stringify(sf)},${JSON.stringify(key)});PAR={};FXDB={}`);
}

test('MDFC: la cara de atrás (tierra) se juega como tierra y fuera del campo vuelve a ser la carta de delante', () => {
  dfc(sfMdfc, 'Agadeem Voidmage');
  game({ hand: ['Agadeem Voidmage'] });
  run('playCard(0,0,0,0,undefined,null,null,null,null,"back")');
  assert.equal(S('P[0].hand.length'), 0);
  assert.equal(S('P[0].bf[0].c'), 'Agadeem, the Undercrypt');
  assert.equal(S('P[0].land'), 1);
  run('leaveBf(0,S.P[0].bf[0].id,"gy")');
  assert.deepEqual(S('P[0].gy'), ['Agadeem Voidmage']);
});

test('MDFC: por delante es un hechizo normal (cuesta su maná) y la cara de atrás no se puede jugar sin ser MDFC', () => {
  dfc(sfMdfc, 'Agadeem Voidmage');
  game({ hand: ['Agadeem Voidmage'] });
  run('playCard(0,0,0,0)');
  assert.match(S('err.m') || '', /Maná insuficiente/);
  mana({ B: 1, C: 3 });
  run('playCard(0,0,0,0)');
  settle();
  assert.deepEqual(S('P[0].gy'), ['Agadeem Voidmage']);
  /* una carta transform no se juega por atrás desde la mano */
  dfc(sfTf, 'Delver of Secrets');
  game({ hand: ['Delver of Secrets'] });
  run('playCard(0,0,0,0,undefined,null,null,null,null,"back")');
  assert.match(S('err.m') || '', /doble cara modal/);
  assert.equal(S('P[0].hand.length'), 1);
});

test('Transform: gira el permanente a su otra cara y de vuelta; si muere, va al cementerio como la carta de delante', () => {
  dfc(sfTf, 'Delver of Secrets');
  game({ bf: ['Delver of Secrets'] });
  run('S.P[0].bf[0].ct={"+1/+1":1}');
  run('transformM(0,100)');
  assert.equal(S('P[0].bf[0].c'), 'Insectile Aberration');
  assert.equal(S('P[0].bf[0].ct["+1/+1"]'), 1, 'conserva los contadores');
  assert.match(run('info("Insectile Aberration").t'), /Insect/);
  run('transformM(0,100)');
  assert.equal(S('P[0].bf[0].c'), 'Delver of Secrets');
  run('transformM(0,100)');
  run('leaveBf(0,100,"gy")');
  assert.deepEqual(S('P[0].gy'), ['Delver of Secrets']);
});

test('Transform: una MDFC o una carta normal no se transforman', () => {
  dfc(sfMdfc, 'Agadeem Voidmage');
  game({ bf: ['Trasgo'] });
  run('transformM(0,100)');
  assert.equal(S('P[0].bf[0].c'), 'Trasgo');
  assert.match(S('err.m') || '', /no se puede transformar/);
});

/* ===================== LOS TUTORES BARAJAN ===================== */
/* Se cuenta cuántas veces se llama a Math.random: un barajado de n cartas lo llama n-1 veces. */
function countShuffles() {
  run('globalThis.__r=0;Math.random=()=>{__r++;return 0.5};1');
  return () => run('__r');
}
const TUT = 'Search your library for a card, put that card into your hand, then shuffle.';

test('Tutor: al elegir carta se baraja la biblioteca', () => {
  card('Tutor', 'Sorcery', TUT, { cost: 1, mc: '{B}' });
  game({ hand: ['Tutor'], lib: ['Isla', 'Oso', 'Trasgo', 'Reliquia', 'Isla'] });
  mana({ B: 1 });
  const r = countShuffles();
  run('playCard(0,0,0,0)');
  settle();
  assert.equal(r(), 0, 'no baraja antes de elegir');
  run('chooseTut(0,1)'); // Oso
  assert.ok(S('P[0].hand').includes('Oso'));
  assert.equal(r(), 3, 'baraja las 4 cartas restantes (3 intercambios)');
  assert.ok(S('log').some((l) => /baraja su biblioteca/.test(l)));
});

test('Tutor: «No encontrar nada» también baraja', () => {
  card('Tutor', 'Sorcery', TUT, { cost: 1, mc: '{B}' });
  game({ hand: ['Tutor'], lib: ['Isla', 'Oso', 'Trasgo', 'Reliquia', 'Isla'] });
  mana({ B: 1 });
  const r = countShuffles();
  run('playCard(0,0,0,0)');
  settle();
  run('chooseTut(0,-1)');
  assert.equal(S('P[0].lib.length'), 5);
  assert.equal(r(), 4);
});

test('Tutor: si no hay ninguna carta válida también baraja', () => {
  card('Tutor Criatura', 'Sorcery', 'Search your library for a creature card, put that card into your hand, then shuffle.', { cost: 1, mc: '{B}' });
  game({ hand: ['Tutor Criatura'], lib: ['Isla', 'Reliquia', 'Isla'] });
  mana({ B: 1 });
  const r = countShuffles();
  run('playCard(0,0,0,0)');
  settle();
  assert.ok(!S('ch'), 'no abre ninguna elección');
  assert.equal(r(), 2);
});

test('Tutor de dos cartas: baraja una sola vez, al final', () => {
  card('Final Parting', 'Sorcery', 'Search your library for two cards. Put one into your hand and the other into your graveyard. Then shuffle.', { cost: 4, mc: '{3}{B}' });
  game({ hand: ['Final Parting'], lib: ['Isla', 'Oso', 'Trasgo', 'Reliquia', 'Isla'] });
  mana({ B: 1, C: 3 });
  const r = countShuffles();
  run('playCard(0,0,0,0)');
  settle();
  run('chooseTut(0,1)');
  assert.equal(r(), 0, 'aún no baraja: falta la segunda carta');
  run('chooseTut(0,1)');
  assert.equal(r(), 2, 'baraja las 3 restantes');
});

test('Tutor «encima de la biblioteca»: la carta se pone encima DESPUÉS de barajar', () => {
  card('Vampiric Tutor', 'Instant', 'Search your library for a card, then shuffle and put that card on top.', { cost: 1, mc: '{B}' });
  game({ hand: ['Vampiric Tutor'], lib: ['Isla', 'Oso', 'Trasgo', 'Reliquia'] });
  mana({ B: 1 });
  run('playCard(0,0,0,0)');
  settle();
  run('chooseTut(0,1)'); // Oso
  const lib = S('P[0].lib');
  assert.equal(lib[lib.length - 1], 'Oso');
  assert.equal(lib.length, 4);
});
