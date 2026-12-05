/* combat.js — Ataques, bloqueos, daño y estado-based (criaturas con daño letal). */

const tough = (q, m) => {
  const d = CACHE[m.c] || {};
  const sp = stPT(m);
  let t = sp ? sp[1] : d.tg != null ? d.tg : d.pt ? d.pt.split('/')[1] : null;
  if (t == null || isNaN(+t)) return null;
  const ct = m.ct || {};
  return +t + (ct['+1/+1'] || 0) - (ct['-1/-1'] || 0) + eqBon(q, m)[1] + cbBonus(q, m)[1];
};

let SBA = 0;

function sba() {
  if (SBA) return;
  SBA = 1;
  try {
    /* regla de la leyenda: dos permanentes legendarios con el mismo nombre del mismo jugador → se queda el más nuevo */
    S.P.forEach((pp, qi) => {
      const by = {};
      pp.bf.filter((m) => /Legendary/.test(info(m.c).t)).forEach((m) => (by[real(m.c)] = by[real(m.c)] || []).push(m));
      Object.keys(by).forEach((nm) => {
        const g = by[nm].sort((a, b) => b.id - a.id);
        if (g.length < 2) return;
        /* el jugador elige cuál conserva; el Dummy y el modo manual conservan la más nueva */
        if (pp.owner !== 'dummy' && !S.man) {
          const pend = (x) => x && x.k === 'legend' && x.q === qi && x.name === nm;
          if (!pend(S.ch) && !(S.chq || []).some(pend))
            startCh({ k: 'legend', q: qi, id: ++uid, name: nm, ids: g.map((m) => m.id) });
          return;
        }
        g.slice(1).forEach((m) => {
          L('📜 Regla de la leyenda: ' + nm + ' (la más antigua) va al cementerio', 'x');
          leaveBf(qi, m.id, 'gy');
        });
      });
    });
    S.P.forEach((pp, qi) =>
      pp.bf.slice().forEach((m) => {
        const t = info(m.c).t;
        if (isCr(m)) {
          /* «When this creature's power is 7 or greater, sacrifice it» (Phyrexian Devourer) */
          const ps = info(m.c).kw.pwsac,
            pn = ps ? pwr(qi, m) : 0;
          if (ps && pn != null && pn >= ps) {
            L('☠ ' + m.c + ' se sacrifica (fuerza ' + pn + ')', 'x');
            return leaveBf(qi, m.id, 'gy');
          }
          const th = tough(qi, m);
          if (th != null && !m.cw && (th <= 0 || ((m.dmg || 0) >= th && !hasKw(qi, m, 'indestructible'))))
            {
              L('☠ ' + m.c + ' muere (' + (th <= 0 ? 'resistencia 0' : 'daño letal') + ')', 'x');
              leaveBf(qi, m.id, 'gy');
            }
        } else if (/Planeswalker/.test(t) && m.ct && m.ct.loy === 0) leaveBf(qi, m.id, 'gy');
      })
    );
  } finally {
    SBA = 0;
  }
}

/* Daño de una fuente (permanente sq/sm) a una criatura tm de tq: Infectar lo pone como contadores −1/−1 y Toque mortal la mata */
function hurt(sq, sm, tq, tm, x) {
  if (!(x > 0)) return;
  if (hasKw(sq, sm, 'infect') || hasKw(sq, sm, 'wither')) ctr(tm, '-1/-1', x);
  else tm.dmg = (tm.dmg || 0) + x;
  if (hasKw(sq, sm, 'deathtouch')) tm.dmg = Math.max(tm.dmg || 0, tough(tq, tm) || 1);
}

/* la fuente de un efecto (por nombre) en el campo: sirve para saber si tiene Infectar o Toque mortal */
function srcPerm(src) {
  if (!src) return null;
  for (let i = 0; i < S.P.length; i++) {
    const m = S.P[i].bf.find((x) => x.c === src);
    if (m) return [i, m];
  }
  return null;
}

function dmgTo(q, tg, n, src) {
  if (!tg) return;
  if (tg.t === 'p') {
    lose(tg.q, n, 'daño');
    return;
  }
  const z = S.P[tg.q].bf.find((x) => x.id === tg.id);
  if (!z) return;
  if (protFrom(tg.q, z, src)) return L('🔰 ' + z.c + ' previene el daño (Protección)');
  if (/Planeswalker/.test(info(z.c).t) && !isCr(z)) {
    ctr(z, 'loy', -n);
  } else {
    const sp = srcPerm(src);
    if (sp && isCr(z)) hurt(sp[0], sp[1], tg.q, z, n);
    else z.dmg = (z.dmg || 0) + n;
  }
  L('💥 ' + n + ' de daño a ' + z.c);
  sba();
}

