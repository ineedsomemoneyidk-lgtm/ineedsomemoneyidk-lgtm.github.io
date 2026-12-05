/* playmat.js — Playmat por jugador: cada tablero se ve con el playmat de SU dueño (el tuyo en el tuyo, el del rival en el del rival).
   · Se edita como el fondo (subir imagen / URL, zoom, posición, oscurecido) pero es independiente del «Fondo» de la interfaz.
   · Online: el playmat NO viaja dentro del estado de la partida (que se reenvía en cada jugada). Cada jugador manda el suyo en un
     mensaje aparte (`mat`); el anfitrión lo guarda y lo reparte a todos (`mats`). Solo se aceptan imágenes data: pequeñas
     (nunca URLs de terceros: no se filtra la IP de nadie ni se carga contenido remoto de otro jugador). */

const MAT_D = { w: 0, h: 0, x: 50, y: 50, z: 100, fit: 'cover', dim: 25 };
/* tope de la imagen (caracteres del data: URL) para que quepa en un mensaje (el servidor corta en 1 MB) */
const MAT_MAX = 600000;
const MAT_RE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

let MAT = Object.assign({}, MAT_D, LS.g('edh_matc', {}), { src: LS.g('edh_matimg', '') });
/* playmats de los demás jugadores: dueño (CID) → playmat ya saneado */
let MATS = {};
/* ¿ver los playmats de los demás? (el tuyo siempre se ve) */
let MATSHOW = LS.g('edh_matoth', 1);

const matOk = (m) => !!(m && m.src && m.w > 0 && m.h > 0);

/* Sanea un playmat recibido por la red: solo data: de imagen, tamaño acotado y números en su rango. null = no válido. */
function matClean(m) {
  if (!m || typeof m !== 'object' || typeof m.src !== 'string') return null;
  if (m.src.length > MAT_MAX || !MAT_RE.test(m.src)) return null;
  const w = Math.round(+m.w),
    h = Math.round(+m.h),
    num = (v, a, b, d) => (Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : d);
  if (!(w >= 1 && w <= 4096 && h >= 1 && h <= 4096)) return null;
  return {
    src: m.src,
    w,
    h,
    x: num(m.x, 0, 100, 50),
    y: num(m.y, 0, 100, 50),
    z: num(m.z, 50, 300, 100),
    dim: num(m.dim, 0, 85, 25),
    fit: m.fit === 'contain' ? 'contain' : 'cover',
  };
}

/* Playmat que se ve en el tablero de un jugador (o null = sin playmat, se ve el fondo normal). */
function matOf(owner) {
  if (owner === CID) return matOk(MAT) ? MAT : null;
  return MATSHOW && MATS[owner] ? MATS[owner] : null;
}

/* Pinta cada tablero con su playmat. La imagen se calcula en px para cada caja (los tableros grandes, pequeños y de cuadrícula miden distinto). */
function matApply() {
  if (typeof S === 'undefined' || !S || !S.P) return;
  document.querySelectorAll('#boards .pl[data-q]').forEach((el) => {
    const p = S.P[+el.dataset.q],
      m = p && matOf(p.owner);
    el.classList.toggle('mat', !!m);
    el.style.background = m ? bgCss(Math.max(1, el.clientWidth), Math.max(1, el.clientHeight), m) : '';
  });
}

addEventListener('resize', matApply);

/* ===== Red ===== */

/* Playmat listo para enviar: si pesa demasiado se reescala. null = no hay (o es una URL que solo tú puedes ver). */
let MATNET = { key: '', m: null };
async function matNet() {
  if (!matOk(MAT) || !/^data:image\//.test(MAT.src)) return null;
  const key = MAT.src.length + ':' + MAT.src.slice(-48);
  if (MATNET.key === key) return MATNET.m && Object.assign({}, MATNET.m, matCfg());
  let out = matClean(MAT);
  if (!out) {
    try {
      const im = await matImg(MAT.src);
      let k = Math.min(1, 1280 / Math.max(im.naturalWidth, im.naturalHeight)),
        q = 0.72;
      for (let i = 0; i < 6 && !out; i++, k *= 0.8, q = Math.max(0.5, q - 0.05)) {
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(im.naturalWidth * k));
        cv.height = Math.max(1, Math.round(im.naturalHeight * k));
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        out = matClean(Object.assign({}, MAT, { src: cv.toDataURL('image/jpeg', q), w: cv.width, h: cv.height }));
      }
    } catch (e) {
      out = null;
    }
  }
  MATNET = { key, m: out };
  return out;
}
const matCfg = () => ({ x: MAT.x, y: MAT.y, z: MAT.z, dim: MAT.dim, fit: MAT.fit });

/* Manda MI playmat (o su ausencia) a la sala. Anfitrión: lo reparte a todos. Invitado: se lo manda al anfitrión, que lo reparte. */
let matT,
  MATHAD = false; // ¿ya mandé alguno? (si no, no hace falta avisar de que «no tengo»)
