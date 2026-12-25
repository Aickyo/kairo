// La recherche de trajet : départ, arrivée, heure, puis une petite carte et les étapes.
// Mêmes service et clé que les horaires du RER (Île-de-France Mobilités). Fond de carte : Plan IGN, sans compte.
import * as L from './logic.js';
import { $, esc, plural, toast, ICON } from './store.js';
import { ask, clock, hasKey, alerts } from './train.js';

const STORE = 'kairo:trajets', HOME = { id: 'stop_area:IDFM:68916', name: 'Villeparisis - Mitry-le-Neuf' };
const trip = { from: HOME, to: null, when: 'now', at: '', list: null, pick: 0, why: '', busy: false, read: 0 };
let side = '', found = [], timer = 0, turn = 0, recent = []; // side : le champ en cours de saisie ; turn : seule la dernière demande compte
try { recent = JSON.parse(localStorage.getItem(STORE)) ?? []; } catch { /* rien en mémoire */ }
if (!Array.isArray(recent)) recent = [];

const SWAP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 19V5M4.500 8.500 8 5l3.500 3.500M16 5v14M12.500 15.500 16 19l3.500-3.500"/></svg>';
const WALK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="13" cy="4.500" r="1.600"/><path d="M12.500 8.500 10 14l3.500 2.500L14.500 21M10 14l-1 3.500L6.500 21M12.500 8.500 9 10l-1.500 3M12.500 8.500l2 3 3 1"/></svg>';
const long = min => (min < 60 ? `${min} min` : L.duration(min));
const field = (id, label, value) => `<input id="trip-${id}" value="${esc(value)}" placeholder="${label}" aria-label="${label}" maxlength="120" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search">`;

export function tripView(head) {
  const chip = (id, label) => `<button type="button" data-act="trip-when" data-when="${id}" aria-pressed="${trip.when === id}">${label}</button>`;
  return `<div class="sheet-body" id="trip">${head}
    <div class="trip-ends"><div>${field('from', 'Départ', trip.from?.name)}${field('to', 'Où vas-tu ?', trip.to?.name)}</div><button type="button" class="round" data-act="trip-swap" aria-label="Inverser départ et arrivée">${SWAP}</button></div>
    <div class="chips trip-when">${chip('now', 'Maintenant')}${chip('departure', 'Partir à')}${chip('arrival', 'Arriver à')}</div>
    ${trip.when === 'now' ? '' : `<input type="datetime-local" id="trip-at" value="${trip.at}" aria-label="${trip.when === 'arrival' ? 'Arriver à' : 'Partir à'}">`}
    <div id="trip-out" aria-live="polite">${out()}</div>
    <button type="button" class="quiet wide" data-act="trains">${alerts().length ? 'RER B : trafic perturbé' : 'Prochains RER à Villeparisis'}</button></div>`;
}

/* ---------- Choisir un lieu ---------- */

function choices() {
  const typed = $(`#trip-${side}`)?.value.trim() ?? '', fixed = [{ here: true, name: 'Ma position' }, ...(side === 'from' || trip.from?.id !== HOME.id ? [HOME] : []), ...recent.filter(p => p.id !== HOME.id)];
  const other = trip[side === 'from' ? 'to' : 'from']?.id;
  return (typed.length > 1 && typed !== trip[side]?.name ? found : fixed).filter(p => p.here || p.id !== other);
}
function placesList() {
  const list = choices();
  return `<div class="set-box places">${list.map((p, i) => { const [, name, town] = /^(.*?)(?: \(([^()]+)\))?$/.exec(p.name); return `<button type="button" class="set-row" data-act="trip-pick" data-i="${i}">${ICON.pin}<span>${esc(name)}${town ? `<small>${esc(town)}</small>` : ''}</span></button>`; }).join('')}</div>${list.length ? '' : `<p class="hint">${trip.why === 'places' ? 'Recherche impossible pour le moment.' : 'Cherche une gare, un arrêt ou une adresse.'}</p>`}`;
}
const FIELDS = { 'trip-from': 'from', 'trip-to': 'to' };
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
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === `trip-${side}` && found.length) { e.preventDefault(); choose(found[0]); } });
document.addEventListener('change', e => { if (e.target.id === 'trip-at' && e.target.value) { trip.at = e.target.value; search(); } });

