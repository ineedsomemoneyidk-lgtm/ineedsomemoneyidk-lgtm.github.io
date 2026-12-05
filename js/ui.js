/* ui.js — Render del DOM: menús, constructor, tablero, mano, menú de cartas y ventanas. */

let CHM = 0;

let LASTPR = 0;

let LASTERR = 0;

let HUD = 0;

let VIEW = 0;

let SEL = [];

let CHATN = 0;

let LASTFL = 0;

let LASTAP = -1;

let LASTPH = '';

let selDeck = LS.g('edh_last', 0);

let RP = 4;

let BMODE = 'card';

let FIND = {};

/* Bracket pedido en Buscar mazos (0 = cualquiera). */
let FBR = LS.g('edh_fbr', 0);

let LASTRES = [];

function pips(mc) {
  return (mc || '')
    .replace(/\{/g, '')
    .split('}')
    .filter(Boolean)
    .map(
      (x) =>
        '<i class="pip p' + (/^[WUBRGC]$/.test(x) ? x : 'N') + '">' + x.replace('/', '') + '</i>'
    )
    .join('');
}

function ctype(t) {
  t = t || '';
  return /Land/.test(t)
    ? 'Tierras'
    : /Creature/.test(t)
      ? 'Criaturas'
      : /Planeswalker/.test(t)
        ? 'Planeswalkers'
        : /Instant/.test(t)
          ? 'Instantáneos'
          : /Sorcery/.test(t)
            ? 'Conjuros'
            : /Artifact/.test(t)
              ? 'Artefactos'
              : /Enchantment/.test(t)
                ? 'Encantamientos'
                : 'Otros';
}

const GORD = [
  'Criaturas',
  'Planeswalkers',
  'Instantáneos',
  'Conjuros',
  'Artefactos',
  'Encantamientos',
  'Tierras',
  'Otros',
];

function toast(m) {
  const t = $('toast');
  t.textContent = m;
  t.classList.add('on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('on'), 2400);
}

function modal(h, big) {
  $('mdb').innerHTML = h;
  $('mdb').classList.toggle('big', !!big);
  $('md').classList.remove('hide');
}

function closeModal() {
  $('md').classList.add('hide');
  $('mdb').classList.remove('big');
  $('mdb').innerHTML = '';
}

const ctile = (n, fn, q, cap) =>
  '<div class="ct" role="button" tabindex="0" aria-label="' +
  esc(n) +
  '" data-n="' +
  esc(n) +
  '" onclick="' +
  fn +
  '(this.dataset.n)" onmouseenter="pvShow(this)" onmouseleave="pvHide()"><img src="' +
  IMG(n, 'small') +
  '" alt="" loading="lazy">' +
  (q ? '<span class="q">×' + q + '</span>' : '') +
  (cap ? '<span class="cn">' + esc(n) + '</span>' : '') +
  '</div>';

/* ===== MIS MAZOS (nube) ===== */
/* Bracket estimado de un mazo guardado; null si aún no se conocen casi todas sus cartas. */
function deckBracket(d) {
  if (!d.cards.length) return null;
  const known = d.cards.filter((c) => CACHE[c.n]).length;
  if (known < d.cards.length * 0.9) return null;
  return analyzeBracket(d.cards, cmdsOf(d), (n) => CACHE[n] || {});
}

function warns(d) {
  const w = [],
    C = (n) => CACHE[n] || {},
    tot = d.cards.reduce((a, c) => a + c.q, 0) + cmdsOf(d).length,
    nb = (c) => !/\bBasic\b[^—]*\bLand\b/.test(C(c.n).t || '');
  if (tot !== 100) w.push('Tiene ' + tot + ' cartas (deben ser 100).');
  if (!d.cmd) w.push('Falta elegir comandante.');
  if (d.cmd2) {
    const pc = partnerCheck(d.cmd, d.cmd2);
    if (!pc.ok) w.push(pc.why);
  }
  /* excepciones al singleton: «any number of cards named…» y «up to N cards named…» (Seven Dwarves, Nazgûl) */
  /* se suman todas las líneas de la misma carta y se cuenta también el comandante repetido dentro de las 99 */
  const cnt = {};
  d.cards.forEach((c) => (cnt[c.n] = (cnt[c.n] || 0) + c.q));
  cmdsOf(d).forEach((n) => {
    if (cnt[n]) cnt[n] += 1;
  });
  const dup = Object.keys(cnt).filter(
    (n) => cnt[n] > 1 && !/\bBasic\b[^—]*\bLand\b/.test(C(n).t || '') && !/a deck can have (any number|up to (?:\w+) )/i.test(C(n).o || '')
  );
  if (dup.length) w.push('Repetidas (singleton): ' + dup.join(', '));
  /* ¿puede la carta ser comandante? (criatura legendaria, «can be your commander», fondo, Doctor) */
  cmdsOf(d).forEach((n) => {
    const c = C(n);
    if (!CACHE[n]) return;
    const ok =
      (/Legendary/.test(c.t || '') && /Creature/.test(c.t || '')) ||
      /* regla 903.3 (Edge of Eternities, 2025): Vehículos y Naves legendarios con P/T */
      (/Legendary/.test(c.t || '') && /\b(Vehicle|Spacecraft)\b/.test(c.t || '') && c.pw != null && c.pw !== '') ||
      /can be your commander/i.test(c.o || '') ||
      /Legendary Enchantment — Background/.test(c.t || '');
    if (!ok) w.push(n + ' no puede ser comandante (debe ser una criatura, Vehículo o Nave legendarios con P/T, o decir «can be your commander»).');
    if (c.lg && c.lg !== 'legal') w.push('Comandante no legal en Commander: ' + n);
  });
  const nf = d.cards.filter((c) => !CACHE[c.n]).map((c) => c.n);
  if (nf.length) w.push('No encontradas en Scryfall: ' + nf.join(', '));
  const il = d.cards
    .filter((c) => CACHE[c.n] && CACHE[c.n].lg !== 'legal' && nb(c))
    .map((c) => c.n);
  if (il.length) w.push('No legales en Commander: ' + il.join(', '));
  const ci = cidOf(cmdsOf(d));
  if (CACHE[d.cmd]) {
    const o = d.cards
      .filter((c) => CACHE[c.n] && CACHE[c.n].ci.some((x) => !ci.includes(x)))
      .map((c) => c.n);
    if (o.length) w.push('Fuera de la identidad de color: ' + o.join(', '));
  }
  return w;
}

/* reparto de daño en curso (se guarda aquí hasta pulsar «Repartir») */
let DMGA = { id: 0, v: {} };
function dmgAdj(key, d) {
  const ch = S.ch;
  if (!ch || ch.k !== 'dmg') return;
  const v = DMGA.v,
    tot = ch.bl.reduce((s, b) => s + (v[b.id] | 0), 0) + (v.p | 0);
  if (d > 0 && tot >= ch.pw) return;
  if (d < 0 && !(v[key] | 0)) return;
  v[key] = (v[key] | 0) + d;
  render();
}

function renderDecks() {
  $('dk').innerHTML = decks.length
    ? decks
        .map((d) => {
          const w = warns(d),
            ci = cidOf(cmdsOf(d)),
            bk = deckBracket(d);
          return (
            '<div class="dk" role="button" tabindex="0" aria-label="Editar mazo ' +
            esc(d.name) +
            '" onclick="openEd(' +
            d.id +
            ')"><img class="art" src="' +
            IMG(d.cmd, 'art_crop') +
            '" alt="" onerror="this.style.visibility=\'hidden\'"><div class="in"><b>' +
            esc(d.name) +
            '</b><div class="mu">' +
            cmdsOf(d).map(esc).join(' + ') +
            '</div><div class="mu">' +
            (d.cards.reduce((a, c) => a + c.q, 0) + cmdsOf(d).length) +
            ' cartas · ' +
            pips(ci.map((x) => '{' + x + '}').join('')) +
            (bk
              ? ' <span class="bk b' +
                bk.bracket +
                '" title="Bracket estimado">B' +
                bk.bracket +
                '</span>'
              : '') +
            (w.length
              ? ' <span class="wn">⚠ ' + w.length + '</span>'
              : ' <span class="okc">✔</span>') +
            '</div></div><button class="x" aria-label="Borrar mazo" onclick="event.stopPropagation();delDeck(' +
            d.id +
            ')">✕</button></div>'
          );
        })
        .join('')
    : '<div class="empty">Aún no tienes mazos.<br><br><button class="pri" onclick="openEd(0)">＋ Crear el primero</button> <button onclick="openFind()">🔎 Buscar mazos</button></div>';
}

function delDeck(id) {
  if (!confirm('¿Borrar este mazo?')) return;
  decks = decks.filter((d) => d.id !== id);
  LS.s('edh_decks', decks);
  cloudSync();
  renderDecks();
}

/* ===== CONSTRUCTOR ===== */
function openEd(id) {
  ED = id
    ? JSON.parse(JSON.stringify(decks.find((d) => d.id === id)))
    : { id: 0, name: '', cmd: '', cmd2: null, cards: [] };
  BMODE = ED.cmd ? 'card' : 'cmd';
  go('builder');
  $('edn').value = ED.name;
  $('edc') && ($('edc').value = ED.comp || '');
  $('edt').value = '';
  $('edmsg').textContent = '';
  $('bq').value = '';
  btab(1);
  edRender();
  bsearch();
  sfColl(ED.cards.map((c) => c.n).concat(cmdsOf(ED)))
    .then(() => {
      edRender();
      bsearch();
    })
    .catch(() => {});
}

function btab(n) {
  $('bp1').classList.toggle('hide', n !== 1);
  $('bp2').classList.toggle('hide', n !== 2);
  $('bt1').classList.toggle('on', n === 1);
  $('bt2').classList.toggle('on', n === 2);
}

function pickCmd() {
  BMODE = 'cmd';
  btab(1);
  $('bq').value = '';
  bsearch();
  toast('Elige el comandante entre los resultados');
}

/* Segundo comandante (Partner, Partner with, Friends forever, Fondo, Doctor…). */
function pickCmd2() {
  if (!ED.cmd) return toast('Primero elige el comandante');
  if (!partnerQuery(ED.cmd))
    return toast(
      ED.cmd + ' no tiene Partner ni habilidad parecida: no admite un segundo comandante'
    );
  BMODE = 'cmd2';
  btab(1);
  $('bq').value = '';
  bsearch();
  toast('Elige al segundo comandante: solo se muestran los compatibles');
}

function dropCmd2() {
  ED.cmd2 = null;
  edRender();
  bsearch();
}

/* Bracket objetivo del mazo (0 = sin objetivo). */
function setBT(v) {
  ED.bt = +v || 0;
  edRender();
}

let sT;

function bsearch() {
  clearTimeout(sT);
  sT = setTimeout(async () => {
    if (!ED || cur !== 'builder') return;
    const ty = [...document.querySelectorAll('#bty .on')].map((x) => 't:' + x.dataset.v);
    let q = $('bq').value.trim() + (ty.length ? ' (' + ty.join(' or ') + ')' : '');
    if (BMODE === 'cmd') q += ' is:commander f:commander';
    else if (BMODE === 'cmd2') q += ' f:commander ' + (partnerQuery(ED.cmd) || '');
    else {
      q += ' f:commander';
      if (ED.cmd && $('bid').checked) q += ' id<=' + (cidOf(cmdsOf(ED)).join('') || 'c');
    }
    $('bres').innerHTML =
      '<div class="mu">' + (BMODE !== 'card' ? 'Comandantes populares…' : 'Buscando…') + '</div>';
    try {
      const j = await (
          await fetch(
            'https://api.scryfall.com/cards/search?unique=cards&order=edhrec&q=' +
              encodeURIComponent(q.trim())
          )
        ).json(),
        d = (j.data || []).slice(0, 60);
      d.forEach((c) => {
        if (!CACHE[c.name]) CACHE[c.name] = mk(c, c.name);
      });
      LS.s('edh_cache2', CACHE);
      LASTRES = d.map((c) => c.name);
      bshow();
    } catch (e) {
      $('bres').innerHTML = '<div class="wn">No se pudo conectar con Scryfall.</div>';
    }
  }, 350);
}

function bshow() {
  $('bres').innerHTML = LASTRES.length
    ? LASTRES.map((n) => ctile(n, 'bpick', (ED.cards.find((x) => x.n === n) || {}).q)).join('')
    : '<div class="mu">Sin resultados.</div>';
}

function bpick(n) {
  if (BMODE === 'cmd2') {
    const pc = partnerCheck(ED.cmd, n);
    if (!pc.ok) return toast(pc.why);
    ED.cmd2 = n;
    ED.cards = ED.cards.filter((c) => c.n !== n);
    BMODE = 'card';
    toast('Segundo comandante: ' + n);
    edRender();
    bsearch();
    return;
  }
  if (BMODE === 'cmd') {
    ED.cmd = n;
    ED.cards = ED.cards.filter((c) => c.n !== n);
    if (ED.cmd2 && (ED.cmd2 === n || !partnerCheck(n, ED.cmd2).ok)) {
      toast('Se quitó el segundo comandante: no es compatible con ' + n);
      ED.cmd2 = null;
    }
    BMODE = 'card';
    toast('Comandante: ' + n);
    edRender();
    bsearch();
    return;
  }
  if (n === ED.cmd || n === ED.cmd2) return;
  const c = ED.cards.find((x) => x.n === n);
  if (c) c.q++;
  else ED.cards.push({ n, q: 1 });
  edRender();
  bshow();
}

function incC(n) {
  const c = ED.cards.find((x) => x.n === n);
  if (c) c.q++;
  edRender();
  bshow();
}

function decC(n) {
  const c = ED.cards.find((x) => x.n === n);
  if (!c) return;
  if (--c.q <= 0) ED.cards = ED.cards.filter((x) => x !== c);
  edRender();
  bshow();
}

/* Panel del analizador de bracket del constructor: bracket estimado, motivos, límites del bracket objetivo. */
function bracketPanel() {
  if (!ED.cards.length) return '';
  const an = analyzeBracket(ED.cards, cmdsOf(ED), (n) => CACHE[n] || {}),
    miss = ED.cards.filter((c) => !CACHE[c.n]).length,
    tg = ED.bt || 0,
    over = bracketIssues(an, tg),
    li = (ok, t) => '<div class="' + (ok ? 'okc' : 'wn') + '">' + (ok ? '✔ ' : '⚠ ') + t + '</div>',
    list = (a) => (a.length ? ' <span class="mu">' + a.map(esc).join(', ') + '</span>' : ''),
    lim = tg ? (tg <= 2 ? 0 : tg === 3 ? 3 : 99) : 3;
  return (
    '<div class="bkp" aria-label="Analizador de bracket"><div class="bkh"><span class="bk b' +
    an.bracket +
    '">B' +
    an.bracket +
    '</span><div><b>' +
    esc(an.name) +
    '</b> <span class="mu">' +
    (an.estimated ? 'estimado' : 'mínimo por reglas') +
    '</span></div><label class="mu">Objetivo <select onchange="setBT(this.value)" aria-label="Bracket objetivo">' +
    ['—', '1', '2', '3', '4', '5']
      .map(
        (o, i) =>
          '<option value="' + i + '"' + (i === tg ? ' selected' : '') + '>' + o + '</option>'
      )
      .join('') +
    '</select></label></div>' +
    (tg
      ? over.length
        ? '<div class="wn">⚠ Supera el bracket ' +
          tg +
          ':</div>' +
          over.map((x) => '<div class="wn">· ' + esc(x) + '</div>').join('')
        : '<div class="okc">✔ Encaja en el bracket ' + tg + '</div>'
      : '') +
    '<details><summary>Detalle del análisis</summary>' +
    li(
      an.gc.length <= lim,
      'Game Changers: ' + an.gc.length + (tg ? '/' + (lim === 99 ? '∞' : lim) : '') + list(an.gc)
    ) +
    li(!an.mld.length, 'Destrucción masiva de tierras: ' + an.mld.length + list(an.mld)) +
    li(!an.extra.length, 'Turnos extra: ' + an.extra.length + list(an.extra)) +
    li(
      !an.combos.length,
      'Combos de 2 cartas conocidos: ' +
        an.combos.length +
        list(an.combos.map((c) => c.cards.join(' + ') + (c.early ? ' (temprano)' : '')))
    ) +
    '<div class="mu">Tutores: ' +
    an.tutors.length +
    list(an.tutors) +
    '</div><div class="mu">Maná rápido: ' +
    an.fast.length +
    list(an.fast) +
    '</div>' +
    (miss
      ? '<div class="mu">⚠ ' +
        miss +
        ' carta(s) sin datos de Scryfall: el análisis puede quedarse corto.</div>'
      : '') +
    '<div class="mu" style="margin-top:6px">Los Game Changers, el masivo y los turnos extra son reglas; los combos son una lista conocida (no exhaustiva) y 1/2 y 4/5 son estimaciones. La conversación con tu mesa manda.</div></details></div>'
  );
}

function edRender() {
  if (!ED) return;
  const C = (n) => CACHE[n] || {},
    w = warns(ED),
    tot = ED.cards.reduce((a, c) => a + c.q, 0) + cmdsOf(ED).length,
    cv = Array(8).fill(0),
    groups = {};
  ED.cards.forEach((c) => {
    const d = C(c.n);
    if (d.t && !/Land/.test(d.t)) cv[Math.min(7, Math.round(d.cost || 0))] += c.q;
    const g = ctype(d.t);
    (groups[g] = groups[g] || []).push(c);
  });
  const mx = Math.max(1, ...cv),
    ci = cidOf(cmdsOf(ED)),
    slot = (n, lbl, btns) =>
      '<div class="cmdslot">' +
      (n ? '<img class="cart" src="' + IMG(n, 'art_crop') + '" alt="">' : '') +
      '<div><div class="mu">' +
      lbl +
      '</div><b>' +
      (n ? esc(n) : '— sin elegir —') +
      '</b><div>' +
      pips((C(n).ci || []).map((x) => '{' + x + '}').join('')) +
      '</div>' +
      btns +
      '</div></div>',
    canP = ED.cmd && partnerQuery(ED.cmd);
  $('bright').innerHTML =
    slot(
      ED.cmd,
      ED.cmd2 ? 'Comandante 1' : 'Comandante',
      '<button class="sm" onclick="pickCmd()">' +
        (ED.cmd ? 'Cambiar comandante' : 'Elegir comandante') +
        '</button>'
    ) +
    (ED.cmd2
      ? slot(
          ED.cmd2,
          'Comandante 2 (pareja)',
          '<button class="sm" onclick="pickCmd2()">Cambiar</button> <button class="sm" onclick="dropCmd2()">Quitar</button>'
        )
      : canP
        ? '<div class="cmdslot"><div><div class="mu">' +
          esc(ED.cmd) +
          ' admite un segundo comandante</div><button class="sm" onclick="pickCmd2()">＋ Añadir segundo comandante</button></div></div>'
        : '') +
    (ED.cmd && ED.cmd2
      ? '<div class="mu">Identidad de color combinada: ' +
        pips(ci.map((x) => '{' + x + '}').join('') || '{C}') +
        '</div>'
      : '') +
    '<div><b>' +
    tot +
    '/100</b> cartas ' +
    (w.length
      ? '<span class="wn">⚠ ' + w.length + ' aviso(s)</span>'
      : '<span class="okc">✔ válido</span>') +
    '</div>' +
    bracketPanel() +
    '<div class="curve" aria-label="Curva de maná">' +
    cv
      .map(
        (n, i) =>
          '<div title="' +
          n +
          ' cartas de coste ' +
          i +
          '"><i style="height:' +
          Math.round((n / mx) * 46) +
          'px"></i><span>' +
          (i === 7 ? '7+' : i) +
          '</span></div>'
      )
      .join('') +
    '</div>' +
    w.map((x) => '<div class="wn">⚠ ' + esc(x) + '</div>').join('') +
    '<div class="dl">' +
    GORD.filter((g) => groups[g])
      .map(
        (g) =>
          '<h5>' +
          g +
          ' · ' +
          groups[g].reduce((a, c) => a + c.q, 0) +
          '</h5>' +
          groups[g]
            .sort((a, b) => a.n.localeCompare(b.n))
            .map(
              (c) =>
                '<div class="dr" data-n="' +
                esc(c.n) +
                '" onmouseenter="pvShow(this)" onmouseleave="pvHide()"><span>' +
                c.q +
                '× ' +
                esc(c.n) +
                '</span><span>' +
                pips(C(c.n).mc) +
                '</span><span><button class="sm" aria-label="Quitar una copia de ' +
                esc(c.n) +
                '" onclick="decC(this.closest(\'.dr\').dataset.n)">−</button> <button class="sm" aria-label="Añadir una copia de ' +
                esc(c.n) +
                '" onclick="incC(this.closest(\'.dr\').dataset.n)">+</button></span></div>'
            )
            .join('')
      )
      .join('') +
    '</div>';
}

async function load(r) {
  try {
    if (r.name && !$('edn').value) $('edn').value = r.name;
    if (r.cmd) ED.cmd = r.cmd;
    if (r.cmd2) ED.cmd2 = r.cmd2;
    if (r.comp) {
      ED.comp = r.comp;
      $('edc') && ($('edc').value = r.comp);
    }
    ED.cards = r.main.filter((c) => c.n !== ED.cmd && c.n !== ED.cmd2);
    $('edmsg').textContent = 'Consultando Scryfall…';
    await sfColl(ED.cards.map((c) => c.n).concat(cmdsOf(ED), r.sb || [], ED.comp || []));
    if (ED.cmd && !ED.cmd2 && r.sb) {
      // Moxfield/MTGO exportan los comandantes como «SB:»: si uno forma pareja válida con el comandante, es el segundo.
      const sb = r.sb.find((n) => {
        const pc = partnerCheck(ED.cmd, n);
        return pc.ok && !pc.unknown;
      });
      if (sb) ED.cmd2 = sb;
    }
    if (!ED.cmd) {
      const c = ED.cards.find(
        (c) => /Legendary/.test((CACHE[c.n] || {}).t || '') && /Creature/.test(CACHE[c.n].t)
      );
      if (c) {
        ED.cmd = c.n;
        ED.cards = ED.cards.filter((x) => x !== c);
      }
    }
    BMODE = ED.cmd ? 'card' : 'cmd';
    ED.cards = ED.cards.filter((c) => c.n !== ED.cmd2);
    $('edmsg').textContent = '✔ Importadas ' + ED.cards.length + ' cartas distintas.';
    edRender();
    btab(1);
    bsearch();
  } catch (e) {
    $('edmsg').textContent = 'Error: ' + e.message;
  }
}

function impText() {
  load(parseList($('edt').value));
}

function impFile(el) {
  const f = el.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => load(parseList(r.result));
  r.readAsText(f);
}

async function impDemo() {
  try {
    $('edmsg').textContent = 'Cargando mazo de prueba…';
    const d = await demoData();
    $('edn').value = d.name;
    ED.cmd = d.cmd;
    ED.cmd2 = null;
    ED.cards = d.cards;
    BMODE = 'card';
    $('edmsg').textContent = 'Listo.';
    edRender();
    btab(1);
    bsearch();
  } catch (e) {
    $('edmsg').textContent = 'Error: ' + e.message;
  }
}

function saveDeck() {
  const name = $('edn').value.trim() || (ED.cmd ? ED.cmd + ' · mazo' : '');
  if (!name || !ED.cmd || !ED.cards.length) {
    toast('Elige un comandante y añade cartas');
    return;
  }
  if (ED.cmd2) {
    const pc = partnerCheck(ED.cmd, ED.cmd2);
    if (!pc.ok) return toast(pc.why);
  }
  ED.name = name;
  ED.comp = ($('edc') && $('edc').value.trim()) || null;
  if (ED.id) decks = decks.map((d) => (d.id === ED.id ? ED : d));
  else {
    ED.id = Date.now();
    decks.push(ED);
  }
  LS.s('edh_decks', decks);
  cloudSync();
  toast('☁ Mazo guardado en tu nube');
  go('decks');
}

/* ===== BUSCAR MAZOS ===== */
let fT;

function findDeb() {
  clearTimeout(fT);
  fT = setTimeout(findGo, 350);
}

function openFind() {
  go('find');
  $('fbr').value = FBR;
  setFBR(FBR);
  if (!$('fres').innerHTML) findGo();
}

/* Elige el bracket de búsqueda (0 = cualquiera). */
function setFBR(v) {
  FBR = +v || 0;
  LS.s('edh_fbr', FBR);
  if ($('fbr')) $('fbr').value = FBR;
  const b = $('fbrb');
  if (b) b.classList.toggle('hide', !FBR);
  const t = $('fbrt');
  if (t) t.textContent = FBR ? BRACKET_INFO[FBR] : '';
}

const BRACKET_INFO = [
  '',
  'Exhibición: temático y casual; sin Game Changers, sin masivo, sin turnos extra y sin combos de 2 cartas.',
  'Núcleo: como un precon; sin Game Changers ni masivo; turnos extra sueltos; sin combos de 2 cartas.',
  'Mejorado: hasta 3 Game Changers; sin masivo; sin combos de 2 cartas antes del turno 6.',
  'Optimizado: sin límites salvo la lista de prohibidas.',
  'cEDH: competitivo, sin límites.',
];

/* Modal de comandante; n2 = segundo comandante (pareja) opcional. */
function cmdModal(n, n2) {
  if (typeof n2 !== 'string') n2 = null;
  FIND = { n, n2, slug: pairSlug(n, n2) };
  const can = !n2 && partnerQuery(n);
  modal(
    '<div class="mrow"><img class="cart" style="width:130px;height:96px" src="' +
      IMG(n, 'art_crop') +
      '" alt="">' +
      (n2
        ? '<img class="cart" style="width:130px;height:96px" src="' +
          IMG(n2, 'art_crop') +
          '" alt="">'
        : '') +
      '<div><h3 style="margin:0">' +
      esc(n) +
      (n2 ? ' + ' + esc(n2) : '') +
      '</h3><div class="mu">Elige de dónde traer el mazo' +
      (FBR ? ' · bracket ' + esc(bracketLabel(FBR)) : '') +
      '</div></div></div><div class="mbtns" style="margin-top:12px">' +
      (can
        ? '<button onclick="findPair()">＋ Elegir pareja (Partner)…</button>'
        : n2
          ? '<button onclick="cmdModal(FIND.n)">✕ Quitar pareja</button>'
          : '') +
      '<button class="pri big" onclick="getAvg()">⭐ Mazo promedio de EDHREC</button><div class="mu" style="width:100%">🔎 Buscar en EDHREC por bracket</div><div class="bkrow" role="group" aria-label="Mazo promedio de EDHREC por bracket">' +
      [1, 2, 3, 4, 5]
        .map(
          (b) =>
            '<button class="' +
            (FBR === b ? 'pri ' : '') +
            'bkb" data-b="' +
            b +
            '" title="' +
            esc(BRACKET_INFO[b]) +
            '" onclick="getAvg(' +
            b +
            ')">B' +
            b +
            ' · ' +
            esc(BRACKETS[b].name) +
            '</button>'
        )
        .join('') +
      '</div><button class="big" onclick="getArch()">🗂️ Mazos públicos de Archidekt</button><a class="btn" href="https://edhrec.com/commanders/' +
      FIND.slug +
      '" target="_blank" rel="noopener">🌐 Abrir en EDHREC (nueva pestaña)</a><button onclick="closeModal()">Cancelar</button></div><div id="mres" class="mu" style="margin-top:10px"></div>'
  );
}

/* Lista los comandantes compatibles como pareja del elegido. */
async function findPair() {
  const out = $('mres'),
    q = partnerQuery(FIND.n);
  if (!q) return;
  out.textContent = 'Buscando parejas compatibles…';
  try {
    const j = await (
        await fetch(
          'https://api.scryfall.com/cards/search?unique=cards&order=edhrec&q=' +
            encodeURIComponent('f:commander ' + q)
        )
      ).json(),
      d = (j.data || []).filter((c) => c.name !== FIND.n).slice(0, 30);
    d.forEach((c) => {
      if (!CACHE[c.name]) CACHE[c.name] = mk(c, c.name);
    });
    out.innerHTML = d.length
      ? '<div class="mu">Elige a la pareja de ' +
        esc(FIND.n) +
        ':</div><div class="rg" style="max-height:260px">' +
        d.map((c) => ctile(c.name, 'pickPair', 0, 1)).join('') +
        '</div>'
      : 'No se encontraron parejas compatibles.';
  } catch (e) {
    out.textContent = 'No se pudo consultar Scryfall.';
  }
}

function pickPair(n2) {
  const pc = partnerCheck(FIND.n, n2);
  if (!pc.ok) return toast(pc.why);
  cmdModal(FIND.n, n2);
}

function setRP(n) {
  RP = n;
  [...$('rp').children].forEach((b) => b.classList.toggle('on', +b.dataset.n === n));
}

function renderPick(box) {
  if (decks.length && !decks.some((d) => d.id === selDeck)) selDeck = decks[0].id;
  $(box).innerHTML = decks.length
    ? decks
        .map(
          (d) =>
            '<div class="dk' +
            (d.id === selDeck ? ' on' : '') +
            '" role="button" tabindex="0" aria-label="Elegir ' +
            esc(d.name) +
            '" onclick="pickDeck(' +
            d.id +
            ",'" +
            box +
            '\')"><img class="art" src="' +
            IMG(d.cmd, 'art_crop') +
            '" alt="" onerror="this.style.visibility=\'hidden\'"><div class="in"><b>' +
            esc(d.name) +
            '</b><div class="mu">' +
            cmdsOf(d).map(esc).join(' + ') +
            '</div></div></div>'
        )
        .join('')
    : '<div class="empty">No tienes mazos todavía.<br><br><button class="pri" onclick="quickDeck(\'' +
      box +
      '\')">⚡ Usar mazo de prueba</button> <button onclick="closeModal();go(\'decks\')">Crear uno</button></div>';
}

function pickDeck(id, box) {
  selDeck = id;
  LS.s('edh_last', id);
  renderPick(box);
}

async function quickDeck(box) {
  try {
    toast('Preparando el mazo de prueba…');
    const d = await demoDeck();
    selDeck = d.id;
    renderPick(box);
  } catch (e) {
    toast('Error de red con Scryfall');
  }
}

function openCreate() {
  go('create');
  if (!$('rn').value) $('rn').value = 'Sala de ' + prof;
  setRP(RP);
  renderPick('cdecks');
  const sv = wsUp();
  $('ronl').classList.toggle('hide', sv);
  $('ront').textContent = onlineLabel();
  if ($('rpw') && !$('rpw').value) $('rpw').value = newCode();
}

/* Volver al menú inicial desde la partida (pide confirmación si sigue en juego). */
function confirmHome() {
  hidePop();
  if (!S || S.over || S.sbx) return leaveGame();
  modal(
    '<h3>¿Volver al menú inicial?</h3><p class="mu">' +
      (NET.role === 'host' && S.P.some((p) => p.owner !== CID && p.owner !== 'dummy')
        ? 'Eres el anfitrión: la partida terminará para todos.'
        : 'Saldrás de la partida en curso.') +
      '</p><div class="row"><button class="pri big" onclick="closeModal();leaveGame()">🏠 Sí, salir al menú</button><button onclick="closeModal()">Seguir jugando</button></div>'
  );
}

function renderRoom() {
  const r = NET.room,
    host = NET.role === 'host';
  let h = '';
  $('rtitle').textContent = r.name;
  /* el código es la contraseña: solo el anfitrión lo ve (y puede ocultarlo); los invitados ya entraron con él */
  $('rcodew').classList.toggle('hide', !host);
  $('rcode').textContent = CODE_SHOW ? NET.code : '••••••';
  $('rnet').textContent =
    host && !wsUp() && P2P.peer
      ? '🌐 Online: tus amigos entran en «Unirse a partida» escribiendo el código (la contraseña). Mantén esta pestaña abierta.'
      : host && wsUp()
        ? '🌐 Sala visible en el servidor: tus amigos la ven en «Unirse a partida», pero necesitan el código para entrar.'
        : '';
  for (let i = 0; i < r.n; i++) {
    const s = r.seats[i];
    h += s
      ? '<div class="seat on"><img class="art" src="' +
        IMG(s.cmd || s.deck.cmd, 'art_crop') +
        '" alt="" onerror="this.style.visibility=\'hidden\'"><div class="in"><b>' +
        esc(s.name) +
        '</b> <span class="mu">' +
        (s.owner === CID ? (i ? '(local)' : '(tú)') : '(remoto)') +
        '</span><div class="mu">' +
        esc(s.dn || s.deck.name) +
        '</div></div></div>'
      : '<div class="seat"><div class="in"><b>Plaza libre</b><div class="mu">Esperando jugador…</div>' +
        (host ? '<br><button onclick="addLocal()">＋ Jugador local</button>' : '') +
        '</div></div>';
  }
  $('rseats').innerHTML = h;
  $('rstart').classList.toggle('hide', !host);
  $('rfill').classList.toggle('hide', !host);
  $('rwait').classList.toggle('hide', host);
  $('rstart').disabled = r.seats.length < 2;
}

let CODE_SHOW = true;
function toggleCode() {
  CODE_SHOW = !CODE_SHOW;
  renderRoom();
}
function copyCode() {
  const c = NET.code;
  (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(c) : Promise.reject()).then(
    () => toast('Código copiado'),
    () => toast('Tu código es ' + c)
  );
}

function openJoin() {
  go('join');
  renderRooms();
  send({ t: 'rooms?' });
}

/* Lista de salas: tarjetas con anfitrión, plazas, comandantes y estado. El código NO aparece: es la contraseña. */
function renderRooms() {
  if (!$('rl')) return;
  const q = (($('rq') && $('rq').value) || '').trim().toLowerCase(),
    all = !!($('rall') && $('rall').checked),
    live = Object.values(ROOMS).filter((r) => Date.now() - r.ts < 6500),
    mine = (r) => r.seats.some((s) => s.owner === CID),
    state = (r) => (!r.open ? 'play' : r.seats.length >= r.n ? 'full' : 'open'),
    l = live
      .filter((r) => !mine(r) && (all || state(r) === 'open'))
      .filter((r) => !q || (r.name + ' ' + r.seats.map((s) => s.name + ' ' + (s.dn || '') + ' ' + (s.cmd || '')).join(' ')).toLowerCase().includes(q))
      .sort((a, b) => (state(a) === 'open' ? 0 : 1) - (state(b) === 'open' ? 0 : 1) || a.name.localeCompare(b.name));
  $('rcnt').textContent = live.filter((r) => !mine(r) && state(r) === 'open').length + ' abiertas';
  const tag = { open: ['🟢', 'Abierta'], full: ['🟠', 'Llena'], play: ['🔴', 'En juego'] };
  $('rl').innerHTML = l.length
    ? l
        .map((r) => {
          const st = state(r),
            host = r.seats[0] ? r.seats[0].name : '?',
            can = st === 'open';
          return (
            '<div class="it room' +
            (can ? '' : ' dis') +
            '"' +
            (can ? ' role="button" tabindex="0" aria-label="Unirse a ' + esc(r.name) + '" onclick="joinDlg(\'\',\'' + esc(r.rid) + '\')" onkeydown="if(event.key===\'Enter\')joinDlg(\'\',\'' + esc(r.rid) + '\')"' : '') +
            '><span class="rinfo"><b>🔒 ' +
            esc(r.name) +
            '</b> <span class="chip">' +
            tag[st][0] +
            ' ' +
            tag[st][1] +
            '</span> <span class="chip">' +
            r.seats.length +
            '/' +
            r.n +
            ' jugadores</span>' +
            (r.man ? ' <span class="chip">✋ manual</span>' : '') +
            '<br><span class="mu">Anfitrión: ' +
            esc(host) +
            '</span><br><span class="mu rseat">' +
            r.seats.map((s) => esc(s.name) + (s.cmd || s.dn ? ' <i>(' + esc((s.cmd || s.dn).split(',')[0]) + ')</i>' : '')).join(' · ') +
            '</span></span>' +
            (can ? '<span class="go">Unirse →</span>' : '') +
            '</div>'
          );
        })
        .join('')
    : '<div class="empty">' +
      (live.length ? 'Ninguna sala coincide con el filtro.' : 'No hay salas visibles ahora.') +
      '<br>Crea una con «Crear partida» o escribe arriba el código que te pasaron.</div>';
}

/* Diálogo de unión: elegir mazo y, si se eligió de la lista, escribir el código (la contraseña). */
function joinDlg(code, rid) {
  const r = (rid && ROOMS[rid]) || null;
  modal(
    '<h3>Unirse a «' +
      esc(r ? r.name : 'sala con código') +
      '»</h3>' +
      (code
        ? '<p class="mu">Entrarás con el código <b>' + esc(code) + '</b>.</p>'
        : '<p class="mu">🔒 Esta sala es privada: escribe el código que te pasó el anfitrión.</p><div class="row"><input id="jpw" size="14" maxlength="12" autocomplete="off" spellcheck="false" placeholder="CÓDIGO" aria-label="Código de la sala" type="password" oninput="this.value=cleanCode(this.value)" onkeydown="if(event.key===\'Enter\')joinGo(\'\',\'' + esc(rid || '') + '\')"><button class="sm" type="button" onclick="const i=$(\'jpw\');i.type=i.type===\'password\'?\'text\':\'password\'" aria-label="Mostrar u ocultar el código">👁</button></div>') +
      '<p class="mu">Elige tu mazo:</p><div id="jpk" class="dgrid sm"></div><div class="row"><button class="pri big" onclick="joinGo(\'' +
      esc(code || '') +
      '\',\'' +
      esc(rid || '') +
      '\')">Unirse →</button><button onclick="closeModal();p2pCancel()">Cancelar</button></div>'
  );
  renderPick('jpk');
  if ($('jpw')) $('jpw').focus();
}

function joinGo(code, rid) {
  const pw = $('jpw');
  doJoin(pw ? pw.value : code, rid || null);
}

function bdg(q, m, pc) {
  const p = S.P[q],
    t = [],
    ct = m.ct || {},
    b = eqBon(q, m),
    n = (ct['+1/+1'] || 0) - (ct['-1/-1'] || 0),
    a = n + b[0],
    c = n + b[1];
  if (ct.loy != null) t.push('♦' + ct.loy);
  Object.keys(ct).forEach((k) => {
    if (!/^(loy|\+1\/\+1|-1\/-1)$/.test(k) && ct[k]) t.push(k + '×' + ct[k]);
  });
  if (a || c) t.push((a >= 0 ? '+' : '') + a + '/' + (c >= 0 ? '+' : '') + c);
  if (pc > 1) t.push('×' + pc);
  const z = m.att && p.bf.find((y) => y.id === m.att);
  if (z) t.push('→' + z.c.split(',')[0].slice(0, 12));
  if (m.dmg) t.push('💥' + m.dmg);
  if (/Creature|Planeswalker|Artifact|Enchantment/.test(info(m.c).t)) {
    const kb = kwBadges(q, m).map((x) => x[2]).join('');
    if (kb) t.push(kb);
  }
  if (m.gd != null && S.P[m.gd]) t.push('🎯 provocada por ' + S.P[m.gd].n.slice(0, 10));
  if ((m.kg || []).length) t.push('✨' + m.kg.join('/'));
  if (S.cb) {
    if (S.cb.atk.some((a) => a.id === m.id)) t.push('⚔');
    if (S.cb.blk.some((x) => x.b === m.id)) t.push('🛡');
  }
  return t.length ? t.join(' ') : null;
}

/* ===== RENDER (estilo EDHPlay) ===== */
function cd(c, o) {
  o = o || {};
  const e = o.t ? Date.now() - o.t : 9999,
    en = e < 700,
    tz = o.tt ? Date.now() - o.tt : 9999,
    ta = tz < 300,
    d = CACHE[c] || {};
  const cls =
    'cd' +
    (o.tap ? ' tap' : '') +
    (o.cm ? ' cm' : '') +
    (en ? ' enter' : '') +
    (ta ? (o.tap ? ' tapin' : ' untapin') : '') +
    (o.sel ? ' sel' : '') +
    (o.cls ? ' ' + o.cls : '');
  const st =
    (en ? '--ad:-' + e + 'ms;' : '') + (ta ? 'animation-delay:-' + tz + 'ms;' : '') + (o.st || '');
  const at =
    (o.click
      ? ' role="button" tabindex="0" aria-label="' +
        esc(o.label || c) +
        '" onclick="' +
        o.click +
        '"'
      : ' aria-label="' + esc(c) + '"') +
    (o.drag != null
      ? ' draggable="true" ondragstart="event.dataTransfer.setData(\'text/plain\',' + o.drag + ')"'
      : '');
  return (
    '<div class="' +
    cls +
    '"' +
    (st ? ' style="' + st + '"' : '') +
    at +
    ' data-n="' +
    esc(c) +
    '"' +
    (o.dat || '') +
    ' onmouseenter="pvShow(this)" onmouseleave="pvHide()" onfocus="pvShow(this)" onblur="pvHide()"><span class="bk"></span><span class="nm">' +
    esc(c) +
    '</span><img src="' +
    IMG(c, 'small') +
    '" alt="" onerror="this.style.display=\'none\';this.parentNode.classList.add(\'err\')">' +
    (o.chips && d.mc ? '<div class="chips">' + pips(d.mc) + '</div>' : '') +
    (o.badge != null ? '<span class="cnt">' + o.badge + '</span>' : '') +
    (o.a
      ? '<div class="ov">' +
        o.a
          .map(
            (x) =>
              '<button title="' +
              x[2] +
              '" aria-label="' +
              x[2] +
              '" onclick="event.stopPropagation();' +
              x[1] +
              '">' +
              x[0] +
              '</button>'
          )
          .join('') +
        '</div>'
      : '') +
    '</div>'
  );
}

function hdr(q, mode) {
  const p = S.P[q],
    mini = mode === 'mini';
  const nm =
    mode === 'cell'
      ? '<button class="sm" onclick="setView(' +
        q +
        ')" title="Ampliar este tablero">' +
        esc(p.n) +
        (p.dead ? ' ☠' : '') + (S.mon != null && S.P[S.mon] === p ? ' 👑' : '') + (S.ini != null && S.P[S.ini] === p ? ' 🏰' : '') +
        ' ⤢</button>'
      : '<b class="nm2">' + esc(p.n) + (p.dead ? ' ☠' : '') + '</b>';
  return (
    '<div class="ph">' +
    nm +
    (mini
      ? '<span class="lf2">♥ ' + p.life + '</span>'
      : '<span class="lc"><button class="lf" aria-label="Quitar vida a ' +
        esc(p.n) +
        '" onclick="act(\'adj\',' +
        q +
        ',-1)">−</button><span class="lv ed" title="Clic para escribir la vida" onclick="editLife(' +
        q +
        ')">' +
        p.life +
        '</span><button class="lf" aria-label="Dar vida a ' +
        esc(p.n) +
        '" onclick="act(\'adj\',' +
        q +
        ',1)">+</button></span>') +
    '<span class="zc2">📚' +
    p.lib.length +
    ' 🪦' +
    p.gy.length +
    ' ✦' +
    p.ex.length +
    (p.cz.length ? ' 👑' + (p.cz.length > 1 ? p.cz.length : '') : '') +
    '</span>' +
    ((x) => (x ? '<span class="zc2 cch" title="Contadores del jugador">' + x + '</span>' : ''))(
      [['psn', '☣'], ['en', '⚡'], ['xp', '✦'], ['rad', '☢'], ['sto', '🔥'], ['ring', '💍'], ['spd', '🚀'], ['blz', '🏙']]
        .filter((c) => p[c[0]] | 0)
        .map((c) => c[1] + (p[c[0]] | 0))
        .join(' ')
    ) +
    '</div>'
  );
}

function boardHTML(q, mode) {
  const p = S.P[q],
    ia = p.owner === CID && mode !== 'mini',
    cnt = {},
    seen = {},
    list = [];
  p.bf.forEach((m) => {
    if (m.tok) cnt[m.c] = (cnt[m.c] || 0) + 1;
  });
  p.bf.forEach((m) => {
    if (m.tok && cnt[m.c] > 4) {
      const k = m.c + (m.tap ? 'T' : 'U');
      if (seen[k]) {
        seen[k].n++;
        return;
      }
      seen[k] = { m, n: 1 };
      list.push(seen[k]);
      return;
    }
    list.push({ m, n: 1 });
  });
  const card = (it, free) => {
    const m = it.m,
      t = info(m.c).t,
      ac = [];
    if (/Creature/.test(t)) ac.push(['⚔', `act('attack',${q},${m.id})`, 'Atacar']);
    ac.push(
      ['☠', `act('die',${q},${m.id})`, 'Al cementerio'],
      ['✦', `act('exile',${q},${m.id})`, 'Exiliar']
    );
    if (S.man) ac.push(['↩', `act('bounce',${q},${m.id})`, 'A la mano']);
    return cd(m.c, {
      t: m.t,
      tap: m.tap,
      cm: p.cns.includes(m.c),
      cls: free ? 'free' : '',
      tt: m.tt,
      badge: bdg(q, m, it.n),
      st: free
        ? `left:calc((100% - var(--w))*${m.x});top:calc((100% - var(--w)*1.393)*${m.y})`
        : '',
      dat:
        ` data-q="${q}" data-id="${m.id}"` +
        (free ? ` data-x="${m.x}" data-y="${m.y}"` : '') +
        (ia ? ` data-own="1" ondblclick="tapClick(${q},${m.id})"` : ''),
      label: m.c,
      a: ia ? ac : null,
    });
  };
  const zl = LZ && mode !== 'mini',
    isL = (it) => /Land/.test(info(it.m.c).t);
  const head = mode === 'big' && q === HUD ? '' : hdr(q, mode);
  /* Zona de tierras: una sola franja; si no caben, las cartas se solapan en vez de crecer hacia arriba. */
  const lands = zl ? list.filter(isL).length : 0,
    lw = mode === 'cell' ? 40 : 58,
    bw = $('boards').clientWidth || innerWidth,
    avail =
      (mode === 'cell' ? (bw - 172 - 10) / 2 : bw - (LAY === 'focus' ? 200 : 172)) -
      36 -
      (LAY === 'focus' && mode === 'big' && innerWidth > 700 ? 150 : 0),
    lm = lands > 1 ? Math.max(-(lw - 12), Math.min(4, (avail - lw * lands) / (lands - 1))) : 4;
  return `<section data-q="${q}" class="pl ${mode}${q === S.ap ? ' act' : ''}${p.dead ? ' dead' : ''}"${mode === 'mini' ? ` role="button" tabindex="0" aria-label="Ver el tablero de ${esc(p.n)}" onclick="setView(${q})"` : ''}>${head}<div class="bfa free" data-q="${q}">${list
    .filter((it) => !(zl && isL(it)))
    .map((it) => card(it, 1))
    .join('')}</div>${
    zl
      ? `<div class="lzone" style="--lw:${lw}px;--lm:${lm.toFixed(1)}px" aria-label="Zona de tierras">${list
          .filter(isL)
          .map((it) => card(it, 0))
          .join('')}</div>`
      : ''
  }</section>`;
}

function renderBoards() {
  const idx = [...Array(S.N).keys()],
    B = $('boards');
  B.className = 'lay-' + LAY + ' n' + S.N;
  B.innerHTML =
    LAY === 'grid'
      ? idx.map((i) => boardHTML(i, 'cell')).join('')
      : boardHTML(VIEW, 'big') +
        '<div class="minis">' +
        idx
          .filter((i) => i !== VIEW)
          .map((i) => boardHTML(i, 'mini'))
          .join('') +
        '</div>';
  matApply();
}

function render(local) {
  if (!S || QUIET) return;
  if (S.phase === 'mull' && S.P[HUD].kept) {
    const j = S.P.findIndex((p) => p.owner === CID && !p.kept);
    if (j >= 0) {
      HUD = VIEW = j;
      SEL = [];
    }
  }
  if (S.ap !== LASTAP || S.phase !== LASTPH) {
    LASTAP = S.ap;
    LASTPH = S.phase;
    if (S.phase === 'play' && S.P[S.ap].owner === CID) HUD = VIEW = S.ap;
  }
  if (S.pr && S.pr.wait != null && S.pr.id !== LASTPR) {
    LASTPR = S.pr.id;
    CHM = 0;
    if (S.P[S.pr.wait].owner === CID) HUD = VIEW = S.pr.wait;
  }
  const p = S.P[HUD],
    ap = S.P[S.ap],
    play = S.phase === 'play',
    ly = LAYS.find((x) => x[0] === LAY);
  if (S.fl && S.fl.id !== LASTFL) {
    LASTFL = S.fl.id;
    flash(S.fl.c);
  }
  $('lifev').textContent = p.life;
  $('lname').textContent = p.n + (p.dead ? ' ☠' : '');
  $('turn').innerHTML =
    'TURNO<br><b>' + S.turn + '</b>' + (S.dn ? ' ' + (S.dn === 'day' ? '☀' : '🌙') : '') + (play ? '<div class="sub">' + esc(ap.n) + '</div>' : '');
  $('pass').disabled = $('phb').disabled = S.man
    ? !(play && S.P.some((x) => x.owner === CID))
    : !(play && ap.owner === CID && !S.over && !S.pr);
  /* modo manual: botón visible para abrir las herramientas y salir a voluntad */
  $('manb').classList.toggle('hide', !S.man);
  $('manm').textContent = S.man ? '↩ Salir del modo manual' : S.P.filter((x) => x.owner !== 'dummy').length > 1 ? '✋ Votar modo manual' : '✋ Modo manual';
  $('manp').innerHTML = S.man ? manHTML() : '';
  if (!S.man) $('manp').classList.add('hide');
  $('lay').title = 'Cambiar vista (V) · actual: ' + ly[2];
  $('lay').setAttribute('aria-label', 'Cambiar vista de pantalla (actual: ' + ly[2] + ')');
  $('autoc').checked = S.auto;
  $('tsel').innerHTML = S.P.map((q, i) =>
    i === HUD
      ? ''
      : '<option value="' +
        i +
        '"' +
        (i === tgt(HUD) ? ' selected' : '') +
        '>' +
        esc(q.n) +
        '</option>'
  ).join('');
  $('cdp').innerHTML =
    '<h5>Daño de comandante recibido</h5>' +
    S.P.map((q, k) =>
      k === HUD
        ? ''
        : (q.cns.length ? q.cns : ['_'])
            .map(
              (nm, i) =>
                '<div class="cdr"><span>' +
                esc(q.n) +
                (q.cns.length > 1 ? ' <span class="mu">· ' + esc(nm) + '</span>' : '') +
                '</span><span><button class="sm" aria-label="Quitar daño de comandante" onclick="act(\'cdmg\',' +
                HUD +
                ',' +
                k +
                ',-1,' +
                i +
                ')">−</button> <b>' +
                ((p.cd[k] || {})[nm] || 0) +
                '/21</b> <button class="sm" aria-label="Sumar daño de comandante" onclick="act(\'cdmg\',' +
                HUD +
                ',' +
                k +
                ',1,' +
                i +
                ')">+</button></span></div>'
            )
            .join('')
    ).join('') +
    '<div class="cdr"><span>Vida ±5</span><span><button class="sm" onclick="act(\'adj\',' +
    HUD +
    ',-5)">−5</button> <button class="sm" onclick="act(\'adj\',' +
    HUD +
    ',5)">+5</button></span></div>' +
    '<div class="cdr"><span>🏰 Iniciativa: <b>' +
    (S.ini === HUD ? 'tú' : S.ini != null && S.P[S.ini] ? esc(S.P[S.ini].n) : 'nadie') +
    '</b>' +
    (UNDERCITY[p.dun] ? ' · ' + esc(roomName(p.dun)) : '') +
    '</span><span><button class="sm" onclick="act(\'setInitiative\',' +
    HUD +
    ')">' +
    (S.ini === HUD ? 'Soltar' : 'Tomar') +
    '</button></span></div>' +
    '<div class="cdr"><span>⚡ Energía <b class="ed" title="Clic para escribir el valor" onclick="editCtr(\'en\')">' +
    (p.en | 0) +
    '</b></span><span><button class="sm" aria-label="Quitar energía" onclick="act(\'pctr\',' +
    HUD +
    ',\'en\',-1)">−</button> <button class="sm" aria-label="Sumar energía" onclick="act(\'pctr\',' +
    HUD +
    ',\'en\',1)">+</button></span></div>' +
    '<div class="cdr"><span>✦ Experiencia <b class="ed" title="Clic para escribir el valor" onclick="editCtr(\'xp\')">' +
    (p.xp | 0) +
    '</b></span><span><button class="sm" aria-label="Quitar experiencia" onclick="act(\'pctr\',' +
    HUD +
    ',\'xp\',-1)">−</button> <button class="sm" aria-label="Sumar experiencia" onclick="act(\'pctr\',' +
    HUD +
    ',\'xp\',1)">+</button></span></div>' +
    '<div class="cdr"><span>👑 Monarca: <b>' +
    (S.mon === HUD ? 'tú' : S.mon != null && S.P[S.mon] ? esc(S.P[S.mon].n) : 'nadie') +
    '</b></span><span><button class="sm" onclick="act(\'setMonarch\',' +
    HUD +
    ')">' +
    (S.mon === HUD ? 'Soltar' : 'Ser monarca') +
    '</button></span></div>' +
    '<div class="cdr"><span>☣ Veneno <b class="ed" title="Clic para escribir el valor" onclick="editCtr(\'psn\')">' +
    (p.psn | 0) +
    '</b>/10</span><span><button class="sm" aria-label="Quitar contador de veneno" onclick="act(\'psn\',' +
    HUD +
    ',-1)">−</button> <button class="sm" aria-label="Sumar contador de veneno" onclick="act(\'psn\',' +
    HUD +
    ',1)">+</button></span></div>' +
    [
      ['☢', 'Radiación', 'rad', ''],
      ['🔥', 'Tormenta', 'sto', ''],
      ['💍', 'Anillo', 'ring', '/4'],
      ['🚀', 'Velocidad', 'spd', '/4'],
      ['🏙', 'Bendición', 'blz', '/1'],
    ]
      .map((c) => ctrRow(p, c[0], c[1], c[2], c[3]))
      .join('') +
    '<div class="cdr"><span>🌗 Día/noche: <b>' +
    (S.dn === 'day' ? 'día' : S.dn === 'night' ? 'noche' : 'ninguno') +
    '</b></span><span><button class="sm" onclick="act(\'setDN\',' +
    HUD +
    ",'" +
    (S.dn === 'day' ? 'night' : S.dn === 'night' ? '' : 'day') +
    '\')">' +
    (S.dn === 'day' ? 'Noche' : S.dn === 'night' ? 'Quitar' : 'Día') +
    '</button></span></div>' +
    p.cns
      .map(
        (nm, i) =>
          '<div class="cdr"><span>👑 ' +
          esc(nm) +
          ' lanzado <b>' +
          ((p.ct || {})[nm] | 0) +
          '</b> <span class="mu">(+' +
          2 * ((p.ct || {})[nm] | 0) +
          ')</span></span><span><button class="sm" aria-label="Quitar impuesto de comandante" onclick="act(\'ctAdj\',' +
          HUD +
          ',' +
          i +
          ',-1)">−</button> <button class="sm" aria-label="Sumar impuesto de comandante" onclick="act(\'ctAdj\',' +
          HUD +
          ',' +
          i +
          ',1)">+</button></span></div>'
      )
      .join('');
  renderBoards();
  const n = p.hand.length,
    showHand = !(S.phase === 'mull' && !p.kept);
  {
    const nr = innerWidth <= 700,
      cw = nr ? 70 : innerWidth <= 900 ? 88 : 116,
      R = nr ? 0 : innerWidth <= 900 ? 400 : 560,
      av = nr ? innerWidth - 24 : Math.max(260, innerWidth - R - 180);
    $('hand').style.setProperty(
      '--ov',
      (n > 1 ? Math.min(-20, Math.max(-cw * 0.85, (av - cw) / (n - 1) - cw)) : -34) + 'px'
    );
    $('hand').style.left = (nr ? innerWidth / 2 : (180 + innerWidth - R) / 2) + 'px';
  }
  $('hand').innerHTML = showHand
    ? p.hand
        .map((c, k) => {
          const o = k - (n - 1) / 2;
          return cd(c, {
            click: 'if(!handDragged())playAt(' + HUD + ',' + k + ')',
            label:
              'Jugar ' +
              c +
              ((CACHE[c] || {}).mc ? ', coste ' + CACHE[c].mc.replace(/[{}]/g, ' ').trim() : ''),
            chips: 1,
            cls: okHand(c) ? '' : 'off',
            dat: ' data-hi="' + k + '" data-q="' + HUD + '"',
            st:
              '--r:' +
              (o * 3.2).toFixed(1) +
              'deg;--y:' +
              (Math.abs(o) * Math.abs(o) * 1.4).toFixed(1) +
              'px',
          });
        })
        .join('')
    : '';
  $('mana').innerHTML = ['W', 'U', 'B', 'R', 'G', 'C']
    .map(
      (c) =>
        '<div class="mr"><button class="mb2 mb' +
        c +
        '" aria-label="Maná ' +
        c +
        ': sumar uno (clic derecho resta)" onclick="act(\'addMana\',' +
        HUD +
        ",'" +
        c +
        "',1)\" oncontextmenu=\"event.preventDefault();act('addMana'," +
        HUD +
        ",'" +
        c +
        '\',-1)">' +
        c +
        '</button><b>' +
        (p.mana[c] || 0) +
        '</b></div>'
    )
    .join('');
  const zone = (lb, key, slot, coin) =>
      '<div class="zone">' +
      (coin || '') +
      '<div class="zl">' +
      lb +
      '<button class="zc" data-pop aria-label="Opciones de ' +
      lb +
      '" onclick="zmenu(event,\'' +
      key +
      '\')">⌄</button></div>' +
      slot +
      '</div>',
    top = (a) => (a.length ? '<img src="' + IMG(a[a.length - 1], 'small') + '" alt="">' : '');
  $('zones').innerHTML =
    '<span class="pill" style="align-self:center">MANO ' +
    n +
    '</span>' +
    zone(
      'BIB ' + p.lib.length,
      'lib',
      '<div class="zs back" aria-label="Biblioteca" title="Biblioteca (el robo es automático en la fase de Robo)"></div>'
    ) +
    zone(
      'CEM ' + p.gy.length,
      'gy',
      '<div class="zs" role="button" tabindex="0" aria-label="Ver cementerio" onclick="viewZone(\'gy\')">' +
        top(p.gy) +
        '</div>'
    ) +
    zone(
      'EXILIO ' + p.ex.length,
      'ex',
      '<div class="zs" role="button" tabindex="0" aria-label="Ver exilio" onclick="viewZone(\'ex\')">' +
        top(p.ex) +
        '</div>'
    ) +
    zone(
      'CMD',
      'cmd',
      '<div class="cmdz' +
        (p.cns.length > 1 ? ' two' : '') +
        '">' +
        (p.cns.length ? p.cns : [null])
          .map((nm, i) =>
            nm && p.cz.includes(nm)
              ? cd(nm, {
                  cm: 1,
                  dat: ' data-cmd="1" data-ci="' + i + '" data-q="' + HUD + '"',
                  click: "act('castCmd'," + HUD + ',' + i + ')',
                  label: 'Lanzar a ' + nm + ' (impuesto +' + 2 * (p.ct[nm] || 0) + ')',
                })
              : '<div class="zs" title="Comandante en juego"></div>'
          )
          .join('') +
        '</div>',
      '<div class="coin" title="Impuesto de comandante' +
        (p.cns.length > 1 ? ' (de cada comandante)' : '') +
        '">🪙 ' +
        (p.cns.length ? p.cns : [null]).map((nm) => 2 * ((nm && p.ct[nm]) || 0)).join(' · ') +
        '</div>'
    ) +
    (p.comp
      ? zone(
          'COMP',
          'comp',
          cd(p.comp, {
            cm: 1,
            click: "act('compHand'," + HUD + ')',
            label: 'Compañero ' + p.comp + ': pagar {3} y poner en la mano',
          }),
          ''
        )
      : '');
  const w = alive();
  $('mid').innerHTML = S.over
    ? '<span class="pill">' +
      (w.length ? '🏆 ' + esc(S.P[w[0]].n) + ' gana' : 'Empate') +
      '</span> <button class="pri" onclick="leaveGame()">🏠 Menú inicial</button>'
    : S.phase === 'mull' && p.kept
      ? '<button class="pri big" onclick="act(\'doUnkeep\',' +
        HUD +
        ')">← Volver al Mulligan</button><div class="mu">Esperando a: ' +
        esc(
          S.P.filter((q) => !q.kept)
            .map((q) => q.n)
            .join(', ')
        ) +
        '</div>'
      : '';
  $('stk').innerHTML = S.stack
    .slice()
    .reverse()
    .slice(0, 4)
    .map(
      (s) =>
        '<span class="sk">' +
        (s.k === 'trig'
          ? '⚡ ' + esc(s.src) + ' → ' + esc(s.fx.join(', '))
          : (s.k === 'spell' ? '✦ ' : '▣ ') + esc(s.c)) +
        '</span>'
    )
    .join('');
  $('logp').innerHTML =
    '<h5>Pila</h5>' +
    (S.stack.length
      ? S.stack
          .slice()
          .reverse()
          .map(
            (s) =>
              '<div class="lg">' +
              (s.k === 'trig' ? '⚡ ' + esc(s.src) + ' → ' + esc(s.fx.join(', ')) : esc(s.c)) +
              '</div>'
          )
          .join('')
      : '<span class="mu">vacía</span>') +
    '<h5>Registro</h5>' +
    S.log.map((l) => '<div class="lg ' + l[1] + '">' + esc(l[0]) + '</div>').join('');
  if (!$('chat').classList.contains('hide')) CHATN = S.chat.length;
  const un = S.chat.length - CHATN;
  $('chatb').innerHTML = '💬' + (un > 0 ? '<i class="bdg">' + un + '</i>' : '');
  $('cmsgs').innerHTML = S.chat
    .map((x) => '<div><b>' + esc(x.n) + ':</b> ' + esc(x.m) + '</div>')
    .join('');
  $('phd').innerHTML = PH.map(
    (x, i) => `<i class="${i === S.ph ? 'on' : ''}" title="${x[1]}"></i>`
  ).join('');
  $('phn').textContent = play ? PH[S.ph][1] : '—';
  $('phb').textContent = play ? (S.ph === 6 ? 'Pasar turno' : PH[S.ph + 1][1]) + ' ▶' : 'Fase ▶';
  if (S.err && S.err.id !== LASTERR) {
    LASTERR = S.err.id;
    if (S.P[S.err.q].owner === CID) toast(S.err.m);
  }
  $('lzb').textContent = 'Zona de tierras: ' + (LZ ? 'sí' : 'no');
  $('atb').textContent = 'Autotapear tierras: ' + (p.at ? 'sí' : 'no');
  fxbSync();
  renderFxb();
  renderFv();
  renderChain();
  renderMull();
  if (!local) bcast();
}

/* ===== elegir modos («Choose one —», «two», «one or both»…): tantos como permita el texto ===== */
let MDS = null;

function askModes(title, modes, cb) {
  MDS = { modes, cb, sel: [] };
  if (modes.min === 1 && modes.max === 1) {
    const b = modes.opts
      .map((o, i) => `<button class=\"cmb\" onclick=\"mdPick(${i})\"><span>${esc(modeLbl(o))}</span></button>`)
      .join('');
    return modal(
      `<h3>🔀 ${esc(title)}</h3><p class=\"mu\">${esc(modeHead(modes))}</p><div>${b}</div><div class=\"row\"><button onclick="closeModal()">Cancelar</button></div>`
    );
  }
  mdDraw(title);
}

function mdDraw(title) {
  const { modes, sel } = MDS,
    ok = sel.length >= modes.min && sel.length <= modes.max;
  modal(
    `<h3>🔀 ${esc(title || '')}</h3><p class=\"mu\">${esc(modeHead(modes))}(${sel.length} elegidos)${modes.spree ? ' · Coste total: ' + esc(((CACHE[title] || {}).mc || '') + sel.map((k) => modes.opts[k].cost || '').join('')) : ''}</p><div>${modes.opts
      .map(
        (o, i) =>
          `<button class=\"cmb${sel.includes(i) ? ' pri' : ''}\" onclick=\"mdTog(${i},'${esc(title || '').replace(/'/g, '')}')\"><span>${sel.includes(i) ? '☑' : '☐'} ${esc(modeLbl(o))}</span></button>`
      )
      .join(
        ''
      )}</div><div class=\"row\"><button class=\"pri\" ${ok ? '' : 'disabled'} onclick=\"mdOk()\">Confirmar</button><button onclick="closeModal()">Cancelar</button></div>`
  );
}

