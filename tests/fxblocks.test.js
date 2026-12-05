/* Efectos por bloques: compilar, maná personalizado, mezclar con lo del sistema, pasar lo entendido a bloques,
   votación (partida activa) y sandbox sin votación, carpeta de guardados y exportar/importar. */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');
const el = () => ({ classList: { add() {}, remove() {}, toggle() {} }, set innerHTML(v) {}, get innerHTML() { return ''; }, style: {}, dataset: {} });
const ctx = loadModules(['utils', 'storage', 'data', 'bracket', 'parser', 'fxblocks', 'keywords', 'targeting', 'combat', 'engine'], {
  render() {},
  toast() {},
  hidePop() {},
});
const run = (c) => norm(vm.runInContext(c, ctx));
vm.runInContext('render=()=>{}', ctx);
const card = (n, t, o, mc) => run(`CACHE[${JSON.stringify(n)}]=${JSON.stringify({ n, t, o: o || '', im: '', mc: mc || '' })};PAR={};FXDB={};delete FXUSR[${JSON.stringify(n)}]`);
const game = (bf, owners) =>
  run(
    `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:${owners.length},man:false,pr:null,fxa:[],fv:null,sbx:${owners.sbx ? 1 : 0},P:${JSON.stringify(
      owners.map((o, i) => ({ n: 'J' + i, owner: o, life: 40, lib: ['Isla', 'Isla', 'Isla', 'Isla'], hand: [], bf: i ? [] : bf.map((c, k) => ({ id: k + 1, c, tap: false, tc: 1, x: 0, y: 0, ct: {} })), gy: [], ex: [], cns: ['Cmd'], cz: [], ct: {}, cd: [{}], dead: false, mana: { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }, tn: 3 }))
    )}};HUD=0;CID='o0';NET={role:'host',code:'T',room:null};FXAPPLIED.clear();FXSAV=[]`
  );

card('Isla', 'Basic Land — Island', '{T}: Add {U}.');
card('Cmd', 'Legendary Creature', '');
card('Rara', 'Artifact', 'Whenever a creature frobnicates, shuffle the quux into the zorb.');
card('Pieza', 'Artifact', '');
card('Boo', 'Creature — Elf', 'Whenever Boo enters the battlefield, draw a card.', '{1}{G}');

test('compilar: disparador, hechizo y habilidad activada con costes', () => {
  const c = run(`fxbCompile([
    {id:'a',w:'etb',sc:'self',ft:'',it:0,may:0,acts:[{v:'draw',n:2},{v:'token',n:1,tk:'Treasure'}]},
    {id:'b',w:'cast',sc:'mine',ft:'Instant|Sorcery',it:0,may:1,acts:[{v:'gain',n:3}]},
    {id:'c',w:'spell',acts:[{v:'dmgany',n:4,ty:'any'},{v:'token',n:2,tk:'Criatura',pt:'1/1',nm:'Soldier'}]},
    {id:'d',w:'act',tap:1,mc:'2R',life:1,sac:0,uq:0,sorc:0,acts:[{v:'destroy',ty:'artifact'}]},
    {id:'e',w:'pw',d:-2,acts:[{v:'scry',n:2}]}
  ])`);
  assert.deepEqual(c.tr[0], { on: 'etb', self: 1, fx: ['draw 2', 'token 1 - Treasure'] });
  assert.deepEqual(c.tr[1], { on: 'cast', mine: 1, spell: 'Instant|Sorcery', may: 1, fx: ['gain 3'] });
  assert.deepEqual(c.spell, ['dmgany 4 any', 'token 2 1/1 Soldier']);
  assert.equal(c.ab[0].cost, '{2}{R}');
  assert.equal(c.ab[0].tap, true);
  assert.equal(c.ab[0].life, 1);
  assert.deepEqual(c.ab[0].fx, ['destroy 1 artifact']);
  assert.equal(c.ab[1].k, 'pw');
  assert.equal(c.ab[1].d, -2);
});

test('toda acción del catálogo produce un verbo que el motor conoce', () => {
  const vs = run(`FXB_V.map(v=>v.fx(fxbAct(v.id)))`);
  assert.ok(vs.length > 40);
  vs.forEach((f) => assert.ok(run(`/'${f.split(' ')[0]}'/.test(doFx.toString()+doFx2.toString())`), 'verbo sin manejar: ' + f));
});

