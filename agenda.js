// L'agenda externe. La tâche GitHub (.github/workflows/agenda.yml) dépose chaque heure une copie chiffrée
// dans la branche « agenda » du dépôt ; seule la clé gardée sur cet appareil permet de la lire.

import { parseICS, eventsByDay } from './ics.js';
import { addDays } from './logic.js';

const STORE = 'kairo:agenda';
const read = () => { try { return JSON.parse(localStorage.getItem(STORE)) ?? {}; } catch { return {}; } };
let data = read(); // { key, sealed, file, fileOn }
let parsed = [], days = {}, builtFor = '';

export const status = { syncedAt: null, error: '' };
export const agendaKey = () => data.key ?? '';
export const importedOn = () => data.fileOn ?? '';
export const eventsOn = day => days[day] ?? [];

const store = values => { data = { ...data, ...values }; localStorage.setItem(STORE, JSON.stringify(data)); };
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

export function rebuild(today) {
  if (builtFor === today) return;
  builtFor = today;
  days = eventsByDay(parsed, addDays(today, -90), addDays(today, 400));
}

async function show(today) {
  status.error = '';
  status.syncedAt = null;
  parsed = [];
  try {
    if (data.key && data.sealed) {
      const { at, calendars } = await open(data.sealed, data.key);
      parsed = calendars.flatMap(parseICS);
      status.syncedAt = new Date(at);
    } else if (data.file) parsed = parseICS(data.file);
  } catch { status.error = 'La clé ne correspond pas à celle enregistrée sur GitHub.'; }
  builtFor = '';
  rebuild(today);
}

export async function sync(today) {
  if (data.key) {
    try {
      const response = await fetch(sourceURL(), { cache: 'no-cache' });
      if (response.ok) store({ sealed: await response.text() });
      else if (!data.sealed) {
        await show(today);
        status.error = "Aucun agenda trouvé sur GitHub : la tâche « Agenda » n'a pas encore tourné.";
        return;
      }
    } catch { /* hors ligne : on garde la dernière copie */ }
  }
  await show(today);
}

export function setKey(key, today) {
  store({ key: key || undefined, sealed: undefined });
  return sync(today);
}

export async function importFile(text, today) {
  parseICS(text);
  store({ file: text, fileOn: today });
  await show(today);
}
export function forgetFile(today) {
  store({ file: undefined, fileOn: undefined });
  return show(today);
}

export const start = today => show(today);
