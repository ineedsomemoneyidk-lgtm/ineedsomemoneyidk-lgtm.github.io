/* net.js — Mensajes entre jugadores (bus local entre pestañas y WebSocket opcional). */

const CID = Math.random().toString(36).slice(2, 8);

let NET = { role: 'none', code: '', room: null };

let ROOMS = {};

/* ===== SALAS (entre pestañas del mismo navegador) ===== */
/* Transporte: por defecto un bus local entre pestañas (localStorage). Si hay servidor (server/), usa WebSocket. */
let WS = null,
  WSQ = [];
function netConnect(url) {
  try {
    WS = new WebSocket(url);
  } catch (e) {
    WS = null;
    return toast('URL de servidor inválida');
  }
  WS.onopen = () => {
    WSQ.splice(0).forEach((f) => WS.send(f));
    toast('Conectado al servidor multijugador');
  };
  WS.onmessage = (e) => {
    try {
      const m = JSON.parse(e.data);
      if (m.from !== CID) onMsg(m.msg, m.from);
    } catch (x) {}
  };
  WS.onclose = () => {
    WS = null;
    toast('Servidor desconectado: vuelve el modo local');
  };
}
function send(msg) {
  const f = JSON.stringify({ id: Math.random(), from: CID, msg });
  if (P2P.peer) {
    p2pSend(f, msg.to);
    return;
  }
  if (WS) {
    WS.readyState === 1 ? WS.send(f) : WSQ.push(f);
    return;
  }
  try {
    localStorage.setItem('edh_bus', f);
  } catch (e) {}
}

/* ===== ONLINE SIN SERVIDOR (WebRTC con PeerJS) =====
   Sirve cuando el juego está en un hosting estático (sin server/): el anfitrión abre un «peer» con el
   código de la sala y los invitados se conectan directo a él (el broker gratuito de PeerJS solo
   les presenta; la partida va de navegador a navegador). El anfitrión debe mantener su pestaña abierta. */
const PEER_SRCS = [
  'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
  'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
];
/* Hash SRI de peerjs@1.5.4/dist/peerjs.min.js (el mismo archivo en las dos CDN). Con internet:
     openssl dgst -sha384 -binary peerjs.min.js | openssl base64 -A
   y pegar aquí «sha384-…». Vacío = se carga sin comprobar (como hasta ahora). */
const PEER_SRI = '';
const PEER_PFX = 'edh-arena-';
let P2P = { peer: null, conns: new Set() };

const wsUp = () => !!WS && WS.readyState === 1;

function loadPeerJs() {
  if (window.Peer) return Promise.resolve();
  const load = (i) =>
    new Promise((res, rej) => {
      if (i >= PEER_SRCS.length) return rej(new Error('No se pudo cargar PeerJS (¿sin internet?)'));
      const sc = document.createElement('script');
      sc.src = PEER_SRCS[i];
      if (PEER_SRI) {
        sc.integrity = PEER_SRI;
        sc.crossOrigin = 'anonymous';
      }
      sc.onload = () => (window.Peer ? res() : load(i + 1).then(res, rej));
      sc.onerror = () => {
        sc.remove();
        load(i + 1).then(res, rej);
      };
      document.head.appendChild(sc);
    });
  return load(0);
}

function p2pSend(frame, to) {
  for (const c of P2P.conns) if (c.open && (!to || c.cid === to)) c.send(frame);
}

/* Cierra el peer actual (con un respiro para que salgan los últimos mensajes). */
function p2pStop() {
  const old = P2P.peer;
  P2P = { peer: null, conns: new Set() };
  if (old) setTimeout(() => old.destroy(), 400);
}

function p2pCancel() {
  if (NET.role === 'none') p2pStop();
}

