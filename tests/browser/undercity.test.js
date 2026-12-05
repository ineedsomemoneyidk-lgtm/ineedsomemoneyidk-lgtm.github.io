/* Menús de Undercity y de reparto de daño en un navegador real. Sin red (se simula Scryfall).
   Ejecutar: node --test tests/browser/undercity.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const INDEX = pathToFileURL(path.join(__dirname, '..', '..', 'index.html')).href;
const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';

async function open(browser) {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((gif) => {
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
            image_uris: { normal: gif },
            oracle_id: 'id-' + name,
          })),
        }),
      };
    };
  }, GIF);
  await page.goto(INDEX);
  await page.evaluate(() => startSandbox());
  await page.waitForFunction(() => typeof S !== 'undefined' && S && S.phase === 'play');
  await page.evaluate(() => {
    CACHE.Bear = { n: 'Bear', t: 'Creature — Bear', o: '', mc: '{1}{G}', cost: 2, ci: [], im: '', pt: '2/2' };
    CACHE.Dragon = { n: 'Dragon', t: 'Creature — Dragon', o: '', mc: '{4}{R}{R}', cost: 6, ci: [], im: '', pt: '5/5' };
    PAR = {};
  });
  return { page, errors };
}

test('Undercity: menú de sala, y luego menú de criatura para la Forja', async () => {
  const browser = await chromium.launch();
  try {
    const { page, errors } = await open(browser);
    await page.evaluate(() => {
      S.P[0].bf = [];
      S.P[1].bf = [];
      addBf(0, 'Bear');
      addBf(1, 'Dragon');
      S.P[0].dun = 'entrance';
      venture(0);
      render();
    });
    const box = page.locator('#chn');
    await box.waitFor({ state: 'visible' });
    const txt = await box.innerText();
    assert.match(txt, /Undercity: ¿a qué sala avanzas\?/);
    assert.match(txt, /Forja/);
    assert.match(txt, /Pozo perdido/);
    await box.getByRole('button', { name: /Forja/ }).click();
    await page.waitForFunction(() => /elige la criatura/.test(document.getElementById('chn').innerText));
    await box.getByLabel('Elegir Dragon').click();
    const ctr = await page.evaluate(() => S.P[1].bf[0].ct['+1/+1']);
    assert.equal(ctr, 2);
    assert.equal(await page.evaluate(() => S.P[0].dun), 'forge');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('reparto del daño: menú con +/−, «Repartir» solo con el total justo', async () => {
  const browser = await chromium.launch();
  try {
    const { page, errors } = await open(browser);
    await page.evaluate(() => {
      S.P[0].bf = [];
      S.P[1].bf = [];
      S.ap = 0;
      S.ph = 4;
      addBf(0, 'Dragon').tc = -9;
      addBf(1, 'Bear');
      addBf(1, 'Bear');
      const a = S.P[0].bf[0].id;
      S.cb = { atk: [{ q: 0, id: a, def: 1, pw: null }], blk: S.P[1].bf.map((b) => ({ q: 1, b: b.id, a })) };
      nextPhase();
    });
    const box = page.locator('#chn');
    await box.waitFor({ state: 'visible' });
    assert.match(await box.innerText(), /reparte 5 de daño/);
    const go = box.getByRole('button', { name: 'Repartir' });
    assert.equal(await go.isEnabled(), true, 'el reparto automático inicial ya es válido');
    /* quitar uno del primer bloqueador deja el total en 4: no se puede repartir */
    await box.getByRole('button', { name: 'Menos' }).first().click();
    assert.equal(await go.isEnabled(), false);
    await box.getByRole('button', { name: 'Más' }).first().click();
    assert.equal(await go.isEnabled(), true);
    await go.click();
    await page.waitForFunction(() => !S.ch);
    assert.equal(await page.evaluate(() => S.P[1].bf.length), 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('efectos de cartas: vista de lista como opción, y marcar cartas «sin efecto» de golpe', async () => {
  const browser = await chromium.launch();
  try {
    const { page, errors } = await open(browser);
    const nombres = await page.evaluate(() => {
      for (const n of ['Rara A', 'Rara B'])
        CACHE[n] = {
          n,
          t: 'Creature — Weird',
          o: 'Whenever a creature frobnicates, shuffle the quux into the zorb.',
          mc: '{2}',
          cost: 2,
          ci: [],
          im: '',
          pt: '1/1',
        };
      PAR = {};
      S.P[0].bf = [];
      addBf(0, 'Rara A');
      addBf(0, 'Rara B');
      render();
      return pendFx();
    });
    assert.deepEqual(nombres, ['Rara A', 'Rara B']);
    await page.evaluate(() => openFx());
    const md = page.locator('#md');
    /* pestaña «Sin automatizar»: solo la lista, sin selectores de definir */
    const md = page.locator('#md');
    assert.equal(await md.locator('select.fw').count(), 0);
    assert.equal(await md.locator('.fxl').count(), 2);
    /* marcar solo la primera y mandarla a «sin efecto» */
    await md.getByLabel('Marcar Rara A').check();
    await md.getByRole('button', { name: 'Sin efecto a las marcadas' }).click();
    await page.waitForFunction(() => FXUSR['Rara A'] && FXUSR['Rara A'].ig === 1);
    assert.equal(await page.evaluate(() => !!FXUSR['Rara B']), false);
    /* «Editar…» abre el editor por bloques con esa carta */
    await page.waitForFunction(() => document.querySelectorAll('#md .fxl').length === 2);
    await md.getByRole('button', { name: 'Editar…' }).last().click();
    await page.waitForFunction(() => document.querySelectorAll('#md .fxb, #md #fxcard').length >= 1);
    assert.equal(await page.evaluate(() => FXT), 'edit');
    assert.equal(await page.evaluate(() => FXED && FXED.n), 'Rara B');
    /* armar un bloque y verlo descrito */
    await md.getByRole('button', { name: /Añadir efecto \(bloque\)/ }).click();
    await page.waitForFunction(() => document.querySelectorAll('#md .fxb').length === 1);
    assert.ok((await md.locator('.fxb .okc').first().textContent()).includes('robas 1 carta'));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
