/* Salas: el código es la contraseña. La lista pública nunca lo lleva, el servidor exige el código correcto para unirse
   y frena a quien prueba códigos; el cliente muestra la lista con filtros y pide el código al unirse. */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { Rooms, Guard, publicView } = require('../server/rooms');
const { loadModules, norm } = require('../tools/load-modules');

const room = (rid, extra) => Object.assign({ rid, name: 'Sala X', n: 4, open: true, seats: [{ owner: 'a1', name: 'Ana', dn: 'Mazo', cmd: 'Atraxa, Praetors\' Voice' }] }, extra);

test('servidor: la vista pública no lleva el código', () => {
  const r = new Rooms();
  const pub = r.upsert({ cid: 'a1' }, 'SECRETO1', room('abcdefgh'));
  assert.equal(pub.rid, 'abcdefgh');
  assert.equal(JSON.stringify(pub).includes('SECRETO1'), false);
  assert.equal(JSON.stringify(r.list()).includes('SECRETO1'), false);
  assert.equal(r.list()[0].seats[0].name, 'Ana');
});

test('servidor: validación del código, rid, duplicados y límite', () => {
  const r = new Rooms(2);
  const w1 = { cid: 'a' },
    w2 = { cid: 'b' };
  assert.equal(r.upsert(w1, 'abc', room('abcdefgh')), null, 'código corto o en minúsculas');
  assert.equal(r.upsert(w1, 'ABCD', room('xx')), null, 'rid inválido');
  assert.ok(r.upsert(w1, 'ABCD', room('abcdefgh')));
  assert.equal(r.upsert(w2, 'ABCD', room('zzzzzzzz')), null, 'código de otro anfitrión');
  assert.equal(r.upsert(w2, 'EFGH', room('abcdefgh')), null, 'rid repetido');
  assert.ok(r.upsert(w2, 'EFGH', room('qqqqqqqq')));
  assert.equal(r.upsert({ cid: 'c' }, 'IJKL', room('wwwwwwww')), null, 'límite de salas');
});

test('servidor: has() es la comprobación de contraseña y cerrar devuelve el rid', () => {
  const r = new Rooms(),
    w = { cid: 'a' };
  r.upsert(w, 'CLAVE9', room('abcdefgh'));
  assert.equal(r.has('CLAVE9'), true);
  assert.equal(r.has('CLAVE8'), false);
  assert.equal(r.has(undefined), false);
  assert.deepEqual(r.closeBySocket(w), ['abcdefgh']);
  assert.equal(r.has('CLAVE9'), false);
});

test('servidor: caducidad devuelve rid', () => {
  const r = new Rooms(5, 1000);
  r.upsert({ cid: 'a' }, 'CLAVE9', room('abcdefgh'));
  assert.deepEqual(r.sweep(Date.now() + 5000), ['abcdefgh']);
});

test('servidor: el freno bloquea tras demasiados intentos y se libera con el tiempo', () => {
  const g = new Guard(3, 1000),
    t0 = 1000000;
  assert.equal(g.blocked('ip', t0), false);
  g.fail('ip', t0);
  g.fail('ip', t0);
  assert.equal(g.blocked('ip', t0), false);
  g.fail('ip', t0);
  assert.equal(g.blocked('ip', t0 + 10), true);
  assert.equal(g.blocked('otra', t0 + 10), false);
  assert.equal(g.blocked('ip', t0 + 1500), false);
});

test('publicView recorta y sanea', () => {
  const p = publicView({ name: 'x'.repeat(100), n: 99, seats: Array(20).fill({ owner: 'o', name: 'n' }), open: 1 }, 'abcdefgh');
  assert.equal(p.name.length, 40);
  assert.equal(p.n, 8);
  assert.equal(p.seats.length, 8);
});

