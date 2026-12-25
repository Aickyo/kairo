// Le plan clair des trajets, dessiné ici à partir des données d'OpenStreetMap (OpenFreeMap : sans clé ni compte).
// Les tuiles sont au format « Mapbox Vector Tile », rangées selon le schéma OpenMapTiles.

const SOURCE = 'https://tiles.openfreemap.org/planet', UNIT = 4096, DEEP = 14, EDGE = .2; // EDGE : marge dessinée autour de l'écran
export const CREDIT = 'OpenFreeMap © OpenMapTiles © OpenStreetMap';

/* ---------- Lire une tuile ---------- */

const text = new TextDecoder();
// Parcourt un message : fn(numéro, valeur) où la valeur est un nombre, ou un morceau d'octets.
function each(b, fn) {
  let p = 0;
  const int = () => { let r = 0, m = 1, c; do { c = b[p++]; r += (c & 127) * m; m *= 128; } while (c > 127); return r; };
  while (p < b.length) {
    const tag = int(), kind = tag & 7;
    if (kind === 0) fn(tag >> 3, int());
    else if (kind === 2) { const n = int(); fn(tag >> 3, b.subarray(p, p += n)); }
    else { const n = kind === 1 ? 8 : 4; fn(tag >> 3, b.subarray(p, p += n), true); }
  }
}
function ints(b) {
  const out = [];
  for (let p = 0; p < b.length;) { let r = 0, m = 1, c; do { c = b[p++]; r += (c & 127) * m; m *= 128; } while (c > 127); out.push(r); }
  return out;
}
function value(b) {
  let v;
  each(b, (n, x, raw) => { v = n === 1 ? text.decode(x) : raw ? new DataView(x.buffer, x.byteOffset)[n === 2 ? 'getFloat32' : 'getFloat64'](0, true) : n === 6 ? (x % 2 ? -(x + 1) / 2 : x / 2) : x; });
  return v;
}
// Suites de points d'une forme, ramenées à UNIT.
function rings(b, k) {
  const g = ints(b), out = [];
  let x = 0, y = 0, now;
  for (let i = 0; i < g.length;) {
    const op = g[i] & 7, n = g[i++] >> 3;
    if (op === 7) { now.closed = true; continue; }
    for (let j = 0; j < n; j++) {
      const dx = g[i++], dy = g[i++];
      x += dx % 2 ? -(dx + 1) / 2 : dx / 2;
      y += dy % 2 ? -(dy + 1) / 2 : dy / 2;
      if (op === 1) out.push(now = []);
      now.push([x * k, y * k]);
    }
  }
  return out;
}

