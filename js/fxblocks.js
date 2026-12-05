/* ===== Efectos por bloques («lego») =====
   Un efecto = [CUÁNDO] + [CONDICIÓN] + [ACCIONES]. Cada pieza es una opción de una lista, así que no hay que escribir nada
   a mano. Se compila a lo mismo que produce el intérprete de texto (tr / spell / ab / segmentos de maná), de modo que el
   motor no distingue un efecto leído de uno armado con bloques.

   · Fuente de verdad: FXUSR[carta].bl (los bloques) + .rep/.nm; lo compilado vive en FXUSR[carta].cmp.
   · «Añadir» suma a lo que el sistema ya entendió; «reemplazar» quita lo que los bloques pueden expresar (lo complejo, como
     modos o costes de descarte, se conserva).
   · En partida activa el cambio se vota (S.fv); en sandbox se aplica directo.
   · Carpeta de guardados (FXSAV): cada propuesta queda guardada y se puede exportar/importar como JSON. */

const FXB_N = { k: 'n', t: 'num', def: 1, min: 1, max: 99 };
const FXB_TY = [
  ['creature', 'criatura'],
  ['permanent', 'permanente'],
  ['artifact', 'artefacto'],
  ['enchantment', 'encantamiento'],
  ['planeswalker', 'planeswalker'],
];
const FXB_TYL = [
  ['land', 'tierra'],
  ['creature', 'criatura'],
  ['artifact', 'artefacto'],
  ['permanent', 'permanente'],
];
const FXB_CTR = ['+1/+1', '-1/-1', '+2/+2', 'loy', 'charge', 'time', 'oil', 'shield', 'stun'];
const FXB_TOK = ['Treasure', 'Food', 'Clue', 'Blood', 'Powerstone', 'Gold', 'Map', 'Criatura'];

