/* Menú de coste de un disparador («you may sacrifice… If you do…») en navegador real.
   Requiere Playwright. Ejecutar: node --test tests/browser/ */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const INDEX = pathToFileURL(path.join(__dirname, '..', '..', 'index.html')).href;

test('el menú de coste pide elegir, «Pagar» se activa al elegir y el efecto llega tras sacrificar', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(INDEX);
    const r = await page.evaluate(() => {
      const card = (n, t, o, cost) => (CACHE[n] = { n, t, o, im: '', cost, mc: '' });
      card('Demonio', 'Creature — Demon', 'At the beginning of your upkeep, you may sacrifice another creature. If you do, draw a card.', 0);
      card('Oso', 'Creature — Bear', '', 2);
      card('Isla', 'Basic Land — Island', '{T}: Add {U}.', 0);
      PAR = {};
      S = {
        phase: 'play', ph: 3, ap: 0, stack: [], log: [], chat: [], over: false, N: 2, target: 1, auto: true,
        man: false, sbx: false, turn: 3, tk: 1,
        P: [0, 1].map((i) => ({
          n: 'J' + i, owner: i ? 'x' : CID, life: 40, lib: Array(10).fill('Isla'), hand: [], bf: [], gy: [], ex: [],
          cns: [], cz: [], ct: {}, cd: [{}, {}], dead: false, mana: { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }, tn: 3,
        })),
      };
      NET = { role: 'host', code: 'T', room: null };
      HUD = 0;
      S.P[0].bf = ['Demonio', 'Oso', 'Oso'].map((c, i) => ({ id: 100 + i, c, tap: false, tc: 1, t: 0, x: 0, y: 0 }));
      emit({ type: 'upkeep', p: 0 });
      resolveTop(1);
      renderChain();
      const o = document.getElementById('chn');
      const btns = () => [...o.querySelectorAll('button')].map((b) => b.innerText + (b.disabled ? '(off)' : ''));
      const before = btns();
      sacTog(101);
      const mid = btns();
      sacGo(0, true);
      return { before, mid, pending: !!S.ch, hand: S.P[0].hand.length, bf: S.P[0].bf.map((z) => z.c) };
    });
    assert.deepEqual(r.before, ['Pagar(off)', 'No pagar']);
    assert.deepEqual(r.mid, ['Pagar', 'No pagar']);
    assert.equal(r.pending, false);
    assert.equal(r.hand, 1);
    assert.deepEqual(r.bf, ['Demonio', 'Oso']);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
