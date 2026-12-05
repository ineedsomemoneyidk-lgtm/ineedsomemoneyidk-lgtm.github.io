/* Modo manual a voluntad (entrar/salir), vida exacta y contadores de jugador. node --test tests/ */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');
const ctx = loadModules(undefined, { render() {}, toast() {}, hidePop() {}, modal() {} });
const run = (c) => norm(vm.runInContext(c, ctx));

function game(man, humans = 1) {
  run(
    `CACHE['A']={n:'A',t:'Creature',o:'',im:'',cost:1,mc:'{1}'};` +
      `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:2,target:1,auto:true,man:${!!man},sbx:false,turn:1,` +
      `P:[0,1].map(i=>({n:'J'+i,owner:${humans > 1 ? "'o'+i" : "i?'dummy':'o0'"},life:40,lib:['A','A','A'],hand:['A'],bf:[],gy:[],ex:[],cns:['A'],cz:[],ct:{},` +
      `cd:[{},{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:0,mull:0,kept:true,pick:false,bot:0}))};CID='o0';HUD=0;NET={role:'host',code:'T',room:null};`
  );
}
const S = (e) => run('S.' + e);

test('con un solo humano el modo manual se activa y se sale a voluntad', () => {
  game();
  run("doAct('o0','manToggle',[0])");
  assert.equal(S('man'), true);
  run("doAct('o0','manToggle',[0])");
  assert.equal(S('man'), false);
});

test('con varios humanos entrar se vota, pero salir es inmediato', () => {
  game(false, 2);
  run("doAct('o0','manToggle',[0])");
  assert.equal(S('man'), false, 'falta el voto del otro');
  run("doAct('o1','manToggle',[1])");
  assert.equal(S('man'), true);
  run("doAct('o1','manToggle',[1])");
  assert.equal(S('man'), false);
});

test('manual: robar de una biblioteca vacía no elimina; al salir las reglas vuelven', () => {
  game(true);
  run('S.P[0].lib=[];draw(0);chk()');
  assert.equal(S('P[0].dead'), false);
  run('S.P[0].life=0;chk()');
  assert.equal(S('P[0].dead'), false, 'a 0 de vida sigue vivo en manual');
  run("doAct('o0','manToggle',[0])");
  assert.equal(S('P[0].dead'), true, 'al salir se aplican las reglas');
});

test('manual: pasar fase y turno sin que nada lo bloquee (pila, cadena, descarte)', () => {
  game(true);
  run("S.stack=[{k:'spell',q:0,c:'A'}];S.pr={wait:0,id:1};S.dc={q:0,n:2};S.ch={};");
  run("doAct('o0','nextPhase',[])");
  assert.equal(S('ph'), 4);
  assert.equal(S('stack.length'), 0);
  run("doAct('o0','nextTurn',[0])");
  assert.equal(S('ap'), 1, 'el turno pasó al otro asiento');
});

test('manual: el maná no se vacía al cambiar de fase', () => {
  game(true);
  run('S.P[0].mana.W=3');
  run("doAct('o0','nextPhase',[])");
  assert.equal(S('P[0].mana.W'), 3);
});

test('vida exacta con setLife; valores no válidos se ignoran', () => {
  game();
  run("doAct('o0','setLife',[0,17])");
  assert.equal(S('P[0].life'), 17);
  run("doAct('o0','setLife',[0,'abc'])");
  assert.equal(S('P[0].life'), 17);
  run("doAct('o0','setLife',[1,5])"); // no es suyo
  assert.equal(S('P[1].life'), 40);
});

test('contadores nuevos con tope: Anillo 4, velocidad 4, ciudad 1, sin negativos', () => {
  game();
  for (const k of ['rad', 'sto', 'ring', 'spd', 'blz']) run(`doAct('o0','pctr',[0,'${k}',9])`);
  assert.equal(S('P[0].rad'), 9);
  assert.equal(S('P[0].sto'), 9);
  assert.equal(S('P[0].ring'), 4);
  assert.equal(S('P[0].spd'), 4);
  assert.equal(S('P[0].blz'), 1);
  run("doAct('o0','pctr',[0,'rad',-50])");
  assert.equal(S('P[0].rad'), 0);
  run("doAct('o0','pctr',[0,'foo',1])");
  assert.equal(S('P[0].foo'), undefined);
});

test('día/noche e impuesto de comandante a mano', () => {
  game();
  run("doAct('o0','setDN',[0,'night'])");
  assert.equal(S('dn'), 'night');
  run("doAct('o0','setDN',[0,''])");
  assert.equal(S('dn'), null);
  run("doAct('o0','ctAdj',[0,0,1])");
  assert.equal(S('P[0].ct.A'), 1);
  run("doAct('o0','ctAdj',[0,0,-5])");
  assert.equal(S('P[0].ct.A'), 0);
});

test('manual: fichas a mano, biblioteca (moler/arriba/fondo) y fase/turno directos', () => {
  game(true);
  run("doAct('o0','mkTok',[0,'Soldier','1/1',3])");
  assert.equal(S('P[0].bf.length'), 3);
  assert.equal(S("P[0].bf[0].tok"), 1);
  run("doAct('o0','libTop',[0,2,'gy'])");
  assert.equal(S('P[0].gy.length'), 2);
  assert.equal(S('P[0].lib.length'), 1);
  run("S.P[0].lib=['X','Y','Z'];doAct('o0','moveZ',[0,'lib',2,'libb'])");
  assert.equal(run('S.P[0].lib.join()'), 'Z,X,Y');
  run("doAct('o0','manPhase',[0,5]);doAct('o0','manTurn',[0,1])");
  assert.equal(S('ph'), 0);
  assert.equal(S('ap'), 1);
});

test('fuera del modo manual no se crean fichas ni se roba a mano', () => {
  game(false);
  run("doAct('o0','mkTok',[0,'Soldier','1/1',3])");
  assert.equal(S('P[0].bf.length'), 0);
  run("doAct('o0','drawN',[0,1])");
  assert.equal(S('P[0].hand.length'), 1);
});
