/* Habilidades de palabra clave: Volar, Primer golpe, Doble daño, Arrollar, Amenaza, Antimaleficio, Velo, Protección,
   Resguardo, Indestructible, concesiones hasta fin de turno, equipos y señores. Motor en Node. */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, get, norm } = require('../tools/load-modules');
const ctx = loadModules(undefined, { render() {}, toast() {}, hidePop() {}, modal() {} });
const run = (c) => norm(vm.runInContext(c, ctx));
const parse = get(ctx, 'parse');
const S = (e) => run('S.' + e);

function card(n, t, o, extra) {
  run(`CACHE[${JSON.stringify(n)}]=${JSON.stringify(Object.assign({ n, t, o, im: '', cost: 0, mc: '' }, extra || {}))};PAR={};FXDB={}`);
}
function game({ bf = [], bf1 = [] } = {}) {
  run(
    `S={phase:'play',ph:4,ap:0,stack:[],log:[],over:false,N:2,target:1,auto:true,man:false,sbx:false,turn:3,` +
      `P:[0,1].map(i=>({n:'J'+i,owner:'o'+i,life:40,lib:Array(10).fill('Isla'),hand:[],bf:[],gy:[],ex:[],cns:[],cz:[],ct:{},` +
      `cd:[{},{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:3}))};CID='o0';HUD=0;NET={role:'host',code:'T',room:null};`
  );
  const mk = (arr, base) => arr.map((c, i) => ({ id: base + i, c, tap: false, tc: 1, t: 0, x: 0, y: 0 }));
  run(`S.P[0].bf=${JSON.stringify(mk(bf, 100))};S.P[1].bf=${JSON.stringify(mk(bf1, 200))}`);
}
const has = (q, id, k) => run(`hasKw(${q},S.P[${q}].bf.find(m=>m.id===${id}),${JSON.stringify(k)})`);
const fight = (atk, blk) => {
  run(`S.cb={atk:[{q:0,id:${atk},def:1}],blk:${JSON.stringify(blk)}};resolveCombat()`);
};

card('Isla', 'Basic Land — Island', '{T}: Add {U}.');
card('Bicho', 'Creature — Bear', '', { pt: '2/2', mc: '{1}{G}' });
card('Muro', 'Creature — Wall', 'Defender', { pt: '0/4', mc: '{1}{W}' });
card('Pegaso', 'Creature — Pegasus', 'Flying, first strike\nVigilance (Attacking doesn\'t cause this creature to tap.)', { pt: '2/2', mc: '{1}{W}' });
card('Tanque', 'Creature — Rhino', 'Trample, deathtouch', { pt: '4/4', mc: '{3}{G}' });
card('Doble', 'Creature — Knight', 'Double strike', { pt: '2/2', mc: '{1}{W}{W}' });
card('Piedra', 'Artifact Creature — Golem', 'Indestructible', { pt: '2/2', mc: '{3}' });
card('Sombra', 'Creature — Rogue', 'Menace', { pt: '3/1', mc: '{1}{B}' });
card('Elfo', 'Creature — Elf', 'Hexproof', { pt: '1/1', mc: '{G}' });
card('Fantasma', 'Creature — Spirit', 'Shroud', { pt: '1/1', mc: '{U}' });
card('Paladin', 'Creature — Knight', 'Protection from red and from green', { pt: '2/2', mc: '{W}{W}' });
card('Guardian', 'Creature — Golem', 'Ward {2}', { pt: '2/2', mc: '{2}' });
card('Rayo', 'Instant', 'Lightning deals 3 damage to any target.', { mc: '{R}' });
card('Senor', 'Creature — Lord', 'Other creatures you control have flying.', { pt: '1/1', mc: '{W}' });
card('Espada', 'Artifact — Equipment', 'Equipped creature gets +1/+0 and has trample and haste.\nEquip {2}', { mc: '{2}' });
card('Trampa', 'Sorcery', 'Target creature you control gains hexproof and indestructible until end of turn.', { mc: '{W}' });
card('Heroica', 'Instant', 'Permanents you control gain hexproof and indestructible until end of turn.', { mc: '{W}' });
card('Cebo', 'Sorcery', 'Destroy all creatures.', { mc: '{2}{W}{W}' });