function attack(q, id) {
  const p = S.P[q],
    m = p.bf.find((x) => x.id === id);
  if (!m) return;
  const d = info(m.c);
  if (S.man) {
    m.tap = !m.tap;
    m.tt = Date.now();
    L(p.n + ' ataca con ' + m.c);
    return render();
  }
  if (S.pr || S.stack.length) return deny(q, 'Resuelve la pila antes de declarar ataques');
  if (q !== S.ap || S.ph !== 4) return deny(q, 'Solo se ataca en tu fase de combate');
  if (!isCr(m)) return deny(q, m.c + ' no es una criatura');
  if (m.tap) return deny(q, m.c + ' está girada: no puede atacar');
  if (hk(q, m, 'def')) return deny(q, m.c + ' tiene Defensor');
  if (m.tc === (p.tn | 0) && !hk(q, m, 'haste'))
    return deny(q, m.c + ' tiene mal de invocación (no puede atacar este turno)');
  if (m.gd != null && tgt(q) === m.gd && opps(q).some((o) => o !== m.gd))
    return deny(q, m.c + ' está provocada por ' + S.P[m.gd].n + ': debe atacar a otro jugador (cambia el rival objetivo)');
  if (!hk(q, m, 'vig')) {
    m.tap = true;
    m.tt = Date.now();
  }
  const pw0 = S.tpw && S.tpw.q === tgt(q) && S.P[S.tpw.q].bf.some((z) => z.id === S.tpw.id) ? S.tpw.id : null;
  (S.cb = S.cb || { atk: [], blk: [] }).atk.push({ q, id, def: tgt(q), pw: pw0 });
  L(p.n + ' ataca con ' + m.c);
  emit({ type: 'attack', p: q, c: m.c, id });
  run();
}

/* ===== bloqueos y daño de combate =====
   Flujo: el jugador activo ataca (fase de Combate) → los defensores bloquean desde el menú de la carta →
   al pasar de fase se reparte el daño. Con daño de primer golpe/doble; el reparto manual va en dmgAsk/dmgDone. */
/* Bonos de combate «hasta el final del turno» que dependen de quién ataca y bloquea (S.cb): Exaltado, Melé,
   Grito de guerra, Bushido y Flanquear. Mientras dura la declaración se calculan al vuelo; al repartir el daño
   (resolveCombat) se fijan en m.tb para que duren hasta el final del turno. Devuelve [fuerza, resistencia]. */
function cbBonus(q, m) {
  const cb = typeof S !== 'undefined' && S && S.cb;
  if (!cb || !cb.atk || !cb.atk.length || !m) return [0, 0];
  let dp = 0,
    dt = 0;
  const a = cb.atk.find((x) => x.q === q && x.id === m.id);
  if (a) {
    /* Exaltado: cada permanente con Exaltado de su controlador da +1/+1 si ataca solo */
    if (cb.atk.length === 1) {
      const ex = S.P[q].bf.filter((z) => hasKw(q, z, 'exalted')).length;
      dp += ex;
      dt += ex;
    }
    /* Melé: +1/+1 por cada oponente al que atacaste este combate */
    if (hasKw(q, m, 'melee')) {
      const n = new Set(cb.atk.filter((x) => x.q === q).map((x) => x.def)).size;
      dp += n;
      dt += n;
    }
    /* Grito de guerra: +1/+0 por cada OTRO atacante tuyo con la habilidad */
    dp += cb.atk.filter(
      (x) => x.q === q && x.id !== m.id && hasKw(q, S.P[q].bf.find((z) => z.id === x.id), 'battle cry')
    ).length;
    /* Bushido: al ser bloqueado */
    if (cb.blk.some((x) => x.a === a.id)) {
      const n = kwN(m, 'bushido');
      dp += n;
      dt += n;
    }
  } else {
    const b = cb.blk.find((x) => x.q === q && x.b === m.id);
    if (b) {
      /* Bushido: al bloquear */
      const n = kwN(m, 'bushido');
      dp += n;
      dt += n;
      /* Flanquear: el atacante con Flanquear da -1/-1 a quien lo bloquea y no lo tiene */
      const at = cb.atk.find((x) => x.id === b.a),
        am = at && S.P[at.q].bf.find((z) => z.id === at.id);
      if (am && hasKw(at.q, am, 'flanking') && !hasKw(q, m, 'flanking')) {
        dp -= 1;
        dt -= 1;
      }
    }
  }
  return [dp, dt];
}

