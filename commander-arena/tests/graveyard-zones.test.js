/* Escape, Disturb, Embalm/Eternalize, permisos para lanzar desde el cementerio (Yawgmoth's Will, Past in Flames,
   Snapcaster, Crucible, Muldrotha, Kess, Lurrus), Animate Dead pegada a su criatura, cambios temporales de
   fuerza («gets +2/+2 until end of turn») y el coste «quitar un contador de una criatura» de Ghave. Motor en Node. */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, get, norm } = require('../tools/load-modules');
const ctx = loadModules(undefined, { render() {}, toast() {}, hidePop() {}, modal() {} });
const run = (c) => norm(vm.runInContext(c, ctx));
const parse = get(ctx, 'parse');
const P = (n, t, o) => parse({ n, t, o });

function card(n, t, o, extra) {
  run(
    `CACHE[${JSON.stringify(n)}]=${JSON.stringify(Object.assign({ n, t, o, im: '', cost: 0, mc: '' }, extra || {}))};PAR={};FXDB={}`
  );
}
function game({ hand = [], bf = [], gy = [], gy1 = [], bf1 = [], lib = null } = {}) {
  run(
    `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:2,target:1,auto:true,man:false,sbx:false,turn:3,` +
      `P:[0,1].map(i=>({n:'J'+i,owner:'o'+i,life:40,lib:Array(10).fill('Isla'),hand:[],bf:[],gy:[],ex:[],cns:[],cz:[],ct:{},` +
      `cd:[{},{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:3}))};` +
      `CID='o0';HUD=0;NET={role:'host',code:'T',room:null};`
  );
  run(`S.P[0].hand=${JSON.stringify(hand)};S.P[0].gy=${JSON.stringify(gy)};S.P[1].gy=${JSON.stringify(gy1)}`);
  if (lib) run(`S.P[0].lib=${JSON.stringify(lib)}`);
  run(`S.P[0].bf=${JSON.stringify(bf.map((c, i) => ({ id: 100 + i, c, tap: false, tc: 1, t: 0, x: 0, y: 0 })))}`);
  run(`S.P[1].bf=${JSON.stringify(bf1.map((c, i) => ({ id: 200 + i, c, tap: false, tc: 1, t: 0, x: 0, y: 0 })))}`);
}
const settle = () => run('(()=>{let g=0;while(S.pr&&g++<20)chainPass(S.pr.wait);return 1})()');
const S = (e) => run('S.' + e);
const mana = (o) => run(`Object.assign(S.P[0].mana,${JSON.stringify(o)})`);
const endTurn = () => run('S.ph=6;nextPhase()');
const kinds = (gi, q = 0) => run(`gyActs(${q},${gi})`).map((x) => x.k);

card('Isla', 'Basic Land — Island', '{T}: Add {U}.');
card('Trasgo', 'Creature — Goblin', '', { cost: 1, mc: '{1}', pw: '1', tg: '1' });
card('Oso', 'Creature — Bear', '', { cost: 2, mc: '{1}{G}', pw: '2', tg: '2' });
card('Gigante', 'Creature — Giant', '', { cost: 5, mc: '{4}{G}', pw: '5', tg: '5' });
card('Reliquia', 'Artifact', '', { cost: 1, mc: '{1}' });
card('Idea', 'Sorcery', 'Draw two cards.', { cost: 2, mc: '{1}{U}' });
card('Idea2', 'Sorcery', 'Draw a card.', { cost: 1, mc: '{U}' });

