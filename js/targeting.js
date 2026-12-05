/* targeting.js — Elegir objetivos y elecciones del jugador (tutores, X, equipar). */

const tk = (fx) => {
  for (const f of fx || []) {
    const [k, v, ty] = f.split(' ');
    if (k === 'dmgany') return ty;
    if (k === 'dmgtarget' || k === 'mill' || k === 'drawt') return 'player';
    if (k === 'cntt') return 'creature';
    if (k === 'pump') {
      const sc = f.split(' ')[3];
      if (sc === 'target') return 'creature';
      if (sc === 'mytarget') return 'mycreature';
      if (sc === 'opptarget') return 'oppcreature';
    }
    if (k === 'untapt') return ty || 'permanent';
    if (k === 'tapt') return ty || 'permanent';
    if (k === 'untapcnt') return 'Artifact|Creature';
    if (k === 'becopy') return 'Artifact|Creature|Enchantment|Land';
    if (k === 'robot') return 'myartifact';
    if (k === 'duress' || k === 'grasp') return 'player';
    if (/^(destroy|exilet|bouncet|chaos|steal|stealeot)$/.test(k)) return ty || 'permanent';
  }
  return null;
};

/* 0.8.9 · Objetivos que pide un hechizo: [[origen, tipo]]. origen 'f' = efecto fijo; un número = modo elegido (Spree / «elige uno o más»).
   Cada modo con objetivo pide el suyo: «destroy target creature» + «target player draws…» son dos objetivos distintos. */
function tkAll(fx, modes, md) {
  const L = [],
    a = tk(fx);
  if (a) L.push(['f', a]);
  if (modes && Array.isArray(md))
    md.forEach((i) => {
      const o = modes.opts[i],
        k = o && tk(o.fx);
      if (k) L.push([i, k]);
    });
  return L;
}

/* ¿z (del jugador zq) no puede ser objetivo de q (desde la carta src)? Velo, Antimaleficio y Protección: ver keywords.js */
const hexed = (q, z, zq, src) => untargetable(q, z, zq, src);

function tgList(q, kind, src) {
  const L = [];
  S.P.forEach((p, i) => {
    if (!p.dead && /^(any|player)$/.test(kind)) L.push({ t: 'p', q: i });
    p.bf.forEach((z) => {
      const t = info(z.c).t;
      let ok =
        kind === 'any'
          ? isCr(z) || /Planeswalker/.test(t)
          : kind === 'creature'
            ? isCr(z)
            : kind === 'mycreature'
              ? isCr(z) && i === q
              : kind === 'oppcreature'
                ? isCr(z) && i !== q
                : kind === 'myartifact'
                  ? /Artifact/.test(t) && i === q
            : kind === 'permanent'
              ? 1
              : new RegExp(kind, 'i').test(t);
      if (ok && !hexed(q, z, i, src)) L.push({ t: 'b', q: i, id: z.id });
    });
  });
  return kind === 'player' ? L : L.filter((x) => x.t === 'b' || kind === 'any');
}

const validT = (q, kind, tg, src) =>
  tgList(q, kind, src).some((x) => x.t === tg.t && x.q === tg.q && (x.id || 0) === (tg.id || 0));

/* tutores: pausa la pila y deja elegir */
/* Cartas elegibles. Biblioteca: [carta, posición]. Cementerio (ch.z = 'gy' el tuyo, 'gya' el de cualquiera):
   [carta, jugador*1000 + posición]. */
function tutC(ch) {
  const p = S.P[ch.q],
    d = (ch.d || '').toLowerCase(),
    terms = d ? d.split(/ or /) : [''],
    pool = ch.z
      ? (ch.z === 'gy' ? [ch.q] : S.P.map((_, i) => i)).flatMap((pq) =>
          S.P[pq].gy.map((c, i) => [c, pq * 1000 + i])
        )
      : (ch.lq != null ? S.P[ch.lq] : p).lib.map((c, i) => [c, i]);
  return pool.filter(([c]) => {
      const t = (info(c).t || '').toLowerCase();
      if (ch.nm) return c.toLowerCase() === ch.nm.toLowerCase();
      if (ch.mv != null && ((CACHE[c] || {}).cost || 0) > ch.mv) return false;
      return terms.some((tr) => {
        tr = tr.trim();
        if (!tr) return true;
        if (/basic land type/.test(tr))
          return /land/.test(t) && /plains|island|swamp|mountain|forest/.test(t);
        return tr
          .split(' ')
          .filter((w) => !/^(a|an|the|with|card|cards)$/.test(w))
          .every((w) =>
            w === 'permanent'
              ? !/instant|sorcery/.test(t)
              : /^non\w+/.test(w)
                ? !t.includes(w.slice(3))
                : t.includes(w)
          );
      });
    });
}

