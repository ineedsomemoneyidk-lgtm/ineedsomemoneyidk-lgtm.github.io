/* Undercity completa: ramas, objetivos, Pozo, Arena (provocar), Alijo, Catacumbas, Archivos y Trono. node --test tests/ */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');
const ctx = loadModules(undefined, { render() {}, toast() {}, hidePop() {}, modal() {} });
const run = (c) => norm(vm.runInContext(c, ctx));
const S = (e) => run('S.' + e);

function game(N = 3) {
  run(
    `CACHE['Bear']={n:'Bear',t:'Creature — Bear',o:'',im:'',cost:2,mc:'{1}{G}',pt:'2/2',ci:['G']};` +
      `CACHE['Dragon']={n:'Dragon',t:'Creature — Dragon',o:'Flying',im:'',cost:6,mc:'{4}{R}{R}',pt:'5/5',ci:['R']};` +
      `CACHE['Forest']={n:'Forest',t:'Basic Land — Forest',o:'',im:'',cost:0};` +
      `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:${N},target:1,auto:true,man:false,sbx:false,turn:1,` +
      `P:Array.from({length:${N}},(_,i)=>({n:'J'+i,owner:'o'+i,life:40,lib:Array.from({length:30},(_,k)=>'C'+k),hand:[],bf:[],gy:[],ex:[],cns:[],cz:[],ct:{},cd:Array.from({length:${N}},()=>({})),dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:5,mull:0,kept:true,pick:false,bot:0}))};` +
      `CID='o0';HUD=0;NET={role:'host',code:'T',room:null};`
  );
}
/* el jugador 0 ya está en la sala indicada */
const at = (room) => run(`S.P[0].dun='${room}';`);

test('la primera sala es la Entrada secreta; luego se elige entre Forja y Pozo perdido', () => {
  game();
  run(`venture(0)`);
  assert.equal(S('P[0].dun'), 'entrance');
  assert.ok(!S('ch'));
  run(`venture(0)`);
  assert.equal(S('ch.k'), 'dun');
  assert.equal(S('ch.st'), 'room');
  assert.deepEqual(run(`ventureOpts(S.P[0])`), ['forge', 'well']);
  run(`dunPick(0,'trap')`); /* sala que no es contigua: se ignora */
  assert.equal(S('ch.k'), 'dun');
  assert.equal(S('P[0].dun'), 'entrance');
});

test('Forja: el jugador elige la criatura que recibe dos contadores +1/+1', () => {
  game();
  run(`addBf(0,'Bear');addBf(1,'Dragon');`);
  at('entrance');
  run(`venture(0);dunPick(0,'forge');`);
  assert.equal(S('ch.st'), 'tgt');
  const id = run(`S.ch.opts.find(x=>x.c==='Dragon').id`);
  run(`dunPick(0,${id})`);
  assert.equal(S('P[1].bf[0].ct["+1/+1"]'), 2);
  assert.ok(!S('ch'));
});

test('Pozo perdido: adivinar 2 abre el menú de adivinar', () => {
  game();
  at('entrance');
  run(`venture(0);dunPick(0,'well');`);
  assert.equal(S('ch.k'), 'scry');
  assert.equal(S('ch.cs.length'), 2);
});

test('Alijo crea un Tesoro; Archivos roba; Catacumbas crea un Esqueleto 4/1 con Amenaza', () => {
  game();
  at('well');
  run(`venture(0);dunPick(0,'stash');`);
  assert.ok(run(`S.P[0].bf.some(m=>m.c==='Treasure Token')`));
  at('stash');
  run(`venture(0);dunPick(0,'archives');`);
  assert.equal(S('P[0].hand.length'), 1);
  at('trap');
  run(`venture(0);dunPick(0,'catacombs');`);
  const sk = run(`S.P[0].bf.find(m=>m.c==='Skeleton Token')`);
  assert.ok(sk);
  assert.ok(run(`hasKw(0,S.P[0].bf.find(m=>m.c==='Skeleton Token'),'menace')`));
});