/* ===================== ESCAPE ===================== */
test('Escape: se lanza desde el cementerio pagando maná y exiliando N cartas MÁS; entra con sus contadores', () => {
  const o =
    'Escape—{3}{G}{G}, Exile three other cards from your graveyard. (You may cast this card from your graveyard for its escape cost.)\nPolukranos escapes with two +1/+1 counters on it.';
  assert.deepEqual(P('Polukranos', 'Creature — Hydra', o).kw.es, { c: '{3}{G}{G}', n: 3 });
  card('Polukranos', 'Creature — Hydra', o, { mc: '{2}{G}{G}', cost: 4, pw: '4', tg: '4' });
  game({ gy: ['Polukranos', 'Trasgo', 'Oso', 'Reliquia', 'Isla'] });
  assert.ok(kinds(0).includes('esc'));
  mana({ G: 2, C: 3 });
  /* sin elegir las cartas, o eligiendo la propia carta, no se lanza ni se paga */
  run('playCard(0,0,0,0,undefined,null,null,null,null,"esc")');
  assert.match(S('err.m'), /Escape/);
  run('playCard(0,0,0,0,undefined,null,null,null,null,"esc",[0,1,2])');
  assert.match(S('err.m'), /Escape/);
  assert.equal(S('P[0].gy.length'), 5);
  assert.equal(S('P[0].mana.G'), 2, 'no se pagó nada');
  run('playCard(0,0,0,0,undefined,null,null,null,null,"esc",[1,2,3])');
  settle();
  assert.equal(S('P[0].bf.length'), 1);
  assert.equal(S('P[0].bf[0].c'), 'Polukranos');
  assert.equal(S('P[0].bf[0].ct["+1/+1"]'), 2);
  assert.deepEqual(S('P[0].ex.sort()'), ['Oso', 'Reliquia', 'Trasgo']);
  assert.deepEqual(S('P[0].gy'), ['Isla']);
  assert.equal(S('P[0].mana.G'), 0);
});

test('Escape: sin suficientes cartas más en el cementerio no se ofrece', () => {
  card('Heroe', 'Creature', 'Escape—{R}{R}, Exile four other cards from your graveyard.', { mc: '{R}', cost: 1 });
  game({ gy: ['Heroe', 'Trasgo', 'Oso'] });
  assert.ok(!kinds(0).includes('esc'));
});

test('Escape: «sacrifice it unless it escaped» (Kroxa) solo se sacrifica si no escapó', () => {
  const o = 'When ~ enters the battlefield, sacrifice it unless it escaped.\nEscape—{B}{B}{R}{R}, Exile five other cards from your graveyard.';
  assert.deepEqual(P('Kroxa', 'Creature', o).tr.map((t) => t.fx), [['sacnesc']]);
  card('Kroxa', 'Legendary Creature', o, { mc: '{B}{R}', cost: 2, pw: '6', tg: '6' });
  game({ hand: ['Kroxa'] });
  mana({ B: 1, R: 1 });
  run('playCard(0,0,0,0)');
  settle();
  assert.equal(S('P[0].bf.length'), 0, 'lanzada desde la mano se sacrifica');
  assert.ok(S('P[0].gy.includes("Kroxa")'));
  game({ gy: ['Kroxa', 'Trasgo', 'Oso', 'Reliquia', 'Isla', 'Idea'] });
  mana({ B: 2, R: 2 });
  run('playCard(0,0,0,0,undefined,null,null,null,null,"esc",[1,2,3,4,5])');
  settle();
  assert.deepEqual(S('P[0].bf.map(m=>m.c)'), ['Kroxa'], 'con Escape se queda');
});

/* ===================== DISTURB ===================== */
test('Disturb: se lanza la cara de atrás desde el cementerio; si fuera al cementerio se exilia; en la mano es la de delante', () => {
  const o = 'Lifelink\nDisturb {2}{W} (You may cast this card from your graveyard transformed for its disturb cost.)';
  assert.equal(P('Veterano', 'Creature — Human Cleric', o).kw.dz, '{2}{W}');
  card('Veterano', 'Creature — Human Cleric', o, {
    mc: '{1}{W}',
    cost: 2,
    pw: '2',
    tg: '2',
    bk: { n: 'Fantasma', t: 'Creature — Spirit', o: 'Flying', mc: '', pw: '2', tg: '2', im: '' },
  });
  game({ gy: ['Veterano'] });
  assert.ok(kinds(0).includes('dis'));
  mana({ W: 1, C: 2 });
  run('playCard(0,0,0,0,undefined,null,null,null,null,"dis")');
  settle();
  assert.equal(S('P[0].gy.length'), 0);
  assert.equal(S('P[0].bf[0].c'), 'Fantasma');
  assert.equal(S('P[0].bf[0].of'), 'Veterano');
  run('leaveBf(0,S.P[0].bf[0].id,"gy")');
  assert.deepEqual(S('P[0].ex'), ['Veterano'], 'se exilia en vez de ir al cementerio');
  assert.equal(S('P[0].gy.length'), 0);
  game({ gy: ['Veterano'] });
  mana({ W: 1, C: 2 });
  run('playCard(0,0,0,0,undefined,null,null,null,null,"dis")');
  settle();
  run('leaveBf(0,S.P[0].bf[0].id,"hand")');
  assert.deepEqual(S('P[0].hand'), ['Veterano'], 'vuelve como la carta original');
});

