/* Sacrificios con recompensa, efectos que cuestan maná (robar, enderezar, adivinar…) y todo lo que pasa
   desde el cementerio (reanimar, recuperar, retrospectiva, unearth, disparadores). Motor en Node. */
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

card('Isla', 'Basic Land — Island', '{T}: Add {U}.');
card('Goblin', 'Creature — Goblin', '', { cost: 1 });
card('Oso', 'Creature — Bear', '', { cost: 2 });
card('Sol', 'Artifact', '{T}: Add {C}{C}.', { cost: 1 });

/* ---------- sacrificio: ahora sí hay recompensa ---------- */
test('«Sacrifice a creature: Scry 2» abre la elección de adivinar y respeta el orden', () => {
  card('Viscera', 'Creature — Vampire', 'Sacrifice a creature: Scry 2.');
  game({ bf: ['Viscera', 'Goblin'], lib: ['Z', 'B', 'A'] });
  run('useAb(0,100,0,null,0,[101],null,null)');
  settle();
  assert.equal(S('P[0].gy.length'), 1, 'pagó el sacrificio');
  assert.equal(S('ch.k'), 'scry');
  assert.deepEqual(S('ch.cs'), ['A', 'B']);
  run('scryDone(0,[1])'); // solo B arriba, A al fondo
  assert.equal(S('ch'), null);
  assert.equal(S('P[0].lib[S.P[0].lib.length-1]'), 'B');
  assert.equal(S('P[0].lib[0]'), 'A');
  /* inspeccionar: lo descartado va al cementerio */
  card('Inspector', 'Creature', 'Sacrifice a creature: Surveil 1.');
  game({ bf: ['Inspector', 'Goblin'], lib: ['Z', 'A'] });
  run('useAb(0,100,0,null,0,[101],null,null)');
  settle();
  run('scryDone(0,[])');
  assert.ok(S('P[0].gy.includes("A")'));
  assert.equal(S('P[0].lib.length'), 1);
});

test('«Sacrifice a creature: counter on target creature» (Ghave) pone el contador en el objetivo', () => {
  card('Ghave', 'Creature', '{1}, Sacrifice a creature: Put a +1/+1 counter on target creature.');
  game({ bf: ['Ghave', 'Goblin', 'Oso'] });
  mana({ C: 1 });
  run('useAb(0,100,0,null,0,[101],{t:"b",q:0,id:102},null)');
  settle();
  assert.equal(S('P[0].bf.find(m=>m.id===102).ct["+1/+1"]'), 1);
  assert.equal(S('P[0].bf.find(m=>m.id===100).ct && S.P[0].bf.find(m=>m.id===100).ct["+1/+1"]') || 0, 0);
});

test('una criatura puede sacrificarse a sí misma si el texto dice «a creature» (no «another»)', () => {
  card('Feeder', 'Creature', 'Sacrifice a creature: You gain 2 life.');
  game({ bf: ['Feeder'] });
  run('useAb(0,100,0,null,0,[100],null,null)');
  settle();
  assert.equal(S('P[0].life'), 42);
  card('Otro', 'Creature', 'Sacrifice another creature: You gain 2 life.');
  game({ bf: ['Otro'] });
  run('useAb(0,100,0,null,0,[100],null,null)');
  assert.match(S('err.m'), /Elige qué pagar/);
});

test('«Sacrifice a nontoken artifact» (Thopter Foundry): sirve un artefacto y da ficha y vida', () => {
  card('Foundry', 'Artifact', '{1}, Sacrifice a nontoken artifact: Create a 1/1 colorless Thopter artifact creature token with flying. You gain 1 life.');
  game({ bf: ['Foundry', 'Sol'] });
  mana({ C: 1 });
  run('useAb(0,100,0,null,0,[101],null,null)');
  settle();
  assert.equal(S('P[0].life'), 41);
  assert.ok(S('P[0].bf.some(m=>/Thopter/.test(m.c))'));
  assert.ok(S('P[0].gy.includes("Sol")'));
});

