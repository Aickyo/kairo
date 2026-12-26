// Prochains RER B à Villeparisis, par le service officiel d'Île-de-France Mobilités (PRIM).
// La clé personnelle reste sur l'appareil : jamais dans le code, ni dans la copie de sauvegarde.
import * as L from './logic.js';
import { app, $, esc } from './store.js';
import { calm } from './motion.js';

const STORE = 'kairo:rer', KEY = 'kairo:prim', FRESH = 50000, CALM = 10 * 60000, OLD = 5 * 60000;
const API = 'https://prim.iledefrance-mobilites.fr/marketplace/', LINE = 'v2/navitia/lines/line:IDFM:C01743/line_reports';
// La gare a plusieurs codes : la zone des trains d'abord, puis le pôle entier. On garde celui qui répond.
const STOPS = ['STIF:StopArea:SP:46725:', 'STIF:StopArea:SP:68916:'];
let cache = null, busy = false, failed = ''; // '', 'key', 'limit' ou 'net'
let pause = 0; // clé refusée ou limite atteinte : on laisse le service tranquille 10 minutes
let key = localStorage.getItem(KEY) ?? '';
try { cache = JSON.parse(localStorage.getItem(STORE)); } catch { /* rien en mémoire */ }
const keep = () => { try { localStorage.setItem(STORE, JSON.stringify(cache)); } catch { /* stockage plein : on garde en mémoire */ } };

export const way = () => (cache?.way === 'mitry' ? 'mitry' : 'paris');
export function setWay(to) { cache = { ...cache, way: to }; keep(); }
export const wayName = (to = way()) => (to === 'mitry' ? 'Mitry' : 'Paris');
export const trains = () => L.nextTrains(cache?.list, way(), Date.now());
export const alerts = () => (cache?.alerts ?? []).filter(a => a.on.some(([from, to]) => from <= Date.now() && Date.now() < to));
export const clock = ms => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
export const isOld = () => !!cache?.at && Date.now() - cache.at > OLD;
export const readAt = () => (cache?.at ? clock(cache.at) : '');

export const hasKey = () => !!key;
export function setKey(value) {
  key = value;
  failed = '';
  cache = { way: way() };
  try { if (key) localStorage.setItem(KEY, key); else localStorage.removeItem(KEY); } catch { /* stockage plein : on garde en mémoire */ }
  keep();
}
export const problemNow = () => failed;

export async function ask(path) {
  const response = await fetch(API + path, { headers: { apikey: key }, signal: AbortSignal.timeout?.(12000) });
  if (response.ok) return response.json();
  const said = await response.json().catch(() => null);
  throw Object.assign(new Error('PRIM'), { id: said?.error?.id, why: { 401: 'key', 403: 'key', 429: 'limit' }[response.status] ?? 'net' });
}
async function askTrains() {
  let list = null, stop = '', error = null;
  for (const id of new Set([cache?.stop, ...STOPS].filter(Boolean))) {
    try {
      const found = L.readTrains(await ask(`stop-monitoring?MonitoringRef=${encodeURIComponent(id)}`));
      if (found?.length) return { list: found, stop: id };
      if (found) list ??= found;
    } catch (e) { if (e.why !== 'net') throw e; error = e; }
  }
  if (!list) throw error ?? Object.assign(new Error('PRIM'), { why: 'net' });
  return { list, stop };
}
async function askAlerts() {
  if (cache?.told && Date.now() - cache.told < CALM) return;
  try { cache = { ...cache, alerts: L.readAlerts(await ask(LINE)), told: Date.now() }; } catch { /* les horaires suffisent */ }
}

// Renvoie true s'il faut redessiner.
export async function refreshTrains(force = false) {
  if (!key || busy || (!force && (Date.now() < pause || (cache?.at && Date.now() - cache.at < FRESH)))) return false;
  busy = true;
  const used = key;
  try {
    const found = await askTrains();
    if (used === key) { cache = { ...cache, ...found, stop: found.stop || cache?.stop, at: Date.now() }; await askAlerts(); failed = ''; keep(); }
  } catch (e) { if (used === key) { failed = e.why ?? 'net'; pause = failed === 'net' ? 0 : Date.now() + CALM; } } finally { busy = false; }
  return true;
}

/* ---------- Le panneau ---------- */

// Le <u> invisible donne à chaque case la largeur de sa lettre : la destination s'écrit comme un mot normal.
const flaps = (name, text) => `<span class="flaps" data-flaps="${name}">${[...text].map(c => (c === ':' ? '<em>:</em>' : `<i><b>${esc(c)}</b><b>${esc(c)}</b><u>${esc(c)}</u></i>`)).join('')}</span>`;
export const state = t => (t.off ? 'Supprimé' : t.late > 0 ? `Retard ${t.late} min` : t.live ? "À l'heure" : 'Horaire prévu');
const SWAP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 19V5M4.500 8.500 8 5l3.500 3.500M16 5v14M12.500 15.500 16 19l3.500-3.500"/></svg>';

