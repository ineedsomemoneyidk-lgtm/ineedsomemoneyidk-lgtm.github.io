/* Prueba de humo en navegador real: abre index.html como archivo y comprueba que carga sin errores.
   Requiere Playwright (npm i -D playwright && npx playwright install chromium).
   Ejecutar: node --test tests/browser/ */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const INDEX = pathToFileURL(path.join(__dirname, '..', '..', 'index.html')).href;

test('index.html carga sin errores de consola ni excepciones', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
    await page.goto(INDEX);
    await page.waitForLoadState('load');
    // const/let de scripts clásicos no cuelgan de window: se consultan por expresión.
    const fns = await page.evaluate(() => [typeof parse, typeof shuf, typeof render]);
    assert.deepEqual(
      fns,
      ['function', 'function', 'function'],
      'los módulos deben exponer sus funciones globales'
    );
    assert.ok((await page.locator('body *').count()) > 10, 'la interfaz debe renderizar');
    // file:// no puede leer db/*.json: ese error de red es esperado y no cuenta.
    const real = errors.filter((e) => !/db\/|Failed to load resource|CORS|file:/i.test(e));
    assert.deepEqual(real, []);
  } finally {
    await browser.close();
  }
});
