/* Correcciones de reglas de Commander: eliminación, comandante, veneno, leyenda, turnos extra, APNAP. node --test tests/ */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');
const ctx = loadModules(undefined, { render() {}, toast() {}, hidePop() {}, modal() {} });
const run = (c) => norm(vm.runInContext(c, ctx));

function game(N = 3) {
  run(
    `CACHE['Cmdr']={n:'Cmdr',t:'Legendary Creature — Elf',o:'',im:'',cost:3,mc:'{2}{G}',pt:'3/3',ci:['G']};` +
      `CACHE['Bear']={n:'Bear',t:'Creature — Bear',o:'',im:'',cost:2,mc:'{1}{G}',pt:'2/2',ci:['G']};` +
      `CACHE['Zed']={n:'Zed',t:'Legendary Creature — Elf',o:'',im:'',cost:2,mc:'{1}{G}',pt:'1/1',ci:['G']};` +
      `CACHE['Pox']={n:'Pox',t:'Creature — Horror',o:'Infect',im:'',cost:2,mc:'{1}{B}',pt:'3/3',ci:['B']};` +
      `CACHE['Blood Artist']={n:'Blood Artist',t:'Creature',o:'Whenever Blood Artist or another creature dies, target player loses 1 life and you gain 1 life.',im:'',cost:2,mc:'{1}{B}',pt:'0/1',ci:['B']};` +
      `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:${N},target:1,auto:true,man:false,sbx:false,turn:1,` +
      `P:Array.from({length:${N}},(_,i)=>({n:'J'+i,owner:'o'+i,life:40,lib:Array.from({length:30},(_,k)=>'C'+k),hand:[],bf:[],gy:[],ex:[],cns:i==0?['Cmdr']:[],cz:i==0?['Cmdr']:[],ct:{},cd:Array.from({length:${N}},()=>({})),dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:0,mull:0,kept:true,pick:false,bot:0}))};` +
      `CID='o0';HUD=0;NET={role:'host',code:'T',room:null};`
  );
}
const S = (e) => run('S.' + e);

test('un jugador eliminado pierde sus permanentes y sus disparadores', () => {
  game();
  run(`addBf(1,'Bear');addBf(1,'Blood Artist');S.P[1].life=0;chk();`);
  assert.equal(S('P[1].dead'), true);
  assert.equal(S('P[1].bf.length'), 0);
  run(`addBf(0,'Bear');leaveBf(0,S.P[0].bf[0].id,'gy');`);
  assert.equal(S('P[0].life'), 40, 'el Blood Artist del eliminado ya no drena');
});

test('robar con la biblioteca vacía elimina sin tocar la vida', () => {
  game();
  run(`S.P[2].lib=[];draw(2);`);
  assert.equal(S('P[2].dead'), true);
  assert.equal(S('P[2].life'), 40);
});

test('10 contadores de veneno eliminan; infectar da veneno en vez de vida', () => {
  game();
  run(`addBf(0,'Pox',0.5,0.5);S.P[0].bf[0].tc=-9;S.cb={atk:[{q:0,id:S.P[0].bf[0].id,def:1}],blk:[]};combatStep(S.cb,false);`);
  assert.equal(S('P[1].psn'), 3);
  assert.equal(S('P[1].life'), 40);
  run(`psn(1,7)`);
  assert.equal(S('P[1].dead'), true);
});

test('el comandante descartado vuelve a la zona de mando; con la opción apagada se queda', () => {
  game();
  run(`S.P[0].cz=[];S.P[0].hand.push('Cmdr');discardN(0,1);`);
  assert.deepEqual(S('P[0].cz'), ['Cmdr']);
  assert.deepEqual(S('P[0].gy'), []);
  game();
  run(`S.P[0].cza=false;S.P[0].cz=[];const m=addBf(0,'Cmdr');leaveBf(0,m.id,'gy');`);
  assert.deepEqual(S('P[0].gy'), ['Cmdr']);
  run(`moveZ(0,'gy',0,'cz')`);
  assert.deepEqual(S('P[0].cz'), ['Cmdr']);
});

test('una ficha copia del comandante no cuenta como daño de comandante', () => {
  game();
  run(`addBf(0,'Cmdr',0.5,0.5);const t=S.P[0].bf[0];t.tok=1;t.tc=-9;S.cb={atk:[{q:0,id:t.id,def:1}],blk:[]};combatStep(S.cb,false);`);
  assert.deepEqual(S('P[1].cd[0]'), {});
});

test('regla de la leyenda: el jugador elige cuál conserva', () => {
  game();
  run(`addBf(0,'Zed');addBf(0,'Zed');sba();`);
  assert.equal(S('ch.k'), 'legend');
  assert.equal(S("P[0].bf.filter(m=>m.c==='Zed').length"), 2, 'hasta que elige no cae ninguna');
  const ids = S('ch.ids'),
    old = Math.min(...ids);
  run(`legendPick(0,${old})`);
  assert.equal(S("P[0].bf.filter(m=>m.c==='Zed').length"), 1);
  assert.equal(S("P[0].bf.find(m=>m.c==='Zed').id"), old, 'conserva la que eligió (la antigua)');
  assert.equal(S('P[0].gy.length'), 1);
  assert.ok(!S('ch'));
});

test('regla de la leyenda: el Dummy conserva la más nueva', () => {
  game();
  run(`S.P[0].owner='dummy';addBf(0,'Zed');addBf(0,'Zed');sba();`);
  assert.ok(!S('ch'));
  assert.equal(S("P[0].bf.filter(m=>m.c==='Zed').length"), 1);
  assert.equal(S('P[0].gy.length'), 1);
});

test('turno extra: el mismo jugador juega otra vez', () => {
  game();
  run(`doFx(0,'xturn 1');S.ph=6;nextPhase();`);
  assert.equal(S('ap'), 0);
  assert.equal(S('turn'), 2);
  run(`S.ph=6;nextPhase();`);
  assert.equal(S('ap'), 1);
});

test('el parser entiende «take an extra turn after this one»', () => {
  const fx = run(`parse({n:'Time Warp',t:'Sorcery',o:'Target player takes an extra turn after this one.',mc:'{3}{U}{U}',cost:5}).spell`);
  assert.ok(fx.includes('xturn 1'), JSON.stringify(fx));
});

test('doAct ignora acciones de quien no es dueño del asiento y de espectadores', () => {
  game();
  run(`doAct('o1','adj',[0,-10])`);
  assert.equal(S('P[0].life'), 40);
  run(`doAct('intruso','setAuto',[false])`);
  assert.equal(S('auto'), true);
});
