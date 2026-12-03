/* engine.js — Motor: fases, pila, maná, acciones del juego y arranque de partida. */

let S = null;

let busy = false;
/* >0 mientras se repite o se simula un combo: sin registro ni dibujado (se escribe un solo resumen al final) */
let QUIET = 0;

async function startSandbox(o) {
  o = o || {} /* { mull: empezar con mulligan, man: modo manual }; sin argumentos, como antes */;
  let d = decks.find((x) => x.id === selDeck) || decks[0];
  if (!d) {
    try {
      d = await demoDeck();
      selDeck = d.id;
    } catch (e) {
      return toast('Necesitas un mazo para el sandbox');
    }
  }
  NET = {
    role: 'host',
    code: 'SBX',
    room: {
      code: 'SBX',
      name: 'Sandbox',
      n: 2,
      open: false,
      sbx: 1,
      man: !!o.man,
      mull: !!o.mull,
      seats: [
        { owner: CID, name: prof, deck: d },
        { owner: 'dummy', name: 'Dummy', deck: { cards: [], cmd: null } },
      ],
    },
  };
  await startGame();
}

async function startGame() {
  const r = NET.room;
  if (NET.role !== 'host' || r.seats.length < 2) return;
  toast('Preparando las cartas…');
  try {
    for (const s of r.seats)
      await sfColl(s.deck.cards.map((c) => c.n).concat(cmdsOf(s.deck), s.deck.comp || []));
  } catch (e) {
    toast('Error de red con Scryfall');
    return;
  }
  await fxUpdate(
    r.seats.flatMap((s) => s.deck.cards.map((c) => c.n).concat(cmdsOf(s.deck), s.deck.comp || []))
  );
  r.open = false;
  if (!r.sbx) pubRoom();
  const N = r.seats.length,
    ap = (Math.random() * N) | 0;
  S = {
    phase: 'mull',
    ph: 0,
    pr: null,
    turn: 1,
    ap,
    stack: [],
    log: [],
    over: false,
    N,
    target: (ap + 1) % N,
    auto: true,
    chat: [],
    fl: null,
    P: [],
    man: !!r.man,
    sbx: !!r.sbx,
  };
  r.seats.forEach((s) => {
    const lib = [];
    s.deck.cards.forEach((c) => {
      for (let k = 0; k < c.q; k++) lib.push(c.n);
    });
    shuf(lib);
    S.P.push({
      n: s.name,
      owner: s.owner,
      life: 40,
      lib,
      hand: [],
      bf: [],
      gy: [],
      ex: [],
      cns: cmdsOf(s.deck), // nombres de los comandantes (1 o 2)
      cz: cmdsOf(s.deck), // los que están ahora en la zona de mando
      ct: {}, // veces lanzado cada comandante (impuesto por separado)
      comp: s.deck.comp || null,
      cd: Array.from({ length: N }, () => ({})), // daño de comandante recibido: cd[asiento][comandante]
      dead: false,
      mull: 0,
      kept: false,
      pick: false,
      bot: 0,
      mana: { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 },
    });
  });
  S.P.forEach((p) => {
    for (let k = 0; k < 7 && p.lib.length; k++) p.hand.push(p.lib.pop());
  });
  L('Se sortea quién empieza: ' + S.P[ap].n, 't');
  const CD = {};
  S.P.forEach((p) =>
    p.lib.concat(p.hand, p.cns, [p.comp]).forEach((n) => {
      if (CACHE[n]) CD[n] = CACHE[n];
    })
  );
  if (!r.sbx) send({ t: 'cdata', code: NET.code, CD });
  enterGame();
  if (r.sbx) {
    CACHE['Dummy'] = { n: 'Dummy', t: 'Creature — Dummy', o: '', cost: 0, mc: '', ci: [], im: '' };
    S.P[1].kept = true;
    S.ap = 0;
    S.target = 1;
    addBf(1, 'Dummy');
    if (r.mull) {
      /* el jugador pasa por el mulligan; al mantener, chkStart() arranca la partida */
      render();
    } else {
      S.P[0].kept = true;
      S.phase = 'play';
      S.ph = 0;
      S.nodraw = true;
      enterAuto();
    }
  }
}

function enterGame() {
  const j = S.P.findIndex((p) => p.owner === CID);
  HUD = VIEW = j < 0 ? 0 : j;
  SEL = [];
  CHATN = 0;
  LASTAP = -1;
  LASTPH = '';
  hidePop();
  $('app').classList.add('hide');
  $('game').classList.remove('hide');
  render();
}

/* ===== MOTOR ===== */
function L(m, c) {
  if (QUIET) return;
  S.log.unshift([m, c || '']);
  if (S.log.length > 120) S.log.pop();
}

function alive() {
  return S.P.map((p, i) => i).filter((i) => !S.P[i].dead);
}

function opps(q) {
  return alive().filter((i) => i !== q);
}

function tgt(q) {
  const o = opps(q);
  return o.includes(S.target) ? S.target : o[0];
}

function lose(i, n, why) {
  const p = S.P[i];
  if (p.dead) return;
  p.life -= n;
  L(p.n + ' pierde ' + n + ' vida (' + why + ') → ' + p.life);
  chk();
}

function chk() {
  sba();
  if (S.sbx) return;
  S.P.forEach((p) => {
    if (!p.dead && (p.life <= 0 || p.cd.some((o) => Object.values(o || {}).some((x) => x >= 21)))) {
      p.dead = true;
      L('☠ ' + p.n + ' queda eliminado', 'x');
    }
  });
  const a = alive();
  if (a.length < 2 && !S.over) {
    S.over = true;
    L(a.length ? '🏆 Gana ' + S.P[a[0]].n : 'Empate', 't');
  }
}

function draw(q, silent) {
  const p = S.P[q];
  if (!p.lib.length) {
    if (!S.sbx) {
      p.life = 0;
      chk();
    }
    return;
  }
  p.hand.push(p.lib.pop());
  if (!silent) {
    L(p.n + ' roba una carta');
    emit({ type: 'draw', p: q });
  }
}

function emit(e) {
  if (S.man) return;
  const ty = e.c ? info(e.c).t : '';
  S.P.forEach((p, q) => {
    p.bf.forEach((m) => {
      info(m.c)
        .tr.filter((t) => t.zone !== 'gy')
        .forEach((t) => {
          if (t.on !== e.type) return;
          if (t.self && m.id !== e.id) return;
          if (t.other && m.id === e.id) return;
          if (t.mine && q !== e.p) return;
          if (t.cre && !/Creature/.test(ty)) return;
          if (t.land && !/Land/.test(ty)) return;
          if (t.spell && !new RegExp(t.spell).test(ty)) return;
          if (e.type === 'dies' && !/Creature/.test(ty)) return;
          S.stack.push({ k: 'trig', q, src: m.c, fx: t.fx, modes: t.modes || null, e });
          L('⚡ Trigger: ' + m.c + ' (' + S.P[q].n + ')', 't');
        });
    });
    /* disparadores que funcionan desde el cementerio (Bloodghast, Squee…) */
    [...new Set(p.gy)].forEach((c) =>
      info(c)
        .tr.filter((t) => t.zone === 'gy' && t.on === e.type)
        .forEach((t) => {
          if (t.mine && q !== e.p) return;
          if (t.land && !/Land/.test(ty)) return;
          if (t.cre && !/Creature/.test(ty)) return;
          S.stack.push({ k: 'trig', q, src: c, fx: t.fx, modes: null, e: Object.assign({}, e, { gyc: c }) });
          L('⚡ Trigger desde el cementerio: ' + c + ' (' + p.n + ')', 't');
        })
    );
  });
}

function doFx(q, s, e) {
  const [k, v, ty] = s.split(' '),
    n = v === 'X' ? (e && e.X != null ? e.X : 1) : +v,
    TR = () =>
      e && e.tg && e.tg.t === 'b'
        ? [e.tg.q, S.P[e.tg.q].bf.find((z) => z.id === e.tg.id) || {}]
        : T();
  const T = () => {
    const t = tgt(q);
    if (t == null) return null;
    const ms = S.P[t].bf
      .filter((m) => !/Land/.test(info(m.c).t))
      .sort((a, b) => ((CACHE[b.c] || {}).cost | 0) - ((CACHE[a.c] || {}).cost | 0));
    return ms[0] ? [t, ms[0]] : null;
  };
  if (k === 'draw') for (let i = 0; i < n; i++) draw(q);
  else if (k === 'drawall') alive().forEach((i) => {
    for (let j = 0; j < n; j++) draw(i);
  });
  else if (k === 'discopp' || k === 'disctarget') {
    const ts = k === 'discopp' ? opps(q) : [e && e.tg && e.tg.t === 'p' ? e.tg.q : tgt(q)];
    ts.filter((t) => t != null).forEach((t) => discardN(t, n));
  } else if (k === 'wipe') {
    S.P.forEach((pp, qi) =>
      pp.bf
        .filter((m) => {
          const t = info(m.c).t;
          return v === 'nonland' ? !/Land/.test(t) : new RegExp(v, 'i').test(t);
        })
        .forEach((m) => {
          if (hasKw(qi, m, 'indestructible')) L('💎 ' + m.c + ' es indestructible: sobrevive');
          else leaveBf(qi, m.id, 'gy');
        })
    );
  } else if (k === 'dmgall') {
    S.P.forEach((pp, qi) =>
      pp.bf
        .filter((m) => /Creature/.test(info(m.c).t))
        .forEach((m) => dmgTo(q, { t: 'b', q: qi, id: m.id }, n, e && e.c))
    );
    alive().forEach((i) => lose(i, n, 'daño'));
  } else if (k === 'dmgeach')
    S.P.forEach((pp, qi) =>
      pp.bf
        .filter((m) => /Creature/.test(info(m.c).t))
        .forEach((m) => dmgTo(q, { t: 'b', q: qi, id: m.id }, n, e && e.c))
    );
  else if (k === 'edict')
    opps(q).forEach((i) => {
      const cr = S.P[i].bf
        .filter((m) => /Creature/.test(info(m.c).t))
        .sort((a, b) => ((CACHE[a.c] || {}).cost | 0) - ((CACHE[b.c] || {}).cost | 0))[0];
      if (cr) {
        L(S.P[i].n + ' sacrifica ' + cr.c);
        leaveBf(i, cr.id, 'gy');
      }
    });
  else if (k === 'gain') gain(q, n);
  else if (k === 'dmgopp') opps(q).forEach((i) => lose(i, n, 'daño/pérdida'));
  else if (k === 'dmgtarget') {
    const t = e && e.tg && e.tg.t === 'p' ? e.tg.q : tgt(q);
    if (t != null) lose(t, n, 'objetivo');
  } else if (k === 'dmgany')
    dmgTo(q, (e && e.tg) || (tgt(q) != null ? { t: 'p', q: tgt(q) } : null), n, e && (e.c || e.src));
  else if (k === 'drainAmt') opps(q).forEach((i) => lose(i, e.amt || 0, 'cantidad ganada'));
  else if (k === 'mana') v.split('').forEach((c) => S.P[q].mana[c]++);
  else if (k === 'mill' || k === 'millself') {
    const t = k === 'mill' ? (e && e.tg && e.tg.t === 'p' ? e.tg.q : tgt(q)) : q;
    if (t != null) {
      for (let i = 0; i < n; i++) {
        const c = S.P[t].lib.pop();
        if (c) toGy(t, c);
      }
      L(S.P[t].n + ' muele ' + n);
    }
  } else if (k === 'cnt' || k === 'cntall' || k === 'cntoth') {
    const ms = S.P[q].bf,
      cr = ms.filter((m) => /Creature/.test(info(m.c).t)),
      sel =
        k === 'cntall'
          ? cr
          : k === 'cntoth'
            ? cr.filter((m) => !(e && m.id === e.id))
            : [ms.find((m) => e && m.id === e.id) || cr[cr.length - 1]].filter(Boolean);
    sel.forEach((m) => ctr(m, s.split(' ')[2] || '+1/+1', n));
  } else if (k === 'token') {
    const [, , pt, nm] = s.split(' ');
    for (let i = 0; i < n; i++) addTok(q, nm || 'Token', pt);
  } else if (k === 'counter') {
    for (let i = S.stack.length - 1; i >= 0; i--) {
      const it = S.stack[i];
      if (it.k === 'trig') continue;
      S.stack.splice(i, 1);
      const o = S.P[it.q],
        nm = it.of || it.c;
      L('✖ ' + nm + ' es anulado', 'x');
      if (o.cns.includes(nm)) o.cz.push(nm);
      else if (it.fb) o.ex.push(nm);
      else toGy(it.q, nm);
      break;
    }
  } else if (k === 'destroy' || k === 'exilet' || k === 'bouncet') {
    const r = TR();
    if (r && r[1] && r[1].id) {
      if (k === 'destroy' && hasKw(r[0], r[1], 'indestructible'))
        L('💎 ' + r[1].c + ' es indestructible: no se destruye');
      else leaveBf(r[0], r[1].id, k === 'destroy' ? 'gy' : k === 'exilet' ? 'ex' : 'hand');
    }
  } else if (k === 'chaos') {
    const r = TR();
    if (r && r[1] && r[1].id) {
      const [oq, m] = r,
        o = S.P[oq];
      S.P.forEach((pp) =>
        pp.bf.forEach((x) => {
          if (x.att === m.id) delete x.att;
        })
      );
      o.bf = o.bf.filter((z) => z !== m);
      if (!m.tok) {
        o.lib.push(m.c);
        shuf(o.lib);
      }
      const c = o.lib[o.lib.length - 1];
      L('Chaos Warp: ' + m.c + ' se baraja; se revela ' + (c || 'nada'));
      if (c && !/Instant|Sorcery/.test(info(c).t)) {
        o.lib.pop();
        const nm = addBf(oq, c);
        emit({ type: 'etb', p: oq, c, id: nm.id });
      }
    }
  } else if (k === 'tutor') {
    const o = JSON.parse(decodeURIComponent(v)),
      ch = Object.assign({ q, id: ++uid, left: o.n }, o);
    if (!tutC(ch).length) {
      L(S.P[q].n + ' no encuentra nada que buscar');
      shuf(S.P[q].lib);
    } else if (S.ch) (S.chq = S.chq || []).push(ch);
    else S.ch = ch;
  } else if (k === 'drawt') {
    const t = e && e.tg && e.tg.t === 'p' ? e.tg.q : tgt(q);
    if (t != null) for (let i = 0; i < n; i++) draw(t);
  } else if (k === 'discself') discardN(q, n);
  else if (k === 'cntt') {
    const m =
      (e && e.tg && e.tg.t === 'b' && S.P[e.tg.q].bf.find((z) => z.id === e.tg.id)) ||
      S.P[q].bf.filter((z) => /Creature/.test(info(z.c).t)).pop();
    if (m) ctr(m, s.split(' ')[2] || '+1/+1', n);
  } else if (k === 'untapself') {
    const m = S.P[q].bf.find((z) => e && z.id === e.id);
    if (m) untapM(m);
  } else if (k === 'untapt') {
    const tg = e && e.tg && e.tg.t === 'b' ? e.tg : null,
      m = tg ? S.P[tg.q].bf.find((z) => z.id === tg.id) : untapPick(q, v === 'X' ? ty : ty || v);
    if (m) untapM(m);
  } else if (k === 'untapall')
    S.P[q].bf.filter((z) => z.tap && tyOk(z, v)).forEach(untapM);
  else if (k === 'untapn') {
    let left = n;
    S.P[q].bf
      .filter((z) => z.tap && tyOk(z, ty))
      .slice(0, left)
      .forEach(untapM);
  } else if (k === 'scry' || k === 'surveil') {
    const pl = S.P[q],
      cs = pl.lib.slice(-n).reverse();
    if (!cs.length) return;
    if (pl.owner === 'dummy') return;
    startCh({ k: 'scry', q, id: ++uid, cs, gy: k === 'surveil' });
  } else if (k === 'manaany') {
    const col = pickColor(q);
    S.P[q].mana[col] += n;
    L(S.P[q].n + ' añade ' + n + ' maná ' + col + ' (cualquier color)');
  } else if (k === 'recur' || k === 'recurall') {
    const o = JSON.parse(decodeURIComponent(v));
    if (o.mv === 'X') o.mv = e && e.X != null ? e.X : 0;
    const ch = Object.assign({ q, id: ++uid, left: o.n || 1 }, o);
    ch.n = o.n || 1;
    if (o.att) {
      /* Animate Dead…: «if it's on the battlefield»; el aura (ch.src) se pegará a la criatura elegida */
      ch.src = e && e.id;
      if (!S.P[q].bf.some((z) => z.id === ch.src)) return;
    }
    if (k === 'recurall') {
      const hits = tutC(ch);
      hits
        .slice()
        .sort((a, b) => b[1] - a[1])
        .forEach(([c, key]) => {
          const pq = Math.floor(key / 1000);
          S.P[pq].gy.splice(key % 1000, 1);
          putFromGy(q, c, o.dst[0]);
        });
      L(S.P[q].n + ' devuelve ' + hits.length + ' carta(s) del cementerio');
    } else if (!tutC(ch).length) {
      L(S.P[q].n + ': no hay cartas válidas en el cementerio');
      /* un aura de reanimación sin criatura a la que pegarse va al cementerio */
      if (o.att) leaveBf(q, ch.src, 'gy');
    } else startCh(ch);
  } else if (k === 'selfrecur') {
    const c = e && (e.gyc || e.c),
      pl = S.P[q],
      i = c ? pl.gy.indexOf(c) : -1;
    if (i < 0) return;
    pl.gy.splice(i, 1);
    const m = putFromGy(q, c, v || 'bf');
    if (m && e.ue) m.ue = 1;
  } else if (k === 'sacnesc') {
    /* «sacrifice it unless it escaped» */
    const m = S.P[q].bf.find((z) => e && z.id === e.id);
    if (m && !m.esc) {
      L(m.c + ' se sacrifica: no entró con Escape');
      leaveBf(q, m.id, 'gy');
    }
  } else if (k === 'gyperm') {
    /* permiso hasta el final del turno para jugar/lanzar cartas de tu cementerio */
    const p = S.P[q];
    (p.gp = p.gp || []).push(
      Object.assign({ tk: S.tk | 0, src: (e && (e.src || e.c)) || '' }, JSON.parse(decodeURIComponent(v)))
    );
    L(p.n + ' puede jugar o lanzar cartas de su cementerio este turno');
  } else if (k === 'gyrep') {
    S.P[q].rep = S.tk | 0;
    L('Este turno, las cartas que irían al cementerio de ' + S.P[q].n + ' se exilian');
  } else if (k === 'pump') doPump(q, s, e);
}

