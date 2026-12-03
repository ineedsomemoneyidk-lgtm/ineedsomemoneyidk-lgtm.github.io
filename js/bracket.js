/* bracket.js — Analizador de Commander Brackets (1–5). Lógica pura: no toca el DOM ni el estado del juego.
   Reglas oficiales (Wizards, sistema «beta»; lista de Game Changers de 53 cartas, actualización del 9-feb-2026):
     1 Exhibition  sin Game Changers, sin masivo de tierras, sin turnos extra, sin combos de 2 cartas
     2 Core        sin Game Changers, sin masivo; turnos extra sueltos (sin encadenar); sin combos de 2 cartas
     3 Upgraded    hasta 3 Game Changers; sin masivo; turnos extra sueltos; sin combos de 2 cartas antes del turno 6
     4 Optimized   sin límites salvo la lista de prohibidas
     5 cEDH        sin límites; mazo de torneo
   Lo que se puede comprobar con reglas (Game Changers, masivo, turnos extra, combos conocidos) fija un MÍNIMO de bracket.
   Lo que es de juicio (1 vs 2, 4 vs 5) se estima con una puntuación de «señales de potencia» y se marca como estimación. */

const BRACKETS = [
  null,
  { n: 1, name: 'Exhibition', es: 'Exhibición' },
  { n: 2, name: 'Core', es: 'Núcleo' },
  { n: 3, name: 'Upgraded', es: 'Mejorado' },
  { n: 4, name: 'Optimized', es: 'Optimizado' },
  { n: 5, name: 'cEDH', es: 'Competitivo' },
];

/* Rutas de EDHREC (/average-decks/<comandante>/<ruta>) por bracket. */
const BRACKET_EDHREC = ['', 'exhibition', 'core', 'upgraded', 'optimized', 'cedh'];

const GAME_CHANGERS = [
  'Ad Nauseam',
  'Ancient Tomb',
  'Aura Shards',
  'Biorhythm',
  "Bolas's Citadel",
  'Braids, Cabal Minion',
  'Chrome Mox',
  'Coalition Victory',
  'Consecrated Sphinx',
  'Crop Rotation',
  'Cyclonic Rift',
  'Demonic Tutor',
  'Drannith Magistrate',
  'Enlightened Tutor',
  'Farewell',
  'Field of the Dead',
  'Fierce Guardianship',
  'Force of Will',
  "Gaea's Cradle",
  'Gamble',
  'Gifts Ungiven',
  'Glacial Chasm',
  'Grand Arbiter Augustin IV',
  'Grim Monolith',
  'Humility',
  'Imperial Seal',
  'Intuition',
  "Jeska's Will",
  "Lion's Eye Diamond",
  'Mana Vault',
  "Mishra's Workshop",
  'Mox Diamond',
  'Mystical Tutor',
  'Narset, Parter of Veils',
  'Natural Order',
  'Necropotence',
  'Notion Thief',
  'Opposition Agent',
  'Orcish Bowmasters',
  'Panoptic Mirror',
  'Rhystic Study',
  'Seedborn Muse',
  "Serra's Sanctum",
  'Smothering Tithe',
  'Survival of the Fittest',
  "Teferi's Protection",
  'Tergrid, God of Fright',
  "Thassa's Oracle",
  'The One Ring',
  'The Tabernacle at Pendrell Vale',
  'Underworld Breach',
  'Vampiric Tutor',
  'Worldly Tutor',
];

/* Normaliza nombres: minúsculas, sin acentos, comillas rectas, solo la cara frontal de las cartas dobles. */
const bnorm = (n) =>
  String(n || '')
    .split(' // ')[0]
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’‘]/g, "'")
    .trim();

const GC_SET = new Set(GAME_CHANGERS.map(bnorm));

/* Destrucción masiva de tierras (curada) + patrón de texto «destroy/exile all lands». */
const MLD_NAMES = [
  'Armageddon',
  'Ravages of War',
  'Catastrophe',
  'Jokulhaups',
  'Obliterate',
  'Decree of Annihilation',
  'Devastation',
  'Ruination',
  'Sunder',
  'Boom // Bust',
  'Impending Disaster',
  'Apocalypse',
  'Wildfire',
  'Global Ruin',
  'Cataclysm',
  'Tectonic Break',
  'Burning of Xinye',
  'Epicenter',
].map(bnorm);
const MLD_RX = /(destroy|exile|return) (all|each) (nonbasic )?lands?\b/i;