function mdTog(i, title) {
  const s = MDS.sel;
  if (s.includes(i)) s.splice(s.indexOf(i), 1);
  else if (s.length < MDS.modes.max) s.push(i);
  mdDraw(title);
}

function mdPick(i) {
  const cb = MDS.cb;
  MDS = null;
  closeModal();
  cb([i]);
}

function mdOk() {
  const cb = MDS.cb,
    sel = MDS.sel.slice().sort((a, b) => a - b);
  MDS = null;
  closeModal();
  cb(sel);
}

/* ===== minimenú de maná: «mana of any color» / «any one color» =====
   Al girar una carta que dice «cualquier color» se elige el maná que produce: X casillas (X = los manas que crea la
   carta). Si da igual el color de todos («any one color») al elegir uno se rellenan todos. Lo que cuesta producirlo
   (vida, daño, sacrificio) y las restricciones de gasto se muestran en el menú. */
let MNS = null;

/* Girar a mano (doble clic, T o «Girar»): se activa SIEMPRE el efecto de {T} de la carta; si ya está girada, sus efectos de enderezar ({Q}).
   · un solo efecto → se usa directo (maná, o su habilidad con objetivos/modos);
   · 2 o más (maná + otra habilidad, varios manás, o lo heredado del cementerio como Trazyn) → popup para elegir;
   · sin efectos → simplemente se gira. */
