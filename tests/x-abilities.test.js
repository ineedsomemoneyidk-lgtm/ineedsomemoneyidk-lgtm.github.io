/* Habilidades activadas con {X} en el coste («{X}, {T}: ~ deals X damage to any target»): el parser entiende «X damage»,
   girar la carta (T) abre el menú de X, y el daño resuelve con la X pagada. Motor + interfaz en Node. node --test tests/ */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');
let shown = null;
const el = () => ({
  classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  set innerHTML(v) {
    shown = v;
  },
  get innerHTML() {
    return '';
  },
  style: {},
  dataset: {},
});
const ctx = loadModules(['utils', 'storage', 'data', 'bracket', 'parser', 'fxblocks', 'keywords', 'targeting', 'combat', 'engine', 'ui'], {
  render() {},
  toast() {},
  hidePop() {},
  document: {
    getElementById: () => el(),
    addEventListener() {},
    querySelectorAll: () => [],
    querySelector: () => el(),
    createElement: () => el(),
  },
  window: {},
});
const run = (c) => norm(vm.runInContext(c, ctx));
vm.runInContext('render=()=>{}', ctx);
const card = (n, t, o, mc) =>
  run(`CACHE[${JSON.stringify(n)}]=${JSON.stringify({ n, t, o: o || '', im: '', mc: mc || '' })};PAR={};FXDB={}`);

const abOf = (name, text) => {
  card(name, 'Artifact', text, '{3}');
  return run(`info(${JSON.stringify(name)}).ab[0]`);
};

test('el parser entiende «deals X damage» a cada tipo de objetivo', () => {
  const fx = (t) => abOf('P', t).fx;
  assert.deepEqual(fx('{X}, {T}: ~ deals X damage to any target.'), ['dmgany X any']);
  assert.deepEqual(fx('{X}{R}, {T}: ~ deals X damage to target creature.'), ['dmgany X creature']);
  assert.deepEqual(fx('{X}, {T}: ~ deals X damage to target opponent.'), ['dmgtarget X']);
  assert.deepEqual(fx('{X}, {T}: ~ deals X damage to target player or planeswalker.'), ['dmgtarget X']);
  assert.deepEqual(fx('{X}, {T}: ~ deals X damage to each opponent.'), ['dmgopp X']);
  assert.deepEqual(fx('{X}, {T}: ~ deals X damage to target attacking creature.'), ['dmgany X creature']);
  assert.deepEqual(fx('{X}, {T}: ~ deals X damage to target artifact creature.'), ['dmgany X Artifact.*Creature']);
  assert.deepEqual(fx('{X}, {T}: ~ deals X damage to target planeswalker.'), ['dmgany X Planeswalker']);
  const a = abOf('P', '{X}{R}, {T}, Sacrifice ~: ~ deals X damage to any target.');
  assert.equal(a.cost, '{X}{R}');
  assert.equal(a.tap, true);
  assert.equal(a.sac, true);
  assert.deepEqual(a.fx, ['dmgany X any']);
});

test('el daño fijo de siempre no cambia', () => {
  assert.deepEqual(abOf('P', '{T}: ~ deals 2 damage to any target.').fx, ['dmgany 2 any']);
});

function game() {
  card('Wand', 'Artifact', '{X}, {T}: ~ deals X damage to any target.', '{2}');
  card('Mountain', 'Basic Land — Mountain', '({T}: Add {R}.)');
  run(
    `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:2,target:1,auto:false,man:false,sbx:false,turn:3,pr:null,` +
      `P:[0,1].map(i=>({n:'J'+i,owner:'o'+i,life:40,lib:['Mountain'],hand:[],bf:[],gy:[],ex:[],cns:[],cz:[],ct:{},` +
      `cd:[{},{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:3,mull:0,kept:true,pick:false,bot:0,at:false}))};CID='o0';HUD=0;NET={role:'host',code:'T',room:null};` +
      `addBf(0,'Wand');for(let i=0;i<4;i++)addBf(0,'Mountain');S.P[0].bf.forEach(m=>{m.tc=1});XM=null;`
  );
  shown = null;
  return run(`S.P[0].bf[0].id`);
}
const resolveAll = () => run(`(()=>{let n=0;S.pr=null;while(S.stack.length&&n++<9)resolveTop(1);return S.P.map(p=>p.life)})()`);

test('el motor cobra X, gira solo las fuentes elegidas y hace X de daño', () => {
  const w = game();
  const [m1, m2, m3] = run(`S.P[0].bf.slice(1,4).map(m=>m.id)`);
  run(`useAb(0,${w},0,null,0,null,{t:'p',q:1},null,3,[[${m1},'R'],[${m2},'R'],[${m3},'R']])`);
  assert.equal(run(`S.P[0].bf.filter(m=>m.tap).length`), 4, 'Wand + 3 montañas giradas');
  assert.equal(run(`S.P[0].bf[4].tap`), false, 'la cuarta montaña sigue enderezada');
  assert.equal(run(`S.stack[0].e.X`), 3);
  assert.deepEqual(resolveAll(), [40, 37]);
});