test('maná con coste de sacrificio (Ashnod’s Altar, Phyrexian Altar): la reserva sube al instante', () => {
  card('Altar', 'Artifact', 'Sacrifice a creature: Add {C}{C}.');
  card('Altar2', 'Artifact', 'Sacrifice a creature: Add one mana of any color.');
  game({ bf: ['Altar', 'Goblin'] });
  run('useAb(0,100,0,null,0,[101],null,null)');
  assert.equal(S('P[0].mana.C'), 2);
  assert.equal(S('stack.length'), 0, 'las habilidades de maná no usan la pila');
  game({ bf: ['Altar2', 'Goblin'] });
  run('useAb(0,100,0,null,0,[101],null,null)');
  assert.equal(Object.values(S('P[0].mana')).reduce((a, b) => a + b, 0), 1);
});

test('hechizo con coste adicional «sacrifice an artifact or creature»: se paga y luego da el efecto', () => {
  card('Plunder', 'Sorcery', 'As an additional cost to cast this spell, sacrifice an artifact or creature.\nDraw two cards.', { mc: '{1}{B}', cost: 2 });
  game({ hand: ['Plunder'], bf: ['Goblin'] });
  mana({ B: 1, C: 1 });
  run('playCard(0,0,0,0,undefined,null,null,null,[])');
  assert.match(S('err.m'), /coste adicional/);
  assert.equal(S('P[0].bf.length'), 1, 'sin pagar el coste no se lanza');
  run('playCard(0,0,0,0,undefined,null,null,null,[100])');
  settle();
  assert.equal(S('P[0].bf.length'), 0);
  assert.equal(S('P[0].hand.length'), 2, 'robó 2');
});

test('coste adicional «discard a card»: descarta otra carta de la mano, no la lanzada', () => {
  card('Thrill', 'Instant', 'As an additional cost to cast this spell, discard a card.\nDraw two cards.', { mc: '{U}', cost: 1 });
  game({ hand: ['Goblin', 'Thrill'] });
  mana({ U: 1 });
  run('playCard(0,1,0,0,undefined,null,null,null,[0])');
  settle();
  assert.ok(S('P[0].gy.includes("Goblin")'));
  assert.ok(S('P[0].gy.includes("Thrill")'));
  assert.equal(S('P[0].hand.length'), 2);
});

/* ---------- efectos que cuestan maná: la recompensa llega ---------- */
test('robar, enderezar y adivinar tras pagar maná', () => {
  card('Draw3', 'Artifact', '{2}, {T}: Target player draws a card.');
  card('Staff', 'Artifact', '{3}, {T}: Untap target creature.');
  card('Loot', 'Artifact', '{1}: Draw a card, then discard a card.');
  card('Todo', 'Artifact', '{2}: Untap all creatures you control.');
  game({ bf: ['Draw3'] });
  mana({ C: 2 });
  run('useAb(0,100,0,null,0,null,{t:"p",q:0},null)');
  settle();
  assert.equal(S('P[0].hand.length'), 1);
  game({ bf: ['Staff', 'Goblin'] });
  run('S.P[0].bf[1].tap=true');
  mana({ C: 3 });
  run('useAb(0,100,0,null,0,null,{t:"b",q:0,id:101},null)');
  settle();
  assert.equal(S('P[0].bf[1].tap'), false);
  game({ bf: ['Loot'], hand: ['Goblin'] });
  mana({ C: 1 });
  run('useAb(0,100,0,null,0,null,null,null)');
  settle();
  run("if (S.ch && S.ch.k === 'pick') pickDone(0, 0)"); /* el jugador elige qué descarta */
  settle();
  assert.equal(S('P[0].hand.length'), 1, 'robó 1 y descartó 1');
  assert.equal(S('P[0].gy.length'), 1);
  game({ bf: ['Todo', 'Goblin', 'Oso'] });
  run('S.P[0].bf[1].tap=true;S.P[0].bf[2].tap=true');
  mana({ C: 2 });
  run('useAb(0,100,0,null,0,null,null,null)');
  settle();
  assert.equal(S('P[0].bf.filter(m=>m.tap).length'), 0);
});