/* «gets +P/+T [and gains …] until end of turn». s = 'pump <P> <T> <ámbito> <kw,kw|->' (ver pumpOf en parser.js). */
function doPump(q, s, e) {
  const a = s.split(' '),
    xv = e && e.X != null ? e.X : 0,
    num = (z) => (/X$/.test(z) ? (z[0] === '-' ? -xv : xv) : +z),
    dp = num(a[1]),
    dt = num(a[2]),
    sc = a[3],
    kws = a[4] && a[4] !== '-' ? a[4].split(',').map((w) => w.replace('_', ' ')) : [],
    isCr = (z) => /Creature/.test(info(z.c).t),
    crs = (pq) => S.P[pq].bf.filter(isCr).map((z) => [pq, z]),
    best = (pq) =>
      crs(pq).sort((x, y) => ((CACHE[y[1].c] || {}).cost | 0) - ((CACHE[x[1].c] || {}).cost | 0))[0];
  let tg = [];
  if (sc === 'self') {
    const z = S.P[q].bf.find((y) => e && y.id === e.id);
    if (z) tg = [[q, z]];
  } else if (sc === 'att') {
    const src = S.P[q].bf.find((y) => e && y.id === e.id),
      z = src && src.att && S.P[q].bf.find((y) => y.id === src.att);
    if (z) tg = [[q, z]];
  } else if (sc === 'perm') tg = S.P[q].bf.map((z) => [q, z]);
  else if (sc === 'mine') tg = crs(q);
  else if (sc === 'other') tg = crs(q).filter((x) => !(e && x[1].id === e.id));
  else if (sc === 'myatk') {
    const ids = ((S.cb && S.cb.atk) || []).filter((x) => x.q === q).map((x) => x.id);
    tg = crs(q).filter((x) => ids.includes(x[1].id));
  } else if (sc === 'opp') tg = opps(q).flatMap(crs);
  else if (sc === 'all') tg = S.P.flatMap((_, i) => crs(i));
  else {
    /* objetivo elegido al lanzar; si no hay (disparadores), la mejor criatura tuya si el efecto ayuda, o la rival si perjudica */
    const t = e && e.tg && e.tg.t === 'b' ? e.tg : null;
    if (t) {
      const z = S.P[t.q].bf.find((y) => y.id === t.id);
      if (z) tg = [[t.q, z]];
    } else {
      const r =
        sc === 'mytarget' || (sc === 'target' && dp + dt >= 0)
          ? best(q)
          : opps(q)
              .map(best)
              .filter(Boolean)[0];
      if (r) tg = [r];
    }
  }
  tg.forEach(([pq, z]) => {
    z.tb = [((z.tb || [0, 0])[0] || 0) + dp, ((z.tb || [0, 0])[1] || 0) + dt];
    if (kws.length) z.kg = [...new Set((z.kg || []).concat(kws))];
    L(
      z.c +
        ' gana ' +
        (dp || dt || !kws.length
          ? (dp >= 0 ? '+' : '') + dp + '/' + (dt >= 0 ? '+' : '') + dt + (kws.length ? ' y ' : '')
          : '') +
        kws.map((w) => (KW_INFO[w] ? KW_INFO[w][0] : w)).join(', ') +
        ' hasta el final del turno'
    );
  });
}

/* Una carta va al cementerio de su dueño. Yawgmoth's Will: si «este turno» (p.rep) se exilia en su lugar. */
function toGy(q, c) {
  const p = S.P[q];
  if (p.rep != null && p.rep === (S.tk | 0)) {
    p.ex.push(c);
    L(c + ' se exilia en vez de ir al cementerio');
  } else p.gy.push(c);
}

/* ===== LANZAR / JUGAR DESDE EL CEMENTERIO =====
   Formas de salir del cementerio al jugar una carta (parámetro `from` de playCard):
   'gy' retrospectiva · 'esc' Escape · 'dis' Disturb (cara de atrás) · 'gyp' un permiso (Yawgmoth's Will, Crucible…). */
const GYF = /^(gy|gyp|esc|dis)$/;
const PERMT = ['Artifact', 'Creature', 'Enchantment', 'Land', 'Planeswalker'];

/* cara de atrás de una carta con Disturb (se crea su entrada en CACHE al usarla); null si no hay datos */
function backOf(c) {
  const d = CACHE[c],
    b = d && d.bk;
  if (!b || !b.n) return null;
  if (!CACHE[b.n])
    CACHE[b.n] = {
      n: b.n,
      t: b.t || '',
      o: b.o || '',
      cost: b.cost || 0,
      mc: b.mc || '',
      ci: d.ci || [],
      im: b.im || '',
      pw: b.pw,
      tg: b.tg,
      ly: b.ly,
    };
  return b.n;
}

/* permisos activos de q: los temporales (p.gp, hasta el final del turno) y los de sus permanentes (info(c).gr) */
function gyGrants(q) {
  const p = S.P[q],
    out = (p.gp || []).filter((g) => g.tk === (S.tk | 0));
  p.bf.forEach((m) =>
    (info(m.c).gr || []).forEach((r, i) => out.push(Object.assign({ key: m.id + ':' + i, src: m.c }, r)))
  );
  return out;
}

/* ¿algún permiso deja jugar/lanzar la carta c del cementerio de q? → {g, uk} (uk = ranura que se gasta) o null */
function gyGrant(q, c) {
  const p = S.P[q],
    tk = S.tk | 0,
    t = info(c).t || '',
    land = /Land/.test(t),
    used = p.gu && p.gu.tk === tk ? p.gu.k : {};
  for (const g of gyGrants(q)) {
    if (g.only && g.only !== c) continue;
    if (land) {
      if (!g.land) continue;
    } else {
      if (!g.ty || !new RegExp(g.ty, 'i').test(t)) continue;
      if (g.mv != null && ((CACHE[c] || {}).cost | 0) > g.mv) continue;
    }
    let uk = null;
    if (g.once === 'type') {
      const ty = PERMT.find((x) => t.includes(x) && !used[g.key + ':' + x]);
      if (!ty) continue;
      uk = g.key + ':' + ty;
    } else if (g.once) {
      if (used[g.key]) continue;
      uk = g.key;
    }
    return { g, uk };
  }
  return null;
}

function gyUse(q, gr) {
  if (!gr || !gr.uk) return;
  const p = S.P[q],
    tk = S.tk | 0;
  if (!p.gu || p.gu.tk !== tk) p.gu = { tk, k: {} };
  p.gu.k[gr.uk] = 1;
}

/* ficha copia de una carta con Embalm / Eternalize: zombi (blanco / negro 4/4), sin coste de maná */
function embTok(c, kind) {
  const d = CACHE[c] || {},
    key = c + (kind === 'et' ? ' (ficha eternalizada)' : ' (ficha embalmada)');
  if (!CACHE[key]) {
    const t = d.t || 'Creature';
    CACHE[key] = Object.assign({}, d, {
      n: c,
      mc: '',
      cost: 0,
      t: / — /.test(t) ? t.replace(' — ', ' — Zombie ') : t + ' — Zombie',
      ci: [kind === 'et' ? 'B' : 'W'],
      bk: undefined,
    });
    if (kind === 'et') Object.assign(CACHE[key], { pw: '4', tg: '4', pt: '4/4' });
  }
  return key;
}

const startCh = (ch) => {
  if (S.ch) (S.chq = S.chq || []).push(ch);
  else S.ch = ch;
};

/* una carta sale del cementerio hacia la mano o el campo (bf = entra, bft = entra girada) */
function putFromGy(q, c, dst) {
  const p = S.P[q];
  if (dst === 'hand') {
    p.hand.push(c);
    return null;
  }
  const m = addBf(q, c);
  if (dst === 'bft') m.tap = true;
  emit({ type: 'etb', p: q, c, id: m.id });
  return m;
}

const untapM = (m) => {
  if (!m.tap) return;
  m.tap = false;
  delete m.prod;
  L(m.c + ' se endereza');
};
const tyOk = (z, ty) => !ty || ty === 'permanent' || new RegExp(ty, 'i').test(info(z.c).t || '');
const untapPick = (q, ty) =>
  S.P[q].bf
    .filter((z) => z.tap && tyOk(z, ty))
    .sort((a, b) => ((CACHE[b.c] || {}).cost | 0) - ((CACHE[a.c] || {}).cost | 0))[0];

/* «cualquier color» sin que el jugador elija: el color que más falta en su mano (o de su identidad) */
function pickColor(q) {
  const p = S.P[q],
    ci = cidOf(p.cns),
    cs = ci.length ? ci : ['W', 'U', 'B', 'R', 'G'],
    need = {};
  p.hand.forEach((c) => {
    const o = costObj((CACHE[c] || {}).mc || '', 0, 0);
    for (const k of cs) need[k] = (need[k] || 0) + Math.max(0, (o[k] || 0) - p.mana[k]);
  });
  return cs.slice().sort((a, b) => (need[b] || 0) - (need[a] || 0))[0] || 'C';
}

/* adivinar/inspeccionar: keep = posiciones (de ch.cs, de arriba abajo) que se quedan arriba, en ese orden */
function scryDone(q, keep) {
  const ch = S.ch;
  if (!ch || ch.k !== 'scry' || ch.q !== q) return;
  keep = Array.isArray(keep) ? keep : [];
  if (
    new Set(keep).size !== keep.length ||
    !keep.every((i) => Number.isInteger(i) && i >= 0 && i < ch.cs.length)
  )
    return;
  const p = S.P[q];
  p.lib.length -= ch.cs.length;
  const rest = ch.cs.filter((_, i) => !keep.includes(i));
  if (ch.gy) rest.forEach((c) => toGy(q, c));
  else p.lib.unshift(...rest);
  keep
    .slice()
    .reverse()
    .forEach((i) => p.lib.push(ch.cs[i]));
  L(
    p.n +
      (ch.gy ? ' inspecciona ' : ' adivina ') +
      ch.cs.length +
      ': ' +
      keep.length +
      ' arriba, ' +
      rest.length +
      (ch.gy ? ' al cementerio' : ' al fondo')
  );
  S.ch = S.chq && S.chq.length ? S.chq.shift() : null;
  run();
}

