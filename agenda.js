// Les agendas externes : ceux synchronisés avec Proton et les fichiers .ics importés à la main.
// La tâche GitHub (.github/workflows/agenda.yml) dépose toutes les 10 minutes environ une copie chiffrée dans la branche
// « agenda » du dépôt ; seule la clé gardée sur cet appareil permet de la lire.

import { parseICS, eventsByDay, calendarName, calendarColor } from './ics.js';
import { addDays, uid } from './logic.js';

const STORE = 'kairo:agenda';
// La palette de Proton Calendar.
export const COLORS = ['#A839A4', '#0F735A', '#8080FF', '#936D58', '#3CBB3A', '#EC3E7C', '#F78400', '#179FD9', '#415DF0', '#DB60D6',
  '#BA1E55', '#C44800', '#1DA583', '#258723', '#0A77A6', '#5252CC', '#273EB2', '#B4A40E', '#807304', '#54473F'];

let data = read(); // { key, pass, sealed, took, quote, files: [{ id, name, text }], prefs: { [id]: { name, hidden } } }
let calendars = []; // [{ id, name, color, hidden, isFile, events }]
let days = {}, builtFor = '';

function read() {
  let d = {};
  try { d = JSON.parse(localStorage.getItem(STORE)) ?? {}; } catch { /* rien d'enregistré */ }
  // Avant les agendas multiples, un seul fichier était possible.
  const files = d.files ?? (d.file ? [{ id: 'f1', name: calendarName(d.file), text: d.file }] : []);
  return { key: d.key, pass: d.pass, sealed: d.sealed, took: d.took, quote: d.quote, files, prefs: d.prefs ?? {} };
}
function store(values) {
  const next = { ...data, ...values };
  localStorage.setItem(STORE, JSON.stringify(next)); // lève une erreur si c'est trop gros : data reste intact
  data = next;
}

export const status = { syncedAt: null, error: '', asking: false, refused: '' }; // asking : lecture demandée à GitHub ; refused : pourquoi il a dit non
export const agendaKey = () => data.key ?? '';
// Le dernier cours reçu : { price, change en %, at, points }. Il arrive avec l'agenda, dans la même copie chiffrée.
export const quote = () => (data.key ? data.quote : null);
export const list = () => calendars;
export const allDays = () => days;
export const eventsOn = day => days[day] ?? [];

const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export function newKey() {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export const validKey = key => /^[\w-]{43}$/.test(key);

// https://pseudo.github.io/depot/ → fichier brut de la branche « agenda » du même dépôt.
export function repo() {
  const user = /^([\w-]+)\.github\.io$/.exec(location.hostname)?.[1];
  return user ? `${user}/${location.pathname.split('/')[1] || location.hostname}` : '';
}
const sourceURL = () => (repo() ? `https://raw.githubusercontent.com/${repo()}/agenda/agenda.txt` : new URL('agenda.txt', location.href).href);

/* ---------- Lecture à la demande : une clé GitHub, gardée sur cet appareil, lance la tâche « Agenda » ---------- */

export const hasPass = () => !!data.pass;
export const setPass = pass => { store({ pass: pass || undefined }); status.refused = ''; asked = 0; };
let asked = 0;
const api = (path, accept, options) => fetch(`https://api.github.com/repos/${repo() || 'local/local'}/${path}`,
  { ...options, headers: { Accept: accept, Authorization: `Bearer ${data.pass}` }, signal: AbortSignal.timeout?.(20000) });
// Le fichier brut peut dater de cinq minutes : on passe par l'API, toujours à jour.
async function latest() {
  try {
    const response = await api('contents/agenda.txt?ref=agenda', 'application/vnd.github.raw+json', { cache: 'no-cache' });
    return response.ok ? await response.text() : '';
  } catch { return ''; }
}
// Où en est la lecture : l'étape vient de GitHub ; entre deux étapes, la barre avance selon la durée de la dernière fois.
const STAGES = { ask: ['Demande à GitHub', 0, .1], queued: ['En attente chez GitHub', .1, .45], in_progress: ['Lecture de Proton', .3, .92], completed: ['Réception', .92, .97], done: ['Agenda à jour', 1, 1] };
let stage = 'ask';
export function progress(now = Date.now()) {
  const [label, low, high] = STAGES[stage], t = Math.max(0, now - asked) / (data.took || 45000);
  return { label, part: Math.min(high, Math.max(low, t < 1 ? t * .88 : .88 + .1 * (1 - Math.exp(1 - t)))) };
}
// L'état de la tâche lancée ; vrai si elle a échoué.
async function track() {
  try {
    const { workflow_runs: [run] } = await (await api('actions/workflows/agenda.yml/runs?event=workflow_dispatch&per_page=1', 'application/vnd.github+json', { cache: 'no-store' })).json();
    if (!run || Date.parse(run.created_at) < asked - 30000) return false; // celle d'avant
    stage = run.status === 'completed' || run.status === 'in_progress' ? run.status : 'queued';
    return run.status === 'completed' && run.conclusion !== 'success';
  } catch { return false; }
}
export const isStale = () => !!data.key && !!data.pass && !status.asking && Date.now() - Math.max(asked, status.syncedAt ?? 0) > 10 * 60000;
// Demande une lecture. Renvoie '' si GitHub accepte, sinon 'key', 'right', 'net' ou 'fail'.
let known = '';
export async function request() {
  status.asking = true;
  stage = 'ask';
  asked = Date.now();
  let why = '';
  try {
    known = await latest() || data.sealed;
    const { ok, status: code } = await api('actions/workflows/agenda.yml/dispatches', 'application/vnd.github+json', { method: 'POST', body: '{"ref":"main"}' });
    if (!ok) why = code === 401 ? 'key' : code === 403 || code === 404 ? 'right' : 'fail';
  } catch { why = 'net'; }
  status.refused = why;
  if (why) status.asking = false;
  return why;
}
// Attend la nouvelle copie, deux minutes au plus : true, false si elle tarde, 'failed' si GitHub a échoué.
export async function follow(today, first = 3000, step = 4000, tries = 30) {
  try {
    for (let i = 0; i < tries; i++) {
      await new Promise(r => setTimeout(r, i ? step : first));
      const failed = await track(), sealed = await latest();
      if (!sealed || sealed === known) { if (failed) return 'failed'; continue; }
      if (data.key) { store({ sealed, took: Math.min(120000, Math.max(8000, Date.now() - asked)) }); await show(today); }
      stage = 'done';
      return true;
    }
    return false;
  } finally { status.asking = false; }
}

async function open(sealed, key) {
  const all = bytes(sealed.trim());
  const secret = await crypto.subtle.importKey('raw', bytes(key), 'AES-GCM', false, ['decrypt']);
  const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, secret, all.slice(12));
  return JSON.parse(new TextDecoder().decode(clear));
}