test('sin X elegida, o con un pago que no alcanza, no se activa nada', () => {
  const w = game();
  const [m1] = run(`S.P[0].bf.slice(1,2).map(m=>m.id)`);
  run(`useAb(0,${w},0,null,0,null,{t:'p',q:1},null)`);
  assert.equal(run(`S.stack.length`), 0);
  run(`useAb(0,${w},0,null,0,null,{t:'p',q:1},null,3,[[${m1},'R']])`);
  assert.equal(run(`S.stack.length`), 0);
  assert.equal(run(`S.P[0].bf.filter(m=>m.tap).length`), 0, 'no gira nada si el pago es inválido');
});

test('la carta no puede pagar su propia X con su maná (se gira como coste)', () => {
  card('Rock', 'Artifact', '{X}, {T}: ~ deals X damage to any target.\n{T}: Add {C}.', '{2}');
  const w = game();
  run(`S.P[0].bf.slice(1).forEach(m=>{m.tap=true})`);
  run(`addBf(0,'Rock')`);
  const r = run(`S.P[0].bf[S.P[0].bf.length-1].tc=1;S.P[0].bf[S.P[0].bf.length-1].id`);
  run(`useAb(0,${r},0,null,0,null,{t:'p',q:1},null,1,[[${r},'C']])`);
  assert.equal(run(`S.stack.length`), 0);
});

test('girar a mano (T) la carta con {X} abre el menú de X y luego pide objetivo', () => {
  const w = game();
  run(`tapClick(0,${w})`);
  assert.ok(shown && /X = 4/.test(shown), 'menú de X con el máximo posible');
  assert.match(shown, /Activar con X=4/);
  assert.equal(run(`S.P[0].bf[0].tap`), false, 'aún no se ha girado: falta confirmar');
  run(`xSet(2)`);
  assert.match(shown, /X = 2/);
  run(`xOk()`);
  assert.match(shown, /Elige objetivo/);
  assert.equal(run(`S.stack.length`), 0, 'falta elegir el objetivo');
  const i = run(`TGL.findIndex(t=>t.t==='p'&&t.q===1)`);
  run(`tgDone(${i})`);
  assert.equal(run(`S.P[0].bf[0].tap`), true);
  assert.equal(run(`S.P[0].bf.filter(m=>m.tap).length`), 3, 'Wand + 2 montañas');
  assert.deepEqual(resolveAll(), [40, 38]);
});

test('cancelar el menú de X no gira nada', () => {
  const w = game();
  run(`tapClick(0,${w})`);
  run(`xCancel()`);
  assert.equal(run(`S.P[0].bf.filter(m=>m.tap).length`), 0);
  assert.equal(run(`S.stack.length`), 0);
});

test('el parser entiende «each creature and each player» y artefactos como objetivo', () => {
  assert.deepEqual(abOf('P', '{X}: ~ deals X damage to each creature and each player. Spend only black mana on X.').fx, ['dmgall X']);
  assert.deepEqual(abOf('P', '{B}: ~ deals 1 damage to each creature and each player.').fx, ['dmgall 1']);
  assert.deepEqual(abOf('P', '{X}, {T}: ~ deals X damage to target artifact.').fx, ['dmgany X Artifact']);
  assert.deepEqual(abOf('P', '{X}, {T}: ~ deals X damage to target artifact or creature.').fx, ['dmgany X Artifact|Creature']);
});

test('dmgall con X daña a todas las criaturas y a todos los jugadores', () => {
  card('Rats', 'Creature — Rat', '{X}: ~ deals X damage to each creature and each player.', '{2}{B}');
  card('Bear', 'Creature — Bear', '', '{1}{G}');
  run(`CACHE['Bear'].pt='2/2'`);
  const w = game();
  run(`addBf(1,'Bear');S.P[0].mana.B=2;S.P[0].bf=S.P[0].bf.filter(m=>m.c!=='Wand');addBf(0,'Rats')`);
  const r = run(`S.P[0].bf.find(m=>m.c==='Rats').id`);
  run(`useAb(0,${r},0,null,0,null,null,null,2,[])`);
  assert.deepEqual(resolveAll(), [38, 38]);
  assert.equal(run(`S.P[1].bf.some(m=>m.c==='Bear')`), false, 'el oso (2/2 por defecto) muere');
});

test('en cadena se pregunta X y objetivo en vez de usar el máximo', () => {
  const w = game();
  run(`S.pr={last:1,asked:[],wait:0,id:1}`);
  run(`chainUse(0,${w},0)`);
  assert.match(shown, /Activar con X=4/);
  run(`xSet(1);xOk()`);
  assert.match(shown, /Elige objetivo/);
  run(`tgDone(${run(`TGL.findIndex(t=>t.t==='p'&&t.q===1)`)})`);
  assert.equal(run(`S.stack[0].e.X`), 1);
});
