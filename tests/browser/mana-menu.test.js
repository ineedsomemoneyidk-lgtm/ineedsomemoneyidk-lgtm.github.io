/* Minimenú de maná: al girar una carta de «cualquier color» se elige el maná (X casillas) y se ve lo que cuesta.
   Sin red: se simula la respuesta de Scryfall con cartas de prueba. Ejecutar: node --test tests/browser/mana-menu.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const INDEX = pathToFileURL(path.join(__dirname, '..', '..', 'index.html')).href;

const CARDS = {
  'Sol Ring': ['Artifact', '{T}: Add {C}{C}.', '{1}', 1],
  'Black Lotus': ['Artifact', '{T}, Sacrifice Black Lotus: Add three mana of any one color.', '{0}', 0],
  'Jeweled Lotus': [
    'Artifact',
    '{T}, Sacrifice Jeweled Lotus: Add three mana of any one color. Spend this mana only to cast your commander.',
    '{3}',
    3,
  ],
  'Mana Confluence': ['Land', '{T}, Pay 1 life: Add one mana of any color.', '', 0],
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
  await page.evaluate((cards) => {
    for (const [n, t] of Object.entries(cards))
      CACHE[n] = { n, t: t[0], o: t[1], mc: t[2], cost: t[3], ci: [], im: '' };
    const P = S.P[0];
    P.bf = [];
    S.ph = 3;
    S.ap = 0;
    Object.keys(cards).forEach((n) => n !== 'Bear' && addBf(0, n));
    render();
  }, CARDS);
  return page;
}

const idOf = (page, n) => page.evaluate((n) => S.P[0].bf.find((m) => m.c === n).id, n);
const dbl = async (page, n) => {
  await page.locator(`[data-id="${await idOf(page, n)}"]`).first().dblclick();
  await page.waitForTimeout(100);
};
const pool = (page) => page.evaluate(() => S.P[0].mana);
const onBf = (page, n) => page.evaluate((n) => S.P[0].bf.some((m) => m.c === n), n);

test('Sol Ring da {C}{C} directo, sin preguntar', async () => {
  const browser = await chromium.launch();
  try {
    const page = await open(browser);
    await dbl(page, 'Sol Ring');
    assert.equal(await page.isVisible('#md'), false);
    assert.equal((await pool(page)).C, 2);
  } finally {
    await browser.close();
  }
});

test('Black Lotus: menú con 3 casillas, el color elegido llena las tres, da 3 manas y se sacrifica', async () => {
  const browser = await chromium.launch();
  try {
    const page = await open(browser);
    await dbl(page, 'Black Lotus');
    assert.equal(await page.isVisible('#md'), true);
    assert.equal(await page.locator('#mdb .mnslot').count(), 3, 'X = 3 manas');
    assert.match(await page.innerText('#mdb'), /Se sacrifica/);
    assert.equal(await page.locator('#mdb button.pri[disabled]').count(), 1, 'no se confirma sin elegir');
    await page.locator('#mdb .mnslot').first().locator('button').nth(2).click(); // B
    await page.locator('#mdb button.pri:not(.mnc)').click();
    const p = await pool(page);
    assert.equal(p.B, 3);
    assert.equal(await onBf(page, 'Black Lotus'), false);
    assert.equal(await page.isVisible('#md'), false);
  } finally {
    await browser.close();
  }
});

test('Jeweled Lotus muestra la restricción de gasto; Cancelar no gira ni gasta la carta', async () => {
  const browser = await chromium.launch();
  try {
    const page = await open(browser);
    await dbl(page, 'Jeweled Lotus');
    assert.match(await page.innerText('#mdb'), /only to cast your commander/);
    await page.locator('#mdb button', { hasText: 'Cancelar' }).click();
    assert.equal(await onBf(page, 'Jeweled Lotus'), true);
    assert.deepEqual(Object.values(await pool(page)), [0, 0, 0, 0, 0, 0]);
  } finally {
    await browser.close();
  }
});

test('Mana Confluence: 1 maná, muestra el coste de vida y al elegir color lo paga', async () => {
  const browser = await chromium.launch();
  try {
    const page = await open(browser);
    await dbl(page, 'Mana Confluence');
    assert.equal(await page.locator('#mdb .mnslot').count(), 1);
    assert.match(await page.innerText('#mdb'), /Pagas 1 de vida/);
    const life0 = await page.evaluate(() => S.P[0].life);
    await page.locator('#mdb .mnslot').first().locator('button').nth(3).click(); // R
    assert.equal((await pool(page)).R, 1);
    assert.equal(await page.evaluate(() => S.P[0].life), life0 - 1);
  } finally {
    await browser.close();
  }
});
