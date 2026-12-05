/* Cartas del mazo de combo (Ad Nauseam, Tainted Pact, Demonic Consultation, Duress, Necropotence, Mana Vault, costes
   alternativos…): que el intérprete las entienda y que el motor las ejecute. node --test tests/ */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');
const ctx = loadModules(['utils', 'storage', 'data', 'bracket', 'parser', 'fxblocks', 'keywords', 'targeting', 'combat', 'engine'], { render() {}, toast() {} });
const run = (c) => norm(vm.runInContext(c, ctx));
vm.runInContext('render=()=>{}', ctx);

const CARDS = {
  'Ad Nauseam': ['Instant', 'Reveal the top card of your library and put that card into your hand. You lose life equal to its mana value. You may repeat this process any number of times.', '{3}{B}{B}', 5],
  'Argivian Avenger': ['Artifact Creature — Shapeshifter', '{1}: Until end of turn, this creature gets -1/-1 and gains your choice of flying, vigilance, deathtouch, or haste.', '{3}', 3, '3/3'],
  'Baleful Mastery': ['Instant', "You may pay {1}{B} rather than pay this spell's mana cost.\nIf the {1}{B} cost was paid, an opponent draws a card.\nExile target creature or planeswalker.", '{3}{B}', 4],
  'Cabal Ritual': ['Instant', 'Add {B}{B}{B}.\nThreshold — Add {B}{B}{B}{B}{B} instead if there are seven or more cards in your graveyard.', '{1}{B}', 2],
  'Culling the Weak': ['Instant', 'As an additional cost to cast this spell, sacrifice a creature.\nAdd {B}{B}{B}{B}.', '{B}', 1],
  'Demonic Consultation': ['Instant', 'Choose a card name. Exile the top six cards of your library, then reveal cards from the top of your library until you reveal a card with the chosen name. Put that card into your hand and exile all other cards revealed this way.', '{B}', 1],
  Duress: ['Sorcery', 'Target opponent reveals their hand. You choose a noncreature, nonland card from it. That player discards that card.', '{B}', 1],
  'Force of Despair': ['Instant', "If it's not your turn, you may exile a black card from your hand rather than pay this spell's mana cost.\nDestroy all creatures that entered this turn.", '{1}{B}{B}', 3],
  'Grinding Station': ['Artifact', '{T}, Sacrifice an artifact: Target player mills three cards.\nWhenever an artifact enters, you may untap this artifact.', '{1}', 1],
  'Mirage Mirror': ['Artifact', '{2}: Mirage Mirror becomes a copy of target artifact, creature, enchantment, or land until end of turn.', '{3}', 3],
  'Deadpool, Trading Card': ['Legendary Creature — Mutant Mercenary Hero', "As Deadpool enters, you may exchange his text box and another creature's.\nAt the beginning of your upkeep, you lose 3 life.\n{3}, Sacrifice this creature: Each other player draws a card.", '{2}{B}{R}', 4, '5/3'],
  Eldrazi: ['Creature — Eldrazi', 'Annihilator 2', '{7}', 7, '7/7'],
  Pacifism: ['Enchantment — Aura', "Enchant creature\nEnchanted creature can't attack or block.", '{1}{W}', 2],
  Charmer: ['Creature — Cleric', 'Whenever another creature enters under your control, you gain 1 life.\n{T}: Add {W}.', '{W}', 1, '1/1'],
  'Mana Vault': ['Artifact', "This artifact doesn't untap during your untap step.\nAt the beginning of your upkeep, you may pay {4}. If you do, untap this artifact.\nAt the beginning of your draw step, if this artifact is tapped, it deals 1 damage to you.\n{T}: Add {C}{C}{C}.", '{1}', 1],
  'Manifold Key': ['Artifact', "{1}, {T}: Untap another target artifact.\n{3}, {T}: Target creature can't be blocked this turn.", '{1}', 1],
  'Mesmeric Orb': ['Artifact', "Whenever a permanent becomes untapped, that permanent's controller mills a card.", '{2}', 2],
  Metalworker: ['Artifact Creature — Construct', '{T}: Reveal any number of artifact cards in your hand. Add {C}{C} for each card revealed this way.', '{3}', 3, '1/2'],
  Necropotence: ['Enchantment', 'Skip your draw step.\nWhenever you discard a card, exile that card from your graveyard.\nPay 1 life: Exile the top card of your library face down. Put that card into your hand at the beginning of your next end step.', '{B}{B}{B}', 3],
  'Phyrexian Devourer': ['Artifact Creature — Phyrexian Construct', "When this creature's power is 7 or greater, sacrifice it.\nExile the top card of your library: Put X +1/+1 counters on this creature, where X is the exiled card's mana value.", '{4}', 4, '1/1'],
  "Praetor's Grasp": ['Sorcery', "Search target opponent's library for a card and exile it face down. Then that player shuffles. You may play that card for as long as it remains exiled.", '{1}{B}{B}', 3],
  'Scheming Symmetry': ['Sorcery', 'Choose two target players. Each of them searches their library for a card, then shuffles and puts that card on top.', '{B}', 1],
  "Sensei's Divining Top": ['Artifact', "{1}: Look at the top three cards of your library, then put them back in any order.\n{T}: Draw a card, then put this artifact on top of its owner's library.", '{1}', 1],
  'Snuff Out': ['Instant', "If you control a Swamp, you may pay 4 life rather than pay this spell's mana cost.\nDestroy target nonblack creature. It can't be regenerated.", '{3}{B}', 4],
  'Staff of Domination': ['Artifact', '{1}: Untap this artifact.\n{2}, {T}: You gain 1 life.\n{3}, {T}: Untap target creature.\n{4}, {T}: Tap target creature.\n{5}, {T}: Draw a card.', '{3}', 3],
  'Tainted Pact': ['Instant', 'Exile the top card of your library. You may put that card into your hand unless it has the same name as another card exiled this way. Repeat this process until you put a card into your hand or you exile two cards with the same name, whichever comes first.', '{1}{B}', 2],
  'Tezzeret, Cruel Captain': ['Legendary Planeswalker — Tezzeret', 'Whenever an artifact you control enters, put a loyalty counter on Tezzeret.\n0: Untap target artifact or creature. If it\'s an artifact creature, put a +1/+1 counter on it.\n−3: Search your library for an artifact card with mana value 1 or less, reveal it, put it into your hand, then shuffle.\n−7: You get an emblem with "At the beginning of combat on your turn, put three +1/+1 counters on target artifact you control. If it\'s not a creature, it becomes a 0/0 Robot artifact creature."', '{3}', 3],
  'Toxic Deluge': ['Sorcery', 'As an additional cost to cast this spell, pay X life.\nAll creatures get -X/-X until end of turn.', '{2}{B}', 3],
  'Vexing Bauble': ['Artifact', "Whenever a player casts a spell, if no mana was spent to cast it, counter that spell.\n{1}, {T}, Sacrifice this artifact: Draw a card.", '{1}', 1],
  Swamp: ['Basic Land — Swamp', '{T}: Add {B}.', '', 0],
  Isla: ['Basic Land — Island', '{T}: Add {U}.', '', 0],
  Bicho: ['Creature — Bear', '', '{1}{G}', 2, '2/2'],
  Vil: ['Creature — Zombie', '', '{1}{B}', 2, '2/2'],
  Mox: ['Artifact', '{T}: Add {B}.', '{0}', 0],
  Bolt: ['Instant', 'Bolt deals 3 damage to any target.', '{R}', 1],
  Cmd: ['Legendary Creature', '', '{2}', 2, '2/2'],
};
for (const [n, [t, o, mc, cost, pt]] of Object.entries(CARDS))
  run(`CACHE[${JSON.stringify(n)}]=${JSON.stringify({ n, t, o, im: '', mc, cost, pt: pt || '', pw: pt ? pt.split('/')[0] : '', tg: pt ? pt.split('/')[1] : '' })}`);