function chooseTut(q, idx) {
  const ch = S.ch;
  if (!ch || ch.q !== q) return;
  const p = S.P[q];
  if (/^(scry|sac|clone|dun|pick|rev|nm|look|pl2|legend)$/.test(ch.k)) return;
  if (idx >= 0) {
    if (!tutC(ch).some((x) => x[1] === idx)) return;
    const dst = ch.dst[ch.n - ch.left] || 'hand';
    if (ch.z && dst === 'fbk') {
      /* Snapcaster Mage: la carta se queda en el cementerio y gana retrospectiva a su coste de maná hasta fin de turno */
      const c = S.P[Math.floor(idx / 1000)].gy[idx % 1000];
      (p.gp = p.gp || []).push({ tk: S.tk | 0, ty: 'Instant|Sorcery', only: c, ex: 1, src: 'retrospectiva' });
      L(p.n + ': ' + c + ' gana retrospectiva (a su coste de maná) hasta el final del turno');
      ch.left--;
      if (ch.left > 0 && tutC(ch).length) return render();
      S.ch = S.chq && S.chq.length ? S.chq.shift() : null;
      return run();
    }
    const lp = ch.lq != null ? S.P[ch.lq] : p,
      c = ch.z ? S.P[Math.floor(idx / 1000)].gy.splice(idx % 1000, 1)[0] : lp.lib.splice(idx, 1)[0];
    if (ch.z) {
      const nm = putFromGy(q, c, dst);
      if (ch.att && nm) bindAura(q, ch.src, nm);
      if (ch.lm) lose(q, (CACHE[c] || {}).cost | 0, 'reanimar ' + c);
    } else if (dst === 'hand') p.hand.push(c);
    else if (dst === 'gy') toGy(q, c);
    else if (dst === 'top') (ch.top = ch.top || []).push(c);
    else if (dst === 'exp') {
      p.ex.push(c);
      (p.xg = p.xg || []).push(c);
    }
    else {
      const m = addBf(q, c);
      if (dst === 'bft') m.tap = true;
      emit({ type: 'etb', p: q, c, id: m.id });
    }
    if (dst === 'exp')
      L(p.n + ' exilia boca abajo una carta de la biblioteca de ' + S.P[ch.lq != null ? ch.lq : q].n + ' (puede jugarla)');
    else
    L(
      p.n +
        (ch.z ? ' recupera ' : ' busca ') +
        c +
        ' (' +
        {
          hand: 'a la mano',
          bf: 'al campo',
          bft: 'al campo girada',
          top: 'encima de la biblioteca',
          gy: 'al cementerio',
        }[dst] +
        ')'
    );
    ch.left--;
  } else ch.left = 0;
  if (ch.left > 0 && tutC(ch).length) return render();
  if (!ch.z) {
    const lp = ch.lq != null ? S.P[ch.lq] : p;
    shuf(lp.lib);
    if (ch.top) ch.top.forEach((c) => lp.lib.push(c));
    L(p.n + ' baraja su biblioteca');
  }
  S.ch = S.chq && S.chq.length ? S.chq.shift() : null;
  run();
}

let TGCB = null;

let TGL = [];

function pickTarget(q, kind, cb, src, label) {
  const L = tgList(q, kind, src);
  if (!L.length) return toast('No hay objetivos válidos (Velo, Antimaleficio o Protección)');
  TGCB = cb;
  TGL = L;
  modal(
    `<h3>🎯 Elige objetivo${label ? ' · ' + esc(label) : ''}</h3><div class="row">${L.map((x, i) => (x.t === 'p' ? `<button class="pri" onclick="tgDone(${i})">👤 ${esc(S.P[x.q].n)} · ${S.P[x.q].life}</button>` : '')).join('')}</div><div class="zv">${L.map((x, i) => (x.t === 'b' ? `<div>${cd(S.P[x.q].bf.find((z) => z.id === x.id).c, { click: `tgDone(${i})`, label: 'Objetivo: ' + S.P[x.q].bf.find((z) => z.id === x.id).c, st: '--w:84px' })}<div class="mu">${esc(S.P[x.q].n)}</div></div>` : '')).join('')}</div><div class="row"><button onclick="closeModal()">Cancelar</button></div>`
  );
}

/* Pide un objetivo por cada origen de ks (ver tkAll), uno tras otro; al final llama a cb con el primero + `by` = {origen: objetivo} */
function pickTargets(q, ks, src, modes, cb) {
  const by = {},
    next = (n) => {
      if (n >= ks.length) return cb(Object.assign({}, by[ks[0][0]], { by }));
      const [o, k] = ks[n],
        lb = o === 'f' ? 'efecto base' : ((modes.opts[o] || {}).txt || 'modo ' + (o + 1)).slice(0, 60);
      pickTarget(
        q,
        k,
        (t) => {
          by[o] = t;
          next(n + 1);
        },
        src,
        lb
      );
    };
  next(0);
}

function tgDone(i) {
  const t = TGL[i];
  closeModal();
  if (TGCB) TGCB(t.t === 'p' ? { t: 'p', q: t.q } : { t: 'b', q: t.q, id: t.id });
}