function tapClick(q, id) {
  const P = S && S.P[q],
    m = P && P.bf.find((z) => z.id === id);
  if (!m) return;
  if (S.man || S.phase !== 'play') return act('tap', q, id);
  /* carta girada: T activa sus efectos de enderezar ({Q}: Pili-Pala…); uno solo → directo, varios → popup; sin ninguno, nada cambia */
  if (m.tap) {
    const u = untapEffects(q, m);
    if (!u.length) return act('tap', q, id);
    if (u.length === 1) return u[0].a.xc ? cmX(q, id, u[0].i) : useClick(q, id, u[0].i);
    MNS = { q, id, sg: [], ab: u, sel: [], un: 1 };
    return mnDraw();
  }
  const e = tapEffects(q, m),
    n = e.segs.length + e.abs.length;
  if (!n) return act('tap', q, id);
  if (n === 1) {
    if (e.abs.length) return useClick(q, id, e.abs[0].i);
    const s = e.segs[0];
    if (s.kind === 'fixed' && !s.src) return act('tap', q, id);
    if (s.kind === 'fixed' && s.alts.length === 1) return act('tap', q, id, s.alts[0].join(''), s.si, s.src);
  }
  askMana(q, id);
}

function mnCost(s) {
  const z = [];
  if (s.dmg) z.push('💔 Recibes ' + s.dmg + ' de daño');
  if (s.life) z.push('💔 Pagas ' + s.life + ' de vida');
  if (s.sac) z.push('🗑 Se sacrifica al girarla');
  if (s.note) z.push('ℹ ' + s.note);
  return z.length ? `<div class="mncost">A cambio: ${z.map(esc).join(' · ')}</div>` : '';
}

