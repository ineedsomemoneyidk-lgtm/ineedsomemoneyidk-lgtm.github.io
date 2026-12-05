/* Mecánicas añadidas en 0.8.9.7: «can't be countered», Crew, Station, sin máximo de mano y palabras clave
   (Marchitar, Destreza, Exaltado, Grito de guerra, Melé, Bushido, Flanquear, Imperecedero, Persistir, Más allá de la muerte). */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');
const ctx = loadModules(undefined, { render() {}, toast() {}, hidePop() {}, modal() {} });
const run = (c) => norm(vm.runInContext(c, ctx));
const S = (e) => run('S.' + e);

function card(n, t, o, extra) {
  run(`CACHE[${JSON.stringify(n)}]=${JSON.stringify(Object.assign({ n, t, o, im: '', cost: 0, mc: '' }, extra || {}))};PAR={};FXDB={}`);
}
function game({ bf = [], bf1 = [], hand = [], ph = 3 } = {}) {
  run(
    `S={phase:'play',ph:${ph},ap:0,stack:[],log:[],over:false,N:2,target:1,auto:true,man:false,sbx:false,turn:3,` +
      `P:[0,1].map(i=>({n:'J'+i,owner:'o'+i,life:40,lib:Array(10).fill('Isla'),hand:[],bf:[],gy:[],ex:[],cns:[],cz:[],ct:{},` +
      `cd:[{},{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:3}))};CID='o0';HUD=0;NET={role:'host',code:'T',room:null};`
  );
  const mk = (arr, base) => arr.map((c, i) => ({ id: base + i, c, tap: false, tc: 1, t: 0, x: 0, y: 0 }));
  run(`S.P[0].bf=${JSON.stringify(mk(bf, 100))};S.P[1].bf=${JSON.stringify(mk(bf1, 200))};S.P[0].hand=${JSON.stringify(hand)}`);
}

card('Isla', 'Basic Land — Island', '{T}: Add {U}.');
card('Oso', 'Creature — Bear', '', { pt: '2/2', mc: '{1}{G}' });
card('Gigante', 'Creature — Giant', '', { pt: '5/5', mc: '{4}{R}' });
card('Muro', 'Creature — Wall', 'Defender', { pt: '0/4', mc: '{1}{W}' });
card('Torre', 'Land', 'You have no maximum hand size.\n{T}: Add {C}.');
card('Anula', 'Instant', 'Counter target spell.', { mc: '{U}{U}' });
card('Terca', 'Instant', "This spell can't be countered.\nDestroy target creature.", { mc: '{1}{R}' });
card('Hechizo', 'Sorcery', 'Draw a card.', { mc: '{1}' });
card('Veil', 'Enchantment', "Spells you control can't be countered.", { mc: '{1}{G}' });
card('Camion', 'Artifact — Vehicle', 'Crew 3 (Tap any number of creatures you control with total power 3 or more: This Vehicle becomes an artifact creature until end of turn.)', { pt: '4/4', mc: '{3}' });
card('Nave', 'Artifact — Spacecraft', 'Station (Tap another untapped creature you control: Put charge counters equal to its power on this Spacecraft. Station only as a sorcery.)\nSTATION 3+\nFlying\n4/5\nSTATION 8+\nFirst strike\n6/7', { mc: '{4}' });
card('Pro', 'Creature — Monk', 'Prowess (Whenever you cast a noncreature spell, this creature gets +1/+1 until end of turn.)', { pt: '1/1', mc: '{R}' });
card('Exal', 'Creature — Human', 'Exalted', { pt: '1/1', mc: '{W}' });
card('Grito', 'Creature — Goblin', 'Battle cry', { pt: '2/1', mc: '{1}{R}' });
card('Mele', 'Creature — Human', 'Melee', { pt: '2/2', mc: '{1}{R}' });
card('Samurai', 'Creature — Samurai', 'Bushido 2', { pt: '2/2', mc: '{1}{W}' });
card('Flanq', 'Creature — Knight', 'Flanking', { pt: '2/2', mc: '{1}{W}' });
card('Marchito', 'Creature — Elf', 'Wither', { pt: '3/3', mc: '{2}{G}' });
card('Inmortal', 'Creature — Zombie', 'Undying', { pt: '2/2', mc: '{2}{B}' });
card('Terco', 'Creature — Zombie', 'Persist', { pt: '3/3', mc: '{3}{B}' });
card('Fantasma', 'Creature — Spirit', 'Flying\nAfterlife 2', { pt: '1/1', mc: '{1}{W}' });