/* Verbos: id = verbo del motor. p = parámetros; fx(p) = cadena del motor; re = cadena → parámetros; d(p) = frase */
const FXB_V = [
  { id: 'draw', g: 'Cartas', p: [FXB_N], fx: (p) => 'draw ' + p.n, d: (p) => 'robas ' + p.n + ' carta(s)' },
  { id: 'drawt', g: 'Cartas', p: [FXB_N], fx: (p) => 'drawt ' + p.n, d: (p) => 'el jugador objetivo roba ' + p.n },
  { id: 'drawall', g: 'Cartas', p: [FXB_N], fx: (p) => 'drawall ' + p.n, d: (p) => 'cada jugador roba ' + p.n },
  { id: 'discself', g: 'Cartas', p: [FXB_N], fx: (p) => 'discself ' + p.n, d: (p) => 'descartas ' + p.n },
  { id: 'discopp', g: 'Cartas', p: [FXB_N], fx: (p) => 'discopp ' + p.n, d: (p) => 'cada oponente descarta ' + p.n },
  { id: 'disctarget', g: 'Cartas', p: [FXB_N], fx: (p) => 'disctarget ' + p.n, d: (p) => 'el jugador objetivo descarta ' + p.n },
  { id: 'mill', g: 'Cartas', p: [FXB_N], fx: (p) => 'mill ' + p.n, d: (p) => 'el objetivo pone ' + p.n + ' carta(s) de su biblioteca en el cementerio' },
  { id: 'millself', g: 'Cartas', p: [FXB_N], fx: (p) => 'millself ' + p.n, d: (p) => 'pones ' + p.n + ' carta(s) de tu biblioteca en tu cementerio' },
  { id: 'scry', g: 'Cartas', p: [FXB_N], fx: (p) => 'scry ' + p.n, d: (p) => 'adivinas ' + p.n },
  { id: 'surveil', g: 'Cartas', p: [FXB_N], fx: (p) => 'surveil ' + p.n, d: (p) => 'inspeccionas ' + p.n },
  { id: 'gain', g: 'Vida y daño', p: [FXB_N], fx: (p) => 'gain ' + p.n, d: (p) => 'ganas ' + p.n + ' vida' },
  { id: 'dmgopp', g: 'Vida y daño', p: [FXB_N], fx: (p) => 'dmgopp ' + p.n, d: (p) => 'cada oponente pierde ' + p.n + ' vida' },
  { id: 'dmgtarget', g: 'Vida y daño', p: [FXB_N], fx: (p) => 'dmgtarget ' + p.n, d: (p) => 'el jugador objetivo pierde ' + p.n + ' vida' },
  {
    id: 'dmgany',
    g: 'Vida y daño',
    p: [FXB_N, { k: 'ty', t: 'sel', def: 'any', o: [['any', 'cualquier objetivo'], ['creature', 'criatura objetivo']] }],
    fx: (p) => 'dmgany ' + p.n + ' ' + p.ty,
    d: (p) => 'infliges ' + p.n + ' de daño a ' + (p.ty === 'creature' ? 'una criatura' : 'cualquier objetivo'),
  },
  { id: 'dmgeach', g: 'Vida y daño', p: [FXB_N], fx: (p) => 'dmgeach ' + p.n, d: (p) => p.n + ' de daño a cada criatura' },
  { id: 'dmgall', g: 'Vida y daño', p: [FXB_N], fx: (p) => 'dmgall ' + p.n, d: (p) => p.n + ' de daño a cada criatura y cada jugador' },
  { id: 'loseme', g: 'Vida y daño', p: [FXB_N], fx: (p) => 'loseme ' + p.n, d: (p) => 'pierdes ' + p.n + ' vida' },
  { id: 'poison', g: 'Vida y daño', p: [FXB_N], fx: (p) => 'poison ' + p.n, d: (p) => 'el objetivo recibe ' + p.n + ' contador(es) de veneno' },
  { id: 'mana', g: 'Maná', p: [{ k: 'cl', t: 'txt', def: 'C', ph: 'WUBRGC' }], fx: (p) => 'mana ' + p.cl, d: (p) => 'añades maná ' + p.cl },
  { id: 'manaany', g: 'Maná', p: [FXB_N], fx: (p) => 'manaany ' + p.n, d: (p) => 'añades ' + p.n + ' maná de cualquier color' },
  { id: 'counter', g: 'Pila', p: [], fx: () => 'counter 1', d: () => 'anulas el hechizo de la pila' },
  { id: 'destroy', g: 'Permanentes', p: [{ k: 'ty', t: 'sel', def: 'creature', o: FXB_TY }], fx: (p) => 'destroy 1 ' + p.ty, d: (p) => 'destruyes ' + FXB_L(FXB_TY, p.ty) + ' rival' },
  { id: 'exilet', g: 'Permanentes', p: [{ k: 'ty', t: 'sel', def: 'creature', o: FXB_TY }], fx: (p) => 'exilet 1 ' + p.ty, d: (p) => 'exilias ' + FXB_L(FXB_TY, p.ty) + ' rival' },
  { id: 'bouncet', g: 'Permanentes', p: [{ k: 'ty', t: 'sel', def: 'creature', o: FXB_TY }], fx: (p) => 'bouncet 1 ' + p.ty, d: (p) => 'devuelves a la mano ' + FXB_L(FXB_TY, p.ty) + ' rival' },
  { id: 'steal', g: 'Permanentes', p: [{ k: 'ty', t: 'sel', def: 'creature', o: FXB_TY.slice(0, 3) }], fx: (p) => 'steal 1 ' + p.ty, d: (p) => 'ganas el control de ' + FXB_L(FXB_TY, p.ty) },
  { id: 'stealeot', g: 'Permanentes', p: [], fx: () => 'stealeot 1 creature', d: () => 'ganas el control de una criatura hasta el final del turno' },
  { id: 'wipe', g: 'Permanentes', p: [{ k: 'ty', t: 'sel', def: 'creature', o: [['creature', 'criaturas'], ['artifact', 'artefactos'], ['enchantment', 'encantamientos'], ['land', 'tierras'], ['nonland', 'permanentes que no son tierra']] }], fx: (p) => 'wipe ' + p.ty, d: (p) => 'destruyes todas las ' + FXB_L([['creature', 'criaturas'], ['artifact', 'artefactos'], ['enchantment', 'encantamientos'], ['land', 'tierras'], ['nonland', 'permanentes que no son tierra']], p.ty) },
  { id: 'sacself', g: 'Permanentes', p: [], fx: () => 'sacself', d: () => 'sacrificas esta carta' },
  { id: 'edict', g: 'Permanentes', p: [], fx: () => 'edict 1', d: () => 'cada oponente sacrifica una criatura' },
  { id: 'untapt', g: 'Enderezar', p: [{ k: 'ty', t: 'sel', def: 'permanent', o: FXB_TYL }], fx: (p) => 'untapt 1 ' + p.ty, d: (p) => 'enderezas ' + FXB_L(FXB_TYL, p.ty) + ' objetivo' },
  { id: 'untapall', g: 'Enderezar', p: [{ k: 'ty', t: 'sel', def: 'land', o: FXB_TYL }], fx: (p) => 'untapall ' + p.ty, d: (p) => 'enderezas todas tus permanentes de tipo ' + FXB_L(FXB_TYL, p.ty) },
  { id: 'untapn', g: 'Enderezar', p: [FXB_N, { k: 'ty', t: 'sel', def: 'land', o: [['land', 'tierras'], ['creature', 'criaturas'], ['artifact', 'artefactos']] }], fx: (p) => 'untapn ' + p.n + ' ' + p.ty, d: (p) => 'enderezas hasta ' + p.n + ' ' + p.ty },
  { id: 'untapself', g: 'Enderezar', p: [], fx: () => 'untapself', d: () => 'enderezas esta carta' },
  { id: 'cnt', g: 'Contadores', p: [FXB_N, { k: 'ct', t: 'txt', def: '+1/+1', list: FXB_CTR }], fx: (p) => 'cnt ' + p.n + ' ' + p.ct, d: (p) => 'pones ' + p.n + ' contador(es) ' + p.ct + ' en esta carta' },
  { id: 'cntt', g: 'Contadores', p: [FXB_N, { k: 'ct', t: 'txt', def: '+1/+1', list: FXB_CTR }], fx: (p) => 'cntt ' + p.n + ' ' + p.ct, d: (p) => 'pones ' + p.n + ' contador(es) ' + p.ct + ' en una criatura objetivo' },
  { id: 'cntall', g: 'Contadores', p: [FXB_N, { k: 'ct', t: 'txt', def: '+1/+1', list: FXB_CTR }], fx: (p) => 'cntall ' + p.n + ' ' + p.ct, d: (p) => 'pones ' + p.n + ' contador(es) ' + p.ct + ' en cada criatura tuya' },
  { id: 'cntoth', g: 'Contadores', p: [FXB_N, { k: 'ct', t: 'txt', def: '+1/+1', list: FXB_CTR }], fx: (p) => 'cntoth ' + p.n + ' ' + p.ct, d: (p) => 'pones ' + p.n + ' contador(es) ' + p.ct + ' en cada otra criatura tuya' },
  {
    id: 'token',
    g: 'Fichas',
    p: [
      FXB_N,
      { k: 'tk', t: 'sel', def: 'Treasure', o: FXB_TOK.map((x) => [x, x === 'Criatura' ? 'criatura (P/R y nombre)' : x]) },
      { k: 'pt', t: 'txt', def: '1/1', ph: 'P/R', when: (p) => p.tk === 'Criatura' },
      { k: 'nm', t: 'txt', def: 'Soldier', ph: 'Nombre', when: (p) => p.tk === 'Criatura' },
    ],
    fx: (p) => (p.tk === 'Criatura' ? 'token ' + p.n + ' ' + (/^\d+\/\d+$/.test(p.pt) ? p.pt : '1/1') + ' ' + (String(p.nm || 'Token').replace(/\s+/g, '') || 'Token') : 'token ' + p.n + ' - ' + p.tk),
    d: (p) => 'creas ' + p.n + ' ficha(s) ' + (p.tk === 'Criatura' ? p.pt + ' ' + p.nm : p.tk),
  },
  { id: 'xturn', g: 'Especiales', p: [], fx: () => 'xturn 1', d: () => 'tomas un turno extra' },
  { id: 'monarch', g: 'Especiales', p: [], fx: () => 'monarch 1', d: () => 'te conviertes en el monarca' },
  { id: 'initiative', g: 'Especiales', p: [], fx: () => 'initiative 1', d: () => 'tomas la iniciativa' },
  { id: 'venture', g: 'Especiales', p: [], fx: () => 'venture 1', d: () => 'te aventuras en la mazmorra' },
  { id: 'energy', g: 'Especiales', p: [FXB_N], fx: (p) => 'energy ' + p.n, d: (p) => 'obtienes ' + p.n + ' contador(es) de energía' },
  { id: 'xp', g: 'Especiales', p: [], fx: () => 'xp 1', d: () => 'obtienes un contador de experiencia' },
];
const FXB_VID = Object.fromEntries(FXB_V.map((v) => [v.id, v]));
function FXB_L(list, k) {
  const x = list.find((z) => z[0] === k);
  return x ? x[1] : k;
}