/* Descartar: el jugador elegiría; aquí se descarta la carta más barata (tierras primero si sobran). */
function discardN(t, n) {
  const p = S.P[t];
  for (let i = 0; i < n && p.hand.length; i++) {
    const sc = (c) => (/Land/.test(info(c).t) ? -1 : (CACHE[c] || {}).cost | 0),
      c = p.hand.slice().sort((a, b) => sc(a) - sc(b))[0];
    p.hand.splice(p.hand.indexOf(c), 1);
    toGy(t, c);
    L(p.n + ' descarta ' + c);
  }
}

function gain(q, n) {
  S.P[q].life += n;
  L(S.P[q].n + ' gana ' + n + ' vida → ' + S.P[q].life);
  emit({ type: 'gain', p: q, amt: n });
}

/* Ejecuta los efectos fijos + los de los modos elegidos; un modo que el intérprete no entiende deja su texto en el registro. */
function runFx(it, fx, modes, md) {
  (fx || []).forEach((f) => doFx(it.q, f, it.k === 'trig' ? it.e : it));
  if (!modes || !Array.isArray(md)) return;
  md.forEach((i) => {
    const o = modes.opts[i];
    if (!o) return;
    if (!o.fx.length) L('📜 Modo sin automatizar: ' + o.txt, 'x');
    o.fx.forEach((f) => doFx(it.q, f, it.k === 'trig' ? it.e : it));
  });
}

/* El jugador responde a «elige modo» de un disparador */
function chooseMode(q, md) {
  const it = S.mc;
  if (!it || it.q !== q || !modesOk(it.modes, md)) return;
  S.mc = null;
  it.md = md;
  S.stack.push(it);
  resolveTop(1);
  run();
}

function resolveTop(nr) {
  if (S.pr && !nr) return;
  const it = S.stack.pop();
  if (!it || S.over) {
    if (!nr) render();
    return;
  }
  const p = S.P[it.q];
  if (it.k === 'trig' && it.modes && !it.md) {
    /* disparador con modos: si el texto no deja margen se elige solo; si no, el controlador decide */
    const mo = it.modes;
    if (mo.min === mo.max && mo.max === mo.opts.length) it.md = mo.opts.map((_, i) => i);
    else if (S.P[it.q].owner === 'dummy') it.md = mo.opts.slice(0, mo.min).map((_, i) => i);
    else {
      S.mc = it;
      L('🔀 ' + it.src + ': ' + S.P[it.q].n + ' elige modo', 't');
      if (!nr) render();
      return;
    }
  }
  if (it.k === 'trig') runFx(it, it.fx, it.modes, it.md);
  else if (it.k === 'perm') {
    const m = addBf(it.q, it.c, it.x, it.y, it.X);
    if (it.esc) {
      m.esc = 1;
      escCtr(m);
    }
    if (it.dz) {
      /* Disturb: entra por su cara de atrás; si fuera al cementerio se exilia, y si vuelve a la mano es la carta original */
      m.dz = 1;
      m.of = it.of;
    }
    L(p.n + ': ' + it.c + ' entra al campo' + (it.X ? ' (X=' + it.X + ')' : ''));
    emit({ type: 'etb', p: it.q, c: it.c, id: m.id, X: it.X });
  } else {
    const d = info(it.c);
    const fl = fxSel(d.spell, d.spellModes, it.md);
    L(p.n + ' resuelve ' + it.c + (fl.length ? '' : ' (sin efecto automatizado)'));
    if (!fl.length && !d.spellModes) L('📜 ' + it.c + ': ' + ((CACHE[it.c] || {}).o || ''), 'x');
    runFx(it, d.spell, d.spellModes, it.md);
    if (it.fb) p.ex.push(it.c);
    else toGy(it.q, it.c);
  }
  chk();
  if (!nr) render();
}

function run() {
  if (S.pr || ((S.ch || S.mc) && !busy && (render(), 1)) || !S.auto || busy) {
    render();
    return;
  }
  busy = true;
  let g = 0;
  while (S.stack.length && g++ < 300 && !S.over && !S.ch && !S.mc) resolveTop(1);
  busy = false;
  render();
}

/* ===== ACCIONES (las ejecuta el anfitrión) ===== */
const PH = [
  ['untap', 'Enderezar'],
  ['upkeep', 'Mantenimiento'],
  ['draw', 'Robo'],
  ['main1', 'Principal 1'],
  ['combat', 'Combate'],
  ['main2', 'Principal 2'],
  ['end', 'Final'],
];

const Z0 = () => ({ W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 });

function deny(q, m) {
  S.err = { q, m, id: ++uid };
  L(m, 'x');
  render();
}

function addBf(q, c, x, y, X) {
  const p = S.P[q],
    d = CACHE[c] || {},
    land = /Land/.test(d.t || ''),
    n = p.bf.filter((m) => /Land/.test((CACHE[m.c] || {}).t || '') === land).length,
    o = d.o || '';
  const m = {
    id: ++uid,
    c,
    t: Date.now(),
    tc: p.tn | 0,
    tap:
      land &&
      /enters (the battlefield )?tapped/i.test(o) &&
      !/unless|if you control|may pay/i.test(o),
    x: x != null ? x : (n % 12) * 0.085,
    y: y != null ? y : land ? 0.58 + Math.floor(n / 12) * 0.2 : 0.04 + Math.floor(n / 12) * 0.22,
  };
  const mw = o.match(
    /enters(?: the battlefield)? with (a|an|one|two|three|four|five|x|\d+) ([+\-]\d+\/[+\-]\d+|[a-z]+) counters?/i
  );
  if (mw)
    ctr(
      m,
      mw[2].toLowerCase() === 'loyalty' ? 'loy' : mw[2].toLowerCase(),
      mw[1].toLowerCase() === 'x'
        ? X || 0
        : { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5 }[mw[1].toLowerCase()] || +mw[1]
    );
  if (/Planeswalker/.test(d.t || '')) ctr(m, 'loy', +d.ly || 0);
  p.bf.push(m);
  return m;
}

const ctr = (m, k, d) => {
  m.ct = m.ct || {};
  m.ct[k] = Math.max(0, (m.ct[k] || 0) + d);
};

/* «~ escapes with two +1/+1 counters on it» (Polukranos…): solo si entró con Escape */
function escCtr(m) {
  const r = ((CACHE[m.c] || {}).o || '').match(
    /escapes with (a|an|one|two|three|four|five|six|seven|\d+) ([+\-]\d+\/[+\-]\d+|[a-z]+) counters? on it/i
  );
  if (r)
    ctr(
      m,
      r[2].toLowerCase() === 'loyalty' ? 'loy' : r[2].toLowerCase(),
      NUMW[r[1].toLowerCase()] || +r[1] || 1
    );
}

function addTok(q, nm, pt) {
  const key = nm + ' Token';
  CACHE[key] ||
    (CACHE[key] = {
      n: key,
      t: (pt === '-' ? 'Token Artifact — ' : 'Token Creature — ') + nm,
      o: TOKO[nm] || '',
      cost: 0,
      mc: '',
      ci: [],
      im: '',
      pt,
    });
  const m = addBf(q, key);
  m.tok = 1;
  emit({ type: 'etb', p: q, c: key, id: m.id });
  return m;
}

const hk = (q, m, k) =>
  !!((k === 'haste' && m.ue) || hasKw(q, m, { vig: 'vigilance', def: 'defender' }[k] || k));

/* Bonos a fuerza/resistencia: equipos («Equipped creature gets +1/+1»), auras («Enchanted creature gets -1/-0», como
   Animate Dead) y efectos «hasta el final del turno» (m.tb, ver doFx 'pump'). */
const eqBon = (q, m) => {
  const b = S.P[q].bf
      .filter((e) => e.att === m.id)
      .reduce(
        (a, e) => {
          const r = ((CACHE[e.c] || {}).o || '').match(/(?:Equipped|Enchanted) creature gets ([+-]\d+)\/([+-]\d+)/);
          return r ? [a[0] + +r[1], a[1] + +r[2]] : a;
        },
        [0, 0]
      ),
    t = m.tb || [0, 0];
  return [b[0] + t[0], b[1] + t[1]];
};

/* maná: costes y fuentes */
function costObj(mc, extra, Xv) {
  const o = { g: extra || 0, h: [] };
  'WUBRGC'.split('').forEach((k) => (o[k] = 0));
  (mc.match(/\{[^}]+\}/g) || []).forEach((x) => {
    x = x.slice(1, -1);
    if (x === 'X') {
      o.g += Xv || 0;
      return;
    }
    if (/^\d+$/.test(x)) o.g += +x;
    else if (/^[WUBRGC]$/.test(x)) o[x]++;
    else if (/^[WUBRGC]\/[WUBRGC]$/.test(x)) o.h.push(x.split('/'));
    else if (/^2\//.test(x)) o.g += 2;
  });
  return o;
}
function trySpend(pool, mc, extra, apply, Xv) {
  const w = Object.assign({}, pool),
    o = costObj(mc, extra, Xv);
  for (const k of 'WUBRGC') {
    if (w[k] < o[k]) return false;
    w[k] -= o[k];
  }
  for (const h of o.h) {
    const k = h.find((z) => w[z] > 0);
    if (!k) return false;
    w[k]--;
  }
  let g = o.g;
  if (Object.values(w).reduce((a, b) => a + b, 0) < g) return false;
  if (apply) {
    for (const k of 'CWUBRG') {
      const d = Math.min(w[k], g);
      w[k] -= d;
      g -= d;
    }
    Object.assign(pool, w);
  }
  return true;
}

/* ===== Maná que produce un permanente =====
   mSegs lee cada habilidad «{T}[, coste]: Add …» del texto Oracle y devuelve segmentos:
   · kind 'fixed': alts = [[C,C]] (Sol Ring) o [[W],[U]] («W o U»).
   · kind 'any'  : n manas de cualquier color (colors = los permitidos). one = todos del mismo color
                   («three mana of any one color»); si no, cada uno se elige por separado.
   Cada segmento lleva lo que cuesta producirlo: dmg (daño a ti), life (pagar vida), sac (se sacrifica) y note
   (restricción de gasto, solo informativa). «Whenever ~ becomes tapped, it deals N damage to you» cuenta como dmg. */
const NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* Cuántos permanentes de p encajan con una descripción de tipo/subtipo («creatures», «Swamps», «other Elves», «lands»);
   para «for each X you control» y «where X is the number of X you control». */
function cntBf(p, desc, self) {
  let d = String(desc || '').trim();
  const other = /^(other|another)\s/i.test(d);
  d = d.replace(/^(other|another|untapped|tapped|legendary|nonbasic|basic)\s+/gi, '');
  const w = d
    .replace(/elves$/i, 'elf')
    .replace(/dwarves$/i, 'dwarf')
    .replace(/ies$/i, 'y')
    .replace(/s$/i, '')
    .replace(/[^a-z ]/gi, '');
  if (!w) return 0;
  const re = new RegExp('\\b' + w + '\\b', 'i');
  return ((p && p.bf) || []).filter((z) => (!other || z !== self) && re.test((CACHE[z.c] || {}).t || '')).length;
}

