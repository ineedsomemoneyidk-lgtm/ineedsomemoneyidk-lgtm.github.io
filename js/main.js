/* main.js — Arranque y navegación entre pantallas. */

/* ===== UI BASE ===== */
const SCR = ['home', 'create', 'join', 'room', 'decks', 'builder', 'find'];

const BK = { builder: 'decks' };

let cur = 'home';

function go(s) {
  if (cur === 'room' && s !== 'room' && NET.role !== 'none' && !S) leaveRoom();
  cur = s;
  SCR.forEach((x) => $(x).classList.toggle('hide', x !== s));
  $('back').classList.toggle('hide', s === 'home');
  $('homeb').classList.toggle('hide', s === 'home');
  $('app').classList.remove('hide');
  $('game').classList.add('hide');
  if (s === 'home')
    $('cnt').textContent =
      decks.length + (decks.length === 1 ? ' mazo' : ' mazos') + ' · guardados en la nube';
  if (s === 'decks') renderDecks();
  window.scrollTo(0, 0);
}

function goBack() {
  go(BK[cur] || 'home');
}

/* ===== INICIO ===== */
document.querySelectorAll('.bgsel').forEach((s) => {
  s.innerHTML = BGS.map((b) => '<option value="' + b[0] + '">' + b[1] + '</option>').join('');
});

$('bty').innerHTML = [
  ['creature', 'Criatura'],
  ['instant', 'Instantáneo'],
  ['sorcery', 'Conjuro'],
  ['artifact', 'Artefacto'],
  ['enchantment', 'Encantamiento'],
  ['planeswalker', 'Planeswalker'],
  ['land', 'Tierra'],
]
  .map(
    (x) =>
      '<button class="chp" data-v="' +
      x[0] +
      '" onclick="this.classList.toggle(\'on\');bsearch()">' +
      x[1] +
      '</button>'
  )
  .join('');

setBg(BG);

$('pn').value = prof;

$('pn').onchange = function () {
  prof = this.value.trim() || 'Jugador';
  LS.s('edh_prof', prof);
};

a11yApply();
loadDb();
/* Si la página la sirve server/ hay un WebSocket disponible; también con ?ws=ws://host:8080 */
{
  const q = new URLSearchParams(location.search).get('ws') || LS.g('edh_ws', '');
  if (q) netConnect(q);
  else if (/^https?:$/.test(location.protocol))
    fetch('ws-info')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j && j.ws)
          netConnect((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
      })
      .catch(() => {});
}
setRP(4);

go('home');