test('carta sin interpretar + bloque: deja de estar pendiente y el trigger se dispara', () => {
  game(['Rara'], ['o0', 'o1']);
  assert.equal(run(`isUnk('Rara')`), true);
  run(`fxbSet('Rara',[{id:'x',w:'draw',sc:'mine',ft:'',it:0,may:0,acts:[{v:'gain',n:5}]}],0,0)`);
  assert.equal(run(`isUnk('Rara')`), false);
  assert.equal(run(`info('Rara').tr.some(t=>t.on==='draw'&&t.fx[0]==='gain 5')`), true);
  const life0 = run('S.P[0].life');
  run(`emit({type:'draw',p:0})`);
  run(`resolveTop()`);
  assert.equal(run('S.P[0].life'), life0 + 5);
});

test('añadir suma a lo que entendió; reemplazar quita lo expresable', () => {
  card('Boo', 'Creature — Elf', 'Whenever Boo enters the battlefield, draw a card.', '{1}{G}');
  run(`fxbSet('Boo',[{id:'x',w:'dies',sc:'self',ft:'',it:0,may:0,acts:[{v:'gain',n:1}]}],0,0)`);
  assert.deepEqual(run(`info('Boo').tr.map(t=>t.on).sort()`), ['dies', 'etb']);
  run(`fxbSet('Boo',[{id:'x',w:'dies',sc:'self',ft:'',it:0,may:0,acts:[{v:'gain',n:1}]}],1,0)`);
  assert.deepEqual(run(`info('Boo').tr.map(t=>t.on)`), ['dies']);
});

test('pasar lo que entendió el sistema a bloques y volver a compilarlo da lo mismo', () => {
  card('Boo', 'Creature — Elf', 'Whenever Boo enters the battlefield, draw a card.', '{1}{G}');
  const orig = run(`info('Boo').tr`);
  const bl = run(`fxbFromInfo('Boo')`);
  assert.equal(bl.length, 1);
  assert.equal(bl[0].w, 'etb');
  assert.equal(bl[0].acts[0].v, 'draw');
  const back = run(`fxbCompile(${JSON.stringify(bl)}).tr`);
  assert.deepEqual(back[0].fx, orig[0].fx);
  assert.equal(back[0].self, 1);
});

test('efecto desconocido para fxbParseFx se conserva como «raw»', () => {
  const a = run(`fxbParseFx('tutor %7B%7D')`);
  assert.equal(a.v, 'raw');
  assert.deepEqual(run(`fxbFxOf({acts:[fxbParseFx('tutor %7B%7D')]})`), ['tutor %7B%7D']);
});

test('maná por bloques: colores fijos, cualquier color, por cada X y requisito', () => {
  card('Fuente', 'Artifact', '');
  game(['Fuente', 'Isla', 'Isla', 'Isla'], ['o0']);
  run(`fxbSet('Fuente',[{id:'m',w:'mana',mk:'fixed',alts:['WWU','C'],per:'',req:0,rty:'land',dmg:1,life:0,sac:0,note:''}],0,0)`);
  let sg = run(`mSegs('Fuente',S.P[0],S.P[0].bf[0])`);
  assert.equal(sg.length, 1);
  assert.deepEqual(sg[0].alts, [['W', 'W', 'U'], ['C']]);
  assert.equal(sg[0].dmg, 1);
  /* girar la carta da el maná elegido */
  run(`act('tap',0,1,'WWU',0,null)`);
  assert.equal(run('S.P[0].mana.W'), 2);
  assert.equal(run('S.P[0].mana.U'), 1);
  /* por cada tierra */
  run(`fxbSet('Fuente',[{id:'m',w:'mana',mk:'fixed',alts:['G'],per:'land',req:0,rty:'land',dmg:0,life:0,sac:0,note:''}],0,0)`);
  sg = run(`mSegs('Fuente',S.P[0],S.P[0].bf[0])`);
  assert.deepEqual(sg[0].alts, [['G', 'G', 'G']]);
  /* requisito: 4 o más tierras (solo hay 3) → no da maná */
  run(`fxbSet('Fuente',[{id:'m',w:'mana',mk:'any',n:2,one:1,cols:'5',per:'',req:4,rty:'land',dmg:0,life:0,sac:0,note:''}],0,0)`);
  assert.equal(run(`mSegs('Fuente',S.P[0],S.P[0].bf[0])`).length, 0);
  run(`fxbSet('Fuente',[{id:'m',w:'mana',mk:'any',n:2,one:1,cols:'cmd',per:'',req:3,rty:'land',dmg:0,life:0,sac:0,note:''}],0,0)`);
  sg = run(`mSegs('Fuente',S.P[0],S.P[0].bf[0])`);
  assert.equal(sg[0].kind, 'any');
  assert.equal(sg[0].n, 2);
});