test('Disturb: sin datos de la cara de atrás no se ofrece', () => {
  card('SinCara', 'Creature', 'Disturb {1}{W}', { mc: '{W}' });
  game({ gy: ['SinCara'] });
  assert.ok(!kinds(0).includes('dis'));
});

/* ===================== EMBALM / ETERNALIZE ===================== */
test('Embalm: exilia la carta y crea una ficha copia zombi sin coste de maná (solo en tu fase principal)', () => {
  const o = 'Embalm {1}{W} ({1}{W}, Exile this card from your graveyard: Create a token that’s a copy of it, except it’s a white Zombie in addition to its other colors and types and has no mana cost. Embalm only as a sorcery.)';
  assert.equal(P('Gato', 'Creature — Cat', o).kw.em, '{1}{W}');
  card('Gato', 'Creature — Cat', o, { mc: '{2}{W}', cost: 3, pw: '2', tg: '2' });
  game({ gy: ['Gato'] });
  assert.ok(kinds(0).includes('emb'));
  run('S.ph=4');
  mana({ W: 1, C: 1 });
  run('useGy(0,0,"emb")');
  assert.match(S('err.m'), /fase principal/);
  run('S.ph=3');
  run('useGy(0,0,"emb")');
  settle();
  assert.deepEqual(S('P[0].ex'), ['Gato']);
  assert.equal(S('P[0].gy.length'), 0);
  const t = run('S.P[0].bf[0]');
  assert.equal(t.tok, 1);
  assert.match(run(`info(${JSON.stringify(t.c)}).t`), /Zombie/);
  assert.equal(run(`CACHE[${JSON.stringify(t.c)}].mc`), '');
  run('leaveBf(0,S.P[0].bf[0].id,"gy")');
  assert.equal(S('P[0].gy.length'), 0, 'una ficha no va al cementerio');
});

test('Eternalize: la ficha es un zombi 4/4', () => {
  card('Anubis', 'Creature — Jackal Warrior', 'Eternalize {4}{B} (…)', { mc: '{1}{B}', cost: 2, pw: '2', tg: '2' });
  game({ gy: ['Anubis'] });
  mana({ B: 1, C: 4 });
  run('useGy(0,0,"et")');
  settle();
  assert.equal(run('pwr(0,S.P[0].bf[0])'), 4);
  assert.equal(run('tough(0,S.P[0].bf[0])'), 4);
});

/* ===================== PERMISOS: Yawgmoth's Will, Past in Flames, Snapcaster ===================== */
const YW = "Until end of turn, you may play lands and cast spells from your graveyard. If a card would be put into your graveyard from anywhere this turn, exile that card instead.";
test("Yawgmoth's Will: puedes jugar tierras y lanzar hechizos del cementerio ese turno, y las cartas se exilian", () => {
  const p = P("Yawgmoth's Will", 'Sorcery', YW);
  assert.deepEqual(p.spell.map((x) => x.split(' ')[0]), ['gyperm', 'gyrep']);
  card("Yawgmoth's Will", 'Sorcery', YW, { mc: '{2}{B}', cost: 3 });
  game({ hand: ["Yawgmoth's Will"], gy: ['Idea', 'Isla', 'Trasgo'] });
  assert.deepEqual(kinds(0), [], 'sin el hechizo no hay permisos');
  mana({ B: 1, C: 2 });
  run('playCard(0,0,0,0)');
  settle();
  assert.deepEqual(S('P[0].ex'), ["Yawgmoth's Will"], 'ella misma se exilia al resolver');
  assert.ok(kinds(0).includes('gyp'), 'Idea');
  assert.ok(kinds(1).includes('gyp'), 'Isla (tierra)');
  /* tierra desde el cementerio, una sola por turno */
  run('playCard(0,1,0,0,undefined,null,null,null,null,"gyp")');
  assert.deepEqual(S('P[0].bf.map(m=>m.c)'), ['Isla']);
  assert.equal(S('P[0].land'), 1);
  /* hechizo desde el cementerio a su coste de maná; luego se exilia en vez de ir al cementerio */
  mana({ U: 1, C: 1 });
  const gi = S('P[0].gy').indexOf('Idea');
  run(`playCard(0,${gi},0,0,undefined,null,null,null,null,"gyp")`);
  settle();
  assert.equal(S('P[0].hand.length'), 2, 'Idea robó dos');
  assert.ok(S('P[0].ex.includes("Idea")'));
  assert.ok(!S('P[0].gy.includes("Idea")'));
  /* caduca al acabar el turno */
  endTurn();
  assert.deepEqual(kinds(0), [], 'ya no hay permiso');
  assert.equal(S('P[0].gy.includes("Trasgo")'), true);
});

