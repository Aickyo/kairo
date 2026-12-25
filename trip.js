// La recherche de trajet : départ, arrivée, heure, puis une petite carte et les étapes.
// Mêmes service et clé que les horaires du RER (Île-de-France Mobilités).
import * as L from './logic.js';
import { app, $, esc, plural, toast, ICON } from './store.js';
import { ask, clock, hasKey, alerts } from './train.js';
import { showMap } from './map.js';

const STORE = 'kairo:trajets', STATION = { id: 'stop_area:IDFM:68916', name: 'Villeparisis - Mitry-le-Neuf' };
const trip = { from: STATION, chosen: false, // chosen : le départ a été choisi, pas deviné
  to: null, when: 'now', at: '', list: null, pick: 0, why: '', busy: false, read: 0 };
let side = '', found = [], timer = 0, turn = 0, recent = [], spots = {}, naming = '', quiet = false; // side : le champ en cours de saisie ; turn : seule la dernière demande compte
// Gardés sur l'appareil seulement : les dernières destinations, la maison et le travail. naming : celui qu'on est en train de choisir.
try { const kept = JSON.parse(localStorage.getItem(STORE)); recent = (Array.isArray(kept) ? kept : kept?.recent) ?? []; spots = kept?.spots ?? {}; } catch { /* rien en mémoire */ }
const keep = () => { try { localStorage.setItem(STORE, JSON.stringify({ recent, spots })); } catch { /* stockage plein */ } };
export const SPOTS = { home: ['Maison', 'home'], work: ['Travail', 'work'] };
export const spotAt = id => spots[id]?.at ?? '';
const short = p => p.name.replace(/ \([^()]*\)$/, '');

const SWAP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 19V5M4.500 8.500 8 5l3.500 3.500M16 5v14M12.500 15.500 16 19l3.500-3.500"/></svg>';
const WALK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="13" cy="4.500" r="1.600"/><path d="M12.500 8.500 10 14l3.500 2.500L14.500 21M10 14l-1 3.500L6.500 21M12.500 8.500 9 10l-1.500 3M12.500 8.500l2 3 3 1"/></svg>';
const long = min => (min < 60 ? `${min} min` : L.duration(min));
const field = (id, label, value) => `<input id="trip-${id}" value="${esc(value)}" placeholder="${label}" aria-label="${label}" maxlength="120" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search">`;

export function tripView(sheetHead) {
  if (naming) return nameView(sheetHead);
  const chip = (id, label) => `<button type="button" data-act="trip-when" data-when="${id}" aria-pressed="${trip.when === id}">${label}</button>`;
  return `<div class="sheet-body" id="trip">${sheetHead('Trajet')}
    <div class="trip-spots">${Object.entries(SPOTS).map(([id, [label, icon]]) => `<button type="button" data-act="trip-go" data-key="${id}">${ICON[icon]}<span><b>${label}</b><small>${spots[id] ? esc(spots[id].at) : 'Ajouter'}</small></span></button>`).join('')}</div>
    <div class="trip-ends"><div>${field('from', 'Départ', trip.from?.name)}${field('to', 'Où vas-tu ?', trip.to?.name)}</div><button type="button" class="round" data-act="trip-swap" aria-label="Inverser départ et arrivée">${SWAP}</button></div>
    <div class="chips trip-when">${chip('now', 'Maintenant')}${chip('departure', 'Partir à')}${chip('arrival', 'Arriver à')}</div>
    ${trip.when === 'now' ? '' : `<input type="datetime-local" id="trip-at" value="${trip.at}" aria-label="${trip.when === 'arrival' ? 'Arriver à' : 'Partir à'}">`}
    <div id="trip-out" aria-live="polite">${out()}</div>
    <button type="button" class="quiet wide" data-act="trains">${alerts().length ? 'RER B : trafic perturbé' : 'Prochains RER à Villeparisis'}</button></div>`;
}