test('maná por bloques: «quitar el maná leído» reemplaza el del texto', () => {
  card('Anillo', 'Artifact', '{T}: Add {C}{C}.');
  game(['Anillo'], ['o0']);
  run(`fxbSet('Anillo',[{id:'m',w:'mana',mk:'fixed',alts:['R'],per:'',req:0,rty:'land',dmg:0,life:0,sac:0,note:''}],0,0)`);
  assert.equal(run(`mSegs('Anillo',S.P[0],S.P[0].bf[0])`).length, 2);
  run(`fxbSet('Anillo',[{id:'m',w:'mana',mk:'fixed',alts:['R'],per:'',req:0,rty:'land',dmg:0,life:0,sac:0,note:''}],1,1)`);
  const sg = run(`mSegs('Anillo',S.P[0],S.P[0].bf[0])`);
  assert.equal(sg.length, 1);
  assert.deepEqual(sg[0].alts, [['R']]);
});

test('habilidad activada por bloques: se activa con useAb y resuelve', () => {
  card('Pieza', 'Artifact', '');
  game(['Pieza'], ['o0']);
  run(`fxbSet('Pieza',[{id:'a',w:'act',tap:1,mc:'',life:0,sac:0,uq:0,sorc:0,acts:[{v:'gain',n:4}]}],0,0)`);
  assert.equal(run(`abOf(0,S.P[0].bf[0]).length`), 1);
  run(`useAb(0,1,0)`);
  run(`resolveTop()`);
  assert.equal(run('S.P[0].life'), 44);
});

test('partida activa: hay votación y se aplica solo al aprobar todos', () => {
  card('Pieza', 'Artifact', '');
  game(['Pieza'], ['o0', 'o1']);
  const bl = [{ id: 'a', w: 'etb', sc: 'self', ft: '', it: 0, may: 0, acts: [{ v: 'draw', n: 1 }] }];
  run(`fxbPropose(0,'Pieza',${JSON.stringify(bl)},0,0,'idv')`);
  assert.equal(run('!!S.fv'), true);
  assert.equal(run(`!!FXUSR['Pieza']`), false, 'sin votos no se aplica');
  run(`fxbVote(1,0)`);
  assert.equal(run('S.fv'), null);
  assert.equal(run(`!!FXUSR['Pieza']`), false, 'rechazado: no se aplica');
  run(`fxbPropose(0,'Pieza',${JSON.stringify(bl)},0,0,'idv2')`);
  run(`fxbVote(1,1)`);
  assert.equal(run('S.fv'), null);
  assert.equal(run(`info('Pieza').tr.length`), 1);
});

test('un solo jugador humano: se aprueba al proponer', () => {
  card('Pieza', 'Artifact', '');
  game(['Pieza'], ['o0']);
  run(`fxbPropose(0,'Pieza',[{id:'a',w:'spell',acts:[{v:'draw',n:1}]}],0,0,'solo')`);
  assert.equal(run('S.fv'), null);
  assert.equal(run(`info('Pieza').spell[0]`), 'draw 1');
});

test('sandbox: se aplica sin votación', () => {
  card('Pieza', 'Artifact', '');
  const ow = ['o0', 'dummy'];
  ow.sbx = 1;
  game(['Pieza'], ow);
  run(`fxbPropose(0,'Pieza',[{id:'a',w:'spell',acts:[{v:'gain',n:2}]}],0,0,'sb')`);
  assert.equal(run('S.fv'), null);
  assert.equal(run(`info('Pieza').spell[0]`), 'gain 2');
});

test('guardados: se guardan, se marcan aplicados, se exportan e importan', () => {
  card('Pieza', 'Artifact', 'Nada');
  game(['Pieza'], ['o0']);
  run(`fxbSave('Pieza',[{id:'a',w:'spell',acts:[{v:'draw',n:3}]}],0,0,'borrador','g1')`);
  assert.equal(run('FXSAV.length'), 1);
  run(`fxbPropose(0,'Pieza',FXSAV[0].bl,0,0,'g1')`);
  assert.equal(run('FXSAV[0].st'), 'aplicado');
  const ex = run('fxbExport()');
  assert.equal(ex.items[0].card, 'Pieza');
  assert.deepEqual(ex.items[0].compilado.spell, ['draw 3']);
  assert.match(ex.items[0].descripcion[0], /robas 3/);
  run('FXSAV=[]');
  assert.equal(run(`fxbImport(${JSON.stringify(JSON.stringify(ex))})`), 1);
  assert.equal(run('FXSAV[0].n'), 'Pieza');
  assert.equal(run(`fxbImport('no es json')`), -1);
});

/* ===== Ajustes de los bloques: solo lo que tiene sentido en cada evento, «al salir del campo» y condiciones ===== */
const trig = (w, extra) => `fxbSet('Pieza',[Object.assign({id:'x',w:'${w}',sc:'self',ft:'',it:0,may:0,acts:[{v:'gain',n:5}]},${JSON.stringify(extra || {})})],0,0)`;
const fires = (ev) => {
  run(`S.stack=[]`);
  run(`emit(${JSON.stringify(ev)})`);
  return run('S.stack.length');
};