// À quel dessin appartient une forme ; '' : on l'ignore.
const LAND = { residential: 'town', suburb: 'town', quarter: 'town', neighbourhood: 'town', commercial: 'town', industrial: 'town', retail: 'town', railway: 'town', hospital: 'care', school: 'school', university: 'school', college: 'school', cemetery: 'grass', stadium: 'grass', pitch: 'grass', playground: 'grass', zoo: 'grass', theme_park: 'grass' };
const COVER = { wood: 'wood', grass: 'grass', wetland: 'grass', sand: 'sand' };
const ROADS = ['service', 'minor', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway'];
const SORT = {
  landuse: t => LAND[t.class] ?? '', landcover: t => COVER[t.class] ?? '', park: () => 'park', water: t => (t.brunnel === 'tunnel' ? '' : 'water'),
  waterway: t => (t.brunnel === 'tunnel' ? '' : 'stream'), building: () => 'building', aeroway: t => (t.class === 'runway' || t.class === 'taxiway' ? t.class : 'airport'),
  transportation: t => (t.class === 'rail' || t.class === 'transit' ? (t.brunnel === 'tunnel' || t.service ? '' : 'rail') : t.class === 'path' ? (t.subclass === 'platform' ? '' : 'path') : ROADS.includes(t.class) ? (t.ramp ? `${t.class}+` : t.class) : t.class === 'track' ? 'path' : ''),
};
const NAMED = ['place', 'transportation_name', 'poi'];

export function readTile(bytes, Shape = globalThis.Path2D) {
  const shapes = {}, names = [];
  each(bytes, (n, layer) => {
    if (n !== 3) return;
    let id = '', extent = UNIT;
    const keys = [], values = [], features = [];
    each(layer, (m, x) => { if (m === 1) id = text.decode(x); else if (m === 2) features.push(x); else if (m === 3) keys.push(text.decode(x)); else if (m === 4) values.push(x); else if (m === 5) extent = x; });
    if (!SORT[id] && !NAMED.includes(id)) return;
    const known = [], get = i => (known[i] ??= [value(values[i])])[0];
    for (const f of features) {
      const tags = {};
      let geometry = null, list = [];
      each(f, (m, x) => { if (m === 2) list = ints(x); else if (m === 4) geometry = x; });
      for (let i = 0; i < list.length; i += 2) tags[keys[list[i]]] = get(list[i + 1]);
      const group = SORT[id]?.(tags);
      if (!geometry || group === '') continue;
      const paths = rings(geometry, UNIT / extent);
      if (group) {
        const shape = shapes[group] ??= new Shape();
        for (const r of paths) { r.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y))); if (r.closed) shape.closePath(); }
        continue;
      }
      const name = tags['name:fr'] ?? tags.name ?? '';
      if (id === 'place' && name) names.push({ kind: tags.class, name, rank: tags.rank ?? 9, at: paths[0][0] });
      else if (id === 'poi' && name && tags.class === 'railway' && ['station', 'subway', 'halt'].includes(tags.subclass)) names.push({ kind: 'station', name, rank: tags.rank ?? 9, at: paths[0][0] });
      else if (id === 'transportation_name' && ROADS.includes(tags.class)) {
        const path = paths.reduce((a, b) => (b.length > a.length ? b : a), []);
        if (tags.class === 'motorway' && /^[AN] ?\d/.test(tags.ref ?? '')) names.push({ kind: 'shield', name: String(tags.ref).split(';')[0].replace(/\s/g, ''), rank: 0, at: path[path.length >> 1] });
        else if (name && path.length > 1) names.push({ kind: 'street', name, rank: ROADS.length - ROADS.indexOf(tags.class), path });
      }
    }
  });
  return { shapes, names };
}

/* ---------- Aller chercher les tuiles, gardées tant que Kairo est ouvert ---------- */

const kept = new Map();
let address = null;
const source = () => (address ??= fetch(SOURCE, { signal: AbortSignal.timeout?.(8000) }).then(r => r.json()).then(j => j.tiles[0]).catch(error => { address = null; throw error; }));
async function load(id, entry) {
  const [z, x, y] = id.split('/'), url = (await source()).replace('{z}', z).replace('{x}', x).replace('{y}', y);
  const response = await fetch(url);
  if (!response.ok && response.status !== 404) throw new Error('tuile');
  entry.tile = response.ok ? readTile(new Uint8Array(await response.arrayBuffer())) : { shapes: {}, names: [] };
}

/* ---------- Dessiner ---------- */

// Deux habits : le jour, et la nuit.
const DAY = { ground: '#f3f4f5', fills: [['town', '#e9ebee'], ['care', '#fbe9e7'], ['school', '#e9edf6'], ['airport', '#e1e5ee'], ['wood', '#c3e6c8'], ['park', '#cdebd0'], ['grass', '#d3eed4'], ['sand', '#f6efcf'], ['water', '#a1d6f5']], air: '#fff', house: ['#e2e5ea', '#d3d8de'], path: '#cfd4da', rail: ['#b4bbc5', '#fff'], halo: '#ffffffe6', street: '#5f656d', station: ['#1a73e8', '#fff', '#1a66c9'], names: {},
  roads: { service: ['#fff', '#d9dde2'], minor: ['#fff', '#d5d9df'], tertiary: ['#fff', '#ced3da'], secondary: ['#fff', '#c8ced6'], primary: ['#fff0b3', '#e3cb84'], trunk: ['#fcd976', '#e2ad45'], motorway: ['#fbcf5f', '#dd9f35'] } };
