/* Casillas libres del campo: una carta nueva no se encima con otra (movida a mano o por huecos). node --test tests/ */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');
const ctx = loadModules(undefined, { render() {}, toast() {}, hidePop() {}, modal() {} });
const run = (c) => norm(vm.runInContext(c, ctx));

function game() {
  run(
    `CACHE['A']={n:'A',t:'Creature — Bear',o:'',im:'',cost:1,mc:''};CACHE['L']={n:'L',t:'Basic Land — Forest',o:'',im:'',cost:0,mc:''};` +
      `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:2,target:1,auto:true,man:false,sbx:false,turn:1,tk:1,` +
      `P:[0,1].map(i=>({n:'J'+i,owner:'o'+i,life:40,lib:[],hand:[],bf:[],gy:[],ex:[],cns:[],cz:[],ct:{},cd:[{},{}],dead:false,` +
      `mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:1,mull:0,kept:true,pick:false,bot:0,land:0,at:[]}))};CID='o0';HUD=0;NET={role:'host',code:'T',room:null};`
  );
}
const pos = () => run('S.P[0].bf.map(m=>[m.id,m.x,m.y])');
const overlap = (a, b) => Math.abs(a[1] - b[1]) < 0.06 && Math.abs(a[2] - b[2]) < 0.1;
const noOverlap = (l) => l.every((a, i) => l.every((b, j) => i === j || !overlap(a, b)));

test('sin posición, las cartas nuevas van en casillas distintas', () => {
  game();
  for (let i = 0; i < 6; i++) run(`addBf(0,'A')`);
  assert.equal(noOverlap(pos()), true);
  assert.deepEqual(pos().slice(0, 2).map((p) => [p[1], p[2]]), [[0, 0.04], [0.085, 0.04]]);
});

test('si una carta se va, la siguiente rellena el hueco y no cae sobre otra', () => {
  game();
  for (let i = 0; i < 4; i++) run(`addBf(0,'A')`);
  const id = pos()[1][0];
  run(`S.P[0].bf=S.P[0].bf.filter(m=>m.id!==${id})`);
  run(`addBf(0,'A')`);
  const l = pos();
  assert.equal(l.length, 4);
  assert.equal(noOverlap(l), true);
  assert.deepEqual(l[3].slice(1), [0.085, 0.04], 'ocupa el hueco que quedó libre');
});

test('una carta movida a mano sobre una casilla por defecto no se pisa con la siguiente', () => {
  game();
  run(`addBf(0,'A')`);
  const id = pos()[0][0];
  run(`moveBf(0,${id},0.085,0.04)`); /* justo sobre la casilla 1 */
  run(`addBf(0,'A')`);
  run(`addBf(0,'A')`);
  assert.equal(noOverlap(pos()), true);
});

test('una carta movida se queda donde se dejó al pasar de fase y de turno', () => {
  game();
  run(`addBf(0,'A')`);
  const id = pos()[0][0];
  run(`moveBf(0,${id},0.5,0.5)`);
  run('ACT.nextPhase()');
  run('ACT.nextPhase()');
  const m = pos().find((p) => p[0] === id);
  assert.deepEqual(m.slice(1), [0.5, 0.5]);
});

test('con posición pedida (soltar desde la mano) se respeta tal cual', () => {
  game();
  run(`addBf(0,'A',0.3,0.4)`);
  assert.deepEqual(pos()[0].slice(1), [0.3, 0.4]);
});

test('tierras y no tierras usan filas distintas', () => {
  game();
  run(`addBf(0,'A')`);
  run(`addBf(0,'L')`);
  const [a, l] = pos();
  assert.ok(l[2] > a[2] + 0.3);
});

test('al pasar de turno las posiciones guardadas se mantienen aunque algo las toque', () => {
  game();
  run(`addBf(0,'A')`);
  const id = pos()[0][0];
  run(`moveBf(0,${id},0.7,0.3)`);
  run(`ACT.nextPhase=(f=>()=>{f();S.P[0].bf.forEach(m=>{m.x=0;m.y=0})})(ACT.nextPhase);1`);
  run(`doAct('o0','nextPhase',[]);1`);
  assert.deepEqual(pos()[0].slice(1), [0.7, 0.3]);
});
