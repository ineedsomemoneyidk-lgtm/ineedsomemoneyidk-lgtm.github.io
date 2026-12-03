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
      if (m.from !== CID) onMsg(m.msg);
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
    p2pSend(f);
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
      sc.onload = () => (window.Peer ? res() : load(i + 1).then(res, rej));
      sc.onerror = () => {
        sc.remove();
        load(i + 1).then(res, rej);
      };
      document.head.appendChild(sc);
    });
  return load(0);
}

function p2pSend(frame) {
  for (const c of P2P.conns) if (c.open) c.send(frame);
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
      c.cid = m.from;
      onMsg(m.msg);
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

const newCode = () => Math.random().toString(36).slice(2, 6).toUpperCase();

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
  let code = newCode();
  const online = !wsUp() && $('ron') && $('ron').checked;
  if (online) {
    toast('Creando sala online…');
    let ok = false;
    for (let i = 0; i < 5 && !ok; i++) {
      try {
        ok = await p2pHost(code);
      } catch (e) {
        if (e && e.type === 'unavailable-id') code = newCode();
        else return toast(p2pErr(e));
      }
    }
    if (!ok) return toast('No se pudo reservar un código de sala, inténtalo de nuevo');
  }
  NET = {
    role: 'host',
    code,
    room: {
      code,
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

const pub = (r) => ({
  code: r.code,
  name: r.name,
  n: r.n,
  open: r.open,
  seats: r.seats.map((s) => ({
    owner: s.owner,
    name: s.name,
    dn: s.deck ? s.deck.name : s.dn,
    cmd: s.deck ? s.deck.cmd : s.cmd,
  })),
});

function pubRoom() {
  if (NET.role === 'host') send({ t: 'room', room: pub(NET.room) });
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

function doJoin(code) {
  const d = decks.find((x) => x.id === selDeck) || decks[0];
  if (!d) {
    toast('Primero crea un mazo');
    return;
  }
  closeModal();
  NET = { role: 'guest', code, room: ROOMS[code] || null };
  send({ t: 'join', code, cid: CID, name: prof, deck: d });
  toast('Uniéndote a la sala…');
  setTimeout(() => {
    if (NET.role === 'guest' && cur !== 'room' && !S) {
      NET = { role: 'none', code: '', room: null };
      toast('No hubo respuesta del anfitrión');
    }
  }, 2500);
}

function joinCode() {
  const c = $('jc').value.trim().toUpperCase();
  if (!c) return;
  if (ROOMS[c] && Date.now() - ROOMS[c].ts < 6500) joinDlg(c);
  else {
    send({ t: 'rooms?' });
    toast('Buscando sala…');
    setTimeout(() => {
      if (ROOMS[c]) joinDlg(c);
      else if (wsUp()) toast('No se encontró la sala (el anfitrión debe tener su pestaña abierta)');
      else joinOnline(c);
    }, 800);
  }
}

/* Sin servidor: intenta conectar con el anfitrión por P2P usando solo el código. */
async function joinOnline(c) {
  toast('Buscando sala online…');
  try {
    await p2pJoin(c);
  } catch (e) {
    return toast(p2pErr(e));
  }
  send({ t: 'rooms?' });
  setTimeout(() => joinDlg(c), 400);
}

function leaveRoom() {
  if (NET.role === 'host') send({ t: 'closed', code: NET.code });
  else if (NET.role === 'guest') send({ t: 'leave', code: NET.code, cid: CID });
  NET = { role: 'none', code: '', room: null };
  p2pStop();
}

function exitAll(msg) {
  S = null;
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

function onMsg(m) {
  if (m.t === 'roomClosed') {
    delete ROOMS[m.code];
    return;
  }
  if (m.t === 'rooms?') {
    if (NET.role === 'host' && NET.room.open && !S) pubRoom();
    return;
  }
  if (m.t === 'room') {
    m.room.ts = Date.now();
    ROOMS[m.room.code] = m.room;
    if (
      NET.role === 'guest' &&
      NET.code === m.room.code &&
      m.room.seats.some((s) => s.owner === CID)
    ) {
      NET.room = m.room;
      if (cur !== 'room' && !S) go('room');
      renderRoom();
    }
    if (cur === 'join') renderRooms();
    return;
  }
  if (m.t === 'join' && NET.role === 'host' && m.code === NET.code) {
    const r = NET.room;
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
    NET.room.seats = NET.room.seats.filter((s) => s.owner !== m.cid || s.owner === CID);
    pubRoom();
    renderRoom();
    return;
  }
  if (m.t === 'closed' && NET.role === 'guest' && NET.code === m.code) {
    exitAll('El anfitrión cerró la sala');
    return;
  }
  if (m.t === 'cdata' && NET.role === 'guest' && NET.code === m.code) {
    Object.assign(CACHE, m.CD);
    PAR = {};
    return;
  }
  if (m.t === 'state' && NET.role === 'guest' && NET.code === m.code) {
    const first = !S;
    S = m.S;
    if (first) enterGame();
    else render(1);
    return;
  }
  if (m.t === 'act' && NET.role === 'host' && m.code === NET.code && S) doAct(m.cid, m.fn, m.a);
}

function bcast() {
  if (NET.role === 'host') send({ t: 'state', code: NET.code, S });
}

window.addEventListener('storage', (e) => {
  if (e.key !== 'edh_bus' || !e.newValue) return;
  try {
    const m = JSON.parse(e.newValue);
    if (m.from !== CID) onMsg(m.msg);
  } catch (x) {}
});

setInterval(() => {
  if (cur === 'join') {
    send({ t: 'rooms?' });
    renderRooms();
  }
}, 2000);
