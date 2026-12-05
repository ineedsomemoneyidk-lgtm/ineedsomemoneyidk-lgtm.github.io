/* ===== Pestaña «🧩 Efectos de cartas» =====
   Tres vistas en la misma ventana:
   · 📋 Sin automatizar: solo la lista de cartas que el sistema no automatizó o no interpretó del todo.
   · ✏ Editar o añadir efecto: constructor por bloques (js/fxblocks.js) sobre cualquier carta de la partida.
   · 📁 Guardados: la carpeta con lo armado (borradores, propuestas, aplicados); se puede corregir, volver a aplicar o exportar. */

function fxGame() {
  const s = new Set();
  S.P.forEach((p) => {
    const my = p.owner === CID;
    if (my) {
      p.lib.concat(p.hand).forEach((n) => s.add(n));
      p.cns.forEach((n) => s.add(n));
    }
    p.bf.forEach((m) => s.add(m.c));
    p.gy.concat(p.ex).forEach((n) => s.add(n));
  });
  S.stack.forEach((x) => x.c && s.add(x.c));
  return [...s].filter((n) => CACHE[n]);
}

const pendFx = () => fxGame().filter(isUnk).sort();

function renderFxb() {
  const n = pendFx().length,
    b = $('fxb');
  b.classList.remove('hide');
  b.textContent = n ? '🧩 ' + n : '🧩';
}

/* Lo que el intérprete entendió del texto de la carta, y lo que no */
function interpTxt(n) {
  const d = info(n),
    ok = [],
    no = (d.man || []).slice(),
    one = (fx) => (fx.length ? fx.join(', ') : null),
    mo = (m) => modeHead(m) + m.opts.map((o) => modeLbl(o) + (o.fx.length ? '' : ' (sin automatizar)')).join(' / ');
  (d.tr || []).forEach((t) => ok.push(t.on + ' → ' + [one(t.fx || []), t.modes && mo(t.modes)].filter(Boolean).join(' + ')));
  if ((d.spell || []).length || d.spellModes) ok.push('resolver → ' + [one(d.spell || []), d.spellModes && mo(d.spellModes)].filter(Boolean).join(' + '));
  (d.ab || []).forEach((a) => {
    if (a.k === 'equip' || a.k === 'mana') return;
    const x = [one(a.fx), a.modes && mo(a.modes)].filter(Boolean).join(' + ');
    if (x) ok.push((a.k === 'pw' ? (a.d > 0 ? '+' : '') + a.d : (a.tap ? '{T}' : '') + (a.cost || '')) + ' → ' + x);
    else no.push(a.txt);
  });
  return (
    (ok.length ? `<div class="okc">🧠 Interpretado: ${esc(ok.join(' · '))}</div>` : '') +
    (no.length ? `<div class="mu">❓ Sin interpretar: ${esc(no.join(' / '))}</div>` : '')
  );
}

let FXT = LS.g('edh_fxt', 'list'); /* 'list' | 'all' | 'edit' | 'sav' */
let FXED = null; /* editor: { n, bl, rep, nm, id } */

function fxTab(t) {
  FXT = t;
  LS.s('edh_fxt', t);
  openFx();
}

/* abre la ventana; tab opcional */
function openFx(tab) {
  hidePop();
  if (tab) FXT = tab;
  if (!/^(list|all|edit|sav)$/.test(FXT)) FXT = 'list';
  const ns = [...new Set(pendFx().concat(fxGame().filter((n) => FXUSR[n])))],
    sc = $('mdb').scrollTop,
    tb = (t, l) => `<button class="sm${FXT === t ? ' pri' : ''}" onclick="fxTab('${t}')">${l}</button>`;
  modal(
    `<h3>🧩 Efectos de cartas</h3><p class="mu">El juego lee el texto de cada carta e interpreta sus efectos solo. Aquí ves las cartas que no pudo automatizar o interpretar del todo, y con <b>✏ Editar o añadir efecto</b> armas el efecto con bloques (cuándo · condición · acciones) en vez de escribirlo. ${S && S.sbx ? 'En sandbox se aplica al instante.' : 'En una partida activa los demás jugadores deben aprobarlo.'} Todo queda en <b>📁 Guardados</b>.</p>` +
      `<div class="row">${tb('list', '📋 Sin automatizar (' + ns.length + ')')}${tb('all', '🔎 Todas las cartas (' + fxGame().length + ')')}${tb('edit', '✏ Editar o añadir efecto')}${tb('sav', '📁 Guardados (' + FXSAV.length + ')')}</div>` +
      (FXT === 'list' ? fxListHtml(ns) : FXT === 'all' ? fxAllHtml() : FXT === 'edit' ? fxeHtml() : fxSavHtml()) +
      '<div class="row"><button onclick="closeModal()">Cerrar</button></div>',
    true
  );
  $('mdb').scrollTop = sc;
}