run('PAR={};FXDB={}');

const Z = '{W:0,U:0,B:0,R:0,G:0,C:0}';
/* partida de 2 jugadores. p0/p1: {lib, hand, bf:[nombres], gy, life, mana} */
function game(p0, p1, o) {
  const mk = (p, i) =>
    `{n:'J${i}',owner:'${i ? (o && o.o1) || 'dummy' : 'o0'}',life:${p.life || 40},lib:${JSON.stringify(p.lib || [])},hand:${JSON.stringify(p.hand || [])},` +
    `bf:${JSON.stringify((p.bf || []).map((c, k) => ({ id: i * 100 + k + 1, c, tap: !!(p.tapped || []).includes(k), tc: 1, x: 0, y: 0, ct: {}, et: 0 })))},gy:${JSON.stringify(p.gy || [])},ex:[],` +
    `cns:['Cmd'],cz:[],ct:{},cd:[{}],dead:false,mana:${p.mana || Z},tn:3,land:0}`;
  run(
    `uid=1000;S={phase:'play',ph:3,ap:${(o && o.ap) || 0},stack:[],log:[],over:false,N:2,man:false,auto:true,pr:null,tk:1,turn:3,P:[${mk(p0 || {}, 0)},${mk(p1 || {}, 1)}]};HUD=0;CID='o0';NET={role:'host',code:'T',room:null}`
  );
}
const S = (e) => run('(' + e + ')');
const fx = (q, f, e) => run(`doFx(${q},${JSON.stringify(f)},${JSON.stringify(e || {})})`);
const pa = (n) => run(`parse(CACHE[${JSON.stringify(n)}])`);

test('el intérprete entiende todas estas cartas (nada queda «sin interpretar»)', () => {
  for (const n of Object.keys(CARDS)) {
    if (/^(Swamp|Isla|Bicho|Vil|Mox|Bolt|Cmd)$/.test(n)) continue;
    const d = pa(n);
    assert.deepEqual(d.man, [], n + ' deja líneas sin interpretar: ' + d.man.join(' / '));
    const sinFx = (d.ab || []).filter((a) => (a.k === 'act' || a.k === 'pw') && !a.fx.length && !a.modes);
    assert.equal(sinFx.length, 0, n + ' tiene habilidades sin efecto');
    if (/Instant|Sorcery/.test(CARDS[n][0])) assert.ok(d.spell.length || d.spellModes, n + ' no tiene efecto de hechizo');
  }
});

test('Cabal Ritual: BBB, y BBBBB con 7 o más cartas en el cementerio', () => {
  assert.deepEqual(pa('Cabal Ritual').spell, ['manathr BBBBB BBB']);
  game({ gy: ['Isla', 'Isla'] });
  fx(0, 'manathr BBBBB BBB');
  assert.equal(S('S.P[0].mana.B'), 3);
  game({ gy: Array(7).fill('Isla') });
  fx(0, 'manathr BBBBB BBB');
  assert.equal(S('S.P[0].mana.B'), 5);
});

test('Ad Nauseam: revela, pierde vida igual al valor de maná y pregunta si repetir', () => {
  game({ lib: ['Isla', 'Bicho', 'Tainted Pact', 'Ad Nauseam'] }); /* la de arriba es la última */
  fx(0, 'ads');
  assert.deepEqual(S('S.P[0].hand'), ['Ad Nauseam']);
  assert.equal(S('S.P[0].life'), 35);
  assert.equal(S('S.ch.k'), 'rev');
  run('revGo(0,true)');
  assert.deepEqual(S('S.P[0].hand'), ['Ad Nauseam', 'Tainted Pact']);
  assert.equal(S('S.P[0].life'), 33);
  run('revGo(0,false)');
  assert.ok(!S('S.ch'));
  assert.equal(S('S.P[0].lib.length'), 2);
});