test('ajustes por evento: «esta carta» o un filtro de tipo ya no apagan un disparador de fase, robar o lanzar', () => {
  game(['Pieza'], ['o0', 'o1']);
  run(trig('upkeep'));
  assert.equal(fires({ type: 'upkeep', p: 0 }), 1, 'mantenimiento con «esta carta» (ajuste heredado) se lee como «en tu turno»');
  assert.equal(fires({ type: 'upkeep', p: 1 }), 0, 'no en el turno del rival');
  run(trig('upkeep', { sc: 'any' }));
  assert.equal(fires({ type: 'upkeep', p: 1 }), 1, '«en el turno de cualquiera»');
  run(trig('draw', { sc: 'mine', ft: 'cre' }));
  assert.equal(fires({ type: 'draw', p: 0 }), 1, 'robar no tiene tipo de carta: el filtro no cuenta');
  run(trig('gain', { sc: 'any' }));
  assert.equal(fires({ type: 'gain', p: 1 }), 1, 'cualquier jugador gana vida');
  run(trig('cast', { sc: 'mine', ft: 'Instant|Sorcery' }));
  assert.equal(fires({ type: 'cast', p: 0, c: 'Pieza' }), 0, 'un artefacto no es instantáneo ni conjuro');
});

test('las opciones que ofrece cada evento no incluyen ajustes imposibles', () => {
  assert.deepEqual(run(`fxbEvc('upkeep').sc.map(x=>x[0])`), ['mine', 'any']);
  assert.deepEqual(run(`fxbEvc('draw')`).ft, false);
  assert.deepEqual(run(`fxbEvc('etb').sc.map(x=>x[0])`), ['self', 'mine', 'mineother', 'any']);
  assert.deepEqual(run(`fxbEvc('cast').sc.map(x=>x[0])`), ['mine', 'any']);
});

test('al salir del campo: cualquier zona o solo una (cementerio, exilio, mano)', () => {
  card('Pieza', 'Artifact', '');
  const leave = (to) => {
    game(['Pieza'], ['o0', 'o1']);
    run(`S.stack=[]`);
    run(`leaveBf(0,1,'${to}')`);
    return run('S.stack.filter(x=>x.k==="trig").length');
  };
  run(trig('leaves'));
  ['gy', 'ex', 'hand'].forEach((z) => assert.equal(leave(z), 1, 'a ' + z));
  run(trig('leaves', { to: 'ex' }));
  assert.equal(leave('ex'), 1);
  assert.equal(leave('gy'), 0);
  assert.equal(leave('hand'), 0);
  assert.equal(run(`fxbCompile([{w:'leaves',sc:'self',to:'gy',acts:[{v:'draw',n:1}]}]).tr[0].to`), 'gy');
});

test('condiciones: turno, permanentes controladas, vida y una vez por turno', () => {
  game(['Pieza', 'Pieza', 'Pieza'], ['o0', 'o1']);
  run(trig('attack', { tn: 'mine' }));
  assert.equal(fires({ type: 'attack', p: 0, c: 'Pieza', id: 1 }), 1);
  run(`S.ap=1`);
  assert.equal(fires({ type: 'attack', p: 0, c: 'Pieza', id: 1 }), 0, 'solo en mi turno');
  run(trig('attack', { tn: 'opp' }));
  assert.equal(fires({ type: 'attack', p: 0, c: 'Pieza', id: 1 }), 1, 'solo en el turno de un rival');
  run(`S.ap=0`);
  run(trig('attack', { ctn: 3, cty: 'artifact' }));
  assert.equal(fires({ type: 'attack', p: 0, c: 'Pieza', id: 1 }), 1, 'controlo 3 artefactos');
  run(trig('attack', { ctn: 4, cty: 'artifact' }));
  assert.equal(fires({ type: 'attack', p: 0, c: 'Pieza', id: 1 }), 0, 'me falta uno');
  run(trig('attack', { lfo: 'le', lfn: 10 }));
  assert.equal(fires({ type: 'attack', p: 0, c: 'Pieza', id: 1 }), 0, 'vida 40 > 10');
  run(`S.P[0].life=10`);
  assert.equal(fires({ type: 'attack', p: 0, c: 'Pieza', id: 1 }), 1, 'vida 10 ≤ 10');
  run(trig('attack', { lfo: 'ge', lfn: 20 }));
  assert.equal(fires({ type: 'attack', p: 0, c: 'Pieza', id: 1 }), 0, 'vida 10 < 20');
  run(`S.P[0].life=40`);
  run(`S.turn=1`);
  run(trig('attack', { once: 1 }));
  run(`S.stack=[]`);
  run(`emit({type:'attack',p:0,c:'Pieza',id:1});emit({type:'attack',p:0,c:'Pieza',id:1})`);
  assert.equal(run('S.stack.length'), 1, 'una vez por turno');
  run(`S.turn=2;emit({type:'attack',p:0,c:'Pieza',id:1})`);
  assert.equal(run('S.stack.length'), 2, 'al turno siguiente vuelve a disparar');
});