/* ----- 📋 lista ----- */
function fxListHtml(ns) {
  if (!ns.length)
    return '<div class="empty">No hay cartas sin automatizar 🎉<br>Para corregir o añadir un efecto a cualquier carta usa <b>🔎 Todas las cartas</b>.</div>';
  return (
    `<div class="row"><button class="sm" onclick="fxSelAll(true)">Marcar todas</button><button class="sm" onclick="fxSelAll(false)">Ninguna</button><button class="pri sm" onclick="fxIgnoreSel()">Sin efecto a las marcadas</button></div>` +
    ns
      .map((n) => {
        const d = CACHE[n] || {},
          u = FXUSR[n],
          st = u ? (u.ig && !u.bl && !u.spell.length && !(u.act || []).length && !u.tr.length ? 'sin efecto' : 'definido') : 'sin interpretar';
        return (
          `<div class="row fxl" data-n="${esc(n)}" style="align-items:flex-start;gap:6px;margin:4px 0">` +
          `<input type="checkbox" class="fxsel" aria-label="Marcar ${esc(n)}" ${u ? 'disabled' : ''}>` +
          `<details style="flex:1"><summary><b>${esc(n)}</b> <span class="mu">${esc(d.t || '')}</span> <span class="mu">· ${st}</span></summary>` +
          `<div class="pt" style="max-height:90px;overflow:auto;margin:4px 0;white-space:pre-line">${esc(d.o || '')}</div>${interpTxt(n)}</details>` +
          `<span>${u ? '<button class="sm" onclick="fxDel(this)">Borrar</button>' : '<button class="sm" onclick="fxIgn(this)">Sin efecto</button>'}<button class="sm" onclick="fxEdit(this)">Editar…</button></span></div>`
        );
      })
      .join('')
  );
}

/* ----- 🔎 todas las cartas de la partida (se pueden editar aunque el motor las dé por resueltas) ----- */
function fxAllHtml() {
  const ns = fxGame().sort((a, b) => a.localeCompare(b));
  if (!ns.length) return '<div class="empty">No hay cartas en la partida todavía.</div>';
  return (
    `<div class="row"><input id="fxq" type="search" placeholder="Buscar carta o texto…" aria-label="Buscar carta" style="flex:1" oninput="fxFilt(this.value)"></div>` +
    `<p class="mu">Cualquier carta se puede corregir o ampliar, también las que el sistema ya automatizó. «Editar…» abre el constructor; ahí puedes cargar lo que entendió el sistema y modificarlo.</p>` +
    ns
      .map((n) => {
        const d = CACHE[n] || {},
          u = FXUSR[n],
          st = u ? (u.ig && !u.bl && !u.spell.length && !(u.act || []).length && !u.tr.length ? 'sin efecto' : 'definido') : isUnk(n) ? 'sin interpretar' : 'automatizada';
        return (
          `<div class="row fxl" data-n="${esc(n)}" data-s="${esc((n + ' ' + (d.t || '') + ' ' + (d.o || '')).toLowerCase())}" style="align-items:flex-start;gap:6px;margin:4px 0">` +
          `<details style="flex:1"><summary><b>${esc(n)}</b> <span class="mu">${esc(d.t || '')}</span> <span class="mu">· ${st}</span></summary>` +
          `<div class="pt" style="max-height:90px;overflow:auto;margin:4px 0;white-space:pre-line">${esc(d.o || '')}</div>${interpTxt(n)}</details>` +
          `<span>${u ? '<button class="sm" onclick="fxDel(this)">Borrar</button>' : ''}<button class="sm" onclick="fxEdit(this)">Editar…</button></span></div>`
        );
      })
      .join('')
  );
}