const pwr = (q, m) => {
  const d = CACHE[m.c] || {};
  const sp = stPT(m);
  let v = sp ? sp[0] : d.pw != null ? d.pw : d.pt ? d.pt.split('/')[0] : null;
  if (v == null || isNaN(+v)) return 0;
  const ct = m.ct || {};
  return Math.max(0, +v + (ct['+1/+1'] || 0) - (ct['-1/-1'] || 0) + eqBon(q, m)[0] + cbBonus(q, m)[0]);
};
/* ¿tiene la palabra clave? (texto Oracle, concedida hasta fin de turno, equipo/aura o señor: ver keywords.js) */
const kwOf = (q, m, name) => hasKw(q, m, name);

function declareBlock(q, bid, aid) {
  if (S.man || S.ph !== 4 || S.pr || S.ch)
    return deny(q, 'Los bloqueos se declaran en la fase de Combate');
  const cb = S.cb,
    a = cb && cb.atk.find((x) => x.id === aid);
  if (!a) return deny(q, 'Ese atacante ya no está');
  if (a.def !== q) return deny(q, 'Solo el jugador atacado puede bloquear');
  const b = S.P[q].bf.find((z) => z.id === bid);
  if (!b || !isCr(b)) return deny(q, 'Solo las criaturas bloquean');
  if (b.tap) return deny(q, b.c + ' está girada: no puede bloquear');
  if (cb.blk.some((x) => x.b === bid)) return deny(q, b.c + ' ya está bloqueando');
  const att = S.P[a.q].bf.find((z) => z.id === aid);
  const why = att && cantBlockWhy(a.q, att, q, b);
  if (why) return deny(q, b.c + ' no puede bloquear a ' + att.c + ': ' + why);
  cb.blk.push({ q, b: bid, a: aid });
  L(S.P[q].n + ' bloquea a ' + (att ? att.c : '?') + ' con ' + b.c);
  render();
}

/* ¿por qué b (de q) NO puede bloquear al atacante att (de aq)? Devuelve el motivo o '' si puede. */
function cantBlockWhy(aq, att, q, b) {
  const A = (k) => hasKw(aq, att, k),
    B = (k) => hasKw(q, b, k);
  if (A('unblockable')) return 'no puede ser bloqueada';
  if (A('flying') && !B('flying') && !B('reach')) return 'tiene Volar';
  if (A('shadow') !== B('shadow')) return 'Sombra';
  const cols = colorsOfCard(b.c),
    art = /Artifact/.test(info(b.c).t);
  if (A('fear') && !art && !cols.includes('B')) return 'tiene Miedo (solo artefactos o negras)';
  if (A('intimidate') && !art && !colorsOfCard(att.c).some((c) => cols.includes(c)))
    return 'tiene Intimidar (solo artefactos o del mismo color)';
  if (A('skulk') && pwr(q, b) > pwr(aq, att)) return 'tiene Escabullirse (fuerza mayor)';
  if (protFrom(aq, att, b.c)) return 'tiene Protección contra ' + b.c;
  return '';
}

/* Reparto de daño de un paso de combate. first=true: solo criaturas con primer golpe o doble daño;
   first=false: las que no tienen primer golpe y las de doble daño (que golpean otra vez). */
