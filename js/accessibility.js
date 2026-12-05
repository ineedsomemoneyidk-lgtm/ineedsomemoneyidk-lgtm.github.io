/* accessibility.js — Opciones de accesibilidad y todo lo que no encaja en otro módulo: teclado, táctil, arrastre, fondos, distribución, zona de tierras. */

let DR = null;

const BGS = [
  ['slate', 'Pizarra'],
  ['night', 'Noche'],
  ['warm', 'Cálido'],
  ['mist', 'Bruma'],
  ['custom', '🖼 Imagen propia'],
];

const LAYS = [
  ['focus', '🔍', 'Enfoque'],
  ['top', '▤', 'Fila superior'],
  ['grid', '▦', '4 cuadros'],
];

let BG = LS.g('edh_bg', 'slate');

let LAY = LS.g('edh_lay', 'focus');

/* ===== Fondo propio: imagen subida o URL, con zoom/posición/oscurecido para que encuadre bien ===== */
const BGC_D = { w: 0, h: 0, x: 50, y: 50, z: 100, fit: 'cover', dim: 35 };
let BGC = Object.assign({}, BGC_D, LS.g('edh_bgc', {}), { src: LS.g('edh_bgimg', '') });

/* Tamaño en px de la imagen dentro de una caja bw×bh según modo (rellenar/ajustar) y zoom. */
function bgGeom(bw, bh, c) {
  const k = (c.fit === 'contain' ? Math.min : Math.max)(bw / c.w, bh / c.h) * (c.z / 100);
  return { w: c.w * k, h: c.h * k };
}

function bgCss(bw, bh, c) {
  const g = bgGeom(bw, bh, c),
    d = (c.dim / 100).toFixed(2);
  return (
    'linear-gradient(rgba(8,9,14,' + d + '),rgba(8,9,14,' + d + ')),url("' +
    String(c.src).replace(/["\\\n]/g, encodeURIComponent) + '") ' +
    c.x + '% ' + c.y + '% / ' + g.w.toFixed(1) + 'px ' + g.h.toFixed(1) + 'px no-repeat,#12131a'
  );
}

function bgApply() {
  const st = document.body.style;
  if (BG === 'custom' && BGC.src && BGC.w)
    st.setProperty('--bg', bgCss(innerWidth, innerHeight, BGC));
  else st.removeProperty('--bg');
}

function bgSave() {
  const { src, ...rest } = BGC;
  LS.s('edh_bgc', rest);
}

function bgStoreImg() {
  try {
    localStorage.setItem('edh_bgimg', JSON.stringify(BGC.src));
  } catch (e) {
    toast('La imagen es muy pesada para guardarla: se usará solo en esta sesión');
  }
}

function setBg(v) {
  if (v === 'custom' && !(BGC.src && BGC.w)) v = 'slate';
  BG = v;
  LS.s('edh_bg', v);
  document.body.dataset.bg = v;
  document.querySelectorAll('.bgsel').forEach((s) => {
    s.value = v;
  });
  bgApply();
}

/* Selector de fondo: «Imagen propia» abre el editor de encuadre. */
function bgPick(v) {
  if (v === 'custom') return openBgEd();
  setBg(v);
}

function bgLoad(src, w, h) {
  BGC = Object.assign({}, BGC_D, { src, w, h });
  bgStoreImg();
  bgSave();
  setBg('custom');
  bgPreview();
}

function bgFile(inp) {
  const f = inp.files && inp.files[0];
  inp.value = '';
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    const im = new Image();
    im.onload = () => {
      // se reduce a 1920 px para que quepa en el almacenamiento del navegador
      const k = Math.min(1, 1920 / Math.max(im.naturalWidth, im.naturalHeight)),
        cv = document.createElement('canvas');
      cv.width = Math.round(im.naturalWidth * k);
      cv.height = Math.round(im.naturalHeight * k);
      cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
      bgLoad(cv.toDataURL('image/jpeg', 0.85), cv.width, cv.height);
    };
    im.onerror = () => toast('No se pudo leer esa imagen');
    im.src = r.result;
  };
  r.readAsDataURL(f);
}