/* Cuándo ocurre. kind: ev = disparador, spell = al resolverse, act = habilidad activada, pw = lealtad, mana = al girar da maná */
const FXB_WHEN = [
  ['spell', 'Al resolverse (instantáneo o conjuro)', 'spell'],
  ['etb', 'Al entrar al campo', 'ev'],
  ['dies', 'Al morir', 'ev'],
  ['leaves', 'Al salir del campo (a cualquier zona)', 'ev'],
  ['attack', 'Al atacar', 'ev'],
  ['cast', 'Al lanzar un hechizo', 'ev'],
  ['draw', 'Al robar una carta', 'ev'],
  ['gain', 'Al ganar vida', 'ev'],
  ['untap', 'Al enderezarse una permanente', 'ev'],
  ['upkeep', 'En el mantenimiento', 'ev'],
  ['drawstep', 'En el paso de robar', 'ev'],
  ['combat', 'Al comienzo del combate', 'ev'],
  ['end', 'En el paso final', 'ev'],
  ['act', 'Habilidad activada (con coste)', 'act'],
  ['pw', 'Habilidad de lealtad (planeswalker)', 'pw'],
  ['mana', 'Al girar la carta: añade maná', 'mana'],
];
const FXB_WK = Object.fromEntries(FXB_WHEN.map((w) => [w[0], w[2]]));
const FXB_SELF = new Set(['etb', 'dies', 'attack', 'untap']);
const FXB_SCOPE = [
  ['self', 'esta carta'],
  ['mine', 'una carta mía'],
  ['mineother', 'otra carta mía'],
  ['any', 'cualquier carta'],
];
/* Qué ajustes tiene sentido ofrecer en cada evento (los demás no pueden cumplirse y el efecto nunca se dispararía):
   · eventos de carta (entrar, morir, salir, atacar, enderezarse): «esta carta / mía / otra mía / cualquiera» y tipo de carta;
   · lanzar un hechizo: quién lo lanza y el tipo del hechizo;
   · robar y ganar vida: tú o cualquier jugador (no hay carta que filtrar);
   · fases (mantenimiento, robar, combate, final): en tu turno o en el de cualquiera. */
const FXB_SC_CAST = [
  ['mine', 'lo lanzas tú'],
  ['any', 'lo lanza cualquier jugador'],
];
const FXB_SC_PLY = [
  ['mine', 'tú'],
  ['any', 'cualquier jugador'],
];
const FXB_SC_PHASE = [
  ['mine', 'en tu turno'],
  ['any', 'en el turno de cualquiera'],
];
function fxbEvc(w) {
  if (w === 'cast') return { sc: FXB_SC_CAST, ft: true };
  if (w === 'draw' || w === 'gain') return { sc: FXB_SC_PLY, ft: false };
  if (/^(upkeep|drawstep|combat|end)$/.test(w)) return { sc: FXB_SC_PHASE, ft: false };
  return { sc: FXB_SCOPE, ft: true };
}
/* a dónde va la carta que sale del campo */
const FXB_TO = [
  ['', 'a cualquier zona'],
  ['gy', 'al cementerio'],
  ['ex', 'al exilio'],
  ['hand', 'a la mano'],
  ['top', 'encima de la biblioteca'],
];
/* condiciones comunes a disparadores y habilidades activadas */
const FXB_TURN = [
  ['', 'en cualquier turno'],
  ['mine', 'solo en mi turno'],
  ['opp', 'solo en el turno de un rival'],
];
const FXB_LFO = [
  ['', 'sin condición de vida'],
  ['le', 'solo si tu vida es como mucho'],
  ['ge', 'solo si tu vida es al menos'],
];
const FXB_COND0 = { tn: '', ctn: 0, cty: 'creature', lfo: '', lfn: 20, once: 0 };

/* ===== Condiciones extra («SOLO SI…»): fase/paso, combate, pila, campo, zonas, vida, comandante y esta carta =====
   Cada condición es {k, neg?, w?, op?, n?, ty?, v?} y vive en b.cx (bloque) → cond.x (compilado). Todas deben cumplirse.
   w = a quién se refiere (tú / algún rival / todos los rivales), op = al menos / como mucho / exactamente, ty = tipo
   (permanentes y cartas de zona) o nombre de contador, v = una opción de lista (fase). «NO» invierte la condición. */