export function trainBoard() {
  const list = trains(), t = list.find(x => !x.off), after = t ? list.slice(list.indexOf(t) + 1, list.indexOf(t) + 3) : [], min = t ? L.minutesTo(t.at, Date.now()) : 0;
  const info = !t ? '' : isOld() ? `<span class="old">Horaires de ${readAt()}</span>` : `<span class="${t.late > 0 ? 'late' : t.live ? 'live' : ''}">${state(t)}</span>`;
  const wait = !t ? '' : min < 1 ? '<strong class="now">Départ</strong>' : min < 60 ? `<strong>${flaps('min', String(min))}<small>min</small></strong>` : `<strong class="far">${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}</strong>`;
  const label = t ? `Prochain RER B vers ${wayName()} : ${clock(t.at)}, ${esc(t.to)}, dans ${min} minutes, ${state(t)}${t.track ? `, voie ${esc(t.track)}` : ''}. Voir les prochains départs` : '';
  const [text, note, act] = t ? [t.to, '', 'trains'] : !key ? ['À brancher', 'Touche pour ajouter ta clé', 'train-key']
    : failed === 'key' ? ['Clé refusée', 'Touche pour la corriger', 'train-key'] : failed === 'limit' ? ['En pause', 'Limite du jour atteinte', 'train-retry']
    : failed ? ['Hors ligne', 'Touche pour réessayer', 'train-retry'] : cache?.at ? ['Pas de départ', 'Touche pour chercher un trajet', 'trip'] : ['Un instant', 'Lecture des horaires…', 'train-retry'];
  return `<section class="board" data-k="board" aria-label="RER B à Villeparisis">
    <div class="board-top"><b class="line-b">B</b><h2>Villeparisis</h2>${alerts().length ? '<span class="alert">Trafic perturbé</span>' : ''}<button type="button" data-act="train-way" aria-label="Vers ${wayName()}. Changer de sens">${wayName()}${SWAP}</button></div>
    <button type="button" class="board-main" data-act="${act}" aria-label="${label || `${text}. ${note}`}">
      <span class="board-time">${flaps('time', t ? clock(t.at) : '--:--')}${wait}</span>
      ${flaps('dest', text)}
      <span class="board-info">${t ? `${t.track ? `<b>Voie ${esc(t.track)}</b>` : ''}${info}<span class="then">${after.map(x => (x.off ? `<s>${clock(x.at)}</s>` : clock(x.at))).join('<u></u>')}</span>` : `<span>${note}</span>`}</span>
    </button></section>`;
}

/* ---------- Les palettes qui tournent ---------- */

const WHEEL = 'ABCDEFGHIJKLMNOPRSTUV', DIGITS = '0123456789';
let last = {}, from = {}, until = 0, run = 0;

const letter = (cell, i, c) => { cell.children[i].textContent = c; };
async function turn(cell, old, now, delay, mine) {
  const wheel = /\d/.test(now) ? DIGITS : now === now.toLowerCase() ? WHEEL.toLowerCase() : WHEEL, steps = [...Array(2 + Math.floor(Math.random() * 3))].map(() => wheel[Math.floor(Math.random() * wheel.length)]).concat(now);
  const [hi, lo] = cell.children, half = (part, c) => { const el = part.cloneNode(); el.textContent = c; el.className = 'flap'; cell.append(el); return el; };
  letter(cell, 0, old); letter(cell, 1, old);
  await new Promise(r => setTimeout(r, delay));
  for (const next of steps) {
    if (mine !== run || !cell.isConnected) return;
    const top = half(hi, old), low = half(lo, next);
    low.style.clipPath = 'inset(50% -6px 0)';
    top.style.clipPath = 'inset(0 -6px 50%)';
    letter(cell, 0, next);
    top.animate([{ transform: 'perspective(160px) rotateX(0)' }, { transform: 'perspective(160px) rotateX(-90deg)' }], { duration: 65, easing: 'ease-in', fill: 'forwards' });
    low.animate([{ transform: 'perspective(160px) rotateX(90deg)' }, { transform: 'perspective(160px) rotateX(0)' }], { duration: 65, delay: 65, easing: 'ease-out', fill: 'both' });
    await new Promise(r => setTimeout(r, 135));
    letter(cell, 1, next);
    top.remove(); low.remove();
    old = next;
  }
}
// Après chaque rendu : seules les lettres qui changent tournent. fresh : on arrive sur l'accueil, tout tourne.
const read = spans => Object.fromEntries(spans.map(s => [s.dataset.flaps, [...s.querySelectorAll('i')].map(i => i.firstChild.textContent)])), boards = () => [...document.querySelectorAll('#view .flaps')];
// Les palettes déjà à l'écran à l'ouverture ne tournent que si elles changent.
export const holdBoard = () => { last = read(boards()); };
export function turnBoard(fresh) {
  const spans = boards(), now = read(spans);
  // Un rendu pendant le mouvement : on le reprend au lieu de le couper net.
  const before = fresh ? {} : Date.now() < until ? from : last;
  last = now;
  from = before;
  if (!spans.length || calm.matches) return;
  const mine = ++run;
  let moved = false;
  for (const s of spans) [...s.querySelectorAll('i')].forEach((cell, i) => {
    const c = now[s.dataset.flaps][i], old = before[s.dataset.flaps]?.[i] ?? ' ';
    if (c === old) return;
    moved = true;
    turn(cell, old, c, i * 38, mine);
  });
  if (moved) until = Date.now() + 1300;
}