function nameView(sheetHead) {
  return `<div class="sheet-body" id="trip">${sheetHead(SPOTS[naming][0])}
    <div class="trip-one">${field('spot', 'Adresse, gare ou arrêt', '')}</div>
    <div id="trip-out" aria-live="polite">${out()}</div>
    ${spots[naming] ? '<div class="chips"><button type="button" class="danger" data-act="trip-forget">Retirer cette adresse</button></div>' : ''}
    <p class="hint">Cette adresse reste sur cet appareil. Elle n'est envoyée qu'à Île-de-France Mobilités, pour chercher tes trajets.</p></div>`;
}

/* ---------- Choisir un lieu ---------- */

function choices() {
  const typed = $(`#trip-${side}`)?.value.trim() ?? '', fixed = [{ here: true, name: 'Ma position' }, ...(side === 'from' || trip.from?.id !== STATION.id ? [STATION] : []), ...recent.filter(p => p.id !== STATION.id)];
  const other = side === 'spot' ? '' : trip[side === 'from' ? 'to' : 'from']?.id;
  return (typed.length > 1 && typed !== trip[side]?.name ? found : fixed).filter(p => p.here || p.id !== other);
}
function placesList() {
  const list = choices();
  return `<div class="set-box places">${list.map((p, i) => { const [, name, town] = /^(.*?)(?: \(([^()]+)\))?$/.exec(p.name); return `<button type="button" class="set-row" data-act="trip-pick" data-i="${i}">${ICON.pin}<span>${esc(name)}${town ? `<small>${esc(town)}</small>` : ''}</span></button>`; }).join('')}</div>${list.length ? '' : `<p class="hint">${trip.why === 'places' ? 'Recherche impossible pour le moment.' : 'Cherche une gare, un arrêt ou une adresse.'}</p>`}`;
}
const FIELDS = { 'trip-from': 'from', 'trip-to': 'to', 'trip-spot': 'spot' };
function type(which) {
  side = which;
  found = [];
  draw();
}
document.addEventListener('focusin', e => { if (FIELDS[e.target.id]) { e.target.select(); type(FIELDS[e.target.id]); } });
document.addEventListener('input', e => {
  if (!FIELDS[e.target.id]) return;
  side = FIELDS[e.target.id];
  clearTimeout(timer);
  const q = e.target.value.trim(), mine = ++turn;
  if (q.length < 2) { found = []; return draw(); }
  timer = setTimeout(async () => {
    const query = new URLSearchParams({ q, count: 8 });
    for (const type of ['stop_area', 'address', 'poi']) query.append('type[]', type);
    let list = [];
    trip.why = '';
    try { list = L.readPlaces(await ask(`v2/navitia/places?${query}`)); } catch (error) { trip.why = error.why === 'net' ? 'places' : error.why; }
    if (mine !== turn) return;
    found = list;
    if (['key', 'limit'].includes(trip.why)) side = '';
    draw();
  }, 300);
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === `trip-${side}` && found.length) { e.preventDefault(); $('#trip-out [data-act=trip-pick]')?.click(); } });
document.addEventListener('change', e => { if (e.target.id === 'trip-at' && e.target.value) { trip.at = e.target.value; search(); } });

async function choose(place, reopen) {
  const which = side;
  if (!which || !place) return;
  if (place.here) {
    toast('Recherche de ta position…');
    try {
      const { coords } = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, { timeout: 10000, maximumAge: 60000 }));
      place = { id: `${coords.longitude.toFixed(4)};${coords.latitude.toFixed(4)}`, name: 'Ma position' };
    } catch { return toast('Position introuvable. Autorise-la, ou écris une adresse.'); }
  } else if (which === 'spot') { /* rangée plus bas */ } else if (place.id !== STATION.id) {
    recent = [place, ...recent.filter(p => p.id !== place.id)].slice(0, 5);
    keep();
  }
  if (which === 'spot') {
    if (!naming) return; // refermé pendant la recherche de la position
    const id = naming, name = SPOTS[id][0];
    spots[id] = { id: place.id, name, at: place.here || place.name === 'Ma position' ? 'Position enregistrée' : place.name };
    naming = '';
    keep();
    toast(`${name} enregistré${id === 'home' ? 'e' : ''}`);
    return quiet ? leave() : go(id, reopen);
  }
  trip[which] = place;
  if (which === 'from') trip.chosen = true;
  side = '';
  turn++;
  const input = $(`#trip-${which}`);
  if (input) { input.value = place.name; input.blur(); }
  if (!trip[which === 'from' ? 'to' : 'from']) { const other = which === 'from' ? 'to' : 'from'; $(`#trip-${other}`)?.focus(); return type(other); }
  search();
}