const FXB_CXW = [
  ['me', 'tú'],
  ['any', 'algún rival'],
  ['all', 'todos los rivales'],
];
const FXB_CXOP = [
  ['ge', 'al menos'],
  ['le', 'como mucho'],
  ['eq', 'exactamente'],
];
const FXB_PHS = [
  ['untap', 'Enderezar'],
  ['upkeep', 'Mantenimiento'],
  ['draw', 'Robo'],
  ['main', 'cualquier fase principal'],
  ['main1', 'Principal 1'],
  ['main2', 'Principal 2'],
  ['combat', 'Combate'],
  ['end', 'Final'],
];
/* g = grupo en la lista; l = texto; w/cmp/ty/v = qué ajustes lleva; n = número por defecto; noun = «de qué» para la frase */
const FXB_CX = [
  { id: 'ph', g: 'Fase y turno', l: 'la fase actual es', v: FXB_PHS },
  { id: 'myturn', g: 'Fase y turno', l: 'es tu turno' },
  { id: 'tn', g: 'Fase y turno', l: 'tu número de turno', cmp: 1, n: 3 },
  { id: 'stk', g: 'Fase y turno', l: 'la pila está vacía' },
  { id: 'cbany', g: 'Combate', l: 'hay criaturas atacando' },
  { id: 'cbme', g: 'Combate', l: 'te están atacando (a ti o a tus planeswalkers)' },
  { id: 'cbself', g: 'Combate', l: 'esta carta está atacando' },
  { id: 'cbblk', g: 'Combate', l: 'esta carta está bloqueando' },
  { id: 'bf', g: 'Campo', l: 'permanentes en el campo', w: 1, cmp: 1, ty: 'creature' },
  { id: 'tapped', g: 'Esta carta', l: 'esta carta está girada' },
  { id: 'ctr', g: 'Esta carta', l: 'contadores en esta carta', cmp: 1, ty: '+1/+1', ctr: 1 },
  { id: 'life', g: 'Vida', l: 'vida', w: 1, cmp: 1, n: 20 },
  { id: 'mostlife', g: 'Vida', l: 'tienes más vida que todos los rivales' },
  { id: 'leastlife', g: 'Vida', l: 'tienes menos vida que todos los rivales' },
  { id: 'gy', g: 'Zonas', l: 'cartas en el cementerio', w: 1, cmp: 1, ty: '', cardty: 1 },
  { id: 'hand', g: 'Zonas', l: 'cartas en la mano', w: 1, cmp: 1 },
  { id: 'lib', g: 'Zonas', l: 'cartas en la biblioteca', w: 1, cmp: 1 },
  { id: 'ex', g: 'Zonas', l: 'cartas en el exilio', w: 1, cmp: 1, ty: '', cardty: 1 },
  { id: 'cmdz', g: 'Comandante', l: 'tu comandante está en la zona de mando' },
  { id: 'cmdbf', g: 'Comandante', l: 'tu comandante está en el campo' },
  { id: 'cmdtax', g: 'Comandante', l: 'veces que has lanzado tu comandante', cmp: 1, n: 1 },
];
const FXB_CXI = Object.fromEntries(FXB_CX.map((d) => [d.id, d]));

function fxbCxNew(k) {
  const d = FXB_CXI[k || 'ph'] || FXB_CX[0],
    x = { k: d.id };
  if (d.w) x.w = 'me';
  if (d.cmp) Object.assign(x, { op: 'ge', n: d.n != null ? d.n : 1 });
  if (d.ty !== undefined) x.ty = d.ty;
  if (d.v) x.v = d.v[0][0];
  return x;
}
/* limpia y normaliza (también lo que llega de votos, importaciones o versiones viejas) */
function fxbCxClean(list) {
  return (Array.isArray(list) ? list : [])
    .map((x) => {
      const d = x && FXB_CXI[x.k];
      if (!d) return null;
      const o = fxbCxNew(d.id),
        n = parseInt(x.n);
      if (x.neg) o.neg = 1;
      if (d.w && FXB_CXW.some((a) => a[0] === x.w)) o.w = x.w;
      if (d.cmp) {
        if (FXB_CXOP.some((a) => a[0] === x.op)) o.op = x.op;
        if (Number.isFinite(n) && n >= 0) o.n = Math.min(n, 9999);
      }
      if (d.ty !== undefined && x.ty != null) o.ty = String(x.ty).trim().slice(0, 30);
      if (d.v && d.v.some((a) => a[0] === x.v)) o.v = x.v;
      return o;
    })
    .filter(Boolean)
    .slice(0, 12);
}
function fxbCxTxt(x) {
  const d = FXB_CXI[x && x.k];
  if (!d) return '';
  const op = (FXB_CXOP.find((a) => a[0] === x.op) || FXB_CXOP[0])[1],
    wi = Math.max(0, FXB_CXW.findIndex((a) => a[0] === x.w));
  let t;
  if (d.v) t = d.l + ' ' + FXB_L(d.v, x.v);
  else if (d.id === 'life') t = ['tu vida es', 'la vida de algún rival es', 'la vida de todos los rivales es'][wi] + ' ' + op + ' ' + x.n;
  else if (d.id === 'bf') t = ['controlas', 'algún rival controla', 'todos los rivales controlan'][wi] + ' ' + op + ' ' + x.n + ' ' + (x.ty || 'permanente(s)');
  else if (d.w) t = ['tienes', 'algún rival tiene', 'todos los rivales tienen'][wi] + ' ' + op + ' ' + x.n + ' ' + d.l + (x.ty ? ' de tipo ' + x.ty : '');
  else if (d.cmp) t = d.l + ' es ' + op + ' ' + x.n + (d.ctr ? ' (' + (x.ty || '+1/+1') + ')' : '');
  else t = d.l;
  return (x.neg ? 'solo si NO ' : 'solo si ') + t;
}
const FXB_FILT = [
  ['', 'de cualquier tipo'],
  ['cre', 'criatura'],
  ['land', 'tierra'],
  ['art', 'artefacto'],
  ['Instant|Sorcery', 'instantáneo o conjuro'],
  ['Enchantment', 'encantamiento'],
  ['Planeswalker', 'planeswalker'],
];

const fxbMana = (s) => {
  const m = String(s || '').match(/\d+|[WUBRGCXwubrgcx]/g) || [];
  return m.map((t) => '{' + t.toUpperCase() + '}').join('');
};
const fxbUnMana = (s) => (String(s || '').match(/\{([^}]+)\}/g) || []).map((x) => x.slice(1, -1)).join('');

let FXB_ID = 0;
const fxbId = () => 'b' + Date.now().toString(36) + (FXB_ID++).toString(36);