test('habilidad activada con condiciones: turno, una vez por turno y descripción', () => {
  card('Pieza', 'Artifact', '');
  game(['Pieza'], ['o0', 'o1']);
  run(`S.turn=1`);
  run(`fxbSet('Pieza',[{id:'a',w:'act',tap:0,uq:0,mc:'',life:0,sac:0,sorc:0,tn:'mine',once:1,acts:[{v:'gain',n:2}]}],0,0)`);
  const idx = run(`abOf(0,S.P[0].bf[0]).findIndex(a=>a.user)`);
  run(`S.ap=1`);
  const l0 = run('S.P[0].life');
  run(`useAb(0,1,${idx},null,1)`);
  assert.equal(run('S.stack.length'), 0, 'fuera de mi turno no se activa');
  run(`S.ap=0;S.ph=3;S.pr=null`);
  run(`useAb(0,1,${idx},null,1)`);
  assert.equal(run('S.stack.length'), 1, 'en mi turno sí');
  run(`S.stack=[];S.pr=null`);
  run(`useAb(0,1,${idx},null,1)`);
  assert.equal(run('S.stack.length'), 0, 'solo una vez por turno');
  run(`S.turn=2;S.pr=null`);
  run(`useAb(0,1,${idx},null,1)`);
  assert.equal(run('S.stack.length'), 1, 'otro turno, otra vez');
  assert.match(run(`fxbDesc({w:'act',tn:'mine',once:1,ctn:2,cty:'Elf',lfo:'le',lfn:5,acts:[{v:'gain',n:1}]})`), /solo en mi turno.*2 o más Elf.*5.*una vez por turno/);
  assert.equal(l0, 40);
});

test('condiciones y salida se conservan al pasar lo que entendió el sistema a bloques y al volver a compilar', () => {
  card('Pieza', 'Artifact', '');
  run(`fxbSet('Pieza',[{id:'x',w:'leaves',sc:'self',ft:'',it:0,may:0,to:'ex',tn:'mine',ctn:2,cty:'land',lfo:'ge',lfn:7,once:1,acts:[{v:'draw',n:1}]}],0,0)`);
  const bl = run(`fxbFromInfo('Pieza')`);
  const b = bl.find((x) => x.w === 'leaves');
  assert.deepEqual([b.to, b.tn, b.ctn, b.cty, b.lfo, b.lfn, b.once], ['ex', 'mine', 2, 'land', 'ge', 7, 1]);
});

test('nuevas acciones: pierdes vida y sacrificar esta carta', () => {
  game(['Pieza'], ['o0', 'o1']);
  run(trig('etb', { acts: [{ v: 'loseme', n: 3 }] }));
  run(`S.stack=[];emit({type:'etb',p:0,c:'Pieza',id:1})`);
  run(`resolveTop()`);
  assert.equal(run('S.P[0].life'), 37);
  run(trig('upkeep', { sc: 'mine', acts: [{ v: 'sacself' }] }));
  run(`S.stack=[];emit({type:'upkeep',p:0})`);
  run(`resolveTop()`);
  assert.equal(run('S.P[0].bf.length'), 0, 'la carta se sacrifica a sí misma');
});

/* ===== condiciones extra: fase, combate, pila, campo, zonas, vida, comandante, esta carta ===== */
const cx = (...l) => ({ cx: l });
const atk = () => fires({ type: 'attack', p: 0, c: 'Pieza', id: 1 });

