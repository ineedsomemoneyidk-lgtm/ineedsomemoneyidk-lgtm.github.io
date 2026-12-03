/* Cartas con {X}: todas las X valen lo mismo (Walking Ballista) y el pago puede elegirse (payPlan). node --test tests/ */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');
const ctx = loadModules(undefined, { render() {}, toast() {}, hidePop() {}, modal() {} });
const run = (c) => norm(vm.runInContext(c, ctx));

function game() {
  run(
    `CACHE['Walking Ballista']={n:'Walking Ballista',t:'Artifact Creature',o:'',im:'',cost:0,mc:'{X}{X}'};` +
      `CACHE['Forest']={n:'Forest',t:'Basic Land — Forest',o:'({T}: Add {G}.)',im:'',cost:0,mc:''};` +
      `CACHE['Island']={n:'Island',t:'Basic Land — Island',o:'({T}: Add {U}.)',im:'',cost:0,mc:''};` +
      `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:2,target:1,auto:false,man:false,sbx:false,turn:1,` +
      `P:[0,1].map(i=>({n:'J'+i,owner:'o'+i,life:40,lib:[],hand:[],bf:[],gy:[],ex:[],cns:[],cz:[],ct:{},` +
      `cd:[{},{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:1,mull:0,kept:true,pick:false,bot:0,at:false}))};CID='o0';HUD=0;NET={role:'host',code:'T',room:null};` +
      `S.P[0].hand=['Walking Ballista'];for(let i=0;i<4;i++)addBf(0,'Forest');for(let i=0;i<4;i++)addBf(0,'Island');`
  );
}

test('con dos {X} el coste es el doble de X', () => {
  assert.equal(run(`costObj('{X}{X}',0,6).g`), 12);
  assert.equal(run(`costObj('{X}{X}',0,3).g`), 6);
});

test('maxX cuenta las dos X: 8 fuentes dan X=4', () => {
  game();
  assert.equal(run(`maxX(0,'{X}{X}',0,true)`), 4);
});

test('payPlan acepta solo lo elegido y lo gira al lanzar', () => {
  game();
  const [f1, f2, i1, i2] = run(`[S.P[0].bf[0].id,S.P[0].bf[1].id,S.P[0].bf[4].id,S.P[0].bf[5].id]`);
  run(`playCard(0,0,null,null,2,null,null,[[${f1},'G'],[${f2},'G'],[${i1},'U'],[${i2},'U']])`);
  assert.deepEqual(run(`S.P[0].bf.filter(m=>m.tap).map(m=>m.id)`), [f1, f2, i1, i2]);
  assert.equal(run(`S.P[0].hand.length`), 0);
  assert.equal(run(`S.stack[0].X`), 2);
});

test('si el maná elegido no alcanza, no se gira nada ni se lanza', () => {
  game();
  const f1 = run(`S.P[0].bf[0].id`);
  run(`playCard(0,0,null,null,2,null,null,[[${f1},'G']])`);
  assert.equal(run(`S.P[0].bf.filter(m=>m.tap).length`), 0);
  assert.equal(run(`S.P[0].hand.length`), 1);
});

test('payPlan rechaza fuentes repetidas, ya giradas o con color inválido', () => {
  game();
  const f1 = run(`S.P[0].bf[0].id`);
  assert.equal(run(`payPlan(0,[[${f1},'G'],[${f1},'G']],'{X}{X}',0,1)`), null);
  assert.equal(run(`payPlan(0,[[${f1},'U']],'{X}{X}',0,0)`), null);
  run(`S.P[0].bf[0].tap=true`);
  assert.equal(run(`payPlan(0,[[${f1},'G']],'{X}{X}',0,0)`), null);
});