function mSegs(n, p, m) {
  const o = (CACHE[n] || {}).o || '',
    re = /([^\n:]*)\{T\}([^:\n]*): Add ([^\n]*)/g,
    nm = escRe(n),
    sacRe = new RegExp(', Sacrifice (?:this \\w+|~|' + nm + ')(?=,|$)', 'i'),
    trig = new RegExp(
      'Whenever (?:this \\w+|~|' + nm + ') becomes tapped, (?:it|this \\w+|~|' + nm + ') deals (\\d+) damage to you',
      'i'
    ).exec(o),
    out = [];
  let g;
  while ((g = re.exec(o))) {
    const t0 = g[3],
      t = t0.split('.')[0],
      lf = /, Pay (\d+) life/i.exec(g[2]),
      sac = sacRe.test(g[2]),
      left = g[2].replace(sacRe, '').replace(/, Pay \d+ life/i, '').trim();
    /* «{1}, {T}: Add {C}{C}»: el maná antes del {T} es un coste de maná, no una fuente gratis; va por useAb (a.cost) */
    if (/\{[0-9WUBRGCXSP\/]+\}/.test(g[1])) continue;
    if (left) continue /* otro coste que no se puede pagar solo (descartar, quitar contadores…) */;
    /* «Activate only if you control three or more artifacts» (Mox Opal): sin cumplirlo no hay maná */
    const rq = /Activate (?:this ability )?only if you control (a|an|one|two|three|four|five|six|seven) or more ([^.]+?)\./i.exec(
      t0
    );
    if (rq && p && cntBf(p, rq[2], m) < (NUMW[rq[1].toLowerCase()] || 1)) continue;
    /* cantidad variable: «for each creature you control», «where X is the number of lands you control» */
    const fe =
        /for each ([^.,]+?) you control/i.exec(t) || /where X is the number of ([^.,]+?) you control/i.exec(t),
      cnt = fe ? cntBf(p, fe[1], m) : null;
    const dm = /deals (\d+) damage to you/i.exec(t0),
      seg = {
        dmg: dm ? +dm[1] : trig ? +trig[1] : 0,
        life: lf ? +lf[1] : 0,
        sac,
        note: ((/Spend this mana only[^.]*\./i.exec(t0) || [])[0] || '').trim(),
      },
      an = /(\w+) mana (?:of any (one )?(color|type)|in any combination of (colors|[^.]+))/i.exec(t);
    if (an) {
      const ci = cidOf((p || {}).cns);
      let cs;
      if (an[3] === 'type') cs = ['W', 'U', 'B', 'R', 'G', 'C'];
      else if (an[4] && an[4] !== 'colors') cs = (an[4].match(/\{([WUBRGC])\}/g) || []).map((x) => x[1]);
      else if (/commander's color identity/.test(t)) cs = ci.length ? ci : ['C'];
      else cs = ['W', 'U', 'B', 'R', 'G'];
      let k = NUMW[an[1].toLowerCase()] || +an[1] || 1;
      if (cnt != null && (/^x$/i.test(an[1]) || /for each/i.test(t))) k = cnt;
      if (!k) continue /* sin permanentes que contar: no da maná */;
      if (cs.length) out.push(Object.assign(seg, { kind: 'any', n: k, one: !!an[2] && k > 1, colors: cs }));
      continue;
    }
    const alts = t
      .split(/,? or |, /)
      .map((x) => (x.match(/\{([WUBRGC])\}/g) || []).map((z) => z[1]))
      .filter((x) => x.length);
    if (alts.length && cnt != null && /for each/i.test(t)) {
      if (!cnt) continue;
      for (let i = 0; i < alts.length; i++) alts[i] = [].concat(...Array(cnt).fill(alts[i]));
    }
    if (alts.length) out.push(Object.assign(seg, { kind: 'fixed', alts }));
  }
  return out.filter((s, i, z) => z.findIndex((b) => JSON.stringify(b) === JSON.stringify(s)) === i);
}

/* Una alternativa de maná con lo que cuesta (se guarda en m.prod al girar). */
function mAlt(arr, s) {
  const a = arr.slice();
  if (s.dmg) a.dmg = s.dmg;
  if (s.life) a.life = s.life;
  if (s.sac) a.sac = 1;
  return a;
}
const mKey = (a) => a.join('') + '|' + (a.dmg || 0) + '|' + (a.life || 0) + '|' + (a.sac ? 1 : 0);

/* Alternativas de maná de un permanente: [[W],[U]] = "W o U"; [[C,C]] = Sol Ring; [[B,B,B],[R,R,R]…] = Black Lotus.
   Si la carta tiene varias habilidades «{T}: Add …» (p. ej. una tierra de dolor), todas cuentan y al girarla se elige UNA.
   Una alternativa que cueste vida o daño va después de las gratuitas. */
function mOpts(n, p, m) {
  const out = [],
    pay = [];
  mSegs(n, p, m).forEach((s) => {
    /* para el autopago, «cualquier combinación» se aproxima con un solo color; el menú permite combinarlos */
    const alts = s.kind === 'any' ? s.colors.map((c) => Array(s.n).fill(c)) : s.alts;
    alts.forEach((a) => (s.dmg || s.life ? pay : out).push(mAlt(a, s)));
  });
  const all = out.concat(pay).filter((a, i, z) => z.findIndex((b) => mKey(b) === mKey(a)) === i);
  if (all.length) return all;
  const g = m && p ? gMana(p, m) : null;
  return g ? [g] : null;
}
function mOf(n, p, m) {
  const a = mOpts(n, p, m);
  return a ? a[0] : null;
}

/* ¿Hay que preguntar qué maná produce? Solo si el texto dice «cualquier color» y hay más de un color posible.
   Devuelve los segmentos (el índice de cada uno es el que se manda a tap) o null. */
function mChoice(n, p, m) {
  const sg = mSegs(n, p, m);
  return sg.some((s) => s.kind === 'any' && s.colors.length > 1) ? sg : null;
}

/* Valida lo que se pidió girar: col = letras («WWU»); si se da si, solo se mira ese segmento. */
function mPick(n, p, m, col, si) {
  const sg = mSegs(n, p, m),
    al = mOpts(n, p, m) || [];
  col = String(col || '').toUpperCase();
  for (const [i, s] of sg.entries()) {
    if (si != null && i !== +si) continue;
    if (s.kind === 'fixed') {
      const a = s.alts.find((x) => x.join('') === col);
      if (a) return mAlt(a, s);
    } else if (
      s.n === col.length &&
      [...col].every((c) => s.colors.includes(c)) &&
      (!s.one || new Set(col).size === 1)
    )
      return mAlt([...col], s);
  }
  /* compatibilidad: una sola letra = «girar por este maná» (primera alternativa que empieza por ella) */
  return si == null && col.length === 1 ? al.find((a) => a[0] === col) || null : null;
}

/* Trazyn & co.: «has all activated abilities of all artifact cards in your graveyard» → los nombres de esas cartas */
const grantSrcs = (p, m) => {
  const r = /has all activated abilities of all (\w+) cards in your graveyard/i.exec((CACHE[m.c] || {}).o || '');
  return r ? [...new Set(p.gy.filter((c) => new RegExp(r[1], 'i').test(info(c).t)))] : [];
};
/* sus habilidades (sin equipar ni lealtad); cada una lleva gsrc = la carta del cementerio de la que viene */
const grantOf = (p, m) => {
  const g = grantSrcs(p, m);
  if (!(CACHE[m.c] || {}).o || !/has all activated abilities/i.test(CACHE[m.c].o)) return null;
  return p.gy
    .filter((c) => g.includes(c))
    .flatMap((c) =>
      (info(c).ab || []).filter((a) => a.k !== 'equip' && a.k !== 'pw').map((a) => Object.assign({}, a, { gsrc: c }))
    );
};

const abOf = (q, m) => (info(m.c).ab || []).concat(grantOf(S.P[q], m) || []);

/* Todo lo que puede hacer una permanente al girarla ({T}), propio o heredado del cementerio (Trazyn):
   · segs: segmentos de maná (con src = carta del cementerio de la que viene, o null, y si = su índice en mSegs de esa carta)
   · abs : habilidades que cuestan {T} y no son de maná ({a, i = índice en abOf, src}) */
function tapEffects(q, m) {
  const p = S.P[q],
    segs = [],
    abs = [],
    seen = new Set();
  mSegs(m.c, p, m).forEach((s, si) => segs.push(Object.assign({}, s, { src: null, si })));
  grantSrcs(p, m).forEach((c) => mSegs(c, p, m).forEach((s, si) => segs.push(Object.assign({}, s, { src: c, si }))));
  abOf(q, m).forEach((a, i) => {
    /* «{1}, {T}: Add …» (maná con coste de maná) también es una habilidad con {T} que se paga con useAb */
    if (
      !(a.k === 'act' || (a.k === 'mana' && a.cost && !a.uq && !a.xc)) ||
      !a.tap ||
      a.gy ||
      a.sorc ||
      !(fxOf(m.c, a).length || a.modes)
    )
      return;
    const key = (a.gsrc || '') + '|' + a.txt;
    if (a.gsrc && seen.has(key)) return;
    seen.add(key);
    abs.push({ a, i, src: a.gsrc || null });
  });
  return { segs, abs };
}

/* Lo que puede hacer una permanente GIRADA al pulsar T para volver a enderezarse:
   · habilidades con {Q} (símbolo de enderezar como coste, p. ej. Pili-Pala)
   · habilidades que enderezan a la propia carta sin girar nada («{1}: Untap ~»: Staff of Domination, Grim Monolith…).
     Con Trazyn, «Untap ~» de una carta del cementerio endereza a Trazyn (regla de nombres de Trazyn).
   Propias o heredadas del cementerio (Trazyn). Misma forma que tapEffects().abs: {a, i = índice en abOf, src}. */
const selfUntapAb = (m, a) =>
  a.k === 'act' && !a.uq && !a.tap && !a.xc && fxOf(m.c, a).some((f) => /^untapself\b/.test(f));
function untapEffects(q, m) {
  const abs = [],
    seen = new Set();
  if (!m || !m.tap) return abs;
  abOf(q, m).forEach((a, i) => {
    if (!(a.uq || selfUntapAb(m, a)) || a.tap || a.gy || a.sorc || a.k === 'equip' || a.k === 'pw') return;
    if (!(a.k === 'mana' || fxOf(m.c, a).length || a.modes)) return;
    const key = (a.gsrc || '') + '|' + a.txt;
    if (a.gsrc && seen.has(key)) return;
    seen.add(key);
    abs.push({ a, i, src: a.gsrc || null });
  });
  return abs;
}

function gMana(p, m) {
  const g = grantOf(p, m);
  if (!g) return null;
  for (const a of g)
    if (a.k === 'mana' && a.tap) {
      const mm = (a.fx.find((f) => /^mana /.test(f)) || '').split(' ')[1];
      if (mm) return mm.split('');
    }
  return null;
}

/* Fuentes «convertidoras» («{1}, {T}: Add {C}{C}»): se pagan con maná y dan más del que cuestan. Alternativas con alt.cc = coste.
   Solo para el autopago: al girar a mano se activan con useAb. */
const mvOf = (c) => {
  const o = costObj(c || '', 0, 0);
  return o.g + o.h.length + 'WUBRGC'.split('').reduce((t, k) => t + o[k], 0);
};
function convOpts(p, m) {
  const out = [];
  [...(info(m.c).ab || [])].forEach((a) => {
    if (a.k !== 'mana' || !a.tap || !a.cost || a.uq || a.xc || a.rm || /\bX\b/.test(a.cost)) return;
    const fx = (a.fx || []).find((f) => /^mana(any)? /.test(f)) || '',
      [kd, v] = fx.split(' ');
    let alts = [];
    if (kd === 'mana' && v) alts = [v.split('')];
    else if (kd === 'manaany' && +v) alts = 'WUBRG'.split('').map((c) => Array(+v).fill(c));
    alts
      .filter((al) => al.length > mvOf(a.cost) && (!a.life || p.life > a.life))
      .forEach((al) => {
        const z = al.slice();
        z.cc = a.cost;
        if (a.life) z.life = a.life;
        if (a.sac) z.sac = 1;
        out.push(z);
      });
  });
  return out;
}
const convSrcs = (p) =>
  p.bf
    .filter((m) => !m.tap && (!S || !sick(S.P.indexOf(p), m)))
    .map((m) => [m, convOpts(p, m)])
    .filter((x) => x[1].length);

const srcs = (p) =>
  p.bf
    .filter((m) => !m.tap)
    .map((m) => [m, (mOpts(m.c, p, m) || []).filter((a) => !a.life || p.life >= a.life)])
    .filter((x) => x[1].length);

const costOf = (q, c) => [
  (CACHE[c] || {}).mc || '',
  S.P[q].cns.includes(c) ? 2 * (S.P[q].ct[c] || 0) : 0,
];

/* Plan de giros: qué fuentes girar (y qué color) para pagar un coste. Prefiere fuentes con menos opciones. */
function planTaps(p, mc, x, X) {
  const w = Object.assign({}, p.mana),
    plan = [],
    used = new Set(),
    sacOnly = (x) => (x[1].every((a) => a.sac) ? 1 : 0),
    L0 = srcs(p).sort((a, b) => sacOnly(a) - sacOnly(b) || a[1].length - b[1].length),
    L1 = convSrcs(p),
    o = costObj(mc, x, X);
  const tapFor = (pred) => {
    for (const s of L0) {
      if (used.has(s)) continue;
      const alt = s[1].find(pred);
      if (alt) {
        used.add(s);
        plan.push([s[0], alt]);
        alt.forEach((c) => w[c]++);
        return true;
      }
    }
    /* sin fuentes gratis: una convertidora cuyo coste se pueda pagar con el maná ya planificado */
    for (const s of L1) {
      if (used.has(s)) continue;
      const alt = s[1].find((a) => pred(a) && trySpend(w, a.cc, 0, 0));
      if (alt) {
        used.add(s);
        trySpend(w, alt.cc, 0, 1);
        plan.push([s[0], alt]);
        alt.forEach((c) => w[c]++);
        return true;
      }
    }
    return false;
  };
  for (const k of 'WUBRGC') {
    let need = o[k] - w[k];
    while (need > 0) {
      if (!tapFor((a) => a.includes(k))) return null;
      need = o[k] - w[k];
    }
  }
  for (const h of o.h)
    if (!h.some((k) => w[k] > 0) && !tapFor((a) => a.some((c) => h.includes(c)))) return null;
  while (!trySpend(w, mc, x, 0, X)) if (!tapFor(() => true)) return null;
  return plan;
}
const canPay = (q, mc, x, X) => !!planTaps(S.P[q], mc, x, X);

function maxX(q, mc, ex, src) {
  const p = S.P[q];
  let X = 0;
  while (X < 30 && (src ? planTaps(p, mc, ex, X + 1) : trySpend(p.mana, mc, ex, 0, X + 1))) X++;
  return X;
}

function canCast(q, c) {
  const [mc, x] = costOf(q, c);
  return canPay(q, mc, x);
}

function pickAlt(p, al) {
  if (al.length < 2) return al[0];
  const need = {};
  p.hand.forEach((c) => {
    const o = costObj((CACHE[c] || {}).mc || '', 0, 0);
    for (const k of 'WUBRG') need[k] = (need[k] || 0) + Math.max(0, o[k] - p.mana[k]);
  });
  let best = al[0],
    bs = -1;
  for (const a of al) {
    const sc = a.reduce((t, k) => t + (need[k] || 0), 0);
    if (sc > bs) {
      bs = sc;
      best = a;
    }
  }
  return best;
}
function tapSrc(q, m, alt) {
  const p = S.P[q];
  m.tap = true;
  m.tt = Date.now();
  /* convertidora: paga su coste de maná del banco y no se puede deshacer devolviendo el maná (prod) */
  if (alt.cc) {
    trySpend(p.mana, alt.cc, 0, 1);
    L(p.n + ' paga ' + alt.cc + ' para activar ' + m.c);
  } else m.prod = alt;
  alt.forEach((k) => p.mana[k]++);
  if (alt.dmg) lose(q, alt.dmg, 'daño de ' + m.c);
  if (alt.life) lose(q, alt.life, 'coste de ' + m.c);
  if (alt.sac) leaveBf(q, m.id, 'gy');
}
function autoPayMc(q, mc, x, X) {
  const p = S.P[q],
    plan = planTaps(p, mc, x, X);
  if (!plan) return false;
  plan.forEach(([m, alt]) => tapSrc(q, m, alt));
  return trySpend(p.mana, mc, x, 1, X);
}

function autoPay(q, c) {
  const [mc, x] = costOf(q, c);
  return autoPayMc(q, mc, x);
}

const opts = (q) =>
  S.P[q].hand
    .map((c, i) => [c, i])
    .filter((x) => !/Land/.test(info(x[0]).t) && info(x[0]).kw.fast && !info(x[0]).ac && canCast(q, x[0]));

const modeTxt = (mo) =>
  mo.min === mo.max
    ? (mo.max === 1 ? 'exactamente 1 modo' : 'exactamente ' + mo.max + ' modos')
    : 'de ' + mo.min + ' a ' + mo.max + ' modos';

const fxOf = (n, a) => (a.fx.length ? a.fx : (FXUSR[n] || {}).act || []);

const sick = (q, m) =>
  /Creature/.test(info(m.c).t) && m.tc === (S.P[q].tn | 0) && !hk(q, m, 'haste');

const absOf = (q) => {
  const p = S.P[q];
  return p.bf
    .flatMap((m) => abOf(q, m).map((a, idx) => ({ m, idx, a })))
    .filter(
      (x) =>
        x.a.k === 'act' &&
        !x.a.gy &&
        !x.a.sorc &&
        (fxOf(x.m.c, x.a).length || x.a.modes) &&
        (!x.a.tap || (!x.m.tap && !sick(q, x.m))) &&
        (!x.a.uq || (x.m.tap && !sick(q, x.m))) &&
        (!x.a.life || p.life > x.a.life) &&
        !x.a.xc &&
        (!x.a.rm || ((x.m.ct || {})[x.a.rm.ty] || 0) >= x.a.rm.n) &&
        canPay(q, x.a.cost, 0)
    );
};

/* ¿Hay algo que valga la pena hacer en mantenimiento o robo? Instantáneos o efectos rápidos que se puedan pagar.
   Las habilidades que sacrifican su propia fuente (tierras de búsqueda, Mind Stone…) se juegan en la fase principal:
   si contaran, quien tenga una en mesa nunca vería saltarse estas fases. */
const canAct = (q) => opts(q).length > 0 || absOf(q).some((x) => !x.a.sac);

function okHand(c) {
  const d = info(c),
    mine =
      HUD === S.ap && S.phase === 'play' && (S.ph === 3 || S.ph === 5) && !S.stack.length && !S.pr;
  if (/Land/.test(d.t)) return mine && !S.P[HUD].land;
  if (!d.kw.fast && !mine) return false;
  const [mc, x] = costOf(HUD, c);
  return trySpend(S.P[HUD].mana, mc, x);
}

function useAb(q, id, idx, tid, auto, xs, tg, md, X, pay) {
  const p = S.P[q],
    m = p.bf.find((x) => x.id === id);
  if (!m || S.phase !== 'play' || S.over || S.man) return;
  const d = info(m.c),
    a = abOf(q, m)[idx];
  if (S.pr && !auto && !(a && a.k === 'mana' && (a.xc || a.uq || a.cost)))
    return deny(q, 'Hay una cadena abierta: responde en el menú');
  /* las habilidades de maná con coste (sacrificar, {Q}…) sí se activan aquí; las de {T} van por tap() */
  if (!a || (a.k === 'mana' && !a.xc && !a.uq && !a.cost)) return;
  const mine = q === S.ap && (S.ph === 3 || S.ph === 5) && !S.stack.length;
  if (a.k === 'pw') {
    if (!mine)
      return deny(q, 'Los planeswalkers se activan en tu fase principal con la pila vacía');
    if (m.pwt === (p.tn | 0))
      return deny(q, m.c + ': ya activaste una habilidad de lealtad este turno');
    if (((m.ct || {}).loy || 0) + a.d < 0) return deny(q, 'Lealtad insuficiente');
    ctr(m, 'loy', a.d);
    m.pwt = p.tn | 0;
    L(p.n + ' activa ' + m.c + ' (' + (a.d > 0 ? '+' : '') + a.d + ')');
    const fx = fxOf(m.c, a);
    if (!fx.length && !a.modes) L('📜 ' + m.c + ' (lealtad): ' + a.txt, 'x');
    S.stack.push({ k: 'trig', q, src: m.c, fx, modes: a.modes || null, md, e: { id: m.id, tg } });
    if (!m.ct.loy) leaveBf(q, id, 'gy');
    return startPr(q);
  }
  if ((a.k === 'equip' || a.sorc) && !mine)
    return deny(q, 'Esta habilidad solo se activa en tu fase principal con la pila vacía');
  if (a.tap) {
    if (m.tap) return deny(q, m.c + ' está girada: no puede pagar {T}');
    if (sick(q, m)) return deny(q, m.c + ' tiene mal de invocación');
  }
  if (a.uq) {
    if (!m.tap) return deny(q, m.c + ' ya está enderezada: no puede pagar {Q}');
    if (sick(q, m)) return deny(q, m.c + ' tiene mal de invocación');
  }
  let tm = null;
  if (a.k === 'equip') {
    tm = p.bf.find((x) => x.id === tid);
    if (
      !tm ||
      tm.id === id ||
      !/Creature/.test(info(tm.c).t) ||
      (a.leg && !/Legendary/.test(info(tm.c).t))
    )
      return deny(q, 'Elige una criatura válida que controles');
  }
  if (a.life && p.life <= a.life) return deny(q, 'No tienes vida suficiente');
  if (a.modes && !modesOk(a.modes, md)) {
    if (auto) md = a.modes.opts.slice(0, a.modes.min).map((_, i) => i);
    else return deny(q, m.c + ': elige ' + modeTxt(a.modes));
  }
  {
    const tk1 = tk(fxSel(fxOf(m.c, a), a.modes, md));
    if (tg && tk1 && !validT(q, tk1, tg, m.c)) return deny(q, 'Objetivo inválido (Velo, Antimaleficio o Protección)');
  }
  const xc = a.xc;
  if (xc) {
    xs = xs || [];
    if (
      auto ||
      xs.length !== xcN(xc) ||
      new Set(xs).size !== xs.length ||
      (xc.k === 'sac'
        ? !xs.every((i) => xcSacOk(xc, p.bf.find((y) => y.id === i), id))
        : xc.k === 'rmc'
          ? !xs.every((i) => xcRmOk(xc, p.bf.find((y) => y.id === i), id))
          : !xs.every((i) => (xc.k === 'exgy' ? p.gy : p.hand)[i] != null))
    )
      return deny(
        q,
        xc.k === 'rmc'
          ? m.c + ': elige de qué permanente quitar ' + xc.n + ' contador(es) ' + (xc.ty === '*' ? '' : xc.ty)
          : 'Elige qué pagar como coste de ' + m.c
      );
  }
  if (a.rm && ((m.ct || {})[a.rm.ty] || 0) < a.rm.n)
    return deny(q, m.c + ': faltan contadores ' + a.rm.ty);
  const wd = wardTax(q, tg),
    acost = (a.cost || '') + wd.mana,
    /* {X} en el coste de la habilidad: todas las X valen lo mismo (se elige en el menú de X; en cadena, el máximo posible) */
    hasX = /\{X\}/.test(a.cost || '');
  if (wd.life && p.life <= wd.life) return deny(q, 'No tienes vida para pagar el Resguardo de ' + wd.src);
  if (hasX && X == null && !auto) return deny(q, m.c + ': elige el valor de X');
  if (hasX && X != null && !(Number.isInteger(X) && X >= 0 && X <= 30)) return deny(q, m.c + ': X inválida');
  /* la propia carta ya cuenta como girada: el autopago no puede usarla para pagarse a sí misma */
  const hold = a.tap && !m.tap;
  if (hold) m.tap = true;
  if (hasX && X == null) {
    X = 0;
    while (X < 30 && canPay(q, acost, 0, X + 1)) X++;
  }
  const Xv = hasX ? X : undefined;
  let paid = false,
    badPay = false;
  if (pay && pay.length) {
    const plan = payPlan(q, pay, acost, 0, Xv);
    if (plan) {
      plan.forEach(([sm, alt]) => tapSrc(q, sm, alt));
      paid = trySpend(p.mana, acost, 0, 1, Xv);
    } else badPay = true;
  } else paid = auto || p.at ? canPay(q, acost, 0, Xv) && autoPayMc(q, acost, 0, Xv) : trySpend(p.mana, acost, 0, 1, Xv);
  if (hold) m.tap = false;
  if (badPay) return deny(q, m.c + ': el maná elegido no alcanza o no es válido');
  if (!paid) return deny(q, 'Maná insuficiente: ' + (acost || '0') + (hasX ? ' con X=' + X : '') + ' (gira tierras con T)');
  wardLog(p, wd);
  if (a.tap) {
    m.tap = true;
    m.tt = Date.now();
  }
  if (a.uq) {
    m.tap = false;
    delete m.prod;
  }
  if (a.life) lose(q, a.life, 'coste de ' + m.c);
  if (a.rm) ctr(m, a.rm.ty, -a.rm.n);
  if (xc) {
    [...xs]
      .sort((x, y) => y - x)
      .forEach((i) => {
        if (xc.k === 'sac') leaveBf(q, i, 'gy');
        else if (xc.k === 'rmc') {
          const z = p.bf.find((y) => y.id === i),
            kk = z && xcRmKey(xc, z);
          if (kk) {
            ctr(z, kk, -xc.n);
            L(p.n + ' quita ' + xc.n + ' contador(es) ' + kk + ' de ' + z.c + ' (coste de ' + m.c + ')');
          }
        } else if (xc.k === 'exgy') p.ex.push(p.gy.splice(i, 1)[0]);
        else if (xc.k === 'exh') p.ex.push(p.hand.splice(i, 1)[0]);
        else toGy(q, p.hand.splice(i, 1)[0]);
      });
    if (xc.k === 'rmc') chk();
  }
  if (a.k === 'equip') {
    m.att = tm.id;
    m.x = Math.min(1, tm.x + 0.025);
    m.y = Math.min(1, tm.y + 0.05);
    L(p.n + ' equipa ' + m.c + ' a ' + tm.c);
    return run();
  }
  L(p.n + ' activa ' + m.c + (hasX ? ' (X=' + X + ')' : '') + ': ' + a.txt.slice(0, 60));
  if (a.sac) leaveBf(q, id, 'gy');
  const fx = fxOf(m.c, a);
  if (!fx.length && !a.modes) L('📜 ' + m.c + ': ' + a.txt, 'x');
  const it = { k: 'trig', q, src: m.c, fx, modes: a.modes || null, md, e: Object.assign({ id: m.id, tg }, hasX ? { X } : {}) };
  /* una habilidad de maná no usa la pila: el maná entra a la reserva al instante */
  if (a.k === 'mana') {
    runFx(it, fx, null, null);
    chk();
    return run();
  }
  S.stack.push(it);
  startPr(q);
}

function chainAb(q, id, idx, X, pay, tg) {
  const pr = S.pr;
  if (!pr || pr.wait !== q || !absOf(q).some((x) => x.m.id === id && x.idx === idx)) return;
  useAb(q, id, idx, null, 1, null, tg || null, null, X, pay);
}

/* cadena / reacción */
function startPr(q) {
  S.pr = { last: q, asked: [], wait: null, id: 0 };
  nextAsk();
}

function nextAsk() {
  const pr = S.pr;
  if (!pr) return;
  const o = alive(),
    st = Math.max(0, o.indexOf(pr.last)),
    ord = o.slice(st).concat(o.slice(0, st));
  for (const q of ord) {
    if (pr.asked.includes(q)) continue;
    if (opts(q).length || absOf(q).length) {
      pr.wait = q;
      pr.id = ++uid;
      render();
      return;
    }
    pr.asked.push(q);
  }
  S.pr = null;
  run();
}

function chainPass(q) {
  if (!S.pr || S.pr.wait !== q) return;
  S.pr.asked.push(q);
  S.pr.wait = null;
  nextAsk();
}

function chainCast(q, i) {
  const pr = S.pr;
  if (!pr || pr.wait !== q) return;
  const p = S.P[q],
    c = p.hand[i];
  if (!c || !opts(q).some((x) => x[1] === i)) return;
  autoPay(q, c);
  p.hand.splice(i, 1);
  L(p.n + (q === pr.last ? ' encadena ' : ' reacciona con ') + c);
  S.fl = { c, id: ++uid };
  S.stack.push({ k: /Instant|Sorcery/.test(info(c).t) ? 'spell' : 'perm', q, c });
  emit({ type: 'cast', p: q, c });
  startPr(q);
}

/* acciones de juego */
/* Pago elegido por el jugador: pay = [[idPermanente, 'WU'], …]. Devuelve [[permanente, alternativa], …] si es válido
   y alcanza (junto con el maná flotante) para el coste; si no, null. No gira nada. */
function payPlan(q, pay, mc, ex, X) {
  const p = S.P[q],
    w = Object.assign({}, p.mana),
    plan = [],
    seen = new Set();
  if (!Array.isArray(pay)) return null;
  for (const e of pay) {
    const m = Array.isArray(e) && p.bf.find((z) => z.id === e[0]);
    if (!m || m.tap || seen.has(m.id)) return null;
    seen.add(m.id);
    const alt = mPick(m.c, p, m, e[1]);
    if (!alt || (alt.life && p.life <= alt.life)) return null;
    alt.forEach((k) => w[k]++);
    plan.push([m, alt]);
  }
  return trySpend(w, mc, ex, 0, X) ? plan : null;
}

/* from: undefined = de la mano · 'gy' retrospectiva · 'esc' Escape (xe = posiciones de las otras cartas del cementerio que
   se exilian) · 'dis' Disturb (se lanza la cara de atrás) · 'gyp' un permiso para lanzar/jugar desde el cementerio. */
function playCard(q, i, x, y, X0, tg, md, pay, xs, from, xe) {
  if (S.phase !== 'play' || S.over) return;
  const p = S.P[q],
    gz = GYF.test(from || ''),
    zone = gz ? p.gy : p.hand,
    c = zone[i];
  if (!c) return;
  if (S.pr) return deny(q, 'Hay una cadena abierta: responde en el menú');
  const d = info(c),
    mine = q === S.ap && (S.ph === 3 || S.ph === 5) && !S.stack.length;
  if (from === 'gy' && (!d.kw.fb || !/Instant|Sorcery/.test(d.t)))
    return deny(q, c + ' no tiene retrospectiva (flashback) que se pueda pagar con maná');
  if (from === 'esc' && !d.kw.es) return deny(q, c + ' no tiene Escape');
  const bk = from === 'dis' ? backOf(c) : null,
    sp = bk ? info(bk) : d /* lo que realmente se lanza (con Disturb, la cara de atrás) */,
    cn = bk || c;
  if (from === 'dis' && !(d.kw.dz && bk)) return deny(q, c + ' no tiene Disturb');
  const gr = from === 'gyp' ? gyGrant(q, c) : null;
  if (from === 'gyp' && !gr && !S.man)
    return deny(q, c + ': ningún efecto te deja jugarla o lanzarla desde el cementerio ahora');
  if (S.man) {
    zone.splice(i, 1);
    if (/Instant|Sorcery/.test(d.t)) {
      p.gy.push(c);
      L(p.n + ' lanza ' + c);
    } else {
      addBf(q, c, x, y);
      L(p.n + ' juega ' + c);
    }
    return run();
  }
  if (/Land/.test(d.t)) {
    if (gz && from !== 'gyp')
      return deny(q, 'Las tierras no se juegan desde el cementerio (haría falta un permiso, como Crucible of Worlds)');
    if (!mine) return deny(q, 'Las tierras solo se juegan en tu fase principal con la pila vacía');
    if (p.land >= 1) return deny(q, 'Ya jugaste una tierra este turno');
    zone.splice(i, 1);
    p.land = 1;
    gyUse(q, gr);
    const m = addBf(q, c, x, y);
    L(p.n + ' juega ' + c);
    emit({ type: 'etb', p: q, c, id: m.id });
    return run();
  }
  if (!sp.kw.fast && !mine)
    return deny(q, cn + ': solo se lanza en tu fase principal con la pila vacía');
  const wd = wardTax(q, tg),
    [mc0, ex] =
      from === 'gy'
        ? [d.kw.fb, 0]
        : from === 'esc'
          ? [d.kw.es.c, 0]
          : from === 'dis'
            ? [d.kw.dz, 0]
            : gz
              ? [(CACHE[c] || {}).mc || '', 0]
              : costOf(q, c),
    mc = mc0 + wd.mana,
    nx = (mc.match(/\{X\}/g) || []).length,
    X = nx ? (X0 != null && X0 !== '' ? Math.max(0, Math.floor(+X0) || 0) : maxX(q, mc, ex, p.at)) : undefined,
    tk0 = tk(fxSel(sp.spell, sp.spellModes, md));
  if (sp.spellModes && /Instant|Sorcery/.test(sp.t) && !modesOk(sp.spellModes, md))
    return deny(q, cn + ': elige ' + modeTxt(sp.spellModes));
  if (tg && tk0 && !validT(q, tk0, tg, cn)) return deny(q, 'Objetivo inválido para ' + cn + ' (Velo, Antimaleficio o Protección)');
  if (wd.life && p.life <= wd.life) return deny(q, 'No tienes vida para pagar el Resguardo de ' + wd.src);
  /* Escape: además del maná, se exilian N cartas MÁS del cementerio (se valida antes de pagar nada) */
  if (from === 'esc') {
    xe = Array.isArray(xe) ? xe : [];
    const en = d.kw.es.n;
    if (
      xe.length !== en ||
      new Set(xe).size !== en ||
      !xe.every((k) => Number.isInteger(k) && k >= 0 && k < p.gy.length && k !== i)
    )
      return deny(q, c + ': elige ' + en + ' carta(s) más de tu cementerio para exiliar (Escape)');
  }
  /* coste adicional: sacrificar o descartar (se valida antes de pagar nada) */
  const ac = d.ac;
  if (ac) {
    xs = xs || [];
    const bad =
      xs.length !== ac.n ||
      new Set(xs).size !== xs.length ||
      (ac.k === 'sac'
        ? !xs.every((id) => xcSacOk(ac, p.bf.find((z) => z.id === id), 0))
        : !xs.every((k) => p.hand[k] != null && (gz || k !== i)));
    if (bad) return deny(q, c + ': elige qué pagar como coste adicional');
  }
  if (pay && pay.length) {
    const plan = payPlan(q, pay, mc, ex, X);
    if (!plan) return deny(q, c + ': el maná elegido no alcanza o no es válido');
    plan.forEach(([m, alt]) => tapSrc(q, m, alt));
  }
  if (!(p.at ? canPay(q, mc, ex, X) && autoPayMc(q, mc, ex, X) : trySpend(p.mana, mc, ex, 1, X)))
    return deny(q, 'Maná insuficiente para ' + c + ' (' + (mc || '0') + '). Gira tierras con T');
  if (ac && ac.k === 'discard' && !gz) {
    /* se quitan juntas la carta lanzada y las descartadas (de atrás hacia delante) */
    xs.concat(i)
      .sort((a, b) => b - a)
      .forEach((k) => {
        const z = p.hand.splice(k, 1)[0];
        if (k !== i) toGy(q, z);
      });
  } else {
    if (from === 'esc')
      /* Escape: la carta lanzada y las exiliadas salen del cementerio a la vez (de atrás hacia delante) */
      xe.concat(i)
        .sort((a, b) => b - a)
        .forEach((k) => {
          const z = p.gy.splice(k, 1)[0];
          if (k !== i) p.ex.push(z);
        });
    else zone.splice(i, 1);
    if (ac && ac.k === 'discard') xs.sort((a, b) => b - a).forEach((k) => toGy(q, p.hand.splice(k, 1)[0]));
  }
  gyUse(q, gr);
  wardLog(p, wd);
  L(
    p.n +
      ' lanza ' +
      cn +
      (from === 'gy'
        ? ' (retrospectiva)'
        : from === 'esc'
          ? ' (Escape: exilia ' + xe.length + ' carta(s) más)'
          : from === 'dis'
            ? ' (Disturb, desde ' + c + ')'
            : from === 'gyp'
              ? ' desde el cementerio (' + (gr.g.src || 'permiso') + ')'
              : '')
  );
  if (ac && ac.k === 'sac') xs.forEach((id) => leaveBf(q, id, 'gy'));
  S.fl = { c: cn, id: ++uid };
  S.stack.push({
    k: /Instant|Sorcery/.test(sp.t) ? 'spell' : 'perm',
    q,
    c: cn,
    x,
    y,
    X,
    tg,
    md,
    /* fb = se exilia en vez de ir al cementerio (retrospectiva, Disturb, y los permisos que lo piden) */
    fb: from === 'gy' || from === 'dis' || (gr && gr.g.ex) ? 1 : 0,
    esc: from === 'esc' ? 1 : 0,
    dz: bk ? 1 : 0,
    of: bk ? c : undefined,
  });
  emit({ type: 'cast', p: q, c: cn });
  startPr(q);
}

/* ===== Desde el cementerio ===== */
/* Lo que se puede hacer con una carta del cementerio: habilidades («{B}: Return ~ from your graveyard…»),
   retrospectiva (Flashback) y Unearth. */
function gyActs(q, gi) {
  const c = S.P[q].gy[gi];
  if (!c) return [];
  const d = info(c),
    out = [];
  (d.ab || []).forEach((a, ai) => {
    if (a.k === 'act' && a.gy && (!a.xc || /^(discard|exh)$/.test(a.xc.k)) && !a.tap && !a.rm)
      out.push({ k: 'ab', ai, a });
  });
  if (d.kw.fb && /Instant|Sorcery/.test(d.t) && !/\{X\}/.test(d.kw.fb)) out.push({ k: 'fb', cost: d.kw.fb });
  if (d.kw.ue && /Creature/.test(d.t)) out.push({ k: 'ue', cost: d.kw.ue });
  /* Escape: hace falta tener N cartas más en el cementerio que exiliar */
  if (d.kw.es && S.P[q].gy.length - 1 >= d.kw.es.n) out.push({ k: 'esc', cost: d.kw.es.c, n: d.kw.es.n });
  if (d.kw.dz && backOf(c)) out.push({ k: 'dis', cost: d.kw.dz, back: backOf(c) });
  if (d.kw.em && /Creature/.test(d.t)) out.push({ k: 'emb', cost: d.kw.em });
  if (d.kw.et && /Creature/.test(d.t)) out.push({ k: 'et', cost: d.kw.et });
  /* permisos (Yawgmoth's Will, Past in Flames, Crucible of Worlds, Muldrotha, Kess…) */
  const gr = gyGrant(q, c);
  if (gr) out.push({ k: 'gyp', cost: /Land/.test(d.t) ? '' : (CACHE[c] || {}).mc || '', land: /Land/.test(d.t), src: gr.g.src || '' });
  return out;
}

const gyPay = (q, cost, auto) => {
  const p = S.P[q];
  return auto || p.at ? canPay(q, cost, 0) && autoPayMc(q, cost, 0) : trySpend(p.mana, cost, 0, 1);
};

/* Activa lo que hay en el cementerio: kind 'ab' (habilidad ai) o 'ue' (unearth). La retrospectiva va por playCard(…, 'gy'). */
function useGy(q, gi, kind, ai, xs, auto) {
  const p = S.P[q],
    c = p.gy[gi];
  if (!c || S.phase !== 'play' || S.over || S.man) return;
  if (S.pr && !auto) return deny(q, 'Hay una cadena abierta: responde en el menú');
  const act = gyActs(q, gi).find((x) => x.k === kind && (kind !== 'ab' || x.ai === ai));
  if (!act) return deny(q, c + ': no tiene esa habilidad en el cementerio');
  const mine = q === S.ap && (S.ph === 3 || S.ph === 5) && !S.stack.length;
  const a = act.a;
  if ((/^(ue|emb|et)$/.test(kind) || (a && a.sorc)) && !mine)
    return deny(q, c + ': solo en tu fase principal con la pila vacía');
  const cost = kind === 'ab' ? a.cost : act.cost;
  if (a && a.life && p.life <= a.life) return deny(q, 'No tienes vida suficiente');
  const xc = a && a.xc;
  xs = xs || [];
  if (xc && (auto || xs.length !== xc.n || new Set(xs).size !== xs.length || !xs.every((k) => p.hand[k] != null)))
    return deny(q, 'Elige qué pagar como coste de ' + c);
  if (!gyPay(q, cost || '', auto)) return deny(q, 'Maná insuficiente: ' + (cost || '0'));
  if (a && a.life) lose(q, a.life, 'coste de ' + c);
  if (xc) xs.slice().sort((x, y) => y - x).forEach((k) => toGy(q, p.hand.splice(k, 1)[0]));
  const at = p.gy.indexOf(c);
  if (kind === 'ue') {
    p.gy.splice(at, 1);
    const m = addBf(q, c);
    m.ue = 1;
    L(p.n + ' desentierra ' + c + ' (se exilia al final del turno)');
    emit({ type: 'etb', p: q, c, id: m.id });
    return run();
  }
  if (kind === 'emb' || kind === 'et') {
    /* Embalm / Eternalize: la carta se exilia (es parte del coste) y entra una ficha copia zombi */
    p.gy.splice(at, 1);
    p.ex.push(c);
    const key = embTok(c, kind),
      m = addBf(q, key);
    m.tok = 1;
    L(p.n + (kind === 'et' ? ' eternaliza ' : ' embalsama ') + c + ' (ficha copia zombi)');
    emit({ type: 'etb', p: q, c: key, id: m.id });
    return run();
  }
  L(p.n + ' activa ' + c + ' desde el cementerio: ' + a.txt.slice(0, 60));
  const fx = fxOf(c, a);
  S.stack.push({ k: 'trig', q, src: c, fx, modes: null, md: null, e: { gyc: c } });
  startPr(q);
}

function compHand(q) {
  const p = S.P[q];
  if (!p.comp || S.phase !== 'play') return;
  if (!S.man) {
    if (!(q === S.ap && (S.ph === 3 || S.ph === 5) && !S.stack.length && !S.pr))
      return deny(q, 'El compañero se pone en la mano en tu fase principal con la pila vacía');
    if (!(p.at ? canPay(q, '{3}', 0) && autoPayMc(q, '{3}', 0) : trySpend(p.mana, '{3}', 0, 1)))
      return deny(q, 'Maná insuficiente para el compañero ({3})');
  }
  p.hand.push(p.comp);
  L(p.n + ' paga {3} y pone a ' + p.comp + ' (compañero) en su mano');
  p.comp = null;
  render();
}

/* i = posición del comandante en p.cns (0 o 1). Cada comandante lleva su propio impuesto. */
function castCmd(q, i) {
  const p = S.P[q],
    c = p.cns[i || 0];
  if (S.phase !== 'play' || !c || !p.cz.includes(c) || S.over) return;
  if (S.pr) return deny(q, 'Hay una cadena abierta');
  const d = info(c);
  if (S.man) {
    p.cz.splice(p.cz.indexOf(c), 1);
    addBf(q, c);
    L(p.n + ' pone a ' + c + ' en el campo');
    return run();
  }
  if (!d.kw.fast && !(q === S.ap && (S.ph === 3 || S.ph === 5) && !S.stack.length))
    return deny(q, 'El comandante se lanza en tu fase principal con la pila vacía');
  const [mc, ex] = costOf(q, c);
  if (!(p.at ? canPay(q, mc, ex) && autoPayMc(q, mc, ex) : trySpend(p.mana, mc, ex, 1)))
    return deny(
      q,
      'Maná insuficiente para ' + c + ' (' + mc + (ex ? ' +' + ex + ' de impuesto' : '') + ')'
    );
  p.cz.splice(p.cz.indexOf(c), 1);
  L(p.n + ' lanza a ' + c + ' (impuesto +' + ex + ')');
  p.ct[c] = (p.ct[c] || 0) + 1;
  S.fl = { c, id: ++uid };
  S.stack.push({ k: 'perm', q, c });
  emit({ type: 'cast', p: q, c });
  startPr(q);
}

function drawN(q, n) {
  if (S.man || S.sbx) {
    for (let i = 0; i < n; i++) draw(q);
    return render();
  }
  deny(
    q,
    'No puedes robar a menos que una carta lo diga (el robo del turno es automático en la fase de Robo)'
  );
}

function drawClick(q) {
  drawN(q, 1);
}

/* col = maná elegido en letras («W», «WWU»…) y si = segmento de la carta (ver mChoice); sin col se elige solo. */
function tap(q, id, col, si, src) {
  const p = S.P[q],
    m = p.bf.find((x) => x.id === id);
  if (!m || S.phase !== 'play') return;
  if (S.man) {
    m.tap = !m.tap;
    m.tt = Date.now();
    return render();
  }
  /* una carta girada queda bloqueada: solo se endereza en tu turno o con una carta/efecto que lo permita (untapM) */
  if (m.tap) return deny(q, m.c + ' está girada: solo se endereza al inicio de tu turno o con una carta que lo permita');
  /* maná de una carta del cementerio cuya habilidad hereda m (Trazyn): se valida contra mSegs de esa carta */
  if (src) {
    if (!grantSrcs(p, m).includes(src)) return deny(q, m.c + ' no tiene las habilidades de ' + src);
    const alt = mPick(src, p, m, col, si);
    if (!alt) return deny(q, m.c + ': ese maná no es válido para la habilidad de ' + src);
    if (alt.life && p.life < alt.life) return deny(q, m.c + ': no tienes vida para pagar ' + alt.life);
    m.tt = Date.now();
    L(
      p.n +
        ' gira ' +
        m.c +
        ' (habilidad de ' +
        src +
        ') → ' +
        alt.join('') +
        (alt.dmg ? ' (−' + alt.dmg + ' vida)' : '') +
        (alt.life ? ' (paga ' + alt.life + ' vida)' : '') +
        (alt.sac ? ' (se sacrifica)' : '')
    );
    tapSrc(q, m, alt);
    return render();
  }
  const al = mOpts(m.c, p, m);
  m.tt = Date.now();
  if (al) {
    const alt = col ? mPick(m.c, p, m, col, si) : pickAlt(p, al);
    if (!alt) return deny(q, m.c + ': ese maná no es válido para esta carta');
    if (alt.life && p.life < alt.life) return deny(q, m.c + ': no tienes vida para pagar ' + alt.life);
    L(
      p.n +
        ' gira ' +
        m.c +
        ' → ' +
        alt.join('') +
        (alt.dmg ? ' (−' + alt.dmg + ' vida)' : '') +
        (alt.life ? ' (paga ' + alt.life + ' vida)' : '') +
        (alt.sac ? ' (se sacrifica)' : '')
    );
    tapSrc(q, m, alt);
  } else m.tap = true;
  render();
}

function moveBf(q, id, x, y) {
  const P = S.P[q].bf,
    m = P.find((z) => z.id === id);
  if (!m) return;
  const cl = (v) => Math.max(0, Math.min(1, +v || 0)),
    dx = cl(x) - m.x,
    dy = cl(y) - m.y,
    mv = new Set();
  const add = (z) => {
    if (!mv.has(z)) {
      mv.add(z);
      P.filter((e) => e.att === z.id || (z.g && e.g === z.g)).forEach(add);
    }
  };
  add(m);
  if (m.tok && P.filter((z) => z.tok && z.c === m.c).length > 4)
    P.filter((z) => z.tok && z.c === m.c && !z.tap === !m.tap).forEach(add);
  mv.forEach((z) => {
    z.x = cl(z.x + dx);
    z.y = cl(z.y + dy);
  });
  P.splice(P.indexOf(m), 1);
  P.push(m);
  render();
}

function grp(q, id) {
  const P = S.P[q].bf,
    m = P.find((z) => z.id === id);
  if (!m) return;
  if (m.g) {
    const g = m.g;
    P.forEach((z) => {
      if (z.g === g) delete z.g;
    });
  } else {
    const g = ++uid;
    P.filter((z) => z.id === id || Math.hypot(z.x - m.x, z.y - m.y) < 0.12).forEach((z, i) => {
      z.g = g;
      z.x = Math.min(1, m.x + i * 0.012);
      z.y = Math.min(1, m.y + i * 0.02);
    });
  }
  render();
}

function ctrAct(q, id, k, d) {
  const m = S.P[q].bf.find((z) => z.id === id);
  if (m) {
    ctr(m, k, d);
    render();
  }
}

function untapAll(q) {
  if (!S.man) return deny(q, 'No se puede enderezar a mano: solo al inicio de tu turno o con una carta que lo permita (modo manual: sí)');
  S.P[q].bf.forEach((m) => {
    if (m.tap) {
      m.tap = false;
      m.tt = Date.now();
    }
  });
  render();
}

function setOpt(q, k, v) {
  if (k === 'at') S.P[q].at = !!v;
  render();
}

function sbxReset() {
  if (S.sbx) {
    S.P[1].life = 40;
    render();
  }
}

function leaveBf(q, id, to) {
  const p = S.P[q],
    m = p.bf.find((x) => x.id === id);
  if (!m) return;
  if (m.ue && to !== 'ex') to = 'ex';
  if (m.dz && to === 'gy') to = 'ex' /* Disturb: si fuera al cementerio, se exilia */;
  const cn = m.of || m.c /* la carta real (con Disturb, la cara de delante) */;
  L(m.c + ' → ' + { gy: 'cementerio', ex: 'exilio', hand: 'mano' }[to]);
  if (to === 'gy') emit({ type: 'dies', p: q, c: m.c, id });
  const auras = [];
  S.P.forEach((pp, pi) =>
    pp.bf.forEach((x) => {
      if (x.att === id) {
        delete x.att;
        /* un aura sin nada a lo que estar pegada va al cementerio (los equipos se quedan) */
        if (/Aura/.test(info(x.c).t)) auras.push([pi, x.id]);
      }
    })
  );
  p.bf = p.bf.filter((x) => x !== m);
  if (m.tok) {
  } else if (p.cns.includes(cn)) {
    p.cz.push(cn);
    L(cn + ' vuelve a la zona de mando');
  } else if (to === 'gy') toGy(q, cn);
  else if (to === 'ex') p.ex.push(cn);
  else p.hand.push(cn);
  auras.forEach(([pi, aid]) => {
    const a = S.P[pi].bf.find((x) => x.id === aid);
    if (a) {
      delete a.rb;
      leaveBf(pi, aid, 'gy');
    }
  });
  /* Animate Dead, Necromancy…: «when ~ leaves the battlefield, that creature's controller sacrifices it» */
  if (m.rb)
    S.P.forEach((pp, pi) => {
      const z = pp.bf.find((x) => x.id === m.rb);
      if (z) {
        L(z.c + ' se sacrifica: ' + m.c + ' dejó el campo');
        leaveBf(pi, z.id, 'gy');
      }
    });
  chk();
  run();
}

/* El aura de reanimación aid (de q) se pega a la criatura m: sigue su posición, da su bono y, si se va, se sacrifica m */
function bindAura(q, aid, m) {
  const a = S.P[q].bf.find((z) => z.id === aid);
  if (!a || !m) return;
  a.att = m.id;
  a.rb = m.id;
  a.x = Math.min(1, m.x + 0.025);
  a.y = Math.min(1, m.y + 0.05);
  L(a.c + ' se pega a ' + m.c);
}

const die = (q, id) => leaveBf(q, id, 'gy');

const exile = (q, id) => leaveBf(q, id, 'ex');

const bounce = (q, id) => leaveBf(q, id, 'hand');

function moveZ(q, from, idx, to) {
  const p = S.P[q];
  if (!p[from]) return;
  const c = p[from].splice(idx, 1)[0];
  if (!c) return;
  L(p.n + ': ' + c + ' → ' + { hand: 'mano', bf: 'campo', gy: 'cementerio', ex: 'exilio' }[to]);
  if (to === 'hand') p.hand.push(c);
  else if (to === 'gy') p.gy.push(c);
  else if (to === 'ex') p.ex.push(c);
  else {
    const m = addBf(q, c);
    emit({ type: 'etb', p: q, c, id: m.id });
  }
  run();
}

/* Daño de comandante: i = cuál de los comandantes del jugador k (0 o 1); cada uno cuenta aparte hasta 21. */
function cdmg(q, k, d, i) {
  const p = S.P[q],
    key = S.P[k].cns[i || 0] || '_';
  p.cd[k] = p.cd[k] || {};
  if (d < 0 && !(p.cd[k][key] > 0)) return;
  p.cd[k][key] = (p.cd[k][key] || 0) + d;
  if (d > 0)
    lose(
      q,
      1,
      'daño de ' +
        (key === '_' ? 'comandante' : key) +
        ' de ' +
        S.P[k].n +
        ' (' +
        p.cd[k][key] +
        '/21)'
    );
  else p.life++;
  run();
}

function adj(q, n) {
  S.P[q].life += n;
  chk();
  render();
}

function addMana(q, c, d) {
  if (d > 0 && !S.man)
    return deny(q, 'Solo puedes añadir maná a mano en el modo manual: gira tus tierras o usa tus cartas');
  const m = S.P[q].mana;
  m[c] = Math.max(0, (m[c] || 0) + d);
  render();
}

function shufLib(q) {
  shuf(S.P[q].lib);
  L(S.P[q].n + ' baraja su biblioteca');
  render();
}

/* fases del turno (reglas de Commander): enderezar, mantenimiento, robo, principal 1, combate, principal 2, final */
function emptyPool() {
  S.P.forEach((p) => {
    if (
      !p.bf.some((m) =>
        /mana (pool )?(don't|doesn't) empty|don't lose unspent mana/i.test(
          (CACHE[m.c] || {}).o || ''
        )
      )
    )
      p.mana = Z0();
  });
}