function bgUrl() {
  const u = $('bgu').value.trim();
  if (!/^https?:\/\//i.test(u)) return toast('Pega una URL que empiece por http(s)://');
  const im = new Image();
  im.onload = () => bgLoad(u, im.naturalWidth, im.naturalHeight);
  im.onerror = () => toast('No se pudo cargar esa URL (puede bloquear el uso externo). Descarga la imagen y súbela.');
  im.src = u;
}

function bgSet(k, v) {
  BGC[k] = v;
  bgSave();
  bgApply();
  bgPreview();
}

function bgReset() {
  Object.assign(BGC, { x: 50, y: 50, z: 100, fit: 'cover', dim: 35 });
  bgSave();
  bgApply();
  openBgEd();
}

function bgRemove() {
  BGC = Object.assign({}, BGC_D, { src: '' });
  try {
    localStorage.removeItem('edh_bgimg');
  } catch (e) {}
  bgSave();
  setBg('slate');
  closeModal();
}

/* Vista previa con la proporción real de tu pantalla y las franjas que tapa la interfaz. */
function bgPreview() {
  const box = $('bgp');
  if (!box) return;
  const asp = innerWidth / innerHeight,
    maxW = Math.max(220, $('mdb').clientWidth - 36),
    w = Math.min(maxW, innerHeight * 0.38 * asp),
    h = w / asp;
  box.style.width = w + 'px';
  box.style.height = h + 'px';
  if (!(BGC.src && BGC.w)) {
    box.style.background = '#12131a';
    $('bgh').textContent = 'Sube una imagen o pega una URL para empezar.';
    return;
  }
  box.style.background = bgCss(w, h, BGC);
  $('bgt').style.height = (96 / innerHeight) * 100 + '%';
  $('bgb').style.height = (190 / innerHeight) * 100 + '%';
  const g = bgGeom(innerWidth, innerHeight, BGC),
    gap = g.w < innerWidth - 1 || g.h < innerHeight - 1,
    crop = 1 - Math.min(1, innerWidth / g.w) * Math.min(1, innerHeight / g.h),
    low = BGC.w < innerWidth * 0.6 && BGC.h < innerHeight * 0.6;
  $('bgh').textContent = gap
    ? '⚠ Quedan bordes vacíos: sube el zoom o usa «Rellenar».'
    : crop > 0.45
      ? '⚠ Se recorta ' + Math.round(crop * 100) + '% de la imagen: arrástrala para elegir qué se ve o baja el zoom.'
      : low
        ? '⚠ La imagen es pequeña y se verá borrosa; el encuadre es correcto.'
        : '✓ Encuadre correcto (se recorta ' + Math.round(crop * 100) + '%). Arrastra la vista previa para mover la imagen.';
  ['z', 'x', 'y', 'dim'].forEach((k) => {
    $('bgv_' + k).textContent = Math.round(BGC[k]) + '%';
    $('bgs_' + k).value = BGC[k];
  });
  document.querySelectorAll('#mdb .bgfit button').forEach((b) => b.classList.toggle('on', b.dataset.v === BGC.fit));
}

function openBgEd() {
  const sl = (k, lb, mn, mx) =>
    '<div class="mrow"><span>' + lb + ' <b id="bgv_' + k + '"></b></span><input type="range" id="bgs_' + k +
    '" min="' + mn + '" max="' + mx + '" value="' + BGC[k] + '" oninput="bgSet(\'' + k + '\',+this.value)" aria-label="' + lb + '"></div>';
  modal(
    '<h3>🖼 Fondo personalizado</h3><div id="bgp" class="bgprev"><i id="bgt" class="bgz">interfaz</i><i id="bgb" class="bgz bot">mano y zonas</i></div>' +
      '<p id="bgh" class="mu"></p>' +
      '<div class="row"><label class="btn">📁 Subir imagen<input type="file" accept="image/*" hidden onchange="bgFile(this)"></label>' +
      '<input id="bgu" placeholder="o pega la URL de una imagen" style="flex:1;min-width:140px" aria-label="URL de la imagen"><button onclick="bgUrl()">Usar URL</button></div>' +
      '<div class="mrow"><span>Modo</span><span class="seg bgfit"><button data-v="cover" onclick="bgSet(\'fit\',\'cover\')">Rellenar</button><button data-v="contain" onclick="bgSet(\'fit\',\'contain\')">Ajustar entera</button></span></div>' +
      sl('z', 'Zoom', 50, 300) + sl('x', 'Posición horizontal', 0, 100) + sl('y', 'Posición vertical', 0, 100) + sl('dim', 'Oscurecer (para ver bien las cartas)', 0, 85) +
      '<div class="mbtns"><button onclick="bgReset()">Restablecer encuadre</button><button onclick="bgRemove()">Quitar imagen</button><button class="pri" onclick="closeModal()">Listo</button></div>'
  );
  const box = $('bgp');
  let d = null;
  box.onpointerdown = (e) => {
    if (BGC.src) {
      d = { x: e.clientX, y: e.clientY, px: BGC.x, py: BGC.y };
      box.setPointerCapture(e.pointerId);
    }
  };
  box.onpointermove = (e) => {
    if (!d) return;
    const bw = box.clientWidth, bh = box.clientHeight, g = bgGeom(bw, bh, BGC);
    const fx = bw - g.w, fy = bh - g.h;
    if (Math.abs(fx) > 1) BGC.x = Math.max(0, Math.min(100, d.px + ((e.clientX - d.x) / fx) * 100));
    if (Math.abs(fy) > 1) BGC.y = Math.max(0, Math.min(100, d.py + ((e.clientY - d.y) / fy) * 100));
    bgApply();
    bgPreview();
  };
  box.onpointerup = box.onpointercancel = () => {
    if (d) bgSave();
    d = null;
  };
  bgPreview();
}

addEventListener('resize', bgApply);

function pvShow(el) {
  const n = el.dataset.n,
    d = info(n),
    r = el.getBoundingClientRect(),
    f = $('pvf'),
    a = (d.tr || []).length + (d.spell || []).length;
  f.innerHTML =
    '<img src="' +
    IMG(n, 'normal') +
    '" alt=""><div class="pt"><b>' +
    esc(n) +
    '</b><br>' +
    esc(d.t || '') +
    '<br>' +
    esc(d.o || '') +
    (a ? '<br>⚡ ' + a + ' efecto(s) automatizado(s)' : '') +
    ((d.man || []).length ? '<br>⚠ Manual: ' + esc(d.man.join(' / ')) : '') +
    '</div>';
  f.className = (r.left + r.width / 2 > innerWidth / 2 ? 'L' : 'R') + ' on';
}

function pvHide() {
  $('pvf').classList.remove('on');
}

function toggleLZ() {
  LZ = LZ ? 0 : 1;
  LS.s('edh_lz', LZ);
  render(1);
}

let LZ = LS.g('edh_lz', 0);

let DRT = 0;

document.addEventListener(
  'click',
  (e) => {
    if (!isTouch() || !S || $('game').classList.contains('hide')) return;
    const c = e.target.closest('.cd[data-own],.cd[data-hi],.cd[data-cmd]');
    if (!c || c.closest('#cm,#mull,#md') || e.target.closest('button')) return;
    e.preventDefault();
    e.stopPropagation();
    if (Date.now() - DRT < 350) return;
    const r = c.getBoundingClientRect();
    openCm(c, r.left, r.bottom);
  },
  true
);

document.addEventListener('contextmenu', (e) => {
  if (!S || $('game').classList.contains('hide')) return;
  const c = e.target.closest('.cd[data-own],.cd[data-hi],.cd[data-cmd]');
  if (!c || c.closest('#cm,#mull')) return;
  e.preventDefault();
  let x = e.clientX,
    y = e.clientY;
  if (!x && !y) {
    const r = c.getBoundingClientRect();
    x = r.right;
    y = r.top;
  }
  openCm(c, x, y);
});

function cycleLay() {
  const i = LAYS.findIndex((x) => x[0] === LAY);
  LAY = LAYS[(i + 1) % LAYS.length][0];
  LS.s('edh_lay', LAY);
  if (S) render(1);
}

/* Posición (0..1) de una carta en el campo: la misma fórmula que el CSS (left/top = (contenedor − carta) · fracción) */
const FREE_H = 1.393;
function boardDropPos(cx, cy) {
  const el = document.elementFromPoint(cx, cy),
    sec = el && el.closest('#boards .pl');
  if (!el || !el.closest('#boards')) return null;
  const b = sec && !sec.classList.contains('mini') && +sec.dataset.q === HUD ? sec.querySelector('.bfa') : null;
  if (!b) return { x: null, y: null };
  const r = b.getBoundingClientRect(),
    pr = document.createElement('div');
  pr.className = 'cd free';
  pr.style.visibility = 'hidden';
  b.appendChild(pr);
  const w = pr.offsetWidth || 94;
  pr.remove();
  const cl = (v) => Math.max(0, Math.min(1, v));
  return {
    x: cl((cx - r.left - w / 2) / Math.max(1, b.clientWidth - w)),
    y: cl((cy - r.top - (w * FREE_H) / 2) / Math.max(1, b.clientHeight - w * FREE_H)),
  };
}

/* Mover una carta del campo arrastrándola */
document.addEventListener('pointerdown', (e) => {
  const c = e.target.closest('.cd.free[data-own]');
  if (!c || e.button || e.target.closest('button')) return;
  const b = c.parentNode,
    w = c.offsetWidth,
    W = Math.max(1, b.clientWidth - w),
    H = Math.max(1, b.clientHeight - w * FREE_H),
    x0 = parseFloat(c.dataset.x),
    y0 = parseFloat(c.dataset.y);
  DR = {
    c,
    pid: e.pointerId,
    l: c.offsetLeft,
    t: c.offsetTop,
    sx: e.clientX,
    sy: e.clientY,
    W,
    H,
    x0: isNaN(x0) ? c.offsetLeft / W : x0,
    y0: isNaN(y0) ? c.offsetTop / H : y0,
    mv: 0,
    dx: 0,
    dy: 0,
  };
});

document.addEventListener('pointermove', (e) => {
  if (!DR) return;
  DR.dx = e.clientX - DR.sx;
  DR.dy = e.clientY - DR.sy;
  if (!DR.mv && Math.hypot(DR.dx, DR.dy) < 6) return;
  if (!DR.mv) {
    try {
      DR.c.setPointerCapture(DR.pid);
    } catch (x) {}
    pvHide();
  }
  DR.mv = 1;
  DR.c.style.left = DR.l + DR.dx + 'px';
  DR.c.style.top = DR.t + DR.dy + 'px';
  DR.c.style.zIndex = 50;
});

document.addEventListener('pointerup', () => {
  const d = DR;
  DR = null;
  if (!d || !d.mv) return;
  DRT = Date.now();
  const cl = (v) => Math.max(0, Math.min(1, v));
  act('moveBf', +d.c.dataset.q, +d.c.dataset.id, cl(d.x0 + d.dx / d.W), cl(d.y0 + d.dy / d.H));
});

document.addEventListener('pointercancel', () => {
  const d = DR;
  DR = null;
  if (d && d.mv && S) render(1);
});

/* Lanzar una carta de la mano arrastrándola al tablero: se lanza al soltar (en el punto donde se suelta).
   Soltarla fuera del tablero (o con Esc) la cancela. Con el dedo solo arrastra hacia arriba/abajo: de lado se desplaza la mano. */
let HD = null;
const handDragged = () => Date.now() - DRT < 350;
function hdEnd(cancel) {
  const d = HD;
  HD = null;
  const bd = $('boards');
  if (bd) bd.classList.remove('dropok');
  if (!d) return;
  if (d.g) {
    d.g.remove();
    d.c.style.opacity = '';
  }
  return d;
}

document.addEventListener('pointerdown', (e) => {
  const c = e.target.closest('#hand .cd[data-hi]');
  if (!c || e.button || !S || e.target.closest('button')) return;
  HD = { c, k: +c.dataset.hi, q: +c.dataset.q, sx: e.clientX, sy: e.clientY, g: null, touch: e.pointerType === 'touch' };
});

document.addEventListener('pointermove', (e) => {
  if (!HD) return;
  const dx = e.clientX - HD.sx,
    dy = e.clientY - HD.sy;
  if (!HD.g) {
    if (Math.hypot(dx, dy) < 8) return;
    if (HD.touch && Math.abs(dx) > Math.abs(dy)) return void hdEnd();
    const r = HD.c.getBoundingClientRect(),
      g = HD.c.cloneNode(true);
    ['data-hi', 'data-q', 'onclick', 'onmouseenter', 'onmouseleave', 'onfocus', 'onblur', 'role', 'tabindex', 'id'].forEach(
      (a) => g.removeAttribute(a)
    );
    g.className = 'cd hghost';
    g.style.cssText = '--w:' + HD.c.offsetWidth + 'px;left:0;top:0;';
    document.body.appendChild(g);
    HD.g = g;
    HD.w = g.offsetWidth;
    HD.h = g.offsetHeight;
    HD.c.style.opacity = '.3';
    try {
      HD.c.setPointerCapture(e.pointerId);
    } catch (x) {}
    pvHide();
    hidePop();
  }
  HD.g.style.transform = 'translate(' + (e.clientX - HD.w / 2) + 'px,' + (e.clientY - HD.h / 2) + 'px) rotate(4deg)';
  const el = document.elementFromPoint(e.clientX, e.clientY),
    on = !!(el && el.closest('#boards'));
  $('boards').classList.toggle('dropok', on);
});

document.addEventListener('pointerup', (e) => {
  const d = hdEnd();
  if (!d || !d.g) return;
  DRT = Date.now();
  const pos = boardDropPos(e.clientX, e.clientY);
  if (!pos || !S || d.q !== HUD) return;
  playAt(d.q, d.k, pos.x, pos.y);
});

document.addEventListener('pointercancel', () => hdEnd(true));
/* la imagen de la carta no se arrastra sola (cancelaría el arrastre con puntero) */
document.addEventListener('dragstart', (e) => {
  if (e.target && e.target.closest && e.target.closest('.cd')) e.preventDefault();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && HD && HD.g) hdEnd(true);
});

