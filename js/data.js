/* data.js — Datos externos: Scryfall, EDHREC, Archidekt, Moxfield y listas de mazo. */

let NF = new Set();

let ED = null;

const IMG = (n, v) => {
  const c = CACHE[n];
  return c && c.im
    ? c.im.replace('/normal/', '/' + v + '/')
    : 'https://api.scryfall.com/cards/named?format=image&version=' +
        v +
        '&exact=' +
        encodeURIComponent(n);
};

/* ===== COMANDANTES: uno, o dos con Partner y variantes ===== */
/* Nombres de los comandantes de un mazo (cmd y cmd2). */
const cmdsOf = (d) => [d && d.cmd, d && d.cmd2].filter(Boolean);

/* Identidad de color combinada (unión) de varias cartas, en orden WUBRG. */
const cidOf = (names) => {
  const s = new Set();
  [].concat(names || []).forEach((n) => ((CACHE[n] || {}).ci || []).forEach((c) => s.add(c)));
  return [...'WUBRG'].filter((c) => s.has(c));
};

/* Qué clase de «compañero de mando» es una carta (según su texto de reglas y su tipo). */
function partnerTokens(c) {
  const o = (c && c.o) || '',
    t = (c && c.t) || '',
    k = [];
  const w = o.match(/^Partner with ([^\n(]+)/im);
  if (w) k.push('with:' + w[1].trim().toLowerCase());
  else if (/^Partner(?!\s*[—-])(?! with)/im.test(o)) k.push('partner');
  const sp = o.match(/^Partner\s*[—-]\s*([^\n(]+)/im);
  if (sp) k.push('pt:' + sp[1].trim().toLowerCase());
  if (/^Friends forever/im.test(o)) k.push('friends');
  if (/^Choose a Background/im.test(o)) k.push('bg');
  if (/\bBackground\b/.test(t) && /Enchantment/.test(t)) k.push('isbg');
  if (/Time Lord Doctor/.test(t)) k.push('doc');
  if (/^Doctor's companion/im.test(o)) k.push('compdoc');
  return k;
}

/* ¿Pueden ser comandantes a la vez? Devuelve {ok, why}. Si falta algún dato de carta, no bloquea (unknown). */
function partnerCheck(a, b) {
  if (!a || !b) return { ok: true };
  if (a === b) return { ok: false, why: 'No puedes usar la misma carta como los dos comandantes.' };
  const A = CACHE[a],
    B = CACHE[b];
  if (!A || !B) return { ok: true, unknown: true };
  const ka = partnerTokens(A),
    kb = partnerTokens(B),
    has = (k, x) => k.includes(x);
  const ok =
    (has(ka, 'partner') && has(kb, 'partner')) ||
    (has(ka, 'with:' + (B.n || b).toLowerCase()) && has(kb, 'with:' + (A.n || a).toLowerCase())) ||
    ka.some((x) => x.startsWith('pt:') && kb.includes(x)) ||
    (has(ka, 'friends') && has(kb, 'friends')) ||
    (has(ka, 'bg') && has(kb, 'isbg')) ||
    (has(ka, 'isbg') && has(kb, 'bg')) ||
    (has(ka, 'doc') && has(kb, 'compdoc')) ||
    (has(ka, 'compdoc') && has(kb, 'doc'));
  return ok
    ? { ok: true }
    : {
        ok: false,
        why:
          a +
          ' y ' +
          b +
          ' no pueden ser comandantes juntos: ambos necesitan Partner (o «Partner with» el uno del otro, Friends forever, Fondo + «Choose a Background», o Doctor + su compañero).',
      };
}

/* ¿Esta carta admite un segundo comandante? */
const canPartner = (n) => partnerTokens(CACHE[n]).length > 0;

/* Consulta de Scryfall para buscar al segundo comandante compatible con el primero (null si no admite pareja). */
function partnerQuery(n) {
  const k = partnerTokens(CACHE[n]);
  const w = k.find((x) => x.startsWith('with:'));
  if (w) return '!"' + (CACHE[n].o.match(/^Partner with ([^\n(]+)/im) || [])[1].trim() + '"';
  const pt = k.find((x) => x.startsWith('pt:'));
  if (pt) return 'o:"Partner—' + pt.slice(3) + '"';
  if (k.includes('partner')) return 'keyword:partner -o:"partner with" -o:"partner—"';
  if (k.includes('friends')) return 'o:"Friends forever"';
  if (k.includes('bg')) return 't:background';
  if (k.includes('isbg')) return 'o:"Choose a Background"';
  if (k.includes('doc')) return 'o:"Doctor\'s companion"';
  if (k.includes('compdoc')) return 't:"Time Lord Doctor"';
  return null;
}

/* ===== SCRYFALL ===== */
async function sfColl(names) {
  const miss = [...new Set(names)].filter((n) => n && !CACHE[n]);
  for (let i = 0; i < miss.length; i += 75) {
    const ch = miss.slice(i, i + 75);
    const r = await fetch('https://api.scryfall.com/cards/collection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ identifiers: ch.map((name) => ({ name })) }),
    });
    const j = await r.json(),
      by = {};
    (j.data || []).forEach((c) => {
      by[c.name.toLowerCase()] = c;
      by[c.name.split(' // ')[0].toLowerCase()] = c;
    });
    ch.forEach((n) => {
      const c = by[n.toLowerCase()];
      if (!c) {
        NF.add(n);
        return;
      }
      CACHE[n] = mk(c, n);
    });
    await sleep(110);
  }
  LS.s('edh_cache2', CACHE);
}

let sugT;

function sug(q) {
  clearTimeout(sugT);
  if (q.length < 3) return;
  sugT = setTimeout(async () => {
    try {
      const j = await (
        await fetch('https://api.scryfall.com/cards/autocomplete?q=' + encodeURIComponent(q))
      ).json();
      $('sug').innerHTML = (j.data || [])
        .map((n) => '<option value="' + n.replace(/"/g, '&quot;') + '">')
        .join('');
    } catch (e) {}
  }, 250);
}

/* ===== PARSE DECKLISTS ===== */
function parseList(txt) {
  let sec = 'main',
    comp = null;
  const cmds = [],
    sbs = [],
    map = {};
  const add = (n, q) => {
    map[n] = (map[n] || 0) + q;
  };
  const lines = txt.split(/\r?\n/);
  if (/^"?count"?\s*,/i.test(lines[0] || '')) {
    const sp = (l) =>
      [...l.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map((m) => (m[2] != null ? m[2] : m[1]));
    const h = sp(lines[0]).map((x) => x.toLowerCase()),
      ci = h.indexOf('count'),
      ni = h.indexOf('name');
    lines.slice(1).forEach((l) => {
      if (!l.trim()) return;
      const c = sp(l);
      if (c[ni]) add(c[ni].trim(), +c[ci] || 1);
    });
    return { cmd: null, cmd2: null, main: Object.keys(map).map((n) => ({ n, q: map[n] })) };
  }
  for (const raw of lines) {
    const l = raw.trim();
    if (!l || l.startsWith('//') || l.startsWith('#')) continue;
    const h = l.replace(/:$/, '').toLowerCase();
    if (/^commanders?$/.test(h)) {
      sec = 'cmd';
      continue;
    }
    if (/^(deck|main|mainboard|maindeck)$/.test(h)) {
      sec = 'main';
      continue;
    }
    if (/^companion$/.test(h)) {
      sec = 'comp';
      continue;
    }
    if (/^(sideboard|maybeboard|considering|tokens?)$/.test(h)) {
      sec = 'skip';
      continue;
    }
    {
      const mc = l.match(/^companion:\s*(.+)$/i);
      if (mc) {
        comp = mc[1].replace(/\s+\(.*$/, '').trim();
        continue;
      }
    }
    let m = l.match(/^commander:\s*(.+)$/i);
    if (m) {
      const n = m[1].replace(/\s+\(.*$/, '').trim();
      if (cmds.length < 2 && !cmds.includes(n)) cmds.push(n);
      continue;
    }
    m = l.match(/^(SB:\s*)?(\d+)\s*x?\s+(.+?)(\s+\(.*)?$/i);
    if (!m) continue;
    const n = m[3].replace(/\s*\*\S+\*\s*$/, '').trim(),
      q = +m[2];
    if (sec === 'comp') {
      comp = n;
      continue;
    }
    if (sec === 'cmd') {
      if (cmds.length < 2 && !cmds.includes(n)) cmds.push(n);
      continue;
    }
    if (m[1]) {
      // «SB: 1 X»: Moxfield/MTGO exportan así a los comandantes; se guardan como candidatos.
      sbs.push(n);
      continue;
    }
    if (sec === 'skip') continue;
    add(n, q);
  }
  if (!cmds.length && sbs.length) cmds.push(sbs[0]);
  return {
    cmd: cmds[0] || null,
    cmd2: cmds[1] || null,
    comp,
    sb: sbs.filter((n) => !cmds.includes(n)),
    main: Object.keys(map)
      .filter((n) => !cmds.includes(n) && n !== comp)
      .map((n) => ({ n, q: map[n] })),
  };
}

async function fromUrl(u) {
  let m = u.match(/archidekt\.com\/decks\/(\d+)/);
  if (m) {
    const j = await (await fetch('https://archidekt.com/api/decks/' + m[1] + '/')).json();
    let comp = null;
    const cmds = [],
      main = [];
    j.cards.forEach((c) => {
      const cat = (c.categories || []).join(',').toLowerCase(),
        n = (c.card.oracleCard || c.card).name;
      if (/companion/.test(cat)) {
        comp = n;
        return;
      }
      if (/sideboard|maybeboard/.test(cat)) return;
      if (/commander/.test(cat)) {
        if (cmds.length < 2) cmds.push(n);
        return;
      }
      main.push({ n, q: c.quantity });
    });
    return { cmd: cmds[0] || null, cmd2: cmds[1] || null, comp, main, name: j.name };
  }
  m = u.match(/moxfield\.com\/decks\/([\w-]+)/);
  if (m) {
    const j = await (await fetch('https://api2.moxfield.com/v3/decks/all/' + m[1])).json();
    const b = j.boards || {};
    const cms = Object.values((b.commanders || {}).cards || {}).map((x) => x.card.name);
    return {
      cmd: cms[0] || null,
      cmd2: cms[1] || null,
      comp: ((Object.values((b.companions || {}).cards || {})[0] || {}).card || {}).name || null,
      main: Object.values((b.mainboard || {}).cards || {}).map((c) => ({
        n: c.card.name,
        q: c.quantity,
      })),
      name: j.name,
    };
  }
  throw new Error('URL no reconocida');
}

/* actualiza la base de efectos buscando cada carta en Scryfall (texto Oracle) */
async function fxUpdate(names, force) {
  let n = 0;
  for (const nm of [...new Set(names)]) {
    const d = CACHE[nm];
    if (
      !force &&
      d &&
      d.o &&
      !(/Planeswalker/.test(d.t) && d.ly == null) &&
      !(/Creature/.test(d.t) && d.tg == null)
    )
      continue;
    try {
      const j = await (
        await fetch('https://api.scryfall.com/cards/named?exact=' + encodeURIComponent(nm))
      ).json();
      if (j.name) {
        CACHE[nm] = mk(j, nm);
        delete PAR[nm];
        delete FXDB[nm];
        n++;
      }
    } catch (e) {}
    await sleep(110);
  }
  LS.s('edh_cache2', CACHE);
  saveFx();
  return n;
}

async function fxRefresh() {
  const nm = S.P.flatMap((p) =>
    p.lib.concat(
      p.hand,
      p.bf.map((m) => m.c),
      p.gy,
      p.ex,
      [p.cn]
    )
  );
  toast('Actualizando efectos desde la red…');
  const n = await fxUpdate(nm, true);
  PAR = {};
  nm.forEach(info);
  toast(n + ' cartas actualizadas');
  render(1);
}

function dlFx() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(FXDB, null, 1)], { type: 'application/json' })
  );
  a.download = 'efectos-cartas.json';
  a.click();
}

/* Valor de maná de un coste «{2}{W/U}{X}» (las caras de atrás no traen cmc propio en Scryfall). */
const mcValue = (mc) =>
  (String(mc || '').match(/\{[^}]+\}/g) || []).reduce((a, s) => {
    const k = s.slice(1, -1);
    return a + (/^\d+$/.test(k) ? +k : k === 'X' || k === 'Y' || k === 'Z' ? 0 : 1);
  }, 0);

/* Cartas de doble cara reales: cada cara tiene su propia imagen (se transforman o se elige una al jugarlas).
   Las divididas, de aventura, etc. también traen card_faces pero NO son de doble cara. */
const DFC_LAYOUT = /^(transform|modal_dfc|reversible_card|double_faced_token)$/;

function mk(c, n) {
  const fs = c.card_faces || [],
    f = fs[0] || {},
    dfc = fs.length === 2 && DFC_LAYOUT.test(c.layout || ''),
    u = c.image_uris || f.image_uris || {},
    /* cara de atrás: transform (se gira en el campo), modal_dfc (se elige al jugarla) y Disturb (se lanza desde el cementerio) */
    b = dfc && fs[1];
  return {
    n: c.name || n,
    /* una carta de doble cara se juega, y se lee, por su cara de delante; la de atrás va en bk */
    t: dfc ? f.type_line || c.type_line : c.type_line,
    o: dfc ? f.oracle_text || '' : c.oracle_text || fs.map((x) => x.oracle_text).join('\n'),
    cost: c.cmc,
    mc: dfc ? f.mana_cost || '' : c.mana_cost || f.mana_cost || '',
    ci: c.color_identity || [],
    lg: (c.legalities || {}).commander,
    im: u.normal || '',
    ly: c.loyalty != null ? c.loyalty : f.loyalty,
    pw: c.power != null ? c.power : f.power,
    tg: c.toughness != null ? c.toughness : f.toughness,
    oid: c.oracle_id,
    gc: !!c.game_changer,
    bk: b
      ? {
          n: b.name,
          /* 't' = transform (se gira en el campo) · 'm' = modal_dfc (se elige la cara al jugarla) */
          k: c.layout === 'modal_dfc' ? 'm' : 't',
          t: b.type_line,
          o: b.oracle_text,
          mc: b.mana_cost || '',
          cost: mcValue(b.mana_cost),
          ci: b.color_identity || undefined,
          pw: b.power,
          tg: b.toughness,
          ly: b.loyalty,
          im: (b.image_uris || {}).normal || '',
        }
      : undefined,
    v: 2,
  };
}

const DEMO =
  "Commander\n1 Vito, Thorn of the Dusk Rose\n\nDeck\n1 Blood Artist\n1 Soul Warden\n1 Mulldrifter\n1 Elvish Visionary\n1 Impact Tremors\n1 Guttersnipe\n1 Lightning Bolt\n1 Divination\n1 Sol Ring\n1 Arcane Signet\n1 Swords to Plowshares\n1 Rhystic Study\n1 Zulaport Cutthroat\n1 Falkenrath Noble\n1 Pitiless Plunderer\n1 Syr Konrad, the Grim\n1 Niv-Mizzet, Parun\n1 Ajani's Pridemate\n1 Sanguine Bond";

async function demoData() {
  const r = parseList(DEMO);
  await sfColl(r.main.map((c) => c.n).concat(r.cmd, r.cmd2 || [], ['Plains', 'Swamp']));
  const have = r.main.filter((c) => CACHE[c.n]),
    n = 99 - have.reduce((a, c) => a + c.q, 0);
  have.push({ n: 'Plains', q: Math.ceil(n / 2) }, { n: 'Swamp', q: Math.floor(n / 2) });
  return { id: 0, name: 'Mazo de prueba', cmd: r.cmd, cards: have };
}

async function demoDeck() {
  let d = decks.find((x) => x.name === 'Mazo de prueba');
  if (d) return d;
  d = await demoData();
  d.id = Date.now();
  decks.push(d);
  LS.s('edh_decks', decks);
  return d;
}

async function impUrl() {
  try {
    $('edmsg').textContent = 'Descargando…';
    await load(await fromUrl($('edu').value.trim()));
  } catch (e) {
    $('edmsg').textContent =
      'No se pudo leer la URL (el sitio puede bloquearlo o el mazo es privado). Usa «Exportar → Texto» en la web del mazo y pégalo arriba.';
  }
}

/* ===== BUSCAR POR BRACKET ===== */
/* Slug de EDHREC de un comandante; una pareja usa los dos slugs en orden alfabético. */
const edhrecSlug = (n) =>
  String(n || '')
    .split(' // ')[0]
    .toLowerCase()
    .replace(/['’,]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
const pairSlug = (a, b) => [a, b].filter(Boolean).map(edhrecSlug).sort().join('-');

/* Ruta del mazo promedio de EDHREC, opcionalmente para un bracket (1–5). */
const avgPath = (slug, br) =>
  'average-decks/' + slug + (br && BRACKET_EDHREC[br] ? '/' + BRACKET_EDHREC[br] : '');

/* URL de búsqueda de mazos en Archidekt (formato Commander); br filtra por bracket. */
function archUrl({ cmd, br, size }) {
  return (
    'https://archidekt.com/api/decks/cards/?formats=3&pageSize=' +
    (size || 12) +
    '&orderBy=-viewCount' +
    (br ? '&edhBracket=' + br : '') +
    (cmd ? '&commanders=' + encodeURIComponent('"' + cmd + '"') : '')
  );
}

/* Bracket que Archidekt declara para un mazo (número 1–5) o null. */
const archBracket = (d) => {
  const b = +(d && (d.edhBracket != null ? d.edhBracket : d.bracket));
  return b >= 1 && b <= 5 ? b : null;
};

/* Filtra los resultados de Archidekt por bracket. Si la API no informa el bracket de ningún mazo,
   no se puede filtrar: se devuelven todos y exact=false para avisarlo. */
function archFilter(list, br) {
  if (!br) return { list, exact: true };
  if (!list.some((d) => archBracket(d) != null)) return { list, exact: false };
  return { list: list.filter((d) => archBracket(d) === br), exact: true };
}

async function findGo() {
  const q = $('fq').value.trim();
  $('fres').innerHTML = '<div class="mu">Buscando…</div>';
  try {
    const j = await (
        await fetch(
          'https://api.scryfall.com/cards/search?unique=cards&order=edhrec&q=' +
            encodeURIComponent((q ? q + ' ' : '') + 'is:commander f:commander')
        )
      ).json(),
      d = (j.data || []).slice(0, 48);
    d.forEach((c) => {
      if (!CACHE[c.name]) CACHE[c.name] = mk(c, c.name);
    });
    $('fres').innerHTML = d.length
      ? d.map((c) => ctile(c.name, 'cmdModal', 0, 1)).join('')
      : '<div class="mu">Sin resultados.</div>';
  } catch (e) {
    $('fres').innerHTML = '<div class="wn">No se pudo conectar con Scryfall.</div>';
  }
}

/* Tierras de un mazo de Commander (36 en total, con las básicas del relleno) y tope de tierras NO básicas según los colores:
   antes se cogían las 70 cartas de mayor inclusión y, en 2+ colores, las duales/trilands las llenaban (66+ tierras). */
const DECK_LANDS = 36;
/* índice = nº de colores (0 = incoloro). Referencia real: el mazo promedio de EDHREC de Atraxa (4 colores) trae 36 tierras, 23 no básicas */
const NONBASIC_CAP = [6, 8, 14, 18, 22, 24];
const isBasicLand = (n) => /^(Snow-Covered )?(Plains|Island|Swamp|Mountain|Forest|Wastes)$/.test(n);

/* cardlists = listas de la página del comandante en EDHREC ({tag, cardviews:[{name, inclusion}]}). Devuelve las líneas
   «1 Carta»: cartas que no son tierra hasta completar el mazo menos DECK_LANDS, más las mejores tierras no básicas
   (con tope); las básicas las pone padBasics hasta 100, así que el total queda en DECK_LANDS tierras. */
function avgFallback(cardlists, cmds, colors) {
  const cs = [].concat(cmds).filter(Boolean),
    seen = {},
    nl = [],
    ld = [];
  (cardlists || []).forEach((l) => {
    if (/new|high|top|game/i.test(l.tag || '')) return;
    const land = /land/i.test(l.tag || '');
    (l.cardviews || []).forEach((c) => {
      if (seen[c.name] || cs.includes(c.name) || isBasicLand(c.name)) return;
      seen[c.name] = 1;
      (land ? ld : nl).push([c.name, c.inclusion || c.num_decks || 0]);
    });
  });
  const by = (a, b) => b[1] - a[1],
    nb = NONBASIC_CAP[Math.min(colors | 0, NONBASIC_CAP.length - 1)],
    take = 100 - cs.length - DECK_LANDS;
  return nl
    .sort(by)
    .slice(0, take)
    .concat(ld.sort(by).slice(0, nb))
    .map((x) => '1 ' + x[0])
    .join('\n');
}

function padBasics(cards, cmd) {
  const cs = [].concat(cmd).filter(Boolean),
    B = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' },
    ci = cidOf(cs).filter((x) => B[x]),
    Lb = ci.length ? ci.map((x) => B[x]) : ['Wastes'];
  let n = 100 - cs.length - cards.reduce((a, c) => a + c.q, 0),
    i = 0;
  const add = {};
  while (n-- > 0) {
    const b = Lb[i++ % Lb.length];
    add[b] = (add[b] || 0) + 1;
  }
  Object.keys(add).forEach((b) => cards.push({ n: b, q: add[b] }));
  return cards;
}

async function toBuilder(name, cmd, cards, pad, cmd2) {
  ED = {
    id: 0,
    name,
    cmd,
    cmd2: cmd2 || null,
    bt: typeof FBR === 'number' ? FBR : 0,
    cards: cards.filter((c) => c.n !== cmd && c.n !== cmd2),
  };
  BMODE = 'card';
  const o = $('mres');
  if (o) o.textContent = 'Cargando cartas…';
  try {
    await sfColl(ED.cards.map((c) => c.n).concat(cmd, cmd2 || []));
    if (pad) {
      padBasics(ED.cards, [cmd, cmd2]);
      await sfColl(ED.cards.map((c) => c.n));
    }
  } catch (e) {}
  closeModal();
  go('builder');
  $('edn').value = name;
  $('edt').value = '';
  $('edmsg').textContent = '';
  $('bq').value = '';
  btab(1);
  edRender();
  bsearch();
  toast('Mazo cargado: revísalo y guárdalo ☁');
}

async function getAvg(brArg) {
  /* brArg (1–5) = botón de bracket del menú del comandante; sin él se usa el bracket elegido arriba (0 = general) */
  if (brArg != null) setFBR(brArg);
  const { n, n2, slug } = FIND,
    br = FBR || 0,
    out = $('mres');
  out.textContent =
    'Descargando el mazo promedio de EDHREC' +
    (br ? ' (bracket ' + bracketLabel(br) + ')' : '') +
    '…';
  try {
    const g = async (p) => {
      const r = await fetch('https://json.edhrec.com/pages/' + p + '.json');
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    };
    let lines = null,
      pad = false,
      used = 0;
    // Primero el mazo promedio del bracket pedido; si EDHREC no lo tiene, el general (y se avisa).
    for (const b of br ? [br, 0] : [0]) {
      if (lines) break;
      try {
        const j = await g(avgPath(slug, b)),
          d = j.deck || ((j.container || {}).json_dict || {}).deck;
        if (Array.isArray(d) && d.length) {
          lines = d
            .map((x) =>
              typeof x === 'string'
                ? x
                : (x.quantity || x.qty || 1) + ' ' + (x.name || x.card || '')
            )
            .join('\n');
          used = b;
        }
      } catch (e) {}
    }
    if (!lines) {
      const j = await g('commanders/' + slug),
        ls = ((j.container || {}).json_dict || {}).cardlists || [];
      try {
        await sfColl([n, n2].filter(Boolean));
      } catch (e) {}
      lines = avgFallback(ls, [n, n2], cidOf([n, n2]).length);
      pad = true;
    }
    if (br && used !== br)
      toast(
        'EDHREC no tiene mazo promedio del bracket ' +
          br +
          ': se trajo el general. Mira el analizador.'
      );
    await toBuilder(
      [n, n2].filter(Boolean).join(' + ') + ' · EDHREC',
      n,
      parseList(lines).main,
      pad,
      n2
    );
  } catch (e) {
    out.innerHTML =
      'No se pudo leer EDHREC desde el navegador (' +
      esc(e.message) +
      '). <a href="https://edhrec.com/' +
      avgPath(FIND.slug, FBR || 0) +
      '" target="_blank" rel="noopener">Abre el mazo promedio</a>, copia la lista y pégala en «Importar lista».';
  }
}

const archRow = (d) =>
  '<div class="it" role="button" tabindex="0" onclick="impArch(' +
  d.id +
  ')"><span><b>' +
  esc(d.name) +
  (archBracket(d)
    ? ' <span class="bk b' + archBracket(d) + '">B' + archBracket(d) + '</span>'
    : '') +
  '</b><br><span class="mu">' +
  esc((d.owner && d.owner.username) || '') +
  ' · ' +
  (d.viewCount || 0) +
  ' vistas</span></span><span class="go">Importar →</span></div>';

async function getArch() {
  const out = $('mres'),
    br = FBR || 0;
  out.textContent =
    'Buscando en Archidekt' + (br ? ' (bracket ' + bracketLabel(br) + ')' : '') + '…';
  try {
    const j = await (await fetch(archUrl({ cmd: FIND.n, br, size: br ? 24 : 12 }))).json(),
      f = archFilter(j.results || [], br),
      l = f.list;
    out.innerHTML =
      (br && !f.exact
        ? '<div class="wn">Archidekt no informó el bracket de estos mazos: no se pudo filtrar. Impórtalos y el analizador te dirá el bracket.</div>'
        : '') +
      (l.length
        ? l.map(archRow).join('')
        : br
          ? 'No hay mazos de bracket ' + br + ' para este comandante en Archidekt.'
          : 'No hay mazos públicos para este comandante en Archidekt.');
  } catch (e) {
    out.textContent =
      'No se pudo consultar Archidekt desde el navegador. Prueba con el mazo promedio de EDHREC o pega la URL de un mazo en «Importar lista».';
  }
}

/* Búsqueda directa por bracket, sin elegir comandante antes. */
async function findBracketDecks() {
  const br = FBR || 0;
  if (!br) return toast('Elige un bracket');
  $('fres').innerHTML = '<div class="mu">Buscando mazos de bracket ' + bracketLabel(br) + '…</div>';
  try {
    const j = await (await fetch(archUrl({ br, size: 30 }))).json(),
      f = archFilter(j.results || [], br);
    $('fres').innerHTML =
      (f.exact
        ? ''
        : '<div class="wn">Archidekt no informó el bracket de los mazos: se muestran sin filtrar.</div>') +
      (f.list.length
        ? f.list.map(archRow).join('')
        : '<div class="mu">Sin mazos de ese bracket.</div>');
  } catch (e) {
    $('fres').innerHTML =
      '<div class="wn">No se pudo consultar Archidekt desde el navegador.</div>';
  }
}

async function impArch(id) {
  const say = (t) => ($('mres') ? ($('mres').textContent = t) : toast(t));
  say('Importando…');
  try {
    const r = await fromUrl('https://archidekt.com/decks/' + id);
    await toBuilder(r.name || FIND.n, r.cmd || FIND.n, r.main, false, r.cmd2);
  } catch (e) {
    say('No se pudo importar ese mazo.');
  }
}

const TOKO = {
  Treasure: '{T}, Sacrifice this artifact: Add one mana of any color.',
  Food: '{2}, {T}, Sacrifice this artifact: You gain 3 life.',
  Clue: '{2}, Sacrifice this artifact: Draw a card.',
  Blood: '{1}, {T}, Discard a card, Sacrifice this artifact: Draw a card.',
  Powerstone: '{T}: Add {C}.',
  Gold: 'Sacrifice this artifact: Add one mana of any color.',
  Skeleton: 'Menace',
};

/* Carga db/effects.json (efectos procesados por oracle_id) y db/overrides.json (correcciones a mano).
   Si la página se abre como archivo (file://) el navegador bloquea fetch: no pasa nada, se parsea en vivo. */
async function loadDb() {
  if (location.protocol === 'file:') return;
  for (const [f, set] of [
    [
      'effects',
      (d) => {
        EFFDB = d.cards || {};
      },
    ],
    [
      'overrides',
      (d) => {
        OVR = Object.fromEntries(Object.entries(d).filter(([k]) => k[0] !== '_'));
      },
    ],
  ]) {
    try {
      const r = await fetch('db/' + f + '.json');
      if (r.ok) set(await r.json());
    } catch (e) {}
  }
  PAR = {};
}