function matShare(now) {
  clearTimeout(matT);
  matT = setTimeout(matSend, now ? 0 : 700);
}
async function matSend() {
  if (!NET || NET.role === 'none' || !NET.code || (NET.room && NET.room.sbx)) return;
  const m = await matNet();
  if (!m && !MATHAD) return;
  MATHAD = !!m;
  if (NET.role === 'host') send({ t: 'mats', code: NET.code, M: { [CID]: m } });
  else if (NET.role === 'guest') send({ t: 'mat', code: NET.code, mat: m });
}

/* Anfitrión al empezar: reparte todos los playmats (uno por mensaje: cada uno puede acercarse al límite del servidor). */
async function matSendAll() {
  if (NET.role !== 'host' || (NET.room && NET.room.sbx)) return;
  const m = await matNet();
  if (m) send({ t: 'mats', code: NET.code, M: { [CID]: m } });
  Object.keys(MATS).forEach((o) => send({ t: 'mats', code: NET.code, M: { [o]: MATS[o] } }));
}

/* Llega el playmat de un invitado (solo lo procesa el anfitrión): se guarda y se reparte a los demás. */
function matOnGuest(from, mat) {
  if (!NET.room || !NET.room.seats.some((s) => s.owner === from) || from === CID) return;
  if (mat === null) delete MATS[from];
  else {
    const c = matClean(mat);
    if (!c) return;
    MATS[from] = c;
  }
  send({ t: 'mats', code: NET.code, M: { [from]: MATS[from] || null } });
  if (S) matApply();
}

/* Llegan playmats desde el anfitrión (solo los procesan los invitados). */
function matOnHost(M) {
  if (!M || typeof M !== 'object') return;
  Object.keys(M)
    .slice(0, 8)
    .forEach((o) => {
      if (o === CID || typeof o !== 'string') return;
      const c = M[o] === null ? null : matClean(M[o]);
      if (M[o] !== null && !c) return;
      if (c) MATS[o] = c;
      else delete MATS[o];
    });
  if (S) matApply();
}

/* ===== Imagen: subir / URL ===== */
function matImg(src, cors) {
  return new Promise((res, rej) => {
    const im = new Image();
    if (cors) im.crossOrigin = 'anonymous';
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('img'));
    im.src = src;
  });
}

/* Reescala a ≤1280 px y devuelve un data: JPEG (así cabe en el almacenamiento y en un mensaje de red). */
function matShrink(im) {
  const k = Math.min(1, 1280 / Math.max(im.naturalWidth, im.naturalHeight)),
    cv = document.createElement('canvas');
  cv.width = Math.round(im.naturalWidth * k);
  cv.height = Math.round(im.naturalHeight * k);
  cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
  return { src: cv.toDataURL('image/jpeg', 0.8), w: cv.width, h: cv.height };
}

function matStore() {
  const { src, ...rest } = MAT;
  LS.s('edh_matc', rest);
}
function matStoreImg() {
  try {
    localStorage.setItem('edh_matimg', JSON.stringify(MAT.src));
  } catch (e) {
    toast('El playmat es muy pesado para guardarlo: se usará solo en esta sesión');
  }
}

function matLoad(o, note) {
  MAT = Object.assign({}, MAT_D, o);
  MATNET = { key: '', m: null };
  matStoreImg();
  matStore();
  matApply();
  matShare();
  matPreview(note);
}

function matFile(inp) {
  const f = inp.files && inp.files[0];
  inp.value = '';
  if (!f) return;
  const r = new FileReader();
  r.onload = () => matImg(r.result).then((im) => matLoad(matShrink(im)), () => toast('No se pudo leer esa imagen'));
  r.readAsDataURL(f);
}