function askMana(q, id) {
  const P = S.P[q],
    m = P.bf.find((z) => z.id === id);
  if (!m) return;
  const e = tapEffects(q, m);
  if (!e.segs.length && !e.abs.length) return act('tap', q, id);
  MNS = { q, id, sg: e.segs, ab: e.abs, sel: e.segs.map((s) => (s.kind === 'any' ? Array(s.n).fill('') : null)) };
  mnDraw();
}

function mnDraw() {
  const { q, id, sg, sel, ab } = MNS,
    m = S.P[q].bf.find((z) => z.id === id);
  if (!m) return closeModal();
  const P = S.P[q],
    srcs = [null, ...new Set(sg.map((s) => s.src).concat(ab.map((x) => x.src)).filter(Boolean))],
    total = sg.length + ab.length,
    oracle = esc((CACHE[m.c] || {}).o || '');
  const segHtml = (s, i) => {
    if (s.kind === 'fixed')
      return (
        `<div class="mnseg">` +
        s.alts
          .map(
            (a) =>
              `<button class="cmb" onclick="mnFixed(${i},'${a.join('')}')"><span class="cmc">${pips('{' + a.join('}{') + '}')}</span><span>Producir ${a.join('')}</span></button>`
          )
          .join('') +
        mnCost(s) +
        `</div>`
      );
    const c = sel[i],
      full = c.every(Boolean);
    return (
      `<div class="mnseg">` +
      `<p class="mu">${s.n === 1 ? '1 maná de cualquier color' : s.n + ' manas ' + (s.one ? 'del mismo color (elige uno)' : 'de cualquier color (elige cada uno)')}</p>` +
      c
        .map(
          (v, k) =>
            `<div class="mnslot">` +
            (s.n > 1 ? `<b class="mu">${k + 1}</b>` : '') +
            s.colors
              .map(
                (x) =>
                  `<button class="mnc${v === x ? ' pri' : ''}" aria-label="Maná ${x}" aria-pressed="${v === x}" onclick="mnSet(${i},${k},'${x}')">${pips('{' + x + '}')}</button>`
              )
              .join('') +
            `</div>`
        )
        .join('') +
      mnCost(s) +
      (s.n > 1
        ? `<div class="row"><button class="pri" ${full ? '' : 'disabled'} onclick="mnOk(${i})">Confirmar ${full ? c.join('') : ''}</button></div>`
        : '') +
      `</div>`
    );
  };
  const abHtml = ({ a, i }) => {
    const ok = (!a.cost || canPay(q, a.cost, 0)) && (!a.life || P.life > a.life);
    return `<button class="cmb" ${ok ? '' : 'disabled'} onclick="mnAb(${i})"><span class="cmc">${abCost(a)}</span><span>${esc(abTxt(a))}${ok ? '' : ' <i class="mu">(no puedes pagarlo ahora)</i>'}</span></button>`;
  };
  const group = (src) => {
    const inner =
      sg.map((s, i) => (s.src === src ? segHtml(s, i) : '')).join('') +
      ab.filter((x) => x.src === src).map(abHtml).join('');
    if (!inner) return '';
    return src
      ? `<div class="mnsrc">${cd(src, { st: '--w:104px' })}<div class="mnsrcb"><p class="mu">Habilidad de <b>${esc(src)}</b> (cementerio)</p>${inner}</div></div>`
      : `<div class="mnown">${srcs.length > 1 ? '<p class="mu">Habilidades de esta carta</p>' : ''}${inner}</div>`;
  };
  modal(
    `<div class="mnbig"><h3>✨ ${esc(m.c)}</h3>` +
      (oracle ? `<div class="pt mnor">${oracle}</div>` : '') +
      `<p class="mu">${MNS.un ? 'Está girada: elige qué efecto de enderezar usar' : total > 1 ? 'Al girarla solo se usa UN efecto: elige cuál' : 'Elige el maná que produce al girarla'}${srcs.length > 1 ? ' · incluye las habilidades de las cartas de tu cementerio' : ''}</p>` +
      srcs.map(group).join('') +
      `<div class="row"><button class="big" onclick="mnCancel()">Cancelar</button></div></div>`,
    true
  );
}

/* un efecto distinto del maná, elegido desde el popup de la carta */
function mnAb(i) {
  const { q, id } = MNS,
    m = S.P[q].bf.find((z) => z.id === id),
    a = m && abOf(q, m)[i];
  MNS = null;
  closeModal();
  if (!a) return;
  if (a.xc) cmX(q, id, i);
  else useClick(q, id, i);
}

function mnSet(i, k, c) {
  const s = MNS.sg[i];
  if (s.one) MNS.sel[i] = Array(s.n).fill(c);
  else MNS.sel[i][k] = c;
  if (s.n === 1) return mnOk(i);
  mnDraw();
}

function mnFixed(i, col) {
  const { q, id, sg } = MNS,
    s = sg[i];
  MNS = null;
  closeModal();
  act('tap', q, id, col, s.si, s.src);
}

