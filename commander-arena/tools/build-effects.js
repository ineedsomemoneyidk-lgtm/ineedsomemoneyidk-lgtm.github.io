#!/usr/bin/env node
/* Lee Scryfall y genera db/effects.json: los efectos de cada carta ya procesados, por oracle_id.
 * Usa exactamente el mismo parser que el juego (js/parser.js), cargado con tools/load-modules.js.
 *
 *   node tools/build-effects.js                      descarga "oracle-cards" de Scryfall (legales en Commander)
 *   node tools/build-effects.js --all                incluye cartas no legales en Commander
 *   node tools/build-effects.js --names mazo.txt     solo las cartas de una lista (formato de mazo)
 *   node tools/build-effects.js --input cartas.json  usa un archivo local en vez de descargar
 *   node tools/build-effects.js --out otra/ruta.json
 */
const fs = require('fs'),
  path = require('path');
const { loadModules, get, ROOT } = require('./load-modules');
const arg = (k, d) => {
  const i = process.argv.indexOf('--' + k);
  if (i < 0) return d;
  const v = process.argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
};

async function main() {
  const out = arg('out', path.join(ROOT, 'db', 'effects.json')),
    input = arg('input', null),
    namesFile = arg('names', null),
    all = arg('all', false) === true;
  let cards;
  if (input) {
    cards = JSON.parse(fs.readFileSync(input, 'utf8'));
  } else {
    console.log('Descargando oracle-cards de Scryfall…');
    const H = {
      headers: { 'User-Agent': 'commander-arena-build/1.0', Accept: 'application/json' },
    };
    const meta = await (await fetch('https://api.scryfall.com/bulk-data/oracle-cards', H)).json();
    cards = await (await fetch(meta.download_uri, H)).json();
  }
  const ctx = loadModules(['utils', 'storage', 'data', 'parser']),
    mk = get(ctx, 'mk'),
    parse = get(ctx, 'parse');
  let want = null;
  if (namesFile) {
    const l = get(ctx, 'parseList')(fs.readFileSync(namesFile, 'utf8'));
    want = new Set(
      [...l.main.map((c) => c.n), l.cmd, l.comp].filter(Boolean).map((s) => s.toLowerCase())
    );
  }
  const res = {};
  let n = 0,
    man = 0;
  for (const c of cards) {
    if (!c.oracle_id || ['token', 'double_faced_token', 'art_series', 'emblem'].includes(c.layout))
      continue;
    if (want) {
      if (!want.has(c.name.toLowerCase())) continue;
    } else if (!all && (c.legalities || {}).commander === 'not_legal') continue;
    const rec = mk(c, c.name),
      p = parse(rec);
    res[c.oracle_id] = { n: c.name, o: rec.o, p };
    n++;
    if (p.man && p.man.length) man++;
  }
  const lines = Object.entries(res).map(([k, v]) => JSON.stringify(k) + ':' + JSON.stringify(v));
  const head = {
    version: 1,
    generated: new Date().toISOString(),
    source: input ? path.basename(String(input)) : 'scryfall oracle-cards',
    count: n,
  };
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(
    out,
    '{"version":1,"generated":' +
      JSON.stringify(head.generated) +
      ',"source":' +
      JSON.stringify(head.source) +
      ',"count":' +
      n +
      ',\n"cards":{\n' +
      lines.join(',\n') +
      '\n}}\n'
  );
  console.log(
    `Listo: ${n} cartas → ${path.relative(process.cwd(), out)} (${man} con disparadores sin automatizar)`
  );
}
main().catch((e) => {
  console.error('Error:', e.message);
  process.exit(1);
});