test('Yawgmoth\'s Will: sin permiso, jugar o lanzar desde el cementerio se rechaza', () => {
  game({ gy: ['Isla', 'Idea'] });
  mana({ U: 3 });
  run('playCard(0,0,0,0,undefined,null,null,null,null,"gyp")');
  assert.match(S('err.m'), /ningún efecto/);
  run('playCard(0,0,0,0)'.replace('playCard(0,0,0,0)', 'playCard(0,0,0,0,undefined,null,null,null,null,"gy")'));
  assert.equal(S('P[0].bf.length'), 0);
});

test('Past in Flames: cada instantáneo y conjuro del cementerio se lanza a su coste de maná y se exilia; las criaturas no', () => {
  const o = 'Each instant and sorcery card in your graveyard gains flashback until end of turn. The flashback cost is equal to its mana cost.\nFlashback {4}{R}';
  const p = P('Past in Flames', 'Sorcery', o);
  assert.match(p.spell[0], /^gyperm /);
  assert.equal(p.kw.fb, '{4}{R}');
  card('Past in Flames', 'Sorcery', o, { mc: '{3}{R}', cost: 4 });
  game({ hand: ['Past in Flames'], gy: ['Idea', 'Trasgo'] });
  mana({ R: 1, C: 3 });
  run('playCard(0,0,0,0)');
  settle();
  assert.ok(kinds(0).includes('gyp'));
  assert.ok(!kinds(1).includes('gyp'), 'una criatura no');
  mana({ U: 1, C: 1 });
  run('playCard(0,0,0,0,undefined,null,null,null,null,"gyp")');
  settle();
  assert.ok(S('P[0].ex.includes("Idea")'), 'se exilia (como la retrospectiva)');
  assert.ok(!S('P[0].gy.includes("Idea")'));
});

test('Snapcaster Mage: elige un instantáneo/conjuro del cementerio y gana retrospectiva hasta el final del turno', () => {
  const o = 'Flash\nWhen Snapcaster Mage enters the battlefield, target instant or sorcery card in your graveyard gains flashback until end of turn. The flashback cost is equal to its mana cost.';
  const tr = P('Snapcaster Mage', 'Creature — Human Wizard', o).tr;
  assert.equal(tr.length, 1);
  assert.match(tr[0].fx[0], /^recur /);
  card('Snapcaster Mage', 'Creature — Human Wizard', o, { mc: '{1}{U}', cost: 2, pw: '2', tg: '1' });
  game({ hand: ['Snapcaster Mage'], gy: ['Idea', 'Trasgo', 'Idea2'] });
  mana({ U: 1, C: 1 });
  run('playCard(0,0,0,0)');
  settle();
  assert.equal(S('ch.z'), 'gy');
  const cs = run('tutC(S.ch)');
  assert.deepEqual(cs.map((x) => x[0]).sort(), ['Idea', 'Idea2'], 'solo instantáneos y conjuros');
  run(`chooseTut(0,${cs.find((x) => x[0] === 'Idea')[1]})`);
  assert.equal(S('ch'), null);
  assert.ok(S('P[0].gy.includes("Idea")'), 'se queda en el cementerio');
  assert.ok(kinds(S('P[0].gy').indexOf('Idea')).includes('gyp'));
  assert.ok(!kinds(S('P[0].gy').indexOf('Idea2')).includes('gyp'), 'solo la elegida');
  mana({ U: 1, C: 1 });
  run(`playCard(0,${S('P[0].gy').indexOf('Idea')},0,0,undefined,null,null,null,null,"gyp")`);
  settle();
  assert.ok(S('P[0].ex.includes("Idea")'));
});

/* ===================== PERMISOS PERMANENTES ===================== */
test('Crucible of Worlds: juega tierras desde el cementerio (una por turno, con la regla normal de tierra)', () => {
  card('Crucible', 'Artifact', 'You may play lands from your graveyard.', { mc: '{3}', cost: 3 });
  game({ bf: ['Crucible'], gy: ['Isla', 'Isla', 'Idea'] });
  assert.ok(kinds(0).includes('gyp'));
  assert.ok(!kinds(2).includes('gyp'), 'solo tierras');
  run('playCard(0,0,0,0,undefined,null,null,null,null,"gyp")');
  assert.equal(S('P[0].bf.filter(m=>m.c==="Isla").length'), 1);
  run('playCard(0,0,0,0,undefined,null,null,null,null,"gyp")');
  assert.match(S('err.m'), /Ya jugaste una tierra/);
});

