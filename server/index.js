/* Servidor de Commander Arena: WebSocket (/ws) + cliente estático. Uso: npm install && npm start */
const fs = require('fs'),
  path = require('path'),
  http = require('http');
const { WebSocketServer } = require('ws');
const { Rooms, Guard } = require('./rooms');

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
const guard = new Guard(+env('MAX_BAD_CODES', 10), 60000);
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
const broadcast = (raw, except, accept) => {
  for (const c of wss.clients) if (c !== except && c.readyState === 1 && (!accept || accept(c))) c.send(raw);
};

wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  ws.ip = (req && req.socket && req.socket.remoteAddress) || '?';
  ws.bucket = { t: Date.now(), n: 0 };
  ws.codes = new Set(); // salas en las que participa este socket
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
    /* la identidad queda ligada al socket en el primer mensaje: no se puede hacer pasar por otro jugador */
    if (ws.cid && ws.cid !== j.from) return;
    ws.cid = j.from;
    const t = j.msg.t,
      code = j.msg.code,
      to = j.msg.to;
    const direct = (m) => ws.readyState === 1 && ws.send(JSON.stringify({ from: 'server', msg: m }));
    /* solo el anfitrión de una sala (el socket que la publicó) puede mandar su estado, cerrarla o repartir sus cartas */
    if (['state', 'closed', 'cdata', 'mats'].includes(t) && code) {
      const r = rooms.rooms.get(code);
      if (!r || r.socket !== ws) return;
    }
    /* playmat de un invitado: solo quien ya está en la sala puede mandarlo (el anfitrión lo reparte) */
    if (t === 'mat' && !(code && ws.codes.has(code))) return;
    /* el listado de salas lo contesta el servidor con la vista pública: nunca lleva el código */
    if (t === 'rooms?') {
      rooms.list().forEach((pub) => direct({ t: 'room', room: pub }));
      return;
    }
    if (t === 'room') {
      /* el código (contraseña) viaja solo hasta aquí: se registra y a los demás se les reparte la vista pública */
      const pub = rooms.upsert(ws, code, j.msg.room);
      if (!pub) return;
      ws.codes.add(code);
      broadcast(JSON.stringify({ from: j.from, msg: { t: 'room', room: pub } }), ws);
      return;
    }
    /* unirse, actuar o salir exige el código correcto: sin él no se entra ni se oye nada de la sala */
    if (['join', 'act', 'leave'].includes(t)) {
      const key = ws.ip;
      if (t === 'join' && guard.blocked(key)) return direct({ t: 'badcode', to: ws.cid, rate: 1 });
      if (!rooms.has(code)) {
        if (t === 'join') {
          guard.fail(key);
          direct({ t: 'badcode', to: ws.cid });
        }
        return;
      }
      ws.codes.add(code);
    }
    if (code) rooms.touch(code);
    /* aislamiento: lo dirigido (to) solo llega a ese jugador; lo de una sala solo a sus participantes */
    if (to) broadcast(raw, ws, (c) => c.cid === to);
    else if (code) broadcast(raw, ws, (c) => c.codes.has(code));
    else broadcast(raw, ws);
  });
  ws.on('close', () => {
    for (const rid of rooms.closeBySocket(ws)) broadcast(JSON.stringify({ from: 'server', msg: { t: 'roomClosed', rid } }));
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
  for (const rid of rooms.sweep()) broadcast(JSON.stringify({ from: 'server', msg: { t: 'roomClosed', rid } }));
  guard.sweep();
}, 30000).unref();

if (require.main === module)
  server.listen(PORT, HOST, () =>
    console.log(
      `Commander Arena en http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}  (WebSocket: /ws)`
    )
  );
module.exports = { server, wss, rooms };
