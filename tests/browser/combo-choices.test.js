/* Menús de Ad Nauseam, Tainted Pact, Demonic Consultation, Duress y el botón de coste alternativo, en navegador real.
   Requiere Playwright. Ejecutar: node --test tests/browser/ */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const INDEX = pathToFileURL(path.join(__dirname, '..', '..', 'index.html')).href;

test('los menús de elección nuevos se pintan en español, responden y no dan errores', async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(INDEX);
    const r = await page.evaluate(() => {
      const card = (n, t, o, cost, mc) => (CACHE[n] = { n, t, o: o || '', im: '', cost, mc: mc || '' });
      card('Ad Nauseam', 'Instant', 'Reveal the top card of your library and put that card into your hand. You lose life equal to its mana value. You may repeat this process any number of times.', 5, '{3}{B}{B}');
      card('Snuff Out', 'Instant', "If you control a Swamp, you may pay 4 life rather than pay this spell's mana cost.\nDestroy target nonblack creature. It can't be regenerated.", 4, '{3}{B}');
      card('Duress', 'Sorcery', 'Target opponent reveals their hand. You choose a noncreature, nonland card from it. That player discards that card.', 1, '{B}');
      card('Oso', 'Creature — Bear', '', 2, '{1}{G}');
      card('Isla', 'Basic Land — Island', '{T}: Add {U}.', 0);
      PAR = {};
      FXDB = {};
      S = {
        phase: 'play', ph: 3, ap: 0, stack: [], log: [], chat: [], over: false, N: 2, target: 1, auto: true,
        man: false, sbx: false, turn: 3, tk: 1,
        P: [0, 1].map((i) => ({
          n: 'J' + i, owner: i ? 'x' : CID, life: 40, lib: ['Isla', 'Oso', 'Isla', 'Ad Nauseam'], hand: [], bf: [], gy: [], ex: [],
          cns: [], cz: [], ct: {}, cd: [{}, {}], dead: false, mana: { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }, tn: 3,
        })),
      };
      NET = { role: 'host', code: 'T', room: null };
      HUD = 0;
      const o = document.getElementById('chn');
      const txt = () => o.innerText.replace(/\s+/g, ' ').trim();
      const out = {};
      doFx(0, 'ads', {});
      renderChain();
      out.ads = txt();
      act('revGo', 0, false);
      doFx(0, 'pact', {});
      renderChain();
      out.pact = txt();
      act('revGo', 0, true);
      doFx(0, 'consult', {});
      renderChain();
      out.consult = txt();
      act('nameDone', 0, 'Isla');
      S.P[1].hand = ['Oso', 'Duress', 'Isla'];
      doFx(0, 'duress', {});
      renderChain();
      out.duress = txt();
      act('lookDone', 0, 1);
      out.after = { hand1: S.P[1].hand.slice(), gy1: S.P[1].gy.slice(), ch: !!S.ch };
      S.P[0].hand = ['Snuff Out'];
      out.alt = info('Snuff Out').kw.alt;
      return out;
    });
    assert.match(r.ads, /Ad Nauseam/);
    assert.match(r.ads, /Revelar otra carta/);
    assert.match(r.ads, /Detenerme aquí/);
    assert.match(r.pact, /Tainted Pact/);
    assert.match(r.pact, /Ponerla en mi mano/);
    assert.match(r.consult, /Demonic Consultation/);
    assert.match(r.consult, /Un nombre que no está/);
    assert.match(r.duress, /Duress/);
    assert.deepEqual(r.after, { hand1: ['Oso', 'Isla'], gy1: ['Duress'], ch: false });
    assert.equal(r.alt.life, 4);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
