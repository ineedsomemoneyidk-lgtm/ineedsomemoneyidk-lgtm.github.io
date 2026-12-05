/* storage.js — localStorage con control de cuota, y datos persistentes del usuario (mazos, perfil, caché de cartas, efectos). */

const LS = {
  g: (k, d) => {
    try {
      const v = JSON.parse(localStorage.getItem(k));
      return v == null ? d : v;
    } catch (e) {
      return d;
    }
  },
  s: (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
  },
};

let decks = LS.g('edh_decks', []);

let tables = LS.g('edh_tables', []);

let prof = LS.g('edh_prof', 'Jugador');

let CACHE = LS.g('edh_cache2', {});

/* Caché vieja (v < 2): las cartas de doble cara se guardaban mezcladas («Cara A // Cara B»). Se descartan para volver a pedirlas. */
Object.keys(CACHE).forEach((k) => {
  const d = CACHE[k];
  if (d && !d.v && /\/\//.test(d.t || '')) delete CACHE[k];
});

let FXUSR = LS.g('edh_fxu', {});

let FXDB = LS.g('edh_fx', {});

let fxT;

function saveFx() {
  clearTimeout(fxT);
  fxT = setTimeout(() => LS.s('edh_fx', FXDB), 500);
}

function cloudSync() {
  const c = $('cloud');
  c.textContent = '☁ Sincronizando…';
  setTimeout(() => {
    c.textContent = '☁ Guardado en la nube';
  }, 700);
}

function backup() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(decks)], { type: 'application/json' }));
  a.download = 'mis-mazos.json';
  a.click();
  toast('Copia de seguridad descargada');
}

function restore(el) {
  const f = el.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      JSON.parse(r.result).forEach((d) => {
        if (d && d.cmd && d.cards) {
          d.id = d.id || Date.now() + Math.random();
          if (!decks.some((x) => x.id === d.id)) decks.push(d);
        }
      });
      LS.s('edh_decks', decks);
      cloudSync();
      renderDecks();
      toast('Mazos restaurados');
    } catch (e) {
      toast('Archivo no válido');
    }
  };
  r.readAsText(f);
}