function combatStep(cb, first) {
  const deals = (q, m) => {
    const fs = hasKw(q, m, 'first strike'),
      ds = hasKw(q, m, 'double strike');
    return first ? fs || ds : !fs || ds;
  };
  cb.atk.forEach((a) => {
    const P = S.P[a.q],
      m = P.bf.find((z) => z.id === a.id);
    const bl = cb.blk
      .filter((x) => x.a === a.id)
      .map((x) => ({ q: x.q, m: S.P[x.q].bf.find((z) => z.id === x.b) }))
      .filter((x) => x.m);
    const blocked = cb.blk.some((x) => x.a === a.id);
    /* el atacante reparte su daño */
    if (m && deals(a.q, m)) {
      const pw = pwr(a.q, m),
        dt = hasKw(a.q, m, 'deathtouch'),
        ll = hasKw(a.q, m, 'lifelink'),
        tr = hasKw(a.q, m, 'trample'),
        ds_ = hasKw(a.q, m, 'double strike');
      let left = pw,
        toP = 0,
        dealt = 0;
      /* con Doble daño el segundo golpe se reparte de nuevo (bloqueadores muertos, daño ya recibido): no se reusa el reparto del primero */
      const as = !first && ds_ ? null : cb.as && cb.as[a.id];
      if (!blocked) toP = pw;
      else if (pw > 0 && as) {
        /* reparto elegido por el atacante (dmgDone): lo que sobre del reparto va al jugador solo con Arrollar */
        bl.forEach((b) => {
          const x = Math.min(left, as[b.m.id] | 0);
          if (x <= 0) return;
          if (protFrom(b.q, b.m, m.c)) return L('🔰 ' + b.m.c + ' previene el daño de ' + m.c);
          hurt(a.q, m, b.q, b.m, x);
          left -= x;
          dealt += x;
        });
        if (tr) toP = Math.min(left, as.p | 0);
      } else if (pw > 0) {
        bl.forEach((b) => {
          if (left <= 0) return;
          if (protFrom(b.q, b.m, m.c)) {
            L('🔰 ' + b.m.c + ' previene el daño de ' + m.c);
            return;
          }
          const th = tough(b.q, b.m),
            lethal = dt ? 1 : th == null ? left : Math.max(1, th - (b.m.dmg || 0)),
            x = Math.min(left, lethal);
          hurt(a.q, m, b.q, b.m, x);
          left -= x;
          dealt += x;
        });
        if (tr) toP = left;
      }
      /* ataque a un planeswalker: el daño sin bloquear va a él, no al jugador */
      if (a.pw != null && toP > 0) {
        const z = S.P[a.def].bf.find((x) => x.id === a.pw);
        if (z) {
          ctr(z, 'loy', -toP);
          L('💥 ' + toP + ' de daño a ' + z.c + ' (planeswalker)');
          dealt += toP;
        }
        toP = 0;
      }
      if (toP > 0) {
        const D = S.P[a.def];
        const tx = ((CACHE[m.c] || {}).o || '').match(/^Toxic (\d+)/im);
        if (hasKw(a.q, m, 'infect')) {
          D.psn = (D.psn | 0) + toP;
          L('☣ ' + D.n + ' recibe ' + toP + ' contador(es) de veneno de ' + m.c + ' → ' + D.psn);
        } else lose(a.def, toP, 'combate de ' + m.c);
        if (tx) {
          D.psn = (D.psn | 0) + +tx[1];
          L('☣ ' + D.n + ' recibe ' + tx[1] + ' de veneno (Tóxico) → ' + D.psn);
        }
        dealt += toP;
        if (!hasKw(a.q, m, 'infect') && isCr(m)) {
          /* monarca: quien le hace daño de combate al monarca lo es ahora */
          if (S.ini === a.def && a.q !== a.def && !S.P[a.q].dead) takeInitiative(a.q);
          if (S.mon === a.def && a.q !== a.def && !S.P[a.q].dead) {
            S.mon = a.q;
            L('👑 ' + P.n + ' roba la corona de monarca a ' + D.n, 't');
          }
        }
        const cmc = m.of || real(m.c); /* el comandante transformado sigue contando con su carta de delante */
        if (P.cns.includes(cmc) && !m.tok && D.cd) {
          D.cd[a.q] = D.cd[a.q] || {};
          D.cd[a.q][cmc] = (D.cd[a.q][cmc] || 0) + toP;
        }
      }
      if (ll && dealt > 0) gain(a.q, dealt);
    }
    /* los bloqueadores devuelven el daño */
    bl.forEach((b) => {
      if (!m || !deals(b.q, b.m)) return;
      const bp = pwr(b.q, b.m);
      if (bp <= 0) return;
      if (protFrom(a.q, m, b.m.c)) return L('🔰 ' + m.c + ' previene el daño de ' + b.m.c);
      hurt(b.q, b.m, a.q, m, bp);
      if (hasKw(b.q, b.m, 'lifelink')) gain(b.q, bp);
    });
  });
}

