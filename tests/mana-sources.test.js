/* Artefactos y tierras que dan maná al girar: Sol Ring, Lotus («three mana of any one color»), costes a cambio
   (vida, daño, sacrificio) y el maná elegido desde el minimenú (tap con colores). node --test tests/ */
const test = require('node:test'),
  assert = require('node:assert/strict');
const vm = require('vm');
const { loadModules, norm } = require('../tools/load-modules');
const ctx = loadModules(undefined, { render() {}, toast() {}, hidePop() {}, modal() {} });
const run = (c) => norm(vm.runInContext(c, ctx));
const card = (n, t, o) =>
  run(`CACHE[${JSON.stringify(n)}]=${JSON.stringify({ n, t, o: o || '', im: '' })}`);

card('Sol Ring', 'Artifact', '{T}: Add {C}{C}.');
card('Black Lotus', 'Artifact', '{T}, Sacrifice Black Lotus: Add three mana of any one color.');
card(
  'Jeweled Lotus',
  'Artifact',
  '{T}, Sacrifice Jeweled Lotus: Add three mana of any one color. Spend this mana only to cast your commander.'
);
card('Lotus Petal', 'Artifact', '{T}, Sacrifice Lotus Petal: Add one mana of any color.');
card('Gilded Lotus', 'Artifact', '{T}: Add three mana of any one color.');
card('Mana Confluence', 'Land', '{T}, Pay 1 life: Add one mana of any color.');
card(
  'City of Brass',
  'Land',
  'Whenever City of Brass becomes tapped, it deals 1 damage to you.\n{T}: Add one mana of any color.'
);
card('Ancient Tomb', 'Land', '{T}: Add {C}{C}. Ancient Tomb deals 2 damage to you.');
card('Treasure Token', 'Token Artifact — Treasure', '{T}, Sacrifice this artifact: Add one mana of any color.');
card('Combo Source', 'Artifact', '{T}: Add three mana in any combination of {R} and/or {G}.');
card('Mind Stone', 'Artifact', '{T}: Add {C}.\n{5}, {T}, Sacrifice Mind Stone: Draw a card.');
card('Mono Tower', 'Land', "{T}: Add one mana of any color in your commander's color identity.");
card('Cmd', 'Legendary Creature', '');
card('Mono', 'Legendary Creature', '');
run(`CACHE['Cmd'].ci=['W','U','B']; CACHE['Mono'].ci=['G']`);

const game = (names, o) => {
  run(
    `S={phase:'play',ph:3,ap:0,stack:[],log:[],over:false,N:1,man:false,P:[{n:'J',owner:'o0',life:${o && o.life != null ? o.life : 40},lib:[],hand:[],` +
      `bf:${JSON.stringify(names.map((c, i) => ({ id: i + 1, c, tap: false, tc: 1, x: 0, y: 0, ct: {} })))},gy:[],ex:[],` +
      `cns:[${JSON.stringify((o && o.cmd) || 'Cmd')}],cz:[],ct:{},cd:[{}],dead:false,mana:{W:0,U:0,B:0,R:0,G:0,C:0},tn:3}]};HUD=0;`
  );
};
const pool = () => run('S.P[0].mana');
const onBf = (n) => run(`S.P[0].bf.some(m=>m.c===${JSON.stringify(n)})`);
const life = () => run('S.P[0].life');

test('Sol Ring da {C}{C} al girarlo', () => {
  game(['Sol Ring']);
  run('tap(0,1)');
  assert.equal(pool().C, 2);
  assert.ok(onBf('Sol Ring'));
});

test('Black Lotus: «three mana of any one color» da 3 manas de un color y se sacrifica', () => {
  game(['Black Lotus']);
  assert.deepEqual(run("mOpts('Black Lotus',S.P[0],null)").length, 5);
  run("tap(0,1,'BBB',0)");
  assert.equal(pool().B, 3);
  assert.equal(onBf('Black Lotus'), false, 'se sacrifica por nombre de carta, no solo «this»');
});

test('Gilded Lotus da 3 manas de un color elegido y se queda en mesa (girado)', () => {
  game(['Gilded Lotus']);
  run("tap(0,1,'RRR',0)");
  assert.equal(pool().R, 3);
  assert.ok(onBf('Gilded Lotus'));
});