/* ----- bloques vacíos ----- */
function fxbAct(v) {
  const d = FXB_VID[v || 'draw'],
    a = { v: d.id };
  d.p.forEach((q) => (a[q.k] = q.def));
  return a;
}

function fxbNew(w) {
  w = w || 'etb';
  const b = { id: fxbId(), w, acts: [fxbAct('draw')] };
  const k = FXB_WK[w];
  if (k === 'ev') Object.assign(b, { sc: FXB_SELF.has(w) ? 'self' : 'mine', ft: '', it: 0, may: 0, to: '', cx: [] }, FXB_COND0);
  if (k === 'act') Object.assign(b, { tap: 0, mc: '', life: 0, sac: 0, uq: 0, sorc: 0, cx: [] }, FXB_COND0);
  if (k === 'pw') Object.assign(b, { d: 1, cx: [] }, FXB_COND0);
  if (k === 'mana') {
    b.acts = [];
    Object.assign(b, { mk: 'fixed', alts: ['C'], n: 1, one: 0, cols: '5', per: '', req: 0, rty: 'land', dmg: 0, life: 0, sac: 0, note: '', cx: [] });
  }
  return b;
}

/* ----- compilar ----- */
function fxbFxOf(b) {
  return (b.acts || [])
    .map((a) => {
      if (a.v === 'raw') return a.fx;
      const d = FXB_VID[a.v];
      if (!d) return null;
      const p = Object.assign({}, a);
      d.p.forEach((q) => {
        if (q.t === 'num') p[q.k] = Math.max(q.min || 1, Math.min(q.max || 99, parseInt(p[q.k]) || q.def));
      });
      if (a.v === 'mana') p.cl = String(p.cl || '').toUpperCase().replace(/[^WUBRGC]/g, '') || 'C';
      if (a.v === 'cnt' || /^cnt/.test(a.v)) p.ct = String(p.ct || '+1/+1').replace(/\s+/g, '') || '+1/+1';
      return d.fx(p);
    })
    .filter(Boolean);
}

/* condiciones del bloque → {turn, ctl, lf, x} (undefined si no hay ninguna) */
function fxbCond(b) {
  const c = {},
    n = parseInt(b.ctn) || 0,
    l = parseInt(b.lfn);
  if (b.tn === 'mine' || b.tn === 'opp') c.turn = b.tn;
  if (n > 0 && String(b.cty || '').trim()) c.ctl = { n, ty: String(b.cty).trim() };
  if ((b.lfo === 'le' || b.lfo === 'ge') && Number.isFinite(l)) c.lf = { op: b.lfo, n: l };
  const x = fxbCxClean(b.cx);
  if (x.length) c.x = x;
  return Object.keys(c).length ? c : undefined;
}
/* al revés: de lo compilado a los campos del bloque */
function fxbUnCond(b, c, once) {
  c = c || {};
  Object.assign(b, FXB_COND0, { tn: c.turn || '', once: once ? 1 : 0, cx: fxbCxClean(c.x) });
  if (c.ctl) Object.assign(b, { ctn: c.ctl.n, cty: c.ctl.ty });
  if (c.lf) Object.assign(b, { lfo: c.lf.op, lfn: c.lf.n });
}

function fxbTr(b) {
  const t = { on: b.w },
    ec = fxbEvc(b.w),
    /* un ajuste que no existe para este evento (p. ej. «esta carta» en el mantenimiento, de una versión vieja) se lee como el primero */
    sc = ec.sc.some((x) => x[0] === b.sc) ? b.sc : ec.sc[0][0],
    ft = ec.ft ? b.ft : '';
  if (sc === 'self') t.self = 1;
  else if (sc === 'mine') t.mine = 1;
  else if (sc === 'mineother') {
    t.mine = 1;
    t.other = 1;
  }
  if (ft === 'cre') t.cre = 1;
  else if (ft === 'land') t.land = 1;
  else if (ft === 'art') t.art = 1;
  else if (ft) t.spell = ft;
  if (b.w === 'leaves' && b.to) t.to = b.to;
  const cd = fxbCond(b);
  if (cd) t.cond = cd;
  if (b.once) t.once = 1;
  if (b.it) t.iftap = 1;
  if (b.may) t.may = 1;
  t.fx = fxbFxOf(b);
  return t;
}

function fxbAb(b) {
  const fx = fxbFxOf(b);
  if (b.w === 'pw') return { k: 'pw', d: +b.d || 0, cost: '', tap: 0, txt: fxbDesc(b), fx, user: 1, ...(fxbCond(b) ? { cond: fxbCond(b) } : {}) };
  return {
    k: 'act',
    cost: fxbMana(b.mc),
    tap: !!b.tap,
    uq: !!b.uq,
    sac: !!b.sac,
    xt: 0,
    life: Math.max(0, parseInt(b.life) || 0),
    xc: 0,
    rm: 0,
    manual: 0,
    sorc: !!b.sorc,
    gy: 0,
    txt: fxbDesc(b),
    fx,
    user: 1,
    ...(fxbCond(b) ? { cond: fxbCond(b) } : {}),
    ...(b.once ? { once: 1 } : {}),
  };
}

function fxbManaSpec(b) {
  const alts = (b.alts || []).map((s) => String(s).toUpperCase().replace(/[^WUBRGC]/g, '')).filter(Boolean);
  const sp = {
    kind: b.mk === 'any' ? 'any' : 'fixed',
    dmg: Math.max(0, parseInt(b.dmg) || 0),
    life: Math.max(0, parseInt(b.life) || 0),
    sac: !!b.sac,
    note: String(b.note || '').slice(0, 140),
  };
  if (sp.kind === 'any') Object.assign(sp, { n: Math.max(1, parseInt(b.n) || 1), one: !!b.one, cols: b.cols || '5' });
  else sp.alts = alts.length ? alts : ['C'];
  if (b.per) sp.per = String(b.per);
  if (b.req) sp.req = { n: Math.max(1, parseInt(b.req) || 1), ty: String(b.rty || 'land') };
  const cx = fxbCxClean(b.cx);
  if (cx.length) sp.cond = { x: cx };
  return sp;
}

