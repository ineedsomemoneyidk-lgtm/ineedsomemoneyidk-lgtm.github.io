/* Spree (Insatiable Avarice): modos con coste propio, elegir uno o más, y «target player draws N and loses M life» sobre uno mismo. */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');
const ctx = loadModules(undefined, { render() {}, toast() {}, hidePop() {}, modal() {} });
const run = (c) => norm(vm.runInContext(c, ctx));
const S = (e) => run('S.' + e);
const OR =
  'Spree (Choose one or more additional costs.)\n+ {2} — Search your library for a card, then shuffle and put that card on top.\n+ {B}{B} — Target player draws three cards and loses 3 life.';

function game(N = 2) {
  run(
    `CACHE['Insatiable Avarice']={n:'Insatiable Avarice',t:'Sorcery',o:${JSON.stringify(OR)},im:'',cost:1,mc:'{B}',ci:['B']};PAR={};FXDB={};` +
      `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:${N},target:1,auto:true,man:false,sbx:false,turn:1,` +
      `P:Array.from({length:${N}},(_,i)=>({n:'J'+i,owner:'o'+i,life:40,lib:Array.from({length:30},(_,k)=>'C'+k),hand:i===0?['Insatiable Avarice']:[],bf:[],gy:[],ex:[],cns:[],cz:[],ct:{},cd:Array.from({length:${N}},()=>({})),dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:5,mull:0,kept:true,pick:false,bot:0}))};` +
      `CID='o0';HUD=0;NET={role:'host',code:'T',room:null};`
  );
}

test('el parser lee Spree como modos con coste (uno o más) y no como efectos fijos', () => {
  game();
  const d = run(`info('Insatiable Avarice')`);
  assert.deepEqual(d.spell, []);
  assert.equal(d.spellModes.spree, 1);
  assert.equal(d.spellModes.min, 1);
  assert.equal(d.spellModes.max, 2);
  assert.deepEqual(
    d.spellModes.opts.map((o) => o.cost),
    ['{2}', '{B}{B}']
  );
  assert.deepEqual(d.spellModes.opts[1].fx, ['drawt 3', 'dmgtarget 3']);
});

test('sin elegir modo no se puede lanzar', () => {
  game();
  run(`S.P[0].mana.B=5;playCard(0,0,0,0,undefined,null,null)`);
  assert.equal(S('P[0].hand.length'), 1);
  assert.equal(S('stack.length'), 0);
});

test('modo 2 paga {B}+{B}{B} y la carta se lanza', () => {
  game();
  run(`S.P[0].mana.B=3;playCard(0,0,0,0,undefined,{t:'p',q:0},[1])`);
  assert.equal(S('P[0].mana.B'), 0);
  assert.deepEqual(S('P[0].gy'), ['Insatiable Avarice']);
});

test('modo 2 sobre uno mismo resuelve: +3 cartas y −3 vida', () => {
  game();
  run(`S.P[0].mana.B=3;playCard(0,0,0,0,undefined,{t:'p',q:0},[1]);`);
  run(`for(let k=0;k<6&&S.stack.length;k++){ if(typeof pass==='function') pass(0); if(typeof pass==='function') pass(1); }`);
  assert.equal(S('P[0].life'), 37);
  assert.equal(S('P[0].hand.length'), 3);
});

test('modo 2 sobre un rival: él roba 3 y pierde 3', () => {
  game();
  run(`S.P[0].mana.B=3;playCard(0,0,0,0,undefined,{t:'p',q:1},[1]);`);
  run(`for(let k=0;k<6&&S.stack.length;k++){ pass(0); pass(1); }`);
  assert.equal(S('P[1].life'), 37);
  assert.equal(S('P[1].hand.length'), 3);
  assert.equal(S('P[0].life'), 40);
});