test('Muldrotha: una tierra y un permanente de cada tipo por turno desde el cementerio', () => {
  card('Muldrotha', 'Legendary Creature — Elemental Avatar', 'During each of your turns, you may play a land and cast a permanent spell of each permanent type from your graveyard. (If a card has multiple permanent types, choose one as you play it.)');
  game({ bf: ['Muldrotha'], gy: ['Trasgo', 'Oso', 'Reliquia', 'Idea'] });
  assert.ok(!kinds(3).includes('gyp'), 'no los conjuros');
  mana({ C: 1, G: 1 });
  run('playCard(0,0,0,0,undefined,null,null,null,null,"gyp")'); // Trasgo (criatura)
  settle();
  assert.ok(S('P[0].bf.some(m=>m.c==="Trasgo")'));
  const oso = S('P[0].gy').indexOf('Oso');
  assert.ok(!kinds(oso).includes('gyp'), 'ya usó la ranura de criatura');
  const rel = S('P[0].gy').indexOf('Reliquia');
  assert.ok(kinds(rel).includes('gyp'), 'artefacto sí');
  mana({ C: 1 });
  run(`playCard(0,${rel},0,0,undefined,null,null,null,null,"gyp")`);
  settle();
  assert.ok(S('P[0].bf.some(m=>m.c==="Reliquia")'));
  endTurn();
  endTurn();
  assert.ok(kinds(S('P[0].gy').indexOf('Oso')).includes('gyp'), 'al siguiente turno se renueva');
});

test('Kess: un instantáneo/conjuro por turno desde el cementerio y se exilia; Lurrus: un permanente de valor ≤ 2', () => {
  card('Kess', 'Legendary Creature', 'Flying\nOnce during each of your turns, you may cast an instant or sorcery spell from your graveyard. If a spell cast this way would be put into your graveyard, exile it instead.');
  game({ bf: ['Kess'], gy: ['Idea', 'Idea2', 'Trasgo'] });
  assert.ok(!kinds(2).includes('gyp'));
  mana({ U: 3 });
  run('playCard(0,0,0,0,undefined,null,null,null,null,"gyp")');
  settle();
  assert.ok(S('P[0].ex.includes("Idea")'));
  assert.ok(!kinds(S('P[0].gy').indexOf('Idea2')).includes('gyp'), 'una sola vez por turno');
  card('Lurrus', 'Legendary Creature', 'Lifelink\nDuring each of your turns, you may cast one permanent spell with mana value 2 or less from your graveyard.');
  game({ bf: ['Lurrus'], gy: ['Gigante', 'Trasgo', 'Oso', 'Idea'] });
  assert.deepEqual([0, 1, 2, 3].map((i) => kinds(i).includes('gyp')), [false, true, true, false]);
});

/* ===================== ANIMATE DEAD ===================== */
const AD = 'Enchant creature card in a graveyard\nWhen Animate Dead enters the battlefield, if it\'s on the battlefield, it loses "enchant creature card in a graveyard" and gains "enchant creature put onto the battlefield with Animate Dead." Return enchanted creature card to the battlefield under your control and attach Animate Dead to it. When Animate Dead leaves the battlefield, that creature\'s controller sacrifices it.\nEnchanted creature gets -1/-0.';
const ADcard = () => card('Animate Dead', 'Enchantment — Aura', AD, { mc: '{1}{B}', cost: 2 });
const animate = () => {
  mana({ B: 1, C: 1 });
  run('playCard(0,0,0,0)');
  settle();
  const cs = run('tutC(S.ch)');
  run(`chooseTut(0,${cs[0][1]})`);
};

test('Animate Dead: el aura queda pegada a la criatura reanimada y le da -1/-0', () => {
  card('Titan', 'Creature — Giant', '', { cost: 6, pw: '6', tg: '6' });
  ADcard();
  game({ hand: ['Animate Dead'], gy1: ['Titan'] });
  animate();
  const aura = run('S.P[0].bf.find(m=>m.c==="Animate Dead")'),
    cr = run('S.P[0].bf.find(m=>m.c==="Titan")');
  assert.ok(aura && cr);
  assert.equal(aura.att, cr.id);
  assert.equal(run(`pwr(0,S.P[0].bf.find(m=>m.id===${cr.id}))`), 5);
  assert.equal(run(`tough(0,S.P[0].bf.find(m=>m.id===${cr.id}))`), 6);
});