function fxbCompile(bl) {
  const out = { tr: [], spell: [], ab: [], mana: [] };
  (bl || []).forEach((b) => {
    const k = FXB_WK[b.w];
    if (k === 'mana') out.mana.push(fxbManaSpec(b));
    else if (!(b.acts || []).length) return;
    else if (k === 'spell') out.spell.push(...fxbFxOf(b));
    else if (k === 'ev') out.tr.push(fxbTr(b));
    else if (k === 'act' || k === 'pw') out.ab.push(fxbAb(b));
  });
  return out;
}

/* Segmentos de maná ya listos para el motor (mismo formato que mSegs). p = jugador, m = permanente (para «por cada…») */
function fxbSpecs(n) {
  const u = FXUSR[n];
  if (u && u.bl) return (u.cmp && u.cmp.mana) || [];
  const d = CACHE[n] || {},
    ov = (typeof OVR !== 'undefined' && (OVR[d.oid] || OVR[n])) || null;
  return (ov && ov.mana) || [];
}

function fxbManaSegs(n, p, m) {
  const out = [];
  fxbSpecs(n).forEach((sp) => {
    if (sp.req && (!p || cntBf(p, sp.req.ty, m) < sp.req.n)) return;
    if (sp.cond && typeof S !== 'undefined' && S && S.P) {
      const qi = S.P.indexOf(p);
      if (qi >= 0 && !condOk(qi, m, sp.cond)) return;
    }
    let reps = 1;
    if (sp.per) {
      if (!p) return;
      reps = cntBf(p, sp.per, m);
      if (!reps) return;
    }
    const seg = { dmg: sp.dmg || 0, life: sp.life || 0, sac: !!sp.sac, note: sp.note || '', user: 1 };
    if (sp.kind === 'any') {
      const ci = cidOf((p || {}).cns),
        cs = sp.cols === 'all6' ? ['W', 'U', 'B', 'R', 'G', 'C'] : sp.cols === 'cmd' ? (ci.length ? ci : ['C']) : ['W', 'U', 'B', 'R', 'G'],
        k = sp.n * reps;
      out.push(Object.assign(seg, { kind: 'any', n: k, one: !!sp.one && k > 1, colors: cs }));
    } else
      out.push(
        Object.assign(seg, {
          kind: 'fixed',
          alts: sp.alts.map((a) => [].concat(...Array(reps).fill(a.split('')))),
        })
      );
  });
  return out;
}

/* ----- descripción en español ----- */
function fxbCondTxt(b) {
  const c = fxbCond(b) || {},
    o = [];
  if (c.turn) o.push(FXB_L(FXB_TURN, c.turn));
  if (c.ctl) o.push('solo si controlas ' + c.ctl.n + ' o más ' + c.ctl.ty);
  if (c.lf) o.push(FXB_L(FXB_LFO, c.lf.op) + ' ' + c.lf.n);
  (c.x || []).forEach((x) => o.push(fxbCxTxt(x)));
  if (b.once) o.push('una vez por turno');
  return o.length ? ' · ' + o.join(' · ') : '';
}

function fxbDesc(b) {
  const k = FXB_WK[b.w],
    acts = (b.acts || []).map((a) => {
      if (a.v === 'raw') return '«' + a.fx + '» (efecto del sistema)';
      const d = FXB_VID[a.v];
      return d ? d.d(a) : a.v;
    }),
    list = acts.join(', luego ');
  if (k === 'spell') return 'Al resolverse: ' + (list || '—');
  if (k === 'ev') {
    const ec = fxbEvc(b.w),
      w = FXB_L(FXB_WHEN, b.w),
      sc = ec.sc.some((x) => x[0] === b.sc) ? b.sc : ec.sc[0][0],
      who = sc === 'self' ? '' : ' (' + FXB_L(ec.sc, sc) + ')',
      f = ec.ft && b.ft ? ' · tipo: ' + FXB_L(FXB_FILT, b.ft) : '',
      to = b.w === 'leaves' && b.to ? ' · ' + FXB_L(FXB_TO, b.to) : '';
    return w + who + f + to + (b.it ? ' · solo si está girada' : '') + fxbCondTxt(b) + ': ' + (b.may ? 'puedes: ' : '') + (list || '—');
  }
  if (k === 'act') {
    const c = [];
    if (b.tap) c.push('{T}');
    if (b.uq) c.push('{Q}');
    if (b.mc) c.push(fxbMana(b.mc));
    if (+b.life) c.push('pagar ' + b.life + ' vida');
    if (b.sac) c.push('sacrificar esta carta');
    return (c.join(', ') || 'Sin coste') + (b.sorc ? ' (solo como conjuro)' : '') + fxbCondTxt(b) + ': ' + (list || '—');
  }
  if (k === 'pw') return (b.d > 0 ? '+' : '') + b.d + fxbCondTxt(b) + ': ' + (list || '—');
  if (k === 'mana') {
    const s = fxbManaSpec(b);
    let t =
      s.kind === 'any'
        ? s.n + ' maná de ' + (s.cols === 'all6' ? 'cualquier tipo' : s.cols === 'cmd' ? 'la identidad de tu comandante' : 'cualquier color') + (s.one ? ' (todo del mismo color)' : '')
        : s.alts.map((a) => a.split('').map((c) => '{' + c + '}').join('')).join(' o ');
    if (s.per) t += ' por cada ' + s.per + ' que controlas';
    if (s.req) t += ' · solo si controlas ' + s.req.n + ' o más ' + s.req.ty;
    if (s.cond) s.cond.x.forEach((x) => (t += ' · ' + fxbCxTxt(x)));
    const c = [];
    if (s.dmg) c.push('recibes ' + s.dmg + ' de daño');
    if (s.life) c.push('pagas ' + s.life + ' vida');
    if (s.sac) c.push('se sacrifica');
    return 'Al girar: añade ' + t + (c.length ? ' · a cambio ' + c.join(' y ') : '') + (s.note ? ' · ' + s.note : '');
  }
  return '';
}