test('Ad Nauseam: puede matarte, y se detiene si no queda biblioteca', () => {
  game({ life: 4, lib: ['Isla', 'Ad Nauseam'] });
  fx(0, 'ads');
  assert.equal(S('S.P[0].dead'), true);
  assert.ok(!S('S.ch'));
  game({ lib: ['Isla'] });
  fx(0, 'ads');
  assert.ok(!S('S.ch'), 'tras la última carta no hay nada que repetir');
});

test('Tainted Pact: exilia hasta que elijas una carta, o hasta repetir un nombre', () => {
  game({ lib: ['Bicho', 'Isla', 'Vil'] });
  fx(0, 'pact');
  assert.equal(S('S.ch.k'), 'rev');
  run('revGo(0,false)');
  assert.deepEqual(S('S.P[0].ex'), ['Vil', 'Isla']);
  run('revGo(0,true)');
  assert.deepEqual(S('S.P[0].hand'), ['Isla']);
  assert.deepEqual(S('S.P[0].ex'), ['Vil']);
  assert.ok(!S('S.ch'));
  game({ lib: ['Bicho', 'Isla', 'Isla'] });
  fx(0, 'pact');
  run('revGo(0,false)');
  assert.ok(!S('S.ch'), 'dos Isla: termina sin dar nada');
  assert.deepEqual(S('S.P[0].hand'), []);
});

test('Demonic Consultation: elige un nombre, exilia seis y trae la carta', () => {
  const lib = ['Ad Nauseam', 'Isla', 'Isla', 'Isla', 'Isla', 'Isla', 'Isla', 'Vil', 'Bicho'].reverse().reverse();
  game({ lib: ['Vil', 'Isla', 'Isla', 'Isla', 'Isla', 'Isla', 'Isla', 'Bicho', 'Ad Nauseam'] });
  void lib;
  fx(0, 'consult');
  assert.equal(S('S.ch.k'), 'nm');
  assert.ok(S('S.ch.names').includes('Vil'));
  run("nameDone(0,'Vil')");
  assert.deepEqual(S('S.P[0].hand'), ['Vil']);
  assert.equal(S('S.P[0].ex.length'), 8, 'seis + las reveladas hasta encontrarla (y la carta de abajo queda)');
  assert.equal(S('S.P[0].lib.length'), 0);
  game({ lib: ['Vil', 'Isla', 'Isla', 'Isla', 'Isla', 'Isla', 'Isla', 'Bicho', 'Ad Nauseam'] });
  fx(0, 'consult');
  run('nameDone(0,null)');
  assert.equal(S('S.P[0].lib.length'), 0, 'un nombre que no está exilia toda la biblioteca');
  assert.deepEqual(S('S.P[0].hand'), []);
});

test('Duress: el rival revela su mano y descarta una carta que no sea criatura ni tierra', () => {
  game({}, { hand: ['Bicho', 'Isla', 'Bolt', 'Ad Nauseam'] }, { o1: 'o1' });
  fx(0, 'duress');
  assert.equal(S('S.ch.k'), 'look');
  assert.deepEqual(S('S.ch.ids'), [2, 3]);
  run('lookDone(0,0)'); /* Bicho no vale */
  assert.equal(S('S.ch.k'), 'look');
  run('lookDone(0,2)');
  assert.deepEqual(S('S.P[1].hand'), ['Bicho', 'Isla', 'Ad Nauseam']);
  assert.deepEqual(S('S.P[1].gy'), ['Bolt']);
  game({}, { hand: ['Bicho', 'Isla'] });
  fx(0, 'duress');
  assert.ok(!S('S.ch'), 'sin carta válida no hay elección');
});

test('Necropotence: omite el robo, descartar exilia, y «Pay 1 life» trae la carta al final del turno', () => {
  game({ lib: ['Isla', 'Bicho', 'Vil'], bf: ['Necropotence'], hand: ['Bolt'] });
  fx(0, 'necro', { id: 1 });
  assert.deepEqual(S('S.P[0].nec'), ['Vil']);
  run('discardN(0,1)');
  assert.deepEqual(S('S.P[0].gy'), [], 'el descarte se exilia');
  assert.deepEqual(S('S.P[0].ex'), ['Bolt']);
  run('S.ph=2;enter()');
  assert.equal(S('S.P[0].hand.length'), 0, 'sin robo de turno');
  run('S.ph=6;enter()');
  assert.deepEqual(S('S.P[0].hand'), ['Vil']);
  const ab = pa('Necropotence').ab[0];
  assert.equal(ab.life, 1);
  assert.deepEqual(ab.fx, ['necro']);
});

test('Force of Despair: solo destruye las criaturas que entraron este turno', () => {
  game({ bf: ['Bicho', 'Vil'] }, { bf: ['Vil'] });
  run('S.P[0].bf[1].et=1;S.P[1].bf[0].et=1;S.tk=1'); /* Bicho es antigua (et=0) */
  fx(0, 'wipeent creature');
  assert.deepEqual(S('S.P[0].bf.map(m=>m.c)'), ['Bicho']);
  assert.deepEqual(S('S.P[1].bf'), []);
});

test('Snuff Out: se lanza pagando 4 vida si controlas un Pantano', () => {
  game({ hand: ['Snuff Out'], bf: ['Swamp'] }, { bf: ['Bicho'] });
  run("playCard(0,0,0,0,null,{t:'b',q:1,id:101},null,null,null,'alt')");
  assert.equal(S('S.P[0].life'), 36);
  assert.deepEqual(S('S.P[1].bf'), [], 'se resuelve y destruye la criatura');
  game({ hand: ['Snuff Out'], bf: ['Isla'] }, { bf: ['Bicho'] });
  run("playCard(0,0,0,0,null,{t:'b',q:1,id:101},null,null,null,'alt')");
  assert.equal(S('S.P[1].bf.length'), 1, 'sin Pantano no se puede');
  assert.equal(S('S.P[0].life'), 40);
});