function p2pWire(peer, c) {
  c.on('data', (d) => {
    try {
      const m = JSON.parse(typeof d === 'string' ? d : String(d));
      if (m.from === CID) return;
      /* en P2P cada conexión queda ligada a su remitente: no se acepta otro «from» distinto */
      if (c.cid && c.cid !== m.from) return;
      c.cid = m.from;
      onMsg(m.msg, m.from);
    } catch (x) {}
  });
  c.on('close', () => p2pGone(peer, c));
  c.on('error', () => p2pGone(peer, c));
}

function p2pGone(peer, c) {
  if (P2P.peer !== peer || !P2P.conns.delete(c)) return;
  if (NET.role === 'host') {
    if (!c.cid) return;
    if (!S) onMsg({ t: 'leave', code: NET.code, cid: c.cid });
    else toast('Un jugador se desconectó');
  } else if (NET.role === 'guest') {
    p2pStop();
    exitAll('Se perdió la conexión con el anfitrión');
  }
}

/* Anfitrión: registra la sala bajo el código. Rechaza con {type:'unavailable-id'} si el código está en uso. */
async function p2pHost(code) {
  await loadPeerJs();
  p2pStop();
  return new Promise((res, rej) => {
    let open = false;
    const peer = new Peer(PEER_PFX + code);
    P2P.peer = peer;
    peer.on('open', () => {
      open = true;
      res(true);
    });
    peer.on('error', (e) => {
      if (!open) {
        if (P2P.peer === peer) p2pStop();
        rej(e);
      }
    });
    peer.on('disconnected', () => {
      if (open && !peer.destroyed) peer.reconnect();
    });
    peer.on('connection', (c) => {
      c.on('open', () => {
        P2P.conns.add(c);
        p2pWire(peer, c);
      });
    });
    setTimeout(() => {
      if (!open) {
        if (P2P.peer === peer) p2pStop();
        rej({ type: 'timeout' });
      }
    }, 12000);
  });
}

/* Invitado: se conecta al anfitrión de la sala. */
async function p2pJoin(code) {
  await loadPeerJs();
  p2pStop();
  return new Promise((res, rej) => {
    let done = false;
    const peer = new Peer();
    P2P.peer = peer;
    const fail = (e) => {
      if (done) return;
      done = true;
      if (P2P.peer === peer) p2pStop();
      rej(e);
    };
    const t = setTimeout(() => fail({ type: 'timeout' }), 12000);
    peer.on('error', fail);
    peer.on('open', () => {
      const c = peer.connect(PEER_PFX + code, { reliable: true });
      c.on('open', () => {
        if (done) return;
        done = true;
        clearTimeout(t);
        P2P.conns.add(c);
        p2pWire(peer, c);
        res(true);
      });
      c.on('error', fail);
    });
  });
}

/* El código de la sala es su contraseña: 6 caracteres al azar (sin letras que se confunden) o el que elija el anfitrión (4–12). */
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_RE = /^[A-Z0-9]{4,12}$/;
const rnd = (n, abc) => {
  const a = new Uint32Array(n);
  (window.crypto || { getRandomValues: (x) => x.forEach((_, i) => (x[i] = Math.random() * 4294967296)) }).getRandomValues(a);
  return [...a].map((v) => abc[v % abc.length]).join('');
};
const newCode = () => rnd(6, CODE_ABC);
/* id PÚBLICO de la sala: sirve para listarla, no para entrar */
const newRid = () => rnd(8, 'abcdefghjkmnpqrstuvwxyz23456789');
const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

function p2pErr(e) {
  const t = e && e.type;
  if (t === 'peer-unavailable') return 'No se encontró la sala (revisa el código y que el anfitrión tenga su pestaña abierta)';
  if (t === 'timeout') return 'Tiempo agotado: no se pudo conectar (revisa tu conexión)';
  return 'No se pudo conectar online: ' + ((e && (e.message || e.type)) || 'error desconocido');
}

