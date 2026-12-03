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
};

/* palabras clave sin parámetros que se reconocen tal cual en una línea de texto */
const KW_PLAIN =
  /^(flying|reach|first strike|double strike|deathtouch|lifelink|trample|menace|hexproof|shroud|indestructible|haste|vigilance|defender|flash|fear|intimidate|skulk|shadow)$/;
/* «Trample over planeswalkers»…: cuenta como la palabra base. «Hexproof from white» va aparte (lista hx) */
const KW_BASE = /^(trample)\b/;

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
    const ok = toks.every((t) => KW_PLAIN.test(t) || KW_BASE.test(t));
    if (!ok) return;
    toks.forEach((t) => out.kw.push(KW_PLAIN.test(t) ? t : t.match(KW_BASE)[1]));
  });
  return out;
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
  add(kwText((CACHE[m.c] || {}).o || ''));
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
  if (!tg || tg.t !== 'b' || tg.q === q || !S.P[tg.q]) return r;
  const z = S.P[tg.q].bf.find((x) => x.id === tg.id);
  if (!z) return r;
  r.src = z.c;
  wardCosts(tg.q, z).forEach((c) => {
    const mm = c.match(/^((?:\{[^}]+\})+)$/),
      lf = c.match(/^pay (\d+) life$/i);
    if (mm) r.mana += mm[1];
    else if (lf) r.life += +lf[1];
    else r.other.push(c);
  });
  return r;
}
const wardLog = (p, w) => {
  if (w.life) lose(S.P.indexOf(p), w.life, 'Resguardo de ' + w.src);
  w.other.forEach((c) => L('🔒 Resguardo de ' + w.src + ': ' + p.n + ' debe pagar «' + c + '» a mano o el hechizo/habilidad se anula', 't'));
  if (w.mana) L('🔒 Resguardo de ' + w.src + ': ' + p.n + ' pagó ' + w.mana + ' extra');
};