function fxFilt(v) {
  const q = String(v || '').toLowerCase().trim();
  document.querySelectorAll('#md .fxl[data-s]').forEach((r) => {
    r.style.display = !q || r.dataset.s.includes(q) ? '' : 'none';
  });
}

function fxSelAll(on) {
  document.querySelectorAll('#md .fxsel:not(:disabled)').forEach((c) => (c.checked = on));
}

function fxSend(fn, ...a) {
  if (NET.role === 'guest') {
    if (fn === 'setFx') setFx(...a);
    else delFx(...a);
  }
  act(fn, ...a);
  setTimeout(() => {
    if (!$('md').classList.contains('hide')) openFx();
    render(1);
  }, 200);
}
const fxIgn = (b) => fxSend('setFx', HUD, b.closest('[data-n]').dataset.n, 'ignore', 'x', '1');
const fxDel = (b) => fxSend('delFx', HUD, b.closest('[data-n]').dataset.n);

function fxIgnoreSel() {
  const ns = [...document.querySelectorAll('#md .fxl')].filter((r) => r.querySelector('.fxsel').checked).map((r) => r.dataset.n);
  if (!ns.length) return toast('Marca alguna carta de la lista');
  ns.forEach((n) => {
    if (NET.role === 'guest') setFx(HUD, n, 'ignore', 'x', '1');
    act('setFx', HUD, n, 'ignore', 'x', '1');
  });
  toast(ns.length + ' carta(s) marcadas sin efecto');
  setTimeout(() => {
    if (!$('md').classList.contains('hide')) openFx();
    render(1);
  }, 200);
}

function fxEdit(b) {
  fxeOpen(b.closest('[data-n]').dataset.n);
}

/* ----- ✏ editor por bloques ----- */
function fxeOpen(n, ent) {
  FXED = ent
    ? { n: ent.n, bl: JSON.parse(JSON.stringify(ent.bl)), rep: !!ent.rep, nm: !!ent.nm, id: ent.id }
    : { n, bl: [], rep: false, nm: false, id: null };
  FXT = 'edit';
  openFx();
}

const fxeSel = (o, v, cb) => `<select onchange="${cb}">${o.map((x) => `<option value="${esc(x[0])}"${String(x[0]) === String(v) ? ' selected' : ''}>${esc(x[1])}</option>`).join('')}</select>`;
const fxeNum = (v, cb, w) => `<input type="number" min="0" value="${esc(v)}" style="width:${w || 56}px" onchange="${cb}">`;
const fxeTxt = (v, cb, ph, w, list) => `<input value="${esc(v)}" placeholder="${esc(ph || '')}" size="${w || 8}" ${list ? 'list="fxl-' + list + '"' : ''} onchange="${cb}">`;

function fxeActHtml(i, j, a) {
  if (a.v === 'raw') return `<div class="row fxa"><span class="mu">⚙ «${esc(a.fx)}» (lo dejó el sistema; no se edita por bloques)</span><button class="sm" onclick="fxeDelAct(${i},${j})" aria-label="Quitar acción">✕</button></div>`;
  const d = FXB_VID[a.v] || FXB_V[0],
    groups = [...new Set(FXB_V.map((v) => v.g))],
    vs = `<select onchange="fxeVerb(${i},${j},this.value)">${groups.map((g) => `<optgroup label="${g}">${FXB_V.filter((v) => v.g === g).map((v) => `<option value="${v.id}"${v.id === a.v ? ' selected' : ''}>${esc(v.d(fxbAct(v.id)).replace(/^./, (c) => c.toUpperCase()))}</option>`).join('')}</optgroup>`).join('')}</select>`;
  const ps = d.p
    .filter((q) => !q.when || q.when(a))
    .map((q) => {
      const cb = `fxeAV(${i},${j},'${q.k}',this.value)`;
      return q.t === 'num' ? `<label class="mu">${q.k === 'n' ? 'cantidad' : q.k} ${fxeNum(a[q.k], cb)}</label>` : q.t === 'sel' ? fxeSel(q.o, a[q.k], cb) : fxeTxt(a[q.k], cb, q.ph, q.list ? 9 : 7, q.list ? 'ctr' : '');
    })
    .join('');
  return `<div class="row fxa">${vs}${ps}<button class="sm" onclick="fxeDelAct(${i},${j})" aria-label="Quitar acción">✕</button></div>`;
}