test('«any one color»: no se pueden mezclar colores (WUB es inválido)', () => {
  game(['Black Lotus']);
  run("tap(0,1,'WUB',0)");
  assert.deepEqual(Object.values(pool()), [0, 0, 0, 0, 0, 0]);
  assert.ok(onBf('Black Lotus'), 'una elección inválida no gasta la carta');
  assert.equal(run('S.P[0].bf[0].tap'), false);
});

test('el número de manas elegidos tiene que ser el de la carta', () => {
  game(['Black Lotus']);
  run("tap(0,1,'BB',0)");
  assert.equal(pool().B, 0);
  run("tap(0,1,'BBBB',0)");
  assert.equal(pool().B, 0);
});

test('«any combination of {R} and/or {G}»: cada maná se elige aparte, solo de esos colores', () => {
  game(['Combo Source']);
  const sg = run("mSegs('Combo Source',S.P[0],null)");
  assert.equal(sg[0].n, 3);
  assert.equal(sg[0].one, false);
  assert.deepEqual(sg[0].colors, ['R', 'G']);
  run("tap(0,1,'RGW',0)");
  assert.equal(pool().W, 0, 'W no está permitido');
  run("tap(0,1,'RGG',0)");
  assert.equal(pool().R, 1);
  assert.equal(pool().G, 2);
});

test('Lotus Petal: 1 maná de cualquier color y se sacrifica', () => {
  game(['Lotus Petal']);
  run("tap(0,1,'U',0)");
  assert.equal(pool().U, 1);
  assert.equal(onBf('Lotus Petal'), false);
});

test('Treasure: «Sacrifice this artifact» sigue funcionando', () => {
  game(['Treasure Token']);
  run("tap(0,1,'G',0)");
  assert.equal(pool().G, 1);
  assert.equal(onBf('Treasure Token'), false);
});

test('Mana Confluence: pagar 1 vida a cambio del maná, y se ve en el segmento', () => {
  game(['Mana Confluence']);
  assert.equal(run("mSegs('Mana Confluence',S.P[0],null)")[0].life, 1);
  run("tap(0,1,'W',0)");
  assert.equal(pool().W, 1);
  assert.equal(life(), 39);
});

test('Mana Confluence sin vida suficiente no se puede girar', () => {
  game(['Mana Confluence'], { life: 0 });
  run("tap(0,1,'W',0)");
  assert.equal(pool().W, 0);
  assert.equal(run('S.P[0].bf[0].tap'), false);
});

test('City of Brass: el daño al girarla está en el segmento y se aplica', () => {
  game(['City of Brass']);
  assert.equal(run("mSegs('City of Brass',S.P[0],null)")[0].dmg, 1);
  run("tap(0,1,'R',0)");
  assert.equal(pool().R, 1);
  assert.equal(life(), 39);
});

test('Ancient Tomb: {C}{C} y 2 de daño', () => {
  game(['Ancient Tomb']);
  run('tap(0,1)');
  assert.equal(pool().C, 2);
  assert.equal(life(), 38);
});

test('Jeweled Lotus: la restricción de gasto aparece como nota en el segmento', () => {
  game(['Jeweled Lotus']);
  const s = run("mSegs('Jeweled Lotus',S.P[0],null)")[0];
  assert.equal(s.kind, 'any');
  assert.equal(s.sac, true);
  assert.match(s.note, /only to cast your commander/);
});

test('mChoice: solo pregunta si hay varios colores posibles', () => {
  game(['Sol Ring', 'Black Lotus', 'Mono Tower', 'Mind Stone']);
  assert.equal(run("mChoice('Sol Ring',S.P[0],null)"), null);
  assert.equal(run("mChoice('Mind Stone',S.P[0],null)"), null);
  assert.ok(run("mChoice('Black Lotus',S.P[0],null)"));
  game(['Mono Tower'], { cmd: 'Cmd' });
  assert.ok(run("mChoice('Mono Tower',S.P[0],null)"), 'identidad WUB: hay que elegir');
  game(['Mono Tower'], { cmd: 'Mono' });
  assert.equal(run("mChoice('Mono Tower',S.P[0],null)"), null, 'identidad de un color: no hay nada que elegir');
});

test('Mind Stone: su habilidad de sacrificar y robar no hace que girarlo lo sacrifique', () => {
  game(['Mind Stone']);
  run('tap(0,1)');
  assert.equal(pool().C, 1);
  assert.ok(onBf('Mind Stone'));
});