test('Animate Dead: si la criatura se va, el aura va al cementerio; si el aura se va, se sacrifica la criatura', () => {
  card('Titan', 'Creature — Giant', '', { cost: 6, pw: '6', tg: '6' });
  ADcard();
  game({ hand: ['Animate Dead'], gy: ['Titan'] });
  animate();
  /* la criatura muere → el aura se va con ella */
  run('leaveBf(0,S.P[0].bf.find(m=>m.c==="Titan").id,"gy")');
  assert.equal(S('P[0].bf.length'), 0);
  assert.ok(S('P[0].gy.includes("Animate Dead")'));
  /* el aura se destruye → la criatura se sacrifica */
  game({ hand: ['Animate Dead'], gy: ['Titan'] });
  animate();
  run('leaveBf(0,S.P[0].bf.find(m=>m.c==="Animate Dead").id,"gy")');
  assert.equal(S('P[0].bf.length'), 0, 'la criatura también se fue');
  assert.ok(S('P[0].gy.includes("Titan")'));
});

test('Animate Dead: un equipo sí se queda en el campo al irse la criatura; sin criaturas en cementerios el aura no se queda', () => {
  card('Espada', 'Artifact — Equipment', 'Equipped creature gets +1/+1.\nEquip {1}');
  game({ bf: ['Espada', 'Oso'] });
  run('S.P[0].bf[0].att=S.P[0].bf[1].id');
  assert.equal(run('pwr(0,S.P[0].bf[1])'), 3);
  run('leaveBf(0,S.P[0].bf[1].id,"gy")');
  assert.deepEqual(S('P[0].bf.map(m=>m.c)'), ['Espada']);
  ADcard();
  game({ hand: ['Animate Dead'] });
  mana({ B: 1, C: 1 });
  run('playCard(0,0,0,0)');
  settle();
  assert.ok(!S('ch'), 'no hay elección pendiente');
  assert.equal(S('P[0].bf.length'), 0, 'sin objetivo, el aura va al cementerio');
});

test('Necromancy se lee igual: un solo disparador que reanima y pega el aura', () => {
  const tr = P('Necromancy', 'Enchantment — Aura', 'You may cast Necromancy as though it had flash. If you cast it any time a sorcery couldn\'t have been cast, the controller of the permanent it becomes sacrifices it at the beginning of the next cleanup step.\nEnchant creature card in a graveyard\nWhen Necromancy enters the battlefield, if it\'s on the battlefield, it loses "enchant creature card in a graveyard" and gains "enchant creature put onto the battlefield with Necromancy." Put target creature card from a graveyard onto the battlefield under your control and attach Necromancy to it. When Necromancy leaves the battlefield, that creature\'s controller sacrifices it.').tr;
  assert.equal(tr.length, 1);
  assert.match(decodeURIComponent(tr[0].fx[0]), /"att":1/);
});

/* ===================== CAMBIOS TEMPORALES DE FUERZA ===================== */
test('parser: «gets +N/+M until end of turn» ya se interpreta (objetivo, masivo, propio, con palabras clave)', () => {
  const sp = (o) => P('Hechizo', 'Instant', o).spell;
  assert.deepEqual(sp('Target creature gets +3/+3 until end of turn.'), ['pump +3 +3 target -']);
  assert.deepEqual(sp('Target creature you control gets +2/+0 until end of turn.'), ['pump +2 +0 mytarget -']);
  assert.deepEqual(sp('Target creature gets -2/-2 until end of turn.'), ['pump -2 -2 target -']);
  assert.deepEqual(sp('Target creature gets +X/+X until end of turn.'), ['pump +X +X target -']);
  assert.deepEqual(sp('Creatures you control get +3/+3 and gain trample until end of turn.'), ['pump +3 +3 mine trample']);
  assert.deepEqual(sp('Target creature gets +2/+2 and gains first strike until end of turn.'), ['pump +2 +2 target first_strike']);
  assert.deepEqual(sp('Target creature gets +1/+1 until end of turn for each creature you control.'), [], 'lo que escala no se inventa');
  assert.deepEqual(sp('Target creature gets +X/+0 until end of turn, where X is its toughness.'), []);
  assert.deepEqual(P('Dragoncillo', 'Creature — Dragon', '{R}: ~ gets +1/+0 until end of turn.').ab[0].fx, ['pump +1 +0 self -']);
  assert.deepEqual(P('Halcon', 'Creature', 'Whenever ~ attacks, it gets +1/+1 until end of turn.').tr[0].fx, ['pump +1 +1 self -']);
});

