/* Servidor de salas (sin la dependencia «ws»: se simula): el código es la contraseña.
   Publicar → lista pública sin código · unirse sin/ con mal código → «badcode» y nada de la sala llega · freno de intentos. */
const test = require('node:test'),
  assert = require('node:assert/strict');
const Module = require('module');
const EventEmitter = require('events');

class FakeWS extends EventEmitter {
  constructor() {
    super();
    this.readyState = 1;
    this.out = [];
    this.codes = undefined;
  }
  send(d) {
    this.out.push(JSON.parse(d));
  }
  ping() {}
  terminate() {}
}
class FakeServer extends EventEmitter {
  constructor() {
    super();
    this.clients = new Set();
  }
}
const real = Module.prototype.require;
Module.prototype.require = function (id) {
  return id === 'ws' ? { WebSocketServer: FakeServer } : real.apply(this, arguments);
};
const { wss } = require('../server/index.js');
Module.prototype.require = real;

let n = 0;
function client(cid, ip) {
  const ws = new FakeWS();
  wss.clients.add(ws);
  wss.emit('connection', ws, { socket: { remoteAddress: ip || '10.0.0.' + ++n } });
  const say = (msg) => ws.emit('message', Buffer.from(JSON.stringify({ id: Math.random(), from: cid, msg })), false);
  return { ws, say, got: (t) => ws.out.filter((o) => o.msg.t === t).map((o) => o.msg) };
}

const room = (rid, seats) => ({ rid, name: 'Sala secreta', n: 4, open: true, seats: seats || [{ owner: 'host', name: 'Ana', dn: 'M', cmd: 'C' }] });

test('publicar: los demás reciben la vista pública SIN el código, y quien pide la lista tampoco lo ve', () => {
  const host = client('host'),
    other = client('otro'),
    late = client('tarde');
  host.say({ t: 'room', code: 'CLAVE9', room: room('abcdefgh') });
  const r = other.got('room')[0];
  assert.equal(r.room.rid, 'abcdefgh');
  assert.equal(JSON.stringify(other.ws.out).includes('CLAVE9'), false);
  late.say({ t: 'rooms?' });
  assert.ok(late.got('room').length >= 1);
  assert.equal(JSON.stringify(late.ws.out).includes('CLAVE9'), false);
});

test('unirse con código correcto llega al anfitrión; con código incorrecto recibe badcode y no oye la sala', () => {
  const host = client('h2'),
    ok = client('g-ok'),
    bad = client('g-bad');
  host.say({ t: 'room', code: 'PUERTA', room: room('hhhhhhhh', [{ owner: 'h2', name: 'H' }]) });
  bad.say({ t: 'join', code: 'PUERT1', cid: 'g-bad', name: 'Mal' });
  assert.equal(bad.got('badcode').length, 1);
  assert.equal(host.got('join').length, 0, 'el anfitrión no recibe el intento fallido');
  ok.say({ t: 'join', code: 'PUERTA', cid: 'g-ok', name: 'Bien' });
  assert.equal(host.got('join').length, 1);
  assert.equal(ok.got('badcode').length, 0);
  /* el estado de la sala solo llega a quien entró; quien falló no oye nada */
  host.say({ t: 'state', code: 'PUERTA', to: 'g-ok', S: {} });
  assert.equal(ok.got('state').length, 1);
  assert.equal(bad.got('state').length, 0);
  /* mensajes de la sala (act) con código malo ni se encaminan */
  bad.say({ t: 'act', code: 'PUERT1', cid: 'g-bad', fn: 'x', a: [] });
  assert.equal(host.got('act').length, 0);
  /* y con código bueno sí */
  ok.say({ t: 'act', code: 'PUERTA', cid: 'g-ok', fn: 'x', a: [] });
  assert.equal(host.got('act').length, 1);
});

test('unirse a un código que no existe: badcode, sin efectos', () => {
  const g = client('g3');
  g.say({ t: 'join', code: 'NOEXIST', cid: 'g3', name: 'X' });
  assert.equal(g.got('badcode').length, 1);
  assert.equal(g.ws.codes.has('NOEXIST'), false, 'no queda suscrito a esa sala');
});

test('freno: tras demasiados códigos malos desde la misma IP se avisa de «demasiados intentos»', () => {
  const g = client('g4', '203.0.113.9');
  for (let i = 0; i < 10; i++) g.say({ t: 'join', code: 'MALO' + i + 'XX', cid: 'g4', name: 'X' });
  g.say({ t: 'join', code: 'MALO99', cid: 'g4', name: 'X' });
  const b = g.got('badcode');
  assert.equal(b.length, 11);
  assert.equal(!!b[10].rate, true);
  /* aunque acierte, mientras esté bloqueada no entra */
  const host = client('h5');
  host.say({ t: 'room', code: 'BUENA1', room: room('ooooooo5', [{ owner: 'h5', name: 'H' }]) });
  g.say({ t: 'join', code: 'BUENA1', cid: 'g4', name: 'X' });
  assert.equal(host.got('join').length, 0);
});

test('solo el anfitrión puede cerrar o mandar estado; un intruso no puede secuestrar el código', () => {
  const host = client('h6'),
    intruso = client('i6');
  host.say({ t: 'room', code: 'DUENO1', room: room('ooooooo6', [{ owner: 'h6', name: 'H' }]) });
  intruso.say({ t: 'room', code: 'DUENO1', room: room('xxxxxxx6') });
  intruso.say({ t: 'closed', code: 'DUENO1' });
  assert.equal(host.got('closed').length, 0);
  const listed = client('l6');
  listed.say({ t: 'rooms?' });
  assert.equal(listed.got('room').filter((x) => x.room.rid === 'xxxxxxx6').length, 0);
});

test('al desconectarse el anfitrión se anuncia el cierre por su id público', () => {
  const host = client('h7'),
    watcher = client('w7');
  host.say({ t: 'room', code: 'CIERRE', room: room('ooooooo7', [{ owner: 'h7', name: 'H' }]) });
  host.ws.emit('close');
  const c = watcher.got('roomClosed');
  assert.equal(c.length, 1);
  assert.equal(c[0].rid, 'ooooooo7');
  assert.equal(JSON.stringify(c).includes('CIERRE'), false);
});

test('playmats: «mat» solo de quien está en la sala; «mats» solo del anfitrión; llegan solo a la sala', () => {
  const host = client('hm'),
    guest = client('gm'),
    stranger = client('sm');
  host.say({ t: 'room', code: 'MATS77', room: room('matsroom', [{ owner: 'hm', name: 'A', dn: 'M', cmd: 'C' }]) });
  guest.say({ t: 'join', code: 'MATS77', rid: 'matsroom', cid: 'gm', name: 'B', deck: {} });
  stranger.say({ t: 'mat', code: 'MATS77', mat: { src: 'x' } });
  assert.equal(host.got('mat').length, 0, 'un ajeno no puede meter playmats en la sala');
  guest.say({ t: 'mat', code: 'MATS77', mat: { src: 'x' } });
  assert.equal(host.got('mat').length, 1, 'el invitado llega al anfitrión');
  assert.equal(stranger.got('mat').length, 0);
  guest.say({ t: 'mats', code: 'MATS77', M: { gm: { src: 'x' } } });
  assert.equal(host.got('mats').length, 0, 'un invitado no puede repartir «mats»');
  host.say({ t: 'mats', code: 'MATS77', M: { hm: { src: 'x' } } });
  assert.equal(guest.got('mats').length, 1, 'el anfitrión sí');
  assert.equal(stranger.got('mats').length, 0);
});