test('los dos modos suman costes ({B}+{2}+{B}{B}) y el modo 1 solo cuesta {B}+{2}', () => {
  game();
  run(`S.P[0].mana.B=2;playCard(0,0,0,0,undefined,{t:'p',q:0},[0,1])`);
  assert.equal(S('P[0].hand.length'), 1, 'con 2 de maná no alcanza para ambos modos');
  assert.equal(S('P[0].mana.B'), 2, 'no se gasta nada si falla');
  game();
  run(`S.P[0].mana.B=3;S.P[0].mana.C=2;playCard(0,0,0,0,undefined,{t:'p',q:0},[0,1])`);
  assert.equal(S('P[0].hand.length') > 0, true);
  assert.deepEqual(S('P[0].gy'), ['Insatiable Avarice']);
  assert.equal(S('P[0].mana.B') + S('P[0].mana.C'), 0, 'gasta exactamente {B}{2}{B}{B}');
  assert.equal(S('P[0].life'), 37);
  game();
  run(`S.P[0].mana.B=3;playCard(0,0,0,0,undefined,null,[0])`);
  assert.deepEqual(S('P[0].gy'), ['Insatiable Avarice']);
  assert.equal(S('P[0].mana.B'), 1 - 1 + 0, 'modo 1: {B}+{2} = 3');
  assert.equal(S('P[0].life'), 40);
});

/* 0.8.9 · Spree con modos que apuntan a cosas distintas: cada modo guarda y usa SU objetivo */
const MIX =
  'Spree (Choose one or more additional costs.)\n+ {1} — Destroy target creature.\n+ {B}{B} — Target player draws three cards and loses 3 life.';
function gameMix() {
  game();
  run(
    `CACHE['Mix Spree']={n:'Mix Spree',t:'Sorcery',o:${JSON.stringify(MIX)},im:'',cost:1,mc:'{B}',ci:['B']};CACHE['Bear']={n:'Bear',t:'Creature — Bear',o:'',im:'',cost:2,mc:'{1}{G}',ci:['G'],p:2,tt:2};PAR={};` +
      `S.P[0].hand=['Mix Spree'];S.P[1].bf=[{id:9001,c:'Bear',x:0,y:0,tp:0}];`
  );
}
test('Spree mixto: el parser da tipos de objetivo distintos por modo (creature / player)', () => {
  gameMix();
  assert.deepEqual(run(`tkAll(info('Mix Spree').spell, info('Mix Spree').spellModes, [0,1])`), [
    [0, 'creature'],
    [1, 'player'],
  ]);
  assert.deepEqual(run(`tkAll(info('Mix Spree').spell, info('Mix Spree').spellModes, [1])`), [[1, 'player']]);
});
test('Spree mixto: destruye la criatura elegida Y el jugador elegido roba 3 y pierde 3', () => {
  gameMix();
  run(
    `S.P[0].mana.B=3;S.P[0].mana.C=1;playCard(0,0,0,0,undefined,{t:'b',q:1,id:9001,by:{0:{t:'b',q:1,id:9001},1:{t:'p',q:0}}},[0,1]);`
  );
  run(`for(let k=0;k<6&&S.stack.length;k++){ pass(0); pass(1); }`);
  assert.equal(S('P[1].bf.length'), 0, 'la criatura rival muere');
  assert.equal(S('P[0].hand.length'), 3, 'yo (objetivo del modo 2) robo 3');
  assert.equal(S('P[0].life'), 37);
  assert.equal(S('P[1].life'), 40, 'el rival no es el objetivo del modo 2');
});
test('Spree mixto: un objetivo del tipo equivocado en un modo se rechaza', () => {
  gameMix();
  run(`S.P[0].mana.B=3;S.P[0].mana.C=1;playCard(0,0,0,0,undefined,{t:'b',q:1,id:9001,by:{0:{t:'p',q:1},1:{t:'p',q:0}}},[0,1]);`);
  assert.equal(S('P[0].hand.length'), 1, 'no se lanza');
  assert.equal(S('P[1].bf.length'), 1);
});