test('Force of Despair: exilia una carta negra de la mano si no es tu turno', () => {
  game({ hand: ['Force of Despair', 'Vil', 'Bicho'] }, { hand: [] }, { ap: 1 });
  run("playCard(0,0,0,0,null,null,null,null,null,'alt')");
  assert.deepEqual(S('S.P[0].ex'), ['Vil']);
  assert.deepEqual(S('S.P[0].hand'), ['Bicho']);
  assert.deepEqual(S('S.P[0].gy'), ['Force of Despair']);
  game({ hand: ['Force of Despair', 'Vil'] });
  run("playCard(0,0,0,0,null,null,null,null,null,'alt')");
  assert.deepEqual(S('S.P[0].hand'), ['Force of Despair', 'Vil'], 'en tu turno no se puede');
});

test('Baleful Mastery: coste alternativo {1}{B} y el rival roba', () => {
  game({ hand: ['Baleful Mastery'], mana: '{W:0,U:0,B:1,R:0,G:0,C:1}' }, { bf: ['Bicho'], lib: ['Isla', 'Isla'] });
  run("playCard(0,0,0,0,null,{t:'b',q:1,id:101},null,null,null,'alt')");
  assert.deepEqual(S('S.P[1].bf'), []);
  assert.equal(S('S.P[1].hand.length'), 1, 'el rival roba al pagarse el coste alternativo');
});

test('Vexing Bauble anula un hechizo lanzado sin gastar maná', () => {
  game({ hand: ['Snuff Out'], bf: ['Swamp', 'Vexing Bauble'] }, { bf: ['Bicho'] });
  run("playCard(0,0,0,0,null,{t:'b',q:1,id:101},null,null,null,'alt')");
  assert.equal(S('S.stack.length'), 0);
  assert.deepEqual(S('S.P[0].gy'), ['Snuff Out']);
  assert.equal(S('S.P[1].bf.length'), 1, 'la criatura sobrevive');
});

test('Toxic Deluge: se paga X vida y todas las criaturas reciben −X/−X', () => {
  game({ hand: ['Toxic Deluge'], mana: '{W:0,U:0,B:1,R:0,G:0,C:2}', bf: ['Bicho'] }, { bf: ['Vil'] });
  run('playCard(0,0,0,0,3)');
  assert.equal(S('S.P[0].life'), 37);
  assert.equal(S('S.P[0].bf.length + S.P[1].bf.length'), 0, '2/2 con −3/−3 mueren');
  game({ hand: ['Toxic Deluge'], life: 5, mana: '{W:0,U:0,B:1,R:0,G:0,C:2}' });
  run('playCard(0,0,0,0,99)');
  assert.equal(S('S.P[0].life'), 1, 'no puedes pagar más vida de la que tienes (te quedas en 1)');
});

test('Culling the Weak: coste adicional de sacrificio y maná BBBB', () => {
  game({ hand: ['Culling the Weak'], mana: '{W:0,U:0,B:1,R:0,G:0,C:0}', bf: ['Bicho'] });
  run('playCard(0,0,0,0,null,null,null,null,[1])');
  assert.equal(S('S.P[0].mana.B'), 4);
  assert.deepEqual(S('S.P[0].bf'), []);
});

test('Mana Vault no se endereza en tu paso de enderezar y hace 1 de daño en el robo si está girada', () => {
  game({ bf: ['Mana Vault'], tapped: [0], lib: ['Isla', 'Isla'] });
  run('S.ph=0;enter()');
  assert.equal(S('S.P[0].bf[0].tap'), true);
  run('S.ph=2;enter();resolveTop(1)');
  assert.equal(S('S.P[0].life'), 39);
  game({ bf: ['Mana Vault'], lib: ['Isla', 'Isla'] });
  run('S.ph=2;enter()');
  assert.equal(S('S.P[0].life'), 40, 'enderezada: no hace daño');
});

test('Mesmeric Orb: cada permanente que se endereza muele una carta a su controlador', () => {
  game({ bf: ['Mesmeric Orb', 'Mox'], tapped: [1], lib: ['Isla', 'Isla', 'Isla'] }, { lib: ['Isla', 'Isla'] });
  run('S.ph=0;enter();while(S.stack.length)resolveTop(1)');
  assert.equal(S('S.P[0].lib.length'), 2);
  assert.equal(S('S.P[0].gy.length'), 1);
});

test('Grinding Station se endereza cuando entra un artefacto', () => {
  game({ bf: ['Grinding Station'], tapped: [0] });
  run("S.P[0].bf.push({id:50,c:'Mox',tap:false,tc:1,x:0,y:0,ct:{},et:1});emit({type:'etb',p:0,c:'Mox',id:50});while(S.stack.length)resolveTop(1)");
  assert.equal(S('S.P[0].bf[0].tap'), false);
  game({ bf: ['Grinding Station'], tapped: [0] });
  run("S.P[0].bf.push({id:50,c:'Bicho',tap:false,tc:1,x:0,y:0,ct:{},et:1});emit({type:'etb',p:0,c:'Bicho',id:50});while(S.stack.length)resolveTop(1)");
  assert.equal(S('S.P[0].bf[0].tap'), true, 'una criatura no artefacto no la endereza');
});