/* Atacantes con Amenaza que tienen un único bloqueador (bloqueo ilegal): [{a, m, b}] */
function menaceBad(cb) {
  const out = [];
  cb.atk.forEach((a) => {
    const m = S.P[a.q].bf.find((z) => z.id === a.id),
      bs = cb.blk.filter((x) => x.a === a.id);
    if (m && bs.length === 1 && hasKw(a.q, m, 'menace')) out.push({ a, m, b: bs[0] });
  });
  return out;
}

/* El defensor retira un bloqueo que declaró (para corregir un bloqueo ilegal, p. ej. contra Amenaza) */
function undoBlock(q, bid) {
  if (S.man || S.ph !== 4 || S.pr || S.ch || !S.cb) return deny(q, 'Solo se retira un bloqueo en la fase de Combate');
  const bl = S.cb.blk.find((x) => x.b === bid && x.q === q);
  if (!bl) return;
  S.cb.blk = S.cb.blk.filter((x) => x !== bl);
  L(S.P[q].n + ' retira un bloqueo');
  render();
}

/* Amenaza: solo se la puede bloquear con 2 o más criaturas; un bloqueo suelto es ilegal y se retira
   (solo para el Dummy: a un jugador humano se le rechaza al pasar de fase, ver nextPhase) */
function fixMenace(cb) {
  cb.atk.forEach((a) => {
    const m = S.P[a.q].bf.find((z) => z.id === a.id),
      bs = cb.blk.filter((x) => x.a === a.id);
    if (m && bs.length === 1 && hasKw(a.q, m, 'menace')) {
      L('🚫 Bloqueo ilegal: ' + m.c + ' tiene Amenaza (hacen falta 2+ bloqueadores)', 'x');
      cb.blk = cb.blk.filter((x) => x !== bs[0]);
    }
  });
}

/* ===== reparto manual del daño del atacante =====
   Sin orden de bloqueadores (reglas actuales): el atacante reparte su fuerza como quiera entre los bloqueadores. Con Arrollar,
   solo puede mandar daño al jugador si cada bloqueador ya tiene el letal. Se pregunta (S.ch 'dmg') cuando hay 2+ bloqueadores
   o Arrollar con algún bloqueador, y el atacante lo controla un humano; el Dummy reparte solo. */
const dmgLethal = (b, dt) => {
  const th = tough(b.q, b.m);
  return dt ? 1 : th == null ? 99 : Math.max(1, th - (b.m.dmg || 0));
};

/* reparto automático: letal a cada bloqueador en orden; lo que sobra, al jugador (Arrollar) o al último bloqueador */
function dmgAuto(ch) {
  const as = { p: 0 };
  let left = ch.pw;
  ch.bl.forEach((b) => {
    const x = Math.min(left, b.lethal);
    as[b.id] = x;
    left -= x;
  });
  if (left > 0) {
    if (ch.tr) as.p = left;
    else if (ch.bl.length) as[ch.bl[ch.bl.length - 1].id] += left;
  }
  return as;
}

function dmgValid(ch, as) {
  if (!as || typeof as !== 'object') return false;
  const ids = ch.bl.map((b) => String(b.id)),
    keys = Object.keys(as);
  if (!keys.every((k) => k === 'p' || ids.includes(k))) return false;
  if (!keys.every((k) => Number.isInteger(as[k]) && as[k] >= 0)) return false;
  const p = as.p | 0,
    tot = ch.bl.reduce((s, b) => s + (as[b.id] | 0), 0) + p;
  if (tot !== ch.pw) return false;
  if (p > 0 && (!ch.tr || ch.bl.some((b) => (as[b.id] | 0) < b.lethal))) return false;
  return true;
}

/* Abre el reparto para los atacantes que lo necesiten. Devuelve true si queda alguna elección pendiente. */
function dmgAsk() {
  const cb = S.cb;
  if (!cb || !cb.atk.length) return false;
  fixMenace(cb);
  cb.as = cb.as || {};
  let any = false;
  cb.atk.forEach((a) => {
    if (cb.as[a.id] || S.P[a.q].owner === 'dummy') return;
    const m = S.P[a.q].bf.find((z) => z.id === a.id),
      bl = cb.blk
        .filter((x) => x.a === a.id)
        .map((x) => ({ q: x.q, m: S.P[x.q].bf.find((z) => z.id === x.b) }))
        .filter((x) => x.m);
    if (!m || !bl.length) return;
    const pw = pwr(a.q, m),
      tr = hasKw(a.q, m, 'trample'),
      dt = hasKw(a.q, m, 'deathtouch');
    if (pw <= 0 || (bl.length < 2 && !tr)) return;
    startCh({
      k: 'dmg',
      q: a.q,
      id: ++uid,
      aid: a.id,
      att: m.c,
      pw,
      tr,
      bl: bl.map((b) => ({ id: b.m.id, c: b.m.c, q: b.q, lethal: Math.min(pw, dmgLethal(b, dt)) })),
    });
    any = true;
  });
  return any;
}

