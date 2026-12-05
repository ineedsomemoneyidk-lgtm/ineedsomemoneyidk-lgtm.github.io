/* Pestaña de efectos: el HTML del editor por bloques se genera para todos los tipos de bloque y de acción, y la lista
   «Sin automatizar» ya no trae los selectores de definir. */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');
let shown = '';
const el = () => ({ classList: { add() {}, remove() {}, toggle() {} }, set innerHTML(v) { shown = v; }, get innerHTML() { return ''; }, style: {}, dataset: {}, scrollTop: 0 });
const ctx = loadModules(['utils', 'storage', 'data', 'bracket', 'parser', 'fxblocks', 'keywords', 'targeting', 'combat', 'engine', 'ui', 'fxeditor'], {
  render() {},
  toast() {},
  hidePop() {},
  document: { getElementById: () => el(), addEventListener() {}, querySelectorAll: () => [], querySelector: () => el(), createElement: () => el() },
  window: {},
});
const run = (c) => norm(vm.runInContext(c, ctx));
vm.runInContext('render=()=>{}', ctx);
run(`CACHE['Rara']={n:'Rara',t:'Artifact',o:'Whenever a creature frobnicates, shuffle the quux.',im:'',mc:''};PAR={};FXDB={};
S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:1,man:false,pr:null,fxa:[],fv:null,P:[{n:'J',owner:'o0',life:40,lib:[],hand:[],bf:[{id:1,c:'Rara',tap:false,tc:1,x:0,y:0,ct:{}}],gy:[],ex:[],cns:[],cz:[],ct:{},cd:[{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:3}]};HUD=0;CID='o0';NET={role:'host',code:'T'}`);

test('lista «Sin automatizar»: la carta aparece y no hay selectores de definir', () => {
  run(`FXT='list';openFx()`);
  assert.match(shown, /Sin automatizar \(1\)/);
  assert.match(shown, /Rara/);
  assert.doesNotMatch(shown, /class="fw"/);
  assert.match(shown, /Editar…/);
});

test('editor: todos los tipos de bloque y todas las acciones se dibujan', () => {
  run(`fxeOpen('Rara')`);
  assert.match(shown, /Añadir efecto/);
  const html = run(`(()=>{
    FXED.bl=FXB_WHEN.map(w=>fxbNew(w[0]));
    FXED.bl.filter(b=>FXB_WK[b.w]!=='mana'&&FXB_WK[b.w]!=='spell').forEach(b=>b.acts=FXB_V.map(v=>fxbAct(v.id)).concat([{v:'raw',fx:'tutor x'}]));
    FXED.bl[0].acts=FXB_V.map(v=>fxbAct(v.id));
    openFx();return 1})()`);
  assert.equal(html, 1);
  assert.match(shown, /CUÁNDO/);
  assert.match(shown, /COSTE/);
  assert.match(shown, /LEALTAD/);
  assert.match(shown, /MANÁ/);
  assert.match(shown, /Aplicar \(pedir votación\)/);
  assert.match(shown, /tutor x/);
});

test('guardados: se listan con corregir y añadir por completo', () => {
  run(`fxbSave('Rara',[{id:'a',w:'spell',acts:[{v:'draw',n:2}]}],0,0,'borrador')`);
  run(`FXT='sav';openFx()`);
  assert.match(shown, /Corregir/);
  assert.match(shown, /Añadir por completo/);
  assert.match(shown, /robas 2/);
});

test('votación: aparece el aviso con Aprobar/Rechazar para el segundo jugador', () => {
  run(`S.P.push({n:'K',owner:'o1',life:40,lib:[],hand:[],bf:[],gy:[],ex:[],cns:[],cz:[],ct:{},cd:[{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:3});S.N=2;CID='o1';fxbPropose(0,'Rara',[{id:'v',w:'spell',acts:[{v:'draw',n:1}]}],0,0,'vv');renderFv()`);
  assert.match(shown, /propone un efecto para Rara/);
  assert.match(shown, /Aprobar/);
  assert.match(shown, /Rechazar/);
});

