/* Playmat por jugador (online P2P simulado y editor).
   PeerJS se sustituye por una simulación local (BroadcastChannel) para no depender de internet.
   Ejecutar: node --test tests/browser/playmat.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', '..');
const MOCK_PEER = `
window.Peer = class {
  constructor(id) {
    this.id = id || 'g' + Math.random().toString(36).slice(2);
    this.h = {}; this.cs = {};
    this.ch = new BroadcastChannel('mockpeer');
    this.ch.onmessage = (e) => this.rx(e.data);
    setTimeout(() => this.emit('open', this.id), 5);
  }
  on(k, f) { this.h[k] = f; return this; }
  emit(k, v) { this.h[k] && this.h[k](v); }
  conn(remote, cid) {
    const peer = this, h = {};
    const c = { open: false, on(k, f) { h[k] = f; return c; }, emit(k, v) { h[k] && h[k](v); },
      send(d) { peer.ch.postMessage({ to: remote, from: peer.id, cid, d }); },
      close() {} };
    this.cs[cid + '@' + remote] = c; return c;
  }
  connect(id) {
    const cid = Math.random().toString(36).slice(2), c = this.conn(id, cid);
    this.ch.postMessage({ to: id, from: this.id, cid, hello: 1 });
    c.key = cid + '@' + id; return c;
  }
  rx(m) {
    if (m.to !== this.id) return;
    if (m.hello) {
      const c = this.conn(m.from, m.cid); this.cs[m.cid + '@' + m.from] = c;
      this.ch.postMessage({ to: m.from, from: this.id, cid: m.cid, ack: 1 });
      this.emit('connection', c); c.open = true; c.emit('open');
    } else if (m.ack) {
      const c = Object.values(this.cs).find((x) => x.key && x.key.startsWith(m.cid));
      if (c) { c.open = true; c.emit('open'); }
    } else {
      const c = this.cs[m.cid + '@' + m.from] || Object.values(this.cs).find((x) => x.key && x.key.startsWith(m.cid));
      if (c) c.emit('data', m.d);
    }
  }
  destroy() { this.destroyed = true; this.ch.close(); }
  reconnect() {}
};`;

function serve() {
  const srv = http.createServer((req, res) => {
    const u = req.url.split('?')[0];
    const f = path.join(ROOT, u === '/' ? 'index.html' : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
      res.writeHead(404);
      return res.end();
    }
    const t = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(f)];
    res.writeHead(200, { 'content-type': t || 'application/json' });
    res.end(fs.readFileSync(f));
  });
  return new Promise((r) => srv.listen(0, () => r(srv)));
}

const DECK = { id: 1, name: 'Mazo T', cmd: 'Bear', cards: [{ n: 'Plains', q: 1 }] };

async function page(ctx, url, name) {
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(
    ([d, n]) => {
      localStorage.setItem('edh_decks', JSON.stringify([d]));
      localStorage.setItem('edh_prof', JSON.stringify(n));
    },
    [DECK, name]
  );
  await p.goto(url);
  p.errors = errors;
  return p;
}

const solid = (p, color) =>
  p.evaluate((c) => {
    const cv = document.createElement('canvas');
    cv.width = 64;
    cv.height = 40;
    const x = cv.getContext('2d');
    x.fillStyle = c;
    x.fillRect(0, 0, 64, 40);
    return cv.toDataURL('image/jpeg', 0.9);
  }, color);

/* tableros mínimos (sin Scryfall): lo que importa es qué playmat pinta matApply() en cada uno */
const fakeBoards = (p) =>
  p.evaluate(() => {
    S = { P: [{ owner: NET.room.seats[0].owner }, { owner: NET.room.seats[1].owner }, { owner: 'dummy' }] };
    $('boards').innerHTML = '<section class="pl big" data-q="0"></section><section class="pl mini" data-q="1"></section><section class="pl mini" data-q="2"></section>';
    matApply();
    return [...document.querySelectorAll('#boards .pl')].map((e) => e.style.background);
  });

