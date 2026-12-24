// Les agendas externes : ceux synchronisés avec Proton et les fichiers .ics importés à la main.
// La tâche GitHub (.github/workflows/agenda.yml) dépose toutes les 10 minutes environ une copie chiffrée dans la branche
// « agenda » du dépôt ; seule la clé gardée sur cet appareil permet de la lire.

import { parseICS, eventsByDay, calendarName, calendarColor } from './ics.js';
import { addDays, uid } from './logic.js';

const STORE = 'kairo:agenda';
// La palette de Proton Calendar.
export const COLORS = ['#A839A4', '#0F735A', '#8080FF', '#936D58', '#3CBB3A', '#EC3E7C', '#F78400', '#179FD9', '#415DF0', '#DB60D6',
  '#BA1E55', '#C44800', '#1DA583', '#258723', '#0A77A6', '#5252CC', '#273EB2', '#B4A40E', '#807304', '#54473F'];

let data = read(); // { key, sealed, files: [{ id, name, text }], prefs: { [id]: { name, hidden } } }
let calendars = []; // [{ id, name, color, hidden, isFile, events }]
let days = {}, builtFor = '';

function read() {
  let d = {};
  try { d = JSON.parse(localStorage.getItem(STORE)) ?? {}; } catch { /* rien d'enregistré */ }
  // Avant les agendas multiples, un seul fichier était possible.
  const files = d.files ?? (d.file ? [{ id: 'f1', name: calendarName(d.file), text: d.file }] : []);
  return { key: d.key, sealed: d.sealed, files, prefs: d.prefs ?? {} };
}
function store(values) {
  const next = { ...data, ...values };
  localStorage.setItem(STORE, JSON.stringify(next)); // lève une erreur si c'est trop gros : data reste intact
  data = next;
}

export const status = { syncedAt: null, error: '' };
export const agendaKey = () => data.key ?? '';
export const list = () => calendars;
export const eventsOn = day => days[day] ?? [];

const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export function newKey() {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export const validKey = key => /^[\w-]{43}$/.test(key);

// https://pseudo.github.io/depot/ → fichier brut de la branche « agenda » du même dépôt.
function sourceURL() {
  const user = /^([\w-]+)\.github\.io$/.exec(location.hostname)?.[1];
  if (!user) return new URL('agenda.txt', location.href).href;
  const repo = location.pathname.split('/')[1] || location.hostname;
  return `https://raw.githubusercontent.com/${user}/${repo}/agenda/agenda.txt`;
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
      const { at, calendars: texts } = await open(data.sealed, data.key);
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
  store({ key: key || undefined, sealed: key === data.key ? data.sealed : undefined });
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