const has = (q, id, k) => run(`hasKw(${q},S.P[${q}].bf.find(m=>m.id===${id}),${JSON.stringify(k)})`);
const bf = (q, id) => run(`S.P[${q}].bf.find(m=>m.id===${id})`);

/* ---- «can't be countered» ---- */
test('un hechizo con «can\'t be countered» no se anula; uno normal sí', () => {
  game();
  run("S.stack=[{k:'spell',q:1,c:'Terca'}]; doFx(0,'counter 1',{})");
  assert.equal(S('stack.length'), 1, 'Terca sigue en la pila');
  assert.match(S('log').map((x) => x.m || x).join('|'), /no puede ser anulado/);
  run("S.stack=[{k:'spell',q:1,c:'Hechizo'}]; doFx(0,'counter 1',{})");
  assert.equal(S('stack.length'), 0, 'el normal sí se anula');
  assert.deepEqual(S('P[1].gy'), ['Hechizo']);
});

test('«Spells you control can\'t be countered» protege los hechizos de su controlador', () => {
  game({ bf1: ['Veil'] });
  run("S.stack=[{k:'spell',q:1,c:'Hechizo'}]; doFx(0,'counter 1',{})");
  assert.equal(S('stack.length'), 1);
  run("S.stack=[{k:'spell',q:0,c:'Hechizo'}]; doFx(1,'counter 1',{})");
  assert.equal(S('stack.length'), 0, 'los del otro jugador no están protegidos');
});

/* ---- máximo de mano ---- */
test('«You have no maximum hand size» evita el descarte de fin de turno', () => {
  const nine = Array(9).fill('Isla');
  game({ hand: nine, ph: 6 });
  run('nextPhase()');
  assert.ok(S('dc'), 'sin efecto: debe descartar');
  game({ hand: nine, bf: ['Torre'], ph: 6 });
  run('nextPhase()');
  assert.ok(!S('dc'), 'con Torre no descarta');
  assert.equal(S('P[0].hand.length'), 9);
});

/* ---- Crew ---- */
test('Crew: el parser lee la habilidad y tripular gira criaturas y crea una criatura artefacto hasta fin de turno', () => {
  game({ bf: ['Camion', 'Oso', 'Gigante'] });
  assert.equal(run("info('Camion').ab[0].k"), 'crew');
  assert.equal(run("info('Camion').ab[0].n"), 3);
  assert.equal(run('isCr(S.P[0].bf[0])'), false);
  run('useAb(0,100,0,null,false,null)');
  assert.equal(run('isCr(S.P[0].bf[0])'), true);
  assert.ok(bf(0, 102).tap, 'se giró la criatura de fuerza 5 (la única que alcanza)');
  assert.ok(!bf(0, 101).tap);
  /* fin de turno: deja de ser criatura */
  run('S.ph=6;S.P[0].hand=[];nextPhase()');
  assert.equal(run('isCr(S.P[0].bf[0])'), false);
});

test('Crew: si la fuerza no alcanza, no se tripula; se pueden sumar varias criaturas', () => {
  game({ bf: ['Camion', 'Oso'] });
  run('useAb(0,100,0,null,false,null)');
  assert.equal(run('isCr(S.P[0].bf[0])'), false);
  assert.ok(!bf(0, 101).tap);
  game({ bf: ['Camion', 'Oso', 'Oso'] });
  run('useAb(0,100,0,null,false,[101,102])');
  assert.equal(run('isCr(S.P[0].bf[0])'), true, '2 + 2 ≥ 3');
  assert.ok(bf(0, 101).tap && bf(0, 102).tap);
});

