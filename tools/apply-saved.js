#!/usr/bin/env node
/* Pasa los efectos guardados (JSON exportado desde 🧩 → 📁 Guardados) a db/overrides.json.
   Uso:  node tools/apply-saved.js efectos-guardados.json [--solo-aplicados] [--dry]
   Cada carta queda con su resultado final (lo que el sistema entendía + lo armado con bloques, o solo lo armado si
   marcaste «reemplazar»), así que overrides.json la usa tal cual. El maná va en el campo «mana». */
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const { loadModules, norm, ROOT } = require('./load-modules');

const args = process.argv.slice(2),
  file = args.find((a) => !a.startsWith('--')),
  dry = args.includes('--dry'),
  onlyApplied = args.includes('--solo-aplicados');
if (!file) {
  console.error('Uso: node tools/apply-saved.js efectos-guardados.json [--solo-aplicados] [--dry]');
  process.exit(1);
}
const j = JSON.parse(fs.readFileSync(file, 'utf8')),
  items = (Array.isArray(j) ? j : j.items || []).filter((x) => !onlyApplied || x.estado === 'aplicado');
const ovPath = path.join(ROOT, 'db', 'overrides.json'),
  ov = JSON.parse(fs.readFileSync(ovPath, 'utf8'));

let n = 0;
for (const x of items) {
  const ctx = loadModules();
  const run = (c) => norm(vm.runInContext(c, ctx));
  const name = x.card,
    bl = x.bloques;
  if (!name || !Array.isArray(bl)) continue;
  run(`CACHE[${JSON.stringify(name)}]=${JSON.stringify({ n: name, t: '?', o: x.oracle || '', im: '', mc: '' })};PAR={};FXDB={}`);
  const before = run(`(()=>{const d=info(${JSON.stringify(name)});return {tr:d.tr,spell:d.spell,ab:d.ab}})()`);
  run(`fxbSet(${JSON.stringify(name)},${JSON.stringify(bl)},${x.reemplazar ? 1 : 0},${x.quitarManaLeido ? 1 : 0})`);
  const after = run(`(()=>{const d=info(${JSON.stringify(name)});return {tr:d.tr,spell:d.spell,ab:d.ab,mana:FXUSR[${JSON.stringify(name)}].cmp.mana}})()`);
  const e = { tr: after.tr, spell: after.spell, ab: after.ab };
  if (after.mana.length) e.mana = after.mana;
  ov[name] = Object.assign({ _fuente: 'efectos por bloques (' + (x.id || '') + ')' }, e);
  n++;
  console.log(`${name}: tr ${before.tr.length}→${after.tr.length}, spell ${before.spell.length}→${after.spell.length}, ab ${before.ab.length}→${after.ab.length}${after.mana.length ? ', maná ' + after.mana.length : ''}`);
}
if (!dry && n) fs.writeFileSync(ovPath, JSON.stringify(ov, null, 2) + '\n');
console.log(dry ? `(simulación) ${n} carta(s)` : `Listo: ${n} carta(s) → ${path.relative(process.cwd(), ovPath)}`);
