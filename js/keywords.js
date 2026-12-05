/* keywords.js — Habilidades de palabra clave (Volar, Arrollar, Antimaleficio, Indestructible…).
   Un único punto de verdad: hasKw(q, m, 'hexproof') responde si la criatura/permanente m (del jugador q) tiene la
   habilidad, venga de donde venga:
     · su propio texto Oracle (solo líneas que son una lista de palabras clave; el texto recordatorio se ignora),
     · «hasta el final del turno» (m.kg, ver doPump),
     · un equipo o aura pegado («Equipped creature has flying, haste»),
     · un efecto estático de otro permanente («Creatures you control have vigilance», «Other creatures you control have…»).
   Va antes que targeting.js y combat.js; no depende de ningún módulo posterior al cargarse. */

/* nombre canónico (inglés, minúsculas) → etiqueta en español e icono para la interfaz */
const KW_INFO = {
  flying: ['Volar', '🪽'],
  reach: ['Alcance', '🏹'],
  'first strike': ['Daño de primer golpe', '⚡'],
  'double strike': ['Doble daño', '⚡⚡'],
  deathtouch: ['Toque mortal', '☠'],
  lifelink: ['Vínculo vital', '💗'],
  trample: ['Arrollar', '🐗'],
  menace: ['Amenaza', '👥'],
  hexproof: ['Antimaleficio', '🛡'],
  shroud: ['Velo', '🫥'],
  indestructible: ['Indestructible', '💎'],
  haste: ['Prisa', '💨'],
  vigilance: ['Vigilancia', '👁'],
  defender: ['Defensor', '🧱'],
  flash: ['Destello', '✨'],
  fear: ['Miedo', '😱'],
  intimidate: ['Intimidar', '😠'],
  skulk: ['Escabullirse', '🥷'],
  shadow: ['Sombra', '👤'],
  unblockable: ['No se puede bloquear', '🚫'],
  ward: ['Resguardo', '🔒'],
  protection: ['Protección', '🔰'],
  infect: ['Infectar', '☣'],
  wither: ['Marchitar', '🥀'],
  prowess: ['Destreza', '🥋'],
  exalted: ['Exaltado', '🌟'],
  'battle cry': ['Grito de guerra', '📣'],
  melee: ['Melé', '⚔'],
  flanking: ['Flanquear', '🗡'],
  bushido: ['Bushido', '🎌'],
  undying: ['Imperecedero', '♻'],
  persist: ['Persistir', '🔁'],
  afterlife: ['Más allá de la muerte', '👻'],
};

/* palabras clave sin parámetros que se reconocen tal cual en una línea de texto */
const KW_PLAIN =
  /^(flying|reach|first strike|double strike|deathtouch|lifelink|trample|menace|hexproof|shroud|indestructible|haste|vigilance|defender|flash|fear|intimidate|skulk|shadow|infect|wither|prowess|exalted|battle cry|melee|flanking|undying|persist)$/;
/* «Trample over planeswalkers»…: cuenta como la palabra base. «Hexproof from white» va aparte (lista hx) */
const KW_BASE = /^(trample)\b/;
/* palabras clave con número («Bushido 2», «Afterlife 3»): se guarda la palabra y el número se lee con kwN */
const KW_NUM = /^(bushido|afterlife)\s+\d+$/;

const KW_COLOR = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };

const stripRem = (o) => (o || '').replace(/\([^)]*\)/g, '');

/* Palabras clave de una línea de Oracle. Devuelve {kw:[…], ward:[…], prot:[…]}; una línea que mezcla palabras clave
   con otras cosas («Whenever ~ attacks, target creature gains flying») no aporta nada. */