/* ----- de lo que entendió el sistema → bloques (para corregirlo) ----- */
function fxbParseFx(f) {
  const s = String(f);
  const w = s.split(' '),
    v = FXB_VID[w[0]];
  if (!v) return { v: 'raw', fx: s };
  const a = { v: v.id };
  const num = (x) => (/^\d+$/.test(x) ? +x : null);
  if (v.id === 'token') {
    if (w[2] === '-') Object.assign(a, { n: num(w[1]), tk: w[3] });
    else if (/^\d+\/\d+$/.test(w[2] || '')) Object.assign(a, { n: num(w[1]), tk: 'Criatura', pt: w[2], nm: w[3] || 'Token' });
    else return { v: 'raw', fx: s };
    if (!a.n || (a.tk !== 'Criatura' && !FXB_TOK.includes(a.tk))) return { v: 'raw', fx: s };
    return a;
  }
  if (v.id === 'mana') return /^[WUBRGC]+$/.test(w[1] || '') ? Object.assign(a, { cl: w[1] }) : { v: 'raw', fx: s };
  if (v.id === 'dmgany') return num(w[1]) && /^(any|creature)$/.test(w[2]) ? Object.assign(a, { n: +w[1], ty: w[2] }) : { v: 'raw', fx: s };
  if (/^(destroy|exilet|bouncet|steal|untapt)$/.test(v.id)) {
    const ty = w[2] || 'creature';
    return v.p[0].o.some((o) => o[0] === ty) ? Object.assign(a, { ty }) : { v: 'raw', fx: s };
  }
  if (/^(untapall|wipe)$/.test(v.id)) return v.p[0].o.some((o) => o[0] === w[1]) ? Object.assign(a, { ty: w[1] }) : { v: 'raw', fx: s };
  if (v.id === 'untapn') return num(w[1]) && v.p[1].o.some((o) => o[0] === w[2]) ? Object.assign(a, { n: +w[1], ty: w[2] }) : { v: 'raw', fx: s };
  if (/^cnt/.test(v.id)) return num(w[1]) && w[2] ? Object.assign(a, { n: +w[1], ct: w[2] }) : { v: 'raw', fx: s };
  if (v.id === 'stealeot') return w.length <= 3 ? a : { v: 'raw', fx: s };
  if (v.p.length === 0) return w.length <= 2 ? a : { v: 'raw', fx: s };
  if (v.p.length === 1 && v.p[0].k === 'n') return num(w[1]) && w.length === 2 ? Object.assign(a, { n: +w[1] }) : { v: 'raw', fx: s };
  return { v: 'raw', fx: s };
}

const FXB_TRK = new Set(['on', 'self', 'mine', 'other', 'cre', 'land', 'art', 'iftap', 'spell', 'may', 'fx', 'to', 'cond', 'once']);
const fxbSimpleTr = (t) => t && FXB_WK[t.on] === 'ev' && Object.keys(t).every((k) => FXB_TRK.has(k) || t[k] == null || t[k] === 0 || t[k] === false) && !t.modes && !t.xc && !t.mana && !t.pen && t.zone !== 'gy' && (t.fx || []).length > 0;
const fxbSimpleAb = (a) => a && (a.k === 'act' || a.k === 'pw') && !a.modes && !a.xc && !a.rm && !a.gy && !a.manual && !a.xt && !a.gsrc && (a.fx || []).length > 0 && (a.k === 'pw' || /^(\{[0-9WUBRGCX]+\})*$/.test(a.cost || ''));

function fxbFromInfo(n) {
  const d = info(n),
    bl = [];
  (d.tr || []).forEach((t) => {
    if (!fxbSimpleTr(t)) return;
    const b = fxbNew(t.on);
    b.sc = t.self ? 'self' : t.mine && t.other ? 'mineother' : t.mine ? 'mine' : 'any';
    b.ft = t.cre ? 'cre' : t.land ? 'land' : t.art ? 'art' : t.spell && FXB_FILT.some((f) => f[0] === t.spell) ? t.spell : '';
    b.it = t.iftap ? 1 : 0;
    b.may = t.may ? 1 : 0;
    b.to = t.to || '';
    fxbUnCond(b, t.cond, t.once);
    b.acts = t.fx.map(fxbParseFx);
    bl.push(b);
  });
  if ((d.spell || []).length) {
    const b = fxbNew('spell');
    b.acts = d.spell.map(fxbParseFx);
    bl.push(b);
  }
  (d.ab || []).forEach((a) => {
    if (!fxbSimpleAb(a)) return;
    const b = fxbNew(a.k === 'pw' ? 'pw' : 'act');
    if (a.k === 'pw') {
      b.d = a.d;
      fxbUnCond(b, a.cond, 0);
    } else {
      Object.assign(b, { tap: a.tap ? 1 : 0, uq: a.uq ? 1 : 0, mc: fxbUnMana(a.cost), life: a.life || 0, sac: a.sac ? 1 : 0, sorc: a.sorc ? 1 : 0 });
      fxbUnCond(b, a.cond, a.once);
    }
    b.acts = a.fx.map(fxbParseFx);
    bl.push(b);
  });
  return bl;
}

/* ----- mezclar con lo del sistema (lo que usa info()) ----- */
function fxbMerge(p, u) {
  if (!u.bl) return { tr: u.tr, spell: u.spell, man: [] };
  const c = u.cmp || fxbCompile(u.bl),
    rep = !!u.rep,
    tr = (rep ? (p.tr || []).filter((t) => !fxbSimpleTr(t)) : p.tr || []).concat(u.tr || [], c.tr),
    spell = (rep ? [] : p.spell || []).concat(u.spell || [], c.spell),
    ab = (rep ? (p.ab || []).filter((a) => !fxbSimpleAb(a)) : p.ab || []).concat(c.ab);
  return { tr, spell, ab, spellModes: rep && c.spell.length ? null : p.spellModes, man: [] };
}