function mnOk(i) {
  const { q, id, sel, sg } = MNS,
    col = sel[i].join(''),
    s = sg[i];
  if (sel[i].some((x) => !x)) return;
  MNS = null;
  closeModal();
  act('tap', q, id, col, s.si, s.src);
}

function mnCancel() {
  MNS = null;
  closeModal();
}

/* ===== Cartas con {X}: menú de cuánto maná gastar y con qué maná pagar =====
   Todas las {X} del coste valen lo mismo (Walking Ballista {X}{X}: X=6 cuesta 12). Se elige X y las fuentes de maná;
   al confirmar, el anfitrión valida el pago (payPlan) y gira solo lo elegido. */
let XM = null;

function askX(q, hi, x, y) {
  const p = S.P[q],
    c = p && p.hand[hi];
  if (!c) return;
  hidePop();
  const mc = (CACHE[c] || {}).mc || '',
    mx = maxX(q, mc, 0, true);
  XM = { q, hi, x, y, c, mc, mx, X: mx, sel: {}, man: 0 };
  xAuto();
  xDraw();
}

/* Habilidad con {X} y {T}: la propia carta se gira como coste, así que no puede pagarse a sí misma */
function xHold(fn) {
  const m = XM.ab && S.P[XM.q].bf.find((z) => z.id === XM.ab.id),
    a = m && abOf(XM.q, m)[XM.ab.i],
    hold = !!(a && a.tap && !m.tap);
  if (hold) m.tap = true;
  try {
    return fn();
  } finally {
    if (hold) m.tap = false;
  }
}

/* Menú de X de una habilidad activada («{X}, {T}: ~ deals X damage to any target»). Al confirmar sigue con useClick. */
function askAbX(q, id, i, xs, chain) {
  const m = S.P[q].bf.find((z) => z.id === id),
    a = m && abOf(q, m)[i];
  if (!a) return;
  hidePop();
  XM = { q, ab: { id, i, xs: xs || null, chain: !!chain }, c: m.c, mc: a.cost || '', tp: a.tap ? '{T}' : '', mx: 0, X: 0, sel: {}, man: 0 };
  XM.mx = xHold(() => maxX(q, XM.mc, 0, true));
  XM.X = XM.mx;
  xAuto();
  xDraw();
}

/* botón de una habilidad en la ventana de respuesta: con {X} abre el menú de X; si no, se usa directo */
function chainUse(q, id, i) {
  const m = S.P[q].bf.find((z) => z.id === id),
    a = m && abOf(q, m)[i];
  if (a && /\{X\}/.test(a.cost || '')) return askAbX(q, id, i, null, true);
  act('chainAb', q, id, i);
}

/* pago automático para el X actual: marca qué fuentes girar y qué maná dan */
function xAuto() {
  const p = S.P[XM.q],
    plan = xHold(() => planTaps(p, XM.mc, 0, XM.X)) || [];
  XM.sel = {};
  plan.forEach(([m, alt]) => {
    const k = (mOpts(m.c, p, m) || []).findIndex((a) => mKey(a) === mKey(alt));
    XM.sel[m.id] = Math.max(0, k);
  });
  XM.man = 0;
}

/* lo elegido: [{m, alt}] y si alcanza con el maná flotante */
function xState() {
  const p = S.P[XM.q],
    w = Object.assign({}, p.mana),
    chosen = [];
  let life = 0;
  Object.keys(XM.sel).forEach((id) => {
    const m = p.bf.find((z) => z.id === +id),
      alt = m && (mOpts(m.c, p, m) || [])[XM.sel[id]];
    if (!alt || m.tap) return;
    alt.forEach((k) => w[k]++);
    life += alt.life || 0;
    chosen.push({ m, alt });
  });
  const o = costObj(XM.mc, 0, XM.X),
    need = 'WUBRGC'.split('').reduce((t, k) => t + o[k], 0) + o.h.length + o.g,
    have = Object.values(w).reduce((a, b) => a + b, 0);
  return { chosen, need, have, ok: trySpend(w, XM.mc, 0, 0, XM.X) && life < p.life };
}

function xDraw() {
  const { q, c, mc, X, mx } = XM,
    p = S.P[q],
    nx = (mc.match(/\{X\}/g) || []).length,
    st = xState(),
    fl = Object.entries(p.mana).filter((e) => e[1] > 0);
  const tiles = srcs(p)
    .filter(([m]) => !(XM.ab && XM.tp && m.id === XM.ab.id))
    .map(([m, al]) => {
      const k = XM.sel[m.id],
        on = k != null,
        a = al[on ? k : 0],
        warn = a.life ? `💔${a.life}` : a.dmg ? `💔${a.dmg}` : a.sac ? '🗑' : '';
      return `<button class="xs${on ? ' on' : ''}" aria-pressed="${on}" title="${esc(m.c)}${al.length > 1 ? ' (clic otra vez para cambiar de color)' : ''}" onclick="xTog(${m.id})"><span class="xn">${esc(m.c)}</span><span>${pips('{' + a.join('}{') + '}')}${warn ? ' <i>' + warn + '</i>' : ''}</span></button>`;
    })
    .join('');
  modal(
    `<h3>${esc(c)}</h3><p class="mu">Coste: ${pips((XM.tp || '') + mc)}${nx > 1 ? ` · las ${nx} X valen lo mismo` : ''}</p>` +
      `<div class="xrow"><button onclick="xSet(${X - 5})" ${X < 1 ? 'disabled' : ''}>−5</button><button onclick="xSet(${X - 1})" ${X < 1 ? 'disabled' : ''}>−1</button><b class="xv" aria-live="polite">X = ${X}</b><button onclick="xSet(${X + 1})" ${X >= mx ? 'disabled' : ''}>+1</button><button onclick="xSet(${X + 5})" ${X >= mx ? 'disabled' : ''}>+5</button><button onclick="xSet(${mx})" ${X >= mx ? 'disabled' : ''}>Máx (${mx})</button></div>` +
      `<p>${nx > 1 ? `${nx} × ${X} = ${nx * X} de maná por las X · ` : ''}Total a pagar: <b>${st.need}</b> · Elegido: <b class="${st.ok ? 'xok' : 'xno'}">${st.have}</b></p>` +
      (fl.length
        ? `<p class="mu">Maná flotante (se usa primero): ${fl.map((e) => pips('{' + e[0] + '}').repeat(e[1])).join(' ')}</p>`
        : '') +
      `<p class="mu">Elige qué fuentes girar (un clic más cambia el color si puede dar varios):</p><div class="xsrc">${tiles || '<span class="mu">No tienes fuentes de maná sin girar.</span>'}</div>` +
      `<div class="row"><button onclick="xAutoBtn()">Automático</button><button class="pri" ${st.ok ? '' : 'disabled'} onclick="xOk()">${XM.ab ? 'Activar' : 'Lanzar'} con X=${X}</button><button onclick="xCancel()">Cancelar</button></div>`
  );
}

function xSet(n) {
  if (!XM) return;
  XM.X = Math.max(0, Math.min(XM.mx, Math.floor(+n) || 0));
  if (!XM.man) xAuto();
  xDraw();
}

function xTog(id) {
  if (!XM) return;
  const p = S.P[XM.q],
    m = p.bf.find((z) => z.id === id),
    n = m ? (mOpts(m.c, p, m) || []).length : 0,
    k = XM.sel[id];
  if (!n) return;
  if (k == null) XM.sel[id] = 0;
  else if (k + 1 < n) XM.sel[id] = k + 1;
  else delete XM.sel[id];
  XM.man = 1;
  xDraw();
}

function xAutoBtn() {
  if (!XM) return;
  xAuto();
  xDraw();
}

function xOk() {
  if (!XM) return;
  const st = xState();
  if (!st.ok) return;
  const { q, hi, x, y, X, ab } = XM,
    pay = st.chosen.map((e) => [e.m.id, e.alt.join('')]);
  XM = null;
  closeModal();
  if (ab && ab.chain) {
    /* respuesta en cadena: se elige X, el pago y el objetivo (si lo hay) en vez de usar el máximo automático */
    const m = S.P[q].bf.find((z) => z.id === ab.id),
      a = m && abOf(q, m)[ab.i],
      /* 0.8.9.1 · en cadena useAb elige solo los `min` primeros modos: se piden los objetivos de esos mismos */
      md = a && a.modes ? a.modes.opts.slice(0, a.modes.min).map((_, n) => n) : null,
      ks = a ? tkAll(fxOf(m.c, a), a.modes, md) : [],
      go = (t) => act('chainAb', q, ab.id, ab.i, X, pay, t);
    if (ks.length > 1) pickTargets(q, ks, m.c, a.modes, go);
    else if (ks.length) pickTarget(q, ks[0][1], go, m.c);
    else act('chainAb', q, ab.id, ab.i, X, pay);
  } else if (ab) useClick(q, ab.id, ab.i, ab.xs, X, pay);
  else playAt(q, hi, x, y, X, pay);
}

function xCancel() {
  XM = null;
  closeModal();
}

/* descarte de fin de turno: se eligen tantas cartas como excedan el máximo de mano */
let DCSEL = [];

function dcTog(i) {
  if (!S.dc) return;
  if (DCSEL.includes(i)) DCSEL.splice(DCSEL.indexOf(i), 1);
  else if (DCSEL.length < S.dc.n) DCSEL.push(i);
  render(1);
}

function dcOk(q) {
  const s = DCSEL.slice();
  DCSEL = [];
  act('discardHand', q, s);
}

/* modo de un disparador (el controlador elige al resolverse) */
let MCSEL = [];

function mcTog(i) {
  const mo = S.mc.modes;
  if (MCSEL.includes(i)) MCSEL.splice(MCSEL.indexOf(i), 1);
  else if (MCSEL.length < mo.max) MCSEL.push(i);
  render(1);
}

function mcDone(q, md) {
  MCSEL = [];
  act('chooseMode', q, md);
}

/* ===== menú de acciones de una carta: coste → efecto ===== */
const modeHead = (mo) =>
  mo.spree
    ? 'Spree: elige uno o más modos (cada uno suma su coste al hechizo): '
    : 'Elige ' + (mo.min === mo.max ? mo.max : mo.min + '–' + mo.max) + ': ';
const modeLbl = (o) => (o.cost ? '+' + o.cost + ' — ' : '') + o.txt;

function abTxt(a) {
  if (a.modes) {
    const t = modeHead(a.modes) + a.modes.opts.map((o) => o.txt).join(' / ');
    return (a.fx.length ? a.fx.join(', ') + ' + ' : '') + t.slice(0, 90) + (t.length > 90 ? '…' : '');
  }
  const f = a.fx.map((z) => {
    const [k, v] = z.split(' ');
    return (
      {
        draw: 'Robas ' + v,
        gain: 'Ganas ' + v + ' vida',
        dmgopp: 'Cada oponente pierde ' + v,
        dmgtarget: 'El objetivo pierde ' + v,
        mana: 'Añades ' + v,
        counter: 'Anula un hechizo',
        destroy: 'Destruye una permanente rival',
        exilet: 'Exilia una permanente rival',
        bouncet: 'Devuelve una permanente rival a la mano',
        drainAmt: 'Drenar',
        drawall: 'Todos roban ' + v,
        discopp: 'Cada oponente descarta ' + v,
        disctarget: 'El objetivo descarta ' + v,
        wipe: 'Destruye todo (' + v + ')',
        dmgeach: v + ' de daño a cada criatura',
        dmgall: v + ' de daño a cada criatura y a cada jugador',
        dmgany: v + ' de daño al objetivo',
        edict: 'Cada oponente sacrifica una criatura',
        mill: 'El objetivo muele ' + v,
        millself: 'Mueles ' + v,
        cnt: 'Contador +1/+1 ×' + v,
        cntall: 'Contador +1/+1 en cada criatura',
        token: 'Crea fichas',
        cntt: 'Contador +1/+1 en el objetivo',
        drawt: 'El objetivo roba ' + v,
        discself: 'Descartas ' + v,
        untapt: 'Endereza un permanente',
        untapall: 'Endereza todo lo tuyo (' + v + ')',
        untapn: 'Endereza hasta ' + v,
        untapself: 'Se endereza',
        scry: 'Adivinas ' + v,
        surveil: 'Inspeccionas ' + v,
        manaany: 'Añades ' + v + ' de cualquier color',
        pump: 'Fuerza/resistencia ' + v + '/' + (z.split(' ')[2] || '') + ' hasta el final del turno',
        gyperm: 'Puedes jugar/lanzar cartas de tu cementerio este turno',
        gyrep: 'Este turno, tus cartas van al exilio en vez de al cementerio',
        sacnesc: 'Se sacrifica si no escapó',
        recur: 'Recuperas una carta del cementerio',
        recurall: 'Recuperas todas las cartas válidas del cementerio',
        selfrecur: 'Esta carta vuelve del cementerio',
      }[k] || z
    );
  });
  return f.length ? f.join(', ') : a.txt.slice(0, 70) + (a.txt.length > 70 ? '…' : '');
}

let XS = [];

function cmX(q, id, i, pick) {
  const p = S.P[q],
    m = p.bf.find((z) => z.id === id);
  if (!m) return;
  const xc = abOf(q, m)[i].xc;
  if (pick != null) {
    XS.push(pick);
    if (XS.length >= xcN(xc)) {
      const x = XS;
      XS = [];
      return useClick(q, id, i, x);
    }
  } else XS = [];
  let it = [];
  if (xc.k === 'discard' || xc.k === 'exh')
    it = p.hand.map((c, k) => [k, c]).filter((x) => xc.k !== 'discard' || xcHandOk(xc, x[1]));
  else if (xc.k === 'exgy') it = p.gy.map((c, k) => [k, c]);
  else if (xc.k === 'rmc')
    it = p.bf.filter((z) => xcRmOk(xc, z, id)).map((z) => [z.id, z.c + ' · ' + xcRmKey(xc, z) + '×' + z.ct[xcRmKey(xc, z)]]);
  else
    it = p.bf.filter((z) => xcSacOk(xc, z, id)).map((z) => [z.id, z.c]);
  it = it.filter((x) => !XS.includes(x[0]));
  $('cm').innerHTML =
    `<h5>${esc(m.c)} · elige el coste (${XS.length}/${xcN(xc)})${xc.k === 'rmc' ? ' · quita ' + xc.n + ' contador' : ''}</h5>` +
    (it.length
      ? `<div class="zv">${it.map((x) => cd(x[1], { click: `cmX(${q},${id},${i},${x[0]})`, label: x[1], st: '--w:70px' })).join('')}</div>`
      : '<div class="mu">No hay nada que pagar</div>') +
    '<div class="row"><button class="sm" onclick="hidePop()">Cancelar</button></div>';
}

function cmCtr(q, id) {
  const k = prompt('Tipo de contador (p. ej. charge, +1/+1, -1/-1):', 'charge');
  if (k) act('ctrAct', q, id, k.trim().toLowerCase(), 1);
}

function abCost(a) {
  if (a.k === 'pw') return '<b>' + (a.d > 0 ? '+' : '') + a.d + '♦</b>';
  const t = (a.tap ? '{T}' : '') + (a.uq ? '{Q}' : '') + (a.cost || '');
  return (
    (t ? pips(t) : '') +
      (a.sac ? ' <span class="mu">sacrificar</span>' : '') +
      (a.life ? ' <span class="mu">♥' + a.life + '</span>' : '') +
      (a.xc
        ? ' <span class="mu">' +
          {
            discard: 'descartar',
            sac: 'sacrificar',
            exgy: 'exiliar del cem.',
            exh: 'exiliar de mano',
            rmc: 'quitar contador' + (a.xc.ty === '*' ? '' : ' ' + a.xc.ty),
          }[a.xc.k] +
          (a.xc.n > 1 ? ' ×' + a.xc.n : '') +
          '</span>'
        : '') +
      (a.rm ? ' <span class="mu">−' + a.rm.n + ' ' + a.rm.ty + '</span>' : '') ||
    '<span class="mu">gratis</span>'
  );
}

function cmPlace(x, y) {
  const b = $('cm');
  b.classList.remove('hide');
  b.style.left = Math.max(8, Math.min(innerWidth - b.offsetWidth - 8, x)) + 'px';
  b.style.top = Math.max(8, Math.min(innerHeight - b.offsetHeight - 8, y)) + 'px';
}

