/* parser.js — Texto Oracle → efectos, habilidades y palabras clave (+ base de efectos y correcciones). */

let PAR = {};

/* Versión del intérprete: sube al cambiar lo que parse() devuelve, para descartar lo ya guardado en caché. */
const PV = 21; /* 18 (0.8.9): «you draw X and you lose Y life» -> loseme; fuerza a re-parsear las cartas guardadas */

/* ===== ORACLE TEXT → TRIGGERS ===== */
const NUM = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

const NN = (x) => (NUM[x] != null ? NUM[x] : +x || 0);

/* «deals X damage to <objetivo>» → efecto con X. Mismos objetivos que el daño fijo; los modificadores
   (attacking, tapped, nonblack…) no se filtran, igual que en el daño fijo. */
function xDmgFx(ph) {
  if (/^each opponent\b/.test(ph)) return 'dmgopp X';
  if (/^each creature and each player\b/.test(ph)) return 'dmgall X';
  if (/^each creature(?! you control| and each| with)/.test(ph)) return 'dmgeach X';
  if (/^(?:any target|any other target|target creature or player|target player or creature|target creature or planeswalker|target planeswalker or creature)\b/.test(ph))
    return 'dmgany X any';
  if (/^target (?:player|opponent)\b/.test(ph)) return 'dmgtarget X';
  const t =
    /^target (?:(?:attacking|blocking|tapped|untapped|nonblack|nonwhite|nonred|nonblue|nongreen|nonartifact|nonland|nonlegendary|nonhuman|flying)(?: or blocking)? )*(artifact creature|enchantment creature|creature|planeswalker)\b/.exec(
      ph
    );
  if (!t) {
    /* permanentes que no son criatura («target artifact…»): se pueden elegir aunque el daño no les haga nada útil */
    const o = /^target (artifact|enchantment|land|permanent)(?: or (creature|planeswalker))?\b/.exec(ph);
    if (!o) return null;
    const cap = (w) => w[0].toUpperCase() + w.slice(1);
    return 'dmgany X ' + (o[1] === 'permanent' ? 'permanent' : cap(o[1]) + (o[2] ? '|' + cap(o[2]) : ''));
  }
  const ty = { 'artifact creature': 'Artifact.*Creature', 'enchantment creature': 'Enchantment.*Creature', creature: 'creature', planeswalker: 'Planeswalker' }[t[1]];
  return 'dmgany X ' + ty;
}