/* Cartas de maná rápido que definen mazos de alto potencial (Sol Ring está en casi todos los precon: no cuenta). */
const FAST_MANA = [
  'Mana Crypt',
  'Mana Vault',
  'Grim Monolith',
  'Chrome Mox',
  'Mox Diamond',
  'Mox Opal',
  'Mox Amber',
  'Mox Pearl',
  'Mox Sapphire',
  'Mox Jet',
  'Mox Ruby',
  'Mox Emerald',
  'Jeweled Lotus',
  'Lotus Petal',
  'Lotus Bloom',
  "Lion's Eye Diamond",
  'Ancient Tomb',
  "Mishra's Workshop",
  "Gaea's Cradle",
  'Dockside Extortionist',
  'Basalt Monolith',
  'Simian Spirit Guide',
  'Elvish Spirit Guide',
  'Manamorphose',
  'Mental Misstep',
].map(bnorm);
const FAST_SET = new Set(FAST_MANA);

/* Combos de 2 cartas conocidos (infinitos o que ganan al instante). Curado, no exhaustivo. */
const COMBOS = [
  ["Thassa's Oracle", 'Demonic Consultation'],
  ["Thassa's Oracle", 'Tainted Pact'],
  ['Laboratory Maniac', 'Demonic Consultation'],
  ['Laboratory Maniac', 'Tainted Pact'],
  ['Jace, Wielder of Mysteries', 'Demonic Consultation'],
  ['Jace, Wielder of Mysteries', 'Tainted Pact'],
  ['Hermit Druid', "Thassa's Oracle"],
  ['Hermit Druid', 'Laboratory Maniac'],
  ['Kiki-Jiki, Mirror Breaker', 'Zealous Conscripts'],
  ['Kiki-Jiki, Mirror Breaker', 'Pestermite'],
  ['Kiki-Jiki, Mirror Breaker', 'Deceiver Exarch'],
  ['Kiki-Jiki, Mirror Breaker', 'Felidar Guardian'],
  ['Kiki-Jiki, Mirror Breaker', 'Restoration Angel'],
  ['Kiki-Jiki, Mirror Breaker', 'Village Bell-Ringer'],
  ['Splinter Twin', 'Pestermite'],
  ['Splinter Twin', 'Deceiver Exarch'],
  ['Felidar Guardian', 'Saheeli Rai'],
  ['Heliod, Sun-Crowned', 'Walking Ballista'],
  ['Exquisite Blood', 'Sanguine Bond'],
  ['Basalt Monolith', 'Rings of Brighthearth'],
  ['Basalt Monolith', 'Mesmeric Orb'],
  ['Isochron Scepter', 'Dramatic Reversal'],
  ['Thopter Foundry', 'Sword of the Meek'],
  ['Dualcaster Mage', 'Twinflame'],
  ['Dualcaster Mage', 'Heat Shimmer'],
  ['Dualcaster Mage', 'Molten Duplication'],
  ['Devoted Druid', 'Vizier of Remedies'],
  ['Peregrine Drake', 'Deadeye Navigator'],
  ['Palinchron', 'Deadeye Navigator'],
  ['Peregrine Drake', 'Presence of Gond'],
  ['Midnight Guard', 'Presence of Gond'],
  ['Karmic Guide', 'Reveillark'],
  ['Saffi Eriksdotter', 'Reveillark'],
  ['Niv-Mizzet, Parun', 'Curiosity'],
  ['Niv-Mizzet, the Firemind', 'Curiosity'],
  ['Niv-Mizzet, Parun', 'Ophidian Eye'],
  ['Godo, Bandit Warlord', 'Helm of the Host'],
  ['Dockside Extortionist', 'Temur Sabertooth'],
  ['Bloom Tender', 'Freed from the Real'],
  ['Pili-Pala', 'Freed from the Real'],
  ['Time Sieve', 'Thopter Foundry'],
  ['Food Chain', 'Misthollow Griffin'],
  ['Food Chain', 'Eternal Scourge'],
].map((p) => p.map(bnorm));

const EXTRA_RX =
  /\b(takes?|get|gets|have|has) (an|one|two|three|\d+) extra turns?\b|\bextra turns? after this one\b/i;

const txt = (c) => (c && c.o) || '';

/* Un tutor es buscar en la biblioteca algo que NO sea una tierra (las que buscan tierras son maná, no tutores). */
function isTutor(c) {
  const m = txt(c).match(/search your library for ([^.;\n]*)/i);
  if (!m) return false;
  if (/\bland\b|\blands\b|\bplains\b|\bisland\b|\bswamp\b|\bmountain\b|\bforest\b/i.test(m[1]))
    return false;
  return true;
}

const isExtra = (c) => EXTRA_RX.test(txt(c));
const isMld = (n, c) => MLD_NAMES.includes(bnorm(n)) || MLD_RX.test(txt(c));
const isGc = (n, c) => !!(c && c.gc) || GC_SET.has(bnorm(n));

/* cards: [{n, q}] (la lista sin comandantes), cmds: ['Comandante', 'Segundo'], get: n → datos de carta (CACHE).
   Devuelve el análisis completo. */