function openCm(c, x, y) {
  hidePop();
  const q = +c.dataset.q,
    P = S.P[q],
    btn = (cost, txt, fn) =>
      `<button class="cmb" role="menuitem" onclick="${fn}"><span class="cmc">${cost}</span><span>${esc(txt)}</span></button>`;
  let h = '';
  if (c.dataset.id) {
    const id = +c.dataset.id,
      m = P.bf.find((z) => z.id === id);
    if (!m) return;
    const d = info(m.c);
    h =
      `<h5>${esc(m.c)}</h5>` +
      (isTouch()
        ? `<div class="pt" style="max-height:90px;overflow:auto;white-space:pre-line">${esc((CACHE[m.c] || {}).o || '')}</div>`
        : '');
    (S.man ? [] : abOf(q, m)).forEach((a, i) => {
      if (a.k === 'equip') h += btn(abCost(a), 'Equipar a una criatura…', `cmEq(${q},${id},${i})`);
      else if (a.k === 'crew') h += btn('Crew ' + a.n, 'Tripular (girar criaturas con fuerza ' + a.n + '+)…', `cmCrew(${q},${id},${i})`);
      else if (a.k === 'station') h += btn('Station', 'Estacionar: girar otra criatura y cargar la nave…', `cmStation(${q},${id},${i})`);
      else if (((a.k === 'act' && !a.gy) || a.k === 'pw' || (a.k === 'mana' && (a.xc || a.uq || a.cost))))
        h += btn(abCost(a), (a.gsrc ? '«' + a.gsrc + '» ' : '') + abTxt(a), a.xc ? `cmX(${q},${id},${i})` : `useClick(${q},${id},${i})`);
    });
    {
      const nt =
        abOf(q, m).filter((a) => (a.k === 'act' || (a.k === 'mana' && a.cost)) && a.tap).length +
        (mOpts(m.c, P, m) && /\{T\}[^:\n]*: Add/.test((CACHE[m.c] || {}).o || '') ? 1 : 0);
      if (nt > 1 && !m.tap && !S.man)
        h += '<div class=\"mu\" style=\"padding:2px 6px\">⟳ Al girar esta carta eliges solo 1 efecto</div>';
    }
    {
      const mo = mOpts(m.c, P, m);
      if (mo && mo.length > 1 && !m.tap && !mChoice(m.c, P, m))
        mo.forEach((a) => {
          h += btn(
            pips('{' + a.join('}{') + '}'),
            'Girar por este maná',
            `act('tap',${q},${id},'${a[0]}');hidePop()`
          );
        });
    }
    if (S.cb && !S.man && !m.tap && /Creature/.test(d.t) && S.cb.atk.some((a) => a.def === q))
      h += btn('🛡', 'Bloquear…', `cmBlk(${q},${id})`);
    h += btn(
      '<i class="pip pN">T</i>',
      m.tap
        ? S.man
          ? 'Enderezar'
          : untapEffects(q, m).length
            ? 'Girada: usar un efecto para enderezarla…'
            : 'Girada: solo se endereza en tu turno o con un efecto'
        : (() => {
              const e = tapEffects(q, m);
              return e.segs.length + e.abs.length > 1 || mChoice(m.c, P, m);
            })()
          ? 'Girar y elegir maná o efecto…'
          : 'Girar (añade maná si produce)',
      `tapClick(${q},${id});hidePop()`
    );
    {
      const cd0 = CACHE[m.c] || {};
      if (!m.tok && ((cd0.bk && cd0.bk.k === 't') || (cd0.fr && cd0.k === 't')))
        h += btn('🔄', 'Transformar (girar a la otra cara)', `act('transformM',${q},${id});hidePop()`);
    }
    if (/Planeswalker/.test(d.t) && q !== HUD)
      h += btn('🎯', 'Atacar a este planeswalker', `act('setAtkPw',${HUD},${q},${id});hidePop()`);
    if (/Creature/.test(d.t))
      h += btn('⚔', 'Atacar (fase de combate, gratis)', `act('attack',${q},${id});hidePop()`);
    h +=
      btn('➕', 'Contador +1/+1', `act('ctrAct',${q},${id},'+1/+1',1)`) +
      btn('➖', 'Quitar contador +1/+1', `act('ctrAct',${q},${id},'+1/+1',-1)`) +
      btn('➕', 'Contador −1/−1', `act('ctrAct',${q},${id},'-1/-1',1)`) +
      btn('🏷', 'Otro contador…', `cmCtr(${q},${id})`) +
      (/Planeswalker/.test(d.t)
        ? btn('♦', 'Lealtad +1', `act('ctrAct',${q},${id},'loy',1)`) +
          btn('♦', 'Lealtad −1', `act('ctrAct',${q},${id},'loy',-1)`)
        : '') +
      btn('🗂', m.g ? 'Desagrupar' : 'Agrupar con cartas cercanas', `act('grp',${q},${id})`);
    h +=
      btn('☠', 'Al cementerio', `act('die',${q},${id});hidePop()`) +
      btn('✦', 'Exiliar', `act('exile',${q},${id});hidePop()`) +
      (S.man
        ? btn('↩', 'A la mano', `act('bounce',${q},${id});hidePop()`) +
          btn('⤒', 'Encima de la biblioteca', `act('toLib',${q},${id},'top');hidePop()`) +
          btn('⤓', 'Al fondo de la biblioteca', `act('toLib',${q},${id},'bot');hidePop()`)
        : '');
  } else if (c.dataset.hi != null) {
    const hi = +c.dataset.hi,
      n = P.hand[hi],
      d = info(n),
      land = /Land/.test(d.t),
      bkM = (CACHE[n] || {}).bk && CACHE[n].bk.k === 'm' ? CACHE[n].bk : null;
    h =
      `<h5>${esc(n)}</h5>` +
      btn(
        land
          ? '<span class="mu">1 por turno</span>'
          : pips((CACHE[n] || {}).mc || '') || '<span class="mu">gratis</span>',
        land ? 'Jugar tierra' : d.kw.fast ? 'Lanzar (instantáneo)' : 'Lanzar',
        `playAt(${q},${hi});hidePop()`
      ) +
      (d.kw.alt && !land
        ? btn(
            [d.kw.alt.c ? pips(d.kw.alt.c) : '', d.kw.alt.life ? 'paga ' + d.kw.alt.life + ' vida' : '', d.kw.alt.exb ? 'exilia una carta negra de la mano' : '']
              .filter(Boolean)
              .join(' · '),
            'Lanzar con coste alternativo' + (d.kw.alt.sw ? ' (si controlas un Pantano)' : '') + (d.kw.alt.nt ? ' (si no es tu turno)' : ''),
            `playAt(${q},${hi},null,null,null,null,'alt');hidePop()`
          )
        : '') +
      (bkM
        ? btn(
            /Land/.test(bkM.t) ? '<span class="mu">1 por turno</span>' : pips(bkM.mc || '') || '<span class="mu">gratis</span>',
            (/Land/.test(bkM.t) ? 'Jugar tierra: ' : 'Lanzar: ') + bkM.n + ' (cara de atrás)',
            `playAt(${q},${hi},null,null,null,null,'back');hidePop()`
          )
        : '') +
      `<div class="pt" style="max-height:110px;white-space:pre-line">${esc((CACHE[n] || {}).o || '')}</div>` +
      (bkM
        ? `<div class="pt" style="max-height:110px;white-space:pre-line"><b>${esc(bkM.n)}</b> · ${esc(bkM.t || '')}\n${esc(bkM.o || '')}</div>`
        : '') +
      (S.man
        ? btn('☠', 'Descartar', `act('moveZ',${q},'hand',${hi},'gy');hidePop()`) +
          btn('✦', 'Exiliar', `act('moveZ',${q},'hand',${hi},'ex');hidePop()`) +
          btn('⤒', 'Encima de la biblioteca', `act('moveZ',${q},'hand',${hi},'libt');hidePop()`) +
          btn('⤓', 'Al fondo de la biblioteca', `act('moveZ',${q},'hand',${hi},'libb');hidePop()`)
        : '');
  } else if (c.dataset.cmd && P.cns[+c.dataset.ci || 0]) {
    const ci = +c.dataset.ci || 0,
      nm = P.cns[ci],
      tax = 2 * (P.ct[nm] || 0);
    h =
      `<h5>${esc(nm)}</h5>` +
      btn(
        pips((CACHE[nm] || {}).mc || '') + (tax ? ` <span class="mu">+${tax}</span>` : ''),
        'Lanzar comandante',
        `act('castCmd',${q},${ci});hidePop()`
      );
  } else return;
  $('cm').innerHTML = h;
  cmPlace(x, y);
}

function cmEq(q, id, i) {
  const p = S.P[q],
    m = p.bf.find((z) => z.id === id);
  if (!m) return;
  const a = abOf(q, m)[i],
    cr = p.bf.filter(
      (z) =>
        z.id !== id && /Creature/.test(info(z.c).t) && (!a.leg || /Legendary/.test(info(z.c).t))
    );
  $('cm').innerHTML =
    `<h5>Equipar ${esc(m.c)} · ${pips(a.cost)}</h5>` +
    (cr.length
      ? `<div class="zv">${cr.map((z) => cd(z.c, { click: `act('useAb',${q},${id},${i},${z.id});hidePop()`, label: 'Equipar a ' + z.c, st: '--w:70px' })).join('')}</div>`
      : '<div class="mu">No controlas criaturas a las que equipar</div>') +
    '<div class="row"><button class="sm" onclick="hidePop()">Cerrar</button></div>';
}

/* Crew: elegir qué criaturas se giran (se suma su fuerza) */
let CRSEL = [];
function cmCrew(q, id, i, tog) {
  const p = S.P[q],
    m = p.bf.find((z) => z.id === id);
  if (!m) return;
  if (tog == null) CRSEL = [];
  else {
    const k = CRSEL.indexOf(tog);
    if (k >= 0) CRSEL.splice(k, 1);
    else CRSEL.push(tog);
  }
  const a = abOf(q, m)[i],
    cr = p.bf.filter((z) => z.id !== id && isCr(z) && !z.tap),
    tot = CRSEL.reduce((t, zid) => t + (p.bf.find((z) => z.id === zid) ? pwr(q, p.bf.find((z) => z.id === zid)) : 0), 0);
  $('cm').innerHTML =
    `<h5>Tripular ${esc(m.c)} · Crew ${a.n}</h5>` +
    (cr.length
      ? `<div class="zv">${cr.map((z) => cd(z.c, { click: `cmCrew(${q},${id},${i},${z.id})`, label: pwr(q, z) + ' de fuerza · ' + z.c, st: '--w:70px' + (CRSEL.includes(z.id) ? ';outline:3px solid #fc3' : '') })).join('')}</div>`
      : '<div class="mu">No controlas criaturas enderezadas</div>') +
    `<div class="mu">Fuerza elegida: ${tot} / ${a.n}</div>` +
    `<div class="row"><button class="sm pri" ${tot >= a.n ? '' : 'disabled'} onclick="act('useAb',${q},${id},${i},null,false,CRSEL.slice());hidePop()">Tripular</button> <button class="sm" onclick="act('useAb',${q},${id},${i});hidePop()">Automático</button> <button class="sm" onclick="hidePop()">Cerrar</button></div>`;
}

/* Station: elegir la criatura que se gira */
function cmStation(q, id, i) {
  const p = S.P[q],
    m = p.bf.find((z) => z.id === id);
  if (!m) return;
  const cr = p.bf.filter((z) => z.id !== id && isCr(z) && !z.tap);
  $('cm').innerHTML =
    `<h5>Estacionar en ${esc(m.c)} · contadores de carga: ${(m.ct || {}).chg | 0}</h5>` +
    (cr.length
      ? `<div class="zv">${cr.map((z) => cd(z.c, { click: `act('useAb',${q},${id},${i},${z.id});hidePop()`, label: 'Girar ' + z.c + ' (+' + pwr(q, z) + ')', st: '--w:70px' })).join('')}</div>`
      : '<div class="mu">No controlas otra criatura enderezada</div>') +
    '<div class="row"><button class="sm" onclick="hidePop()">Cerrar</button></div>';
}

let SCSEL = [];
function scTog(i) {
  const k = SCSEL.indexOf(i);
  if (k >= 0) SCSEL.splice(k, 1);
  else SCSEL.push(i);
  render(1);
}
function scOk(q) {
  const k = SCSEL;
  SCSEL = [];
  act('scryDone', q, k);
}

/* coste de un disparador («you may sacrifice…», «unless you pay…»): selección de permanentes a sacrificar */
let SACSEL = [];
function sacTog(id) {
  const n = S.ch && S.ch.k === 'sac' && S.ch.it.xc ? S.ch.it.xc.n : 0,
    k = SACSEL.indexOf(id);
  if (k >= 0) SACSEL.splice(k, 1);
  else if (SACSEL.length < n) SACSEL.push(id);
  else if (n === 1) SACSEL = [id];
  render(1);
}
function sacGo(q, pay) {
  const k = SACSEL;
  SACSEL = [];
  act('sacDone', q, pay, k);
}

/* ===== menú de combos infinitos (S.cbm lo abre el motor al detectar la secuencia, o el atajo C) ===== */
let CBSEL = null,
  CBN = 10,
  CBK = null;
function cbPick(id) {
  CBSEL = id;
  render(1);
}
function cbSet(v, redraw) {
  CBN = Math.max(1, Math.min(CB_MAX, Math.floor(+v) || 1));
  if (redraw) return render(1);
  /* escribiendo en el campo: solo se actualiza el texto de las repeticiones, para no perder el foco */
  const b = $('chn').querySelector('p.mu b'),
    r = $('chn').querySelector('.row .pri');
  if (b) b.textContent = CBN;
  if (r) r.textContent = 'Repetir ' + CBN + '×';
}
function cbAdd(d) {
  cbSet(CBN + d, 1);
}
function cbGo() {
  if (!S.cbm || CBSEL == null) return;
  const el = $('cbn');
  if (el && el.value !== '') CBN = Math.max(1, Math.min(CB_MAX, Math.floor(+el.value) || 1));
  const q = S.cbm.q,
    id = CBSEL,
    n = CBN;
  CBK = null;
  act('comboRun', q, id, n);
}

/* Buscador de tutores: filtra por nombre (sin acentos ni mayúsculas, todas las palabras escritas deben aparecer) */
let TUQ = '',
  TUK = '';
const tutNorm = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
function tutList() {
  const ch = S.ch,
    ws = tutNorm(TUQ).split(/\s+/).filter(Boolean),
    seen = {};
  if (!ch) return [];
  return tutC(ch).filter(([c]) => !seen[c] && (seen[c] = 1) && ws.every((w) => tutNorm(c).includes(w)));
}
/* solo repinta las cartas (no el cuadro de texto) para no perder el foco al escribir */
function tutGrid() {
  const ch = S.ch,
    g = $('tug');
  if (!ch || !g) return;
  const L = tutList(),
    all = new Set(tutC(ch).map((x) => x[0])).size;
  g.innerHTML = L.length
    ? L.map(([c, i]) => cd(c, { click: `act('chooseTut',${ch.q},${i})`, label: 'Elegir ' + c, st: '--w:84px' })).join('')
    : '<span class="mu">Ninguna carta coincide</span>';
  const n = $('tun');
  if (n) n.textContent = TUQ.trim() ? L.length + ' / ' + all : all + ' cartas';
}
function tutFilter(v) {
  TUQ = v;
  tutGrid();
}
/* Enter elige la carta si solo queda una coincidencia */
function tutEnter() {
  const L = tutList();
  if (L.length === 1) act('chooseTut', S.ch.q, L[0][1]);
}