function kwFromText(txt) {
  const out = { kw: [], ward: [], prot: [], hx: [] };
  (txt || '').split('\n').forEach((line) => {
    line = line.trim().replace(/\.$/, '');
    if (!line) return;
    /* «Protection from red and from blue», «Ward—Pay 3 life» van enteras: no se parten por comas internas */
    let m = line.match(/^protection from (.+)$/i);
    if (m) {
      out.kw.push('protection');
      m[1]
        .split(/,\s*(?:and )?|\s+and\s+(?=from\b)|\s+and\s+/i)
        .forEach((x) => out.prot.push(x.replace(/^from\s+/i, '').trim().toLowerCase()));
      return;
    }
    m = line.match(/^hexproof from (.+)$/i);
    if (m) {
      out.kw.push('hexproof from');
      m[1].split(/,\s*(?:and )?|\s+and\s+/i).forEach((x) => out.hx.push(x.trim().toLowerCase()));
      return;
    }
    m = line.match(/^ward\s*(?:[—–-]\s*|\s)(.+)$/i);
    if (m) {
      out.kw.push('ward');
      out.ward.push(m[1].trim());
      return;
    }
    const toks = line
      .split(/,\s*(?:and\s+)?|\s+and\s+/i)
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean);
    const ok = toks.every((t) => KW_PLAIN.test(t) || KW_BASE.test(t) || KW_NUM.test(t));
    if (!ok) return;
    toks.forEach((t) => out.kw.push(KW_NUM.test(t) ? t.split(/\s+/)[0] : KW_PLAIN.test(t) ? t : t.match(KW_BASE)[1]));
  });
  return out;
}


/* ===== Naves (Station) y Vehículos (Crew) =====
   Station: «STATION 3+ / Flying / 4/4»: con N o más contadores de carga (m.ct.chg) la nave tiene esas palabras clave y,
   si el tramo trae fuerza/resistencia, es una criatura artefacto. Crew: m.crw = turno en que fue tripulado (hasta fin de turno). */
const ST_HDR = /^(?:STATION\s+)?(\d+)\+\s*(?:[|—–-]\s*)?(.*)$/i;
const _stMemo = {};
function stTiers(c) {
  const o = stripRem((CACHE[c] || {}).o || '');
  if (!/(^|\n)STATION\s+\d+\+/i.test(o)) return [];
  if (_stMemo[o]) return _stMemo[o];
  const tiers = [];
  let cur = null;
  const feed = (t, ln) => {
    ln = ln.trim().replace(/\.$/, '');
    if (!ln) return;
    const pt = ln.match(/^(\d+)\/(\d+)$/);
    if (pt) return (t.pt = [+pt[1], +pt[2]]);
    const k = kwFromText(ln);
    k.kw.forEach((x) => t.k.kw.push(x));
    ['ward', 'prot', 'hx'].forEach((f) => k[f].forEach((x) => t.k[f].push(x)));
  };
  o.split('\n').forEach((line) => {
    const h = line.trim().match(ST_HDR);
    if (h && /^STATION/i.test(line.trim())) {
      cur = { n: +h[1], pt: null, k: { kw: [], ward: [], prot: [], hx: [] } };
      tiers.push(cur);
      if (h[2]) feed(cur, h[2]);
    } else if (cur) feed(cur, line);
  });
  return (_stMemo[o] = tiers);
}
/* el texto sin los tramos de Station (para que sus palabras clave no valgan siempre) */
function stBase(o) {
  const i = o.search(/(^|\n)\s*STATION\s+\d+\+/i);
  return i < 0 ? o : o.slice(0, i);
}
/* [fuerza, resistencia] del tramo de Station activo, o null */
function stPT(m) {
  if (!m || !(m.ct || {}).chg) return null;
  const n = m.ct.chg | 0,
    t = stTiers(m.c).filter((x) => x.pt && x.n <= n);
  return t.length ? t[t.length - 1].pt : null;
}
/* ¿m es una criatura ahora? Tipo impreso, Vehículo tripulado este turno o Nave con su tramo activo */
const isCr = (m) => !!m && (/Creature/.test((info(m.c) || {}).t || '') || !!m.crw || !!stPT(m));
/* número de una palabra clave con parámetro («Bushido 2», «Afterlife 3»); suma si aparece varias veces */
function kwN(m, name) {
  const o = stripRem(stBase((CACHE[m.c] || {}).o || ''));
  let n = 0;
  o.split('\n').forEach((ln) => {
    const r = ln.trim().match(new RegExp('^' + name + '\\s+(\\d+)\\b', 'i'));
    if (r) n += +r[1];
  });
  return n;
}