document.addEventListener('keydown', (e) => {
  const t = e.target;
  if (
    (e.key === 'Enter' || (e.key === ' ' && $('game').classList.contains('hide'))) &&
    t.matches &&
    t.matches('.cd[role=button],.it,.dk,.ct,.pl.mini,.zs[role=button]')
  ) {
    e.preventDefault();
    t.click();
    return;
  }
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && t.closest && t.closest('#hand')) {
    const sb = e.key === 'ArrowLeft' ? t.previousElementSibling : t.nextElementSibling;
    if (sb) {
      e.preventDefault();
      sb.focus();
    }
    return;
  }
  if (e.key === 'Escape') {
    hidePop();
    closeModal();
    return;
  }
  if (
    !S ||
    $('game').classList.contains('hide') ||
    /INPUT|TEXTAREA|SELECT/.test(t.tagName || '') ||
    !$('md').classList.contains('hide') ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey
  )
    return;
  const k = e.key.toLowerCase();
  if (k === ' ') e.preventDefault();
  if (k === 'v') cycleLay();
  else if (k === 'n') act('nextTurn');
  else if (k === 'a') {
    const ae = document.activeElement,
      h =
        (ae &&
        ae.matches &&
        ae.matches('#game .cd[data-hi],#game .cd[data-own],#game .cd[data-cmd]')
          ? ae
          : null) ||
        document.querySelector(
          '#game .cd[data-own]:hover,#game .cd[data-hi]:hover,#game .cd[data-cmd]:hover'
        );
    if (h) {
      const r = h.getBoundingClientRect();
      openCm(h, r.right, r.top);
    } else toast('Pasa el mouse sobre una carta y pulsa A (o clic derecho)');
  } else if (k === 'f' || k === ' ') act('nextPhase');
  else if (k === 't') {
    const h = document.querySelector('#game .cd[data-id]:hover');
    if (h) tapClick(+h.dataset.q, +h.dataset.id);
    else toast('Pasa el mouse sobre una carta y pulsa T');
  } else if (k === 'r') act('resolveTop');
  else if (k === 'c') act('comboOpen', HUD);
});

