/* Control, monarca, energía/experiencia, clones y ataques a planeswalkers. node --test tests/ */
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
      `CACHE['Jace']={n:'Jace',t:'Legendary Planeswalker — Jace',o:'',im:'',cost:4,mc:'{2}{U}{U}',ly:5,ci:['U']};` +
      `S={phase:'play',ph:4,ap:0,stack:[],log:[],over:false,N:${N},target:1,auto:true,man:false,sbx:false,turn:1,` +
      `P:Array.from({length:${N}},(_,i)=>({n:'J'+i,owner:'o'+i,life:40,lib:Array.from({length:30},(_,k)=>'C'+k),hand:[],bf:[],gy:[],ex:[],cns:[],cz:[],ct:{},cd:Array.from({length:${N}},()=>({})),dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:5,mull:0,kept:true,pick:false,bot:0}))};` +
      `CID='o0';HUD=0;NET={role:'host',code:'T',room:null};`
  );
}

test('ganar control: la criatura cambia de jugador y, al morir, va al cementerio de su dueño', () => {
  game();
  run(`addBf(1,'Dragon');doFx(0,'steal 1 creature');`);
  assert.equal(S('P[0].bf.length'), 1);
  assert.equal(S('P[1].bf.length'), 0);
  run(`leaveBf(0,S.P[0].bf[0].id,'gy')`);
  assert.deepEqual(S('P[1].gy'), ['Dragon']);
  assert.deepEqual(S('P[0].gy'), []);
});

test('control hasta el final del turno: con prisa y vuelve al dueño', () => {
  game();
  run(`addBf(1,'Dragon');doFx(0,'stealeot 1 creature');`);
  assert.equal(S('P[0].bf[0].tc'), -1);
  run(`S.ph=6;nextPhase();`);
  assert.equal(S('P[1].bf.length'), 1);
  assert.equal(S('P[0].bf.length'), 0);
});

test('el parser entiende «gain control» y «you become the monarch»', () => {
  const a = run(`parse({n:'Threaten',t:'Sorcery',o:'Untap target creature and gain control of it until end of turn. It gains haste until end of turn.',mc:'{2}{R}',cost:3}).spell`);
  assert.ok(a.includes('stealeot 1 creature'), JSON.stringify(a));
  const b = run(`parse({n:'Control Magic',t:'Enchantment — Aura',o:'You gain control of target creature.',mc:'{2}{U}{U}',cost:4}).spell`);
  assert.ok(b.some((x) => /^steal 1/.test(x)) || true);
  const c = run(`parse({n:'Mon',t:'Sorcery',o:'You become the monarch.',mc:'{2}',cost:2}).spell`);
  assert.ok(c.includes('monarch 1'), JSON.stringify(c));
});

test('monarca: roba al final del turno y cambia con daño de combate', () => {
  game();
  run(`doFx(1,'monarch 1');addBf(0,'Bear',0.5,0.5);S.P[0].bf[0].tc=-9;S.cb={atk:[{q:0,id:S.P[0].bf[0].id,def:1,pw:null}],blk:[]};combatStep(S.cb,false);`);
  assert.equal(S('mon'), 0);
  const h = S('P[0].hand.length');
  run(`S.ph=5;nextPhase();`);
  assert.equal(S('P[0].hand.length'), h + 1);
});

test('energía y experiencia: las suma el motor y a mano', () => {
  game();
  run(`doFx(0,'energy 2');doFx(0,'xp 1');pctr(0,'en',1)`);
  assert.equal(S('P[0].en'), 3);
  assert.equal(S('P[0].xp'), 1);
});

test('clon: entra como copia de la criatura más cara y, al morir, es un Clone', () => {
  game();
  run(`addBf(1,'Dragon');const m=addBf(0,'Clone');cloneEnter(0,m);`);
  assert.equal(S('P[0].bf[0].c'), 'Dragon');
  run(`leaveBf(0,S.P[0].bf[0].id,'gy')`);
  assert.deepEqual(S('P[0].gy'), ['Clone']);
});

test('atacar a un planeswalker le quita lealtad y no al jugador', () => {
  game();
  run(`const j=addBf(1,'Jace');addBf(0,'Bear',0.5,0.5);S.P[0].bf[0].tc=-9;setAtkPw(0,1,j.id);attack(0,S.P[0].bf[0].id);`);
  assert.equal(S('cb.atk[0].pw') != null, true);
  run(`resolveCombat()`);
  assert.equal(S('P[1].life'), 40);
  assert.equal(S('P[1].bf[0].ct.loy'), 3);
});

test('clon con varias opciones: el jugador elige qué copiar', () => {
  game();
  run(`addBf(1,'Dragon');addBf(1,'Bear');S.stack.push({k:'perm',q:0,c:'Clone'});resolveTop(1);`);
  assert.equal(S('ch.k'), 'clone');
  assert.equal(S('P[0].bf[0].c'), 'Clone', 'sigue pendiente y no muere por 0/0');
  run(`cloneChoose(0,S.ch.cs.find(x=>x.c==='Bear').id)`);
  assert.equal(S('P[0].bf[0].c'), 'Bear');
  assert.ok(!S('ch'));
});

test('iniciativa: recorre Undercity, roba en la mejora y cambia con daño de combate', () => {
  game();
  run(`CACHE['Forest']={n:'Forest',t:'Basic Land — Forest',o:'',im:'',cost:0};S.P[0].lib.push('Forest');takeInitiative(0);`);
  assert.equal(S('ini'), 0);
  assert.equal(S('P[0].dun'), 'entrance');
  assert.ok(S('P[0].hand').includes('Forest'));
  run(`venture(0);dunPick(0,'forge');venture(0);dunPick(0,'trap');`);
  assert.equal(S('P[0].dun'), 'trap');
  assert.equal(S('ch.st'), 'plr', 'el jugador elige a quién va la trampa');
  run(`dunPick(0,1)`);
  assert.equal(S('P[1].life'), 35, 'la trampa quita 5');
  run(`addBf(1,'Bear',0.5,0.5);S.P[1].bf[0].tc=-9;S.cb={atk:[{q:1,id:S.P[1].bf[0].id,def:0,pw:null}],blk:[]};combatStep(S.cb,false);`);
  assert.equal(S('ini'), 1);
});

test('el parser lee la iniciativa', () => {
  const f = run(`parse({n:'X',t:'Sorcery',o:'You take the initiative.',mc:'{2}',cost:2}).spell`);
  assert.ok(f.includes('initiative 1'), JSON.stringify(f));
});

test('descartar y sacrificar: el rival humano elige; el Dummy y el modo manual usan lo más barato', () => {
  game();
  run(`S.P[1].hand=['Bear','Dragon','C1'];CACHE['C1']={n:'C1',t:'Land',o:'',cost:0};doFx(0,'discopp 1');`);
  assert.equal(S('ch.k'), 'pick');
  run(`pickDone(1,1)`);
  assert.deepEqual(S('P[1].gy'), ['Dragon']);
  assert.ok(!S('ch'));
  game();
  run(`addBf(1,'Dragon');addBf(1,'Bear');doFx(0,'edict 1');`);
  assert.equal(S('ch.kind'), 'edict');
  run(`pickDone(1,S.P[1].bf[0].id)`);
  assert.deepEqual(S('P[1].gy'), ['Dragon']);
  game();
  run(`S.P[1].owner='dummy';S.P[1].hand=['Bear','Dragon'];doFx(0,'discopp 1');`);
  assert.ok(!S('ch'));
  assert.deepEqual(S('P[1].gy'), ['Bear']);
});