test('Crew: un Vehículo tripulado puede atacar (y uno sin tripular no)', () => {
  game({ bf: ['Camion', 'Gigante'], ph: 4 });
  run('S.P[0].bf.forEach(m=>m.tc=1);S.P[0].tn=3');
  run('attack(0,100)');
  assert.ok(!S('cb'), 'sin tripular no ataca');
  run('useAb(0,100,0,null,false,null)');
  run('attack(0,100)');
  assert.equal(S('cb.atk.length'), 1);
});

/* ---- Station ---- */
test('Station: carga contadores con la fuerza de la criatura girada y activa los tramos', () => {
  game({ bf: ['Nave', 'Gigante'] });
  assert.equal(run("info('Nave').ab[0].k"), 'station');
  assert.equal(run('isCr(S.P[0].bf[0])'), false);
  assert.equal(has(0, 100, 'flying'), false);
  run('useAb(0,100,0,101,false,null)');
  assert.equal(S('P[0].bf[0].ct.chg'), 5);
  assert.ok(bf(0, 101).tap);
  assert.equal(run('isCr(S.P[0].bf[0])'), true, '5 ≥ 3: es criatura');
  assert.equal(has(0, 100, 'flying'), true);
  assert.equal(has(0, 100, 'first strike'), false, 'aún no llega a 8');
  assert.equal(run('pwr(0,S.P[0].bf[0])'), 4);
  assert.equal(run('tough(0,S.P[0].bf[0])'), 5);
  run('S.P[0].bf[0].ct.chg=8');
  assert.equal(has(0, 100, 'first strike'), true);
  assert.equal(run('pwr(0,S.P[0].bf[0])'), 6);
});

test('Station: solo como un conjuro y necesita otra criatura enderezada', () => {
  game({ bf: ['Nave', 'Gigante'], ph: 4 });
  run('useAb(0,100,0,101,false,null)');
  assert.ok(!S('P[0].bf[0].ct') || !S('P[0].bf[0].ct.chg'));
  game({ bf: ['Nave'] });
  run('useAb(0,100,0,null,false,null)');
  assert.ok(!S('P[0].bf[0].ct') || !S('P[0].bf[0].ct.chg'));
});

/* ---- palabras clave ---- */
test('las palabras clave nuevas se reconocen (también con número)', () => {
  game({ bf: ['Marchito', 'Samurai', 'Fantasma', 'Exal'] });
  assert.ok(has(0, 100, 'wither') && has(0, 101, 'bushido') && has(0, 102, 'afterlife') && has(0, 102, 'flying'));
  assert.equal(run('kwN(S.P[0].bf[1],"bushido")'), 2);
  assert.ok(has(0, 103, 'exalted'));
});

test('Marchitar: el daño a criaturas son contadores −1/−1', () => {
  game({ bf: ['Marchito'], bf1: ['Gigante'] });
  run(`S.cb={atk:[{q:0,id:100,def:1}],blk:[{q:1,b:200,a:100}]};resolveCombat()`);
  assert.equal(S('P[1].bf[0].ct["-1/-1"]'), 3);
  assert.ok(!S('P[1].bf[0].dmg'));
});

test('Destreza: +1/+1 al lanzar un hechizo que no es criatura', () => {
  game({ bf: ['Pro'] });
  assert.equal(run("info('Pro').tr.length"), 1);
  run("emit({type:'cast',p:0,c:'Hechizo'}); run();");
  assert.equal(run('pwr(0,S.P[0].bf[0])'), 2);
  run("emit({type:'cast',p:0,c:'Oso'}); run();");
  assert.equal(run('pwr(0,S.P[0].bf[0])'), 2, 'una criatura no la activa');
});

test('Exaltado: solo si ataca una sola criatura; el bono dura hasta el final del turno', () => {
  game({ bf: ['Exal', 'Oso'] });
  run('S.cb={atk:[{q:0,id:101,def:1}],blk:[]}');
  assert.equal(run('pwr(0,S.P[0].bf[1])'), 3);
  run('S.cb={atk:[{q:0,id:101,def:1},{q:0,id:100,def:1}],blk:[]}');
  assert.equal(run('pwr(0,S.P[0].bf[1])'), 2);
  run('S.cb={atk:[{q:0,id:101,def:1}],blk:[]};resolveCombat()');
  assert.equal(run('pwr(0,S.P[0].bf[1])'), 3, 'se fijó en tb');
});

