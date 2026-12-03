/* Servidor de Commander Arena: WebSocket (/ws) + cliente estático. Uso: npm install && npm start */
const fs = require('fs'),
  path = require('path'),
  http = require('http');
const { WebSocketServer } = require('ws');
const { Rooms } = require('./rooms');

/* .env mínimo, sin dependencias */
try {
  for (const l of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split('\n')) {
    const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
} catch (e) {
  /* sin .env: valores por defecto */
}
const env = (k, d) => process.env[k] ?? d;
const PORT = +env('PORT', 8080),
  HOST = env('HOST', '0.0.0.0'),
  SERVE = env('SERVE_CLIENT', 'true') !== 'false';
const MAX_BYTES = +env('MAX_MESSAGE_BYTES', 1048576),
  MPS = +env('MESSAGES_PER_SECOND', 60);
const rooms = new Rooms(+env('MAX_ROOMS', 100), +env('ROOM_TTL_SECONDS', 7200) * 1000);

/* ---- HTTP: cliente estático + /ws-info + /healthz ---- */
const ROOT = path.join(__dirname, '..');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};
const ALLOWED = /^\/(index\.html|css\/[\w.-]+|js\/[\w.-]+|db\/[\w.-]+)$/;
const server = http.createServer((req, res) => {
  let url;
  try {
    url = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch (e) {
    res.writeHead(400);
    return res.end('URL inválida');
  }
  if (url === '/ws-info') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ws: true }));
  }
  if (url === '/healthz') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, clients: wss.clients.size, rooms: rooms.size }));
  }
  if (!SERVE) {
    res.writeHead(404);
    return res.end('Cliente desactivado (SERVE_CLIENT=false)');
  }
  const rel = url === '/' ? '/index.html' : url;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    return res.end('Método no permitido');
  }
  if (!ALLOWED.test(rel) || rel.includes('..')) {
    res.writeHead(404);
    return res.end('No encontrado');
  }
  fs.readFile(path.join(ROOT, rel), (err, data) => {
    if (err) {
      res.writeHead(404);
      return res.end('No encontrado');
    }
    res.writeHead(200, {
      'content-type': MIME[path.extname(rel)] || 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    res.end(data);
  });
});

/* ---- WebSocket: relé de mensajes entre los jugadores ---- */
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_BYTES });
const broadcast = (raw, except) => {
  for (const c of wss.clients) if (c !== except && c.readyState === 1) c.send(raw);
};

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.bucket = { t: Date.now(), n: 0 };
  ws.on('error', () => {
    /* mensaje demasiado grande o socket roto: ws cierra la conexión; sin este manejador el proceso caería */
  });
  ws.on('pong', () => {
    ws.isAlive = true;
  });
  ws.on('message', (data, isBinary) => {
    if (isBinary) return;
    const now = Date.now();
    if (now - ws.bucket.t > 1000) ws.bucket = { t: now, n: 0 };
    if (++ws.bucket.n > MPS) return; // límite por segundo
    const raw = data.toString();
    let j;
    try {
      j = JSON.parse(raw);
    } catch (e) {
      return;
    }
    if (!j || typeof j.from !== 'string' || !j.msg || typeof j.msg.t !== 'string') return;
    ws.cid = j.from;
    if (j.msg.t === 'room') {
      if (!rooms.upsert(ws, j.msg.room)) return;
    } else if (j.msg.code) rooms.touch(j.msg.code);
    broadcast(raw, ws); // todos menos quien lo envió
  });
  ws.on('close', () => {
    for (const code of rooms.closeBySocket(ws))
      broadcast(JSON.stringify({ from: 'server', msg: { t: 'roomClosed', code } }));
  });
});

setInterval(() => {
  // latido y limpieza
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
  for (const code of rooms.sweep())
    broadcast(JSON.stringify({ from: 'server', msg: { t: 'roomClosed', code } }));
}, 30000).unref();

if (require.main === module)
  server.listen(PORT, HOST, () =>
    console.log(
      `Commander Arena en http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}  (WebSocket: /ws)`
    )
  );
module.exports = { server, wss, rooms };