function renderChain() {
  const ch = S.ch,
    o0 = $('chn');
  if (!S.dc) DCSEL = [];
  if (!S.ch || S.ch.k !== 'scry') SCSEL = [];
  if (!S.ch || S.ch.k !== 'sac') SACSEL = [];
  if (S.dc && S.P[S.dc.q].owner === CID) {
    const p = S.P[S.dc.q];
    o0.classList.remove('hide');
    o0.style.maxHeight = '60vh';
    o0.style.overflow = 'auto';
    o0.innerHTML =
      `<b>🗑 Descarte de fin de turno</b> <span class="mu">Tienes ${p.hand.length} cartas: descarta ${S.dc.n} (${DCSEL.length}/${S.dc.n})</span><div class="zv">${p.hand
        .map(
          (c, i) =>
            `<div style="${DCSEL.includes(i) ? 'outline:3px solid #e55;border-radius:6px' : ''}">${cd(c, { click: `dcTog(${i})`, label: (DCSEL.includes(i) ? 'Quitar ' : 'Descartar ') + c, st: '--w:84px' })}</div>`
        )
        .join('')}</div>` +
      `<div class="row"><button class="pri" ${DCSEL.length === S.dc.n ? '' : 'disabled'} onclick="dcOk(${S.dc.q})">Descartar</button></div>`;
    return;
  }
  if (S.cbm && S.P[S.cbm.q].owner === CID && !S.pr && !S.mc && !S.ch) {
    const p = S.P[S.cbm.q],
      cs = p.cmb || [],
      usable = cs.filter((c) => S.cbm.ok[c.id]);
    if (CBK !== S.cbm.k) {
      CBK = S.cbm.k;
      CBSEL = S.cbm.sel;
      CBN = 10;
    }
    if (!usable.some((c) => c.id === CBSEL)) CBSEL = usable[0] ? usable[0].id : null;
    const cur = cs.find((c) => c.id === CBSEL);
    o0.classList.remove('hide');
    o0.style.maxHeight = '70vh';
    o0.style.overflow = 'auto';
    o0.innerHTML =
      `<b>♾ ¡Encontraste un combo infinito!</b> <span class="mu">${cur ? '¿Cuántas veces quieres repetirlo?' : 'Ahora mismo no puedes repetir ninguno de tus combos'}</span>` +
      (cs.length > 1 ? `<p class="mu">Tienes ${cs.length} combos (${usable.length} usable${usable.length === 1 ? '' : 's'} ahora): elige uno</p>` : '') +
      `<div>${cs
        .map((c) => {
          const ok = S.cbm.ok[c.id];
          return `<button class="cmb${c.id === CBSEL ? ' pri' : ''}" ${ok ? '' : 'disabled'} aria-pressed="${c.id === CBSEL}" onclick="cbPick(${c.id})"><span>${c.id === CBSEL ? '◉' : '○'} ${esc(c.name)} <i class="mu">· ${c.n} ${c.n === 1 ? 'acción' : 'acciones'} · ${esc(cbGainTxt(c.g))} por vuelta${ok ? '' : ' · no se puede usar ahora'}</i></span></button>`;
        })
        .join('')}</div>` +
      (cur
        ? `<div class="row" style="align-items:center;gap:6px;flex-wrap:wrap"><button class="big" aria-label="Menos" onclick="cbAdd(-1)">−</button><input id="cbn" type="number" inputmode="numeric" min="1" max="${CB_MAX}" value="${CBN}" aria-label="Veces que se repite" style="width:84px;text-align:center" oninput="cbSet(this.value)"><button class="big" aria-label="Más" onclick="cbAdd(1)">+</button>` +
          [10, 100, 1000].map((n) => `<button onclick="cbSet(${n},1)">${n}</button>`).join('') +
          `</div><p class="mu">Repetir <b>${CBN}</b> ${CBN === 1 ? 'vez' : 'veces'}: ${esc(cbGainTxt(cur.g, CBN))}</p>`
        : '') +
      `<div class="row"><button class="pri" ${cur ? '' : 'disabled'} onclick="cbGo()">Repetir ${CBN}×</button><button onclick="CBK=null;act('comboClose',${S.cbm.q})">Ahora no</button></div>`;
    return;
  }
  if (S.mc && S.P[S.mc.q].owner === CID) {
    const mo = S.mc.modes,
      one = mo.min === 1 && mo.max === 1,
      ok = MCSEL.length >= mo.min && MCSEL.length <= mo.max;
    o0.classList.remove('hide');
    o0.innerHTML =
      `<b>🔀 ${esc(S.mc.src)}</b> <span class=\"mu\">${esc(modeHead(mo))}</span><div>${mo.opts
        .map((o, i) =>
          one
            ? `<button class=\"cmb\" onclick=\"mcDone(${S.mc.q},[${i}])\"><span>${esc(o.txt)}</span></button>`
            : `<button class=\"cmb${MCSEL.includes(i) ? ' pri' : ''}\" onclick=\"mcTog(${i})\"><span>${MCSEL.includes(i) ? '☑' : '☐'} ${esc(o.txt)}</span></button>`
        )
        .join('')}</div>` +
      (one
        ? ''
        : `<div class=\"row\"><button class=\"pri\" ${ok ? '' : 'disabled'} onclick=\"mcDone(${S.mc.q},MCSEL.slice().sort((a,b)=>a-b))\">Confirmar</button></div>`);
    return;
  }
  if (ch && ch.k === 'pick') {
    if (S.P[ch.q].owner !== CID) {
      o0.classList.add('hide');
      return;
    }
    const pl = S.P[ch.q],
      items =
        ch.kind === 'disc'
          ? pl.hand.map((c, i) => [c, i])
          : ch.kind === 'annih'
            ? pl.bf.map((z) => [z.c, z.id])
            : ch.kind === 'robot'
              ? pl.bf.filter((z) => /Artifact/.test(info(z.c).t)).map((z) => [z.c, z.id])
              : pl.bf.filter((z) => /Creature/.test(info(z.c).t)).map((z) => [z.c, z.id]);
    o0.classList.remove('hide');
    o0.style.maxHeight = '60vh';
    o0.style.overflow = 'auto';
    o0.innerHTML =
      `<b>${ch.kind === 'disc' ? '🗑 Descarta una carta' : ch.kind === 'annih' ? '💀 Aniquilador: sacrifica un permanente' : ch.kind === 'robot' ? '🤖 Emblema de Tezzeret: elige un artefacto' : '☠ Sacrifica una criatura'}</b> <span class="mu">(${ch.n - ch.left + 1}/${ch.n})</span><div class="zv">${items
        .map(([c, k]) => `<div>${cd(c, { click: `act('pickDone',${ch.q},${k})`, label: 'Elegir ' + c, st: '--w:84px' })}</div>`)
        .join('')}</div>`;
    return;
  }
  if (ch && ch.k === 'rev') {
    if (S.P[ch.q].owner !== CID) {
      o0.classList.add('hide');
      return;
    }
    const pl = S.P[ch.q],
      ads = ch.kind === 'ads';
    o0.classList.remove('hide');
    o0.style.maxHeight = '60vh';
    o0.style.overflow = 'auto';
    o0.innerHTML =
      `<b>${ads ? '💀 Ad Nauseam' : '☠ Tainted Pact'}</b> <span class="mu">${esc(pl.n)} · ${ads ? 'vida ' + pl.life + ' · quedan ' + pl.lib.length + ' cartas' : 'cartas exiliadas: ' + ch.seen.length}</span>` +
      `<div class="zv"><div>${cd(ch.c, { click: '', label: ch.c, st: '--w:84px' })}<div class="mu">${ads ? 'MV ' + ((CACHE[ch.c] || {}).cost | 0) : 'Exiliada'}</div></div></div>` +
      (ads
        ? `<div class="row"><button class="pri" onclick="act('revGo',${ch.q},true)">Revelar otra carta</button><button onclick="act('revGo',${ch.q},false)">Detenerme aquí</button></div>`
        : `<div class="row"><button class="pri" onclick="act('revGo',${ch.q},true)">Ponerla en mi mano</button><button onclick="act('revGo',${ch.q},false)">Exiliar otra carta</button></div>`);
    return;
  }
  if (ch && ch.k === 'nm') {
    if (S.P[ch.q].owner !== CID) {
      o0.classList.add('hide');
      return;
    }
    o0.classList.remove('hide');
    o0.style.maxHeight = '60vh';
    o0.style.overflow = 'auto';
    o0.innerHTML =
      `<b>🔮 Demonic Consultation</b> <span class="mu">Elige el nombre de una carta de tu biblioteca</span><div class="zv">${ch.names
        .map((c) => `<div>${cd(c, { click: `act('nameDone',${ch.q},${JSON.stringify(c).replace(/"/g, '&quot;')})`, label: 'Elegir ' + c, st: '--w:84px' })}</div>`)
        .join('')}</div><div class="row"><button onclick="act('nameDone',${ch.q},null)">Un nombre que no está (se exilia toda la biblioteca)</button></div>`;
    return;
  }
  if (ch && ch.k === 'legend') {
    if (S.P[ch.q].owner !== CID) {
      o0.classList.add('hide');
      return;
    }
    o0.classList.remove('hide');
    o0.innerHTML = `<b>📜 Regla de la leyenda: ${esc(ch.name)}</b> <span class="mu">Elige cuál conservas; las demás van al cementerio</span><div class="zv">${ch.ids
      .map((id) => {
        const z = S.P[ch.q].bf.find((y) => y.id === id);
        return z ? `<div>${cd(z.c, { click: `act('legendPick',${ch.q},${id})`, label: 'Conservar ' + z.c, st: '--w:84px' })}</div>` : '';
      })
      .join('')}</div>`;
    return;
  }
  if (ch && ch.k === 'pl2') {
    if (S.P[ch.q].owner !== CID) {
      o0.classList.add('hide');
      return;
    }
    o0.classList.remove('hide');
    if (SYMSEL.id !== ch.id) SYMSEL = { id: ch.id, s: [] };
    const sl = SYMSEL.s;
    o0.innerHTML =
      `<b>🔀 Scheming Symmetry</b> <span class="mu">Elige dos jugadores objetivo (${sl.length}/2)</span><div class="row">${ch.ids
        .map((i) => `<button class="${sl.includes(i) ? 'pri' : ''}" onclick="symmTog(${i})">${esc(S.P[i].n)}</button>`)
        .join('')}</div><div class="row"><button class="pri" ${sl.length === 2 ? '' : 'disabled'} onclick="act('symmPick',${ch.q},${sl[0]},${sl[1]})">Confirmar</button></div>`;
    return;
  }
  if (ch && ch.k === 'look') {
    if (S.P[ch.q].owner !== CID) {
      o0.classList.add('hide');
      return;
    }
    const th = S.P[ch.t];
    o0.classList.remove('hide');
    o0.style.maxHeight = '60vh';
    o0.style.overflow = 'auto';
    o0.innerHTML =
      `<b>👁 Duress</b> <span class="mu">Mano de ${esc(th.n)}: elige una carta que no sea criatura ni tierra; la descartará</span><div class="zv">${th.hand
        .map((c, k) =>
          ch.ids.includes(k)
            ? `<div>${cd(c, { click: `act('lookDone',${ch.q},${k})`, label: 'Descartar ' + c, st: '--w:84px' })}</div>`
            : `<div style="opacity:.45">${cd(c, { click: '', label: c, st: '--w:84px' })}</div>`
        )
        .join('')}</div>`;
    return;
  }
  if (ch && ch.k === 'dun') {
    if (S.P[ch.q].owner !== CID) {
      o0.classList.add('hide');
      return;
    }
    o0.classList.remove('hide');
    o0.style.maxHeight = '60vh';
    o0.style.overflow = 'auto';
    if (ch.st === 'room') {
      o0.innerHTML =
        '<b>🏰 Undercity: ¿a qué sala avanzas?</b><div>' +
        ventureOpts(S.P[ch.q])
          .map(
            (id) =>
              `<button class="cmb" onclick="act('dunPick',${ch.q},'${id}')"><span><b>${esc(roomName(id))}</b> — ${esc(UNDERCITY[id].d)}</span></button>`
          )
          .join('') +
        '</div>';
    } else if (ch.st === 'plr') {
      o0.innerHTML =
        `<b>🏰 ${esc(roomName(ch.room))}: ¿qué jugador pierde 5 vidas?</b><div class="row">${ch.opts
          .map((i) => `<button class="${i !== ch.q ? 'pri' : ''}" onclick="act('dunPick',${ch.q},${i})">👤 ${esc(S.P[i].n)} · ${S.P[i].life}</button>`)
          .join('')}</div>`;
    } else if (ch.st === 'tgt') {
      o0.innerHTML =
        `<b>🏰 ${esc(roomName(ch.room))}: elige la criatura</b> <span class="mu">${esc(UNDERCITY[ch.room].d)}</span><div class="zv">${ch.opts
          .map(
            (x) =>
              `<div>${cd(x.c, { click: `act('dunPick',${ch.q},${x.id})`, label: 'Elegir ' + x.c, st: '--w:84px' })}<div class="mu">${esc(S.P[x.q].n)}</div></div>`
          )
          .join('')}</div>`;
    } else {
      o0.innerHTML =
        `<b>👑 ${esc(roomName(ch.room))}: elige una criatura</b> <span class="mu">${esc(UNDERCITY[ch.room].d)}</span><div class="zv">${ch.opts
          .map((c, i) => `<div>${cd(c, { click: `act('dunPick',${ch.q},${i})`, label: 'Poner ' + c, st: '--w:84px' })}</div>`)
          .join('')}</div><div class="row"><button onclick="act('dunPick',${ch.q},-1)">Ninguna (solo barajar)</button></div>`;
    }
    return;
  }
  if (ch && ch.k === 'dmg') {
    if (S.P[ch.q].owner !== CID) {
      o0.classList.add('hide');
      return;
    }
    if (DMGA.id !== ch.id) DMGA = { id: ch.id, v: dmgAuto(ch) };
    const v = DMGA.v,
      tot = ch.bl.reduce((s, b) => s + (v[b.id] | 0), 0) + (v.p | 0),
      ok = dmgValid(ch, v),
      row = (name, key, extra) =>
        `<div class="row" style="align-items:center;gap:6px"><span style="flex:1">${name}${extra ? ' <span class="mu">' + extra + '</span>' : ''}</span><button class="big" aria-label="Menos" onclick="dmgAdj('${key}',-1)">−</button><b>${v[key] | 0}</b><button class="big" aria-label="Más" onclick="dmgAdj('${key}',1)">+</button></div>`;
    o0.classList.remove('hide');
    o0.innerHTML =
      `<b>⚔ ${esc(ch.att)}: reparte ${ch.pw} de daño</b> <span class="mu">Asignado ${tot}/${ch.pw}${ch.tr ? ' · Arrollar: al jugador solo con letal a todos' : ''}</span>` +
      ch.bl.map((b) => row(esc(b.c) + ' · ' + esc(S.P[b.q].n), b.id, 'letal ' + b.lethal)).join('') +
      (ch.tr ? row('Al jugador', 'p', '') : '') +
      `<div class="row"><button class="pri" ${ok ? '' : 'disabled'} onclick="act('dmgDone',${ch.q},${ch.aid},DMGA.v)">Repartir</button><button onclick="DMGA={id:0,v:{}};act('dmgDone',${ch.q},${ch.aid},null)">Automático</button></div>`;
    return;
  }
  if (ch && ch.k === 'clone') {
    if (S.P[ch.q].owner !== CID) {
      o0.classList.add('hide');
      return;
    }
    o0.classList.remove('hide');
    o0.style.maxHeight = '60vh';
    o0.style.overflow = 'auto';
    const src = (S.P[ch.q].bf.find((z) => z.id === ch.mid) || {}).c || 'Clon',
      tx = ch.kind === 'tx',
      au = ch.kind === 'aura';
    o0.innerHTML =
      `<b>${tx ? '🔄' : au ? '✨' : '🪞'} ${esc(real(src))}: ${tx ? '¿con qué criatura intercambia el cuadro de texto?' : au ? 'Es un Aura: ¿qué encanta?' : '¿qué copia?'}</b><div class="zv">${ch.cs
        .map(
          (x) =>
            `<div>${cd(x.c, { click: `act('cloneChoose',${ch.q},${x.id})`, label: (tx ? 'Intercambiar con ' : au ? 'Encantar ' : 'Copiar ') + x.c, st: '--w:84px' })}<div class="mu">${esc(S.P[x.q].n)}</div></div>`
        )
        .join('')}</div>${au ? '' : `<div class="row"><button onclick="act('cloneChoose',${ch.q},-1)">${tx ? 'No intercambiar' : 'No copiar nada'}</button></div>`}`;
    return;
  }
  if (ch && ch.k === 'scry' && S.P[ch.q].owner === CID) {
    o0.classList.remove('hide');
    o0.style.maxHeight = '60vh';
    o0.style.overflow = 'auto';
    o0.innerHTML =
      `<b>🔮 ${ch.all ? 'Reordenar' : ch.gy ? 'Inspeccionar' : 'Adivinar'} ${ch.cs.length}</b> <span class="mu">${ch.all ? 'Toca las cartas en el orden en que quieres robarlas (la primera que toques será la de arriba). Las que no toques quedan después, en su orden.' : `Toca las cartas que se quedan <b>arriba</b>, en el orden en que las robarás. Las demás van ${ch.gy ? 'al cementerio' : 'al fondo'}.`}</span><div class="zv">${ch.cs
        .map((c, i) => {
          const k = SCSEL.indexOf(i);
          return `<div style="${k >= 0 ? 'outline:3px solid #4a4;border-radius:6px' : ''}">${cd(c, { click: `scTog(${i})`, label: (k >= 0 ? 'Quitar de arriba: ' : 'Dejar arriba: ') + c, st: '--w:84px' })}<div class="mu">${k >= 0 ? 'Arriba #' + (k + 1) : ch.gy ? 'Cementerio' : 'Fondo'}</div></div>`;
        })
        .join('')}</div><div class="row"><button class="pri" onclick="scOk(${ch.q})">Confirmar</button></div>`;
    return;
  }
  if (ch && ch.k === 'sac') {
    if (S.P[ch.q].owner !== CID) {
      o0.classList.add('hide');
      return;
    }
    const it = ch.it,
      p = S.P[ch.q],
      xc = it.xc,
      need = xc ? xc.n : 0,
      items = xc ? p.bf.filter((z) => xcSacOk(xc, z, it.sid)) : [],
      canNo = it.may || (it.pen && it.pen.length),
      costTxt = [need ? 'sacrifica ' + need : '', it.mana ? 'paga ' + it.mana : ''].filter(Boolean).join(' y '),
      pen = it.pen && it.pen.length ? ' · si no pagas: ' + it.pen.join(', ') : '';
    o0.classList.remove('hide');
    o0.style.maxHeight = '60vh';
    o0.style.overflow = 'auto';
    o0.innerHTML =
      `<b>🗑 ${esc(it.src)}</b> <span class="mu">${esc(p.n)} · ${esc(costTxt)}${need ? ` (${SACSEL.length}/${need})` : ''}${esc(pen)}</span>` +
      (need
        ? `<div class="zv">${items
            .map(
              (z) =>
                `<div style="${SACSEL.includes(z.id) ? 'outline:3px solid #e55;border-radius:6px' : ''}">${cd(z.c, { click: `sacTog(${z.id})`, label: (SACSEL.includes(z.id) ? 'Quitar ' : 'Sacrificar ') + z.c, st: '--w:84px' })}</div>`
            )
            .join('')}</div>`
        : '') +
      `<div class="row"><button class="pri" ${SACSEL.length === need ? '' : 'disabled'} onclick="sacGo(${ch.q},true)">Pagar</button>` +
      (canNo ? `<button onclick="sacGo(${ch.q},false)">No pagar</button>` : '') +
      '</div>';
    return;
  }
  if (ch && S.P[ch.q].owner === CID) {
    /* el texto escrito se reinicia en cada elección nueva (cada carta de «busca dos cartas» es una elección) */
    const key = ch.id + ':' + ch.left,
      fresh = TUK !== key,
      keep = !fresh && document.activeElement && document.activeElement.id === 'tuq',
      ss = keep ? document.activeElement.selectionStart : 0,
      se = keep ? document.activeElement.selectionEnd : 0;
    if (fresh) {
      TUK = key;
      TUQ = '';
    }
    o0.classList.remove('hide');
    o0.style.maxHeight = '60vh';
    o0.style.overflow = 'auto';
    o0.innerHTML = `<b>${ch.z ? '⚰ Cementerio' : '🔎 Biblioteca'}</b> <span class="mu">${esc(S.P[ch.q].n)} · ${esc(ch.nm || ch.d || 'cualquier carta')} (${ch.n - ch.left + 1}/${ch.n})</span>
      <div class="row"><input id="tuq" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Escribe para buscar una carta…" aria-label="Buscar carta por nombre" value="${esc(TUQ)}" style="flex:1;min-width:0" oninput="tutFilter(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();tutEnter()}"> <span class="mu" id="tun"></span></div>
      <div class="zv" id="tug"></div><div class="row"><button onclick="act('chooseTut',${ch.q},-1)">${ch.z ? 'No elegir nada' : 'No encontrar nada'}</button></div>`;
    tutGrid();
    const inp = $('tuq');
    if (inp && (fresh || keep)) {
      inp.focus({ preventScroll: true });
      if (keep) inp.setSelectionRange(ss, se);
    }
    return;
  }
  o0.style.maxHeight = '';
  o0.style.overflow = '';
  const o = $('chn'),
    pr = S.pr;
  if (!pr || pr.wait == null || S.P[pr.wait].owner !== CID) {
    o.classList.add('hide');
    return;
  }
  const q = pr.wait,
    mode = q === pr.last ? 'chain' : 'react',
    top = S.stack[S.stack.length - 1],
    ops = opts(q),
    abs = absOf(q);
  o.classList.remove('hide');
  o.innerHTML =
    `<b>${mode === 'chain' ? '¿Encadenar?' : '¿Reaccionar?'}</b> <span class="mu">${esc(S.P[q].n)}${top ? ' · ' + esc(top.k === 'trig' ? top.src : top.c) : ''}</span>` +
    (CHM
      ? `<div class="zv">${ops.map((x) => cd(x[0], { click: `act('chainCast',${q},${x[1]})`, chips: 1, label: 'Lanzar ' + x[0], st: '--w:90px' })).join('')}${abs.map((x) => `<button class="cmb" onclick="act('chainAb',${q},${x.m.id},${x.idx})"><span class="cmc">${abCost(x.a)}</span><span>${esc(x.m.c)}: ${esc(abTxt(x.a))}</span></button>`).join('')}</div><div class="row"><button onclick="CHM=0;render(1)">← Volver</button></div>`
      : `<div class="row"><button class="pri" onclick="CHM=1;render(1)">Sí</button><button onclick="act('chainPass',${q})">No</button></div>`);
}