test('Tezzeret: cada artefacto tuyo que entra le pone un contador de lealtad (a él, no al artefacto)', () => {
  game({ bf: ['Tezzeret, Cruel Captain', 'Mox'] });
  run('S.P[0].bf[0].ct={loy:3}');
  run("emit({type:'etb',p:0,c:'Mox',id:2});while(S.stack.length)resolveTop(1)");
  assert.equal(S('S.P[0].bf[0].ct.loy'), 4);
  assert.equal(S('JSON.stringify(S.P[0].bf[1].ct)'), '{}');
  game({ bf: ['Tezzeret, Cruel Captain'] }, { bf: ['Mox'] });
  run('S.P[0].bf[0].ct={loy:3}');
  run("emit({type:'etb',p:1,c:'Mox',id:101});while(S.stack.length)resolveTop(1)");
  assert.equal(S('S.P[0].bf[0].ct.loy'), 3, 'un artefacto rival no cuenta');
});

test('Tezzeret 0: endereza el artefacto y, si es criatura, le pone un contador +1/+1', () => {
  game({ bf: ['Tezzeret, Cruel Captain', 'Phyrexian Devourer'], tapped: [1] });
  run('S.P[0].bf[0].ct={loy:3}');
  assert.deepEqual(pa('Tezzeret, Cruel Captain').ab[0].fx, ['untapcnt']);
  fx(0, 'untapcnt', { id: 1 });
  assert.equal(S('S.P[0].bf[1].tap'), false);
  assert.equal(S('S.P[0].bf[1].ct["+1/+1"]'), 1);
  assert.equal(S('S.P[0].bf[0].ct["+1/+1"]'), undefined, 'no se pone en Tezzeret');
});

test('Phyrexian Devourer: exilia la carta de arriba (coste) y gana contadores = su valor de maná; con fuerza 7 se sacrifica', () => {
  game({ bf: ['Phyrexian Devourer'], lib: ['Isla', 'Ad Nauseam'] });
  run('useAb(0,1,0)');
  run('while(S.stack.length)resolveTop(1)');
  assert.equal(S('S.P[0].bf[0].ct["+1/+1"]'), 5);
  assert.deepEqual(S('S.P[0].ex'), ['Ad Nauseam']);
  run('S.pr=null;useAb(0,1,0,null,1)');
  run('while(S.stack.length)resolveTop(1)');
  assert.equal(S('S.P[0].bf.length'), 1, 'con 1+5+0 = 6 de fuerza sigue en juego');
  run('ctr(S.P[0].bf[0],"+1/+1",1);chk()');
  assert.equal(S('S.P[0].bf.length'), 0, 'fuerza 7: se sacrifica');
  assert.deepEqual(S('S.P[0].gy'), ['Phyrexian Devourer']);
});

test("Sensei's Divining Top: mirar y reordenar tres, y robar poniéndose encima de la biblioteca", () => {
  game({ bf: ["Sensei's Divining Top"], lib: ['Isla', 'Vil', 'Bicho', 'Bolt'] });
  fx(0, 'topn 3', { id: 1 });
  assert.equal(S('S.ch.all'), 1);
  assert.deepEqual(S('S.ch.cs'), ['Bolt', 'Bicho', 'Vil']);
  run('scryDone(0,[2,0,1])');
  assert.deepEqual(S('S.P[0].lib.slice(-3).reverse()'), ['Vil', 'Bolt', 'Bicho']);
  assert.equal(S('S.P[0].lib.length'), 4);
  game({ bf: ["Sensei's Divining Top"], lib: ['Isla', 'Vil'] });
  fx(0, 'draw 1');
  fx(0, 'selftop', { id: 1 });
  assert.deepEqual(S('S.P[0].hand'), ['Vil']);
  assert.deepEqual(S('S.P[0].bf'), []);
  assert.equal(S('S.P[0].lib[S.P[0].lib.length-1]'), "Sensei's Divining Top");
});

test('Metalworker: añade {C}{C} por cada artefacto revelado de la mano', () => {
  game({ bf: ['Metalworker'], hand: ['Mox', 'Bicho', 'Mox', 'Vexing Bauble'] });
  fx(0, 'manaart 2');
  assert.equal(S('S.P[0].mana.C'), 6);
});

test('Argivian Avenger: {1} → −1/−1 y a elegir Volar, Vigilancia, Toque mortal o Prisa', () => {
  const a = pa('Argivian Avenger').ab[0];
  assert.equal(a.modes.opts.length, 4);
  assert.equal(a.modes.min, 1);
  assert.equal(a.modes.max, 1);
  game({ bf: ['Argivian Avenger'], mana: '{W:0,U:0,B:0,R:0,G:0,C:1}' });
  run('useAb(0,1,0,null,0,null,null,[2])'); /* toque mortal */
  run('while(S.stack.length)resolveTop(1)');
  assert.equal(S('hasKw(0,S.P[0].bf[0],"deathtouch")'), true);
  assert.equal(S('hasKw(0,S.P[0].bf[0],"flying")'), false);
});

test("Manifold Key: endereza otro artefacto, y una criatura no puede ser bloqueada", () => {
  game({ bf: ['Manifold Key', 'Mox', 'Bicho'], tapped: [1], mana: '{W:0,U:0,B:0,R:0,G:0,C:4}' });
  run("useAb(0,1,0,null,0,null,{t:'b',q:0,id:2});while(S.stack.length)resolveTop(1)");
  assert.equal(S('S.P[0].bf[1].tap'), false);
  run('S.P[0].bf[0].tap=false');
  run("S.pr=null;useAb(0,1,1,null,0,null,{t:'b',q:0,id:3});while(S.stack.length)resolveTop(1)");
  assert.equal(S('hasKw(0,S.P[0].bf[2],"unblockable")'), true);
});

test('Staff of Domination: {4},{T} gira una criatura objetivo', () => {
  game({ bf: ['Staff of Domination'], mana: '{W:0,U:0,B:0,R:0,G:0,C:4}' }, { bf: ['Bicho'] });
  run("useAb(0,1,3,null,0,null,{t:'b',q:1,id:101});while(S.stack.length)resolveTop(1)");
  assert.equal(S('S.P[1].bf[0].tap'), true);
});