const _kwMemo = {};
const kwText = (o) => (_kwMemo[o] = _kwMemo[o] || kwFromText(stripRem(o)));

/* «Equipped creature has flying and first strike» / «Enchanted creature gets +1/+1 and has …» → palabras clave */
function kwGrants(o, re) {
  const out = { kw: [], ward: [], prot: [], hx: [] };
  const m = stripRem(o).match(re);
  if (!m) return out;
  m[1]
    .split('\n')[0]
    .replace(/\.$/, '')
    .split(/,\s*(?:and\s+)?|\s+and\s+/i)
    .map((x) => x.trim().toLowerCase())
    .forEach((t) => {
      if (KW_PLAIN.test(t)) out.kw.push(t);
      else if (KW_BASE.test(t)) out.kw.push(t.match(KW_BASE)[1]);
    });
  return out;
}
const RE_ATT = /(?:Equipped|Enchanted) creature (?:gets [+-]\d+\/[+-]\d+ and )?(?:has|gains) ([^.\n"“]+)/i;
const RE_ATT_NOBLOCK = /(?:Equipped|Enchanted) creature can't be blocked/i;
const RE_LORD = /(?:^|\n)(Other )?creatures you control (?:have|gain) ([^.\n"“]+)/gi;
const RE_ALL = /(?:^|\n)(?:All|Each) creatures? (?:have|has) ([^.\n"“]+)/gi;

/* Todas las palabras clave de m, con detalle: {set:Set, ward:[…], prot:[…]} (se calcula en cada llamada: depende
   del estado de la mesa; es barato porque el texto de cada carta se analiza una sola vez) */
function kwAll(q, m) {
  const set = new Set(),
    ward = [],
    prot = [],
    hx = [],
    add = (r) => {
      r.kw.forEach((k) => set.add(k));
      r.ward.forEach((w) => ward.push(w));
      r.prot.forEach((p) => prot.push(p));
      r.hx.forEach((p) => hx.push(p));
    };
  if (!m) return { set, ward, prot, hx };
  const P = S && S.P && S.P[q];
  add(kwText(stBase((CACHE[m.c] || {}).o || '')));
  stTiers(m.c).forEach((t) => {
    if (t.n <= ((m.ct || {}).chg | 0)) add(t.k);
  });
  (m.kg || []).forEach((k) => set.add(k));
  if (m.ug) m.ug.forEach((k) => set.add(k));
  if (P) {
    P.bf.forEach((e) => {
      const o = (CACHE[e.c] || {}).o || '';
      if (e.att === m.id) {
        add(kwGrants(o, RE_ATT));
        if (RE_ATT_NOBLOCK.test(o)) set.add('unblockable');
      }
      RE_LORD.lastIndex = 0;
      let r;
      while ((r = RE_LORD.exec(stripRem(o)))) {
        if (r[1] && e.id === m.id) continue;
        add(kwGrants('Equipped creature has ' + r[2], RE_ATT));
      }
    });
  }
  /* «All creatures have…» afecta a todas, también a las rivales */
  (S && S.P ? S.P : []).forEach((pp) =>
    pp.bf.forEach((e) => {
      const o = stripRem((CACHE[e.c] || {}).o || '');
      RE_ALL.lastIndex = 0;
      let r;
      while ((r = RE_ALL.exec(o))) add(kwGrants('Equipped creature has ' + r[1], RE_ATT));
    })
  );
  if (/(^|\n)(?:~|This creature) can't be blocked\.?(\n|$)/i.test(((CACHE[m.c] || {}).o || '').split(m.c).join('~')))
    set.add('unblockable');
  return { set, ward, prot, hx };
}

/* ¿m (de q) tiene la palabra clave k? */
const hasKw = (q, m, k) => !!m && kwAll(q, m).set.has(k);

/* Colores de una carta por su coste de maná; sin coste (fichas, tierras) usa su identidad de color */
function colorsOfCard(name) {
  const d = CACHE[name] || {},
    s = new Set();
  (d.mc || '').replace(/\{([^}]+)\}/g, (_, x) => x.split(/[\/]/).forEach((c) => /^[WUBRG]$/.test(c) && s.add(c)));
  if (!s.size && !d.mc) (d.ci || []).forEach((c) => s.add(c));
  return [...s];
}

/* ¿la carta src (por nombre) encaja con alguna cualidad de la lista («red», «creatures», «everything»…)? */
function srcMatches(list, src) {
  if (!src || !list.length) return false;
  const d = CACHE[src] || {},
    cols = colorsOfCard(src),
    t = (d.t || '').toLowerCase();
  return list.some((p) => {
    if (/^(everything|all)$/.test(p)) return true;
    if (/^(all colors|each color)$/.test(p)) return cols.length > 0;
    if (/^monocolou?red$/.test(p)) return cols.length === 1;
    if (/^multicolou?red$/.test(p)) return cols.length > 1;
    if (/^colorless$/.test(p)) return cols.length === 0;
    const c = KW_COLOR[p.replace(/ (creatures|spells|permanents)$/, '')];
    if (c) return cols.includes(c);
    /* «creatures», «artifacts», «Vampires»… contra el tipo de la fuente */
    const w = p.replace(/s$/, '').replace(/[^a-z ]/g, '');
    return !!w && new RegExp('\\b' + w + '\\b', 'i').test(t);
  });
}

/* ¿m tiene protección contra la carta src? */
const protFrom = (q, m, src) => !!m && !!src && srcMatches(kwAll(q, m).prot, src);

/* ¿m (de zq) no puede ser objetivo del jugador q (desde la carta src, si se conoce)?
   Velo: nadie. Antimaleficio: solo sus rivales. Protección: de fuentes que coincidan. */
function untargetable(q, m, zq, src) {
  const a = kwAll(zq, m);
  return (
    a.set.has('shroud') ||
    (zq !== q && a.set.has('hexproof')) ||
    (zq !== q && srcMatches(a.hx, src)) ||
    srcMatches(a.prot, src)
  );
}

/* Costes de Resguardo (ward) de m: «{2}», «Pay 3 life»… */
const wardCosts = (q, m) => kwAll(q, m).ward;

/* Para la interfaz: [['flying', 'Volar', '🪽'], …] en orden fijo */
function kwBadges(q, m) {
  const { set } = kwAll(q, m);
  return Object.keys(KW_INFO)
    .filter((k) => set.has(k) && k !== 'flash')
    .map((k) => [k, KW_INFO[k][0], KW_INFO[k][1]]);
}

/* Resguardo (ward): lo que cuesta apuntar a un permanente rival que lo tiene. Maná genérico/de color → se suma al coste
   del hechizo o habilidad; «Pay N life» → vida; el resto (descartar, sacrificar…) solo se avisa en el registro. */
function wardTax(q, tg) {
  const r = { mana: '', life: 0, other: [], src: '' };
  /* 0.8.9.1 · con varios objetivos (tg.by) se suma el Resguardo de cada permanente rival distinto, una sola vez cada uno */
  const seen = new Set(),
    all = tg && tg.by ? Object.values(tg.by) : [tg],
    srcs = [];
  all.forEach((t) => {
    if (!t || t.t !== 'b' || t.q === q || !S.P[t.q] || seen.has(t.q + ':' + t.id)) return;
    seen.add(t.q + ':' + t.id);
    const z = S.P[t.q].bf.find((x) => x.id === t.id);
    if (!z) return;
    srcs.push(z.c);
    wardCosts(t.q, z).forEach((c) => {
      const mm = c.match(/^((?:\{[^}]+\})+)$/),
        lf = c.match(/^pay (\d+) life$/i);
      if (mm) r.mana += mm[1];
      else if (lf) r.life += +lf[1];
      else r.other.push(c);
    });
  });
  r.src = srcs.join(', ');
  return r;
}
const wardLog = (p, w) => {
  if (w.life) lose(S.P.indexOf(p), w.life, 'Resguardo de ' + w.src);
  w.other.forEach((c) => L('🔒 Resguardo de ' + w.src + ': ' + p.n + ' debe pagar «' + c + '» a mano o el hechizo/habilidad se anula', 't'));
  if (w.mana) L('🔒 Resguardo de ' + w.src + ': ' + p.n + ' pagó ' + w.mana + ' extra');
};