function playAt(q, i, x, y, X, pay, from) {
  const gz = GYF.test(from || ''),
    c = (from === 'exp' ? S.P[q].ex : gz ? S.P[q].gy : S.P[q].hand)[i],
    /* con la cara de atrás de una MDFC se juega (o lanza) esa cara, no la de delante */
    bc = from === 'back' ? backOf(c) : null,
    d = c && !/Land/.test(info(bc || c).t) ? info(bc || c) : null,
    /* con Disturb se lanza la cara de atrás: sus objetivos y modos son los suyos */
    sp = d && from === 'dis' && backOf(c) ? info(backOf(c)) : d,
    go = (md) => {
      const ks = sp ? tkAll(sp.spell, sp.spellModes, md) : [],
        k = ks.length > 1 ? null : sp ? tk(fxSel(sp.spell, sp.spellModes, md)) : null,
        fin = (xs, xe) =>
          ks.length > 1
            ? pickTargets(q, ks, c, sp.spellModes, (t) => act('playCard', q, i, x, y, X, t, md, pay, xs, from, xe))
            : k
              ? pickTarget(q, k, (t) => act('playCard', q, i, x, y, X, t, md, pay, xs, from, xe), c)
              : act('playCard', q, i, x, y, X, null, md, pay, xs, from, xe),
        /* coste adicional (sacrificar / descartar): se elige antes de lanzar */
        ac = (xe) =>
          d && d.ac && !S.man ? askAc(q, c, d.ac, i, from, (xs) => fin(xs, xe)) : fin(null, xe);
      /* Escape: se elige qué otras cartas del cementerio se exilian */
      if (from === 'esc' && d && d.kw.es && !S.man)
        pickCost(
          c + ' · Escape: exilia ' + d.kw.es.n + ' carta(s) más del cementerio',
          S.P[q].gy.map((z, k) => [k, z]).filter((z) => z[0] !== i),
          d.kw.es.n,
          ac
        );
      else if (from === 'alt' && d && d.kw.alt && d.kw.alt.exb && !S.man && exbList(q, i).length > 1)
        pickCost(
          c + ' · coste alternativo: exilia una carta negra de tu mano',
          exbList(q, i).map((k) => [k, S.P[q].hand[k]]),
          1,
          ac
        );
      else ac(undefined);
    };
  /* cartas con {X} en el coste: primero el menú de X y de qué maná gastar (vuelve aquí con X y el pago elegido) */
  if (d && !gz && !bc && X == null && !S.man && /\{X\}/.test((CACHE[c] || {}).mc || '')) return askX(q, i, x, y);
  /* «As an additional cost, pay X life» (Toxic Deluge): se elige X (la vida que pagas) antes de lanzar */
  if (d && !gz && !bc && X == null && !S.man && d.kw.xl) return askXl(q, i, x, y, pay, from);
  /* hechizo con modos («Choose one —»…): se eligen al lanzarlo, tantos como permita el texto */
  if (sp && sp.spellModes && /Instant|Sorcery/.test(sp.t)) askModes(c, sp.spellModes, go);
  else go(null);
}

function useClick(q, id, i, xs, X, pay) {
  const m = S.P[q].bf.find((z) => z.id === id);
  if (!m) return;
  const a = abOf(q, m)[i],
    go = (md) => {
      /* 0.8.9.1 · como en los hechizos: cada modo con objetivo pide el suyo (tkAll); con uno solo todo sigue igual */
      const ks = tkAll(fxOf(m.c, a), a.modes, md),
        fin = (t) => act('useAb', q, id, i, null, 0, xs || null, t, md || null, X, pay || null);
      if (ks.length > 1) pickTargets(q, ks, m.c, a.modes, fin);
      else if (ks.length) pickTarget(q, ks[0][1], fin, m.c);
      else fin(null);
    };
  hidePop();
  /* {X} en el coste de la habilidad: primero se elige X y de qué fuentes sale el maná (vuelve aquí con X y el pago) */
  if (/\{X\}/.test(a.cost || '') && X == null && !S.man) return askAbX(q, id, i, xs);
  if (a.modes) askModes(m.c, a.modes, go);
  else go(null);
}


/* Menú de «pagar X vida» como coste adicional del hechizo */
function askXl(q, i, x, y, pay, from) {
  const c = S.P[q].hand[i],
    mx = Math.max(0, S.P[q].life - 1);
  hidePop();
  modal(
    `<h3>☠ ${esc(c)}: ¿cuánta vida pagas (X)?</h3><div class="row"><input id="xlv" type="number" min="0" max="${mx}" value="${Math.min(3, mx)}" style="width:5em"> <span class="mu">tienes ${S.P[q].life} de vida · máx. ${mx}</span></div><div class="row"><button class="pri" onclick="xlGo(${q},${i},${x == null ? 'null' : x},${y == null ? 'null' : y},${from ? "'" + from + "'" : 'null'})">Lanzar</button><button onclick="closeModal()">Cancelar</button></div>`
  );
}

function xlGo(q, i, x, y, from) {
  const v = Math.max(0, Math.min(Math.floor(+(($('xlv') || {}).value) || 0), S.P[q].life - 1));
  closeModal();
  playAt(q, i, x, y, v, null, from || undefined);
}