function effects(s) {
  /* Tezzeret: «Untap target artifact or creature. If it's an artifact creature, put a +1/+1 counter on it.» */
  if (/^untap target artifact or creature\. if it's an artifact creature, put a \+1\/\+1 counter on it\.?$/.test(s.trim())) return ['untapcnt'];
  const f = [];
  let m;
  const NW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5 },
    nn = (w) => (w === 'x' ? 'X' : NW[w] || +w || 1);
  const g = (re, fn) => {
    re.lastIndex = 0;
    while ((m = re.exec(s))) {
      const n = NN(m[1]);
      if (n > 0) fn(n);
    }
  };
  g(/\bdraw (a|an|one|two|three|four|five|\d+) cards?/g, (n) => f.push('draw ' + n));
  g(/\byou gain (\d+|one|two|three|four|five|six) life/g, (n) => f.push('gain ' + n));
  g(/each opponent loses (\d+|one|two|three|four|five|six) life/g, (n) => f.push('dmgopp ' + n));
  g(/deals (\d+) damage to each opponent/g, (n) => f.push('dmgopp ' + n));
  g(
    /deals (\d+) damage to (?:target player|target opponent|that player|target player or planeswalker)/g,
    (n) => f.push('dmgtarget ' + n)
  );
  g(
    /deals (\d+) damage to (?:any target|any other target|target creature or player|target creature or planeswalker)/g,
    (n) => f.push('dmgany ' + n + ' any')
  );
  g(
    /deals (\d+) damage to target (?:attacking |blocking |nonblack |tapped )?creature(?! or)/g,
    (n) => f.push('dmgany ' + n + ' creature')
  );
  g(/target (?:player|opponent) loses (\d+|one|two|three|four|five) life/g, (n) =>
    f.push('dmgtarget ' + n)
  );
  /* «deals X damage to …» (X = el que se paga con {X} en el coste de la habilidad o del hechizo) */
  {
    const rx = /deals x damage to ([^.;\n]+)/g;
    let mx;
    while ((mx = rx.exec(s))) {
      const fx = xDmgFx(mx[1].trim());
      if (fx) f.push(fx);
    }
  }
  if (/each opponent loses that much life/.test(s)) f.push('drainAmt');
  if (/counter target (?:\w+ )*spell/.test(s)) f.push('counter 1');
  let dm = s.match(
    /destroy target (?:nonland |nonartifact |nonblack |nonwhite |nongreen |nonred |nonblue )?(creature|permanent|artifact|enchantment|planeswalker)/
  );
  if (dm) f.push('destroy 1 ' + dm[1]);
  if (/shuffles it into their library, then reveals the top card/.test(s))
    f.push('chaos 1 permanent');
  dm = s.match(/exile target (?:nonland )?(creature|permanent|artifact|enchantment)(?! card)/);
  if (dm) f.push('exilet 1 ' + dm[1]);
  dm = s.match(/return target (?:nonland )?(creature|permanent) to its owner's hand/);
  if (dm) f.push('bouncet 1 ' + dm[1]);
  if (/search your library for/.test(s)) {
    const t = s.split('search your library for ')[1],
      nm0 = t.match(/^(?:up to (\w+) |(an?|one|two|three|four|five) )/),
      n0 = nm0 ? nn(nm0[1] || nm0[2]) : 1,
      rest = t.replace(/^(?:up to \w+ |an? |one |two |three |four |five )/, ''),
      d0 = rest.match(/^(?:card named ([^,.]+)|cards?\b|(.*?) cards?\b)/),
      mv0 = t.match(/mana value (\d+) or less/);
    let dst = /put one onto the battlefield tapped and the other into your hand/.test(t)
      ? ['bft', 'hand']
      : /put one into your hand and the other into your graveyard/.test(t)
        ? ['hand', 'gy']
        : /put one into your graveyard and the other into your hand/.test(t)
          ? ['gy', 'hand']
          : [
          /onto the battlefield tapped/.test(t)
            ? 'bft'
            : /onto the battlefield/.test(t)
              ? 'bf'
              : /\bon top\b/.test(t)
                ? 'top'
                : /into your graveyard/.test(t)
                  ? 'gy'
                  : 'hand',
        ];
    f.push(
      'tutor ' +
        encodeURIComponent(
          JSON.stringify({
            n: typeof n0 === 'number' ? n0 : 1,
            d: d0 ? (d0[2] || '').trim() : '',
            nm: d0 && d0[1] ? d0[1].trim() : null,
            mv: mv0 ? +mv0[1] : null,
            dst: dst.length > 1 ? dst : Array(typeof n0 === 'number' ? n0 : 1).fill(dst[0]),
          })
        )
    );
  }

  let mi = /that permanent's controller mills/.test(s) ? null : s.match(/mills? (a|an|one|two|three|four|five|x|\d+) cards?/);
  if (mi) f.push((/\byou mill/.test(s) ? 'millself ' : 'mill ') + nn(mi[1]));
  mi = s.match(
    /put (a|an|one|two|three|four|five|x|\d+) ([+\-]\d+\/[+\-]\d+|[a-z]+) counters? on (each (?:other )?creature you control|[^.,]+)/
  );
  if (mi)
    f.push(
      (/each other creature/.test(mi[3])
        ? 'cntoth '
        : /each creature/.test(mi[3])
          ? 'cntall '
          : /\btarget\b.*creature/.test(mi[3]) && mi[2] !== 'loyalty'
            ? 'cntt '
            : 'cnt ') +
        nn(mi[1]) +
        ' ' +
        (mi[2] === 'loyalty' ? 'loy' : mi[2])
    );
  mi = s.match(
    /create (a|an|one|two|three|four|five|x|\d+) (?:tapped )?(treasure|food|clue|blood|powerstone|gold|map)\b/
  );
  if (mi) f.push('token ' + nn(mi[1]) + ' - ' + mi[2][0].toUpperCase() + mi[2].slice(1));
  mi = s.match(
    /create (a|an|one|two|three|four|five|x|\d+) (\d+)\/(\d+) ([a-z ,]*?)creature tokens?/
  );
  if (mi)
    f.push(
      'token ' +
        nn(mi[1]) +
        ' ' +
        mi[2] +
        '/' +
        mi[3] +
        ' ' +
        ((w) => w[0].toUpperCase() + w.slice(1))(
          mi[4]
            .replace(
              /\b(white|blue|black|red|green|colorless|and|artifact|legendary|snow)\b|,/g,
              ''
            )
            .trim()
            .split(/\s+/)[0] || 'Token'
        )
    );
  const ma = s.match(/^add ((?:\{[wubrgc]\})+)/);
  if (ma) f.push('mana ' + ma[1].replace(/[{}]/g, '').toUpperCase());
  /* verbos añadidos por el intérprete de texto */
  g(/each player draws (a|an|one|two|three|four|five|\d+) cards?/g, (n) => f.push('drawall ' + n));
  g(/each opponent discards (a|an|one|two|three|four|five|\d+) cards?/g, (n) =>
    f.push('discopp ' + n)
  );
  g(
    /target (?:player|opponent) discards (a|an|one|two|three|four|five|\d+) cards?/g,
    (n) => f.push('disctarget ' + n)
  );
  dm = s.match(/destroy all (nonland permanents|creatures|artifacts|enchantments|lands)(?! that entered)/);
  if (dm)
    f.push(
      'wipe ' +
        ({ 'nonland permanents': 'nonland', creatures: 'creature' }[dm[1]] ||
          dm[1].replace(/s$/, ''))
    );
  g(/deals (\d+) damage to each creature and each player/g, (n) => f.push('dmgall ' + n));
  g(/deals (\d+) damage to each creature(?! you control| and each| with)/g, (n) =>
    f.push('dmgeach ' + n)
  );
  if (/each opponent sacrifices a creature/.test(s)) f.push('edict 1');
  /* robar al objetivo, robar y descartar */
  g(
    /(?:target player|target opponent|that player) draws (a|an|one|two|three|four|five|\d+) cards?/g,
    (n) => f.push('drawt ' + n)
  );
  /* «Target player draws three cards and loses 3 life» (Insatiable Avarice): la pérdida va al MISMO objetivo (puede ser uno mismo) */
  g(
    /(?:target player|target opponent|that player) draws (?:a|an|one|two|three|four|five|\d+) cards? and loses (\d+|one|two|three|four|five|six|seven) life/g,
    (n) => f.push('dmgtarget ' + n)
  );
  {
    const lt = s.match(/\bdraw (\w+) cards?(?:,| and)? then discard (\w+) cards?/),
      rm = s.match(/\bdiscard (\w+) cards?(?:,| and)? then draw (\w+) cards?/);
    if (lt && NN(lt[2]) > 0) f.push('discself ' + NN(lt[2]));
    else if (rm && NN(rm[1]) > 0) f.unshift('discself ' + NN(rm[1]));
  }
  /* enderezar */
  dm = s.match(/untap (?:another )?target (nonland permanent|creature|artifact|land|permanent)/);
  if (dm) f.push('untapt 1 ' + dm[1].replace('nonland ', ''));
  dm = s.match(/untap (?:all|each) (creature|land|artifact|permanent)s? you control/);
  if (dm) f.push('untapall ' + dm[1]);
  dm = s.match(/untap up to (\w+) target (lands|creatures|artifacts)/);
  if (dm && NN(dm[1]) > 0) f.push('untapn ' + NN(dm[1]) + ' ' + dm[2].replace(/s$/, ''));
  if (/untap (?:~|this (?:creature|artifact|permanent|land))(?! doesn't)/.test(s)) f.push('untapself');
  /* turnos extra y veneno */
  if (/\btakes? an extra turn after this one\b/.test(s)) f.push('xturn 1');
  dm = s.match(/\btarget (?:opponent|player) gets (\d+|one|two|three) poison counters?/);
  if (dm && NN(dm[1]) > 0) f.push('poison ' + NN(dm[1]));
  /* control, monarca, energía y experiencia */
  if (/gain control of (?:target (?:creature|permanent|artifact)|it)[^.]*until end of turn/.test(s)) f.push('stealeot 1 creature');
  else if (/gain control of target (creature|permanent|artifact)/.test(s))
    f.push('steal 1 ' + s.match(/gain control of target (creature|permanent|artifact)/)[1]);
  if (/\byou become the monarch\b/.test(s)) f.push('monarch 1');
  if (/\byou take the initiative\b/.test(s)) f.push('initiative 1');
  else if (/\bventure into (?:the dungeon|undercity)\b/.test(s)) f.push('venture 1');
  dm = s.match(/\byou get ((?:\{e\})+)/);
  if (dm) f.push('energy ' + dm[1].length / 3);
  if (/\byou get an experience counter\b/.test(s)) f.push('xp 1');
  /* adivinar / inspeccionar */
  dm = s.match(/\b(scry|surveil) (\d+|one|two|three|four|five)\b/);
  if (dm && NN(dm[2]) > 0) f.push(dm[1] + ' ' + NN(dm[2]));
  /* maná de cualquier color sin {T} (Phyrexian Altar…) */
  dm = s.match(/^add (a|an|one|two|three|four|five) mana of any (?:one )?color/);
  if (dm) f.push('manaany ' + NN(dm[1]));
  newFx(s).forEach((x) => f.push(x));
  /* «robot» ya pone los contadores: se quita el «cnt» genérico */
  if (f.some((x) => /^robot /.test(x))) for (let i = f.length - 1; i >= 0; i--) if (/^cnt /.test(f[i])) f.splice(i, 1);
  recurOf(s).forEach((x) => f.push(x));
  pumpOf(s).forEach((x) => f.push(x));
  gyGrantOf(s).forEach((x) => f.push(x));
  /* Kroxa & co.: «sacrifice it unless it escaped» */
  if (/sacrifice (?:~|it|this creature) unless it escaped/.test(s)) f.push('sacnesc');
  return f;
}


/* ===== EFECTOS NUEVOS (0.8.7.9) =====
   ads (Ad Nauseam) · pact (Tainted Pact) · consult (Demonic Consultation) · duress (Duress) · symm (Scheming Symmetry)
   grasp (Praetor's Grasp) · manathr <alto> (Cabal Ritual: umbral) · manaart <n> (Metalworker) · tapt (girar objetivo)
   topn <n> (Sensei's Top: mirar y reordenar) · selftop (la fuente va encima de la biblioteca) · millev (Mesmeric Orb)
   wipeent (Force of Despair) · loseme (daño a ti mismo). */
function newFx(s) {
  const f = [];
  let m;
  if (/reveal the top card of your library and put that card into your hand\. you lose life equal to its mana value\. you may repeat this process/.test(s))
    f.push('ads');
  if (/exile the top card of your library\. you may put that card into your hand unless it has the same name as another card exiled this way/.test(s))
    f.push('pact');
  if (/choose a card name\. exile the top six cards of your library, then reveal cards from the top of your library until you reveal a card with the chosen name/.test(s))
    f.push('consult');
  if (/target opponent reveals their hand\. you choose a noncreature, nonland card from it\. that player discards that card/.test(s))
    f.push('duress');
  if (/choose two target players\. each of them searches their library for a card, then shuffles and puts that card on top/.test(s))
    f.push('symm');
  if (/search target opponent's library for a card and exile it face down\..*you may play that card for as long as it remains exiled/.test(s))
    f.push('grasp');
  m = s.match(/^threshold\s*[—–-]\s*add ((?:\{[wubrgc]\})+) instead if there are seven or more cards in your graveyard/);
  if (m) f.push('manathr ' + m[1].replace(/[{}]/g, '').toUpperCase());
  m = s.match(/reveal any number of artifact cards in your hand\.\s*add ((?:\{c\})+) for each card revealed this way/);
  if (m) f.push('manaart ' + m[1].length / 3);
  m = s.trim().match(/^tap target (creature|artifact|land|permanent)\.?$/);
  if (m) f.push('tapt 1 ' + m[1]);
  m = s.match(/look at the top (\w+) cards of your library, then put them back in any order/);
  if (m && NN(m[1]) > 0) f.push('topn ' + NN(m[1]));
  if (/then put (?:this \w+|~|it) on top of its owner's library/.test(s)) f.push('selftop');
  m = s.match(/that permanent's controller mills (a|an|one|two|three|\d+) cards?/);
  if (m) f.push('millev ' + NN(m[1]));
  if (/destroy all creatures that entered this turn/.test(s)) f.push('wipeent creature');
  if (/exile the top card of your library face down\. put that card into your hand at the beginning of your next end step/.test(s)) f.push('necro');
  m = s.match(/(?:\bit|~|this [a-z]+) deals (\d+) damage to you\b/);
  if (m) f.push('loseme ' + m[1]);
  /* 0.8.8 · «you lose 3 life.» (oración completa: Deadpool) */
  m = s.trim().replace(/\.$/, '').match(/^you lose (\d+|one|two|three|four|five|six|seven) life$/);
  if (m && !f.some((x) => /^loseme/.test(x))) f.push('loseme ' + NN(m[1]));
  /* 0.8.9 · «You draw two cards and you lose 2 life» (Night's Whisper, Phyrexian Arena), «you draw a card and lose 1 life» y
     «Draw two cards. You lose 2 life.»: el robo ya lo cubre 'draw N'; aquí va la pérdida de vida propia (sin objetivo). */
  m = s.match(
    /\b(?:you )?draws? (?:a|an|one|two|three|four|five|\d+) cards?(?:,| and|\.)? ?(?:and )?(?:then )?you lose (\d+|one|two|three|four|five|six|seven) life\b|\byou draw (?:a|an|one|two|three|four|five|\d+) cards? and lose (\d+|one|two|three|four|five|six|seven) life\b/
  );
  if (m && !f.some((x) => /^loseme/.test(x))) f.push('loseme ' + NN(m[1] || m[2]));
  /* 0.8.8 · «each other player draws a card» (Deadpool) */
  m = s.match(/each other player draws (a|an|one|two|three|four|five|\d+) cards?/);
  if (m) f.push('drawoth ' + NN(m[1]));
  /* 0.8.8 · Mirage Mirror: «becomes a copy of target artifact, creature, enchantment, or land until end of turn» */
  if (/becomes a copy of target artifact, creature, enchantment, or land until end of turn/.test(s)) f.push('becopy');
  /* 0.8.8 · emblema de Tezzeret: «put three +1/+1 counters on target artifact you control. If it's not a creature, it becomes a 0/0 Robot artifact creature» */
  m = s.match(/put (a|an|one|two|three|four|five|\d+) \+1\/\+1 counters? on target artifact you control\. if it's not a creature, it becomes a 0\/0 robot artifact creature/);
  if (m) {
    f.push('robot ' + NN(m[1]));
  }
  return f;
}

/* «gets -1/-1 and gains your choice of flying, vigilance, deathtouch, or haste» → modos (elige 1) con un pump por palabra clave */
function kwChoiceOf(s) {
  const m = s
    .toLowerCase()
    .match(/^(?:until end of turn,? )?(?:~|this creature|it) gets ([+-]\d+)\/([+-]\d+) and gains your choice of ([a-z ,]+?)\.?$/);
  if (!m) return null;
  const ks = m[3]
    .split(/,\s*(?:or\s+)?|\s+or\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
  if (ks.length < 2 || !ks.every((x) => PUMP_KW.test(x))) return null;
  const es = (w) => (typeof KW_INFO !== 'undefined' && KW_INFO[w] ? KW_INFO[w][0] : w);
  return {
    min: 1,
    max: 1,
    opts: ks.map((w) => ({
      txt: m[1] + '/' + m[2] + ' y ' + es(w),
      fx: ['pump ' + m[1] + ' ' + m[2] + ' self ' + w.replace(' ', '_')],
    })),
  };
}

/* ===== CAMBIOS TEMPORALES DE FUERZA / RESISTENCIA («gets +2/+2 until end of turn») =====
   Efecto: pump <P> <T> <ámbito> <palabras clave>. P y T con signo (o X / -X). Ámbitos: target (cualquier criatura
   objetivo), mytarget / opptarget (objetivo tuyo / rival), self (la propia fuente), att (la criatura equipada o
   encantada), mine, other (las demás tuyas), perm (todos tus permanentes), myatk (tus atacantes), opp (las de tus
   oponentes), all.
   Las palabras clave concedidas van separadas por comas (espacios → «_»). Lo que dependa de «for each» o de
   «where X is» no se interpreta (queda como «sin interpretar»). */
const PUMP_KW =
  /^(flying|first strike|double strike|deathtouch|haste|hexproof|shroud|indestructible|lifelink|menace|reach|trample|vigilance|fear|intimidate|skulk|unblockable)$/;

function pumpOf(s) {
  const f = [],
    re =
      /(\b(?:target creature you control|target creature an opponent controls|target (?:attacking |blocking |tapped |nonblack )?creature|up to (?:one|two|three) target creatures?|enchanted creature|equipped creature|other creatures you control|each other creature you control|creatures you control|each creature you control|attacking creatures(?: you control)?|creatures your opponents control|all creatures|each creature|it|this creature)|~) gets? ([+-]\d+|[+-]x)\/([+-]\d+|[+-]x)((?:,? and (?:gains?|has|have) [a-z ,]+?)?) until end of turn(?!,? where x is| for each)/g,
    sg = (v) => (/x$/.test(v) ? v.replace('x', 'X') : v);
  let m;
  while ((m = re.exec(s))) {
    const w = m[1],
      sc = /^target creature you control$/.test(w)
        ? 'mytarget'
        : /^target creature an opponent controls$/.test(w)
          ? 'opptarget'
          : /^(target|up to)/.test(w)
            ? 'target'
            : /^it$/.test(w)
              ? 'it'
              : /^(~|this creature)$/.test(w)
              ? 'self'
              : /^(enchanted|equipped) creature$/.test(w)
                ? 'att'
                : /^(other creatures you control|each other creature you control)$/.test(w)
                  ? 'other'
                  : /^(creatures you control|each creature you control)$/.test(w)
                    ? 'mine'
                    : /^attacking creatures/.test(w)
                      ? 'myatk'
                      : /^creatures your opponents control$/.test(w)
                        ? 'opp'
                        : 'all',
      kws = (m[4] || '')
        .replace(/^,? and (?:gains?|has|have) /, '')
        .split(/,| and /)
        .map((x) => x.trim())
        .filter((x) => PUMP_KW.test(x))
        .map((x) => x.replace(' ', '_'));
    f.push('pump ' + sg(m[2]) + ' ' + sg(m[3]) + ' ' + sc + ' ' + (kws.join(',') || '-'));
  }
  /* Solo palabras clave, sin cambio de fuerza: «Target creature you control gains hexproof until end of turn»,
     «Permanents you control gain hexproof and indestructible until end of turn» (Heroic Intervention). Ámbito extra:
     perm (todos tus permanentes). Si algo de la lista no es una palabra clave conocida, no se interpreta. */
  const re2 =
      /(\b(?:target creature you control|target creature an opponent controls|target (?:attacking |blocking |tapped |nonblack )?creature|up to (?:one|two|three) target creatures?|other creatures you control|each other creature you control|creatures you control|each creature you control|permanents you control|attacking creatures(?: you control)?|creatures your opponents control|all creatures|each creature|it|this creature)|~) (?:gains?|have|has) ([a-z ,]+?) until end of turn/g,
    kwScope = (w) =>
      /^target creature you control$/.test(w)
        ? 'mytarget'
        : /^target creature an opponent controls$/.test(w)
          ? 'opptarget'
          : /^(target|up to)/.test(w)
            ? 'target'
            : /^(~|it|this creature)$/.test(w)
              ? 'self'
              : /^(other creatures you control|each other creature you control)$/.test(w)
                ? 'other'
                : /^(creatures you control|each creature you control)$/.test(w)
                  ? 'mine'
                  : /^permanents you control$/.test(w)
                    ? 'perm'
                    : /^attacking creatures/.test(w)
                      ? 'myatk'
                      : /^creatures your opponents control$/.test(w)
                        ? 'opp'
                        : 'all';
  while ((m = re2.exec(s))) {
    const ks = m[2]
      .split(/,\s*(?:and\s+)?|\s+and\s+/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (ks.length && ks.every((x) => PUMP_KW.test(x)))
      f.push('pump +0 +0 ' + kwScope(m[1]) + ' ' + ks.map((x) => x.replace(' ', '_')).join(','));
  }
  /* «Target creature can't be blocked this turn» (Manifold Key) */
  const re3 = /(?<![a-z])(target creature you control|target creature|this creature|it|~) can't be blocked this turn/g;
  while ((m = re3.exec(s)))
    f.push('pump +0 +0 ' + (/you control$/.test(m[1]) ? 'mytarget' : /^target/.test(m[1]) ? 'target' : 'self') + ' unblockable');
  return f;
}

/* ===== LANZAR DESDE EL CEMENTERIO =====
   Efectos temporales («until end of turn»):
   · gyperm <json>  concede un permiso hasta el final del turno: {land: jugar tierras, ty: regex de tipos que se pueden
                    lanzar (a su coste de maná), ex: se exilian si fueran al cementerio} — Yawgmoth's Will, Past in Flames.
   · gyrep          «si una carta fuera a tu cementerio este turno, se exilia»
   · recur {dst:['fbk']} elige una carta y le da retrospectiva a su coste de maná (Snapcaster Mage). */
function gyGrantOf(s) {
  const f = [],
    enc = (o) => encodeURIComponent(JSON.stringify(o));
  if (/until end of turn, you may play lands and cast spells from your graveyard/.test(s))
    f.push('gyperm ' + enc({ land: 1, ty: '.' }));
  if (/each instant and sorcery card in your graveyard gains flashback until end of turn/.test(s))
    f.push('gyperm ' + enc({ ty: 'Instant|Sorcery', ex: 1 }));
  if (/target instant or sorcery card in your graveyard gains flashback until end of turn/.test(s))
    f.push(
      'recur ' + enc({ n: 1, d: 'instant or sorcery', mv: null, dst: ['fbk'], z: 'gy', lm: 0 })
    );
  if (/if a card would be put into your graveyard from anywhere this turn, exile that card instead/.test(s))
    f.push('gyrep');
  return f;
}

/* Permisos permanentes que da un permanente en el campo (Crucible of Worlds, Muldrotha, Karador, Lurrus, Kess…):
   [{land, ty, mv, once: 1 | 'type', ex}]. once = una vez por turno; 'type' = una por cada tipo de permanente. */
function gyRules(o0) {
  const out = [],
    PERM = '^(?!.*(?:Instant|Sorcery))',
    tyOf = (w) =>
      w === 'permanent'
        ? PERM
        : w === 'instant or sorcery'
          ? 'Instant|Sorcery'
          : '^' + w.split(/\s+/).map((x) => '(?=.*' + x[0].toUpperCase() + x.slice(1) + ')').join('');
  String(o0 || '')
    .split('\n')
    .forEach((line) => {
      const l = line.replace(/\([^)]*\)/g, '').toLowerCase();
      if (/you may play lands from your graveyard/.test(l)) out.push({ land: 1 });
      if (
        /during each of your turns, you may play a land and cast a permanent spell of each permanent type from your graveyard/.test(
          l
        )
      )
        out.push({ land: 1, ty: PERM, once: 'type' });
      const m = l.match(
        /(?:once during each of your turns|during each of your turns|once each turn),? you may cast (?:one |a |an )?(.+?) spells?(?: with mana value (\d+) or less)? from your graveyard/
      );
      if (m)
        out.push({
          ty: tyOf(m[1].trim()),
          mv: m[2] ? +m[2] : null,
          once: 1,
          ex: /if a spell cast this way would be put into your graveyard, exile it instead/.test(l) ? 1 : 0,
        });
    });
  return out;
}

/* ===== REANIMAR / RECUPERAR DEL CEMENTERIO =====
   «return target creature card from your graveyard to your hand», «put target creature card from a graveyard onto
   the battlefield under your control», «return all creature cards from your graveyard to the battlefield»,
   «return ~ from your graveyard to the battlefield». Devuelve efectos: recur <json> | recurall <json> | selfrecur <dst>. */
function recurOf(s) {
  const m = s.match(
    /\b(?:return|put) ([^.;]*?) from (your graveyard|a graveyard|an opponent's graveyard|target player's graveyard|each graveyard|all graveyards) (?:to|onto) (your hand|the battlefield(?: tapped)?)/
  );
  if (!m) return [];
  const dst = /hand/.test(m[3]) ? 'hand' : /tapped/.test(m[3]) ? 'bft' : 'bf',
    head = m[1].trim();
  if (/^(~|this (card|creature|permanent)|it)$/.test(head)) return ['selfrecur ' + dst];
  const all = /^(all|each) /.test(head),
    up = head.match(/^up to (\w+) /),
    cnt = head.match(/^(?:another )?(?:target )?(a|an|one|two|three|four|five) /),
    n = up ? NN(up[1]) || 1 : cnt && !/^(a|an)$/.test(cnt[1]) ? NN(cnt[1]) : 1;
  const ty = head
    .replace(/^(?:up to \w+ |all |each |another |target |an? |one |two |three |four |five )+/, '')
    .replace(/\bcards?\b.*$/, '')
    .replace(/\bwith mana value.*$/, '')
    .trim();
  const mv = (head.match(/mana value (x|\d+) or less/) || [])[1];
  const o = {
    n,
    d: ty,
    mv: mv == null ? null : mv === 'x' ? 'X' : +mv,
    dst: Array(n).fill(dst),
    z: m[2] === 'your graveyard' ? 'gy' : 'gya',
    lm: /you lose life equal to its mana value/.test(s) ? 1 : 0,
  };
  return [(all ? 'recurall ' : 'recur ') + encodeURIComponent(JSON.stringify(o))];
}

/* ===== MODOS: «Choose one —», «Choose two —», «one or both», «one or more», «any number» =====
   Los modos van en líneas con «•»; parse() las une a la línea anterior antes de leer.
   Regla: se elige EXACTAMENTE lo que el texto permite (por defecto, 1). */
const MODEN = {
  one: [1, 1],
  two: [2, 2],
  three: [3, 3],
  'one or both': [1, 2],
  'one or more': [1, 99],
  'any number': [0, 99],
};

function modalOf(s) {
  const m = String(s).match(
    /choose (one or both|one or more|any number|one|two|three)(?: of the following)?\s*[—–-]\s*(.*)$/i
  );
  if (!m) return null;
  const opts = m[2]
    .split('•')
    .map((x) => x.trim().replace(/[.;]$/, ''))
    .filter(Boolean);
  if (opts.length < 2) return null;
  const [min, max] = MODEN[m[1].toLowerCase()];
  return {
    pre: String(s).slice(0, m.index),
    modes: {
      min: Math.min(min, opts.length),
      max: Math.min(max, opts.length),
      opts: opts.map((t) => ({ txt: t, fx: effects(t.toLowerCase()) })),
    },
  };
}

/* ¿la elección de modos es válida? md = lista de posiciones elegidas */
function modesOk(modes, md) {
  if (!modes) return true;
  if (!Array.isArray(md)) return false;
  const u = new Set(md);
  return (
    u.size === md.length &&
    md.length >= modes.min &&
    md.length <= modes.max &&
    md.every((i) => Number.isInteger(i) && i >= 0 && i < modes.opts.length)
  );
}

/* efectos que corresponde ejecutar: los fijos + los de los modos elegidos */
const fxSel = (fx, modes, md) =>
  (fx || []).concat(modes && Array.isArray(md) ? md.flatMap((i) => modes.opts[i].fx) : []);

/* líneas que ya se leen como coste (adicional o alternativo) y no son efectos */
const COSTL =
  /^(as an additional cost to cast this spell, (?:sacrifice|discard|pay x life)|(?:if [^,]+, )?you may (?:pay (?:(?:\{[^}]+\})+|\d+ life)|exile an? \w+ card from your hand) rather than pay this spell's mana cost|if the (?:\{[^}]+\})+ cost was paid)/;

const KWL =
  /^(flash|flashback|kicker|multikicker|buyback|cycling|storm|cascade|convoke|delve|escape|jump-start|retrace|entwine|replicate|rebound|overload|miracle|splice|surge|spectacle|casualty|cleave|evoke|prototype|bestow|dash|echo|escalate|spree)\b/;

function parse(c) {
  const out = [],
    spell = [],
    man = [];
  let spellModes = null;
  const spreeOpts = []; /* Spree: «+ {2} — efecto»; cada modo elegido suma su coste al hechizo */
  const base = (c.n || '').split(' // ')[0],
    sh = base.split(',')[0];
  let o = c.o || '';
  if (base) {
    o = o.replace(new RegExp(rx(base), 'g'), '~');
    if (sh !== base) o = o.replace(new RegExp(rx(sh), 'g'), '~');
  }
  o = o.replace(/\n(?=•)/g, ' ');
  const isSp = /Instant|Sorcery/.test(c.t || '');
  const ST = {
    'instant or sorcery': 'Instant|Sorcery',
    noncreature: '^(?!.*Creature)',
    creature: 'Creature',
    artifact: 'Artifact',
    enchantment: 'Enchantment',
  };
  const R = [
    [/^when(?:ever)? ~ enters(?: the battlefield)? or attacks,? (.*)/, { on: 'etb', also: 'attack', self: 1 }],
    [/^when(?:ever)? ~ enters(?: the battlefield)?,? (.*)/, { on: 'etb', self: 1 }],
    [
      /^(?:landfall\s*[—–-]\s*)?whenever a land enters(?: the battlefield)? under your control,? (.*)/,
      { on: 'etb', land: 1, mine: 1 },
    ],
    [/^when(?:ever)? ~ dies,? (.*)/, { on: 'dies', self: 1 }],
    [/^whenever ~ attacks,? (.*)/, { on: 'attack', self: 1 }],
    [/^whenever ~ or another creature dies,? (.*)/, { on: 'dies' }],
    [/^whenever another creature you control dies,? (.*)/, { on: 'dies', other: 1, mine: 1 }],
    [/^whenever another creature dies,? (.*)/, { on: 'dies', other: 1 }],
    [/^whenever a creature dies,? (.*)/, { on: 'dies' }],
    [
      /^whenever another creature enters(?: the battlefield)? under your control,? (.*)/,
      { on: 'etb', cre: 1, other: 1, mine: 1 },
    ],
    [
      /^whenever a creature enters(?: the battlefield)? under your control,? (.*)/,
      { on: 'etb', cre: 1, mine: 1 },
    ],
    [
      /^whenever another creature enters(?: the battlefield)?,? (.*)/,
      { on: 'etb', cre: 1, other: 1 },
    ],
    [
      /^whenever you cast an? (instant or sorcery|noncreature|creature|artifact|enchantment) spell,? (.*)/,
      { on: 'cast', mine: 1 },
      1,
    ],
    [/^whenever you cast an? spell,? (.*)/, { on: 'cast', mine: 1, spell: '.' }],
    [/^whenever an artifact you control enters(?: the battlefield)?,? (.*)/, { on: 'etb', art: 1, mine: 1 }],
    [/^whenever an artifact enters(?: the battlefield)?,? (.*)/, { on: 'etb', art: 1 }],
    [/^whenever a permanent becomes untapped,? (.*)/, { on: 'untap' }],
    [/^at the beginning of your draw step,? (.*)/, { on: 'drawstep', mine: 1 }],
    [/^at the beginning of your upkeep,? (.*)/, { on: 'upkeep', mine: 1 }],
    [/^at the beginning of your end step,? (.*)/, { on: 'end', mine: 1 }],
    [/^at the beginning of combat on your turn,? (.*)/, { on: 'combat', mine: 1 }],
    [/^whenever you draw a card,? (.*)/, { on: 'draw', mine: 1 }],
    [/^whenever you gain life,? (.*)/, { on: 'gain', mine: 1 }],
  ];
  let stN = 0; /* tramo de Station en curso: sus disparadores solo valen con N o más contadores de carga */
  o.split('\n').forEach((line) => {
    const l = line
      .replace(/\([^)]*\)/g, '')
      .trim()
      .toLowerCase();
    if (!l) return;
    const sh = l.match(/^station\s+(\d+)\+/);
    if (sh) stN = +sh[1];
    let tr = null,
      eff = null,
      m;
    for (const r of R) {
      m = l.match(r[0]);
      if (m) {
        tr = Object.assign({}, r[1]);
        if (r[2]) tr.spell = ST[m[1]];
        eff = m[m.length - 1];
        break;
      }
    }
    if (tr) {
      if (stN) tr.st = stN;
      /* «if this artifact is tapped, …» (Mana Vault) */
      const it0 = eff.match(/^if (?:~|this \w+) is tapped,? (.*)/);
      if (it0) {
        tr.iftap = 1;
        eff = it0[1];
      }
      const gate = gateOf(eff);
      if (gate) {
        if (gate.xc) tr.xc = gate.xc;
        if (gate.mana) tr.mana = gate.mana;
        if (gate.may) tr.may = 1;
        if (gate.pen) tr.pen = gate.pen;
        eff = gate.eff;
      }
      const md = modalOf(eff);
      if (md) {
        tr.fx = effects(md.pre);
        tr.modes = md.modes;
        out.push(tr);
        return;
      }
      const f = effects(eff);
      /* «When ~ dies, return it to the battlefield / its owner's hand» */
      if (tr.on === 'dies' && tr.self && !f.length) {
        const rd = eff.match(/return (?:~|it|this card) to (the battlefield(?: tapped)?|its owner's hand|your hand)/);
        if (rd) f.push('selfrecur ' + (/hand/.test(rd[1]) ? 'hand' : /tapped/.test(rd[1]) ? 'bft' : 'bf'));
      }
      /* el disparador funciona estando la carta en el cementerio («you may return ~ from your graveyard…») */
      if (f.some((x) => /^selfrecur/.test(x)) && /from your graveyard/.test(eff) && tr.on !== 'dies') tr.zone = 'gy';
      if (f.length || (tr.pen && tr.pen.length)) {
        tr.fx = f;
        out.push(tr);
        if (tr.also) out.push(Object.assign({}, tr, { on: tr.also, also: undefined }));
        delete tr.also;
      } else man.push(line);
    } else if (isSp) {
      const spr = line
        .replace(/\([^)]*\)/g, '')
        .trim()
        .match(/^\+\s*((?:\{[^}]+\})+)\s*[—–-]\s*(.+)$/);
      if (spr) {
        const t = spr[2].trim().replace(/[.;]$/, '');
        spreeOpts.push({ txt: t, cost: spr[1].toUpperCase(), fx: effects(t.toLowerCase()) });
        return;
      }
      const md = modalOf(l);
      if (md) {
        spellModes = md.modes;
        effects(md.pre).forEach((x) => spell.push(x));
      } else {
        const f = effects(l);
        f.forEach((x) => spell.push(x));
        if (!f.length && l.length > 25 && !KWL.test(l) && !COSTL.test(l)) man.push(line);
      }
    } else if (/^(when|whenever|at the beginning)/.test(l)) man.push(line);
  });
  if (spreeOpts.length) spellModes = { min: 1, max: spreeOpts.length, spree: 1, opts: spreeOpts };
  const o0 = c.o || '',
    kw = {
      fast: /Instant/.test(c.t || '') || /(^|\n)Flash\b/.test(o0),
      haste: /(^|\n|, )Haste\b/.test(o0),
      vig: /Vigilance/.test(o0),
      def: /(^|\n)Defender\b/.test(o0),
      /* costes alternativos: «[If cond,] you may pay {1}{B} / 4 life / exile a black card from your hand rather than pay this spell's mana cost» */
      alt: (() => {
        const t = o0.replace(/\n/g, ' '),
          am = t.match(
            /(?:if ([^,.]+), )?you may (?:pay ((?:\{[^}]+\})+)|pay (\d+) life|exile an? (\w+) card from your hand) rather than pay this spell's mana cost/i
          );
        if (!am) return null;
        return {
          c: am[2] || '',
          life: am[3] ? +am[3] : 0,
          exb: am[4] ? am[4].toLowerCase() : '',
          sw: /you control a swamp/i.test(am[1] || '') ? 1 : 0,
          nt: /not your turn/i.test(am[1] || '') ? 1 : 0,
          opd: /an opponent draws a card/i.test(t) ? 1 : 0,
        };
      })(),
      /* «As an additional cost to cast this spell, pay X life» (Toxic Deluge): X se elige al lanzar */
      xl: /As an additional cost to cast this spell, pay X life/i.test(o0),
      /* Necropotence, Vexing Bauble, Phyrexian Devourer: reglas permanentes */
      nountap: /doesn't untap during your untap step/i.test(o0),
      skipdraw: /(^|\n)Skip your draw step\b/i.test(o0),
      discexile: /whenever you discard a card, exile that card from your graveyard/i.test(o0),
      bauble: /whenever a player casts a spell, if no mana was spent to cast it, counter that spell/i.test(o0),
      /* 0.8.8 · Deadpool: «As ~ enters, you may exchange its text box and another creature's» */
      tx: /(^|\n)as [^,\n]+ enters(?: the battlefield)?,? you may exchange (?:his|her|its|their|this creature's) text box and another creature's/i.test(o0),
      pwsac: +((o0.match(/when this creature's power is (\d+) or greater, sacrifice it/i) || [])[1] || 0),
      /* costes desde el cementerio: Flashback {cost} y Unearth {cost} (solo coste de maná) */
      fb: ((o0.match(/(?:^|\n)Flashback ((?:\{[^}]+\})+)\s*(?:\(|\n|$)/i) || [])[1] || '').replace(/\{X\}/g, ''),
      ue: ((o0.match(/(?:^|\n)Unearth ((?:\{[^}]+\})+)\s*(?:\(|\n|$)/i) || [])[1] || ''),
      /* Escape—{coste}, Exile N other cards from your graveyard → {c: coste, n: N} */
      es: (() => {
        const e = o0.match(
          /(?:^|\n)Escape\s*[—–-]\s*((?:\{[^}]+\})+),\s*Exile (a|an|one|two|three|four|five|six|seven|eight|nine|ten|\d+) other cards? from your graveyard/i
        );
        return e ? { c: e[1], n: NN(e[2].toLowerCase()) || 1 } : null;
      })(),
      /* Disturb / Embalm / Eternalize {coste}: solo el coste de maná (la línea empieza por la palabra clave) */
      dz: (o0.match(/(?:^|\n)Disturb ((?:\{[^}]+\})+)\s*(?:\(|\n|$)/i) || [])[1] || '',
      em: (o0.match(/(?:^|\n)Embalm ((?:\{[^}]+\})+)\s*(?:\(|\n|$)/i) || [])[1] || '',
      et: (o0.match(/(?:^|\n)Eternalize ((?:\{[^}]+\})+)\s*(?:\(|\n|$)/i) || [])[1] || '',
    };
  /* reglas permanentes ya interpretadas (kw.*): no quedan como «sin interpretar» */
  {
    const drop = [];
    if (kw.discexile) drop.push(/whenever you discard a card, exile that card/i);
    if (kw.bauble) drop.push(/whenever a player casts a spell, if no mana was spent/i);
    if (kw.pwsac) drop.push(/when this creature's power is \d+ or greater, sacrifice it/i);
    if (drop.length) for (let i = man.length - 1; i >= 0; i--) if (drop.some((r) => r.test(man[i]))) man.splice(i, 1);
  }
  /* Cabal Ritual: «Add {B}{B}{B}. Threshold — add {B}{B}{B}{B}{B} instead» → un solo efecto con umbral */
  {
    const ti = spell.findIndex((x) => /^manathr /.test(x)),
      bi = spell.findIndex((x) => /^mana [WUBRGC]+$/.test(x));
    if (ti >= 0 && bi >= 0) {
      spell[bi] = 'manathr ' + spell[ti].split(' ')[1] + ' ' + spell[bi].split(' ')[1];
      spell.splice(ti, 1);
    } else if (ti >= 0) spell.splice(ti, 1);
  }
  /* Animate Dead, Necromancy…: al entrar, devuelven la criatura de un cementerio y se quedan pegadas a ella
     (att: el motor las vincula; si la criatura se va, el aura va al cementerio; si el aura se va, se sacrifica la criatura) */
  if (
    /enchant creature card in a graveyard/i.test(o0) &&
    /return enchanted creature card to the battlefield under your control|put target creature card from a graveyard onto the battlefield under your control/i.test(
      o0
    )
  ) {
    /* el texto de Necromancy también sale del lector genérico de «recur»: se descarta para no duplicar */
    for (let i = out.length - 1; i >= 0; i--)
      if (out[i].on === 'etb' && out[i].self && (out[i].fx || []).some((x) => /^recur /.test(x))) out.splice(i, 1);
    out.push({
      on: 'etb',
      self: 1,
      fx: [
        'recur ' +
          encodeURIComponent(
            JSON.stringify({ n: 1, d: 'creature', mv: null, dst: ['bf'], z: 'gya', lm: 0, att: 1 })
          ),
      ],
    });
    for (let i = man.length - 1; i >= 0; i--)
      if (
        /enters the battlefield, if it's on the battlefield|leaves the battlefield, that creature's controller sacrifices it/i.test(
          man[i]
        )
      )
        man.splice(i, 1);
  }
  /* coste adicional al lanzar: «As an additional cost to cast this spell, sacrifice … / discard …» */
  let ac = 0;
  {
    const am = o0.match(/As an additional cost to cast this spell, (sacrifice [^.\n]+?|discard [^.\n]+?)(?:\.|\n|$)/i);
    if (am && !/ or pay /i.test(am[1])) ac = xcOf(am[1]) || 0;
  }
  const ab = [];
  let abSt = 0;
  const abLine = (ln) => {
      const raw = ln.trim(),
        crw = raw.match(/^Crew (\d+)\b/i),
        stn = /^Station\b(?!\s+\d+\+)/i.test(raw) && /charge counters/i.test(raw),
        eq = raw.match(/^Equip(?: ([^{—]+?))? ?((?:\{[^}]+\})+)/);
      if (crw) {
        /* Vehículos: gira criaturas con fuerza total ≥ N y se vuelve criatura artefacto hasta el final del turno */
        ab.push({ k: 'crew', n: +crw[1], cost: '', tap: 0, txt: 'Crew ' + crw[1], fx: [] });
        return;
      }
      if (stn) {
        /* Naves: gira otra criatura tuya y pon tantos contadores de carga como su fuerza (solo como un conjuro) */
        ab.push({ k: 'station', cost: '', tap: 0, txt: 'Station', fx: [], sorc: 1 });
        return;
      }
      if (eq) {
        ab.push({
          k: 'equip',
          cost: eq[2],
          leg: /legendary/i.test(eq[1] || ''),
          tap: 0,
          txt: 'Equip',
          fx: [],
        });
        return;
      }
      const l = raw.replace(/\([^)]*\)/g, '').trim(),
        mm = l.match(/^(.{1,90}?): (.+)$/),
        pw = l.match(/^([+−–-]?\d+|[−–-]X): (.+)$/);
      if (pw) {
        const md = modalOf(pw[2].toLowerCase()) ;
        const emb = /\bemblem\b/i.test(pw[2]),
          embq = emb ? (pw[2].match(/"([^"]+)"/) || [])[1] : '';
        ab.push(
          Object.assign(
            {
              k: 'pw',
              d: +pw[1].replace(/[−–]/g, '-').replace('X', '1'),
              cost: '',
              tap: 0,
              txt: pw[2],
              fx: emb ? (embq ? ['emblem ' + encodeURIComponent(embq)] : []) : md ? effects(md.pre) : effects(pw[2].toLowerCase()),
            },
            md ? { modes: md.modes } : {}
          )
        );
        return;
      }
      if (
        !mm ||
        /"/.test(mm[1]) ||
        !/^(\{|sacrifice|pay |discard|exile|remove|tap |return )/i.test(mm[1])
      )
        return;
      const L1 = mm[1],
        gate = !xcOf(L1) ? sacGate(mm[2]) : null,
        eff = gate ? gate.eff : mm[2],
        md0 = modalOf(eff.toLowerCase()),
        kc = md0 ? null : kwChoiceOf(eff),
        md = md0 || (kc ? { pre: '', modes: kc } : null);
      ab.push({
        k: /^add /i.test(eff) ? 'mana' : 'act',
        cost: (L1.match(/\{[^}]+\}/g) || []).filter((z) => z !== '{T}' && z !== '{Q}').join(''),
        tap: /\{T\}/.test(L1),
        /* {Q} = símbolo de enderezar como coste: la carta debe estar girada y se endereza al pagarlo (Pili-Pala) */
        uq: /\{Q\}/.test(L1),
        sac: /sacrifice (~|this)/i.test(L1),
        /* «Exile the top card of your library:» como coste (Phyrexian Devourer): X = su valor de maná */
        xt: /^exile the top card of your library$/i.test(L1.trim()) ? 1 : 0,
        life: +((L1.match(/pay (\d+) life/i) || [])[1] || 0),
        xc: xcOf(L1) || (gate ? gate.xc : 0),
        rm: rmOf(L1),
        manual: 0,
        sorc: /only as a sorcery/i.test(l),
        gy: /from your graveyard/i.test(eff) && /~|this card/i.test(eff) ? 1 : 0,
        txt: eff,
        fx: md ? effects(md.pre) : effects(eff.toLowerCase()),
        ...(md ? { modes: md.modes } : {}),
      });
    };
  /* las habilidades de un tramo «STATION N+» llevan st = N: solo se pueden activar con N o más contadores de carga */
  if (!isSp)
    o.split('\n').forEach((ln) => {
      const sth = ln.trim().match(/^station\s+(\d+)\+/i);
      if (sth) abSt = +sth[1];
      const n0 = ab.length;
      abLine(ln);
      if (abSt) for (let i = n0; i < ab.length; i++) ab[i].st = abSt;
    });
  /* 0.8.8 · Annihilator N: «Whenever this creature attacks, defending player sacrifices N permanents» */
  const an = o0.match(/(?:^|\n)Annihilator (\d+)/i);
  if (an) out.push({ on: 'attack', self: 1, fx: ['annih ' + an[1]] });
  /* Palabras clave que se ejecutan como disparadores (el resto de las nuevas se calculan en combat.js / keywords.js) */
  if (/(?:^|\n|,\s)Prowess\b/i.test(o0))
    out.push({ on: 'cast', mine: 1, spell: '^(?!.*Creature)', fx: ['pump +1 +1 self -'] });
  if (/(?:^|\n|,\s)Undying\b/i.test(o0)) out.push({ on: 'dies', self: 1, fx: ['undying'] });
  if (/(?:^|\n|,\s)Persist\b/i.test(o0)) out.push({ on: 'dies', self: 1, fx: ['persist'] });
  const al = o0.match(/(?:^|\n)Afterlife (\d+)/i);
  if (al) out.push({ on: 'dies', self: 1, fx: ['token ' + al[1] + ' 1/1 Spirit flying'] });
  return { v: PV, tr: out, spell, spellModes, man, kw, ab, ac, gr: gyRules(o0) };
}

let EFFDB = {},
  OVR = {};
/* Prioridad: efectos del jugador (localStorage) > db/overrides.json > db/effects.json > parser en vivo */
function info(n) {
  if (PAR[n]) return PAR[n];
  const d = CACHE[n] || { n, t: '?', o: '' };
  let p;
  const pre = d.oid && EFFDB[d.oid];
  if (pre && pre.o === d.o && pre.p && pre.p.v === PV) p = pre.p;
  else {
    let f = FXDB[n];
    if (!f || f.o !== d.o || f.p.v !== PV) {
      f = FXDB[n] = { o: d.o, p: parse(d), ts: Date.now() };
      saveFx();
    }
    p = f.p;
  }
  const ov = OVR[d.oid] || OVR[n];
  if (ov)
    p = Object.assign(
      {},
      p,
      ov.tr ? { tr: ov.tr } : {},
      ov.spell ? { spell: ov.spell } : {},
      ov.ab ? { ab: ov.ab } : {},
      ov.kw ? { kw: Object.assign({}, p.kw, ov.kw) } : {},
      { man: [] }
    );
  const u = FXUSR[n];
  return (PAR[n] = Object.assign({}, d, p, u ? fxbMerge(p, u) : {}));
}

const isUnk = (n) => {
  if (FXUSR[n] || !CACHE[n]) return false;
  const d = info(n);
  return (
    !/Land/.test(d.t || '') &&
    (d.man.length > 0 ||
      (d.ab || []).some((a) => (a.k === 'act' || a.k === 'pw') && !a.fx.length && !a.modes) ||
      (/Instant|Sorcery/.test(d.t || '') && !d.spell.length && !d.spellModes))
  );
};

function setFx(q, n, when, k, v) {
  if (!CACHE[n]) return;
  if (
    when !== 'ignore' &&
    (!/^(draw|gain|dmgopp|dmgtarget|mana|counter|destroy|exilet|bouncet)$/.test(k) ||
      !/^[0-9WUBRGC]+$/.test(v))
  )
    return;
  const u = FXUSR[n] || (FXUSR[n] = { tr: [], spell: [], ig: 0 });
  if (when === 'ignore') u.ig = 1;
  else {
    const fx = k + ' ' + v,
      T = {
        etb: { on: 'etb', self: 1 },
        dies: { on: 'dies', self: 1 },
        attack: { on: 'attack', self: 1 },
        cast: { on: 'cast', mine: 1, spell: '.' },
        upkeep: { on: 'upkeep', mine: 1 },
        end: { on: 'end', mine: 1 },
        draw: { on: 'draw', mine: 1 },
        gain: { on: 'gain', mine: 1 },
      }[when];
    if (when === 'spell') u.spell.push(fx);
    else if (when === 'act') (u.act = u.act || []).push(fx);
    else if (T) u.tr.push(Object.assign({ fx: [fx] }, T));
  }
  LS.s('edh_fxu', FXUSR);
  PAR = {};
  if (S) L('🧩 Efecto definido para ' + n);
}

function delFx(q, n) {
  delete FXUSR[n];
  LS.s('edh_fxu', FXUSR);
  PAR = {};
}

const wn = (w) =>
  ({ a: 1, an: 1, one: 1, another: 1, two: 2, three: 3, four: 4, five: 5 })[
    String(w).toLowerCase()
  ] ||
  +w ||
  1;

function xcOf(L) {
  /* «Discard a creature card» (Fauna Shaman): dty = regex del tipo que debe tener la carta descartada */
  let m = L.match(/discard (a|an|one|two|three|\d+) ((?:[a-z]+ )*?)cards?\b/i);
  if (m) {
    const ty = m[2]
      .toLowerCase()
      .trim()
      .split(/ or /)
      .map((t) => t.trim().replace(/^non(\w+)$/, '^(?!.*$1)'))
      .filter((t) => t && !/^(random|another|other|permanent)$/.test(t))
      .join('|');
    return ty ? { k: 'discard', n: wn(m[1]), dty: ty } : { k: 'discard', n: wn(m[1]) };
  }
  m = L.match(/sacrifice (?!~|this\b|it\b)(a|an|another|one|two|three|\d+) ([^,:]+?)(?=,|:|$)/i);
  if (m) {
    let w = m[2]
      .toLowerCase()
      .split(' with ')[0]
      .replace(/ you control$/, '')
      .trim();
    /* «a creature other than ~» (Ashnod's Altar-like) = otra criatura */
    const othThan = / other than (?:~|this \w+|it)(?: or (?:~|this \w+))?$/.test(w);
    w = w.replace(/ other than (?:~|this \w+|it)(?: or (?:~|this \w+))?$/, '');
    const nt = /^nontoken /.test(w);
    w = w
      .replace(/^nontoken /, '')
      .replace(/elves\b/g, 'elf')
      .replace(/(\w)s\b/g, '$1');
    const ty = w
      .split(/ or |, /)
      .map((t) => t.trim().replace(/^(?:a|an|another|one) /, ''))
      .map((t) => (/^(permanent|other)$/.test(t.trim()) ? '.' : t.trim().replace(/^non(\w+)$/, '^(?!.*$1)')))
      .filter(Boolean)
      .join('|');
    return { k: 'sac', n: wn(m[1]), ty: ty || '.', oth: /^another$/i.test(m[1]) || othThan ? 1 : 0, nt: nt ? 1 : 0 };
  }
  m = L.match(/exile (a|an|one|two|three|\d+) cards? from your graveyard/i);
  if (m) return { k: 'exgy', n: wn(m[1]) };
  m = L.match(/exile (?!~|this)(a|an|one|two|\d+) cards? from your hand/i);
  if (m) return { k: 'exh', n: wn(m[1]) };
  /* «Remove a +1/+1 counter from a creature you control» (Ghave): se quitan n contadores de UN permanente tuyo.
     ty = tipo de contador ('*' = cualquiera), what = regex sobre el tipo del permanente elegido. */
  m = L.match(
    /remove (a|an|one|two|three|\d+) (?:([+\-]\d+\/[+\-]\d+|[a-z]+) )?counters? from (a|an|another|one) ([^,:]+?)(?=,|:|$)/i
  );
  if (m && !/^(~|this)\b/i.test(m[4])) {
    const w = m[4].toLowerCase().replace(/ you control$/, '').trim();
    return {
      k: 'rmc',
      n: wn(m[1]),
      ty: m[2] ? (m[2].toLowerCase() === 'loyalty' ? 'loy' : m[2].toLowerCase()) : '*',
      what: w === 'permanent' || w === 'creature or planeswalker' ? '.' : w.replace(/ or /g, '|'),
      oth: /^another$/i.test(m[3]) ? 1 : 0,
    };
  }
  return 0;
}


/* Efecto de «castigo» cuando no se paga un coste: «sacrifice ~», «~ deals 3 damage to you», «you lose 2 life»… */
function penOf(t) {
  t = t.trim().replace(/\.$/, '');
  if (/^sacrifice (?:~|this \w+|it)$/i.test(t)) return ['sacself'];
  let m = t.match(/^(?:~|this \w+) deals (\d+|one|two|three|four|five) damage to you$/i);
  if (m) return ['loseme ' + wn(m[1])];
  m = t.match(/^you lose (\d+|one|two|three|four|five) life$/i);
  if (m) return ['loseme ' + wn(m[1])];
  return effects(t.toLowerCase());
}

/* Costes de un disparador / habilidad que no son un simple «{T}, sacrifice…:». Devuelve
   { xc?, mana?, may, pen?, eff } o null:
   · «[You may] sacrifice X. If you do, EFECTO»        → xc, eff = EFECTO
   · «[You may] pay {2}. If you do, EFECTO»             → mana, eff = EFECTO
   · «CASTIGO unless you pay {2} / sacrifice X»         → mana / xc, pen = CASTIGO, eff vacío
   · «Sacrifice X or ~ deals 3 damage to you»           → xc, pen, eff vacío */
function gateOf(eff) {
  const s = eff.trim();
  let m = s.match(/^(you may )?(sacrifice [^.]+?)\.\s*(?:if you do|when you do|if you sacrificed a permanent this way),?\s*(.+)$/i);
  if (m) {
    const xc = xcOf(m[2]);
    if (xc && xc.k === 'sac') return { xc, may: m[1] ? 1 : 0, eff: m[3] };
  }
  m = s.match(/^(you may )?pay ((?:\{[^}]+\})+)\.\s*(?:if you do|when you do),?\s*(.+)$/i);
  if (m) return { mana: m[2], may: m[1] ? 1 : 0, eff: m[3] };
  m = s.match(/^(.+?) unless you (?:pay ((?:\{[^}]+\})+)|(sacrifice [^.]+?))\.?$/i);
  if (m) {
    const xc = m[3] ? xcOf(m[3]) : 0,
      pen = m[2] || (xc && xc.k === 'sac') ? penOf(m[1]) : [];
    if (pen.length) return { xc: xc || undefined, mana: m[2] || undefined, may: 0, pen, eff: '' };
  }
  m = s.match(
    /^(sacrifice .+?) or ((?:~|this \w+) deals (?:\d+|\w+) damage to you|you lose (?:\d+|\w+) life|sacrifice (?:~|this \w+))\.?$/i
  );
  if (m) {
    const xc = xcOf(m[1]),
      pen = xc && xc.k === 'sac' ? penOf(m[2]) : [];
    if (pen.length) return { xc, may: 0, pen, eff: '' };
  }
  return null;
}
/* en habilidades activadas solo se admite el coste de sacrificio con recompensa («you may sacrifice X. If you do, …») */
function sacGate(eff) {
  const g = gateOf(eff);
  return g && g.xc && !g.pen && !g.mana ? g : null;
}

function rmOf(L) {
  const m = L.match(
    /remove (a|an|one|two|three|\d+) ([+\-]\d+\/[+\-]\d+|[a-z]+) counters? from (?:~|this \w+)/i
  );
  return m ? { n: wn(m[1]), ty: m[2].toLowerCase() === 'loyalty' ? 'loy' : m[2].toLowerCase() } : 0;
}

/* ¿puede la carta c de la mano pagarse como descarte del coste xc? (Fauna Shaman: solo criaturas) */
function xcHandOk(xc, c) {
  if (!xc || !c) return false;
  return !xc.dty || new RegExp(xc.dty, 'i').test(info(c).t || '');
}

/* ¿puede z (un permanente que controlas) pagarse como coste de sacrificio xc? srcId = la carta que paga el coste. */
function xcSacOk(xc, z, srcId) {
  if (!xc || !z) return false;
  if (xc.oth && z.id === srcId) return false;
  if (xc.nt && z.tok) return false;
  return new RegExp(xc.ty || '.', 'i').test((info(z.c).t || '') + (z.tok ? ' Token' : ''));
}

/* Cuántos permanentes/cartas hay que elegir para pagar un coste xc (rmc quita n contadores de uno solo). */
const xcN = (xc) => (xc && xc.k === 'rmc' ? 1 : (xc && xc.n) || 0);

/* Tipo de contador que se quita de z para pagar un coste rmc: el pedido, o («cualquiera») el que tenga suficientes. */
function xcRmKey(xc, z) {
  const ct = (z && z.ct) || {};
  if (xc.ty !== '*') return (ct[xc.ty] || 0) >= xc.n ? xc.ty : null;
  const ks = Object.keys(ct).filter((k) => ct[k] >= xc.n);
  return ks.includes('+1/+1') ? '+1/+1' : ks[0] || null;
}

/* ¿puede z pagar un coste «quitar contadores de un permanente que controlas»? */
function xcRmOk(xc, z, srcId) {
  if (!xc || !z) return false;
  if (xc.oth && z.id === srcId) return false;
  if (!xcRmKey(xc, z)) return false;
  return new RegExp(xc.what || '.', 'i').test((info(z.c).t || '') + (z.tok ? ' Token' : ''));
}