/* ¿Hay modo online disponible desde esta página? (con servidor siempre; sin servidor, por P2P) */
function onlineLabel() {
  return wsUp()
    ? 'Servidor conectado: tu sala será visible desde otros dispositivos.'
    : 'Sin servidor propio: se usa conexión directa entre navegadores. Comparte el código con tus amigos.';
}

async function createRoom() {
  let d = decks.find((x) => x.id === selDeck) || decks[0];
  if (!d) {
    try {
      d = await demoDeck();
      selDeck = d.id;
    } catch (e) {
      toast('Necesitas un mazo para crear la sala');
      return;
    }
  }
  const custom = cleanCode($('rpw') ? $('rpw').value : '');
  if ($('rpw') && $('rpw').value.trim() && !CODE_RE.test(custom)) return toast('La contraseña de la sala debe tener entre 4 y 12 letras o números');
  let code = custom || newCode();
  const online = !wsUp() && $('ron') && $('ron').checked;
  if (online) {
    toast('Creando sala online…');
    let ok = false;
    for (let i = 0; i < 5 && !ok; i++) {
      try {
        ok = await p2pHost(code);
      } catch (e) {
        if (e && e.type === 'unavailable-id') {
          if (custom) return toast('Esa contraseña ya está en uso: elige otra');
          code = newCode();
        } else return toast(p2pErr(e));
      }
    }
    if (!ok) return toast('No se pudo reservar un código de sala, inténtalo de nuevo');
  }
  MATS = {};
  NET = {
    role: 'host',
    code,
    room: {
      code,
      rid: newRid(),
      name: $('rn').value.trim() || 'Sala ' + code,
      n: RP,
      open: true,
      man: $('rman').checked,
      seats: [{ owner: CID, name: prof, deck: d }],
    },
  };
  go('room');
  renderRoom();
  pubRoom();
}

/* Lo que se publica de la sala: nunca lleva el código (es la contraseña) */
const pub = (r) => ({
  rid: r.rid,
  name: r.name,
  n: r.n,
  open: r.open,
  man: !!r.man,
  seats: r.seats.map((s) => ({
    owner: s.owner,
    name: s.name,
    dn: s.deck ? s.deck.name : s.dn,
    cmd: s.deck ? s.deck.cmd : s.cmd,
  })),
});

/* Con servidor, el código viaja solo en este mensaje (el servidor lo guarda y reparte la vista pública).
   Sin servidor (otras pestañas), el mensaje no lleva el código: la contraseña no se filtra a la lista. */
function pubRoom() {
  if (NET.role === 'host') send(wsUp() ? { t: 'room', code: NET.code, room: pub(NET.room) } : { t: 'room', room: pub(NET.room) });
}

function addLocal() {
  const r = NET.room,
    d = decks.find((x) => x.id === selDeck) || r.seats[0].deck;
  if (r.seats.length >= r.n) return;
  r.seats.push({ owner: CID, name: 'Jugador ' + (r.seats.length + 1), deck: d });
  pubRoom();
  renderRoom();
}

function fillLocal() {
  while (NET.room.seats.length < NET.room.n) addLocal();
}

/* Unirse a una sala con su código (contraseña). rid = id público si se eligió de la lista. */
async function doJoin(code, rid) {
  code = cleanCode(code);
  if (!CODE_RE.test(code)) return toast('Escribe el código de la sala (4 a 12 letras o números)');
  const d = decks.find((x) => x.id === selDeck) || decks[0];
  if (!d) {
    toast('Primero crea un mazo');
    return;
  }
  closeModal();
  MATS = {};
  NET = { role: 'guest', code, rid: rid || null, room: (rid && ROOMS[rid]) || null };
  const msg = { t: 'join', code, rid: rid || null, cid: CID, name: prof, deck: d },
    joined = () => NET.role === 'guest' && NET.code === code && (cur === 'room' || !!S),
    wait = (ms) => new Promise((r) => setTimeout(r, ms));
  send(msg);
  toast('Uniéndote a la sala…');
  /* sin servidor y sin haber elegido de la lista: primero otras pestañas de este navegador, luego conexión directa (P2P) */
  if (!wsUp() && !rid) {
    await wait(900);
    if (joined() || NET.code !== code || NET.role !== 'guest') return;
    try {
      await p2pJoin(code);
    } catch (e) {
      if (NET.code === code) NET = { role: 'none', code: '', room: null };
      return toast(p2pErr(e));
    }
    if (NET.code !== code || NET.role !== 'guest') return;
    send(msg);
  }
  await wait(2600);
  if (NET.role === 'guest' && NET.code === code && !joined()) {
    NET = { role: 'none', code: '', room: null };
    p2pStop();
    toast('No hubo respuesta: revisa el código o que el anfitrión tenga su pestaña abierta');
  }
}