test('«Sin interpretar» ya no sale para un hechizo de fuerza temporal', () => {
  card('Crecer', 'Instant', 'Target creature gets +3/+3 until end of turn.', { mc: '{G}', cost: 1 });
  assert.equal(run('isUnk("Crecer")'), false);
});

test('Giant Growth: sube fuerza y resistencia del objetivo hasta el final del turno', () => {
  card('Crecer', 'Instant', 'Target creature gets +3/+3 until end of turn.', { mc: '{G}', cost: 1 });
  game({ hand: ['Crecer'], bf: ['Oso'] });
  mana({ G: 1 });
  run('playCard(0,0,0,0,undefined,{t:"b",q:0,id:100})');
  settle();
  assert.equal(run('pwr(0,S.P[0].bf[0])'), 5);
  assert.equal(run('tough(0,S.P[0].bf[0])'), 5);
  endTurn();
  assert.equal(run('pwr(0,S.P[0].bf[0])'), 2, 'el bono caduca');
});

test('un -2/-2 temporal mata a la criatura (el estado-based lo detecta)', () => {
  card('Marchitar', 'Instant', 'Target creature gets -2/-2 until end of turn.', { mc: '{B}', cost: 1 });
  game({ hand: ['Marchitar'], bf1: ['Oso'] });
  mana({ B: 1 });
  run('playCard(0,0,0,0,undefined,{t:"b",q:1,id:200})');
  settle();
  assert.equal(S('P[1].bf.length'), 0);
  assert.ok(S('P[1].gy.includes("Oso")'));
});

test('el objetivo «you control» rechaza criaturas rivales', () => {
  card('Bendecir', 'Instant', 'Target creature you control gets +2/+2 until end of turn.', { mc: '{W}', cost: 1 });
  game({ hand: ['Bendecir'], bf: ['Oso'], bf1: ['Oso'] });
  mana({ W: 1 });
  run('playCard(0,0,0,0,undefined,{t:"b",q:1,id:200})');
  assert.match(S('err.m'), /Objetivo inválido/);
  assert.equal(S('P[0].hand.length'), 1);
  run('playCard(0,0,0,0,undefined,{t:"b",q:0,id:100})');
  settle();
  assert.equal(run('pwr(0,S.P[0].bf[0])'), 4);
  assert.equal(run('pwr(1,S.P[1].bf[0])'), 2);
});

test('Overrun: todas tus criaturas +3/+3 y trample; el trample pasa el daño sobrante', () => {
  card('Arrasar', 'Sorcery', 'Creatures you control get +3/+3 and gain trample until end of turn.', { mc: '{4}{G}', cost: 5 });
  game({ hand: ['Arrasar'], bf: ['Oso', 'Trasgo'], bf1: ['Oso'] });
  mana({ G: 1, C: 4 });
  run('playCard(0,0,0,0)');
  settle();
  assert.deepEqual(run('S.P[0].bf.map(m=>pwr(0,m))'), [5, 4]);
  assert.deepEqual(run('S.P[0].bf.map(m=>m.kg)'), [['trample'], ['trample']]);
  assert.equal(run('pwr(1,S.P[1].bf[0])'), 2, 'las del rival no');
  run('S.ph=4;S.cb={atk:[{q:0,id:100,def:1}],blk:[{q:1,b:200,a:100}]};resolveCombat()');
  assert.equal(S('P[1].life'), 37, '5 de fuerza − 2 de resistencia del bloqueador = 3 al jugador');
});

test('habilidad activada «{R}: ~ gets +1/+0 until end of turn» (Firebreathing) se paga y se acumula', () => {
  card('Dragoncillo', 'Creature — Dragon', '{R}: ~ gets +1/+0 until end of turn.', { pw: '2', tg: '2' });
  game({ bf: ['Dragoncillo'] });
  mana({ R: 2 });
  run('useAb(0,100,0,null,0,null,null,null)');
  settle();
  run('useAb(0,100,0,null,0,null,null,null)');
  settle();
  assert.equal(run('pwr(0,S.P[0].bf[0])'), 4);
  assert.equal(run('tough(0,S.P[0].bf[0])'), 2);
});