/* ---------- cliente ---------- */
let shown = {};
const el = (id) => ({
  classList: { add() {}, remove() {}, toggle() {} },
  set innerHTML(v) {
    shown[id] = v;
  },
  get innerHTML() {
    return shown[id] || '';
  },
  set textContent(v) {
    shown[id + '#t'] = v;
  },
  get textContent() {
    return shown[id + '#t'] || '';
  },
  value: '',
  checked: false,
  focus() {},
  style: {},
  dataset: {},
});
const els = {};
const sent = [];
const ctx = loadModules(['utils', 'storage', 'data', 'bracket', 'parser', 'fxblocks', 'keywords', 'targeting', 'combat', 'engine', 'net', 'ui', 'fxeditor'], {
  render() {},
  matShare() {},
  toast(m) {
    shown.toast = m;
  },
  hidePop() {},
  setInterval() {},
  window: { addEventListener() {}, crypto: require('crypto').webcrypto },
  document: {
    getElementById: (id) => els[id] || (els[id] = el(id)),
    addEventListener() {},
    querySelectorAll: () => [],
    querySelector: () => el('q'),
    createElement: () => el('c'),
  },
});
const run = (c) => norm(vm.runInContext(c, ctx));
vm.runInContext('render=()=>{}', ctx);
Object.assign(ctx, { SENT: sent, TOASTS: shown });
vm.runInContext('send=(m)=>SENT.push(m);toast=(m)=>{TOASTS.toast=m}', ctx);

test('cliente: los códigos son de 6 caracteres válidos y los ids públicos son distintos del código', () => {
  const c = run('newCode()');
  assert.match(c, /^[A-Z2-9]{6}$/);
  assert.match(run('newRid()'), /^[a-z2-9]{8}$/);
  assert.equal(run(`cleanCode(' ab-c12 ')`), 'ABC12');
  assert.equal(run(`CODE_RE.test('ABC')`), false);
  assert.equal(run(`CODE_RE.test('ABCD')`), true);
});

test('cliente: lo que se publica de la sala no lleva el código; con servidor solo viaja en el mensaje al servidor', () => {
  sent.length = 0;
  run(`NET={role:'host',code:'CLAVE9',room:{code:'CLAVE9',rid:'abcdefgh',name:'Mi sala',n:4,open:true,man:false,seats:[{owner:CID,name:'Ana',deck:{name:'Mazo',cmd:'Atraxa'}}]}}`);
  assert.equal(JSON.stringify(run(`pub(NET.room)`)).includes('CLAVE9'), false);
  run('WS=null;pubRoom()');
  assert.equal(JSON.stringify(sent[0]).includes('CLAVE9'), false, 'sin servidor no se filtra a las otras pestañas');
  run('WS={readyState:1};pubRoom()');
  assert.equal(sent[1].code, 'CLAVE9');
  assert.equal(sent[1].room.rid, 'abcdefgh');
  assert.equal(JSON.stringify(sent[1].room).includes('CLAVE9'), false);
});

test('cliente: la lista muestra las salas abiertas sin su código y con filtros', () => {
  run(`ROOMS={};cur='join'`);
  const now = Date.now();
  run(`ROOMS.aaaaaaaa={rid:'aaaaaaaa',name:'Sala de Ana',n:4,open:true,man:false,ts:${now},seats:[{owner:'x1',name:'Ana',dn:'Mazo',cmd:'Atraxa, Voz'}]}`);
  run(`ROOMS.bbbbbbbb={rid:'bbbbbbbb',name:'Sala llena',n:2,open:true,man:true,ts:${now},seats:[{owner:'x2',name:'Beto'},{owner:'x3',name:'Caro'}]}`);
  run(`ROOMS.cccccccc={rid:'cccccccc',name:'Vieja',n:4,open:true,ts:${now - 60000},seats:[{owner:'x4',name:'Dani'}]}`);
  els.rq = el('rq');
  els.rall = el('rall');
  run('renderRooms()');
  assert.match(shown.rl, /Sala de Ana/);
  assert.match(shown.rl, /Atraxa/);
  assert.match(shown.rl, /Anfitrión: Ana/);
  assert.doesNotMatch(shown.rl, /Sala llena/, 'las llenas se ocultan por defecto');
  assert.doesNotMatch(shown.rl, /Vieja/, 'las que dejaron de anunciarse no salen');
  assert.match(shown['rcnt#t'], /1 abiertas/);
  /* el clic lleva a pedir el código, no a entrar */
  assert.match(shown.rl, /joinDlg\('','aaaaaaaa'\)/);
  els.rall.checked = true;
  run('renderRooms()');
  assert.match(shown.rl, /Sala llena/);
  assert.match(shown.rl, /Llena/);
  els.rq.value = 'beto';
  run('renderRooms()');
  assert.doesNotMatch(shown.rl, /Sala de Ana/);
  assert.match(shown.rl, /Sala llena/);
  els.rq.value = 'zzz';
  run('renderRooms()');
  assert.match(shown.rl, /ninguna sala coincide|Ninguna sala coincide/i);
});