test('parser: untap, scry, surveil, draws y loot', () => {
  const sp = (o) => P('Hechizo', 'Sorcery', o).spell;
  assert.deepEqual(sp('Untap all lands you control.'), ['untapall land']);
  assert.deepEqual(sp('Scry 2.'), ['scry 2']);
  assert.deepEqual(sp('Surveil 1.'), ['surveil 1']);
  assert.deepEqual(sp('Target player draws two cards.'), ['drawt 2']);
  assert.deepEqual(sp('Draw a card, then discard a card.'), ['draw 1', 'discself 1']);
  assert.deepEqual(sp('Discard a card, then draw a card.'), ['discself 1', 'draw 1']);
});

/* ---------- cementerio ---------- */
test('reanimar: «Put target creature card from a graveyard onto the battlefield» y pierde vida por su valor', () => {
  card('Reanimate', 'Sorcery', "Put target creature card from a graveyard onto the battlefield under your control. You lose life equal to its mana value.", { mc: '{B}', cost: 1 });
  card('Titan', 'Creature — Giant', '', { cost: 6 });
  game({ hand: ['Reanimate'], gy1: ['Titan', 'Sol'] });
  mana({ B: 1 });
  run('playCard(0,0,0,0)');
  settle();
  assert.equal(S('ch.z'), 'gya');
  assert.deepEqual(S('ch').dst, ['bf']);
  const cs = run('tutC(S.ch)');
  assert.deepEqual(cs.map((x) => x[0]), ['Titan'], 'solo criaturas');
  run(`chooseTut(0,${cs[0][1]})`);
  assert.equal(S('ch'), null);
  assert.ok(S('P[0].bf.some(m=>m.c==="Titan")'), 'entra bajo tu control');
  assert.equal(S('P[1].gy.includes("Titan")'), false);
  assert.equal(S('P[0].life'), 34);
});

test('recuperar a la mano: Eternal Witness y Regrowth; «no elegir nada» cierra sin barajar', () => {
  card('Witness', 'Creature — Human', 'When ~ enters the battlefield, you may return target card from your graveyard to your hand.');
  game({ gy: ['Goblin', 'Sol'], hand: ['Witness'] });
  run('S.P[0].hand=[];addBf(0,"Witness");emit({type:"etb",p:0,c:"Witness",id:S.P[0].bf[0].id})');
  run('run()');
  assert.equal(S('ch.z'), 'gy');
  run(`chooseTut(0,${run('tutC(S.ch)[0][1]')})`);
  assert.equal(S('P[0].hand.length'), 1);
  assert.equal(S('P[0].gy.length'), 1);
  assert.equal(S('ch'), null);
});

test('reanimar en masa: Rally the Ancestors usa la X pagada', () => {
  card('Rally', 'Instant', 'Return each creature card with mana value X or less from your graveyard to the battlefield. Exile ~.', { mc: '{X}{W}{W}', cost: 2 });
  card('Grande', 'Creature', '', { cost: 5 });
  game({ hand: ['Rally'], gy: ['Goblin', 'Oso', 'Grande', 'Sol'] });
  mana({ W: 2, C: 2 });
  run('playCard(0,0,0,0,2)');
  settle();
  assert.deepEqual(S('P[0].bf.map(m=>m.c).sort()'), ['Goblin', 'Oso']);
  assert.ok(S('P[0].gy.includes("Grande")'));
});

test('Sun Titan: dispara al entrar y al atacar y reanima un permanente de valor ≤ 3', () => {
  const t = P('Sun Titan', 'Creature', 'Whenever Sun Titan enters the battlefield or attacks, you may return target permanent card with mana value 3 or less from your graveyard to the battlefield.').tr;
  assert.deepEqual(t.map((x) => x.on).sort(), ['attack', 'etb']);
});

