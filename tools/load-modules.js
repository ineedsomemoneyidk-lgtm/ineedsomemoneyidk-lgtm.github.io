/* Carga los módulos del navegador (js/*.js) dentro de un contexto de Node (vm), con stubs mínimos.
   Lo usan los tests y tools/build-effects.js; así el parser es el mismo código que corre el juego. */
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const ROOT = path.join(__dirname, '..');
const LOGIC = ['utils', 'storage', 'data', 'bracket', 'parser', 'fxblocks', 'keywords', 'targeting', 'combat', 'engine'];
function loadModules(files = LOGIC, extra = {}) {
  const store = {};
  const ctx = vm.createContext(
    Object.assign(
      {
        console,
        setTimeout,
        clearTimeout,
        localStorage: {
          getItem: (k) => (k in store ? store[k] : null),
          setItem: (k, v) => {
            store[k] = String(v);
          },
          removeItem: (k) => {
            delete store[k];
          },
        },
        document: { getElementById: () => null, addEventListener() {}, querySelectorAll: () => [] },
        navigator: {},
        location: { protocol: 'file:', search: '' },
        fetch: async () => {
          throw new Error('sin red');
        },
        matchMedia: () => ({ matches: false }),
        addEventListener() {},
      },
      extra
    )
  );
  for (const f of files)
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, {
      filename: f + '.js',
    });
  return ctx;
}
/* Los objetos del contexto vm tienen otros prototipos: se normalizan con JSON para poder compararlos con assert. */
const norm = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const get = (ctx, expr) => {
  const v = vm.runInContext(expr, ctx);
  return typeof v === 'function' ? (...a) => norm(v(...a)) : norm(v);
};
module.exports = { loadModules, get, norm, ROOT, LOGIC };