test('reconoce palabras clave por línea e ignora el texto recordatorio y habilidades concedidas a otros', () => {
  game({ bf: ['Pegaso', 'Bicho', 'Tanque'] });
  assert.ok(has(0, 100, 'flying') && has(0, 100, 'first strike') && has(0, 100, 'vigilance'));
  assert.ok(!has(0, 101, 'flying'));
  assert.ok(has(0, 102, 'trample') && has(0, 102, 'deathtouch'));
  card('Mago', 'Creature', 'Whenever ~ attacks, target creature gains flying until end of turn.', { pt: '1/1' });
  game({ bf: ['Mago'] });
  assert.ok(!has(0, 100, 'flying'));
});

test('señores y equipos conceden palabras clave', () => {
  game({ bf: ['Senor', 'Bicho', 'Espada'] });
  assert.ok(has(0, 101, 'flying'));
  assert.ok(!has(0, 100, 'flying'), '«Other» no se incluye a sí mismo');
  assert.ok(!has(0, 101, 'trample'));
  run('S.P[0].bf[2].att=101');
  assert.ok(has(0, 101, 'trample') && has(0, 101, 'haste'));
});

test('Volar: solo bloquean Volar o Alcance; Miedo, Intimidar y Escabullirse restringen bloqueos', () => {
  game({ bf: ['Pegaso'], bf1: ['Bicho'] });
  run('S.cb={atk:[{q:0,id:100,def:1}],blk:[]}');
  assert.equal(run('cantBlockWhy(0,S.P[0].bf[0],1,S.P[1].bf[0])'), 'tiene Volar');
  card('Aguila', 'Creature', 'Flying', { pt: '1/1' });
  game({ bf: ['Pegaso'], bf1: ['Aguila'] });
  assert.equal(run('cantBlockWhy(0,S.P[0].bf[0],1,S.P[1].bf[0])'), '');
  card('Terror', 'Creature', 'Fear', { pt: '1/1' });
  game({ bf: ['Terror'], bf1: ['Bicho'] });
  assert.match(run('cantBlockWhy(0,S.P[0].bf[0],1,S.P[1].bf[0])'), /Miedo/);
  card('Negro', 'Creature', '', { pt: '1/1', mc: '{B}' });
  game({ bf: ['Terror'], bf1: ['Negro'] });
  assert.equal(run('cantBlockWhy(0,S.P[0].bf[0],1,S.P[1].bf[0])'), '');
});

test('Amenaza: un bloqueo con una sola criatura se retira; con dos vale', () => {
  game({ bf: ['Sombra'], bf1: ['Bicho', 'Muro'] });
  fight(100, [{ q: 1, b: 200, a: 100 }]);
  assert.equal(S('P[1].life'), 37, 'el bloqueo suelto es ilegal: pasa el daño');
  game({ bf: ['Sombra'], bf1: ['Bicho', 'Muro'] });
  fight(100, [{ q: 1, b: 200, a: 100 }, { q: 1, b: 201, a: 100 }]);
  assert.equal(S('P[1].life'), 40);
});

test('Primer golpe: mata al bloqueador antes de que devuelva el daño', () => {
  game({ bf: ['Pegaso'], bf1: ['Bicho'] });
  card('Aguila', 'Creature', 'Flying', { pt: '2/2' });
  game({ bf: ['Pegaso'], bf1: ['Aguila'] });
  fight(100, [{ q: 1, b: 200, a: 100 }]);
  assert.equal(S('P[1].bf.length'), 0, 'el bloqueador muere');
  assert.equal(S('P[0].bf.length'), 1, 'el atacante no recibe daño');
  assert.equal(run('S.P[0].bf[0].dmg||0'), 0);
});

test('Doble daño: golpea dos veces (también al jugador)', () => {
  game({ bf: ['Doble'] });
  fight(100, []);
  assert.equal(S('P[1].life'), 36);
  game({ bf: ['Doble'], bf1: ['Muro'] });
  fight(100, [{ q: 1, b: 200, a: 100 }]);
  assert.equal(S('P[1].bf.length'), 0, 'dos golpes de 2 matan al muro 0/4');
  assert.equal(S('P[1].life'), 40, 'bloqueada sin Arrollar: no pasa daño');
});