test('Animate Dead: al entrar devuelve una criatura de un cementerio', () => {
  const p = P('Animate Dead', 'Enchantment — Aura', 'Enchant creature card in a graveyard\nWhen Animate Dead enters the battlefield, if it\'s on the battlefield, it loses "enchant creature card in a graveyard" and gains "enchant creature put onto the battlefield with Animate Dead." Return enchanted creature card to the battlefield under your control and attach Animate Dead to it.');
  assert.equal(p.tr.length, 1);
  assert.match(p.tr[0].fx[0], /^recur /);
  assert.deepEqual(p.man, []);
});

test('habilidad desde el cementerio: «{B}: Return ~ from your graveyard to the battlefield tapped»', () => {
  card('Gravecrawler', 'Creature — Zombie', "{B}: Return ~ from your graveyard to the battlefield tapped.");
  game({ gy: ['Gravecrawler'] });
  assert.equal(run('gyActs(0,0)').length, 1);
  assert.equal(run('absOf(0).length'), 0, 'no aparece como habilidad del campo');
  mana({ B: 1 });
  run('useGy(0,0,"ab",0)');
  settle();
  assert.equal(S('P[0].bf.length'), 1);
  assert.equal(S('P[0].bf[0].tap'), true);
  assert.equal(S('P[0].gy.length'), 0);
});

test('disparador desde el cementerio: Bloodghast vuelve al jugar una tierra', () => {
  card('Bloodghast', 'Creature — Vampire', "Bloodghast can't block.\nLandfall — Whenever a land enters the battlefield under your control, you may return Bloodghast from your graveyard to the battlefield.");
  game({ gy: ['Bloodghast'], hand: ['Isla'] });
  run('playCard(0,0,0,0)');
  settle();
  assert.deepEqual(S('P[0].bf.map(m=>m.c).sort()'), ['Bloodghast', 'Isla']);
  assert.equal(S('P[0].gy.length'), 0);
});

test('disparador de mantenimiento desde el cementerio (Squee) y «dies → vuelve»', () => {
  card('Squee', 'Creature', 'At the beginning of your upkeep, you may return Squee from your graveyard to your hand.');
  game({ gy: ['Squee'] });
  run('emit({type:"upkeep",p:0});run()');
  assert.deepEqual(S('P[0].hand'), ['Squee']);
  card('Fenix', 'Creature', 'When ~ dies, return it to the battlefield tapped.');
  game({ bf: ['Fenix'] });
  run('leaveBf(0,100,"gy")');
  assert.deepEqual(S('P[0].bf.map(m=>m.c)'), ['Fenix']);
  assert.equal(S('P[0].bf[0].tap'), true);
});

test('retrospectiva: se lanza desde el cementerio con su coste y luego se exilia', () => {
  card('Cruise', 'Instant', 'Draw two cards.\nFlashback {1}{U}', { mc: '{4}{U}{U}', cost: 6 });
  game({ gy: ['Cruise'] });
  assert.equal(run('gyActs(0,0)')[0].k, 'fb');
  mana({ U: 1, C: 1 });
  run('playCard(0,0,0,0,undefined,null,null,null,null,"gy")');
  settle();
  assert.equal(S('P[0].hand.length'), 2);
  assert.deepEqual(S('P[0].ex'), ['Cruise']);
  assert.equal(S('P[0].gy.length'), 0);
});

test('unearth: vuelve con prisa y se exilia al final del turno', () => {
  card('Ghoul', 'Creature — Zombie', 'Haste\nUnearth {1}{B}');
  game({ gy: ['Ghoul'] });
  mana({ B: 1, C: 1 });
  run('useGy(0,0,"ue")');
  settle();
  assert.equal(S('P[0].bf.length'), 1);
  assert.equal(run('hk(0,S.P[0].bf[0],"haste")'), true);
  run('S.ph=6;S.P[0].bf.filter(m=>m.ue).forEach(m=>leaveBf(0,m.id,"ex"))');
  assert.deepEqual(S('P[0].ex'), ['Ghoul']);
});
