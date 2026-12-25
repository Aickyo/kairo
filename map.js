// La carte d'un trajet : on la déplace au doigt, on zoome à deux doigts ou d'un double appui, on l'ouvre en grand.
// Deux fonds, sans compte : un plan clair (plan.js), ou la photo aérienne de l'IGN avec le nom des villes.
import * as L from './logic.js';
import { app, $, esc, toast, ICON } from './store.js';
import { calm } from './motion.js';
import { createPlan, CREDIT } from './plan.js';

const MAX = 180 * 2 ** 18, MIN = 180 * 2 ** 7;
// least : taille minimale d'une tuile à l'écran. Petite pour une photo nette, plus grande pour des noms lisibles.
const PHOTO = { layer: 'ORTHOIMAGERY.ORTHOPHOTOS', format: 'image/jpeg', least: 128, top: 19 }, NAMES = { layer: 'GEOGRAPHICALNAMES.NAMES', format: 'image/png', least: 170, top: 18, over: true };
const PLAN = { layer: 'GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', format: 'image/png', least: 180, top: 18 };
const STYLES = { photo: [PHOTO, NAMES], plan: [PLAN] }, STORE = 'kairo:fond';
let style = 'plan';
try { if (localStorage.getItem(STORE) === 'photo') style = 'photo'; } catch { /* le plan par défaut */ }
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const OPEN = svg('M14 5h5v5M10 19H5v-5M19 5l-6 6M5 19l6-6'), FIT = svg('M5 9V5h4M15 5h4v4M19 15v4h-4M9 19H5v-4M10 12h4M12 10v4');
const LAYERS = svg('m12 4 8.5 4.500L12 13 3.500 8.500zM4 12.500l8 4.200 8-4.200M4 16.300l8 4.200 8-4.200');
const world = ([lon, lat]) => { const s = Math.sin(lat * Math.PI / 180); return [lon / 360 + .5, .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)]; };
const tile = ({ layer, format }, z, x, y) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&TILEMATRIXSET=PM&FORMAT=${format}&TILEMATRIX=${z}&TILECOL=${x}&TILEROW=${y}`;

const ME = svg('M12 4 18.500 19.500 12 16 5.500 19.500z');
// La nuit commence au coucher du soleil, chez toi (la ville de la météo) ou à Villeparisis.
export function isNight(now = new Date()) {
  const { rise, set } = L.sun(now, app.state.place ?? { lat: 48.94, lon: 2.61 }), at = now.getHours() * 60 + now.getMinutes();
  return at < rise || at > set;
}

/* Ta position en direct : suivie après un appui, tant que la fenêtre du trajet reste ouverte. Elle ne quitte pas l'appareil. */
const live = { on: false, id: 0, at: null, wide: 0, box: null, moved() {} };
function rest() { if (live.id) navigator.geolocation.clearWatch(live.id); live.id = 0; }
function listen() {
  if (live.id || !navigator.geolocation) return;
  live.id = navigator.geolocation.watchPosition(({ coords }) => {
    if (!live.box?.isConnected) return rest();
    Object.assign(live, { at: world([coords.longitude, coords.latitude]), wide: coords.accuracy / (40075016 * Math.cos(coords.latitude * Math.PI / 180)) });
    live.moved();
  }, error => {
    if (error.code !== 1 && live.at) return; // un tunnel : on garde le dernier point
    if (error.code === 1) { rest(); live.on = false; live.moved(); }
    toast(error.code === 1 ? 'Position refusée. Autorise-la dans les réglages de ton iPhone.' : 'Position introuvable pour le moment');
  }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
}
$('#sheet').addEventListener('close', () => { rest(); live.on = false; live.at = null; });

// names : le départ et l'arrivée, écrits sur la carte ouverte en grand.
export function showMap(box, parts, names) {
  const lines = parts.filter(p => p.path?.length).map(p => ({ ...p, path: p.path.map(world) })), all = lines.flatMap(p => p.path);
  if (!all.length) return box.remove();
  const rides = lines.filter(p => p.kind === 'ride'), feet = lines.filter(p => p.kind !== 'ride');
  const first = lines[0].path[0], last = lines.at(-1).path.at(-1);
  const labels = [[first, names[0]], ...rides.slice(1).map(p => [p.path[0], p.from]), [last, names[1]]];
  box.innerHTML = `<div class="tiles"></div><svg aria-hidden="true"></svg><div class="map-names">${labels.map(l => `<b>${esc(l[1])}</b>`).join('')}</div>
    <div class="map-tools"><button type="button" class="map-size" aria-label="Agrandir la carte">${OPEN}</button><button type="button" class="map-in" aria-label="Zoomer">${ICON.plus}</button><button type="button" class="map-out" aria-label="Dézoomer">${ICON.minus}</button><button type="button" class="map-fit" aria-label="Voir tout le trajet">${FIT}</button><button type="button" class="map-style">${LAYERS}</button><button type="button" class="map-me" aria-label="Suivre ma position">${ME}</button></div><small></small>`;
  const ground = box.querySelector('.tiles'), art = box.querySelector('svg'), tags = [...box.querySelectorAll('.map-names b')];
  let layers = [], plan = null; // les fonds affichés, chacun avec ses tuiles ; plan : le fond dessiné
  // Sans réponse du plan clair, celui de l'IGN le remplace.
  function dress(spare = false) {
    const drawn = style === 'plan' && !spare, night = style === 'plan' && isNight();
    layers = (drawn ? [] : STYLES[style]).map(kind => ({ kind, tiles: new Map(), el: Object.assign(document.createElement('div'), { className: kind.over ? 'over' : '' }) }));
    ground.replaceChildren(...layers.map(l => l.el));
    plan = drawn ? createPlan(ground, () => { dress(true); soon(); }, night) : null;
    box.querySelector('small').textContent = drawn ? CREDIT : '© IGN';
    box.classList.toggle('plan', style === 'plan' && !night);
    box.classList.toggle('night', night);
    box.querySelector('.map-style').setAttribute('aria-label', style === 'plan' ? 'Afficher la photo aérienne' : 'Afficher le plan');
  }
  let w = 0, h = 0, scale = 1, cx = 0, cy = 0, frame = 0, glide = 0, follow = false; // follow : la carte reste centrée sur toi

  const clamp = s => Math.min(MAX, Math.max(MIN, s));
  function fit() {
    const xs = all.map(p => p[0]), ys = all.map(p => p[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)], edge = wide() ? 110 : 56;
    scale = clamp(Math.min((w - edge) / Math.max(x1 - x0, 1e-9), (h - edge * (wide() ? 2 : 1)) / Math.max(y1 - y0, 1e-9), 180 * 2 ** 16));
    [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  }
  const wide = () => box.classList.contains('wide');
  // Zoome en gardant sous le doigt le même point de la carte.
  function zoom(to, x = w / 2, y = h / 2) {
    const next = clamp(to), k = 1 / scale - 1 / next;
    cx += (x - w / 2) * k;
    cy += (y - h / 2) * k;
    scale = next;
    soon();
  }
  function lay({ kind, tiles, el }, left, top) {
    const z = Math.min(kind.top, Math.floor(Math.log2(scale / kind.least))), need = new Set(), size = scale / 2 ** z;
    for (let x = Math.floor(left / size); x * size < left + w; x++) for (let y = Math.floor(top / size); y * size < top + h; y++) {
      if (y < 0 || y >= 2 ** z) continue;
      const id = `${z}/${x}/${y}`;
      need.add(id);
      if (tiles.has(id)) continue;
      const img = new Image();
      Object.assign(img, { alt: '', draggable: false, referrerPolicy: 'no-referrer', onload: () => { img.ready = true; soon(); }, onerror: () => { img.ready = true; img.hidden = true; soon(); } });
      Object.assign(img, { z, col: x, row: y, src: tile(kind, z, x, y) });
      tiles.set(id, img);
      el.append(img);
    }
    // Les tuiles du zoom précédent restent dessous tant que les nouvelles arrivent.
    const full = [...need].every(id => tiles.get(id).ready);
    for (const [id, img] of tiles) {
      if (!need.has(id) && (full || img.z === z)) { img.remove(); tiles.delete(id); continue; }
      const s = scale / 2 ** img.z;
      img.style.cssText = `width:${(s + .6).toFixed(1)}px;height:${(s + .6).toFixed(1)}px;transform:translate(${(img.col * s - left).toFixed(1)}px,${(img.row * s - top).toFixed(1)}px);z-index:${img.z === z ? 1 : 0}`;
    }
  }
  function paint() {
    frame = 0;
    if (!box.isConnected) return;
    const left = cx * scale - w / 2, top = cy * scale - h / 2;
    for (const l of layers) lay(l, left, top);
    plan?.place(cx, cy, scale, w, h);
    const at = ([x, y]) => [(x * scale - left).toFixed(1), (y * scale - top).toFixed(1)], d = p => `M${p.path.map(q => at(q).join(' ')).join('L')}`;
    const dot = (p, cls) => { const [x, y] = at(p); return `<circle class="${cls}" cx="${x}" cy="${y}" r="${cls ? 7 : 4.5}"/>`; };
    const [mx, my] = live.at ? at(live.at) : [], me = live.on && live.at ? `<circle class="near" cx="${mx}" cy="${my}" r="${Math.min(400, live.wide * scale).toFixed(1)}"/><circle class="me" cx="${mx}" cy="${my}" r="8"/>` : '';
    art.setAttribute('viewBox', `0 0 ${w} ${h}`);
    art.innerHTML = lines.map(p => `<path class="shade" d="${d(p)}"/>`).join('') + feet.map(p => `<path class="foot" d="${d(p)}"/>`).join('') + rides.map(p => `<path class="edge" d="${d(p)}"/>`).join('') + rides.map(p => `<path style="stroke:${p.color}" d="${d(p)}"/>`).join('') + rides.flatMap(p => [p.path[0], p.path.at(-1)]).filter(q => ![first, last].some(e => Math.hypot(e[0] - q[0], e[1] - q[1]) * scale < 16)).map(q => dot(q, '')).join('') + dot(first, 'start') + `<g transform="translate(${at(last).join(' ')})"><path class="pin" d="M0 1C-2.500-9-11-12-11-21a11 11 0 0 1 22 0C11-12 2.500-9 0 1z"/><circle class="eye" cy="-21" r="4"/></g>` + me;
    if (wide()) tags.forEach((tag, i) => { const [px, y] = at(labels[i][0]), half = tag.offsetWidth / 2 + 8, x = px < 0 || px > w ? px : Math.min(w - half, Math.max(half, px)); tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, ${i === labels.length - 1 ? '-68px' : '-170%'})`; });
  }
  const soon = () => { frame ||= requestAnimationFrame(paint); };

  /* Les doigts : un pour déplacer, deux pour zoomer. */
  const fingers = new Map();
  let speed = [0, 0], tapped = { at: 0, x: 0, y: 0 }, moved = 0;
  const middle = () => { const p = [...fingers.values()], n = p.length; return { x: p.reduce((a, b) => a + b.x, 0) / n, y: p.reduce((a, b) => a + b.y, 0) / n, gap: n > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 }; };
  const where = e => { const r = box.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  box.onpointerdown = e => {
    if (e.target.closest('button')) return;
    cancelAnimationFrame(glide);
    if (!fingers.size) { moved = 0; speed = [0, 0]; }
    fingers.set(e.pointerId, { ...where(e), t: e.timeStamp });
    try { box.setPointerCapture(e.pointerId); } catch { /* doigt déjà levé */ }
  };
  box.onpointermove = e => {
    const old = fingers.get(e.pointerId);
    if (!old) return;
    const before = middle(), now = { ...where(e), t: e.timeStamp };
    fingers.set(e.pointerId, now);
    const after = middle(), dx = after.x - before.x, dy = after.y - before.y, dt = Math.max(1, now.t - old.t);
    cx -= dx / scale;
    cy -= dy / scale;
    if (moved > 8) unfollow();
    moved += Math.abs(dx) + Math.abs(dy) + Math.abs(after.gap - before.gap);
    speed = fingers.size > 1 ? [0, 0] : [dx / dt * .5 + speed[0] * .5, dy / dt * .5 + speed[1] * .5];
    if (before.gap > 10 && after.gap > 10) zoom(scale * after.gap / before.gap, after.x, after.y); else soon();
  };
  box.onpointerup = box.onpointercancel = e => {
    const p = fingers.get(e.pointerId);
    if (!p || !fingers.delete(e.pointerId) || fingers.size) return;
    if (e.type === 'pointercancel') return;
    if (moved < 8) {
      const twice = e.timeStamp - tapped.at < 320 && Math.hypot(p.x - tapped.x, p.y - tapped.y) < 40;
      tapped = twice ? { at: 0, x: 0, y: 0 } : { at: e.timeStamp, x: p.x, y: p.y };
      return twice ? zoom(scale * 2, p.x, p.y) : undefined;
    }
    // Lancée, la carte continue un peu sur son élan.
    if (calm.matches || e.timeStamp - p.t > 60 || Math.hypot(...speed) < .15) return;
    let last = performance.now();
    const roll = now => {
      const dt = Math.min(40, now - last);
      last = now;
      cx -= speed[0] * dt / scale;
      cy -= speed[1] * dt / scale;
      speed = speed.map(v => v * .94 ** (dt / 16));
      paint();
      if (box.isConnected && Math.hypot(...speed) > .02) glide = requestAnimationFrame(roll);
    };
    glide = requestAnimationFrame(roll);
  };
  box.onwheel = e => { e.preventDefault(); const p = where(e); zoom(scale * 2 ** (-e.deltaY / 300), p.x, p.y); };

  /* Ma position */
  const button = box.querySelector('.map-me');
  const show = () => { button.setAttribute('aria-pressed', live.on); button.classList.toggle('follow', live.on && follow); };
  const unfollow = () => { if (follow) { follow = false; show(); } };
  const center = () => { [cx, cy] = live.at; };
  live.box = box;
  live.moved = () => {
    if (follow && live.at) { if (follow === 'first') { scale = clamp(Math.max(scale, 256 * 2 ** 14)); follow = true; } center(); }
    show();
    soon();
  };
  // Un appui : me trouver. Après avoir déplacé la carte : revenir sur moi. Un de plus : arrêter.
  button.onclick = () => {
    if (!navigator.geolocation) return toast('Ton téléphone ne donne pas sa position');
    if (live.on && follow) { live.on = follow = false; rest(); live.at = null; } else { if (!live.on) toast('Recherche de ta position…'); live.on = true; follow = live.at ? true : 'first'; listen(); }
    live.moved();
  };
  if (live.on) listen();
  show();

  const on = (name, fn) => { box.querySelector(name).onclick = fn; };
  on('.map-in', () => zoom(scale * 2));
  on('.map-out', () => zoom(scale / 2));
  on('.map-fit', () => { unfollow(); fit(); soon(); });
  on('.map-style', () => {
    style = style === 'plan' ? 'photo' : 'plan';
    try { localStorage.setItem(STORE, style); } catch { /* choix gardé jusqu'à la fermeture */ }
    dress();
    paint();
  });
  on('.map-size', e => {
    const big = box.classList.toggle('wide');
    e.currentTarget.innerHTML = big ? ICON.close : OPEN;
    e.currentTarget.setAttribute('aria-label', big ? 'Réduire la carte' : 'Agrandir la carte');
    measure();
    fit();
    paint();
  });
  const measure = () => { [w, h] = [box.clientWidth, box.clientHeight]; };
  dress();
  measure();
  fit();
  paint();
  new ResizeObserver(() => { if (box.isConnected && (box.clientWidth !== w || box.clientHeight !== h)) { measure(); fit(); soon(); } }).observe(box);
}