document.addEventListener('keyup', (e) => {
  if (
    e.key === ' ' &&
    S &&
    !$('game').classList.contains('hide') &&
    !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName || '') &&
    $('md').classList.contains('hide')
  )
    e.preventDefault();
});

window.addEventListener('resize', () => {
  if (S && !$('game').classList.contains('hide')) render(1);
});

/* ===== Panel de opciones de accesibilidad =====
   Aquí vive todo lo que no encaja en otro módulo: ajustes de uso táctil, movimiento, tamaño, tablero y atajos. */
const A11 = {
  touch: LS.g('edh_a_touch', 'auto'),
  motion: LS.g('edh_a_motion', 0),
  big: LS.g('edh_a_big', 0),
};
const isTouch = () =>
  A11.touch === 'on' || (A11.touch === 'auto' && matchMedia('(pointer:coarse)').matches);
function a11yApply() {
  document.body.classList.toggle(
    'rm',
    !!A11.motion || matchMedia('(prefers-reduced-motion:reduce)').matches
  );
  document.body.classList.toggle('big', !!A11.big);
}
function a11ySet(k, v) {
  A11[k] = v;
  LS.s('edh_a_' + k, v);
  a11yApply();
  openA11y();
}
const SHORTCUTS = [
  ['Espacio / F', 'Siguiente fase'],
  ['N', 'Pasar turno'],
  ['T', 'Girar la carta bajo el cursor (si ya está girada, usa su efecto de enderezar)'],
  ['C', 'Combos infinitos que ya descubriste'],
  ['A / clic derecho', 'Menú de acciones de la carta'],
  ['R', 'Resolver el tope de la pila'],
  ['V', 'Cambiar distribución del tablero'],
  ['← →', 'Moverse por la mano'],
  ['Esc', 'Cerrar menús y ventanas'],
  ['Doble clic', 'Girar una carta (también en pantallas táctiles)'],
];
function openA11y() {
  hidePop();
  const seg = (k, opts) =>
    `<div class="seg" role="group">${opts.map(([v, l]) => `<button class="${A11[k] === v ? 'on' : ''}" aria-pressed="${A11[k] === v}" onclick="a11ySet('${k}',${typeof v === 'string' ? `'${v}'` : v})">${l}</button>`).join('')}</div>`;
  const p = S && S.P && S.P[HUD];
  modal(`<h3>♿ Accesibilidad y opciones</h3>
  <div class="mrow"><span>Tocar una carta abre su menú</span>${seg('touch', [
    ['auto', 'Auto'],
    ['on', 'Sí'],
    ['off', 'No'],
  ])}</div>
  <div class="mrow"><span>Reducir movimiento</span>${seg('motion', [
    [0, 'No'],
    [1, 'Sí'],
  ])}</div>
  <div class="mrow"><span>Botones y texto grandes</span>${seg('big', [
    [0, 'No'],
    [1, 'Sí'],
  ])}</div>
  ${p ? `<div class="mrow"><span>Comandante vuelve solo a la zona de mando (si no, tú eliges desde el cementerio/exilio)</span><button onclick="act('setOpt',HUD,'cza',${p.cza === false});setTimeout(openA11y,200)">${p.cza === false ? 'No' : 'Sí'}</button></div>` : ''}
  <div class="mrow"><span>Zona de tierras (solo tu pantalla)</span><button onclick="toggleLZ();openA11y()">${LZ ? 'Activada' : 'Desactivada'}</button></div>
  ${p ? `<div class="mrow"><span>Autotapear tierras al lanzar</span><button onclick="act('setOpt',HUD,'at',${!p.at});setTimeout(openA11y,200)">${p.at ? 'Activado' : 'Desactivado'}</button></div>` : ''}
  <div class="mrow"><span>Fondo</span><select class="bgsel" onchange="bgPick(this.value)">${BGS.map((b) => `<option value="${b[0]}"${b[0] === BG ? ' selected' : ''}>${b[1]}</option>`).join('')}</select><button onclick="openBgEd()">🖼 Ajustar</button></div>
  <div class="mrow"><span>Playmat (tu tablero; los demás lo ven)</span><button onclick="openMatEd()">🎴 Mi playmat</button></div>
  <div class="mrow"><span>Distribución del tablero</span><button onclick="cycleLay();openA11y()">${(LAYS.find((l) => l[0] === LAY) || LAYS[0])[2]}</button></div>
  <h4>Atajos de teclado</h4><div class="dl">${SHORTCUTS.map((x) => `<div class="dr"><span><kbd>${x[0]}</kbd></span><span>${x[1]}</span></div>`).join('')}</div>
  <div class="mbtns"><button onclick="closeModal()">Cerrar</button></div>`);
}