const NIGHT = { ground: '#1a1d22', fills: [['town', '#22262c'], ['care', '#33272b'], ['school', '#262c38'], ['airport', '#282e3a'], ['wood', '#1b3025'], ['park', '#1f3829'], ['grass', '#203428'], ['sand', '#38331f'], ['water', '#123a55']], air: '#3a414d', house: ['#2a2f37', '#373e48'], path: '#4a525e', rail: ['#5a6370', '#1a1d22'], halo: '#14171be6', street: '#a9b1bc', station: ['#8ab4f8', '#14171b', '#9cc0fa'],
  names: { city: '#f1f3f5', town: '#dfe3e8', village: '#c3c9d1', suburb: '#a5adb8', quarter: '#98a1ad', neighbourhood: '#98a1ad', hamlet: '#a5adb8' },
  roads: { service: ['#353b44', '#1d2025'], minor: ['#3b424c', '#1d2025'], tertiary: ['#434b56', '#1d2025'], secondary: ['#4b5460', '#1d2025'], primary: ['#625b45', '#1d2025'], trunk: ['#86703c', '#1d2025'], motorway: ['#a08040', '#1d2025'] } };
// Largeur des routes au zoom 10 et au zoom 17.
const STYLE = { service: [.1, 5], minor: [.2, 11], tertiary: [.6, 14], secondary: [1, 17], primary: [1.4, 20], trunk: [1.9, 22], motorway: [2.3, 25] };
const FROM = { service: 14.500, minor: 12.500 };
const PLACES = { city: [5, 14, 20, '#26282c', 650], town: [9.3, 12.500, 16, '#3c4043', 600], village: [10.8, 12, 14, '#4d5156', 560], suburb: [11.6, 11.500, 14, '#6a7078', 600], quarter: [13.3, 11, 13, '#7a8087', 560], neighbourhood: [14.300, 11, 13, '#7a8087', 560], hamlet: [13.300, 11, 12.500, '#6a7078', 520] };
const FONT = '-apple-system, "Segoe UI", Roboto, sans-serif';