test('Scheming Symmetry: tú y el rival buscan una carta y la ponen encima', () => {
  game({ lib: ['Isla', 'Bolt', 'Vil'] }, { lib: ['Isla', 'Bicho'] });
  fx(0, 'symm');
  assert.equal(S('S.ch.q'), 0);
  run('chooseTut(0,1)');
  assert.equal(S('S.P[0].lib[S.P[0].lib.length-1]'), 'Bolt');
  assert.equal(S('S.P[1].lib.length'), 2);
  assert.equal(S('S.P[1].lib[S.P[1].lib.length-1]'), 'Isla', 'el rival (Dummy) busca solo');
});

test("Praetor's Grasp: la carta se exilia boca abajo y se puede jugar desde el exilio", () => {
  game({ hand: [], mana: '{W:0,U:0,B:0,R:0,G:0,C:5}' }, { lib: ['Isla', 'Bolt', 'Vil'] }, { o1: 'o1' });
  fx(0, 'grasp');
  assert.equal(S('S.ch.lq'), 1);
  run('chooseTut(0,1)');
  assert.deepEqual(S('S.P[0].hand'), [], 'no va a la mano');
  assert.deepEqual(S('S.P[0].ex'), ['Bolt']);
  assert.equal(S('S.P[1].lib.length'), 2);
  assert.ok(!S('S.ch'));
  assert.equal(run("xgHas(0,'Bolt')"), true);
  assert.equal(run("xgHas(1,'Bolt')"), false, 'el permiso es de quien la buscó');
});

test("Praetor's Grasp: se lanza desde el exilio y el permiso se gasta", () => {
  game({ mana: '{W:0,U:0,B:1,R:0,G:0,C:1}' }, { lib: ['Isla', 'Vil'] }, { o1: 'o1' });
  fx(0, 'grasp');
  run('chooseTut(0,1)');
  run("playCard(0,0,0,0,null,null,null,null,null,'exp')");
  assert.deepEqual(S('S.P[0].ex'), [], 'sale del exilio al lanzarla');
  assert.deepEqual(S('S.P[0].bf.map((m) => m.c)'), ['Vil'], 'se lanza y resuelve');
  assert.equal(run("xgHas(0,'Vil')"), false);
});

test('jugar desde el exilio sin permiso se rechaza', () => {
  game({ mana: '{W:0,U:0,B:0,R:0,G:0,C:5}' });
  run("S.P[0].ex.push('Vil')");
  run("playCard(0,0,0,0,null,null,null,null,null,'exp')");
  assert.deepEqual(S('S.P[0].ex'), ['Vil']);
  assert.equal(S('S.stack.length'), 0);
});

test("Praetor's Grasp: una tierra exiliada se juega como tu tierra del turno", () => {
  game({}, { lib: ['Swamp', 'Vil'] }, { o1: 'o1' });
  fx(0, 'grasp');
  run('chooseTut(0,0)');
  run("playCard(0,0,0,0,null,null,null,null,null,'exp')");
  assert.equal(S('S.P[0].bf.length'), 1);
  assert.equal(S('S.P[0].land'), 1);
});

test('Force of Despair: puedes elegir qué carta negra exiliar', () => {
  game({ hand: ['Force of Despair', 'Vil', 'Vil', 'Bicho'] }, { hand: [] }, { ap: 1 });
  assert.deepEqual(run('exbList(0,0)'), [1, 2]);
  run("playCard(0,0,0,0,null,null,null,null,null,'alt',[2])");
  assert.deepEqual(S('S.P[0].ex'), ['Vil']);
  assert.deepEqual(S('S.P[0].hand'), ['Vil', 'Bicho']);
});

test('Scheming Symmetry con tres jugadores: eliges tú a los dos objetivo', () => {
  game({ lib: ['Isla', 'Bolt'] }, { lib: ['Isla', 'Bicho'] });
  run("S.P.push({n:'J2',owner:'dummy',life:40,lib:['Isla','Vil'],hand:[],bf:[],gy:[],ex:[],cns:['Cmd'],cz:[],ct:{},cd:[{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:3,land:0});S.N=3");
  fx(0, 'symm');
  assert.equal(S('S.ch.k'), 'pl2');
  run('symmPick(0,1,1)');
  assert.equal(S('S.ch.k'), 'pl2', 'dos objetivos distintos');
  run('symmPick(0,1,2)');
  assert.ok(!S('S.ch'), 'el jugador 0 no es objetivo, así que no busca');
  assert.equal(S('S.P[1].lib[S.P[1].lib.length-1]'), 'Isla', 'los Dummy buscan solos');
  assert.equal(S('S.P[2].lib.length'), 2);
});

/* ===== 0.8.8 ===== */
test('Mirage Mirror: se convierte en copia de un objetivo hasta el final del turno', () => {
  game({ bf: ['Mirage Mirror', 'Phyrexian Devourer'], mana: '{W:0,U:0,B:0,R:0,G:0,C:2}' });
  run("useAb(0,1,0,null,0,null,{t:'b',q:0,id:2});while(S.stack.length)resolveTop(1)");
  assert.equal(S('S.P[0].bf[0].c'), 'Phyrexian Devourer');
  assert.equal(S('S.P[0].bf[0].mm.c'), 'Mirage Mirror');
  assert.ok(/Creature/.test(S('info(S.P[0].bf[0].c).t')));
  run('S.pr=null;S.ph=6;S.ap=0;nextPhase()');
  assert.equal(S('S.P[0].bf[0].c'), 'Mirage Mirror', 'al acabar el turno vuelve a ser el espejo');
});

test('Mirage Mirror: si muere como copia, va al cementerio como Mirage Mirror', () => {
  game({ bf: ['Mirage Mirror', 'Bicho'], mana: '{W:0,U:0,B:0,R:0,G:0,C:2}' });
  run("useAb(0,1,0,null,0,null,{t:'b',q:0,id:2});while(S.stack.length)resolveTop(1)");
  run('leaveBf(0,1,"gy")');
  assert.deepEqual(S('S.P[0].gy'), ['Mirage Mirror']);
});