test('Arrollar con Toque mortal: 1 al bloqueador y el resto al jugador; un bloqueador muerto no libera el daño sin Arrollar', () => {
  game({ bf: ['Tanque'], bf1: ['Muro'] });
  fight(100, [{ q: 1, b: 200, a: 100 }]);
  assert.equal(S('P[1].bf.length'), 0);
  assert.equal(S('P[1].life'), 37);
  game({ bf: ['Bicho'], bf1: ['Muro'] });
  fight(100, [{ q: 1, b: 200, a: 100 }]);
  assert.equal(S('P[1].life'), 40, 'bloqueada sin Arrollar: no pasa daño');
});

test('Indestructible: sobrevive al daño letal, al toque mortal y a «Destroy», pero no a resistencia 0', () => {
  game({ bf: ['Tanque'], bf1: ['Piedra'] });
  fight(100, [{ q: 1, b: 200, a: 100 }]);
  assert.equal(S('P[1].bf.length'), 1, 'sigue en juego');
  game({ bf: ['Piedra', 'Bicho'], bf1: ['Piedra'] });
  run('doFx(0,"wipe creature",{})');
  assert.equal(S('P[0].bf.length'), 1);
  assert.equal(S('P[1].bf.length'), 1);
  assert.equal(S('P[0].bf[0].c'), 'Piedra');
  run('S.P[0].bf[0].ct={"-1/-1":2}');
  run('sba()');
  assert.equal(S('P[0].bf.length'), 0, '-1/-1 la mata aunque sea indestructible');
});

test('Antimaleficio: solo lo apuntas tú; Velo: nadie', () => {
  game({ bf: ['Elfo', 'Fantasma'], bf1: ['Elfo', 'Fantasma', 'Bicho'] });
  const l = (q, src) => run(`tgList(${q},'creature',${JSON.stringify(src || 'Rayo')}).filter(x=>x.t==='b').map(x=>x.id)`);
  assert.deepEqual(l(0).sort(), [100, 202]);
  assert.deepEqual(l(1).sort(), [100 + 100, 202].sort(), 'J1: su Elfo (Antimaleficio no afecta a su dueño) y el Bicho');
});

test('Protección: no puede ser objetivo, ni bloqueada, ni dañada por fuentes de ese color', () => {
  card('Rojo', 'Creature', '', { pt: '3/3', mc: '{2}{R}' });
  game({ bf: ['Paladin'], bf1: ['Rojo', 'Bicho'] });
  assert.ok(run('protFrom(0,S.P[0].bf[0],"Rayo")'));
  assert.ok(!run('protFrom(0,S.P[0].bf[0],"Muro")'));
  assert.ok(!run('tgList(1,"creature","Rayo").some(x=>x.id===100)'));
  assert.ok(run('tgList(1,"creature","Muro").some(x=>x.id===100)'));
  assert.match(run('cantBlockWhy(0,S.P[0].bf[0],1,S.P[1].bf[0])'), /Protección/);
  run('dmgTo(1,{t:"b",q:0,id:100},3,"Rayo")');
  assert.equal(S('P[0].bf.length'), 1, 'daño prevenido');
});

test('Resguardo {2}: apuntar al permanente suma {2} al coste', () => {
  game({ bf1: ['Guardian'] });
  assert.equal(run('wardTax(0,{t:"b",q:1,id:200}).mana'), '{2}');
  assert.equal(run('wardTax(1,{t:"b",q:1,id:200}).mana'), '', 'sobre tus propios permanentes no hay Resguardo');
});

test('hechizos de solo palabras clave se interpretan (hexproof/indestructible hasta fin de turno)', () => {
  const p = parse({ n: 'Trampa', t: 'Sorcery', o: 'Target creature you control gains hexproof and indestructible until end of turn.' });
  assert.deepEqual(norm(p.spell), ['pump +0 +0 mytarget hexproof,indestructible']);
  const h = parse({ n: 'Heroica', t: 'Instant', o: 'Permanents you control gain hexproof and indestructible until end of turn.' });
  assert.deepEqual(norm(h.spell), ['pump +0 +0 perm hexproof,indestructible']);
});

test('«Heroic Intervention» concede las habilidades a todos tus permanentes hasta el final del turno', () => {
  game({ bf: ['Bicho', 'Espada'], bf1: ['Rojo'] });
  run('doFx(0,"pump +0 +0 perm hexproof,indestructible",{})');
  assert.ok(has(0, 100, 'hexproof') && has(0, 100, 'indestructible') && has(0, 101, 'hexproof'));
  assert.ok(!has(1, 200, 'hexproof'));
  run('doFx(1,"destroy 1",{})');
  run('S.ph=6');
});