/* ----- aplicar / quitar ----- */
function fxbSet(n, bl, rep, nm) {
  if (!CACHE[n]) return false;
  const u = FXUSR[n] && !FXUSR[n].ig ? FXUSR[n] : (FXUSR[n] = { tr: [], spell: [], ig: 0 });
  u.ig = 0;
  u.bl = JSON.parse(JSON.stringify(bl || []));
  u.rep = rep ? 1 : 0;
  u.nm = nm ? 1 : 0;
  u.cmp = fxbCompile(u.bl);
  LS.s('edh_fxu', FXUSR);
  PAR = {};
  return true;
}

/* ----- carpeta de guardados ----- */
let FXSAV = LS.g('edh_fxsave', []);
const fxbSaveAll = () => LS.s('edh_fxsave', FXSAV);

function fxbSave(n, bl, rep, nm, st, id) {
  const e = FXSAV.find((x) => id && x.id === id),
    d = CACHE[n] || {},
    ent = {
      id: id || fxbId(),
      n,
      ts: Date.now(),
      st: st || 'borrador',
      rep: rep ? 1 : 0,
      nm: nm ? 1 : 0,
      bl: JSON.parse(JSON.stringify(bl || [])),
      o: d.o || '',
    };
  if (e) Object.assign(e, ent);
  else FXSAV.unshift(ent);
  fxbSaveAll();
  return ent.id;
}

const fxbSetState = (id, st) => {
  const e = FXSAV.find((x) => x.id === id);
  if (e) {
    e.st = st;
    fxbSaveAll();
  }
};

/* Exportar: lo guardado + lo que el sistema entendía + lo compilado, para poder revisarlo y pasarlo a db/overrides.json */
function fxbExport() {
  return {
    _comment: 'Guardados de efectos por bloques de Commander Arena. Para añadirlos a db/overrides.json: node tools/apply-saved.js archivo.json',
    v: 1,
    items: FXSAV.map((e) => {
      const c = fxbCompile(e.bl);
      return {
        id: e.id,
        card: e.n,
        estado: e.st,
        reemplazar: !!e.rep,
        quitarManaLeido: !!e.nm,
        oracle: e.o || (CACHE[e.n] || {}).o || '',
        descripcion: (e.bl || []).map(fxbDesc),
        bloques: e.bl,
        compilado: c,
      };
    }),
  };
}

/* Importar un JSON exportado: añade lo que no esté (por id). Devuelve cuántos entraron. */
function fxbImport(txt) {
  let j;
  try {
    j = JSON.parse(txt);
  } catch (e) {
    return -1;
  }
  const it = Array.isArray(j) ? j : j && j.items;
  if (!Array.isArray(it)) return -1;
  let k = 0;
  it.forEach((x) => {
    const bl = x.bloques || x.bl,
      n = x.card || x.n;
    if (!n || !Array.isArray(bl) || FXSAV.some((e) => e.id === x.id)) return;
    FXSAV.push({ id: x.id || fxbId(), n, ts: Date.now(), st: 'borrador', rep: x.reemplazar || x.rep ? 1 : 0, nm: x.quitarManaLeido || x.nm ? 1 : 0, bl, o: x.oracle || x.o || '' });
    k++;
  });
  fxbSaveAll();
  return k;
}

/* ===== votación: en partida activa el cambio lo aprueban todos los jugadores; en sandbox se aplica directo ===== */
const fxbOwners = () => [...new Set(S.P.filter((p) => p.owner !== 'dummy' && !p.dead).map((p) => p.owner))];
const FXAPPLIED = new Set();

/* Aplica en ESTE cliente lo aprobado (S.fxa) que aún no se haya aplicado: sirve igual al anfitrión y a los invitados */
function fxbSync() {
  if (!S || !S.fxa) return;
  S.fxa.forEach((x) => {
    if (FXAPPLIED.has(x.id)) return;
    FXAPPLIED.add(x.id);
    if (fxbSet(x.n, x.bl, x.rep, x.nm)) {
      const e = FXSAV.find((z) => z.id === x.id);
      if (e) fxbSetState(x.id, 'aplicado');
      else fxbSave(x.n, x.bl, x.rep, x.nm, 'aplicado', x.id);
    }
  });
}

function fxbPropose(q, n, bl, rep, nm, id) {
  const P = S.P[q];
  if (!P || !CACHE[n] || !Array.isArray(bl) || !bl.length) return;
  const eid = id || fxbId();
  if (S.sbx) {
    (S.fxa = S.fxa || []).push({ id: eid, n, bl, rep: rep ? 1 : 0, nm: nm ? 1 : 0 });
    L('🧩 Efecto aplicado a ' + n + ' (sandbox: sin votación)', 'x');
    fxbSync();
    return render();
  }
  if (S.fv) return deny(q, 'Ya hay una votación de efecto abierta: resuélvela primero');
  const vt = {};
  vt[P.owner] = 1;
  S.fv = { id: eid, n, bl, rep: rep ? 1 : 0, nm: nm ? 1 : 0, by: q, votes: vt, txt: bl.map(fxbDesc) };
  L('🗳 ' + P.n + ' propone un efecto para ' + n, 'x');
  fxbCheck();
  render();
}

function fxbCheck() {
  const f = S.fv;
  if (!f) return;
  if (fxbOwners().every((o) => f.votes[o] === 1)) {
    (S.fxa = S.fxa || []).push({ id: f.id, n: f.n, bl: f.bl, rep: f.rep, nm: f.nm });
    L('🧩 Efecto aprobado para ' + f.n, 't');
    S.fv = null;
    fxbSync();
  }
}

function fxbVote(q, yes) {
  const f = S && S.fv,
    P = S.P[q];
  if (!f || !P) return;
  if (!yes) {
    L('🗳 ' + P.n + ' rechaza el efecto para ' + f.n + ': no se aplica', 'x');
    S.fv = null;
    return render();
  }
  f.votes[P.owner] = 1;
  L('🗳 ' + P.n + ' aprueba el efecto para ' + f.n, 'x');
  fxbCheck();
  render();
}

function fxbCancel(q) {
  if (S.fv && S.fv.by === q) {
    L('🗳 Propuesta de efecto para ' + S.fv.n + ' cancelada', 'x');
    S.fv = null;
    render();
  }
}