function enter() {
  const p = S.P[S.ap],
    k = S.ph;
  if (k === 0) {
    p.tn = (p.tn | 0) + 1;
    p.land = 0;
    S.cb = null;
    p.bf.forEach((m) => {
      if (m.tap) m.tt = Date.now();
      m.tap = false;
      delete m.prod;
    });
    L('— Turno ' + S.turn + ': ' + p.n + ' —', 't');
  } else if (k === 1) emit({ type: 'upkeep', p: S.ap });
  else if (k === 2) {
    if (S.nodraw) S.nodraw = false;
    else draw(S.ap);
  } else if (k === 6) {
    S.P[S.ap].bf.filter((m) => m.ue).forEach((m) => leaveBf(S.ap, m.id, 'ex'));
    emit({ type: 'end', p: S.ap });
  }
  L('Fase: ' + PH[k][1]);
  run();
}

function enterAuto() {
  if (S.man) {
    L('Fase: ' + PH[S.ph][1]);
    return render();
  }
  enter();
  if (S.ph === 0 && !S.over) {
    S.ph = 1;
    enter();
  }
  if (S.ph === 1 && !S.over && !S.pr && !canAct(S.ap)) {
    L('Mantenimiento omitido (sin instantáneos ni efectos rápidos)');
    S.ph = 2;
    enter();
  }
  if (S.ph === 2 && !S.over && !S.pr && !canAct(S.ap)) {
    L('Robo terminado (sin efectos rápidos)');
    S.ph = 3;
    enter();
  }
}