async function matUrl() {
  const u = $('matu').value.trim();
  if (!/^https?:\/\//i.test(u)) return toast('Pega una URL que empiece por http(s)://');
  try {
    /* con CORS permitido se guarda como imagen propia: persiste y los demás pueden verla */
    matLoad(matShrink(await matImg(u, true)));
  } catch (e) {
    try {
      const im = await matImg(u);
      matLoad({ src: u, w: im.naturalWidth, h: im.naturalHeight }, 'Ese sitio no permite compartir la imagen: solo tú verás este playmat. Súbela como archivo para que los demás también la vean.');
    } catch (e2) {
      toast('No se pudo cargar esa URL. Descarga la imagen y súbela.');
    }
  }
}

function matSet(k, v) {
  MAT[k] = v;
  matStore();
  matApply();
  matPreview();
  if (/^data:/.test(MAT.src)) matShare();
}

function matReset() {
  Object.assign(MAT, { x: 50, y: 50, z: 100, fit: 'cover', dim: 25 });
  matStore();
  matApply();
  matShare();
  openMatEd();
}

function matRemove() {
  MAT = Object.assign({}, MAT_D, { src: '' });
  MATNET = { key: '', m: null };
  try {
    localStorage.removeItem('edh_matimg');
  } catch (e) {}
  matStore();
  matApply();
  matShare(1);
  closeModal();
}

function matToggleOthers(on) {
  MATSHOW = on ? 1 : 0;
  LS.s('edh_matoth', MATSHOW);
  matApply();
}

/* Forma de un tablero para la vista previa: el real si hay partida, si no una proporción típica. */
function matBox() {
  const el = document.querySelector('#boards .pl.big') || document.querySelector('#boards .pl');
  return el && el.clientWidth > 40 && el.clientHeight > 40 ? [el.clientWidth, el.clientHeight] : [innerWidth * 0.68, innerHeight * 0.58];
}

function matPreview(note) {
  const box = $('matp');
  if (!box) return;
  const [bw, bh] = matBox(),
    maxW = Math.max(220, $('mdb').clientWidth - 36),
    w = Math.min(maxW, 380),
    h = w * (bh / bw);
  box.style.width = w + 'px';
  box.style.height = h + 'px';
  if (!matOk(MAT)) {
    box.style.background = '#12131a';
    $('math').textContent = 'Sube una imagen o pega una URL: se verá en tu tablero, y los demás jugadores la verán en el tuyo.';
    return;
  }
  box.style.background = bgCss(w, h, MAT);
  const g = bgGeom(bw, bh, MAT),
    gap = g.w < bw - 1 || g.h < bh - 1,
    crop = 1 - Math.min(1, bw / g.w) * Math.min(1, bh / g.h),
    shared = /^data:/.test(MAT.src);
  $('math').textContent =
    (note || '') +
    ' ' +
    (gap
      ? '⚠ Quedan bordes vacíos: sube el zoom o usa «Rellenar».'
      : crop > 0.45
        ? '⚠ Se recorta ' + Math.round(crop * 100) + '% de la imagen: arrástrala para elegir qué se ve.'
        : '✓ Encuadre correcto.') +
    (shared || note ? '' : ' (Solo tú la verás.)');
  ['z', 'x', 'y', 'dim'].forEach((k) => {
    $('matv_' + k).textContent = Math.round(MAT[k]) + '%';
    $('mats_' + k).value = MAT[k];
  });
  document.querySelectorAll('#mdb .matfit button').forEach((b) => b.classList.toggle('on', b.dataset.v === MAT.fit));
}

function openMatEd() {
  const sl = (k, lb, mn, mx) =>
    '<div class="mrow"><span>' + lb + ' <b id="matv_' + k + '"></b></span><input type="range" id="mats_' + k +
    '" min="' + mn + '" max="' + mx + '" value="' + MAT[k] + '" oninput="matSet(\'' + k + '\',+this.value)" aria-label="' + lb + '"></div>';
  modal(
    '<h3>🎴 Mi playmat</h3><div id="matp" class="bgprev"></div>' +
      '<p id="math" class="mu"></p>' +
      '<div class="row"><label class="btn">📁 Subir imagen<input type="file" accept="image/*" hidden onchange="matFile(this)"></label>' +
      '<input id="matu" placeholder="o pega la URL de una imagen" style="flex:1;min-width:140px" aria-label="URL de la imagen"><button onclick="matUrl()">Usar URL</button></div>' +
      '<div class="mrow"><span>Modo</span><span class="seg matfit"><button data-v="cover" onclick="matSet(\'fit\',\'cover\')">Rellenar</button><button data-v="contain" onclick="matSet(\'fit\',\'contain\')">Ajustar entera</button></span></div>' +
      sl('z', 'Zoom', 50, 300) + sl('x', 'Posición horizontal', 0, 100) + sl('y', 'Posición vertical', 0, 100) + sl('dim', 'Oscurecer (para ver bien las cartas)', 0, 85) +
      '<div class="mrow"><span>Ver los playmats de los demás jugadores</span><input type="checkbox" ' + (MATSHOW ? 'checked' : '') + ' onchange="matToggleOthers(this.checked)" aria-label="Ver los playmats de los demás jugadores"></div>' +
      '<div class="mbtns"><button onclick="matReset()">Restablecer encuadre</button><button onclick="matRemove()">Quitar playmat</button><button class="pri" onclick="closeModal()">Listo</button></div>'
  );
  const box = $('matp');
  let d = null;
  box.onpointerdown = (e) => {
    if (matOk(MAT)) {
      d = { x: e.clientX, y: e.clientY, px: MAT.x, py: MAT.y };
      box.setPointerCapture(e.pointerId);
    }
  };
  box.onpointermove = (e) => {
    if (!d) return;
    const bw = box.clientWidth,
      bh = box.clientHeight,
      g = bgGeom(bw, bh, MAT),
      fx = bw - g.w,
      fy = bh - g.h;
    if (Math.abs(fx) > 1) MAT.x = Math.max(0, Math.min(100, d.px + ((e.clientX - d.x) / fx) * 100));
    if (Math.abs(fy) > 1) MAT.y = Math.max(0, Math.min(100, d.py + ((e.clientY - d.y) / fy) * 100));
    matApply();
    matPreview();
  };
  box.onpointerup = box.onpointercancel = () => {
    if (d) {
      matStore();
      if (/^data:/.test(MAT.src)) matShare();
    }
    d = null;
  };
  matPreview();
}