test('condiciones extra: fase y paso', () => {
  game(['Pieza'], ['o0', 'o1']);
  const cases = [
    [{ k: 'ph', v: 'main1' }, { 3: 1, 4: 0, 5: 0 }],
    [{ k: 'ph', v: 'main' }, { 3: 1, 4: 0, 5: 1 }],
    [{ k: 'ph', v: 'combat' }, { 3: 0, 4: 1, 5: 0 }],
    [{ k: 'ph', v: 'combat', neg: 1 }, { 3: 1, 4: 0, 5: 1 }],
    [{ k: 'ph', v: 'end' }, { 3: 0, 6: 1 }],
  ];
  cases.forEach(([x, exp]) => {
    run(trig('attack', cx(x)));
    Object.entries(exp).forEach(([ph, n]) => {
      run(`S.ph=${ph}`);
      assert.equal(atk(), n, JSON.stringify(x) + ' en fase ' + ph);
    });
  });
  run(`S.ph=3`);
  run(trig('attack', cx({ k: 'stk' })));
  assert.equal(atk(), 1, 'pila vacía');
  run(`S.stack=[{k:'trig'}]`);
  run(`emit({type:'attack',p:0,c:'Pieza',id:1})`);
  run(trig('attack', cx({ k: 'stk', neg: 1 })));
  run(`S.stack=[{k:'trig'}];emit({type:'attack',p:0,c:'Pieza',id:1})`);
  assert.equal(run('S.stack.length'), 2, 'con la pila ocupada solo dispara «pila no vacía»');
  run(trig('attack', cx({ k: 'myturn' })));
  assert.equal(atk(), 1);
  run(`S.ap=1`);
  assert.equal(atk(), 0, 'no es mi turno');
  run(`S.ap=0`);
});

test('condiciones extra: combate', () => {
  game(['Pieza'], ['o0', 'o1']);
  run(trig('attack', cx({ k: 'cbany' })));
  run(`S.cb=null`);
  assert.equal(atk(), 0, 'sin combate');
  run(`S.cb={atk:[{q:0,id:1,def:1}],blk:[]}`);
  assert.equal(atk(), 1, 'hay atacantes');
  run(trig('attack', cx({ k: 'cbself' })));
  assert.equal(atk(), 1, 'esta carta ataca');
  run(`S.cb={atk:[{q:0,id:9,def:1}],blk:[]}`);
  assert.equal(atk(), 0, 'ataca otra carta');
  run(trig('attack', cx({ k: 'cbme' })));
  assert.equal(atk(), 0, 'no me atacan a mí');
  run(`S.cb={atk:[{q:1,id:9,def:0}],blk:[]}`);
  assert.equal(atk(), 1, 'me atacan');
  run(trig('attack', cx({ k: 'cbblk' })));
  run(`S.cb={atk:[],blk:[{q:0,b:1,a:5}]}`);
  assert.equal(atk(), 1, 'esta carta bloquea');
  run(`S.cb=null`);
});

test('condiciones extra: campo propio y rival, con cantidad, filtro de giradas y «NO»', () => {
  card('Art', 'Artifact', '');
  game(['Pieza', 'Art', 'Art'], ['o0', 'o1']);
  run(`S.P[0].bf[1].tap=true`);
  run(trig('attack', cx({ k: 'bf', w: 'me', op: 'ge', n: 2, ty: 'artifact' })));
  assert.equal(atk(), 1, '3 artefactos ≥ 2');
  run(trig('attack', cx({ k: 'bf', w: 'me', op: 'eq', n: 3, ty: 'artifact' })));
  assert.equal(atk(), 1, 'exactamente 3');
  run(trig('attack', cx({ k: 'bf', w: 'me', op: 'le', n: 2, ty: 'artifact' })));
  assert.equal(atk(), 0, 'como mucho 2: no');
  run(trig('attack', cx({ k: 'bf', w: 'me', op: 'ge', n: 2, ty: 'untapped artifact' })));
  assert.equal(atk(), 1, '2 artefactos enderezados (Pieza + Art)');
  run(trig('attack', cx({ k: 'bf', w: 'me', op: 'ge', n: 2, ty: 'tapped artifact' })));
  assert.equal(atk(), 0, 'solo 1 girado');
  run(trig('attack', cx({ k: 'bf', w: 'me', op: 'ge', n: 4, ty: '' })));
  assert.equal(atk(), 0, 'sin tipo cuenta todas las permanentes (3)');
  run(trig('attack', cx({ k: 'bf', w: 'me', op: 'ge', n: 3, ty: '' })));
  assert.equal(atk(), 1);
  /* rivales */
  run(trig('attack', cx({ k: 'bf', w: 'any', op: 'ge', n: 1, ty: 'creature' })));
  assert.equal(atk(), 0, 'ningún rival tiene criaturas');
  run(`S.P[1].bf.push({id:50,c:'Cmd',tap:false,tc:1,x:0,y:0,ct:{}})`);
  assert.equal(atk(), 1, 'un rival controla una criatura');
  run(trig('attack', cx({ k: 'bf', w: 'any', op: 'ge', n: 1, ty: 'creature', neg: 1 })));
  assert.equal(atk(), 0, 'NO (algún rival controla una criatura)');
  run(trig('attack', cx({ k: 'bf', w: 'all', op: 'le', n: 0, ty: 'land' })));
  assert.equal(atk(), 1, 'todos los rivales controlan 0 tierras');
  run(`S.P[1].bf=[]`);
});