test('playmat por jugador online (P2P): cada tablero se ve con el playmat de su dueño en ambos navegadores', async () => {
  const srv = await serve();
  const url = 'http://localhost:' + srv.address().port + '/';
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext();
    await ctx.route(/peerjs/, (r) => r.fulfill({ contentType: 'text/javascript', body: MOCK_PEER }));
    const host = await page(ctx, url, 'Anfitrión');
    const guest = await page(ctx, url, 'Invitado');
    const red = await solid(host, '#e00'),
      blue = await solid(host, '#00e');

    await host.evaluate(() => openCreate());
    await host.evaluate(() => createRoom());
    await host.waitForFunction(() => cur === 'room');
    const code = await host.evaluate(() => NET.code);
    // el anfitrión ya tiene playmat al crear la sala; el invitado lo pone al entrar
    await host.evaluate((s) => matLoad({ src: s, w: 64, h: 40 }), red);
    await guest.evaluate((s) => matLoad({ src: s, w: 64, h: 40 }), blue);
    await guest.evaluate(() => openJoin());
    await guest.fill('#jc', code);
    await guest.evaluate(() => joinCode());
    await guest.waitForSelector('#mdb .pri.big', { timeout: 5000 });
    await guest.evaluate((c) => doJoin(c), code);
    await guest.waitForFunction(() => cur === 'room', null, { timeout: 5000 });
    await host.waitForFunction(() => NET.room.seats.length === 2, null, { timeout: 5000 }).catch(async (e) => { throw new Error(e.message + ' H=' + JSON.stringify(await host.evaluate(() => ({r: NET.role, s: NET.room && NET.room.seats.length, c: NET.code, cur}))) + ' G=' + JSON.stringify(await guest.evaluate(() => ({r: NET.role, s: NET.room && NET.room.seats.length, c: NET.code, cur})))); });

    // el invitado manda el suyo al anfitrión; este lo reparte; el del anfitrión llega al invitado (al empezar)
    await host.waitForFunction(() => Object.keys(MATS).length === 1, null, { timeout: 5000 });
    await host.evaluate(() => matSendAll());
    await guest.waitForFunction(() => Object.keys(MATS).length === 1, null, { timeout: 5000 });
    const ids = await host.evaluate(() => [NET.room.seats[0].owner, NET.room.seats[1].owner]);
    assert.deepEqual(await host.evaluate(() => Object.keys(MATS)), [ids[1]], 'el anfitrión guarda el del invitado');
    assert.deepEqual(await guest.evaluate(() => Object.keys(MATS)), [ids[0]], 'el invitado guarda el del anfitrión, no el suyo');

    const h = await fakeBoards(host),
      g = await fakeBoards(guest);
    // anfitrión: tablero 0 (suyo) rojo, tablero 1 (invitado) azul, dummy sin playmat
    assert.ok(h[0].includes(red.slice(0, 60)) && h[1].includes(blue.slice(0, 60)) && h[2] === '', 'vista del anfitrión');
    // invitado: lo mismo desde su pantalla
    assert.ok(g[0].includes(red.slice(0, 60)) && g[1].includes(blue.slice(0, 60)) && g[2] === '', 'vista del invitado');

    // cambiar el encuadre mientras se juega se propaga; quitar el playmat lo borra en los demás
    await guest.evaluate(() => matSet('dim', 60));
    await host.waitForFunction((id) => MATS[id] && MATS[id].dim === 60, ids[1], { timeout: 5000 });
    await guest.evaluate(() => matRemove());
    await host.waitForFunction(() => Object.keys(MATS).length === 0, null, { timeout: 5000 });

    // «no ver playmats ajenos» deja solo el propio
    await host.evaluate(() => matToggleOthers(false));
    assert.equal((await fakeBoards(host))[1], '');

    for (const p of [host, guest]) assert.deepEqual(p.errors, []);
  } finally {
    await browser.close();
    srv.close();
  }
});

test('editor de playmat: subir imagen, se guarda aparte del fondo y se recuerda', async () => {
  const srv = await serve();
  const url = 'http://localhost:' + srv.address().port + '/';
  const browser = await chromium.launch();
  try {
    const p = await page(await browser.newContext(), url, 'Solo');
    const png = Buffer.from((await solid(p, '#2a2')).split(',')[1], 'base64');
    await p.evaluate(() => openMatEd());
    assert.ok(await p.locator('#matp').isVisible());
    await p.locator('#mdb input[type=file]').setInputFiles({ name: 'm.jpg', mimeType: 'image/jpeg', buffer: png });
    await p.waitForFunction(() => matOk(MAT));
    assert.match(await p.locator('#math').textContent(), /Encuadre|recorta|bordes/);
    assert.equal(await p.evaluate(() => BG), 'slate', 'el fondo de la interfaz no cambia');
    await p.evaluate(() => matSet('z', 150));
    await p.reload();
    assert.equal(await p.evaluate(() => matOk(MAT) && MAT.z), 150);
    assert.deepEqual(p.errors || [], []);
  } finally {
    await browser.close();
    srv.close();
  }
});