test('Emblema de Tezzeret (−7): al empezar el combate convierte un artefacto en Robot con tres contadores', () => {
  game({ bf: ['Tezzeret, Cruel Captain', 'Mox'] });
  const i = run("parse(CACHE['Tezzeret, Cruel Captain']).ab.findIndex((a)=>a.d===-7)");
  assert.ok(i >= 0);
  run('S.P[0].bf[0].ct.loy=7');
  run(`useAb(0,1,${i});while(S.stack.length)resolveTop(1)`);
  assert.equal(S('S.P[0].em.length'), 1, 'obtienes el emblema');
  assert.equal(S('S.P[0].bf.length'), 1, 'Tezzeret se va con 0 de lealtad y queda el Mox');
  run("emit({type:'combat',p:0});while(S.stack.length)resolveTop(1)");
  const mox = S('S.P[0].bf.find((m)=>/Mox/.test(m.c))');
  assert.ok(/Creature/.test(S(`info(${JSON.stringify(mox.c)}).t`)), 'el Mox es criatura');
  assert.equal(mox.ct['+1/+1'], 3);
  run("emit({type:'combat',p:1});while(S.stack.length)resolveTop(1)");
  assert.equal(S('S.P[0].bf.find((m)=>/Mox/.test(m.c)).ct["+1/+1"]'), 3, 'solo en tu turno');
  run("emit({type:'combat',p:0});while(S.stack.length)resolveTop(1)");
  assert.equal(S('S.P[0].bf.find((m)=>/Mox/.test(m.c)).ct["+1/+1"]'), 6, 'y cada combate vuelve a ponerlos');
});

test('Deadpool: el parser entiende pérdida de vida, robo de los demás y el intercambio', () => {
  const d = pa('Deadpool, Trading Card');
  assert.deepEqual(d.man, []);
  assert.equal(d.kw.tx, true);
  assert.deepEqual(d.tr[0], { on: 'upkeep', mine: 1, fx: ['loseme 3'] });
  assert.deepEqual(d.ab[0].fx, ['drawoth 1']);
});

test('Deadpool: se lanza, intercambia el cuadro de texto y cada uno hace lo del otro', () => {
  game({ hand: ['Deadpool, Trading Card'], bf: ['Charmer'], mana: '{W:0,U:0,B:1,R:1,G:0,C:2}' });
  run("playCard(0,0,0,0)");
  assert.equal(S('S.ch.kind'), 'tx');
  assert.equal(S('S.ch.cs.length'), 1);
  run('cloneChoose(0,1)');
  assert.ok(!S('S.ch'));
  const dp = S('S.P[0].bf.find((m)=>/^Deadpool/.test(m.c)).c'),
    ch = S('S.P[0].bf.find((m)=>/^Charmer/.test(m.c)).c');
  assert.equal(S(`real(${JSON.stringify(dp)})`), 'Deadpool, Trading Card');
  assert.equal(S(`info(${JSON.stringify(dp)}).tr[0].on`), 'etb', 'Deadpool ahora tiene el texto de Charmer');
  assert.equal(S(`info(${JSON.stringify(ch)}).tr[0].on`), 'upkeep', 'Charmer pierde 3 de vida en tu mantenimiento');
  assert.equal(S(`info(${JSON.stringify(ch)}).ab[0].fx[0]`), 'drawoth 1');
  assert.equal(S(`info(${JSON.stringify(ch)}).t`), 'Creature — Cleric', 'el tipo no cambia');
  run("emit({type:'upkeep',p:0});while(S.stack.length)resolveTop(1)");
  assert.equal(S('S.P[0].life'), 37);
});

test('Deadpool: puedes no intercambiar y la sacrificada vuelve al cementerio con su nombre real', () => {
  game({ hand: ['Deadpool, Trading Card'], bf: ['Charmer'], mana: '{W:0,U:0,B:1,R:1,G:0,C:2}' });
  run("playCard(0,0,0,0)");
  run('cloneChoose(0,-1)');
  assert.equal(S('S.P[0].bf.some((m)=>m.c==="Deadpool, Trading Card")'), true);
  assert.equal(S('S.P[0].bf.find((m)=>m.c==="Charmer").c'), 'Charmer');
  run("emit({type:'upkeep',p:0});while(S.stack.length)resolveTop(1)");
  assert.equal(S('S.P[0].life'), 38, '+1 por Charmer al entrar Deadpool, −3 en el mantenimiento');
});

test('Deadpool: «Each other player draws a card» no roba a quien lo activa', () => {
  game({ bf: ['Deadpool, Trading Card'], mana: '{W:0,U:0,B:0,R:0,G:0,C:3}', lib: ['Isla', 'Isla'] }, { lib: ['Isla', 'Isla'] });
  run("useAb(0,1,0);while(S.stack.length)resolveTop(1)");
  assert.equal(S('S.P[0].hand.length'), 0);
  assert.equal(S('S.P[1].hand.length'), 1);
  assert.deepEqual(S('S.P[0].gy'), ['Deadpool, Trading Card']);
});

test('Deadpool contra el Dummy: intercambia solo con la criatura más cara', () => {
  game({ bf: [] }, { bf: ['Charmer', 'Bicho'] });
  run("S.P[0].owner='dummy';S.P[0].hand=['Deadpool, Trading Card'];S.P[0].mana={W:0,U:0,B:1,R:1,G:0,C:2}");
  run('playCard(0,0,0,0)');
  assert.ok(!S('S.ch'));
  assert.ok(S('S.P[0].bf.some((m)=>/texto de/.test(m.c))'));
});

