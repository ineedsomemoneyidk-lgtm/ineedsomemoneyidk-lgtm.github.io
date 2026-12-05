/* Registro de salas.
   · Cada sala tiene un «rid» PÚBLICO (sirve para listarla) y un «código» SECRETO, que funciona como contraseña:
     el código nunca sale del servidor hacia la lista de salas; solo sirve para unirse y para encaminar los mensajes.
   · El anfitrión publica su sala con {t:'room', code, room}; lo que se reparte al resto es la vista pública (sin código). */
const CODE_RE = /^[A-Z0-9]{4,12}$/,
  RID_RE = /^[a-z0-9]{6,16}$/;

/* Vista pública de una sala: solo lo necesario para listarla (nada de códigos). */
function publicView(room, rid) {
  const seats = Array.isArray(room.seats) ? room.seats.slice(0, 8) : [];
  const s = (v, n) => String(v == null ? '' : v).slice(0, n);
  return {
    rid,
    name: s(room.name, 40) || 'Sala',
    n: Math.max(2, Math.min(8, +room.n || 4)),
    open: !!room.open,
    man: !!room.man,
    seats: seats.map((x) => ({ owner: s(x && x.owner, 24), name: s(x && x.name, 30), dn: s(x && x.dn, 60), cmd: s(x && x.cmd, 80) })),
  };
}

class Rooms {
  constructor(max = 100, ttlMs = 2 * 3600 * 1000) {
    this.max = max;
    this.ttl = ttlMs;
    this.rooms = new Map(); // código secreto → sala
  }

  /** El anfitrión publica o refresca su sala. Devuelve la vista pública, o null si no es válida / hay límite / código ajeno. */
  upsert(ws, code, room) {
    if (typeof code !== 'string' || !CODE_RE.test(code) || !room || typeof room.rid !== 'string' || !RID_RE.test(room.rid)) return null;
    const known = this.rooms.get(code);
    if (known && known.socket !== ws) return null; // otro anfitrión ya usa ese código
    if (!known && this.rooms.size >= this.max) return null;
    for (const r of this.rooms.values()) if (r.rid === room.rid && r.code !== code) return null; // rid repetido
    const pub = publicView(room, room.rid);
    this.rooms.set(code, {
      code,
      rid: room.rid,
      host: ws.cid,
      socket: ws,
      open: pub.open,
      players: new Set(pub.seats.map((s) => s.owner)).size,
      pub,
      ts: Date.now(),
    });
    return pub;
  }

  /** ¿El código es de una sala existente? (la contraseña es correcta) */
  has(code) {
    return typeof code === 'string' && this.rooms.has(code);
  }

  /** Quita las salas de un socket que se fue; devuelve los rid cerrados. */
  closeBySocket(ws) {
    const gone = [];
    for (const [code, r] of this.rooms)
      if (r.socket === ws) {
        this.rooms.delete(code);
        gone.push(r.rid);
      }
    return gone;
  }

  /** Quita salas sin actividad durante el TTL; devuelve los rid. */
  sweep(now = Date.now()) {
    const gone = [];
    for (const [code, r] of this.rooms)
      if (now - r.ts > this.ttl) {
        this.rooms.delete(code);
        gone.push(r.rid);
      }
    return gone;
  }

  touch(code) {
    const r = this.rooms.get(code);
    if (r) r.ts = Date.now();
  }

  /** Lista pública (sin códigos ni sockets). */
  list() {
    return [...this.rooms.values()].map((r) => r.pub);
  }

  get size() {
    return this.rooms.size;
  }
}

/* Freno a quien prueba códigos al azar: máx. `max` intentos fallidos por `windowMs` y por origen (IP o identidad). */
class Guard {
  constructor(max = 6, windowMs = 60000) {
    this.max = max;
    this.win = windowMs;
    this.m = new Map();
  }
  blocked(key, now = Date.now()) {
    const e = this.m.get(key);
    return !!e && now - e.t < this.win && e.n >= this.max;
  }
  fail(key, now = Date.now()) {
    let e = this.m.get(key);
    if (!e || now - e.t >= this.win) e = { t: now, n: 0 };
    e.n++;
    this.m.set(key, e);
    return e.n;
  }
  sweep(now = Date.now()) {
    for (const [k, e] of this.m) if (now - e.t >= this.win) this.m.delete(k);
  }
}

module.exports = { Rooms, Guard, publicView, CODE_RE, RID_RE };
