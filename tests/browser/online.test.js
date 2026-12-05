/* Online sin servidor (P2P) y botón de volver al menú inicial.
   PeerJS se sustituye por una simulación local (BroadcastChannel) para no depender de internet.
   Ejecutar: node --test tests/browser/online.test.js */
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

test('sala online por código entre dos navegadores sin servidor + volver al inicio', async () => {
  const srv = await serve();
  const url = 'http://localhost:' + srv.address().port + '/';
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext();
    await ctx.route(/peerjs/, (r) => r.fulfill({ contentType: 'text/javascript', body: MOCK_PEER }));
    const host = await page(ctx, url, 'Anfitrión');
    const guest = await page(ctx, url, 'Invitado');

    // Anfitrión crea sala online
    await host.evaluate(() => openCreate());
    assert.equal(await host.locator('#ron').isChecked(), true);
    await host.evaluate(() => createRoom());
    await host.waitForFunction(() => cur === 'room');
    const code = await host.evaluate(() => NET.code);
    assert.match(code, /^[A-Z2-9]{6}$/);
    assert.equal(await host.evaluate(() => P2P.peer && P2P.peer.id), 'edh-arena-' + code);
    assert.equal(await host.locator('#rcodew').isVisible(), true);
    assert.equal(await host.locator('#rcode').textContent(), code);
    assert.doesNotMatch(await host.locator('#rnet').textContent(), new RegExp(code), 'el código no se repite en el texto de red');

    // Invitado se une solo con el código
    await guest.evaluate(() => openJoin());
    await guest.fill('#jc', code);
    await guest.evaluate(() => joinCode());
    await guest.waitForSelector('#mdb .pri.big', { timeout: 5000 });
    await guest.evaluate((c) => doJoin(c), code);
    await guest.waitForFunction(() => cur === 'room', null, { timeout: 5000 });
    await host.waitForFunction(() => NET.room.seats.length === 2);
    assert.equal(await guest.evaluate(() => NET.room.seats.length), 2);
    assert.equal(await host.evaluate(() => P2P.conns.size), 1);

    // El invitado sale: el anfitrión recupera la plaza
    await guest.evaluate(() => go('home'));
    await host.waitForFunction(() => NET.room.seats.length === 1);

    // Botón «Inicio» visible fuera del menú inicial
    assert.equal(await guest.locator('#homeb').isVisible(), false);
    await guest.evaluate(() => go('decks'));
    assert.equal(await guest.locator('#homeb').isVisible(), true);
    await guest.locator('#homeb').click();
    assert.equal(await guest.evaluate(() => cur), 'home');

    for (const p of [host, guest]) assert.deepEqual(p.errors, []);
  } finally {
    await browser.close();
    srv.close();
  }
});

test('volver al menú inicial desde una partida en curso (con confirmación)', async () => {
  const srv = await serve();
  const url = 'http://localhost:' + srv.address().port + '/';
  const browser = await chromium.launch();
  try {
    const p = await page(await browser.newContext(), url, 'Solo');
    await p.evaluate(() => {
      // partida mínima en memoria, sin red
      NET = { role: 'host', code: 'XXXX', room: { code: 'XXXX', seats: [] } };
      S = { P: [{ owner: CID, n: 'Yo' }, { owner: 'otro', n: 'Rival' }], over: false };
      $('app').classList.add('hide');
      $('game').classList.remove('hide');
    });
    await p.locator('#trc button[aria-label="Volver al menú inicial"]').click();
    assert.ok(await p.locator('#mdb').textContent().then((t) => /menú inicial/.test(t)));
    await p.locator('#mdb button.pri').click();
    assert.equal(await p.evaluate(() => cur), 'home');
    assert.equal(await p.evaluate(() => S), null);
    assert.equal(await p.locator('#game').isVisible(), false);
    assert.equal(await p.locator('#home').isVisible(), true);
  } finally {
    await browser.close();
    srv.close();
  }
});