/* «Unirse con código»: pide el mazo y entra (el código es la contraseña). */
function joinCode() {
  const c = cleanCode($('jc').value);
  if (!CODE_RE.test(c)) return toast('Escribe el código de la sala (4 a 12 letras o números)');
  joinDlg(c);
}

function leaveRoom() {
  if (NET.role === 'host') send({ t: 'closed', code: NET.code });
  else if (NET.role === 'guest') send({ t: 'leave', code: NET.code, cid: CID });
  NET = { role: 'none', code: '', room: null };
  MATS = {};
  p2pStop();
}

function exitAll(msg) {
  S = null;
  MATS = {};
  NET = { role: 'none', code: '', room: null };
  p2pStop();
  $('game').classList.add('hide');
  go('home');
  if (msg) toast(msg);
}

function leaveGame() {
  if (NET.role === 'host') send({ t: 'closed', code: NET.code });
  else if (NET.role === 'guest') send({ t: 'leave', code: NET.code, cid: CID });
  exitAll();
}

/* El anfitrión de la sala es el dueño del primer asiento: solo él puede mandar el estado, cerrar la sala o repartir cartas */
const isHostMsg = (from) => !!NET.room && !!NET.room.seats[0] && NET.room.seats[0].owner === from;

function onMsg(m, from) {
  /* mensaje dirigido a otro jugador (estado oculto): se ignora */
  if (m.to && m.to !== CID) return;
  if (m.t === 'roomClosed') {
    delete ROOMS[m.rid];
    return;
  }
  if (m.t === 'badcode') {
    if (NET.role === 'guest' && !S && cur !== 'room') {
      NET = { role: 'none', code: '', room: null };
      p2pStop();
      toast(m.rate ? 'Demasiados intentos con códigos incorrectos: espera un minuto' : 'Código incorrecto');
    }
    return;
  }
  if (m.t === 'rooms?') {
    if (NET.role === 'host' && NET.room.open && !S) pubRoom();
    return;
  }
  if (m.t === 'room') {
    if (!m.room || typeof m.room.rid !== 'string') return;
    m.room.ts = Date.now();
    ROOMS[m.room.rid] = m.room;
    if (
      NET.role === 'guest' &&
      (!NET.rid || NET.rid === m.room.rid) &&
      m.room.seats.some((s) => s.owner === CID) &&
      (from === undefined || (m.room.seats[0] && m.room.seats[0].owner === from))
    ) {
      NET.rid = m.room.rid;
      NET.room = m.room;
      if (cur !== 'room' && !S) {
        go('room');
        matShare(1);
      }
      renderRoom();
    }
    if (cur === 'join') renderRooms();
    return;
  }
  /* alguien intenta entrar a ESTA sala (por su id público) con otro código: se le avisa */
  if (m.t === 'join' && NET.role === 'host' && NET.room && m.rid && m.rid === NET.room.rid && m.code !== NET.code) {
    send({ t: 'badcode', to: m.cid });
    return;
  }
  if (m.t === 'join' && NET.role === 'host' && m.code === NET.code) {
    const r = NET.room;
    /* el mismo jugador pidiendo entrar dos veces (p. ej. por otra pestaña y por conexión directa) no ocupa dos plazas */
    if (r.seats.some((s) => s.owner === m.cid) && m.cid !== CID) {
      pubRoom();
      return;
    }
    if (r.open && r.seats.length < r.n && !S) {
      r.seats.push({ owner: m.cid, name: m.name, deck: m.deck });
      pubRoom();
      renderRoom();
      toast(m.name + ' se unió a la sala');
    } else send({ t: 'full', cid: m.cid });
    return;
  }
  if (m.t === 'full' && m.cid === CID) {
    NET = { role: 'none', code: '', room: null };
    p2pStop();
    toast('La sala está llena o ya empezó');
    return;
  }
  if (m.t === 'leave' && NET.role === 'host' && m.code === NET.code && !S) {
    const who = from !== undefined ? from : m.cid;
    NET.room.seats = NET.room.seats.filter((s) => s.owner !== who || s.owner === CID);
    pubRoom();
    renderRoom();
    return;
  }
  if (m.t === 'closed' && NET.role === 'guest' && NET.code === m.code && (from === undefined || isHostMsg(from))) {
    exitAll('El anfitrión cerró la sala');
    return;
  }
  if (m.t === 'cdata' && NET.role === 'guest' && NET.code === m.code && (from === undefined || isHostMsg(from))) {
    Object.assign(CACHE, m.CD);
    PAR = {};
    return;
  }
  if (m.t === 'state' && NET.role === 'guest' && NET.code === m.code && (from === undefined || isHostMsg(from))) {
    const first = !S;
    S = m.S;
    if (first) enterGame();
    else render(1);
    return;
  }
  /* playmats: el invitado manda el suyo al anfitrión (`mat`), que lo reparte a todos (`mats`).
     El dueño es el remitente real del mensaje, nunca un campo del contenido. */
  if (m.t === 'mat' && NET.role === 'host' && m.code === NET.code) {
    matOnGuest(from !== undefined ? from : undefined, m.mat);
    return;
  }
  if (m.t === 'mats' && NET.role === 'guest' && NET.code === m.code && (from === undefined || isHostMsg(from))) {
    matOnHost(m.M);
    return;
  }
  /* el jugador que actúa es el remitente real del mensaje, no el «cid» que diga el contenido */
  if (m.t === 'act' && NET.role === 'host' && m.code === NET.code && S) doAct(from !== undefined ? from : m.cid, m.fn, m.a);
}