function build(today) {
  builtFor = today;
  days = {};
  for (const c of calendars) {
    if (c.hidden) continue;
    for (const [day, events] of Object.entries(eventsByDay(c.events, addDays(today, -90), addDays(today, 400)))) {
      (days[day] ??= []).push(...events.map(e => ({ ...e, id: `${c.id}|${e.id}`, color: e.color || c.color, calendar: c.name })));
    }
  }
  for (const events of Object.values(days)) events.sort((a, b) => a.time.localeCompare(b.time));
}
export function rebuild(today) { if (builtFor !== today) build(today); }

async function show(today) {
  status.error = '';
  status.syncedAt = null;
  const sources = [];
  if (data.key && data.sealed) {
    try {
      const { at, calendars: texts, cours } = await open(data.sealed, data.key);
      if (Number.isFinite(cours?.price) && Number.isFinite(cours.change) && Date.parse(cours.at) && (cours.at !== data.quote?.at || (cours.points && !data.quote.points))) {
        // Le cours peut venir d'une source sans historique : on garde alors l'ancien.
        const points = Array.isArray(cours.points) ? cours.points.filter(p => /^\d{4}-\d\d-\d\d$/.test(p?.[0]) && Number.isFinite(p[1])) : data.quote?.points;
        store({ quote: { price: cours.price, change: cours.change, at: cours.at, ...(points ? { points } : {}) } });
      }
      texts.forEach((text, i) => sources.push({ id: `p${i}`, name: calendarName(text), text }));
      status.syncedAt = new Date(at);
    } catch { status.error = 'La clé ne correspond pas à celle enregistrée sur GitHub.'; }
  }
  for (const f of data.files) sources.push({ ...f, isFile: true });
  calendars = sources.map((s, i) => {
    let events = [];
    try { events = parseICS(s.text); } catch { status.error = `L'agenda ${i + 1} est illisible.`; }
    const pref = data.prefs[s.id] ?? {};
    return { id: s.id, name: pref.name || s.name || `Agenda ${i + 1}`, color: pref.color || calendarColor(s.text) || COLORS[i % COLORS.length], hidden: !!pref.hidden, isFile: !!s.isFile, events };
  });
  build(today);
}

export async function sync(today) {
  let missing = false;
  if (data.key) {
    try {
      const response = await fetch(sourceURL(), { cache: 'no-cache' });
      if (response.ok) store({ sealed: await response.text() });
      else missing = !data.sealed;
    } catch { /* hors ligne : on garde la dernière copie */ }
  }
  await show(today);
  if (missing) status.error = "Aucun agenda trouvé sur GitHub : la tâche « Agenda » n'a pas encore réussi.";
}

export function setKey(key, today) {
  store({ key: key || undefined, ...(key ? {} : { pass: undefined }), sealed: key === data.key ? data.sealed : undefined });
  return sync(today);
}

// Réimporter un agenda du même nom le remplace.
export async function importFile(text, fileName, today) {
  parseICS(text);
  const name = calendarName(text) || fileName.replace(/\.ics$/i, '');
  const same = data.files.find(f => f.name === name);
  store({ files: same ? data.files.map(f => (f === same ? { ...f, text } : f)) : [...data.files, { id: `f${uid()}`, name, text }] });
  await show(today);
}
export function removeFile(id, today) {
  store({ files: data.files.filter(f => f.id !== id) });
  return show(today);
}
export function setPref(id, values, today) {
  store({ prefs: { ...data.prefs, [id]: { ...data.prefs[id], ...values } } });
  Object.assign(calendars.find(c => c.id === id), values);
  build(today);
}

export const start = today => show(today);
