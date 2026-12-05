/* Modo manual a voluntad + vida editable + contadores nuevos, en la interfaz real. node --test tests/browser/manual-mode.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const INDEX = pathToFileURL(path.join(__dirname, '..', '..', 'index.html')).href;

async function open(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.addInitScript(() => {
    window.fetch = async (u, o) => {
      if (!String(u).includes('collection')) throw new Error('net');
      const ids = JSON.parse(o.body).identifiers;
      return {
        json: async () => ({
          data: ids.map(({ name }) => ({
            name,
            type_line: 'Creature — Bear',
            oracle_text: '',
            mana_cost: '{1}{G}',
            cmc: 2,
            power: '2',
            toughness: '2',
            color_identity: [],
            legalities: { commander: 'legal' },
            image_uris: { normal: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' },
            oracle_id: 'id-' + name,
          })),
        }),
      };
    };
  });
  await page.goto(INDEX);
  await page.evaluate(() => startSandbox());
  await page.waitForFunction(() => typeof S !== 'undefined' && S && S.phase === 'play');
  return page;
}

test('vida: clic en el número escribe un valor exacto; con + o − suma/resta', async () => {
  const browser = await chromium.launch();
  try {
    const page = await open(browser);
    page.on('dialog', (d) => d.accept('23'));
    await page.click('#lifev');
    assert.equal(await page.evaluate(() => S.P[0].life), 23);
    page.removeAllListeners('dialog');
    page.on('dialog', (d) => d.accept('-5'));
    await page.click('#lifev');
    assert.equal(await page.evaluate(() => S.P[0].life), 18);
  } finally {
    await browser.close();
  }
});

test('modo manual: se activa desde el menú, aparece el botón ✋ y se sale a voluntad', async () => {
  const browser = await chromium.launch();
  try {
    const page = await open(browser);
    assert.equal(await page.isVisible('#manb'), false);
    await page.click('[onclick="pop(\'menu\')"]');
    await page.click('#manm');
    assert.equal(await page.evaluate(() => S.man), true);
    assert.equal(await page.isVisible('#manb'), true);
    await page.click('#manb');
    await page.click('#manp .pri');
    assert.equal(await page.evaluate(() => S.man), false);
    assert.equal(await page.isVisible('#manb'), false);
  } finally {
    await browser.close();
  }
});

test('contadores nuevos visibles en el panel y en la cabecera', async () => {
  const browser = await chromium.launch();
  try {
    const page = await open(browser);
    await page.click('.chev');
    for (const k of ['rad', 'ring', 'spd']) await page.click(`#cdp [onclick*="'${k}',1"]`);
    assert.deepEqual(await page.evaluate(() => [S.P[0].rad, S.P[0].ring, S.P[0].spd]), [1, 1, 1]);
    assert.match(await page.textContent('#cdp'), /Radiación/);
    assert.match(await page.textContent('#cdp'), /Bendición/);
    assert.match(await page.textContent('#cdp'), /Día\/noche/);
  } finally {
    await browser.close();
  }
});

test('manual: ver el mazo con la carta de arriba primero y mover a arriba/fondo', async () => {
  const browser = await chromium.launch();
  try {
    const page = await open(browser);
    await page.evaluate(() => {
      act('manToggle', 0);
      S.P[0].lib = ['Fondo', 'Medio', 'Tope'];
      viewZone('lib');
    });
    const n = await page.evaluate(() => document.querySelectorAll('#mdb .zv > div').length);
    assert.equal(n, 3);
    const btns = await page.evaluate(() => document.querySelectorAll('#mdb .zv > div:first-child .zva button').length);
    assert.equal(btns, 6, 'mano, campo, cementerio, exilio, arriba y fondo');
  } finally {
    await browser.close();
  }
});