test('condiciones extra: zonas, vida y comandante', () => {
  card('Art', 'Artifact', '');
  game(['Pieza'], ['o0', 'o1']);
  run(`S.P[0].gy=['Art','Isla','Isla'];S.P[0].hand=['Isla'];S.P[1].hand=['Isla','Isla','Isla']`);
  run(trig('attack', cx({ k: 'gy', w: 'me', op: 'ge', n: 3 })));
  assert.equal(atk(), 1, '3 cartas en el cementerio');
  run(trig('attack', cx({ k: 'gy', w: 'me', op: 'ge', n: 2, ty: 'land' })));
  assert.equal(atk(), 1, '2 tierras en el cementerio');
  run(trig('attack', cx({ k: 'gy', w: 'me', op: 'ge', n: 2, ty: 'artifact' })));
  assert.equal(atk(), 0, 'solo 1 artefacto');
  run(trig('attack', cx({ k: 'hand', w: 'me', op: 'le', n: 1 })));
  assert.equal(atk(), 1, 'mano de 1');
  run(trig('attack', cx({ k: 'hand', w: 'all', op: 'ge', n: 3 })));
  assert.equal(atk(), 1, 'todos los rivales con 3+ cartas');
  run(trig('attack', cx({ k: 'lib', w: 'me', op: 'eq', n: 4 })));
  assert.equal(atk(), 1, 'biblioteca de 4');
  run(trig('attack', cx({ k: 'ex', w: 'me', op: 'ge', n: 1 })));
  assert.equal(atk(), 0, 'exilio vacío');
  run(trig('attack', cx({ k: 'life', w: 'any', op: 'le', n: 10 })));
  assert.equal(atk(), 0);
  run(`S.P[1].life=8`);
  assert.equal(atk(), 1, 'un rival con 8 de vida');
  run(trig('attack', cx({ k: 'mostlife' })));
  assert.equal(atk(), 1, 'tengo más vida (40 vs 8)');
  run(trig('attack', cx({ k: 'leastlife' })));
  assert.equal(atk(), 0);
  run(trig('attack', cx({ k: 'cmdz' })));
  run(`S.P[0].cz=['Cmd']`);
  assert.equal(atk(), 1, 'comandante en la zona de mando');
  run(trig('attack', cx({ k: 'cmdbf' })));
  assert.equal(atk(), 0);
  run(`S.P[0].cz=[];S.P[0].bf.push({id:7,c:'Cmd',tap:false,tc:1,x:0,y:0,ct:{}})`);
  assert.equal(atk(), 1, 'comandante en el campo');
  run(trig('attack', cx({ k: 'cmdtax', op: 'ge', n: 2 })));
  assert.equal(atk(), 0);
  run(`S.P[0].ct={Cmd:2}`);
  assert.equal(atk(), 1, 'lanzado 2 veces');
});

test('condiciones extra: esta carta (girada, contadores) y combinadas con las de siempre', () => {
  game(['Pieza'], ['o0', 'o1']);
  run(trig('attack', cx({ k: 'tapped' })));
  assert.equal(atk(), 0);
  run(`S.P[0].bf[0].tap=true`);
  assert.equal(atk(), 1, 'girada');
  run(trig('attack', cx({ k: 'ctr', op: 'ge', n: 2, ty: 'charge' })));
  assert.equal(atk(), 0);
  run(`S.P[0].bf[0].ct={charge:2}`);
  assert.equal(atk(), 1, '2 contadores de carga');
  run(trig('attack', Object.assign({ tn: 'mine' }, cx({ k: 'ph', v: 'main1' }, { k: 'ctr', op: 'ge', n: 3, ty: 'charge' }))));
  assert.equal(atk(), 0, 'todas deben cumplirse: faltan contadores');
  run(`S.P[0].bf[0].ct={charge:3}`);
  assert.equal(atk(), 1, 'turno + fase + contadores');
  run(`S.ph=5`);
  assert.equal(atk(), 0, 'cambia la fase');
});

