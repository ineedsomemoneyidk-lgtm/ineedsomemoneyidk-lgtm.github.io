/* Correcciones de la auditoría 0.8.9.5: validador, impuesto, comandante transformado, Infectar/Toque mortal, doble golpe, Amenaza. */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm'),
  fs = require('fs'),
  path = require('path');
const { loadModules, norm } = require('../tools/load-modules');
const ctx = loadModules(undefined, { render() {}, toast() {}, hidePop() {}, modal() {} });
const run = (c) => norm(vm.runInContext(c, ctx));
const S = (e) => run('S.' + e);

/* warns() vive en ui.js (que necesita el DOM): se extrae solo esa función */
const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
const m = ui.match(/function warns\(d\) \{[\s\S]*?\n\}\n/);
vm.runInContext(m[0], ctx);

function game(N = 2) {
  run(
    `CACHE['Bear']={n:'Bear',t:'Creature — Bear',o:'',im:'',cost:2,mc:'{1}{G}',pt:'2/2',ci:['G']};` +
      `CACHE['Wall']={n:'Wall',t:'Creature — Wall',o:'',im:'',cost:2,mc:'{1}{W}',pt:'2/5',ci:['W']};` +
      `CACHE['Viper']={n:'Viper',t:'Creature — Snake',o:'Infect',im:'',cost:2,mc:'{1}{G}',pt:'2/2',ci:['G']};` +
      `CACHE['Snake']={n:'Snake',t:'Creature — Snake',o:'Deathtouch',im:'',cost:1,mc:'{G}',pt:'1/1',ci:['G']};` +
      `CACHE['Charger']={n:'Charger',t:'Creature — Knight',o:'Double strike, trample',im:'',cost:3,mc:'{2}{R}',pt:'3/3',ci:['R']};` +
      `CACHE['Fierce']={n:'Fierce',t:'Creature — Ogre',o:'Menace',im:'',cost:3,mc:'{2}{R}',pt:'3/3',ci:['R']};` +
      `CACHE['Front']={n:'Front',t:'Legendary Creature — Human',o:'',im:'',cost:3,mc:'{2}{G}',pt:'2/2',ci:['G']};` +
      `CACHE['Back']={n:'Back',t:'Legendary Creature — Werewolf',o:'',im:'',cost:0,mc:'',pt:'4/4',ci:['G'],fr:'Front'};` +
      `S={phase:'play',ph:4,ap:0,stack:[],log:[],over:false,N:${N},target:1,auto:true,man:false,sbx:false,turn:1,` +
      `P:Array.from({length:${N}},(_,i)=>({n:'J'+i,owner:'o'+i,life:40,lib:Array.from({length:30},(_,k)=>'C'+k),hand:[],bf:[],gy:[],ex:[],cns:[],cz:[],ct:{},cd:Array.from({length:${N}},()=>({})),dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:5,mull:0,kept:true,pick:false,bot:0}))};` +
      `CID='o0';HUD=0;NET={role:'host',code:'T',room:null};`
  );
}

/* ----- validador ----- */
const cards = (list) =>
  run(
    `(()=>{${list
      .map(
        ([n, t, o, pw]) =>
          `CACHE[${JSON.stringify(n)}]={n:${JSON.stringify(n)},t:${JSON.stringify(t)},o:${JSON.stringify(o || '')},lg:'legal',ci:[],pw:${pw == null ? 'undefined' : JSON.stringify(pw)}};`
      )
      .join('')}})()`
  );
const W = (d) => run(`warns(${JSON.stringify(d)})`);
const single = (w) => w.filter((x) => /singleton/.test(x));

test('validador: las tierras básicas nevadas no cuentan como repetidas', () => {
  cards([['Snow-Covered Island', 'Basic Snow Land — Island'], ['Island', 'Basic Land — Island'], ['Snow-Covered Wastes', 'Basic Snow Land']]);
  const w = W({ cmd: null, cards: [{ n: 'Snow-Covered Island', q: 20 }, { n: 'Island', q: 10 }, { n: 'Snow-Covered Wastes', q: 3 }] });
  assert.deepEqual(single(w), []);
});

test('validador: la misma carta en dos líneas y el comandante dentro de las 99 se detectan', () => {
  cards([['Sol Ring', 'Artifact'], ['Boss', 'Legendary Creature — Human']]);
  const w1 = W({ cmd: 'Boss', cards: [{ n: 'Sol Ring', q: 1 }, { n: 'Sol Ring', q: 1 }] });
  assert.match(single(w1).join(), /Sol Ring/);
  const w2 = W({ cmd: 'Boss', cards: [{ n: 'Boss', q: 1 }] });
  assert.match(single(w2).join(), /Boss/);
});