test('autopago: los Lotus (que se sacrifican) se usan al final', () => {
  card('Island', 'Basic Land — Island', '({T}: Add {U}.)');
  game(['Black Lotus', 'Island', 'Island']);
  run("autoPayMc(0,'{1}{U}',0)");
  assert.ok(onBf('Black Lotus'), 'con dos Island no hace falta gastar el Lotus');
  game(['Black Lotus', 'Island']);
  run("autoPayMc(0,'{1}{U}',0)");
  assert.equal(onBf('Black Lotus'), false, 'si hace falta, se usa');
});

test('una carta girada queda bloqueada: girar otra vez no la endereza ni devuelve el maná', () => {
  game(['Gilded Lotus']);
  run("tap(0,1,'GGG',0)");
  assert.equal(pool().G, 3);
  run('tap(0,1)');
  assert.equal(pool().G, 3, 'el maná se queda');
  assert.equal(run('S.P[0].bf[0].tap'), true, 'sigue girada');
});

test('«Enderezar todo» no funciona fuera del modo manual', () => {
  game(['Gilded Lotus']);
  run("tap(0,1,'GGG',0)");
  run('untapAll(0)');
  assert.equal(run('S.P[0].bf[0].tap'), true);
});

test('modo manual: girar y enderezar a mano sigue permitido', () => {
  game(['Gilded Lotus']);
  run('S.man=true;tap(0,1)');
  assert.equal(run('S.P[0].bf[0].tap'), true);
  run('tap(0,1)');
  assert.equal(run('S.P[0].bf[0].tap'), false);
  run('S.P[0].bf[0].tap=true;untapAll(0)');
  assert.equal(run('S.P[0].bf[0].tap'), false);
});

test('un efecto de carta sí endereza una permanente girada', () => {
  game(['Gilded Lotus']);
  run("tap(0,1,'GGG',0)");
  run('untapM(S.P[0].bf[0])');
  assert.equal(run('S.P[0].bf[0].tap'), false);
});

/* ---------- cantidad variable y condiciones ---------- */
card('Cradle', 'Land', '{T}: Add {G} for each creature you control.');
card('Bosque', 'Basic Land — Forest', '{T}: Add {G}.');
card('Oso', 'Creature — Bear', '');
card('Cenote', 'Land', '{T}: Add X mana of any one color, where X is the number of lands you control.');
card('Coffers', 'Land', '{T}: Add one mana of any color for each Forest you control.');
card('Mox Opal', 'Legendary Artifact', 'Metalcraft — {T}: Add one mana of any color. Activate only if you control three or more artifacts.');
card('Joya', 'Artifact', '{T}: Add {C}.');

test('«Add {G} for each creature you control» da tantos manas como criaturas', () => {
  game(['Cradle', 'Oso', 'Oso', 'Oso']);
  run('tap(0,1)');
  assert.equal(pool().G, 3);
  game(['Cradle']);
  assert.equal(run("mOpts('Cradle',S.P[0],S.P[0].bf[0])"), null, 'sin criaturas no hay maná');
});

test('«X mana of any one color, where X is the number of lands you control»: elige un color y X sale del tablero', () => {
  game(['Cenote', 'Bosque', 'Bosque']);
  const sg = run("mSegs('Cenote',S.P[0],S.P[0].bf[0])");
  assert.equal(sg.length, 1);
  assert.equal(sg[0].n, 3);
  assert.equal(sg[0].one, true);
  run("tap(0,1,'UUU',0)");
  assert.equal(pool().U, 3);
});

test('«one mana of any color for each Forest»: n manas, cada uno de su color', () => {
  game(['Coffers', 'Bosque', 'Bosque']);
  const sg = run("mSegs('Coffers',S.P[0],S.P[0].bf[0])");
  assert.equal(sg[0].n, 2);
  assert.equal(sg[0].one, false);
  run("tap(0,1,'WB',0)");
  assert.equal(pool().W + pool().B, 2);
});

test('Metalcraft: «Activate only if you control three or more artifacts»', () => {
  game(['Mox Opal', 'Joya']);
  assert.equal(run("mChoice('Mox Opal',S.P[0],S.P[0].bf[0])"), null, 'con 2 artefactos no produce');
  game(['Mox Opal', 'Joya', 'Joya']);
  assert.equal(run("mChoice('Mox Opal',S.P[0],S.P[0].bf[0])").length, 1);
});