test('condiciones extra: habilidad activada, lealtad y maná', () => {
  card('Pieza', 'Artifact', '');
  game(['Pieza'], ['o0', 'o1']);
  run(`S.turn=1`);
  run(`fxbSet('Pieza',[{id:'a',w:'act',tap:0,uq:0,mc:'',life:0,sac:0,sorc:0,tn:'',cx:[{k:'hand',w:'me',op:'ge',n:2}],acts:[{v:'gain',n:2}]}],0,0)`);
  const idx = run(`abOf(0,S.P[0].bf[0]).findIndex(a=>a.user)`);
  run(`S.ap=0;S.ph=3;S.pr=null;S.stack=[]`);
  run(`useAb(0,1,${idx},null,1)`);
  assert.equal(run('S.stack.length'), 0, 'mano vacía: no se activa');
  run(`S.P[0].hand=['Isla','Isla']`);
  run(`useAb(0,1,${idx},null,1)`);
  assert.equal(run('S.stack.length'), 1, 'con 2 cartas en mano sí');
  /* lealtad */
  card('Pieza', 'Planeswalker', '');
  run(`S.stack=[];S.pr=null;S.P[0].hand=[];S.P[0].bf[0].ct={loy:5};S.P[0].bf[0].pwt=null`);
  run(`fxbSet('Pieza',[{id:'p',w:'pw',d:1,cx:[{k:'ph',v:'main2'}],acts:[{v:'gain',n:1}]}],0,0)`);
  const ip = run(`abOf(0,S.P[0].bf[0]).findIndex(a=>a.user)`);
  run(`S.ph=3;useAb(0,1,${ip},null,1)`);
  assert.equal(run('S.stack.length'), 0, 'solo en Principal 2');
  run(`S.ph=5;S.pr=null;useAb(0,1,${ip},null,1)`);
  assert.equal(run('S.stack.length'), 1, 'en Principal 2 sí');
  /* maná */
  card('Pieza', 'Artifact', '');
  run(`fxbSet('Pieza',[{id:'m',w:'mana',mk:'fixed',alts:['G'],n:1,one:0,cols:'5',per:'',req:0,rty:'land',dmg:0,life:0,sac:0,note:'',cx:[{k:'myturn'}]}],0,0)`);
  const segs = () => run(`fxbManaSegs('Pieza',S.P[0],S.P[0].bf[0]).length`);
  run(`S.ap=0`);
  assert.equal(segs(), 1, 'mi turno: da maná');
  run(`S.ap=1`);
  assert.equal(segs(), 0, 'turno rival: no da maná');
  run(`S.ap=0`);
  assert.match(run(`fxbDesc({w:'mana',mk:'fixed',alts:['G'],cx:[{k:'myturn'}]})`), /solo si es tu turno/);
});

test('condiciones extra: descripción, limpieza de datos raros y ida y vuelta a bloques', () => {
  const d = run(`fxbDesc({w:'etb',sc:'self',cx:[{k:'ph',v:'combat'},{k:'bf',w:'any',op:'ge',n:3,ty:'creature'},{k:'gy',w:'me',op:'le',n:2,neg:1},{k:'stk'}],acts:[{v:'draw',n:1}]})`);
  assert.match(d, /solo si la fase actual es Combate/);
  assert.match(d, /solo si algún rival controla al menos 3 creature/);
  assert.match(d, /solo si NO tienes como mucho 2 cartas en el cementerio/);
  assert.match(d, /solo si la pila está vacía/);
  const c = run(`fxbCxClean([{k:'nada'},null,{k:'bf',w:'raro',op:'zz',n:-4,ty:'  creature  '},{k:'ph',v:'inventada'},{k:'life',w:'all',op:'le',n:'12'}])`);
  assert.deepEqual(c, [
    { k: 'bf', w: 'me', op: 'ge', n: 1, ty: 'creature' },
    { k: 'ph', v: 'untap' },
    { k: 'life', w: 'all', op: 'le', n: 12 },
  ]);
  assert.equal(run(`fxbCxClean(new Array(30).fill({k:'stk'})).length`), 12, 'máximo 12 condiciones');
  card('Pieza', 'Artifact', '');
  run(`fxbSet('Pieza',[{id:'x',w:'leaves',sc:'self',ft:'',it:0,may:0,to:'',tn:'',ctn:0,cty:'creature',lfo:'',lfn:20,once:0,cx:[{k:'ph',v:'end'},{k:'hand',w:'me',op:'ge',n:4}],acts:[{v:'draw',n:1}]}],0,0)`);
  const b = run(`fxbFromInfo('Pieza')`).find((x) => x.w === 'leaves');
  assert.deepEqual(b.cx, [{ k: 'ph', v: 'end' }, { k: 'hand', w: 'me', op: 'ge', n: 4 }]);
  assert.deepEqual(run(`fxbCompile([{w:'etb',sc:'self',cx:[{k:'stk'}],acts:[{v:'draw',n:1}]}]).tr[0].cond`), { x: [{ k: 'stk' }] });
  assert.equal(run(`fxbCompile([{w:'etb',sc:'self',cx:[],acts:[{v:'draw',n:1}]}]).tr[0].cond`), undefined, 'sin condiciones no añade cond');
});