const HANDMAX = 7;

function nextPhase() {
  if (S.phase !== 'play' || S.over || S.pr || S.ch || S.mc) return;
  if (S.dc) return deny(S.dc.q, 'Descarta ' + S.dc.n + ' carta(s) para quedar con ' + HANDMAX);
  if (S.stack.length) return deny(S.ap, 'Resuelve la pila primero (R)');
  emptyPool();
  if (S.ph === 4 && !S.man) resolveCombat();
  /* Limpieza: al terminar el turno, quien tenga más de 7 cartas descarta el exceso a su elección */
  if (S.ph === 6 && !S.man) {
    const ex = S.P[S.ap].hand.length - HANDMAX;
    if (ex > 0) {
      if (S.P[S.ap].owner === 'dummy') discardN(S.ap, ex);
      else {
        S.dc = { q: S.ap, n: ex };
        L(S.P[S.ap].n + ' debe descartar ' + ex + ' carta(s) (máximo ' + HANDMAX + ' en mano)', 't');
        return render();
      }
    }
  }
  if (S.ph === 6) {
    S.P.forEach((pp) => {
      pp.bf.forEach((m) => {
        delete m.dmg;
        /* «hasta el final del turno»: bonos de fuerza y palabras clave concedidas */
        delete m.tb;
        delete m.kg;
      });
      pp.gp = [];
    });
    S.tk = (S.tk | 0) + 1 /* nuevo turno: caducan los permisos temporales (gyGrants) */;
    let n = S.ap;
    do {
      n = S.sbx ? 0 : (n + 1) % S.N;
    } while (S.P[n].dead);
    if (n <= S.ap) S.turn++;
    S.ap = n;
    S.ph = 0;
    if (!opps(n).includes(S.target)) S.target = opps(n)[0];
  } else S.ph++;
  enterAuto();
}