test('cliente: elegir una sala de la lista pide el código (contraseña) y el mazo', () => {
  run(`ROOMS.aaaaaaaa.ts=Date.now();joinDlg('','aaaaaaaa')`);
  assert.match(shown.mdb, /id="jpw"/);
  assert.match(shown.mdb, /Sala de Ana/);
  assert.match(shown.mdb, /type="password"/);
  /* con código ya escrito arriba no vuelve a pedirlo */
  run(`joinDlg('CLAVE9')`);
  assert.doesNotMatch(shown.mdb, /id="jpw"/);
  assert.match(shown.mdb, /CLAVE9/);
});

test('cliente: un código inválido no envía nada; uno válido manda el join con el código', async () => {
  run(`decks=[{id:1,name:'M',cmd:'Atraxa',cards:{}}];selDeck=1;NET={role:'none',code:'',room:null};prof='Yo';WS={readyState:1}`);
  sent.length = 0;
  await vm.runInContext(`doJoin('ab')`, ctx);
  assert.equal(sent.length, 0);
  assert.match(shown.toast, /4 a 12/);
  vm.runInContext(`doJoin('clave9','aaaaaaaa')`, ctx);
  const j = sent.find((m) => m.t === 'join');
  assert.equal(j.code, 'CLAVE9');
  assert.equal(j.rid, 'aaaaaaaa');
  assert.equal(run('NET.role'), 'guest');
});

test('cliente: «código incorrecto» del servidor te saca del intento', () => {
  run(`NET={role:'guest',code:'MALO12',rid:null,room:null};cur='join';S=null`);
  run(`onMsg({t:'badcode',to:CID},'server')`);
  assert.equal(run('NET.role'), 'none');
  assert.match(shown.toast, /Código incorrecto/);
  run(`NET={role:'guest',code:'MALO12',rid:null,room:null}`);
  run(`onMsg({t:'badcode',to:CID,rate:1},'server')`);
  assert.match(shown.toast, /Demasiados intentos/);
});

test('cliente: el anfitrión avisa «código incorrecto» a quien entra por el id público con otra contraseña; con la buena entra', () => {
  sent.length = 0;
  run(`S=null;NET={role:'host',code:'CLAVE9',room:{code:'CLAVE9',rid:'abcdefgh',name:'Mi sala',n:4,open:true,seats:[{owner:CID,name:'Ana',deck:{name:'Mazo',cmd:'Atraxa'}}]}};renderRoom=()=>{};0`);
  run(`onMsg({t:'join',code:'OTRA77',rid:'abcdefgh',cid:'zz',name:'Zed',deck:{name:'D',cmd:'C'}},'zz')`);
  assert.equal(run('NET.room.seats.length'), 1);
  assert.ok(sent.some((m) => m.t === 'badcode' && m.to === 'zz'));
  run(`onMsg({t:'join',code:'CLAVE9',rid:'abcdefgh',cid:'zz',name:'Zed',deck:{name:'D',cmd:'C'}},'zz')`);
  assert.equal(run('NET.room.seats.length'), 2);
});

test('cliente: el invitado entra al recibir la sala donde figura su plaza', () => {
  run(`NET={role:'guest',code:'CLAVE9',rid:null,room:null};cur='join';S=null;go=()=>{};renderRoom=()=>{};0`);
  run(`onMsg({t:'room',room:{rid:'abcdefgh',name:'X',n:2,open:true,seats:[{owner:'host1',name:'H'},{owner:CID,name:'Yo'}]}},'host1')`);
  assert.equal(run('NET.rid'), 'abcdefgh');
  assert.equal(run('NET.room.seats.length'), 2);
});