/* Copia del estado para un jugador: las manos y bibliotecas de los demás se reducen a su tamaño (no viajan sus cartas). */
function redactFor(owner) {
  const v = JSON.parse(JSON.stringify(S));
  v.P.forEach((p) => {
    if (p.owner === owner) return;
    p.hand = p.hand.map(() => '');
    p.lib = p.lib.map(() => '');
  });
  if (v.ch && v.P[v.ch.q] && v.P[v.ch.q].owner !== owner && v.ch.cs) v.ch.cs = v.ch.cs.map(() => '');
  return v;
}

function bcast() {
  if (NET.role !== 'host' || !NET.room) return;
  /* un mensaje por invitado, solo para él (el servidor y P2P lo encaminan por «to») */
  const guests = [...new Set(NET.room.seats.map((s) => s.owner))].filter((o) => o !== CID && o !== 'dummy');
  guests.forEach((o) => send({ t: 'state', code: NET.code, to: o, S: redactFor(o) }));
}

window.addEventListener('storage', (e) => {
  if (e.key !== 'edh_bus' || !e.newValue) return;
  try {
    const m = JSON.parse(e.newValue);
    if (m.from !== CID) onMsg(m.msg, m.from);
  } catch (x) {}
});

setInterval(() => {
  if (cur === 'join') {
    send({ t: 'rooms?' });
    renderRooms();
  }
}, 2000);