/* El jugador responde al descarte de fin de turno: idx = posiciones de su mano */
function discardHand(q, idx) {
  const d = S.dc;
  if (!d || d.q !== q || !Array.isArray(idx)) return;
  const u = new Set(idx),
    h = S.P[q].hand;
  if (u.size !== idx.length || idx.length !== d.n || !idx.every((i) => Number.isInteger(i) && i >= 0 && i < h.length))
    return;
  [...idx]
    .sort((a, b) => b - a)
    .forEach((i) => {
      const c = h.splice(i, 1)[0];
      toGy(q, c);
      L(S.P[q].n + ' descarta ' + c + ' (límite de mano)');
    });
  S.dc = null;
  nextPhase();
}

function nextTurn() {
  if (S.phase !== 'play' || S.over) return;
  const a = S.ap;
  let g = 0;
  const t0 = S.turn;
  while (S.ap === a && S.turn === t0 && g++ < 8 && !S.over && !S.pr && !S.stack.length) nextPhase();
}

function setAuto(v) {
  S.auto = !!v;
  run();
}

function setTarget(i) {
  S.target = i;
  render();
}

function sayChat(q, t) {
  S.chat.push({ n: S.P[q].n, m: String(t).slice(0, 200) });
  if (S.chat.length > 80) S.chat.shift();
  render();
}

/* mulligan de Londres (el primero es gratis en Commander) */
const mneed = (p) => Math.max(0, p.mull - 1);