/* ----- condiciones extra (fase, combate, pila, campo, zonas, vida, comandante, esta carta) ----- */
function fxeCxHtml(i, b) {
  const kinds = [...new Set(FXB_CX.map((c) => c.g))]
    .map((g) => `<optgroup label="${esc(g)}">${FXB_CX.filter((c) => c.g === g).map((c, _, a) => `<option value="${c.id}">${esc(c.l)}</option>`).join('')}</optgroup>`)
    .join('');
  const rows = (b.cx || [])
    .map((x, j) => {
      const d = FXB_CXI[x.k] || FXB_CX[0],
        ks = kinds.replace(`value="${d.id}"`, `value="${d.id}" selected`);
      return `<div class="row fxa"><label class="mu"><input type="checkbox" ${x.neg ? 'checked' : ''} onchange="fxeCx(${i},${j},'neg',this.checked?1:0)"> NO</label><select aria-label="Condición" onchange="fxeCxKind(${i},${j},this.value)">${ks}</select>${d.w ? fxeSel(FXB_CXW, x.w || 'me', `fxeCx(${i},${j},'w',this.value)`) : ''}${d.cmp ? fxeSel(FXB_CXOP, x.op || 'ge', `fxeCx(${i},${j},'op',this.value)`) + fxeNum(x.n == null ? 1 : x.n, `fxeCx(${i},${j},'n',this.value)`, 56) : ''}${d.v ? fxeSel(d.v, x.v, `fxeCx(${i},${j},'v',this.value)`) : ''}${d.ty !== undefined ? fxeTxt(x.ty || '', `fxeCx(${i},${j},'ty',this.value)`, d.ctr ? 'contador: +1/+1, charge…' : d.id === 'bf' ? 'tipo: creature, land, Elf, tapped creature…' : 'tipo (vacío = cualquiera)', 22, d.ctr ? 'ctr' : '') : ''}<button class="sm" onclick="fxeCxDel(${i},${j})" aria-label="Quitar condición">✕</button></div>`;
    })
    .join('');
  return `<div class="row"><b>CONDICIONES</b><span class="mu">${(b.cx || []).length ? 'todas deben cumplirse' : 'fase, combate, campo, zonas, vida…'}</span><button class="sm" onclick="fxeCxAdd(${i})">＋ condición</button></div>${rows}`;
}
function fxeCxAdd(i) {
  const b = fxeB(i);
  (b.cx = b.cx || []).push(fxbCxNew('ph'));
  openFx();
}
function fxeCxDel(i, j) {
  fxeB(i).cx.splice(j, 1);
  openFx();
}
function fxeCxKind(i, j, k) {
  const b = fxeB(i),
    x = fxbCxNew(k);
  if (b.cx[j] && b.cx[j].neg) x.neg = 1;
  b.cx[j] = x;
  openFx();
}
function fxeCx(i, j, k, v) {
  const x = fxeB(i).cx[j];
  x[k] = k === 'n' ? Math.max(0, parseInt(v) || 0) : k === 'neg' ? (v ? 1 : 0) : v;
  openFx();
}

