/* Fondo propio (subir imagen, encuadre) y zona de maná fuera de la mano.
   Ejecutar: node --test tests/browser/background.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const INDEX = pathToFileURL(path.join(__dirname, '..', '..', 'index.html')).href;

async function png(page, w, h) {
  const b64 = await page.evaluate(
    ([w, h]) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d'),
        g = x.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#c0392b');
      g.addColorStop(1, '#2980b9');
      x.fillStyle = g;
      x.fillRect(0, 0, w, h);
      return c.toDataURL('image/png').split(',')[1];
    },
    [w, h]
  );
  return Buffer.from(b64, 'base64');
}

test('subir imagen, ajustar encuadre y guardarlo', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(INDEX);
    await page.evaluate(() => bgPick('custom'));
    assert.ok(await page.locator('#bgp').isVisible(), 'abre el editor');
    await page.locator('#mdb input[type=file]').setInputFiles({
      name: 'f.png',
      mimeType: 'image/png',
      buffer: await png(page, 400, 1200), // vertical: se recorta mucho en pantalla horizontal
    });
    await page.waitForFunction(() => BG === 'custom');
    assert.match(await page.locator('#bgh').textContent(), /Se recorta|pequeña/);
    // Ajuste: "Ajustar entera" deja bordes → avisa
    await page.evaluate(() => bgSet('fit', 'contain'));
    assert.match(await page.locator('#bgh').textContent(), /bordes vac/);
    await page.evaluate(() => bgSet('fit', 'cover'));
    await page.evaluate(() => bgSet('y', 20));
    const bg = await page.evaluate(() => document.body.style.getPropertyValue('--bg'));
    assert.match(bg, /20%/);
    // Se conserva al recargar
    await page.reload();
    assert.equal(await page.evaluate(() => BG), 'custom');
    assert.equal(await page.evaluate(() => BGC.y), 20);
    assert.match(await page.evaluate(() => document.body.style.getPropertyValue('--bg')), /url\(/);
    // Quitar
    await page.evaluate(() => openBgEd());
    await page.evaluate(() => bgRemove());
    assert.equal(await page.evaluate(() => BG), 'slate');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('el maná no queda tapado por la mano', async () => {
  const browser = await chromium.launch();
  try {
    for (const vp of [
      { width: 1280, height: 720 },
      { width: 900, height: 600 },
      { width: 800, height: 600 },
      { width: 390, height: 800 },
    ]) {
      const page = await browser.newPage({ viewport: vp });
      await page.addInitScript(() => {
        window.fetch = async (u, o) => {
          if (!String(u).includes('collection')) throw new Error('net');
          return {
            json: async () => ({
              data: JSON.parse(o.body).identifiers.map(({ name }) => ({
                name, type_line: 'Creature — Bear', oracle_text: '', mana_cost: '{1}{G}', cmc: 2,
                power: '2', toughness: '2', color_identity: [], legalities: { commander: 'legal' },
                image_uris: { normal: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }, oracle_id: 'id-' + name,
              })),
            }),
          };
        };
      });
      await page.goto(INDEX);
      await page.evaluate(() => startSandbox());
      await page.waitForFunction(() => S && S.phase === 'play');
      await page.evaluate(() => {
        S.P[0].hand = Array(9).fill('Bear');
        render();
      });
      const r = await page.evaluate(() => {
        const m = $('mana').getBoundingClientRect();
        const cards = [...document.querySelectorAll('#hand .cd')].map((c) => c.getBoundingClientRect());
        return {
          m: [m.left, m.top, m.right, m.bottom],
          hit: cards.some((c) => c.left < m.right && c.right > m.left && c.top < m.bottom && c.bottom > m.top),
          inView: m.top >= 0 && m.bottom <= innerHeight,
          board: [...document.querySelectorAll('#boards .cd')].some((c) => {
            const k = c.getBoundingClientRect();
            return k.left < m.right && k.right > m.left && k.top < m.bottom && k.bottom > m.top;
          }),
        };
      });
      await page.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/mana-' + vp.width + '.png' : undefined });
      assert.equal(r.hit, false, 'mano y maná no se solapan en ' + vp.width + ' ' + JSON.stringify(r));
      assert.equal(r.inView, true);
      assert.equal(r.board, false, 'no tapa cartas del campo');
      await page.close();
    }
  } finally {
    await browser.close();
  }
});

test('zona de tierras: una sola franja sobre la mano, sin crecer ni tapar el maná', async () => {
  const browser = await chromium.launch();
  try {
    for (const vp of [
      { width: 1280, height: 720 },
      { width: 900, height: 600 },
      { width: 390, height: 800 },
    ]) {
      const page = await browser.newPage({ viewport: vp });
      await page.addInitScript(() => {
        window.fetch = async (u, o) => {
          if (!String(u).includes('collection')) throw new Error('net');
          return {
            json: async () => ({
              data: JSON.parse(o.body).identifiers.map(({ name }) => ({
                name, type_line: 'Basic Land — Plains', oracle_text: '{T}: Add {W}.', mana_cost: '', cmc: 0,
                color_identity: [], legalities: { commander: 'legal' },
                image_uris: { normal: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }, oracle_id: 'id-' + name,
              })),
            }),
          };
        };
      });
      await page.goto(INDEX);
      await page.evaluate(() => startSandbox());
      await page.waitForFunction(() => S && S.phase === 'play');
      const r = await page.evaluate(async () => {
        CACHE['Plains'] = { n: 'Plains', t: 'Basic Land — Plains', o: '{T}: Add {W}.', mc: '', cost: 0, ci: [], im: '' };
        S.P[0].hand = Array(7).fill('Plains');
        const h = [];
        for (const n of [4, 40]) {
          S.P[0].bf = [];
          for (let i = 0; i < n; i++) addBf(0, 'Plains');
          LZ = 1;
          render();
          await new Promise((r) => setTimeout(r, 700));
          const z = document.querySelector('.lzone').getBoundingClientRect();
          const hand = [...document.querySelectorAll('#hand .cd')].map((c) => c.getBoundingClientRect().top);
          const m = $('mana').getBoundingClientRect();
          const cs = [...document.querySelectorAll('.lzone .cd')].map((c) => c.getBoundingClientRect());
          h.push({
            n, top: z.top, bottom: z.bottom, height: z.height,
            handTop: Math.min(...hand),
            overMana: cs.some((k) => k.left < m.right && k.right > m.left && k.top < m.bottom && k.bottom > m.top),
          });
        }
        return h;
      });
      assert.ok(Math.abs(r[0].height - r[1].height) < 2, 'la franja no crece con más tierras ' + JSON.stringify(r));
      for (const x of r) {
        assert.ok(x.bottom <= x.handTop + 4, 'sobre la mano ' + vp.width + JSON.stringify(x));
        assert.equal(x.overMana, false, 'no tapa el maná ' + vp.width);
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
});