/* El atacante q reparte su daño (as = {idBloqueador: n, p: n al jugador}); null = reparto automático */
function dmgDone(q, aid, as) {
  const ch = S.ch;
  if (!ch || ch.k !== 'dmg' || ch.q !== q || ch.aid !== aid) return;
  if (as == null) as = dmgAuto(ch);
  if (!dmgValid(ch, as)) return deny(q, 'Reparto no válido: reparte exactamente ' + ch.pw + ' (al jugador solo con Arrollar y letal a todos)');
  if (S.cb) (S.cb.as = S.cb.as || {})[aid] = as;
  L(S.P[q].n + ' reparte el daño de ' + ch.att);
  S.ch = S.chq && S.chq.length ? S.chq.shift() : null;
  /* terminado el último reparto, se sigue con el combate */
  if (!S.ch && S.ph === 4 && !S.man) return nextPhase();
  run();
}

function resolveCombat() {
  const cb = S.cb;
  /* los bonos de combate pasan a ser «hasta el final del turno» (m.tb) antes de olvidar quién atacó y bloqueó */
  if (cb && cb.atk.length) {
    const parts = cb.atk
      .map((a) => [a.q, S.P[a.q].bf.find((z) => z.id === a.id)])
      .concat(cb.blk.map((x) => [x.q, S.P[x.q].bf.find((z) => z.id === x.b)]))
      .filter(([, m]) => m);
    const bon = parts.map(([q, m]) => [m, cbBonus(q, m)]);
    bon.forEach(([m, [dp, dt]]) => {
      if (dp || dt) m.tb = [((m.tb || [0, 0])[0] || 0) + dp, ((m.tb || [0, 0])[1] || 0) + dt];
    });
  }
  S.cb = null;
  if (!cb || !cb.atk.length) return;
  fixMenace(cb);
  const anyFirst = cb.atk
    .map((a) => [a.q, S.P[a.q].bf.find((z) => z.id === a.id)])
    .concat(cb.blk.map((x) => [x.q, S.P[x.q].bf.find((z) => z.id === x.b)]))
    .some(([q, m]) => m && (hasKw(q, m, 'first strike') || hasKw(q, m, 'double strike')));
  if (anyFirst) {
    combatStep(cb, true);
    L('⚡ Daño de primer golpe repartido');
    sba();
  }
  combatStep(cb, false);
  L('⚔ Daño de combate repartido');
  sba();
  chk();
}
function cmBlk(q, bid) {
  const cb = S.cb;
  if (!cb) return;
  const it = cb.atk.filter(
    (a) =>
      a.def === q &&
      !cb.blk.some((x) => x.b === bid && x.a === a.id) &&
      S.P[a.q].bf.some((z) => z.id === a.id)
  );
  $('cm').innerHTML =
    '<h5>Bloquear a…</h5>' +
    (it.length
      ? `<div class="zv">${it
          .map((a) => {
            const z = S.P[a.q].bf.find((y) => y.id === a.id);
            return `<div>${cd(z.c, { click: `act('declareBlock',${q},${bid},${a.id});hidePop()`, label: 'Bloquear a ' + z.c, st: '--w:80px' })}<div class="mu">${esc(S.P[a.q].n)}${hasKw(a.q, z, 'menace') ? ' · 👥 2+' : ''}${cantBlockWhy(a.q, z, q, S.P[q].bf.find((y) => y.id === bid)) ? ' · ✖' : ''}</div></div>`;
          })
          .join('')}</div>`
      : '<div class="mu">No hay atacantes</div>') +
    (cb.blk.some((x) => x.b === bid && x.q === q)
      ? `<div class="row"><button class="sm" onclick="act('undoBlock',${q},${bid});hidePop()">Quitar bloqueo</button></div>`
      : '') +
    '<div class="row"><button class="sm" onclick="hidePop()">Cerrar</button></div>';
}