function fxeBlockHtml(b, i) {
  const k = FXB_WK[b.w];
  let h = `<div class="panel fxb" style="margin:8px 0"><div class="row"><b>CUÁNDO</b>${fxeSel(FXB_WHEN, b.w, `fxeW(${i},this.value)`)}<button class="sm" onclick="fxeDelB(${i})" aria-label="Quitar efecto">🗑 Quitar efecto</button></div>`;
  if (k === 'ev') {
    const ec = fxbEvc(b.w),
      sc = ec.sc.some((x) => x[0] === b.sc) ? b.sc : ec.sc[0][0];
    h += `<div class="row"><b>CONDICIÓN</b><label class="mu">${/^(upkeep|drawstep|combat|end)$/.test(b.w) ? 'se dispara' : b.w === 'draw' || b.w === 'gain' ? 'cuando roba / gana' : b.w === 'cast' ? 'hechizo que' : 'de'}</label>${fxeSel(ec.sc, sc, `fxeF(${i},'sc',this.value)`)}${ec.ft ? fxeSel(FXB_FILT, b.ft, `fxeF(${i},'ft',this.value)`) : ''}${b.w === 'leaves' ? fxeSel(FXB_TO, b.to, `fxeF(${i},'to',this.value)`) : ''}<label class="mu"><input type="checkbox" ${b.it ? 'checked' : ''} onchange="fxeF(${i},'it',this.checked?1:0)"> solo si esta carta está girada</label><label class="mu"><input type="checkbox" ${b.may ? 'checked' : ''} onchange="fxeF(${i},'may',this.checked?1:0)"> opcional («puedes»)</label></div>`;
  }
  if (k === 'act')
    h += `<div class="row"><b>COSTE</b><label class="mu"><input type="checkbox" ${b.tap ? 'checked' : ''} onchange="fxeF(${i},'tap',this.checked?1:0)"> {T} girar</label><label class="mu"><input type="checkbox" ${b.uq ? 'checked' : ''} onchange="fxeF(${i},'uq',this.checked?1:0)"> {Q} enderezar</label><label class="mu">maná ${fxeTxt(b.mc, `fxeF(${i},'mc',this.value)`, '2R', 5)}</label><label class="mu">vida ${fxeNum(b.life, `fxeF(${i},'life',this.value)`, 48)}</label><label class="mu"><input type="checkbox" ${b.sac ? 'checked' : ''} onchange="fxeF(${i},'sac',this.checked?1:0)"> sacrificar esta carta</label><label class="mu"><input type="checkbox" ${b.sorc ? 'checked' : ''} onchange="fxeF(${i},'sorc',this.checked?1:0)"> solo como conjuro</label></div>`;
  if (k === 'ev' || k === 'act')
    h += `<div class="row"><b>SOLO SI</b>${fxeSel(FXB_TURN, b.tn || '', `fxeF(${i},'tn',this.value)`)}<label class="mu">controlas ${fxeNum(b.ctn || 0, `fxeF(${i},'ctn',this.value)`, 48)} o más ${fxeTxt(b.cty || 'creature', `fxeF(${i},'cty',this.value)`, 'creature, land, Elf…', 12)} (0 = sin requisito)</label>${fxeSel(FXB_LFO, b.lfo || '', `fxeF(${i},'lfo',this.value)`)}${b.lfo ? fxeNum(b.lfn == null ? 20 : b.lfn, `fxeF(${i},'lfn',this.value)`, 56) : ''}<label class="mu"><input type="checkbox" ${b.once ? 'checked' : ''} onchange="fxeF(${i},'once',this.checked?1:0)"> una vez por turno</label></div>`;
  if (k === 'ev' || k === 'act' || k === 'pw') h += fxeCxHtml(i, b);
  if (k === 'pw') h += `<div class="row"><b>LEALTAD</b><label class="mu">cambio ${fxeNum(b.d, `fxeF(${i},'d',this.value)`, 56).replace('min="0"', 'min="-20"')}</label></div>`;
  if (k === 'mana') {
    h += `<div class="row"><b>MANÁ</b>${fxeSel([['fixed', 'colores fijos'], ['any', 'de cualquier color / tipo']], b.mk, `fxeF(${i},'mk',this.value)`)}`;
    if (b.mk === 'any')
      h += `<label class="mu">cantidad ${fxeNum(b.n, `fxeF(${i},'n',this.value)`)}</label>${fxeSel([['5', 'cualquier color'], ['all6', 'cualquier tipo (con incoloro)'], ['cmd', 'identidad del comandante']], b.cols, `fxeF(${i},'cols',this.value)`)}<label class="mu"><input type="checkbox" ${b.one ? 'checked' : ''} onchange="fxeF(${i},'one',this.checked?1:0)"> todo del mismo color</label></div>`;
    else
      h += `</div>` + (b.alts || []).map((s, k2) => `<div class="row"><label class="mu">opción ${k2 + 1}: ${fxeTxt(s, `fxeAlt(${i},${k2},this.value)`, 'WWU', 8)}</label>${(b.alts || []).length > 1 ? `<button class="sm" onclick="fxeDelAlt(${i},${k2})" aria-label="Quitar opción">✕</button>` : ''}</div>`).join('') + `<div class="row"><button class="sm" onclick="fxeAddAlt(${i})">＋ otra opción de maná</button><span class="mu">W U B R G C, repetidos para más (WWU = {W}{W}{U})</span></div>`;
    h += `<div class="row"><b>CONDICIÓN</b><label class="mu">por cada ${fxeTxt(b.per, `fxeF(${i},'per',this.value)`, 'tipo (vacío = no)', 12)} que controlas</label><label class="mu">solo si controlas ${fxeNum(b.req, `fxeF(${i},'req',this.value)`, 48)} o más ${fxeTxt(b.rty, `fxeF(${i},'rty',this.value)`, 'tipo', 8)} (0 = sin requisito)</label></div>`;
    h += fxeCxHtml(i, b);
    h += `<div class="row"><b>A CAMBIO</b><label class="mu">daño a ti ${fxeNum(b.dmg, `fxeF(${i},'dmg',this.value)`, 48)}</label><label class="mu">vida ${fxeNum(b.life, `fxeF(${i},'life',this.value)`, 48)}</label><label class="mu"><input type="checkbox" ${b.sac ? 'checked' : ''} onchange="fxeF(${i},'sac',this.checked?1:0)"> se sacrifica</label><label class="mu">nota ${fxeTxt(b.note, `fxeF(${i},'note',this.value)`, 'ej. solo para criaturas', 16)}</label></div>`;
  } else h += `<div class="row"><b>ACCIONES</b></div>` + (b.acts || []).map((a, j) => fxeActHtml(i, j, a)).join('') + `<div class="row"><button class="sm" onclick="fxeAddAct(${i})">＋ acción</button></div>`;
  return h + `<div class="okc">▶ ${esc(fxbDesc(b))}</div></div>`;
}