function draw(c, tiles, view, look) {
  const { g, size, left, top, w, h, ratio } = view, grow = (a, b) => a * (b / a) ** ((g - 10) / 7);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = look.ground;
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  c.lineCap = c.lineJoin = 'round';
  // Chaque dessin passe sur toutes les tuiles avant le suivant : les routes se rejoignent sans couture.
  const pass = (group, paint) => { for (const t of tiles) { const shape = t.tile.shapes[group]; if (!shape) continue; const k = size / UNIT * ratio; c.setTransform(k, 0, 0, k, (t.x * size - left) * ratio, (t.y * size - top) * ratio); paint(shape); } };
  const px = UNIT / size, stroke = (group, color, width, dash) => { c.strokeStyle = color; c.lineWidth = width * px; c.setLineDash(dash ? dash.map(d => d * px) : []); pass(group, s => c.stroke(s)); };
  for (const [group, color] of look.fills) { c.fillStyle = color; pass(group, s => c.fill(s)); }
  stroke('stream', look.fills.at(-1)[1], Math.max(.8, grow(.8, 5)));
  stroke('runway', look.air, grow(1.5, 26));
  if (g > 12.500) stroke('taxiway', look.air, grow(.4, 8));
  if (g > 14.700) { c.fillStyle = look.house[0]; pass('building', s => c.fill(s)); stroke('building', look.house[1], .7); }
  if (g > 14.800) stroke('path', look.path, 1.4, [4, 4]);
  const seen = ROADS.filter(r => g >= (FROM[r] ?? 0)), wide = r => Math.max(.5, grow(...STYLE[r]));
  for (const r of seen) for (const [group, k] of [[`${r}+`, .55], [r, 1]]) if (wide(r) > 1.2) stroke(group, look.roads[r][1], wide(r) * k + 1.5);
  for (const r of seen) for (const [group, k] of [[`${r}+`, .55], [r, 1]]) stroke(group, look.roads[r][0], wide(r) * k);
  if (g > 10) { stroke('rail', look.rail[0], g > 14 ? 2.4 : 1.2); if (g > 14) stroke('rail', look.rail[1], 1.2, [6, 6]); }
  c.setLineDash([]);

  /* Les noms, du plus important au moins important ; un nom qui en touche un autre n'est pas écrit. */
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const boxes = [], free = b => boxes.every(o => b[0] > o[2] || b[2] < o[0] || b[1] > o[3] || b[3] < o[1]);
  const write = (label, x, y, color) => { c.strokeStyle = look.halo; c.lineWidth = 3.2; c.strokeText(label, x, y); c.fillStyle = color; c.fillText(label, x, y); };
  const order = { city: 0, shield: 1, town: 2, station: 3, village: 4, suburb: 5, hamlet: 6, quarter: 7, neighbourhood: 8, street: 9 }, apart = new Map();
  const all = tiles.flatMap(t => t.tile.names.map(n => ({ ...n, t }))).sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9) || a.rank - b.rank);
  for (const n of all) {
    const spot = ([x, y]) => [(n.t.x + x / UNIT) * size - left, (n.t.y + y / UNIT) * size - top];
    if (n.kind === 'street') {
      if (g < 14.800) continue;
      const p = n.path.map(spot), steps = [0];
      for (let i = 1; i < p.length; i++) steps.push(steps[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      c.font = `500 11.500px ${FONT}`;
      const wide = c.measureText(n.name).width, long = steps.at(-1);
      if (long < wide + 12) continue;
      const along = d => { const i = Math.max(1, steps.findIndex(s => s >= d)), k = (d - steps[i - 1]) / (steps[i] - steps[i - 1] || 1); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k]; };
      const a = along((long - wide) / 2), b = along((long + wide) / 2), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, dx = Math.abs(a[0] - b[0]) / 2 + 6, dy = Math.abs(a[1] - b[1]) / 2 + 6, box = [x - dx, y - dy, x + dx, y + dy];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < wide * .96 || !free(box) || (apart.get(n.name) ?? []).some(q => Math.hypot(q[0] - x, q[1] - y) < 260)) continue;
      boxes.push(box);
      apart.set(n.name, [...(apart.get(n.name) ?? []), [x, y]]);
      let turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (Math.abs(turn) > Math.PI / 2) turn += Math.PI;
      c.save(); c.translate(x, y); c.rotate(turn); write(n.name, 0, 0, look.street); c.restore();
      continue;
    }
    const [x, y] = spot(n.at);
    if (x < -80 || y < -30 || x > w + 80 || y > h + 30) continue;
    if (n.kind === 'shield') {
      if (g < 9.500 || n.name.length > 5 || (apart.get(n.name) ?? []).some(q => Math.hypot(q[0] - x, q[1] - y) < 190)) continue;
      c.font = `700 10px ${FONT}`;
      const half = c.measureText(n.name).width / 2 + 4, box = [x - half, y - 7.500, x + half, y + 7.500];
      if (!free(box)) continue;
      boxes.push(box);
      apart.set(n.name, [...(apart.get(n.name) ?? []), [x, y]]);
      c.fillStyle = '#fff'; c.fillRect(box[0] - 1, box[1] - 1, half * 2 + 2, 17);
      c.fillStyle = '#c9372c'; c.fillRect(box[0], box[1], half * 2, 15);
      c.fillStyle = '#fff'; c.fillText(n.name, x, y + .5);
      continue;
    }
    if (n.kind === 'station') {
      if (g < 13.300) continue;
      c.font = `600 12px ${FONT}`;
      const half = c.measureText(n.name).width / 2, box = [x - Math.max(half, 9), y - 9, x + Math.max(half, 9), y + 25];
      if (!free(box)) continue;
      boxes.push(box);
      const [blue, inside, words] = look.station;
      c.fillStyle = inside; c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill();
      c.fillStyle = blue; c.beginPath(); c.arc(x, y, 7.500, 0, 7); c.fill();
      c.fillStyle = inside; c.fillRect(x - 3, y - 4, 6, 6.500); c.fillRect(x - 3.500, y + 3.300, 2, 1.500); c.fillRect(x + 1.500, y + 3.300, 2, 1.500);
      c.fillStyle = blue; c.fillRect(x - 2, y - 3, 4, 2.600);
      write(n.name, x, y + 18, words);
      continue;
    }
    const style = PLACES[n.kind];
    if (!style || g < style[0] || (n.kind === 'city' && g > 15)) continue;
    const fs = Math.min(style[2], style[1] + Math.max(0, g - style[0]) * .8 - (n.kind === 'city' ? Math.min(3, n.rank * .3) : 0));
    c.font = `${style[4]} ${fs.toFixed(1)}px ${FONT}`;
    const half = c.measureText(n.name).width / 2 + 5, box = [x - half, y - fs * .75, x + half, y + fs * .75];
    if (!free(box)) continue;
    boxes.push(box);
    write(n.name, x, y, look.names[n.kind] ?? style[3]);
  }
}