test('Grito de guerra: +1/+0 a los demás atacantes', () => {
  game({ bf: ['Grito', 'Oso'] });
  run('S.cb={atk:[{q:0,id:100,def:1},{q:0,id:101,def:1}],blk:[]}');
  assert.equal(run('pwr(0,S.P[0].bf[1])'), 3);
  assert.equal(run('pwr(0,S.P[0].bf[0])'), 2, 'no se bonifica a sí misma');
});

test('Melé: +1/+1 por oponente atacado', () => {
  game({ bf: ['Mele'] });
  run('S.cb={atk:[{q:0,id:100,def:1}],blk:[]}');
  assert.equal(run('pwr(0,S.P[0].bf[0])'), 3);
  assert.equal(run('tough(0,S.P[0].bf[0])'), 3);
});

test('Bushido: +N/+N al bloquear o ser bloqueado (y sobrevive con el daño marcado)', () => {
  game({ bf: ['Samurai'], bf1: ['Gigante'] });
  run('S.cb={atk:[{q:0,id:100,def:1}],blk:[{q:1,b:200,a:100}]}');
  assert.equal(run('pwr(0,S.P[0].bf[0])'), 4);
  assert.equal(run('tough(0,S.P[0].bf[0])'), 4);
  game({ bf: ['Oso'], bf1: ['Samurai'] });
  run('S.cb={atk:[{q:0,id:100,def:1}],blk:[{q:1,b:200,a:100}]};resolveCombat()');
  assert.equal(run('S.P[1].bf.length'), 1, 'el Samurai 4/4 sobrevive a 2 de daño');
  assert.equal(run('S.P[0].bf.length'), 0, 'el Oso 2/2 recibe 4 de un Samurai 4/4 y muere');
});

test('Flanquear: el bloqueador sin Flanquear recibe −1/−1', () => {
  game({ bf: ['Flanq'], bf1: ['Oso'] });
  run('S.cb={atk:[{q:0,id:100,def:1}],blk:[{q:1,b:200,a:100}]}');
  assert.equal(run('pwr(1,S.P[1].bf[0])'), 1);
  assert.equal(run('tough(1,S.P[1].bf[0])'), 1);
});

test('Imperecedero y Persistir: vuelven una vez con un contador; no si ya lo tenían', () => {
  game({ bf: ['Inmortal', 'Terco'] });
  run("leaveBf(0,100,'gy')");
  assert.equal(run("S.P[0].bf.some(m=>m.c==='Inmortal')"), true);
  assert.equal(run("S.P[0].bf.find(m=>m.c==='Inmortal').ct['+1/+1']"), 1);
  run("leaveBf(0,S.P[0].bf.find(m=>m.c==='Inmortal').id,'gy')");
  assert.equal(run("S.P[0].bf.some(m=>m.c==='Inmortal')"), false, 'ya tenía +1/+1');
  assert.deepEqual(S('P[0].gy'), ['Inmortal']);
  run("leaveBf(0,S.P[0].bf.find(m=>m.c==='Terco').id,'gy')");
  assert.equal(run("S.P[0].bf.find(m=>m.c==='Terco').ct['-1/-1']"), 1);
  run("leaveBf(0,S.P[0].bf.find(m=>m.c==='Terco').id,'gy')");
  assert.equal(run("S.P[0].bf.some(m=>m.c==='Terco')"), false);
});

test('Más allá de la muerte: crea N espíritus 1/1 con Volar', () => {
  game({ bf: ['Fantasma'] });
  run("leaveBf(0,100,'gy')");
  const sp = run("S.P[0].bf.filter(m=>m.c==='Spirit Token (Flying)')");
  assert.equal(sp.length, 2);
  assert.ok(run("hasKw(0,S.P[0].bf[0],'flying')"));
  assert.equal(run("CACHE['Spirit Token (Flying)'].o"), 'Flying', 'la ficha lleva su propio texto');
  assert.ok(!run("CACHE['Spirit Token']"), 'no se toca la ficha «Spirit» genérica');
});