function fxeHtml() {
  const names = fxGame().sort();
  let h = `<datalist id="fxl-ctr">${FXB_CTR.map((c) => `<option value="${esc(c)}">`).join('')}</datalist><datalist id="fxl-cards">${names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`;
  h += `<div class="row"><b>Carta</b><input id="fxcard" list="fxl-cards" value="${esc(FXED ? FXED.n : '')}" placeholder="Escribe o elige una carta de la partida" style="flex:1" aria-label="Carta a editar" onchange="fxePick(this.value)"></div>`;
  if (!FXED || !CACHE[FXED.n]) return h + '<div class="empty">Elige una carta (de tu mano, mazo, campo o cementerio) para añadirle o corregirle un efecto.</div>';
  const d = CACHE[FXED.n],
    sbx = S && S.sbx;
  h += `<div class="panel"><b>${esc(FXED.n)}</b> <span class="mu">${esc(d.t || '')}</span><div class="pt" style="max-height:90px;overflow:auto;margin:4px 0;white-space:pre-line">${esc(d.o || '')}</div>${interpTxt(FXED.n)}</div>`;
  h += `<div class="row"><button class="sm" onclick="fxeAddB()">＋ Añadir efecto (bloque)</button><button class="sm" onclick="fxeLoad()" title="Pasa a bloques lo que el sistema entendió para poder corregirlo; lo complejo (modos, costes de descarte…) se conserva">📥 Cargar lo que entendió el sistema</button></div>`;
  h += FXED.bl.length ? FXED.bl.map(fxeBlockHtml).join('') : '<div class="empty">Sin bloques todavía: pulsa «＋ Añadir efecto».</div>';
  h += `<div class="row"><label class="mu"><input type="checkbox" ${FXED.rep ? 'checked' : ''} onchange="FXED.rep=this.checked;openFx()"> Reemplazar lo que el sistema ya entendió (si no, se suma)</label></div><div class="row"><label class="mu"><input type="checkbox" ${FXED.nm ? 'checked' : ''} onchange="FXED.nm=this.checked;openFx()"> Quitar también el maná que el sistema leyó del texto</label></div>`;
  h += `<div class="row"><button class="sm" onclick="fxeSave()">📁 Guardar borrador</button><button class="pri sm" ${FXED.bl.length ? '' : 'disabled'} onclick="fxeApply()">${sbx ? '✔ Aplicar ahora (sandbox)' : '🗳 Aplicar (pedir votación)'}</button></div>`;
  return h;
}