// Un appui sur Maison ou Travail remplit le trajet : l'autre lieu sert de départ, sauf si tu en as choisi un.
function go(id, reopen) {
  const place = spots[id], other = spots[id === 'home' ? 'work' : 'home'];
  if (!place) { naming = id; quiet = false; side = ''; reopen(); $('#trip-spot').focus(); return type('spot'); }
  if (side === 'from' && trip.to?.id !== place.id) Object.assign(trip, { from: place, chosen: true });
  else {
    trip.to = place;
    if (!trip.chosen || !trip.from || trip.from.id === place.id) Object.assign(trip, { from: other ?? (trip.from?.id === place.id ? STATION : trip.from ?? STATION), chosen: false });
  }
  side = '';
  reopen();
  if (trip.to) return search();
  $('#trip-to').focus();
  type('to');
}
// Depuis les réglages : on enregistre et on y revient, sans chercher de trajet.
function leave() { $('#sheet').close(); app.render(); }
export function nameSpot(id, reopen) { naming = id; quiet = true; side = ''; reopen(); $('#trip-spot').focus(); type('spot'); }

/* ---------- Chercher ---------- */

async function search() {
  side = '';
  if (!trip.from || !trip.to) return draw();
  const mine = ++turn, later = trip.when !== 'now' && trip.at, now = new Date();
  Object.assign(trip, { busy: true, why: '', list: null, pick: 0 });
  draw();
  const query = new URLSearchParams({ from: trip.from.id, to: trip.to.id, datetime: `${(later ? trip.at : `${L.dayKey(now)}T${L.nowTime(now)}`).replace(/[-:]/g, '')}00`,
    datetime_represents: later ? trip.when : 'departure', min_nb_journeys: 4, data_freshness: 'realtime' });
  let list = null, why = '';
  try { list = L.readJourneys(await ask(`v2/navitia/journeys?${query}`)); if (!list.length) why = 'none'; }
  catch (error) { why = ['key', 'limit'].includes(error.why) ? error.why : error.id === 'date_out_of_bounds' ? 'date' : error.id ? 'none' : error.why ?? 'net'; }
  if (mine !== turn) return;
  Object.assign(trip, { busy: false, list, why, pick: list?.length ? L.bestJourney(list, trip.when === 'arrival') : 0, read: Date.now() });
  draw();
}
const SAY = { key: 'Ta clé est refusée. Change-la depuis les prochains RER.', limit: 'La limite du jour est atteinte. Réessaie demain.', net: 'Le service ne répond pas.', none: 'Aucun trajet trouvé à cette heure.', date: 'Les horaires de ce jour ne sont pas encore connus.' };