async function choose(place) {
  const which = side;
  if (!which || !place) return;
  if (place.here) {
    toast('Recherche de ta position…');
    try {
      const { coords } = await new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, { timeout: 10000, maximumAge: 60000 }));
      place = { id: `${coords.longitude.toFixed(4)};${coords.latitude.toFixed(4)}`, name: 'Ma position' };
    } catch { return toast('Position introuvable. Autorise-la, ou écris une adresse.'); }
  } else if (place.id !== HOME.id) {
    recent = [place, ...recent.filter(p => p.id !== place.id)].slice(0, 5);
    try { localStorage.setItem(STORE, JSON.stringify(recent)); } catch { /* stockage plein */ }
  }
  trip[which] = place;
  side = '';
  turn++;
  const input = $(`#trip-${which}`);
  if (input) { input.value = place.name; input.blur(); }
  if (!trip[which === 'from' ? 'to' : 'from']) { const other = which === 'from' ? 'to' : 'from'; $(`#trip-${other}`)?.focus(); return type(other); }
  search();
}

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
    if (p.kind === 'walk') return `${i ? '' : stop(p.dep, trip.from.name.replace(/ \([^()]*\)$/, ''), '#85858e')}<li class="on-foot"><time></time><i></i><span>${WALK}${p.min} min à pied</span></li>`;
    if (p.kind === 'change') return `<li class="on-foot"><time></time><i></i><span>${p.stay ? 'Reste à bord' : `Changement${p.walk ? `, ${p.walk} min à pied` : ''}${p.wait ? `, ${p.wait} min d'attente` : ''}`}</span></li>`;
    return `${stop(p.dep, p.from, p.color)}<li class="ride" style="--l:${p.color}"><time></time><i></i><span>${badge(p)}<em>vers ${esc(p.dir)}</em><small>${long(p.min)}${p.stops ? ` · ${plural(p.stops, 'arrêt')}` : ''}${p.late > 0 ? ` · <u>retard ${p.late} min</u>` : ''}</small>${p.trouble ? `<small><u>${esc(p.trouble)}</u></small>` : ''}</span></li>${stop(p.arr, p.to, p.color)}`;
  });
  return rows.join('') + (j.parts.at(-1)?.kind === 'walk' ? stop(j.arr, trip.to.name.replace(/ \([^()]*\)$/, ''), '#85858e') : '');
}

/* ---------- La carte ---------- */

const TILE = 180; // taille minimale d'une tuile à l'écran, pour des noms lisibles et une image nette
function drawMap(box, parts) {
  const world = ([lon, lat]) => { const s = Math.sin(lat * Math.PI / 180); return [lon / 360 + .5, .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)]; };
  const lines = parts.filter(p => p.path?.length).map(p => ({ ...p, path: p.path.map(world) })), all = lines.flatMap(p => p.path);
  if (!all.length) return box.remove();
  const w = box.clientWidth, h = box.clientHeight, xs = all.map(p => p[0]), ys = all.map(p => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min((w - 56) / Math.max(x1 - x0, 1e-9), (h - 56) / Math.max(y1 - y0, 1e-9), TILE * 2 ** 17), z = Math.max(0, Math.floor(Math.log2(scale / TILE))), size = scale / 2 ** z;
  const left = (x0 + x1) / 2 * scale - w / 2, top = (y0 + y1) / 2 * scale - h / 2, at = ([x, y]) => [x * scale - left, y * scale - top].map(n => n.toFixed(1)).join(' ');
  let tiles = '';
  for (let x = Math.floor(left / size); x * size < left + w; x++) for (let y = Math.floor(top / size); y * size < top + h; y++) {
    tiles += `<img alt="" referrerpolicy="no-referrer" src="https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/png&TILEMATRIX=${z}&TILECOL=${x}&TILEROW=${y}" style="left:${(x * size - left).toFixed(1)}px;top:${(y * size - top).toFixed(1)}px;width:${(size + .6).toFixed(1)}px;height:${(size + .6).toFixed(1)}px">`;
  }
  const d = p => `M${p.path.map(at).join('L')}`, dot = (p, cls) => { const [cx, cy] = at(p).split(' '); return `<circle class="${cls}" cx="${cx}" cy="${cy}" r="${cls ? 7 : 4.5}"/>`; };
  const rides = lines.filter(p => p.kind === 'ride');
  box.innerHTML = `<div>${tiles}</div><svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${lines.filter(p => p.kind !== 'ride').map(p => `<path class="foot" d="${d(p)}"/>`).join('')}${rides.map(p => `<path class="edge" d="${d(p)}"/>`).join('')}${rides.map(p => `<path style="stroke:${p.color}" d="${d(p)}"/>`).join('')}${rides.flatMap(p => [dot(p.path[0], ''), dot(p.path.at(-1), '')]).join('')}${dot(lines[0].path[0], 'start')}${dot(lines.at(-1).path.at(-1), 'end')}</svg><small>© IGN</small>`;
  box.querySelectorAll('img').forEach(img => { img.onerror = () => img.remove(); });
}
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
  drawMap(map, trip.list[trip.pick].parts);
}
// À l'ouverture : un trajet cherché il y a plus d'une minute est relu.
export function wakeTrip() {
  side = '';
  if (!hasKey()) return;
  if (!trip.to) { $('#trip-to').focus(); return type('to'); }
  if (trip.when === 'now' && Date.now() - trip.read > 60000) search();
}
export const TRIP_ACTIONS = reopen => ({
  'trip-pick': el => choose(choices()[el.dataset.i]),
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
