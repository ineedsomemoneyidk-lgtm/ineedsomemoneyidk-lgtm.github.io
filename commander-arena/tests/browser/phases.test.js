/* Mantenimiento y robo: el robo es automático y ambas fases se saltan solas si no hay nada que usar.
   Sin red: se simula la respuesta de Scryfall con cartas de prueba. Ejecutar: node --test tests/browser/phases.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const INDEX = pathToFileURL(path.join(__dirname, '..', '..', 'index.html')).href;

const CARDS = {
  Plains: ['Basic Land — Plains', '{T}: Add {W}.', '', 0],
  Swamp: ['Basic Land — Swamp', '{T}: Add {B}.', '', 0],
  'Swords to Plowshares': [
    'Instant',
    'Exile target creature. Its controller gains life equal to its power.',
    '{W}',
    1,
  ],
  'Evolving Wilds': [
    'Land',
    '{T}, Sacrifice Evolving Wilds: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.',
    '',
    0,
  ],
  'Mind Stone': [
    'Artifact',
    '{T}: Add {C}.\n{1}, {T}, Sacrifice Mind Stone: Draw a card.',
    '{2}',
    2,
  ],
  Bear: ['Creature — Bear', 'Vigilance', '{1}{G}', 2, '2', '2'],
};

async function open(browser) {
  const page = await browser.newPage();
  await page.addInitScript((cards) => {
    window.fetch = async (u, o) => {
      if (!String(u).includes('collection')) throw new Error('net');
      const ids = JSON.parse(o.body).identifiers;
      return {
        json: async () => ({
          data: ids.map(({ name }) => {
            const t = cards[name] || cards.Bear;
            return {
              name,
              type_line: t[0],
              oracle_text: t[1],
              mana_cost: t[2],
              cmc: t[3],
              power: t[4],
              toughness: t[5],
              color_identity: [],
              legalities: { commander: 'legal' },
              image_uris: { normal: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' },
              oracle_id: 'id-' + name,
            };
          }),
        }),
      };
    };
  }, CARDS);
  await page.goto(INDEX);
  await page.evaluate(() => startSandbox());
  await page.waitForFunction(() => typeof S !== 'undefined' && S && S.phase === 'play');
  // Registra las cartas de prueba para poder ponerlas en mesa o en mano.
  await page.evaluate((cards) => {
    for (const [n, t] of Object.entries(cards))
      CACHE[n] = { n, t: t[0], o: t[1], mc: t[2], cost: t[3], ci: [], im: '' };
  }, CARDS);
  return page;
}

/* Pasa a un turno nuevo desde la fase final y devuelve en qué fase se queda y cuánto robó. */
const newTurn = (page, setup) =>
  page.evaluate((setup) => {
    const P = S.P[0];
    P.bf = [];
    P.hand = ['Bear'];
    P.lib = ['Bear', 'Bear', 'Bear'];
    S.nodraw = false;
    new Function('S', 'P', 'addBf', setup)(S, P, addBf);
    S.ph = 6;
    const hand = P.hand.length;
    nextPhase();
    return { ph: S.ph, drew: P.hand.length - hand, log: S.log.slice(0, 8).map((x) => x[0]) };
  }, setup);

test('sin nada que usar: roba solo y salta mantenimiento y robo hasta Principal 1', async () => {
  const browser = await chromium.launch();
  try {
    const page = await open(browser);
    const r = await newTurn(page, "addBf(0, 'Plains');");
    assert.equal(r.drew, 1, 'el robo del turno es automático');
    assert.equal(r.ph, 3, 'debe quedar en Principal 1');
    assert.ok(r.log.some((l) => /Mantenimiento omitido/.test(l)));
    assert.ok(r.log.some((l) => /Robo terminado/.test(l)));
  } finally {
    await browser.close();
  }
});

test('con una tierra de búsqueda o Mind Stone en mesa también se saltan (se usan en la principal)', async () => {
  const browser = await chromium.launch();
  try {
    const page = await open(browser);
    for (const setup of [
      "addBf(0, 'Evolving Wilds'); addBf(0, 'Plains');",
      "addBf(0, 'Mind Stone'); addBf(0, 'Plains');",
    ]) {
      const r = await newTurn(page, setup);
      assert.equal(r.ph, 3, setup);
      assert.equal(r.drew, 1, setup);
    }
  } finally {
    await browser.close();
  }
});

test('con un instantáneo que sí puedes pagar, el turno se detiene en mantenimiento', async () => {
  const browser = await chromium.launch();
  try {
    const page = await open(browser);
    const r = await newTurn(page, "addBf(0, 'Plains'); P.hand = ['Swords to Plowshares'];");
    assert.equal(r.ph, 1, 'debe esperar en Mantenimiento para poder responder');
  } finally {
    await browser.close();
  }
});