test('Arena: la criatura queda provocada, ataca sola y no al jugador que la provocó', () => {
  game();
  run(`addBf(1,'Bear',0.5,0.5);S.P[1].bf[0].tc=-9;addBf(2,'Dragon');`);
  at('forge');
  run(`venture(0);dunPick(0,'arena');`);
  assert.equal(S('ch.st'), 'tgt');
  run(`dunPick(0,S.ch.opts.find(x=>x.c==='Bear').id)`);
  assert.equal(S('P[1].bf[0].gd'), 0);
  /* turno del jugador 1, combate: ataca a J2 (no a J0, que la provocó) */
  run(`S.ap=1;S.ph=4;S.target=0;S.cb=null;forceGoad(1);`);
  assert.equal(S('cb.atk.length'), 1);
  assert.equal(S('cb.atk[0].def'), 2);
  /* atacar a mano al que provocó, habiendo otro rival, se rechaza */
  run(`S.cb=null;S.P[1].bf[0].tap=false;S.target=0;attack(1,S.P[1].bf[0].id);`);
  assert.ok(!S('cb') || S('cb.atk.length') === 0);
});

test('la provocación caduca al empezar el turno de quien la puso', () => {
  game();
  run(`addBf(1,'Bear');S.P[1].bf[0].gd=0;S.ap=0;S.ph=0;enter();`);
  assert.equal(S('P[1].bf[0].gd'), undefined);
});

test('Trono: elige una criatura entre las 10 primeras, con tres contadores y Antimaleficio hasta su próximo turno', () => {
  game();
  run(`S.P[0].lib.push('Forest','Bear','Dragon','Forest');`);
  at('archives');
  run(`venture(0);`);
  assert.equal(S('P[0].dun'), 'throne');
  assert.equal(S('ch.st'), 'top');
  assert.deepEqual(run(`S.ch.opts`), ['Dragon', 'Bear']);
  run(`dunPick(0,1)`);
  assert.equal(S('P[0].bf[0].c'), 'Bear');
  assert.equal(S('P[0].bf[0].ct["+1/+1"]'), 3);
  assert.ok(run(`hasKw(0,S.P[0].bf[0],'hexproof')`));
  run(`S.ap=0;S.ph=0;enter();`);
  assert.ok(!run(`hasKw(0,S.P[0].bf[0],'hexproof')`));
  /* tras el Trono se reinicia la mazmorra */
  assert.deepEqual(run(`ventureOpts(S.P[0])`), ['entrance']);
});

test('el Dummy y el modo manual eligen solos (sin menú)', () => {
  game();
  run(`S.P[0].owner='dummy';addBf(1,'Dragon');addBf(0,'Bear');`);
  at('entrance');
  run(`venture(0)`);
  assert.ok(!S('ch'));
  assert.equal(S('P[0].dun'), 'forge');
  assert.equal(S('P[0].bf[0].ct["+1/+1"]'), 2);
  game();
  run(`S.man=true;`);
  at('entrance');
  run(`venture(0)`);
  assert.ok(!S('ch'));
});

test('Antimaleficio del Trono: el rival no puede elegirla como objetivo (ni en Forja); su dueño sí', () => {
  game();
  run(`addBf(0,'Bear');S.P[0].bf[0].ug=['hexproof'];S.P[0].bf[0].ugq=0;addBf(1,'Dragon');`);
  assert.ok(!run(`tgList(1,'creature','x').some(x=>x.q===0)`), 'el rival no la ve');
  assert.ok(run(`tgList(0,'creature','x').some(x=>x.q===0)`), 'su dueño sí');
  /* el jugador 1 llega a la Forja: solo puede elegir criaturas que no tengan Antimaleficio */
  run(`S.P[1].dun='entrance';venture(1);dunPick(1,'forge');`);
  /* la única criatura elegible es el Dragón: se elige sola y el Oso con Antimaleficio no recibe nada */
  assert.ok(!S('ch'));
  assert.equal(S('P[1].bf[0].ct["+1/+1"]'), 2);
  assert.equal(run(`(S.P[0].bf[0].ct||{})['+1/+1']|0`), 0);
});

test('¡Trampa!: el jugador elige a quién va (también a sí mismo)', () => {
  game();
  at('forge');
  run(`venture(0);dunPick(0,'trap');`);
  assert.equal(S('ch.st'), 'plr');
  run(`dunPick(0,9)`); /* no es un jugador válido */
  assert.equal(S('ch.st'), 'plr');
  run(`dunPick(0,2)`);
  assert.equal(S('P[2].life'), 35);
  assert.equal(S('P[1].life'), 40);
});

test('un avance encolado con una sola sala posible se resuelve solo', () => {
  game();
  at('trap');
  run(`venture(0);venture(0);dunPick(0,'archives');`);
  assert.equal(S('P[0].dun'), 'throne');
  assert.ok(!S('ch'));
});