function renderMull() {
  const o = $('mull'),
    p = S && S.P[HUD];
  if (!S || S.phase !== 'mull' || p.kept) {
    o.classList.add('hide');
    o.innerHTML = '';
    return;
  }
  const k = mneed(p),
    pick = p.pick;
  o.classList.remove('hide');
  o.innerHTML =
    '<div class="mbox"><h2>Mulligan · ' +
    esc(p.n) +
    '</h2><p class="mu">' +
    (pick
      ? 'Elige ' +
        k +
        ' carta(s) para ponerlas al fondo de tu biblioteca (' +
        SEL.length +
        '/' +
        k +
        ').'
      : 'Mulligans hechos: ' +
        p.mull +
        '. En Commander el primero es gratis (mulligan de Londres).') +
    '</p><div class="mh">' +
    p.hand
      .map((c, i) =>
        cd(c, {
          click: pick ? 'selB(' + i + ')' : '',
          sel: SEL.includes(i),
          label: (SEL.includes(i) ? 'Quitar de la selección: ' : 'Poner al fondo: ') + c,
          st: '--w:130px',
        })
      )
      .join('') +
    '</div><div class="mb">' +
    (pick
      ? '<button class="pri big"' +
        (SEL.length === k ? '' : ' disabled') +
        " onclick=\"act('doBottom'," +
        HUD +
        ',SEL.slice());SEL=[]">✔ Confirmar</button>'
      : '<button class="pri big" onclick="SEL=[];act(\'doKeep\',' +
        HUD +
        ')">✔ Mantener mano</button><button class="big"' +
        (p.mull >= 7 ? ' disabled' : '') +
        " onclick=\"SEL=[];act('doMull'," +
        HUD +
        ')">↻ Mulligan' +
        (p.mull === 0 ? ' (gratis)' : '') +
        '</button>') +
    '</div></div>';
  const b = o.querySelector('.pri');
  if (b && !o.contains(document.activeElement)) b.focus();
}

function selB(i) {
  const p = S.P[HUD],
    k = mneed(p),
    x = SEL.indexOf(i);
  if (x >= 0) SEL.splice(x, 1);
  else if (SEL.length < k) SEL.push(i);
  render(1);
}

function flash(c) {
  const f = $('cast');
  f.innerHTML = '<img src="' + IMG(c, 'normal') + '" alt="">';
  f.classList.remove('go');
  void f.offsetWidth;
  f.classList.add('go');
}

function setView(i) {
  VIEW = i;
  if (S.P[i].owner === CID && S.phase !== 'mull') HUD = i;
  if (LAY === 'grid') {
    LAY = 'focus';
    LS.s('edh_lay', LAY);
  }
  render(1);
}

function dropHand(e) {
  e.preventDefault();
  const i = e.dataTransfer.getData('text/plain');
  if (i === '') return;
  const pos = boardDropPos(e.clientX, e.clientY) || { x: null, y: null };
  playAt(HUD, +i, pos.x, pos.y);
}

function hidePop() {
  document.querySelectorAll('.pop.auto').forEach((p) => p.classList.add('hide'));
}

function pop(id) {
  const e = $(id),
    was = e.classList.contains('hide');
  hidePop();
  if (was) {
    e.classList.remove('hide');
    if (id === 'chat') {
      CHATN = S.chat.length;
      render(1);
      $('ci').focus();
    }
  }
}

function zmenu(ev, k) {
  const p = S.P[HUD],
    M = {
      lib: (S.man || S.sbx
        ? [
            ['Robar 1', "act('drawN',HUD,1)"],
            ['Robar 7', "act('drawN',HUD,7)"],
            ['Ver biblioteca', "viewZone('lib')"],
          ]
        : []
      )
        .concat(
          S.man
            ? [
                ['Robar N…', 'askLib(\'draw\')'],
                ['Mirar las primeras N…', 'askLib(\'look\')'],
                ['Moler N al cementerio…', 'askLib(\'gy\')'],
                ['Exiliar las primeras N…', 'askLib(\'ex\')'],
              ]
            : []
        )
        .concat([['Barajar', "act('shufLib',HUD)"]]),
      gy: [['Ver cementerio', "viewZone('gy')"]],
      ex: [['Ver exilio', "viewZone('ex')"]],
      cmd: (p.cns.length ? p.cns : []).map((nm, i) => [
        p.cns.length > 1 ? 'Lanzar ' + esc(nm) : 'Lanzar comandante',
        "act('castCmd',HUD," + i + ')',
      ]),
      comp: [['Poner en la mano ({3}, una vez)', "act('compHand',HUD)"]],
    }[k],
    z = $('zm'),
    r = ev.currentTarget.getBoundingClientRect();
  hidePop();
  z.innerHTML = M.map((x) => '<button onclick="' + x[1] + ';hidePop()">' + x[0] + '</button>').join(
    ''
  );
  z.style.left = Math.max(8, Math.min(innerWidth - 170, r.left - 60)) + 'px';
  z.style.top = Math.max(8, r.top - M.length * 46 - 12) + 'px';
  z.classList.remove('hide');
  ev.stopPropagation();
}

/* Botones de lo que se puede hacer con una carta del cementerio: habilidades, retrospectiva y Unearth. */
function gyBtns(i) {
  const q = HUD,
    c = S.P[q].gy[i];
  const b = (cost, txt, fn) =>
    `<button class="cmb" onclick="${fn};closeModal()"><span class="cmc">${cost}</span><span>${esc(txt)}</span></button>`;
  return gyActs(q, i)
    .map((x) =>
      x.k === 'ab'
        ? b(abCost(x.a), abTxt(x.a), x.a.xc ? `gyCost(${q},${i},${x.ai})` : `act('useGy',${q},${i},'ab',${x.ai})`)
        : x.k === 'fb'
          ? b(pips(x.cost), 'Retrospectiva (flashback)', `playAt(${q},${i},null,null,null,null,'gy')`)
          : x.k === 'esc'
            ? b(pips(x.cost) + ' <span class="mu">exiliar ' + x.n + '</span>', 'Escape (lanzar desde el cementerio)', `playAt(${q},${i},null,null,null,null,'esc')`)
            : x.k === 'dis'
              ? b(pips(x.cost), 'Disturb: lanzar ' + x.back + ' (cara de atrás)', `playAt(${q},${i},null,null,null,null,'dis')`)
              : x.k === 'emb' || x.k === 'et'
                ? b(
                    pips(x.cost),
                    x.k === 'emb' ? 'Embalm (ficha zombi blanca)' : 'Eternalize (ficha zombi 4/4)',
                    `act('useGy',${q},${i},'${x.k}')`
                  )
                : x.k === 'gyp'
                  ? b(
                      x.land ? '<span class="mu">tierra</span>' : pips(x.cost),
                      (x.land ? 'Jugar' : 'Lanzar') + ' desde el cementerio' + (x.src ? ' (' + x.src + ')' : ''),
                      `playAt(${q},${i},null,null,null,null,'gyp')`
                    )
                  : b(pips(x.cost), 'Unearth (vuelve con prisa)', `act('useGy',${q},${i},'ue')`)
    )
    .join('');
}

/* coste de una habilidad de cementerio que descarta (p. ej. «{2}{B}, Discard a card») */
function gyCost(q, gi, ai) {
  const a = info(S.P[q].gy[gi]).ab[ai],
    xc = a.xc;
  pickCost(
    S.P[q].gy[gi] + ' · elige qué descartar',
    S.P[q].hand.map((c, k) => [k, c]).filter((x) => xcHandOk(xc, x[1])),
    xc.n,
    (xs) => act('useGy', q, gi, 'ab', ai, xs),
    xc.k === 'discard'
  );
}

/* selector genérico de coste: items = [[clave, carta]], elige n y devuelve las claves */
let PCK = null;
function pickCost(title, items, n, cb, lock) {
  PCK = { title, items, n, cb, sel: [], lock };
  pckDraw();
}
function pckDraw() {
  const { title, items, n, sel } = PCK;
  modal(
    `<h3>${esc(title)}</h3><p class="mu">Elige ${n} (${sel.length}/${n})</p>` +
      (items.length
        ? `<div class="zv">${items.map((x) => `<div style="${sel.includes(x[0]) ? 'outline:3px solid #e55;border-radius:6px' : ''}">${cd(x[1], { click: `pckTog(${JSON.stringify(x[0])})`, label: x[1], st: '--w:70px' })}</div>`).join('')}</div>`
        : '<div class="mu">No hay nada que pagar</div>') +
      `<div class="row"><button class="pri" ${sel.length === n ? '' : 'disabled'} onclick="pckOk()">Confirmar</button><button onclick="closeModal()">Cancelar</button></div>`
  );
}
function pckTog(k) {
  const s = PCK.sel,
    i = s.indexOf(k);
  if (i >= 0) s.splice(i, 1);
  else if (s.length < PCK.n) s.push(k);
  pckDraw();
}
function pckOk() {
  const { cb, sel, lock } = PCK;
  PCK = null;
  closeModal();
  cb(sel);
}

/* coste adicional de un hechizo («As an additional cost…, sacrifice / discard»): elige y continúa con cb(xs) */
function askAc(q, c, ac, hi, from, cb) {
  const p = S.P[q];
  const items =
    ac.k === 'sac'
      ? p.bf.filter((z) => xcSacOk(ac, z, 0)).map((z) => [z.id, z.c])
      : p.hand.map((x, k) => [k, x]).filter((x) => (GYF.test(from || '') || x[0] !== hi) && xcHandOk(ac, x[1]));
  pickCost(c + ' · coste adicional: ' + (ac.k === 'sac' ? 'sacrifica' : 'descarta'), items, ac.n, cb, ac.k === 'discard');
}

/* la elección local de Scheming Symmetry (no cambia el estado de la partida hasta confirmar) */
let SYMSEL = { id: 0, s: [] };
function symmTog(i) {
  const ch = S.ch;
  if (!ch || ch.k !== 'pl2') return;
  const s = SYMSEL.s,
    k = s.indexOf(i);
  if (k >= 0) s.splice(k, 1);
  else if (s.length < 2) s.push(i);
  render();
}

/* cartas del exilio que se pueden jugar (Praetor's Grasp) */
function exBtns(i) {
  const q = HUD,
    c = S.P[q].ex[i];
  if (!xgHas(q, c)) return '';
  const land = /Land/.test(info(c).t || '');
  return `<button class="cmb" onclick="playAt(${q},${i},null,null,null,null,'exp');closeModal()"><span class="cmc">${land ? '<span class="mu">tierra</span>' : pips((CACHE[c] || {}).mc || '')}</span><span>${land ? 'Jugar' : 'Lanzar'} desde el exilio</span></button>`;
}

function viewZone(k, top) {
  const p = S.P[HUD],
    l = p[k],
    mv = (to) => "act('moveZ'," + HUD + ",'" + k + "',IDX,'" + to + "');closeModal()",
    /* movimientos posibles: normalmente mano, campo y una zona más; en modo manual, todos (también arriba y fondo de la biblioteca) */
    dest = S.man
      ? [
          ['hand', 'A la mano', '🖐'],
          ['bf', 'Al campo de batalla', '⚔'],
          ['gy', 'Al cementerio', '☠'],
          ['ex', 'Exiliar', '✦'],
          ['libt', 'Encima de la biblioteca', '⤒'],
          ['libb', 'Al fondo de la biblioteca', '⤓'],
        ].filter((x) => x[0] !== k)
      : [
          ['hand', 'A la mano', '🖐'],
          ['bf', 'Al campo de batalla', '⚔'],
          k === 'gy' ? ['ex', 'Exiliar', '✦'] : ['gy', 'Al cementerio', '☠'],
        ];
  /* la biblioteca se muestra con la carta de arriba primero; «top» limita a las primeras N */
  let ix = l.map((_, i) => i);
  if (k === 'lib') ix.reverse();
  if (top > 0) ix = ix.slice(0, top);
  modal(
    '<h3>' +
      (k === 'gy' ? 'Cementerio' : k === 'lib' ? 'Biblioteca' : 'Exilio') +
      ' · ' +
      l.length +
      (k === 'lib' ? ' <span class="mu">(la de arriba primero' + (top > 0 ? ' · primeras ' + ix.length : '') + ')</span>' : '') +
      '</h3><div class="zv">' +
      (ix.length
        ? ix
            .map(
              (i) =>
                '<div>' +
                cd(l[i]) +
                (k === 'gy' && !S.man ? gyBtns(i) : '') +
                (k === 'ex' && !S.man ? exBtns(i) : '') +
                (p.cns.includes(l[i]) && !p.cz.includes(l[i])
                  ? '<div class="zva"><button class="sm" title="Devolver a la zona de mando" aria-label="Devolver a la zona de mando" onclick="' +
                    mv('cz').replace('IDX', i) +
                    '">👑 Zona de mando</button></div>'
                  : '') +
                '<div class="zva">' +
                dest
                  .map(
                    (d) =>
                      '<button class="sm" title="' + d[1] + '" aria-label="' + d[1] + '" onclick="' + mv(d[0]).replace('IDX', i) + '">' + d[2] + '</button>'
                  )
                  .join('') +
                '</div></div>'
            )
            .join('')
        : '<span class="mu">Vacío</span>') +
      '</div><div class="row"><button onclick="closeModal()">Cerrar</button></div>'
  );
}

/* Modo manual: preguntar cuántas cartas de la biblioteca (robar, mirar, moler, exiliar) */
function askLib(what) {
  const t = { draw: 'robar', look: 'mirar', gy: 'moler al cementerio', ex: 'exiliar' }[what],
    n = parseInt(prompt('¿Cuántas cartas quieres ' + t + '?', what === 'look' ? '3' : '1'), 10);
  if (!(n > 0)) return;
  if (what === 'draw') act('drawN', HUD, n);
  else if (what === 'look') viewZone('lib', n);
  else act('libTop', HUD, n, what);
}

/* Vida exacta: se escribe el número (también acepta +5 / -3 para sumar o restar) */
function editLife(q) {
  const p = S && S.P[q];
  if (!p) return;
  const v = prompt('Vida de ' + p.n + ' (escribe el valor; con + o − se suma o resta):', p.life);
  if (v == null) return;
  const t = String(v).trim().replace('−', '-');
  if (!/^[+-]?\d+$/.test(t)) return toast('Escribe un número entero');
  act('setLife', q, /^[+-]/.test(t) ? p.life + parseInt(t, 10) : parseInt(t, 10));
}

/* Contador de jugador con valor escrito (veneno, energía, experiencia…) */
function editCtr(k) {
  const p = S && S.P[HUD];
  if (!p) return;
  const v = prompt('Valor del contador:', p[k] | 0);
  if (v == null || !/^\d+$/.test(String(v).trim())) return;
  const d = parseInt(v, 10) - (p[k] | 0);
  if (d) k === 'psn' ? act('psn', HUD, d) : act('pctr', HUD, k, d);
}

/* Una fila de contador de jugador con − / + y valor editable */
function ctrRow(p, ic, nm, k, max) {
  return (
    '<div class="cdr"><span>' + ic + ' ' + nm + ' <b class="ed" title="Clic para escribir el valor" onclick="editCtr(\'' + k + '\')">' + (p[k] | 0) + '</b>' + max +
    '</span><span><button class="sm" aria-label="Quitar ' + nm + '" onclick="act(\'pctr\',' + HUD + ',\'' + k + '\',-1)">−</button> ' +
    '<button class="sm" aria-label="Sumar ' + nm + '" onclick="act(\'pctr\',' + HUD + ',\'' + k + '\',1)">+</button></span></div>'
  );
}

/* Modo manual: crear una ficha preguntando nombre, fuerza/resistencia y cantidad */
function askTok() {
  const nm = prompt('Nombre de la ficha (p. ej. Soldier, Treasure, Spirit):', 'Soldier');
  if (nm == null) return;
  const pt = prompt('Fuerza/resistencia (p. ej. 1/1). Déjalo vacío para un artefacto sin P/T (Treasure, Clue…):', '1/1');
  if (pt == null) return;
  const n = parseInt(prompt('¿Cuántas?', '1'), 10);
  if (n > 0) act('mkTok', HUD, nm, pt, n);
}

/* Panel del modo manual: salir, turno, fase, fichas */
function manHTML() {
  return (
    '<h5>✋ Modo manual</h5><div class="mu">Sin reglas ni automatismos: haz lo que haga falta y sal cuando termines.</div>' +
    '<div class="row"><button class="pri" onclick="act(\'manToggle\',HUD);hidePop()">↩ Salir del modo manual</button></div>' +
    '<div class="cdr"><span>Turno nº <b>' + S.turn + '</b></span><span><button class="sm" aria-label="Turno anterior" onclick="act(\'manTurnNo\',HUD,-1)">−</button> <button class="sm" aria-label="Turno siguiente" onclick="act(\'manTurnNo\',HUD,1)">+</button></span></div>' +
    '<div class="cdr"><span>Turno de</span><select aria-label="De quién es el turno" onchange="act(\'manTurn\',HUD,+this.value)">' +
    S.P.map((q, i) => '<option value="' + i + '"' + (i === S.ap ? ' selected' : '') + '>' + esc(q.n) + '</option>').join('') +
    '</select></div>' +
    '<div class="cdr"><span>Fase</span><select aria-label="Fase actual" onchange="act(\'manPhase\',HUD,+this.value)">' +
    PH.map((x, i) => '<option value="' + i + '"' + (i === S.ph ? ' selected' : '') + '>' + x[1] + '</option>').join('') +
    '</select></div>' +
    '<div class="row"><button onclick="askTok()">➕ Crear ficha…</button><button onclick="act(\'untapAll\',HUD)">Enderezar todo</button></div>'
  );
}

function sendChat() {
  const v = $('ci').value.trim();
  if (!v) return;
  act('sayChat', HUD, v);
  $('ci').value = '';
}

/* los paneles de contadores y del modo manual se redibujan en cada clic (el botón pulsado deja de existir): se quedan abiertos */
let CLK_KEEP = false;
document.addEventListener('click', (e) => (CLK_KEEP = !!e.target.closest('#cdp,#manp')), true);
document.addEventListener('click', (e) => {
  if (!CLK_KEEP && !e.target.closest('.pop,[data-pop]')) hidePop();
});
