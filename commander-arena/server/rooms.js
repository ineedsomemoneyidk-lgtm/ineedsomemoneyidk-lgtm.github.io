/* Registro de salas: quién es el anfitrión de cada sala publicada, para limpiarlas al desconectarse. */
class Rooms {
  constructor(max = 100, ttlMs = 2 * 3600 * 1000) {
    this.max = max;
    this.ttl = ttlMs;
    this.rooms = new Map();
  }

  /** El anfitrión publica o refresca su sala (mensaje {t:'room', room}). Devuelve false si se llegó al límite. */
  upsert(ws, room) {
    if (!room || typeof room.code !== 'string') return false;
    const known = this.rooms.get(room.code);
    if (known && known.socket !== ws) return false; // otro anfitrión ya usa ese código
    if (!known && this.rooms.size >= this.max) return false;
    this.rooms.set(room.code, {
      code: room.code,
      host: ws.cid,
      socket: ws,
      open: !!room.open,
      players: Array.isArray(room.seats) ? new Set(room.seats.map((s) => s.owner)).size : 0,
      ts: Date.now(),
    });
    return true;
  }

  /** Quita las salas de un socket que se fue; devuelve los códigos cerrados. */
  closeBySocket(ws) {
    const gone = [];
    for (const [code, r] of this.rooms)
      if (r.socket === ws) {
        this.rooms.delete(code);
        gone.push(code);
      }
    return gone;
  }

  /** Quita salas sin actividad durante el TTL; devuelve los códigos. */
  sweep(now = Date.now()) {
    const gone = [];
    for (const [code, r] of this.rooms)
      if (now - r.ts > this.ttl) {
        this.rooms.delete(code);
        gone.push(code);
      }
    return gone;
  }

  touch(code) {
    const r = this.rooms.get(code);
    if (r) r.ts = Date.now();
  }
  list() {
    return [...this.rooms.values()].map(({ code, host, open, players, ts }) => ({
      code,
      host,
      open,
      players,
      ts,
    }));
  }
  get size() {
    return this.rooms.size;
  }
}
module.exports = { Rooms };