function doMull(q) {
  const p = S.P[q];
  if (S.phase !== 'mull' || p.kept || p.mull >= 7) return;
  if (p.lib.length + p.hand.length < 7) return;
  p.lib.push(...p.hand);
  p.hand = [];
  shuf(p.lib);
  p.mull++;
  for (let k = 0; k < 7; k++) p.hand.push(p.lib.pop());
  p.pick = false;
  L(p.n + ' hace mulligan (' + p.mull + ')');
  render();
}

function doKeep(q) {
  const p = S.P[q];
  if (S.phase !== 'mull' || p.kept) return;
  if (mneed(p) > 0) p.pick = true;
  else {
    p.kept = true;
    L(p.n + ' mantiene su mano');
    chkStart();
  }
  render();
}

function doBottom(q, sel) {
  const p = S.P[q],
    k = mneed(p);
  if (!p.pick || !Array.isArray(sel) || sel.length !== k) return;
  /* posiciones distintas y dentro de la mano: si no, se perderían cartas */
  if (new Set(sel).size !== k || !sel.every((i) => Number.isInteger(i) && i >= 0 && i < p.hand.length))
    return;
  sel
    .slice()
    .sort((a, b) => b - a)
    .forEach((i) => {
      const c = p.hand.splice(i, 1)[0];
      if (c) p.lib.unshift(c);
    });
  p.bot = k;
  p.pick = false;
  p.kept = true;
  L(p.n + ' mantiene su mano tras ' + p.mull + ' mulligan(s)');
  chkStart();
  render();
}

function doUnkeep(q) {
  const p = S.P[q];
  if (S.phase !== 'mull' || !p.kept) return;
  if (p.bot) {
    p.hand.push(...p.lib.splice(0, p.bot));
    p.bot = 0;
  }
  p.kept = false;
  p.pick = false;
  render();
}

function chkStart() {
  if (S.P.every((p) => p.kept)) {
    S.phase = 'play';
    S.ph = 0;
    S.nodraw = S.N === 2;
    enterAuto();
  }
}

/* ===== COMBOS INFINITOS =====
   Solo se descubren si el jugador hace la secuencia a mano: se registran sus acciones de girar/activar y, cuando el tablero
   (permanentes, giradas, contadores, zonas) vuelve a quedar igual que al empezar y la secuencia dejó algo a favor (maná neto,
   vida o daño a rivales), se simula UNA vuelta en una copia del estado para comprobar que se repite sola (sin elegir objetivos,
   modos ni cadenas). Entonces se ofrece repetirla N veces: se vuelve a ejecutar de verdad la misma secuencia N veces. */
const CB_REC = ['tap', 'useAb', 'chainAb', 'chainPass', 'resolveTop'],
  CB_NEUTRAL = ['sayChat', 'moveBf', 'grp', 'setTarget', 'compHand'],
  CB_MAX = 10000,
  MK = 'WUBRGC'.split('');
let CBH = { s: null, h: {} };

const cbStable = () => !!S && !S.over && S.phase === 'play' && !S.pr && !S.ch && !S.mc && !S.dc && !S.stack.length;
const cbSig = () =>
  JSON.stringify(
    S.P.map((p) => [
      p.bf.map((m) => [m.id, m.c, m.tap ? 1 : 0, m.att || 0, m.ct || {}]),
      p.hand.slice().sort(),
      p.gy.slice().sort(),
      p.ex.length,
      p.lib.length,
      p.cz,
    ])
  );
const cbSnap = (q, act) => ({
  act,
  sig: cbStable() ? cbSig() : null,
  mana: Object.assign({}, S.P[q].mana),
  life: S.P[q].life,
  opp: S.P.map((p) => p.life),
});
const cbHist = (q) => {
  if (CBH.s !== S) CBH = { s: S, h: {} };
  return CBH.h[q] || (CBH.h[q] = []);
};
const cbReset = () => {
  CBH = { s: S, h: {} };
};

/* lo que deja UNA vuelta entre dos fotos del estado: {m: maná neto, l: vida propia, d: daño a rivales, lc: vida pagada} o null */
function cbGain(a, b, q) {
  const dm = {};
  let m = 0,
    down = false;
  MK.forEach((k) => {
    dm[k] = b.mana[k] - a.mana[k];
    m += dm[k];
    if (dm[k] < 0) down = true;
  });
  const l = b.life - a.life,
    d = a.opp.reduce((t, v, i) => (i === q || S.P[i].dead ? t : t + Math.max(0, v - b.opp[i])), 0),
    g = { m: down ? 0 : m, l: Math.max(0, l), d, lc: Math.max(0, -l), mk: down ? {} : dm };
  return g.m > 0 || g.l > 0 || g.d > 0 ? g : null;
}
/* «+2 maná (C C) · +1 vida · 3 de daño» — n = número de repeticiones */
function cbGainTxt(g, n) {
  n = n || 1;
  const z = [];
  if (g.m > 0) {
    const ks = MK.filter((k) => (g.mk[k] || 0) > 0).map((k) => g.mk[k] * n + k);
    z.push('+' + g.m * n + ' maná (' + ks.join(' ') + ')');
  }
  if (g.l > 0) z.push('+' + g.l * n + ' vida');
  if (g.d > 0) z.push(g.d * n + ' de daño a rivales');
  if (g.lc > 0) z.push('−' + g.lc * n + ' vida pagada');
  return z.join(' · ');
}

/* una vuelta de la secuencia: false si alguna acción se deniega o si no termina estable y con el mismo tablero */
function cbIter(q, acts, sig0) {
  const er = S.err ? S.err.id : 0;
  for (const [fn, a] of acts) {
    ACT[fn](...a);
    /* la ventana para encadenar del propio jugador se pasa sola (con más maná en la reserva aparece aunque a mano no saliera);
       si le toca decidir a otro jugador la vuelta no termina y el combo no se repite */
    for (let g = 0; S.pr && S.pr.wait === q && g < 8; g++) ACT.chainPass(q);
    if (S.over || (S.err ? S.err.id : 0) !== er) return false;
  }
  return cbStable() && cbSig() === sig0;
}

/* cuántas vueltas completas (hasta max) se pueden hacer; se prueba en una copia y el estado real no se toca */
function cbDry(q, acts, max) {
  if (!cbStable()) return 0;
  const real = S;
  let n = 0;
  S = JSON.parse(JSON.stringify(real));
  QUIET++;
  try {
    const sig0 = cbSig();
    while (n < max && cbIter(q, acts, sig0)) n++;
  } catch (e) {
    n = 0;
  } finally {
    QUIET--;
    S = real;
  }
  return n;
}

const cbName = (q, acts) => {
  const p = S.P[q],
    ns = [];
  acts.forEach(([fn, a]) => {
    const m = (fn === 'tap' || fn === 'useAb' || fn === 'chainAb') && p.bf.find((z) => z.id === a[1]);
    if (m && !ns.includes(m.c)) ns.push(m.c);
  });
  return ns.join(' + ') || 'Combo';
};

/* abre el menú del jugador q con sus combos (ok = cuáles se pueden usar ahora) */
function cbOpen(q, sel) {
  const p = S.P[q],
    ok = {};
  (p.cmb || []).forEach((c) => {
    ok[c.id] = cbDry(q, c.acts, 1) > 0;
  });
  const first = (p.cmb || []).find((c) => ok[c.id]);
  S.cb = { q, ok, sel: sel != null && ok[sel] ? sel : first ? first.id : null, k: ++uid };
}

/* tras cada acción registrada: ¿el tablero volvió a un estado anterior con ganancia? */
function cbFound(q, h) {
  const e = h[h.length - 1];
  let i = -1;
  for (let j = h.length - 2; j >= 0; j--)
    if (h[j].sig && h[j].sig === e.sig) {
      i = j;
      break;
    }
  if (i < 0) return false;
  const acts = h.slice(i + 1).map((x) => x.act),
    g = cbGain(h[i], e, q);
  if (!g || cbDry(q, acts, 1) < 1) return false;
  const p = S.P[q],
    key = JSON.stringify(acts);
  p.cmb = p.cmb || [];
  let c = p.cmb.find((x) => x.key === key);
  if (!c) {
    c = { id: ++uid, key, acts, name: cbName(q, acts), g, n: acts.length };
    p.cmb.push(c);
    if (p.cmb.length > 8) p.cmb.shift();
  }
  L('♾ ' + p.n + ' encontró un combo infinito: ' + c.name + ' (' + cbGainTxt(g) + ' por vuelta)', 't');
  cbOpen(q, c.id);
  return true;
}

/* quién hace la acción (resolveTop no lleva jugador: el primero que controla ese cliente) */
const cbSeat = (cid, fn, a) => (fn === 'resolveTop' ? S.P.findIndex((p) => p.owner === cid) : +a[0]);

function cbPre(cid, fn, a) {
  if (QUIET || S.man) return -1;
  if (!CB_REC.includes(fn)) {
    if (!CB_NEUTRAL.includes(fn)) cbReset();
    return -1;
  }
  const q = cbSeat(cid, fn, a);
  if (!S.P[q]) return -1;
  const h = cbHist(q);
  if (!h.length && cbStable()) h.push(cbSnap(q, null));
  return q;
}

function cbPost(q, er, fn, a) {
  const h = cbHist(q);
  if (!h.length || !S.P[q] || (S.err ? S.err.id : 0) !== er) return; /* denegada: no cuenta */
  const e = cbSnap(q, [fn, a.slice()]),
    last = h[h.length - 1];
  /* una acción que no cambió nada no forma parte de la secuencia */
  if (last.sig && last.sig === e.sig && last.life === e.life && MK.every((k) => last.mana[k] === e.mana[k])) return;
  h.push(e);
  if (h.length > 60) h.shift();
  if (e.sig && cbFound(q, h)) {
    cbReset();
    render();
  }
}

function comboRun(q, id, n) {
  const p = S.P[q],
    c = (p.cmb || []).find((x) => x.id === id);
  S.cb = null;
  n = Math.max(1, Math.min(CB_MAX, Math.floor(+n) || 1));
  if (!c || S.man || S.phase !== 'play') return deny(q, 'Ese combo ya no está disponible');
  if (!cbStable()) return deny(q, 'Resuelve la pila y las elecciones pendientes antes de repetir un combo');
  const k = cbDry(q, c.acts, n);
  if (!k)
    return deny(q, 'No puedes repetir «' + c.name + '» ahora: las cartas deben estar como al empezar la secuencia y con maná para la primera vuelta');
  const a0 = cbSnap(q, null);
  let done = 0;
  QUIET++;
  try {
    const sig0 = cbSig();
    while (done < k && cbIter(q, c.acts, sig0)) done++;
  } finally {
    QUIET--;
  }
  cbReset();
  const g = cbGain(a0, cbSnap(q, null), q);
  L('♾ ' + p.n + ' repite «' + c.name + '» ' + done + (done === 1 ? ' vez' : ' veces') + (g ? ' → ' + cbGainTxt(g) : ''), 't');
  if (done < n) L('El combo se detuvo en ' + done + ' de ' + n + ': ya no se podía pagar otra vuelta', 'x');
  render();
}

function comboOpen(q) {
  if (S.man || S.phase !== 'play') return;
  if (!(S.P[q].cmb || []).length) return deny(q, 'Aún no descubriste ningún combo: haz la secuencia a mano una vez');
  if (!cbStable()) return deny(q, 'Resuelve la pila y las elecciones pendientes antes de abrir los combos');
  cbOpen(q, null);
  render();
}

function comboClose(q) {
  if (S.cb && S.cb.q === q) S.cb = null;
  render();
}

const ACT = {
  declareBlock,
  compHand,
  chooseTut,
  scryDone,
  chooseMode,
  discardHand,
  manVote,
  grp,
  ctrAct,
  untapAll,
  setOpt,
  sbxReset,
  comboRun,
  comboOpen,
  comboClose,
  useAb,
  useGy,
  chainAb,
  setFx,
  delFx,
  playCard,
  castCmd,
  drawN,
  drawClick,
  tap,
  moveBf,
  attack,
  die,
  exile,
  bounce,
  moveZ,
  cdmg,
  adj,
  addMana,
  shufLib,
  nextTurn,
  nextPhase,
  chainCast,
  chainPass,
  resolveTop,
  setAuto,
  setTarget,
  sayChat,
  doMull,
  doKeep,
  doBottom,
  doUnkeep,
};

const OWN = [
  'declareBlock',
  'compHand',
  'chooseTut',
  'scryDone',
  'chooseMode',
  'discardHand',
  'manVote',
  'grp',
  'ctrAct',
  'untapAll',
  'comboRun',
  'comboOpen',
  'comboClose',
  'setOpt',
  'useAb',
  'useGy',
  'chainAb',
  'setFx',
  'delFx',
  'playCard',
  'castCmd',
  'drawN',
  'drawClick',
  'tap',
  'moveBf',
  'attack',
  'die',
  'exile',
  'bounce',
  'moveZ',
  'addMana',
  'shufLib',
  'chainCast',
  'chainPass',
  'doMull',
  'doKeep',
  'doBottom',
  'doUnkeep',
];

function doAct(cid, fn, a) {
  if (!S || !ACT[fn]) return;
  if (OWN.includes(fn) && (!S.P[a[0]] || S.P[a[0]].owner !== cid)) return;
  if ((fn === 'nextTurn' || fn === 'nextPhase') && S.P[S.ap].owner !== cid) return;
  const er = S.err ? S.err.id : 0,
    cq = cbPre(cid, fn, a);
  ACT[fn](...a);
  if (cq >= 0) cbPost(cq, er, fn, a);
}

function act(fn, ...a) {
  if (NET.role === 'guest') {
    send({ t: 'act', code: NET.code, cid: CID, fn, a });
    return;
  }
  doAct(CID, fn, a);
}

function manVote(q) {
  if (S.man) return;
  const o = S.P[q].owner;
  S.mv = S.mv || {};
  S.mv[o] = 1;
  const os = [...new Set(S.P.map((p) => p.owner))].filter((x) => x !== 'dummy');
  L(S.P[q].n + ' vota por el modo manual (' + Object.keys(S.mv).length + '/' + os.length + ')');
  if (os.every((x) => S.mv[x])) {
    S.man = true;
    S.mv = null;
    S.pr = null;
    S.stack = [];
    S.mc = null;
    S.dc = null;
    L('Modo manual activado por votación', 't');
  }
  render();
}