function analyzeBracket(cards, cmds, get) {
  const look = get || (() => ({}));
  const all = []
    .concat((cmds || []).filter(Boolean).map((n) => ({ n, q: 1, cmd: true })))
    .concat(cards || []);
  const uniq = [];
  const seen = new Set();
  all.forEach((c) => {
    const k = bnorm(c.n);
    if (!seen.has(k)) {
      seen.add(k);
      uniq.push(c);
    }
  });
  const gc = [],
    mld = [],
    extra = [],
    tutors = [],
    fast = [];
  uniq.forEach((c) => {
    const d = look(c.n) || {};
    if (isGc(c.n, d)) gc.push(c.n);
    if (isMld(c.n, d)) mld.push(c.n);
    if (isExtra(d)) extra.push(c.n);
    if (isTutor(d)) tutors.push(c.n);
    if (FAST_SET.has(bnorm(c.n))) fast.push(c.n);
  });
  const has = new Set(uniq.map((c) => bnorm(c.n)));
  const mv = (n) => Math.round((look(n) || {}).cost || 0);
  const combos = COMBOS.filter(([a, b]) => has.has(a) && has.has(b)).map(([a, b]) => {
    const na = uniq.find((c) => bnorm(c.n) === a).n,
      nb = uniq.find((c) => bnorm(c.n) === b).n;
    return { cards: [na, nb], early: mv(na) + mv(nb) <= 7 };
  });

  /* --- mínimo por reglas --- */
  const why = [];
  let min = 1;
  const need = (b, t) => {
    if (b > min) min = b;
    why.push({ b, t });
  };
  if (gc.length >= 4) need(4, gc.length + ' Game Changers (el bracket 3 admite hasta 3)');
  else if (gc.length >= 1)
    need(
      3,
      gc.length +
        ' Game Changer' +
        (gc.length > 1 ? 's' : '') +
        ' (los brackets 1–2 no admiten ninguno)'
    );
  if (mld.length) need(4, 'Destrucción masiva de tierras: ' + mld.join(', '));
  if (extra.length >= 4)
    need(4, extra.length + ' cartas de turno extra (probable encadenado, no permitido en 2–3)');
  else if (extra.length)
    need(2, 'Turnos extra (' + extra.join(', ') + '): no se admiten en el bracket 1');
  combos.forEach((c) =>
    need(
      c.early ? 4 : 3,
      'Combo de 2 cartas ' + (c.early ? 'temprano' : 'tardío') + ': ' + c.cards.join(' + ')
    )
  );

  /* --- señales de potencia (juicio): sirven para decidir 1/2, 2/3 y 4/5 --- */
  const sig = {
    tutors: tutors.length,
    fast: fast.length,
    gc: gc.length,
    extra: extra.length,
    combos: combos.length,
  };
  const score = sig.tutors + 1.5 * sig.fast + 2 * sig.gc + sig.extra + 2 * sig.combos;
  let bracket = min,
    estimated = false;
  if (min <= 2) {
    // Sin GC ni combos: ¿precon-like (2) o claramente por encima (3)? ¿tan suave que es 1?
    if (score >= 8) {
      bracket = 3;
      estimated = true;
      why.push({
        b: 3,
        t: 'Muchas señales de potencia sin Game Changers (tutores / maná rápido)',
        soft: 1,
      });
    } else if (min === 1 && score <= 1) {
      bracket = 1;
      estimated = true;
    } else bracket = Math.max(2, min);
  } else if (min === 3 && score >= 14) {
    bracket = 4;
    estimated = true;
    why.push({
      b: 4,
      t: 'Densidad de tutores, maná rápido y Game Changers propia de un mazo optimizado',
      soft: 1,
    });
  } else if (min === 4 && gc.length >= 6 && fast.length >= 4 && tutors.length >= 4) {
    bracket = 5;
    estimated = true;
    why.push({ b: 5, t: 'Perfil competitivo: muchos GC, maná rápido y tutores', soft: 1 });
  }
  const B = BRACKETS[bracket];
  return {
    bracket,
    name: B.name,
    es: B.es,
    min,
    estimated,
    gc,
    mld,
    extra,
    tutors,
    fast,
    combos,
    score,
    why,
    ok3: gc.length <= 3 && !mld.length,
  };
}

/* ¿Encaja el mazo en el bracket objetivo? Devuelve las razones por las que lo supera (vacío = encaja). */
function bracketIssues(an, target) {
  if (!target) return [];
  return an.why.filter((w) => !w.soft && w.b > target).map((w) => w.t);
}

/* Etiqueta corta: «3 · Upgraded». */
const bracketLabel = (n) => (BRACKETS[n] ? n + ' · ' + BRACKETS[n].name : '—');