function fxePick(v) {
  v = String(v || '').trim();
  if (!CACHE[v]) return toast('Esa carta no está en la partida');
  FXED = { n: v, bl: [], rep: false, nm: false, id: null };
  openFx();
}
const fxeB = (i) => FXED.bl[i];
function fxeAddB() {
  FXED.bl.push(fxbNew('etb'));
  openFx();
}
function fxeDelB(i) {
  FXED.bl.splice(i, 1);
  openFx();
}
function fxeW(i, w) {
  const old = fxeB(i),
    b = fxbNew(w);
  if (FXB_WK[w] !== 'mana' && FXB_WK[old.w] !== 'mana' && (old.acts || []).length) b.acts = old.acts;
  b.id = old.id;
  if (/^(ev|act|pw)$/.test(FXB_WK[w]) && /^(ev|act|pw)$/.test(FXB_WK[old.w])) Object.keys(FXB_COND0).forEach((c) => (b[c] = old[c] != null ? old[c] : FXB_COND0[c]));
  if (b.cx && old.cx) b.cx = JSON.parse(JSON.stringify(old.cx));
  FXED.bl[i] = b;
  openFx();
}
function fxeF(i, k, v) {
  const b = fxeB(i);
  b[k] = /^(n|life|dmg|req|d|tap|uq|sac|sorc|it|may|one|once|ctn|lfn)$/.test(k) ? (k === 'd' ? parseInt(v) || 0 : Math.max(0, parseInt(v) || 0)) : v;
  openFx();
}
function fxeAV(i, j, k, v) {
  const a = fxeB(i).acts[j],
    q = (FXB_VID[a.v] || { p: [] }).p.find((x) => x.k === k);
  a[k] = q && q.t === 'num' ? Math.max(q.min || 1, parseInt(v) || q.def) : v;
  openFx();
}
function fxeVerb(i, j, v) {
  fxeB(i).acts[j] = fxbAct(v);
  openFx();
}
function fxeAddAct(i) {
  fxeB(i).acts.push(fxbAct('draw'));
  openFx();
}
function fxeDelAct(i, j) {
  fxeB(i).acts.splice(j, 1);
  openFx();
}
function fxeAlt(i, k, v) {
  fxeB(i).alts[k] = String(v).toUpperCase().replace(/[^WUBRGC]/g, '');
  openFx();
}
function fxeAddAlt(i) {
  fxeB(i).alts.push('C');
  openFx();
}
function fxeDelAlt(i, k) {
  fxeB(i).alts.splice(k, 1);
  openFx();
}
function fxeLoad() {
  const bl = fxbFromInfo(FXED.n);
  if (!bl.length) return toast('No hay nada que pasar a bloques: lo que entendió es complejo o no entendió nada');
  FXED.bl = bl.concat(FXED.bl);
  FXED.rep = true;
  openFx();
}

/* ¿qué se guarda/propone? bloques que de verdad compilan algo */
function fxeClean() {
  return FXED.bl.filter((b) => FXB_WK[b.w] === 'mana' || (b.acts || []).length);
}
function fxeSave() {
  const bl = fxeClean();
  if (!bl.length) return toast('Añade al menos un bloque con acciones');
  FXED.id = fxbSave(FXED.n, bl, FXED.rep, FXED.nm, 'borrador', FXED.id);
  toast('Guardado en 📁 Guardados');
  openFx();
}
function fxeApply() {
  const bl = fxeClean();
  if (!bl.length) return toast('Añade al menos un bloque con acciones');
  FXED.id = fxbSave(FXED.n, bl, FXED.rep, FXED.nm, 'propuesto', FXED.id);
  act('fxbPropose', HUD, FXED.n, bl, FXED.rep ? 1 : 0, FXED.nm ? 1 : 0, FXED.id);
  toast(S && S.sbx ? 'Efecto aplicado' : 'Propuesta enviada: esperando votos');
  FXT = 'sav';
  setTimeout(openFx, 200);
}

