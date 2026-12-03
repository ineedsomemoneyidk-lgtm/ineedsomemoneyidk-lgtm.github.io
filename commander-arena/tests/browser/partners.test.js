/* Partners en navegador real: constructor (segundo comandante), partida con dos comandantes
   (zona de mando, impuesto y daño por separado) y panel de bracket. Sin red: Scryfall se simula.
   Ejecutar: node --test tests/browser/partners.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const INDEX = pathToFileURL(path.join(__dirname, '..', '..', 'index.html')).href;
const PARTNER = 'Partner (You can have two commanders if both have partner.)';
const CARDS = {
  'Tymna the Weaver': [
    'Legendary Creature — Human Cleric',
    'Lifelink\n' + PARTNER,
    '{1}{W}{B}',
    3,
    '2',
    '2',
    ['W', 'B'],
  ],
  'Thrasios, Triton Hero': [
    'Legendary Creature — Merfolk Wizard',
    '{4}: Scry 1.\n' + PARTNER,
    '{G}{U}',
    2,
    '1',
    '3',
    ['G', 'U'],
  ],
  'Atraxa, Praetors’ Voice': [
    'Legendary Creature — Phyrexian Angel Horror',
    'Flying, vigilance, deathtouch, lifelink',
    '{G}{W}{U}{B}',
    4,
    '4',
    '4',
    ['G', 'W', 'U', 'B'],
  ],
  Plains: ['Basic Land — Plains', '{T}: Add {W}.', '', 0, null, null, []],
  Swamp: ['Basic Land — Swamp', '{T}: Add {B}.', '', 0, null, null, []],
  Forest: ['Basic Land — Forest', '{T}: Add {G}.', '', 0, null, null, []],
  Island: ['Basic Land — Island', '{T}: Add {U}.', '', 0, null, null, []],
  'Sol Ring': ['Artifact', '{T}: Add {C}{C}.', '{1}', 1, null, null, []],
  'Rhystic Study': [
    'Enchantment',
    'Whenever an opponent casts a spell, you may draw a card unless that player pays {1}.',
    '{2}{U}',
    3,
    null,
    null,
    ['U'],
  ],
  'Time Warp': [
    'Sorcery',
    'Target player takes an extra turn after this one.',
    '{3}{U}{U}',
    5,
    null,
    null,
    ['U'],
  ],
  Bear: ['Creature — Bear', 'Vigilance', '{1}{G}', 2, '2', '2', ['G']],
};

async function open(browser) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((cards) => {
    window.__cards = cards;
    window.fetch = async (u, o) => {
      const mk = (name) => {
        const t = cards[name] || cards.Bear;
        return {
          name,
          type_line: t[0],
          oracle_text: t[1],
          mana_cost: t[2],
          cmc: t[3],
          power: t[4],
          toughness: t[5],
          color_identity: t[6],
          legalities: { commander: 'legal' },
          image_uris: { normal: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' },
          oracle_id: 'id-' + name,
        };
      };
      if (String(u).includes('collection'))
        return {
          json: async () => ({ data: JSON.parse(o.body).identifiers.map((i) => mk(i.name)) }),
        };
      if (String(u).includes('/cards/search')) {
        const q = decodeURIComponent(String(u).split('q=')[1] || '');
        window.__lastQ = q;
        const pool = Object.keys(cards).filter((n) =>
          /keyword:partner/.test(q) ? /Partner/.test(cards[n][1]) : true
        );
        return { json: async () => ({ data: pool.map(mk) }) };
      }
      throw new Error('net');
    };
  }, CARDS);
  await page.goto(INDEX);
  return { page, errors };
}

const seedDeck = (page, cmd2) =>
  page.evaluate(async (cmd2) => {
    const cards = [
      { n: 'Sol Ring', q: 1 },
      { n: 'Rhystic Study', q: 1 },
      { n: 'Time Warp', q: 1 },
      { n: 'Bear', q: 1 },
      { n: 'Plains', q: 20 },
      { n: 'Swamp', q: 20 },
      { n: 'Forest', q: 20 },
      { n: 'Island', q: 20 },
    ];
    decks = [{ id: 1, name: 'Partners', cmd: 'Tymna the Weaver', cmd2, cards }];
    selDeck = 1;
    await sfColl(cards.map((c) => c.n).concat('Tymna the Weaver', cmd2 || []));
    return true;
  }, cmd2);

test('partida con dos comandantes: zona de mando, impuesto y daño por separado', async () => {
  const browser = await chromium.launch();
  try {
    const { page, errors } = await open(browser);
    await seedDeck(page, 'Thrasios, Triton Hero');
    await page.evaluate(() => startSandbox());
    await page.waitForFunction(() => typeof S !== 'undefined' && S && S.phase === 'play');
    const r = await page.evaluate(() => {
      const p = S.P[0];
      const o = { cns: p.cns.slice(), cz: p.cz.slice() };
      o.cards = document.querySelectorAll('#zones .cmdz .cd').length;
      // Lanza al segundo comandante: solo él sale de la zona de mando y solo a él se le sube el impuesto.
      S.ap = 0;
      S.ph = 3;
      S.stack = [];
      S.pr = null;
      p.mana = { W: 0, U: 5, B: 0, R: 0, G: 5, C: 5 };
      castCmd(0, 1);
      o.afterCast = { cz: p.cz.slice(), ct: { ...p.ct } };
      S.stack = [];
      p.bf = p.bf.filter((m) => m.c !== 'Thrasios, Triton Hero');
      // Al morir vuelve a la zona de mando y ahora cuesta {2} más; el otro comandante no cambia.
      addBf(0, 'Thrasios, Triton Hero');
      const m = p.bf.find((x) => x.c === 'Thrasios, Triton Hero');
      leaveBf(0, m.id, 'gy');
      o.afterDeath = {
        cz: p.cz.slice(),
        costT: costOf(0, 'Thrasios, Triton Hero')[1],
        costY: costOf(0, 'Tymna the Weaver')[1],
      };
      // Daño de comandante: 21 de UN comandante eliminan; 12 + 12 de dos distintos, no.
      const opp = S.P[1];
      opp.cd[0] = {};
      S.P[0].cd[1] = {};
      cdmg(0, 1, 12, 0); // el dummy no tiene comandantes: clave genérica
      o.generic = { ...S.P[0].cd[1] };
      return o;
    });
    assert.deepEqual(r.cns, ['Tymna the Weaver', 'Thrasios, Triton Hero']);
    assert.deepEqual(r.cz, r.cns, 'ambos empiezan en la zona de mando');
    assert.equal(r.cards, 2, 'se dibujan las dos cartas en la zona de mando');
    assert.deepEqual(r.afterCast.cz, ['Tymna the Weaver']);
    assert.equal(r.afterCast.ct['Thrasios, Triton Hero'], 1);
    assert.equal(r.afterCast.ct['Tymna the Weaver'], undefined);
    assert.deepEqual(r.afterDeath.cz.sort(), ['Thrasios, Triton Hero', 'Tymna the Weaver']);
    assert.equal(r.afterDeath.costT, 2, 'impuesto de {2} solo para el comandante lanzado');
    assert.equal(r.afterDeath.costY, 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('daño de comandante: 21 de un mismo comandante eliminan; repartido entre los dos, no', async () => {
  const browser = await chromium.launch();
  try {
    const { page } = await open(browser);
    await seedDeck(page, 'Thrasios, Triton Hero');
    await page.evaluate(() => startSandbox());
    await page.waitForFunction(() => typeof S !== 'undefined' && S && S.phase === 'play');
    const r = await page.evaluate(() => {
      // El jugador 1 (dummy) recibe daño de los comandantes del jugador 0.
      const me = S.P[0],
        v = S.P[1];
      S.sbx = false; // en el sandbox no se elimina a nadie
      v.life = 100;
      v.dead = false;
      v.cd[0] = {};
      v.cd[0][me.cns[0]] = 12;
      v.cd[0][me.cns[1]] = 12;
      chk();
      const split = { dead: !!v.dead };
      v.cd[0][me.cns[1]] = 21;
      chk();
      return { split, one: { dead: !!v.dead } };
    });
    assert.equal(r.split.dead, false, '12 + 12 de dos comandantes distintos no es letal');
    assert.equal(r.one.dead, true, '21 de uno solo sí');
  } finally {
    await browser.close();
  }
});

test('constructor: el segundo comandante solo admite parejas compatibles', async () => {
  const browser = await chromium.launch();
  try {
    const { page } = await open(browser);
    const r = await page.evaluate(async () => {
      go('builder');
      ED = {
        id: 0,
        name: '',
        cmd: 'Tymna the Weaver',
        cmd2: null,
        cards: [{ n: 'Sol Ring', q: 1 }],
      };
      await sfColl([
        'Tymna the Weaver',
        'Thrasios, Triton Hero',
        'Atraxa, Praetors’ Voice',
        'Sol Ring',
      ]);
      BMODE = 'card';
      edRender();
      const out = {};
      out.hasAddBtn = /Añadir segundo comandante/.test($('bright').innerHTML);
      pickCmd2();
      out.mode = BMODE;
      bpick('Atraxa, Praetors’ Voice'); // sin Partner: se rechaza
      out.afterBad = { cmd2: ED.cmd2, mode: BMODE };
      bpick('Thrasios, Triton Hero');
      out.afterGood = {
        cmd2: ED.cmd2,
        mode: BMODE,
        inCards: ED.cards.some((c) => c.n === 'Thrasios, Triton Hero'),
      };
      out.slots = $('bright').querySelectorAll('.cmdslot').length;
      out.ci = cidOf(cmdsOf(ED)).join('');
      // Un comandante sin Partner no ofrece segundo comandante.
      ED.cmd = 'Atraxa, Praetors’ Voice';
      ED.cmd2 = null;
      edRender();
      out.noBtnForAtraxa = !/Añadir segundo comandante/.test($('bright').innerHTML);
      return out;
    });
    assert.equal(r.hasAddBtn, true);
    assert.equal(r.mode, 'cmd2');
    assert.deepEqual(
      r.afterBad,
      { cmd2: null, mode: 'cmd2' },
      'una pareja incompatible se rechaza'
    );
    assert.deepEqual(r.afterGood, { cmd2: 'Thrasios, Triton Hero', mode: 'card', inCards: false });
    assert.equal(r.slots >= 2, true);
    assert.equal(r.ci, 'WUBG');
    assert.equal(r.noBtnForAtraxa, true);
  } finally {
    await browser.close();
  }
});

test('un mazo con dos comandantes cuenta 98 + 2 = 100 y avisa si la pareja no es válida', async () => {
  const browser = await chromium.launch();
  try {
    const { page } = await open(browser);
    const r = await page.evaluate(async () => {
      await sfColl([
        'Tymna the Weaver',
        'Thrasios, Triton Hero',
        'Atraxa, Praetors’ Voice',
        'Plains',
        'Sol Ring',
      ]);
      const cards = [
        { n: 'Sol Ring', q: 1 },
        { n: 'Plains', q: 97 },
      ];
      return {
        ok: warns({ cmd: 'Tymna the Weaver', cmd2: 'Thrasios, Triton Hero', cards }).filter((w) =>
          /cartas|Partner/.test(w)
        ),
        bad: warns({ cmd: 'Tymna the Weaver', cmd2: 'Atraxa, Praetors’ Voice', cards }).some((w) =>
          /no pueden ser comandantes/.test(w)
        ),
      };
    });
    assert.deepEqual(r.ok, [], '98 + 2 comandantes = 100 y la pareja es válida');
    assert.equal(r.bad, true);
  } finally {
    await browser.close();
  }
});

test('analizador de bracket en el constructor y bracket objetivo', async () => {
  const browser = await chromium.launch();
  try {
    const { page } = await open(browser);
    const r = await page.evaluate(async () => {
      go('builder');
      ED = {
        id: 0,
        name: '',
        cmd: 'Tymna the Weaver',
        cmd2: null,
        cards: [
          { n: 'Sol Ring', q: 1 },
          { n: 'Rhystic Study', q: 1 },
          { n: 'Time Warp', q: 1 },
        ],
      };
      await sfColl(['Tymna the Weaver', 'Sol Ring', 'Rhystic Study', 'Time Warp']);
      edRender();
      const html = () => $('bright').innerHTML;
      const o = {
        panel: /Analizador de bracket/.test(html()),
        badge: (html().match(/class="bk b(\d)"/) || [])[1],
      };
      setBT(2);
      o.over2 = /Supera el bracket 2/.test(html());
      setBT(3);
      o.fits3 = /Encaja en el bracket 3/.test(html());
      o.gc = /Game Changers: 1/.test(html());
      return o;
    });
    assert.equal(r.panel, true);
    assert.equal(r.badge, '3', 'Rhystic Study es Game Changer: mínimo bracket 3');
    assert.equal(r.over2, true);
    assert.equal(r.fits3, true);
    assert.equal(r.gc, true);
  } finally {
    await browser.close();
  }
});

test('buscar mazos: el filtro de bracket construye la ruta de EDHREC y la consulta de Archidekt', async () => {
  const browser = await chromium.launch();
  try {
    const { page } = await open(browser);
    const r = await page.evaluate(() => {
      const o = {};
      o.paths = [0, 1, 2, 3, 4, 5].map((b) => avgPath('atraxa-praetors-voice', b));
      o.arch = archUrl({ cmd: 'Atraxa, Praetors’ Voice', br: 3 });
      o.archAny = archUrl({ br: 0 });
      o.pair = pairSlug('Thrasios, Triton Hero', 'Tymna the Weaver');
      const list = [
        { id: 1, edhBracket: 2 },
        { id: 2, edhBracket: 3 },
        { id: 3, edhBracket: 3 },
      ];
      o.f3 = archFilter(list, 3);
      o.noInfo = archFilter([{ id: 1 }, { id: 2 }], 3);
      return o;
    });
    assert.deepEqual(r.paths, [
      'average-decks/atraxa-praetors-voice',
      'average-decks/atraxa-praetors-voice/exhibition',
      'average-decks/atraxa-praetors-voice/core',
      'average-decks/atraxa-praetors-voice/upgraded',
      'average-decks/atraxa-praetors-voice/optimized',
      'average-decks/atraxa-praetors-voice/cedh',
    ]);
    assert.match(r.arch, /edhBracket=3/);
    assert.match(r.arch, /commanders=/);
    assert.doesNotMatch(r.archAny, /edhBracket|commanders/);
    assert.equal(r.pair, 'thrasios-triton-hero-tymna-the-weaver');
    assert.deepEqual(
      r.f3.list.map((d) => d.id),
      [2, 3]
    );
    assert.equal(r.f3.exact, true);
    assert.equal(r.noInfo.exact, false, 'si Archidekt no informa el bracket no se finge un filtro');
    assert.equal(r.noInfo.list.length, 2);
  } finally {
    await browser.close();
  }
});

test('pantalla Buscar mazos: el selector de bracket se recuerda y muestra el botón', async () => {
  const browser = await chromium.launch();
  try {
    const { page } = await open(browser);
    const r = await page.evaluate(() => {
      openFind();
      setFBR(4);
      const o = {
        FBR,
        btnHidden: $('fbrb').classList.contains('hide'),
        info: $('fbrt').textContent.slice(0, 10),
        saved: LS.g('edh_fbr', 0),
      };
      setFBR(0);
      o.btnHiddenAfter = $('fbrb').classList.contains('hide');
      return o;
    });
    assert.equal(r.FBR, 4);
    assert.equal(r.btnHidden, false);
    assert.equal(r.saved, 4);
    assert.match(r.info, /Optimizado/);
    assert.equal(r.btnHiddenAfter, true);
  } finally {
    await browser.close();
  }
});