// Pendant un geste, l'image déjà dessinée suit le doigt ; elle est redessinée, nette, dès qu'il ralentit.
// broken : le service ne répond pas.
export function createPlan(box, broken, night) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d', { alpha: false });
  canvas.className = 'plan-art';
  box.append(canvas);
  let want = null, done = null, timer = 0, last = 0, bad = false;

  function needed({ cx, cy, scale, w, h }) {
    const g = Math.log2(scale / 256), z = Math.max(0, Math.min(DEEP, Math.floor(g - .5))), size = scale / 2 ** z, mx = w * EDGE, my = h * EDGE, left = cx * scale - w / 2 - mx, top = cy * scale - h / 2 - my, W = w + 2 * mx, H = h + 2 * my, list = [];
    for (let x = Math.floor(left / size); x * size < left + W; x++) for (let y = Math.max(0, Math.floor(top / size)); y * size < top + H && y < 2 ** z; y++) list.push({ x, y, id: `${z}/${x}/${y}` });
    return { g, size, left, top, w: W, h: H, mx, my, list };
  }
  function render() {
    timer = 0;
    if (bad || !canvas.isConnected || !want?.w) return;
    const now = want, view = needed(now);
    let waiting = 0;
    for (const t of view.list) {
      let entry = kept.get(t.id);
      if (!entry) {
        kept.set(t.id, entry = {});
        const mine = entry;
        load(t.id, mine).then(soon, () => { kept.delete(t.id); if (!done && !bad && canvas.isConnected) { bad = true; broken(); } });
      } else { kept.delete(t.id); kept.set(t.id, entry); } // la plus récente en dernier
      if (entry.tile) t.tile = entry.tile; else waiting++;
    }
    for (const id of kept.keys()) { if (kept.size <= 48) break; if (!view.list.some(t => t.id === id)) kept.delete(id); }
    // Tant que des tuiles arrivent, l'ancienne image reste, sauf si l'on n'a encore rien montré.
    if (waiting && done) return;
    const ready = view.list.filter(t => t.tile);
    if (!ready.length) return;
    const ratio = Math.min(2, devicePixelRatio || 1), [W, H] = [Math.round(view.w * ratio), Math.round(view.h * ratio)];
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; canvas.style.width = `${view.w}px`; canvas.style.height = `${view.h}px`; }
    draw(c, ready, { ...view, ratio }, night ? NIGHT : DAY);
    if (!waiting) done = { ...now, mx: view.mx, my: view.my };
    last = performance.now();
    move(waiting ? { ...now, mx: view.mx, my: view.my } : done);
  }
  const soon = (wait = 0) => { clearTimeout(timer); timer = setTimeout(render, typeof wait === 'number' ? wait : 0); };
  function move(from) {
    const k = want.scale / from.scale, x = (from.cx - want.cx) * want.scale + want.w / 2 - (from.w / 2 + from.mx) * k, y = (from.cy - want.cy) * want.scale + want.h / 2 - (from.h / 2 + from.my) * k;
    canvas.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${k})`;
  }
  return {
    place(cx, cy, scale, w, h) {
      want = { cx, cy, scale, w, h };
      if (!done) return soon();
      move(done);
      if (done.cx === cx && done.cy === cy && done.scale === scale && done.w === w && done.h === h) return;
      // Loin du dessin, on le refait sans attendre la fin du geste.
      const k = scale / done.scale, far = Math.abs(done.cx - cx) * scale > w * EDGE * .8 || Math.abs(done.cy - cy) * scale > h * EDGE * .8 || k > 1.7 || k < .75;
      if (far && performance.now() - last > 220) { if (!timer) soon(); return; }
      soon(far ? 60 : 130);
    },
  };
}