function out() {
  if (!hasKey()) return `<p class="hint">Il faut d'abord ta clé des horaires, gratuite.</p><button type="button" class="quiet wide white" data-act="train-key">Ajouter ma clé</button>`;
  if (side) return placesList();
  if (trip.busy) return '<div class="trip-wait" role="status"><i></i>Recherche du trajet…</div>';
  if (trip.why) return `<p class="hint">${SAY[trip.why] ?? SAY.net}</p>${['net', 'none'].includes(trip.why) && trip.to ? '<button type="button" class="quiet wide" data-act="trip-again">Réessayer</button>' : ''}`;
  if (naming) return '';
  if (!trip.list) return '<p class="hint">Choisis où tu vas : une gare, un arrêt ou une adresse.</p>';
  const j = trip.list[trip.pick];
  return `<div class="trip-options">${trip.list.map((x, i) => `<button type="button" data-act="trip-option" data-i="${i}" aria-pressed="${i === trip.pick}"><b>${clock(x.dep)} – ${clock(x.arr)}</b><span>${long(x.min)}</span></button>`).join('')}</div>
    <div class="trip-map" id="trip-map" role="img" aria-label="Carte du trajet"></div>
    <div class="trip-sum"><strong>${long(j.min)}</strong><span>${j.rides ? (j.changes ? plural(j.changes, 'changement') : 'Direct') : 'À pied'}${j.walk && j.rides ? ` · ${j.walk} min à pied` : ''}</span></div>
    <ol class="trip-steps">${steps(j)}</ol>`;
}
const badge = p => `<b class="trip-line" style="background:${p.color};color:${p.ink}">${esc(p.label)}</b>`;
function steps(j) {
  const stop = (at, name, color, cls = '') => `<li class="stop ${cls}" style="--l:${color}"><time>${clock(at)}</time><i></i><b>${esc(name)}</b></li>`;
  const rows = j.parts.map((p, i) => {
    if (p.kind === 'walk') return `${i ? '' : stop(p.dep, short(trip.from), '#85858e')}<li class="on-foot"><time></time><i></i><span>${WALK}${p.min} min à pied</span></li>`;
    if (p.kind === 'change') return `<li class="on-foot"><time></time><i></i><span>${p.stay ? 'Reste à bord' : `Changement${p.walk ? `, ${p.walk} min à pied` : ''}${p.wait ? `, ${p.wait} min d'attente` : ''}`}</span></li>`;
    return `${stop(p.dep, p.from, p.color)}<li class="ride" style="--l:${p.color}"><time></time><i></i><span>${badge(p)}<em>vers ${esc(p.dir)}</em><small>${long(p.min)}${p.stops ? ` · ${plural(p.stops, 'arrêt')}` : ''}${p.late > 0 ? ` · <u>retard ${p.late} min</u>` : ''}</small>${p.trouble ? `<small><u>${esc(p.trouble)}</u></small>` : ''}</span></li>${stop(p.arr, p.to, p.color)}`;
  });
  return rows.join('') + (j.parts.at(-1)?.kind === 'walk' ? stop(j.arr, short(trip.to), '#85858e') : '');
}

/* ---------- Afficher ---------- */

function draw() {
  const box = $('#trip-out');
  if (!box) return;
  const slid = $('.trip-options')?.scrollLeft ?? 0;
  box.innerHTML = out();
  paintTrip(slid);
}
export function paintTrip(slid = 0) {
  const map = $('#trip-map');
  if (!map) return;
  $('.trip-options').scrollLeft = slid;
  const on = $('.trip-options [aria-pressed=true]'), row = on.parentElement;
  if (on.offsetLeft + on.offsetWidth > row.scrollLeft + row.clientWidth || on.offsetLeft < row.scrollLeft) row.scrollLeft = on.offsetLeft - 12;
  showMap(map, trip.list[trip.pick].parts, [short(trip.from), short(trip.to)]);
}
// À l'ouverture : un trajet cherché il y a plus d'une minute est relu.
export function wakeTrip() {
  if (!hasKey()) return;
  if (!trip.to) { $('#trip-to').focus(); return type('to'); }
  if (trip.when === 'now' && Date.now() - trip.read > 60000) search();
}
export const freshTrip = () => { naming = ''; side = ''; };
export const TRIP_ACTIONS = reopen => ({
  'trip-pick': el => choose(choices()[el.dataset.i], reopen),
  'trip-go': el => go(el.dataset.key, reopen),
  'trip-spot': el => nameSpot(el.dataset.key, reopen),
  'trip-forget': () => { delete spots[naming]; keep(); naming = ''; trip.from = STATION; trip.to = null; trip.list = null; toast('Adresse retirée'); leave(); },
  'trip-option': el => { trip.pick = Number(el.dataset.i); draw(); },
  'trip-again': () => search(),
  'trip-swap': () => { [trip.from, trip.to] = [trip.to, trip.from]; side = ''; reopen(); search(); },
  'trip-when': el => {
    trip.when = el.dataset.when;
    if (trip.when !== 'now' && !trip.at) { const now = new Date(); trip.at = `${L.dayKey(now)}T${L.nowTime(now)}`; }
    side = '';
    reopen();
    search();
  },
});
