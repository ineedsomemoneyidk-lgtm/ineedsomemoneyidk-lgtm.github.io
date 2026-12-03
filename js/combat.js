/* combat.js — Ataques, bloqueos, daño y estado-based (criaturas con daño letal). */

const tough = (q, m) => {
  const d = CACHE[m.c] || {};
  let t = d.tg != null ? d.tg : d.pt ? d.pt.split('/')[1] : null;
  if (t == null || isNaN(+t)) return null;
  const ct = m.ct || {};
  return +t + (ct['+1/+1'] || 0) - (ct['-1/-1'] || 0) + eqBon(q, m)[1];
};

let SBA = 0;

function sba() {
  if (SBA) return;
  SBA = 1;
  try {
    S.P.forEach((pp, qi) =>
      pp.bf.slice().forEach((m) => {
        const t = info(m.c).t;
        if (/Creature/.test(t)) {
          const th = tough(qi, m);
          if (th != null && (th <= 0 || ((m.dmg || 0) >= th && !hasKw(qi, m, 'indestructible'))))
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

function dmgTo(q, tg, n, src) {
  if (!tg) return;
  if (tg.t === 'p') {
    lose(tg.q, n, 'daño');
    return;
  }
  const z = S.P[tg.q].bf.find((x) => x.id === tg.id);
  if (!z) return;
  if (protFrom(tg.q, z, src)) return L('🔰 ' + z.c + ' previene el daño (Protección)');
  if (/Planeswalker/.test(info(z.c).t) && !/Creature/.test(info(z.c).t)) {
    ctr(z, 'loy', -n);
  } else z.dmg = (z.dmg || 0) + n;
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
  if (!/Creature/.test(d.t)) return deny(q, m.c + ' no es una criatura');
  if (m.tap) return deny(q, m.c + ' está girada: no puede atacar');
  if (hk(q, m, 'def')) return deny(q, m.c + ' tiene Defensor');
  if (m.tc === (p.tn | 0) && !hk(q, m, 'haste'))
    return deny(q, m.c + ' tiene mal de invocación (no puede atacar este turno)');
  if (!hk(q, m, 'vig')) {
    m.tap = true;
    m.tt = Date.now();
  }
  (S.cb = S.cb || { atk: [], blk: [] }).atk.push({ q, id, def: tgt(q) });
  L(p.n + ' ataca con ' + m.c);
  emit({ type: 'attack', p: q, c: m.c, id });
  run();
}

/* ===== bloqueos y daño de combate =====
   Flujo: el jugador activo ataca (fase de Combate) → los defensores bloquean desde el menú de la carta →
   al pasar de fase se reparte el daño. Con daño de primer golpe/doble; sin asignación manual de daño. */
const pwr = (q, m) => {
  const d = CACHE[m.c] || {};
  let v = d.pw != null ? d.pw : d.pt ? d.pt.split('/')[0] : null;
  if (v == null || isNaN(+v)) return 0;
  const ct = m.ct || {};
  return Math.max(0, +v + (ct['+1/+1'] || 0) - (ct['-1/-1'] || 0) + eqBon(q, m)[0]);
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
  if (!b || !/Creature/.test(info(b.c).t)) return deny(q, 'Solo las criaturas bloquean');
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
        tr = hasKw(a.q, m, 'trample');
      let left = pw,
        toP = 0,
        dealt = 0;
      if (!blocked) toP = pw;
      else if (pw > 0) {
        bl.forEach((b) => {
          if (left <= 0) return;
          if (protFrom(b.q, b.m, m.c)) {
            L('🔰 ' + b.m.c + ' previene el daño de ' + m.c);
            return;
          }
          const th = tough(b.q, b.m),
            lethal = dt ? 1 : th == null ? left : Math.max(1, th - (b.m.dmg || 0)),
            x = Math.min(left, lethal);
          b.m.dmg = (b.m.dmg || 0) + x;
          if (dt && x > 0) b.m.dmg = Math.max(b.m.dmg, th || 1);
          left -= x;
          dealt += x;
        });
        if (tr) toP = left;
      }
      if (toP > 0) {
        lose(a.def, toP, 'combate de ' + m.c);
        dealt += toP;
        const D = S.P[a.def];
        if (P.cns.includes(m.c) && D.cd) {
          D.cd[a.q] = D.cd[a.q] || {};
          D.cd[a.q][m.c] = (D.cd[a.q][m.c] || 0) + toP;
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
      m.dmg = (m.dmg || 0) + bp;
      if (hasKw(b.q, b.m, 'deathtouch')) m.dmg = Math.max(m.dmg, tough(a.q, m) || 1);
      if (hasKw(b.q, b.m, 'lifelink')) gain(b.q, bp);
    });
  });
}

function resolveCombat() {
  const cb = S.cb;
  S.cb = null;
  if (!cb || !cb.atk.length) return;
  /* Amenaza: solo se la puede bloquear con 2 o más criaturas; un bloqueo suelto es ilegal y se retira */
  cb.atk.forEach((a) => {
    const m = S.P[a.q].bf.find((z) => z.id === a.id),
      bs = cb.blk.filter((x) => x.a === a.id);
    if (m && bs.length === 1 && hasKw(a.q, m, 'menace')) {
      L('🚫 Bloqueo ilegal: ' + m.c + ' tiene Amenaza (hacen falta 2+ bloqueadores)', 'x');
      cb.blk = cb.blk.filter((x) => x !== bs[0]);
    }
  });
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
    '<div class="row"><button class="sm" onclick="hidePop()">Cerrar</button></div>';
}