test('Crew y Station usan la pila: el coste se paga al activar y el efecto llega al resolverse', () => {
  game({ bf: ['Camion', 'Gigante'] });
  run('S.auto=false');
  run('useAb(0,100,0,null,false,null)');
  assert.ok(bf(0, 101).tap, 'coste pagado');
  assert.equal(S('stack.length'), 1);
  assert.equal(run('isCr(S.P[0].bf[0])'), false, 'aún no es criatura');
  run('S.auto=true;S.pr=null;run()');
  assert.equal(run('isCr(S.P[0].bf[0])'), true);
  game({ bf: ['Nave', 'Gigante'] });
  run('S.auto=false');
  run('useAb(0,100,0,101,false,null)');
  assert.equal(S('stack.length'), 1);
  assert.ok(!S('P[0].bf[0].ct') || !S('P[0].bf[0].ct.chg'));
  run('S.auto=true;S.pr=null;run()');
  assert.equal(S('P[0].bf[0].ct.chg'), 5);
});

test('Station: los disparadores y habilidades de un tramo solo valen al alcanzarlo', () => {
  card('NaveT', 'Artifact — Spacecraft', 'Station (Tap another untapped creature you control: Put charge counters equal to its power on this Spacecraft. Station only as a sorcery.)\nSTATION 4+\nWhenever ~ attacks, draw a card.\n{1}: Draw a card.\n3/3', { mc: '{4}' });
  assert.equal(run("info('NaveT').tr[0].st"), 4);
  assert.equal(run("info('NaveT').ab.find(a=>a.k==='act').st"), 4);
  game({ bf: ['NaveT'] });
  run("emit({type:'attack',p:0,c:'NaveT',id:100})");
  assert.equal(S('stack.length'), 0, '0 contadores: no dispara');
  run('S.P[0].bf[0].ct={chg:4}');
  run("emit({type:'attack',p:0,c:'NaveT',id:100})");
  assert.equal(S('stack.length'), 1, '4 contadores: dispara');
});

/* ---- correcciones de esta revisión ---- */
test('«it gets +1/+1» da el bono a la carta del evento y «~ gets» a la fuente del disparador', () => {
  card('Heraldo', 'Creature — Human', 'Whenever another creature enters the battlefield under your control, it gets +1/+1 until end of turn.', { pt: '1/1' });
  card('Avaro', 'Creature — Human', 'Whenever another creature enters the battlefield under your control, ~ gets +1/+1 until end of turn.', { pt: '1/1' });
  game({ bf: ['Heraldo', 'Oso'] });
  run("emit({type:'etb',p:0,c:'Oso',id:101}); run();");
  assert.equal(S('P[0].bf[0].tb'), undefined, 'el Heraldo no se bonifica');
  assert.deepEqual(S('P[0].bf[1].tb'), [1, 1], 'la criatura que entra sí');
  game({ bf: ['Avaro', 'Oso'] });
  run("emit({type:'etb',p:0,c:'Oso',id:101}); run();");
  assert.deepEqual(S('P[0].bf[0].tb'), [1, 1], 'la fuente sí');
  assert.equal(S('P[0].bf[1].tb'), undefined);
});

test('un Vehículo tripulado que muere cuenta como criatura que muere (y uno sin tripular no)', () => {
  card('Carronero', 'Creature — Bird', 'Whenever a creature dies, you gain 1 life.', { pt: '1/1' });
  game({ bf: ['Camion', 'Carronero'] });
  run('S.P[0].bf[0].crw=3');
  run("leaveBf(0,100,'gy'); run();");
  assert.equal(S('P[0].life'), 41);
  game({ bf: ['Camion', 'Carronero'] });
  run("leaveBf(0,100,'gy'); run();");
  assert.equal(S('P[0].life'), 40);
});

test('Marchitar también funciona cuando la criatura con Marchitar bloquea', () => {
  game({ bf: ['Gigante'], bf1: ['Marchito'] });
  run(`S.cb={atk:[{q:0,id:100,def:1}],blk:[{q:1,b:200,a:100}]};resolveCombat()`);
  assert.equal(S('P[0].bf[0].ct["-1/-1"]'), 3);
});
