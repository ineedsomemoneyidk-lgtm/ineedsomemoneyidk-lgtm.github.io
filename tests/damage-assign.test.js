/* Reparto manual del daño de combate y clones que entran por otras vías. node --test tests/ */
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
      `CACHE['Clone']={n:'Clone',t:'Creature — Shapeshifter',o:'You may have Clone enter the battlefield as a copy of any creature on the battlefield.',im:'',cost:4,mc:'{3}{U}',pt:'0/0',ci:['U']};` +
      `S={phase:'play',ph:4,ap:0,stack:[],log:[],over:false,N:${N},target:1,auto:true,man:false,sbx:false,turn:1,` +
      `P:Array.from({length:${N}},(_,i)=>({n:'J'+i,owner:'o'+i,life:40,lib:Array.from({length:30},(_,k)=>'C'+k),hand:[],bf:[],gy:[],ex:[],cns:[],cz:[],ct:{},cd:Array.from({length:${N}},()=>({})),dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:5,mull:0,kept:true,pick:false,bot:0}))};` +
      `CID='o0';HUD=0;NET={role:'host',code:'T',room:null};`
  );
}
/* Dragón (jugador 0) bloqueado por n Osos del jugador 1 */
function setup(n, kw) {
  game();
  run(`addBf(0,'Dragon');S.P[0].bf[0].tc=-9;` + (kw ? `S.P[0].bf[0].kg=['${kw}'];` : '') + `for(let i=0;i<${n};i++)addBf(1,'Bear');`);
  run(
    `{const a=S.P[0].bf[0].id;S.cb={atk:[{q:0,id:a,def:1,pw:null}],blk:S.P[1].bf.map(b=>({q:1,b:b.id,a}))};}`
  );
}

test('con dos bloqueadores el atacante reparte su daño: todo a uno y el otro sobrevive', () => {
  setup(2);
  run(`nextPhase()`);
  assert.equal(S('ch.k'), 'dmg');
  assert.equal(S('ph'), 4, 'el combate espera el reparto');
  const [b1, b2] = run(`S.ch.bl.map(b=>b.id)`);
  run(`dmgDone(0,S.ch.aid,{${b1}:3,${b2}:3})`); /* 6 ≠ 5: no vale */
  assert.equal(S('ch.k'), 'dmg');
  run(`dmgDone(0,S.ch.aid,{${b1}:5,${b2}:0})`);
  assert.ok(!S('ch'));
  assert.equal(S('P[1].bf.length'), 1, 'solo muere el que recibió el daño');
  assert.equal(S('P[1].gy.length'), 1);
  assert.equal(S('ph'), 5, 'el combate sigue solo tras repartir');
});

test('«Automático» reparte letal a cada uno y el resto al último bloqueador', () => {
  setup(2);
  run(`nextPhase();dmgDone(0,S.ch.aid,null)`);
  assert.equal(S('P[1].bf.length'), 0);
});

test('Arrollar: al jugador solo con letal a todos los bloqueadores', () => {
  setup(1, 'trample');
  run(`nextPhase()`);
  assert.equal(S('ch.k'), 'dmg');
  const b = run(`S.ch.bl[0].id`);
  run(`dmgDone(0,S.ch.aid,{${b}:1,p:4})`); /* letal es 2 */
  assert.equal(S('ch.k'), 'dmg');
  run(`dmgDone(0,S.ch.aid,{${b}:2,p:3})`);
  assert.ok(!S('ch'));
  assert.equal(S('P[1].life'), 37);
});

test('sin Arrollar no se puede mandar daño al jugador', () => {
  setup(2);
  run(`nextPhase()`);
  const [b1] = run(`S.ch.bl.map(b=>b.id)`);
  run(`dmgDone(0,S.ch.aid,{${b1}:3,p:2})`);
  assert.equal(S('ch.k'), 'dmg');
});

test('un solo bloqueador sin Arrollar, o un atacante del Dummy, no preguntan', () => {
  setup(1);
  run(`nextPhase()`);
  assert.ok(!S('ch'));
  setup(2);
  run(`S.P[0].owner='dummy';nextPhase()`);
  assert.ok(!S('ch'));
  assert.equal(S('P[1].bf.length'), 0);
});

test('clon reanimado o puesto en el campo por un efecto: también elige qué copiar', () => {
  game();
  run(`addBf(1,'Dragon');addBf(1,'Bear');putFromGy(0,'Clone','bf');`);
  assert.equal(S('ch.k'), 'clone');
  run(`cloneChoose(0,S.ch.cs.find(x=>x.c==='Dragon').id)`);
  assert.equal(S('P[0].bf[0].c'), 'Dragon');
  game();
  run(`addBf(1,'Dragon');addBf(1,'Bear');S.P[0].hand.push('Clone');moveZ(0,'hand',0,'bf');`);
  assert.equal(S('ch.k'), 'clone');
});