test('validador: Vehículos y Naves legendarios con P/T pueden ser comandantes (903.3)', () => {
  cards([
    ['Shorikai', 'Legendary Artifact — Vehicle', 'Crew 2', '4'],
    ['Station', 'Legendary Artifact — Spacecraft', 'Station', '5'],
    ['NoPT', 'Legendary Artifact — Spacecraft', 'Station'],
    ['Plain', 'Legendary Artifact', ''],
  ]);
  const bad = (n) => W({ cmd: n, cards: [] }).filter((x) => /no puede ser comandante/.test(x)).length;
  assert.equal(bad('Shorikai'), 0);
  assert.equal(bad('Station'), 0);
  assert.equal(bad('NoPT'), 1);
  assert.equal(bad('Plain'), 1);
});

/* ----- impuesto de comandante ----- */
test('impuesto de comandante: solo desde la zona de mando', () => {
  game();
  run(`S.P[0].cns=['Front'];S.P[0].ct['Front']=2;S.P[0].cz=[];`);
  assert.equal(run(`costOf(0,'Front')[1]`), 0, 'desde la mano no hay impuesto');
  run(`S.P[0].cz=['Front'];`);
  assert.equal(run(`costOf(0,'Front')[1]`), 4, 'desde la zona de mando: 2 por cada lanzamiento previo');
});

/* ----- daño de comandante transformado ----- */
test('daño de comandante: sigue contando tras transformarse', () => {
  game();
  run(`S.P[0].cns=['Front'];addBf(0,'Back',0.5,0.5);S.P[0].bf[0].tc=-9;S.cb={atk:[{q:0,id:S.P[0].bf[0].id,def:1,pw:null}],blk:[]};combatStep(S.cb,false);`);
  assert.equal(S('P[1].life'), 36);
  assert.equal(S('P[1].cd[0]["Front"]'), 4);
});

/* ----- Infectar y Toque mortal ----- */
test('Infectar: el daño a una criatura son contadores −1/−1', () => {
  game();
  run(`addBf(0,'Viper',0.5,0.5);addBf(1,'Wall',0.5,0.5);S.P[0].bf[0].tc=-9;` +
    `S.cb={atk:[{q:0,id:S.P[0].bf[0].id,def:1,pw:null}],blk:[{q:1,b:S.P[1].bf[0].id,a:S.P[0].bf[0].id}]};combatStep(S.cb,false);`);
  assert.equal(S('P[1].bf[0].ct["-1/-1"]'), 2);
  assert.ok(!S('P[1].bf[0].dmg'), 'sin daño normal marcado');
});

test('Toque mortal: el daño que no es de combate también mata (dmgTo)', () => {
  game();
  run(`addBf(0,'Snake',0.5,0.5);addBf(1,'Wall',0.5,0.5);dmgTo(0,{t:'b',q:1,id:S.P[1].bf[0].id},1,'Snake');`);
  assert.equal(S('P[1].bf.length'), 0, 'el muro 2/5 muere con 1 de daño de toque mortal');
  game();
  run(`addBf(1,'Wall',0.5,0.5);dmgTo(0,{t:'b',q:1,id:S.P[1].bf[0].id},1,'Fuente sin toque mortal');`);
  assert.equal(S('P[1].bf.length'), 1);
});

/* ----- doble daño con reparto manual ----- */
test('doble daño: el segundo golpe no reusa el reparto del primero', () => {
  game();
  run(`(()=>{addBf(0,'Charger',0.5,0.5);addBf(1,'Wall',0.5,0.5);const a=S.P[0].bf[0],b=S.P[1].bf[0];a.tc=-9;` +
    `S.cb={atk:[{q:0,id:a.id,def:1,pw:null}],blk:[{q:1,b:b.id,a:a.id}],as:{[a.id]:{[b.id]:3,p:0}}};` +
    `combatStep(S.cb,true);combatStep(S.cb,false);})()`);
  /* Muro 2/5: 3 en el primer golpe; en el segundo bastan 2 de letal (muere) y el 1 sobrante pasa con Arrollar.
     Con el reparto reusado (3 + 0 al jugador) el jugador no recibía nada. */
  assert.equal(S('P[1].life'), 39);
  assert.equal(S('P[1].bf.length'), 0);
});

/* ----- Amenaza ----- */
test('Amenaza: un solo bloqueador se rechaza al pasar de fase y se puede retirar', () => {
  game();
  run(`(()=>{addBf(0,'Fierce',0.5,0.5);addBf(1,'Bear',0.5,0.5);const a=S.P[0].bf[0],b=S.P[1].bf[0];a.tc=-9;` +
    `S.cb={atk:[{q:0,id:a.id,def:1,pw:null}],blk:[{q:1,b:b.id,a:a.id}]};nextPhase();})()`);
  assert.equal(S('ph'), 4, 'no avanza');
  assert.equal(S('cb.blk.length'), 1, 'el bloqueo sigue declarado');
  run(`undoBlock(1,S.P[1].bf[0].id);`);
  assert.equal(S('cb.blk.length'), 0);
  run(`nextPhase();`);
  assert.notEqual(S('ph'), 4);
});

/* ----- red ----- */
test('doAct ignora nombres heredados de Object (constructor, __proto__…)', () => {
  game();
  const n = S('log.length');
  run(`doAct('o0','constructor',[]);doAct('o0','__proto__',[]);doAct('o0','toString',[]);`);
  assert.equal(S('log.length'), n);
});