test('editor: cada evento ofrece solo ajustes que pueden cumplirse; «salir del campo» pide destino; hay condiciones', () => {
  const blk = (w) => run(`(()=>{fxeOpen('Rara');FXED.bl=[fxbNew('${w}')];return fxeBlockHtml(FXED.bl[0],0)})()`);
  const upkeep = blk('upkeep'),
    draw = blk('draw'),
    leaves = blk('leaves'),
    act = blk('act');
  assert.doesNotMatch(upkeep, /de cualquier tipo/, 'mantenimiento: sin filtro de tipo');
  assert.doesNotMatch(upkeep.match(/fxeF\(0,'sc'[\s\S]*?<\/select>/)[0], /esta carta/, 'mantenimiento: sin «esta carta»');
  assert.match(upkeep, /en tu turno/);
  assert.doesNotMatch(draw, /de cualquier tipo/);
  assert.match(leaves, /encima de la biblioteca/, 'destino al salir');
  assert.match(leaves, /de cualquier tipo/);
  for (const h of [upkeep, leaves, act]) {
    assert.match(h, /SOLO SI/);
    assert.match(h, /solo en mi turno/);
    assert.match(h, /una vez por turno/);
  }
  /* cambiar el evento conserva las condiciones ya puestas */
  run(`(()=>{fxeOpen('Rara');FXED.bl=[fxbNew('etb')];FXED.bl[0].tn='mine';FXED.bl[0].once=1;fxeW(0,'upkeep')})()`);
  assert.deepEqual(run(`[FXED.bl[0].w,FXED.bl[0].tn,FXED.bl[0].once]`), ['upkeep', 'mine', 1]);
});

test('editor: condiciones extra (fase, campo, zonas…) se añaden, se editan y se quitan en todos los tipos de bloque', () => {
  const blk = (w) => run(`(()=>{fxeOpen('Rara');FXED.bl=[fxbNew('${w}')];return fxeBlockHtml(FXED.bl[0],0)})()`);
  for (const w of ['etb', 'act', 'pw', 'mana']) {
    const h = blk(w);
    assert.match(h, /CONDICIONES/, w);
    assert.match(h, /fxeCxAdd\(0\)/, w);
  }
  run(`(()=>{fxeOpen('Rara');FXED.bl=[fxbNew('etb')];fxeCxAdd(0);fxeCxKind(0,0,'bf');fxeCx(0,0,'w','any');fxeCx(0,0,'op','le');fxeCx(0,0,'n','2');fxeCx(0,0,'ty','land');fxeCx(0,0,'neg',1)})()`);
  assert.deepEqual(run(`FXED.bl[0].cx`), [{ k: 'bf', neg: 1, w: 'any', op: 'le', n: 2, ty: 'land' }]);
  const h = run(`fxeBlockHtml(FXED.bl[0],0)`);
  assert.match(h, /optgroup label="Fase y turno"/);
  assert.match(h, /optgroup label="Combate"/);
  assert.match(h, /optgroup label="Zonas"/);
  assert.match(h, /<option value="bf" selected>/);
  assert.match(h, /solo si NO algún rival controla como mucho 2 land/);
  run(`fxeCxKind(0,0,'ph')`);
  assert.deepEqual(run(`FXED.bl[0].cx`), [{ k: 'ph', neg: 1, v: 'untap' }], 'cambiar el tipo conserva el «NO»');
  /* cambiar el cuándo conserva las condiciones extra */
  run(`fxeW(0,'upkeep')`);
  assert.equal(run(`FXED.bl[0].cx.length`), 1);
  run(`fxeCxDel(0,0)`);
  assert.equal(run(`FXED.bl[0].cx.length`), 0);
});

test('«Todas las cartas»: una carta ya automatizada también se puede editar', () => {
  run(`CACHE['Oso']={n:'Oso',t:'Creature — Bear',o:'Flying',im:'',mc:'{1}{G}'};S.P[0].bf.push({id:2,c:'Oso',tap:false,tc:1,x:0.2,y:0,ct:{}})`);
  run(`FXT='all';openFx()`);
  assert.match(shown, /Todas las cartas/);
  assert.match(shown, /Oso/);
  assert.match(shown, /Rara/);
  assert.match(shown, /Editar…/);
  assert.match(shown, /automatizada/);
  run(`fxeOpen('Oso')`);
  assert.match(shown, /Añadir efecto/);
});

test('el botón 🧩 queda visible aunque no haya cartas pendientes', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'fxeditor.js'), 'utf8'),
    fn = src.slice(src.indexOf('function renderFxb'), src.indexOf('/* Lo que el intérprete'));
  assert.doesNotMatch(fn, /toggle\('hide'/);
  assert.match(fn, /remove\('hide'\)/);
  assert.doesNotMatch(require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8'), /id="fxb" class="hide"/);
});