test('+X/+X usa la X pagada', () => {
  card('Surgir', 'Instant', 'Target creature gets +X/+X until end of turn.', { mc: '{X}{G}', cost: 1 });
  game({ hand: ['Surgir'], bf: ['Oso'] });
  mana({ G: 1, C: 3 });
  run('playCard(0,0,0,0,3,{t:"b",q:0,id:100})');
  settle();
  assert.equal(run('pwr(0,S.P[0].bf[0])'), 5);
});

/* ===================== GHAVE: «Remove a counter from a creature you control» ===================== */
const GH = 'Ghave, Guru of Spores enters the battlefield with five +1/+1 counters on it.\n{1}, Remove a +1/+1 counter from a creature you control: Create a 1/1 green Saproling creature token.\n{1}, Sacrifice a creature: Put a +1/+1 counter on target creature.';
test('parser: el coste «quitar un contador de una criatura que controlas» ya no se ignora', () => {
  const a = P('Ghave, Guru of Spores', 'Legendary Creature — Fungus Shaman', GH).ab;
  assert.deepEqual(a[0].xc, { k: 'rmc', n: 1, ty: '+1/+1', what: 'creature', oth: 0 });
  assert.deepEqual(a[0].fx, ['token 1 1/1 Saproling']);
  assert.equal(a[1].xc.k, 'sac');
  /* variantes: sin tipo de contador, y quitárselo a la propia carta sigue siendo rm */
  assert.equal(get(ctx, 'xcOf')('Remove a counter from a creature you control').ty, '*');
  assert.equal(get(ctx, 'xcOf')('{T}, Remove a charge counter from ~'), 0);
});

test('Ghave: no se puede activar sin quitar un contador; al pagarlo, el contador se va y sale la ficha', () => {
  card('Ghave', 'Legendary Creature — Fungus Shaman', GH, { pw: '0', tg: '0' });
  game({ bf: ['Ghave', 'Oso'] });
  run('S.P[0].bf[0].ct={"+1/+1":5}');
  mana({ C: 2 });
  run('useAb(0,100,0,null,0,[],null,null)');
  assert.match(S('err.m'), /quitar 1 contador/);
  assert.equal(S('P[0].bf.length'), 2);
  assert.equal(S('P[0].mana.C'), 2, 'no se cobró nada');
  run('useAb(0,100,0,null,0,[101],null,null)'); // el Oso no tiene contadores
  assert.match(S('err.m'), /quitar 1 contador/);
  assert.equal(S('P[0].bf.length'), 2);
  run('useAb(0,100,0,null,0,[100],null,null)');
  settle();
  assert.equal(S('P[0].bf[0].ct["+1/+1"]'), 4);
  assert.equal(S('P[0].mana.C'), 1);
  assert.ok(S('P[0].bf.some(m=>/Saproling/.test(m.c))'));
});

test('Ghave: el contador se puede quitar de OTRA criatura tuya; una ficha con el último contador (0/0) muere', () => {
  card('Ghave', 'Legendary Creature — Fungus Shaman', GH, { pw: '0', tg: '0' });
  card('Brote', 'Creature — Saproling', '', { pw: '0', tg: '0' });
  game({ bf: ['Ghave', 'Brote'] });
  run('S.P[0].bf[0].ct={"+1/+1":5};S.P[0].bf[1].ct={"+1/+1":1}');
  mana({ C: 1 });
  run('useAb(0,100,0,null,0,[101],null,null)');
  settle();
  assert.equal(S('P[0].bf.some(m=>m.c==="Brote")'), false, '0/0 sin contadores muere');
  assert.ok(S('P[0].bf.some(m=>/Saproling/.test(m.c))'));
  assert.equal(S('P[0].bf[0].ct["+1/+1"]'), 5, 'Ghave no pagó');
});

test('quitar contadores de una criatura rival no vale', () => {
  card('Ghave', 'Legendary Creature — Fungus Shaman', GH, { pw: '0', tg: '0' });
  game({ bf: ['Ghave'], bf1: ['Oso'] });
  run('S.P[0].bf[0].ct={"+1/+1":5};S.P[1].bf[0].ct={"+1/+1":2}');
  mana({ C: 1 });
  run('useAb(0,100,0,null,0,[200],null,null)');
  assert.match(S('err.m'), /quitar 1 contador/);
  assert.equal(S('P[1].bf[0].ct["+1/+1"]'), 2);
});