/* ----- 📁 guardados ----- */
function fxSavHtml() {
  let h = `<div class="row"><button class="sm" onclick="fxExport()">⬇ Exportar guardados (JSON)</button><label class="btn sm">⬆ Importar<input type="file" accept=".json" hidden onchange="fxImport(this)"></label></div><p class="mu">Es tu carpeta de guardados (queda en este navegador). Exporta el JSON para revisarlo con quien mantiene el juego y añadirlo a <code>db/overrides.json</code> con <code>node tools/apply-saved.js</code>.</p>`;
  if (!FXSAV.length) return h + '<div class="empty">Todavía no hay nada guardado.</div>';
  return (
    h +
    FXSAV.map(
      (e) =>
        `<div class="panel" data-id="${esc(e.id)}" style="margin:8px 0"><b>${esc(e.n)}</b> <span class="mu">· ${esc(e.st)} · ${new Date(e.ts).toLocaleString()}${e.rep ? ' · reemplaza' : ''}</span>` +
        e.bl.map((b) => `<div class="okc">▶ ${esc(fxbDesc(b))}</div>`).join('') +
        `<div class="row"><button class="sm" onclick="fxSavEdit(this)">✏ Corregir</button><button class="sm pri" onclick="fxSavApply(this)">${S && S.sbx ? '✔ Aplicar' : '🗳 Añadir por completo'}</button><button class="sm" onclick="fxSavDel(this)">🗑 Borrar</button></div></div>`
    ).join('')
  );
}
const fxSavGet = (b) => FXSAV.find((x) => x.id === b.closest('[data-id]').dataset.id);
function fxSavEdit(b) {
  const e = fxSavGet(b);
  if (!CACHE[e.n]) CACHE[e.n] = { n: e.n, t: '?', o: e.o || '' };
  fxeOpen(e.n, e);
}
function fxSavApply(b) {
  const e = fxSavGet(b);
  if (!CACHE[e.n]) return toast('Esa carta no está cargada en esta partida');
  e.st = 'propuesto';
  fxbSaveAll();
  act('fxbPropose', HUD, e.n, e.bl, e.rep, e.nm, e.id);
  setTimeout(openFx, 200);
}
function fxSavDel(b) {
  const e = fxSavGet(b);
  FXSAV = FXSAV.filter((x) => x !== e);
  fxbSaveAll();
  openFx();
}
function fxExport() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(fxbExport(), null, 2)], { type: 'application/json' }));
  a.download = 'efectos-guardados.json';
  a.click();
  toast('Guardados exportados');
}
function fxImport(el) {
  const f = el.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    const k = fxbImport(r.result);
    toast(k < 0 ? 'Archivo no válido' : k + ' efecto(s) importados');
    openFx();
  };
  r.readAsText(f);
}

/* ----- 🗳 votación abierta ----- */
function renderFv() {
  const el = $('fvb');
  if (!el) return;
  /* propuestas que quedaron sin aplicar (rechazadas o canceladas) */
  FXSAV.forEach((e) => {
    if (e.st === 'propuesto' && !(S && S.fv && S.fv.id === e.id) && !FXAPPLIED.has(e.id)) e.st = 'rechazado';
  });
  const f = S && S.fv;
  if (!f) return el.classList.add('hide');
  const q = S.P.findIndex((p) => p.owner === CID && !p.dead),
    mine = q >= 0 && S.P[q].owner,
    voted = mine && f.votes[mine],
    by = S.P[f.by] || { n: '?' };
  el.innerHTML =
    `<b>🗳 ${esc(by.n)} propone un efecto para ${esc(f.n)}</b>` +
    (f.txt || []).map((t) => `<div class="mu">▶ ${esc(t)}</div>`).join('') +
    `<div class="mu">${f.rep ? 'Reemplaza lo que el sistema entendió. ' : 'Se suma a lo que el sistema entendió. '}Aprobaron ${Object.keys(f.votes).length}/${fxbOwners().length}</div>` +
    `<div class="row">${mine && !voted ? `<button class="pri sm" onclick="act('fxbVote',${q},1)">Aprobar</button><button class="sm" onclick="act('fxbVote',${q},0)">Rechazar</button>` : ''}${q === f.by ? `<button class="sm" onclick="act('fxbCancel',${q})">Cancelar propuesta</button>` : ''}${mine && voted && q !== f.by ? '<span class="mu">Esperando a los demás…</span>' : ''}</div>`;
  el.classList.remove('hide');
}