test('Annihilator: el defensor sacrifica N permanentes (elige él)', () => {
  game({ bf: ['Eldrazi'] }, { bf: ['Mox', 'Bicho', 'Isla'] }, { o1: 'o1' });
  run('S.ph=4;attack(0,1)');
  run('while(S.stack.length)resolveTop(1)');
  assert.equal(S('S.ch.k'), 'pick');
  assert.equal(S('S.ch.kind'), 'annih');
  assert.equal(S('S.ch.q'), 1);
  run('pickDone(1,102)');
  assert.equal(S('S.ch.left'), 1);
  run('pickDone(1,103)');
  assert.ok(!S('S.ch'));
  assert.equal(S('S.P[1].bf.length'), 1);
  assert.equal(S('S.P[1].gy.length'), 2);
});

test('Annihilator: el Dummy sacrifica lo más barato y con pocos permanentes sacrifica todos', () => {
  game({ bf: ['Eldrazi'] }, { bf: ['Mox', 'Bicho', 'Isla'] });
  run('S.ph=4;attack(0,1)');
  run('while(S.stack.length)resolveTop(1)');
  assert.equal(S('S.P[1].bf.length'), 1);
  game({ bf: ['Eldrazi'] }, { bf: ['Mox'] }, { o1: 'o1' });
  run('S.ph=4;attack(0,1)');
  run('while(S.stack.length)resolveTop(1)');
  assert.equal(S('S.P[1].bf.length'), 0);
  assert.ok(!S('S.ch'));
});

test('Mirage Mirror copia un Aura sin objeto: va al cementerio como Mirage Mirror', () => {
  game({ bf: ['Mirage Mirror', 'Pacifism'], mana: '{W:0,U:0,B:0,R:0,G:0,C:2}' });
  run("useAb(0,1,0,null,0,null,{t:'b',q:0,id:2});while(S.stack.length)resolveTop(1)");
  assert.deepEqual(S('S.P[0].gy'), ['Mirage Mirror']);
  assert.equal(S('S.P[0].bf.length'), 1);
});

test('Mirage Mirror copia una leyenda que controlas: eliges cuál conservas', () => {
  game({ bf: ['Mirage Mirror', 'Deadpool, Trading Card'], mana: '{W:0,U:0,B:0,R:0,G:0,C:2}' });
  run("useAb(0,1,0,null,0,null,{t:'b',q:0,id:2});while(S.stack.length)resolveTop(1)");
  assert.equal(S('S.ch.k'), 'legend');
  run('legendPick(0,2)');
  assert.deepEqual(S('S.P[0].gy'), ['Mirage Mirror']);
  assert.equal(S('S.P[0].bf.length'), 1);
});

test('Emblema de Tezzeret: eliges el artefacto cuando hay varios', () => {
  game({ bf: ['Tezzeret, Cruel Captain', 'Mox', 'Mirage Mirror'] });
  const i = run("parse(CACHE['Tezzeret, Cruel Captain']).ab.findIndex((a)=>a.d===-7)");
  run('S.P[0].bf[0].ct.loy=7');
  run(`useAb(0,1,${i});while(S.stack.length)resolveTop(1)`);
  run("emit({type:'combat',p:0});while(S.stack.length)resolveTop(1)");
  assert.equal(S('S.ch.kind'), 'robot');
  const mm = S("S.P[0].bf.find((m)=>m.c==='Mirage Mirror').id");
  run(`pickDone(0,${mm})`);
  assert.ok(!S('S.ch'));
  assert.ok(/Robot/.test(S("S.P[0].bf.find((m)=>/^Mirage/.test(m.c)).c")));
  assert.equal(S("S.P[0].bf.find((m)=>/^Mirage/.test(m.c)).ct['+1/+1']"), 3);
});

test('Mirage Mirror como Aura: eliges qué encanta, y al acabar el turno deja de encantar', () => {
  game({ bf: ['Mirage Mirror', 'Pacifism', 'Bicho', 'Bicho'], mana: '{W:0,U:0,B:0,R:0,G:0,C:2}' });
  run("useAb(0,1,0,null,0,null,{t:'b',q:0,id:2});while(S.stack.length)resolveTop(1)");
  assert.equal(S('S.ch.kind'), 'aura');
  assert.equal(S('S.ch.cs.length'), 2, 'solo criaturas (Enchant creature), no a sí mismo');
  run('cloneChoose(0,4)');
  assert.ok(!S('S.ch'));
  assert.equal(S('S.P[0].bf[0].att'), 4);
  run('S.pr=null;S.ph=6;S.ap=0;nextPhase()');
  assert.equal(S('S.P[0].bf[0].c'), 'Mirage Mirror');
  assert.equal(S('S.P[0].bf[0].att'), undefined);
});

test('Mirage Mirror como Aura: si lo encantado se va, va al cementerio como Mirage Mirror', () => {
  game({ bf: ['Mirage Mirror', 'Pacifism', 'Bicho'], mana: '{W:0,U:0,B:0,R:0,G:0,C:2}' });
  run("useAb(0,1,0,null,0,null,{t:'b',q:0,id:2});while(S.stack.length)resolveTop(1)");
  assert.equal(S('S.P[0].bf[0].att'), 3, 'un solo objeto legal: se pega solo');
  run('leaveBf(0,3,"gy")');
  assert.ok(S('S.P[0].gy.includes("Mirage Mirror")'));
});

test('Annihilator contra un planeswalker: sacrifica el controlador del planeswalker', () => {
  game({ bf: ['Eldrazi'] }, { bf: ['Tezzeret, Cruel Captain', 'Mox', 'Bicho'] }, { o1: 'o1' });
  run('S.ph=4;S.tpw={q:1,id:101};attack(0,1)');
  run('while(S.stack.length)resolveTop(1)');
  assert.equal(S('S.ch.kind'), 'annih');
  assert.equal(S('S.ch.q'), 1);
});
