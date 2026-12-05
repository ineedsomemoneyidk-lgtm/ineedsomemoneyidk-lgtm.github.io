/* Mulligan de Londres (el primero es gratis en Commander) y maná manual. node --test tests/ */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');
const ctx = loadModules(undefined, { render() {}, toast() {}, hidePop() {}, modal() {} });
const run = (c) => norm(vm.runInContext(c, ctx));

function game(man) {
  run(
    `CACHE['A']={n:'A',t:'Creature',o:'',im:'',cost:1,mc:'{1}'};` +
      `S={phase:'mull',ph:0,ap:0,stack:[],log:[],over:false,N:2,target:1,auto:true,man:${!!man},sbx:false,turn:1,` +
      `P:[0,1].map(i=>({n:'J'+i,owner:'o'+i,life:40,lib:Array.from({length:30},(_,k)=>'C'+k),hand:[],bf:[],gy:[],ex:[],cns:[],cz:[],ct:{},` +
      `cd:[{},{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:0,mull:0,kept:false,pick:false,bot:0}))};CID='o0';HUD=0;NET={role:'host',code:'T',room:null};` +
      `S.P.forEach(p=>{for(let k=0;k<7;k++)p.hand.push(p.lib.pop())})`
  );
}
const S = (e) => run('S.' + e);

test('el primer mulligan es gratis: se mantiene sin poner nada al fondo', () => {
  game();
  run('doMull(0)');
  assert.equal(S('P[0].mull'), 1);
  assert.equal(S('P[0].hand.length'), 7);
  run('doKeep(0)');
  assert.equal(S('P[0].kept'), true);
  assert.equal(S('P[0].pick'), false);
});

test('el segundo mulligan obliga a poner 1 carta al fondo; el tercero, 2', () => {
  game();
  run('doMull(0);doMull(0);doKeep(0)');
  assert.equal(S('P[0].pick'), true);
  assert.equal(S('P[0].kept'), false, 'aún no mantiene: debe elegir');
  run('doBottom(0,[0])');
  assert.equal(S('P[0].hand.length'), 6);
  assert.equal(S('P[0].kept'), true);
  game();
  run('doMull(0);doMull(0);doMull(0);doKeep(0)');
  run('doBottom(0,[1])');
  assert.equal(S('P[0].pick'), true, 'con 3 mulligans hay que elegir 2');
  run('doBottom(0,[1,2])');
  assert.equal(S('P[0].hand.length'), 5);
});

test('las cartas al fondo quedan al fondo de la biblioteca', () => {
  game();
  run('doMull(0);doMull(0);doKeep(0)');
  const c = run('S.P[0].hand[3]');
  run('doBottom(0,[3])');
  assert.equal(S('P[0].lib[0]'), c);
});

test('doBottom rechaza posiciones repetidas, fuera de la mano o en cantidad incorrecta', () => {
  game();
  run('doMull(0);doMull(0);doMull(0);doKeep(0)');
  run('doBottom(0,[1,1])');
  run('doBottom(0,[1,99])');
  run('doBottom(0,[1])');
  run('doBottom(0,[-1,2])');
  assert.equal(S('P[0].hand.length'), 7, 'no se perdió ninguna carta');
  assert.equal(S('P[0].kept'), false);
});

test('no se puede hacer mulligan después de mantener, ni más de 7', () => {
  game();
  run('doKeep(0)');
  run('doMull(0)');
  assert.equal(S('P[0].mull'), 0);
  game();
  run('for(let i=0;i<10;i++)doMull(0)');
  assert.equal(S('P[0].mull'), 7);
});

test('la partida empieza cuando todos mantienen', () => {
  game();
  run('doKeep(0)');
  assert.equal(S('phase'), 'mull');
  run('doKeep(1)');
  assert.equal(S('phase'), 'play');
});

test('maná a mano: solo en modo manual (restar siempre se puede)', () => {
  game();
  run("S.phase='play';addMana(0,'W',1)");
  assert.equal(S('P[0].mana.W'), 0);
  assert.match(S('err.m'), /modo manual/);
  run("S.P[0].mana.W=2;addMana(0,'W',-1)");
  assert.equal(S('P[0].mana.W'), 1);
  game(true);
  run("S.phase='play';addMana(0,'W',1)");
  assert.equal(S('P[0].mana.W'), 1);
});
