/* Tutores: cuadro de búsqueda por nombre en la lista de la biblioteca, y la biblioteca se baraja al terminar.
   Sin red. Ejecutar: node --test tests/browser/tutor-search.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const INDEX = pathToFileURL(path.join(__dirname, '..', '..', 'index.html')).href;
const LIB = ['Sol Ring', 'Swamp', 'Island', 'Cultivar Árbol', 'Cultivate', 'Cursed Scroll', 'Counterspell', 'Forest'];

async function open(browser) {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    window.fetch = async (u, o) => {
      if (!String(u).includes('collection')) throw new Error('net');
      const ids = JSON.parse(o.body).identifiers;
      return {
        json: async () => ({
          data: ids.map(({ name }) => ({
            name,
            type_line: 'Artifact',
            oracle_text: '',
            mana_cost: '{0}',
            cmc: 0,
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
  await page.evaluate((lib) => {
    const img = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
    lib.forEach((n) => (CACHE[n] = { n, t: 'Artifact', o: '', mc: '', cost: 0, ci: [], im: img }));
    S.P[0].lib = lib.slice();
    S.ch = { k: 'tutor', q: 0, id: 9999, left: 1, n: 1, d: '', nm: null, mv: null, dst: ['hand'] };
    delete S.ch.k;
    render();
  }, LIB);
  return page;
}

const names = (page) => page.$$eval('#tug .cd', (els) => els.map((e) => e.getAttribute('aria-label').replace(/^Elegir /, '')));

test('el cuadro de búsqueda filtra por nombre (sin mayúsculas ni acentos) y conserva el foco al escribir', async () => {
  const browser = await chromium.launch();
  try {
    const page = await open(browser);
    assert.equal((await names(page)).length, LIB.length);
    await page.keyboard.type('cu'); // el cuadro ya tiene el foco al abrirse
    assert.deepEqual((await names(page)).sort(), ['Cultivar Árbol', 'Cultivate', 'Cursed Scroll']);
    await page.keyboard.type('lti');
    assert.equal((await names(page)).length, 2);
    await page.keyboard.type('vate');
    assert.deepEqual(await names(page), ['Cultivate']);
    assert.equal(await page.inputValue('#tuq'), 'cultivate');
    /* una carta con acento se encuentra sin escribirlo */
    await page.fill('#tuq', 'arbol');
    assert.deepEqual(await names(page), ['Cultivar Árbol']);
    /* varias palabras en cualquier orden */
    await page.fill('#tuq', 'ring sol');
    assert.deepEqual(await names(page), ['Sol Ring']);
    await page.fill('#tuq', 'zzz');
    assert.deepEqual(await names(page), []);
    assert.match(await page.innerText('#tug'), /Ninguna carta coincide/);
  } finally {
    await browser.close();
  }
});

test('un re-render con el cuadro enfocado no borra lo escrito ni quita el foco', async () => {
  const browser = await chromium.launch();
  try {
    const page = await open(browser);
    await page.keyboard.type('cult');
    await page.evaluate(() => render());
    assert.equal(await page.inputValue('#tuq'), 'cult');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'tuq');
    await page.keyboard.type('i');
    assert.equal(await page.inputValue('#tuq'), 'culti');
  } finally {
    await browser.close();
  }
});

test('Enter elige la carta cuando solo queda una; con varias no elige; al terminar se baraja', async () => {
  const browser = await chromium.launch();
  try {
    const page = await open(browser);
    await page.evaluate(() => {
      window.__r = 0;
      const r = Math.random;
      Math.random = () => (window.__r++, r());
    });
    await page.keyboard.type('cu');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => S.P[0].hand.includes('Cultivate')), false, 'con 3 coincidencias Enter no elige');
    await page.keyboard.type('ltivate');
    await page.keyboard.press('Enter');
    const st = await page.evaluate(() => ({
      hand: S.P[0].hand.includes('Cultivate'),
      lib: S.P[0].lib.length,
      ch: !!S.ch,
      sh: window.__r,
      log: S.log.some((l) => /baraja su biblioteca/.test(typeof l === 'string' ? l : JSON.stringify(l))),
    }));
    assert.equal(st.hand, true);
    assert.equal(st.lib, LIB.length - 1);
    assert.equal(st.ch, false);
    assert.ok(st.sh >= LIB.length - 2, 'se barajó la biblioteca restante');
    assert.equal(st.log, true);
  } finally {
    await browser.close();
  }
});

test('clic en una carta filtrada la elige', async () => {
  const browser = await chromium.launch();
  try {
    const page = await open(browser);
    await page.fill('#tuq', 'counter');
    await page.locator('#tug .cd').first().click();
    assert.equal(await page.evaluate(() => S.P[0].hand.includes('Counterspell')), true);
  } finally {
    await browser.close();
  }
});
