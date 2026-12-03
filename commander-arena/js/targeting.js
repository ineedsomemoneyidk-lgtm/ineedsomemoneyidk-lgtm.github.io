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
    if (/^(destroy|exilet|bouncet|chaos)$/.test(k)) return ty || 'permanent';
  }
  return null;
};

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
          ? /Creature|Planeswalker/.test(t)
          : kind === 'creature'
            ? /Creature/.test(t)
            : kind === 'mycreature'
              ? /Creature/.test(t) && i === q
              : kind === 'oppcreature'
                ? /Creature/.test(t) && i !== q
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
      : p.lib.map((c, i) => [c, i]);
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
  if (ch.k === 'scry') return;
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
    const c = ch.z ? S.P[Math.floor(idx / 1000)].gy.splice(idx % 1000, 1)[0] : p.lib.splice(idx, 1)[0];
    if (ch.z) {
      const nm = putFromGy(q, c, dst);
      if (ch.att && nm) bindAura(q, ch.src, nm);
      if (ch.lm) lose(q, (CACHE[c] || {}).cost | 0, 'reanimar ' + c);
    } else if (dst === 'hand') p.hand.push(c);
    else if (dst === 'gy') toGy(q, c);
    else if (dst === 'top') (ch.top = ch.top || []).push(c);
    else {
      const m = addBf(q, c);
      if (dst === 'bft') m.tap = true;
      emit({ type: 'etb', p: q, c, id: m.id });
    }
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
    shuf(p.lib);
    if (ch.top) ch.top.forEach((c) => p.lib.push(c));
    L(p.n + ' baraja su biblioteca');
  }
  S.ch = S.chq && S.chq.length ? S.chq.shift() : null;
  run();
}

let TGCB = null;

let TGL = [];

function pickTarget(q, kind, cb, src) {
  const L = tgList(q, kind, src);
  if (!L.length) return toast('No hay objetivos válidos (Velo, Antimaleficio o Protección)');
  TGCB = cb;
  TGL = L;
  modal(
    `<h3>🎯 Elige objetivo</h3><div class="row">${L.map((x, i) => (x.t === 'p' ? `<button class="pri" onclick="tgDone(${i})">👤 ${esc(S.P[x.q].n)} · ${S.P[x.q].life}</button>` : '')).join('')}</div><div class="zv">${L.map((x, i) => (x.t === 'b' ? `<div>${cd(S.P[x.q].bf.find((z) => z.id === x.id).c, { click: `tgDone(${i})`, label: 'Objetivo: ' + S.P[x.q].bf.find((z) => z.id === x.id).c, st: '--w:84px' })}<div class="mu">${esc(S.P[x.q].n)}</div></div>` : '')).join('')}</div><div class="row"><button onclick="closeModal()">Cancelar</button></div>`
  );
}

function tgDone(i) {
  const t = TGL[i];
  closeModal();
  if (TGCB) TGCB(t.t === 'p' ? { t: 'p', q: t.q } : { t: 'b', q: t.q, id: t.id });
}

function playAt(q, i, x, y, X, pay, from) {
  const gz = GYF.test(from || ''),
    c = (gz ? S.P[q].gy : S.P[q].hand)[i],
    d = c && !/Land/.test(info(c).t) ? info(c) : null,
    /* con Disturb se lanza la cara de atrás: sus objetivos y modos son los suyos */
    sp = d && from === 'dis' && backOf(c) ? info(backOf(c)) : d,
    go = (md) => {
      const k = sp ? tk(fxSel(sp.spell, sp.spellModes, md)) : null,
        fin = (xs, xe) =>
          k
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
      else ac(undefined);
    };
  /* cartas con {X} en el coste: primero el menú de X y de qué maná gastar (vuelve aquí con X y el pago elegido) */
  if (d && !gz && X == null && !S.man && /\{X\}/.test((CACHE[c] || {}).mc || '')) return askX(q, i, x, y);
  /* hechizo con modos («Choose one —»…): se eligen al lanzarlo, tantos como permita el texto */
  if (sp && sp.spellModes && /Instant|Sorcery/.test(sp.t)) askModes(c, sp.spellModes, go);
  else go(null);
}

function useClick(q, id, i, xs, X, pay) {
  const m = S.P[q].bf.find((z) => z.id === id);
  if (!m) return;
  const a = abOf(q, m)[i],
    go = (md) => {
      const k = tk(fxSel(fxOf(m.c, a), a.modes, md)),
        fin = (t) => act('useAb', q, id, i, null, 0, xs || null, t, md || null, X, pay || null);
      if (k) pickTarget(q, k, fin, m.c);
      else fin(null);
    };
  hidePop();
  /* {X} en el coste de la habilidad: primero se elige X y de qué fuentes sale el maná (vuelve aquí con X y el pago) */
  if (/\{X\}/.test(a.cost || '') && X == null && !S.man) return askAbX(q, id, i, xs);
  if (a.modes) askModes(m.c, a.modes, go);
  else go(null);
}

