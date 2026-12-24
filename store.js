// État partagé, enregistrement et petits outils d'affichage.
import * as L from './logic.js';

const STORE = 'kairo:v1';
export const $ = selector => document.querySelector(selector);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

const today = L.dayKey(new Date());
export const app = {
  state: load(), today,
  tab: 'today', list: null, trail: [], // liste ouverte dans Tâches, et celles d'où l'on vient
  month: today.slice(0, 7),
  render() {}, onSave() {},
};

function load() {
  try {
    const raw = localStorage.getItem(STORE);
    return raw ? L.normalize(JSON.parse(raw)) : L.emptyState();
  } catch {
    // Données illisibles : on les met de côté plutôt que de les écraser.
    try { localStorage.setItem(`${STORE}:illisible`, localStorage.getItem(STORE)); } catch { /* stockage indisponible */ }
    return L.emptyState();
  }
}
export function commit() { save(); app.render(); }
export function save() {
  try { localStorage.setItem(STORE, JSON.stringify(app.state)); }
  catch { toast('Enregistrement impossible : le stockage du téléphone est plein ou bloqué.'); }
  app.onSave();
}
export const snapshot = () => JSON.stringify(app.state);
export function undoTo(before) { return () => { app.state = L.normalize(JSON.parse(before)); commit(); }; }
addEventListener('storage', e => { if (e.key === STORE) { app.state = load(); app.render(); } });

let toastTimer;
export function toast(text, undo) {
  const el = $('#toast');
  // Une feuille modale passe au-dessus de tout : le message doit vivre dedans pour rester visible.
  const sheet = $('#sheet');
  (sheet.open ? sheet : document.body).append(el);
  el.innerHTML = `<span>${esc(text)}</span>${undo ? '<button type="button">Annuler</button>' : ''}`;
  if (undo) el.querySelector('button').onclick = () => { undo(); el.classList.remove('show'); };
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), undo ? 6000 : 4500);
}

const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const ICON = {
  today: svg('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>'),
  calendar: svg('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>'),
  tasks: svg('<path d="M10 6h10M10 12h10M10 18h10M3.5 6l1.3 1.3L7.2 5M3.5 12l1.3 1.3L7.2 11M3.5 18l1.3 1.3L7.2 17"/>'),
  routines: svg('<path d="M4 11a8 8 0 0 1 14-4.5L20 8M20 4v4h-4M20 13a8 8 0 0 1-14 4.500L4 16M4 20v-4h4"/>'),
  sync: svg('<path d="M19 12a7 7 0 0 1-12.500 4.300M5 12a7 7 0 0 1 12.500-4.300M17.800 4v4h-4M6.200 20v-4h4"/>'),
  moon: svg('<path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z"/>'),
  drop: svg('<path d="M12 3.500s6 6.300 6 10.700a6 6 0 0 1-12 0c0-4.400 6-10.700 6-10.700z"/>'),
  footsteps: svg('<path d="M8.200 3.500c1.700 0 2.700 1.700 2.700 4 0 2-.9 4-2.500 4S5.500 9.700 5.500 7.500s1-4 2.700-4zM6.500 14h3.200v.9a1.600 1.600 0 0 1-3.200 0zM15.800 7.500c-1.700 0-2.700 1.700-2.700 4 0 2 .9 4 2.500 4s2.900-1.800 2.900-4-1-4-2.700-4zM14.300 18h3.200v.9a1.600 1.600 0 0 1-3.200 0z"/>'),
  health: svg('<path d="M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z"/>'),
  scale: svg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 10a5.500 5.500 0 0 1 8 0l-2.500 2.500h-3zM12 9.500l1-1.500"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  check: svg('<path d="m6.500 12.500 3.500 3.500 7.500-8"/>'),
  prev: svg('<path d="m14.500 6-6 6 6 6"/>'),
  next: svg('<path d="m9.500 6 6 6-6 6"/>'),
  close: svg('<path d="m7 7 10 10M17 7 7 17"/>'),
  settings: svg('<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.500"/><circle cx="8" cy="16" r="2.500"/>'),
  planned: svg('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4M8 14h3M8 17h6"/>'),
  urgent: svg('<path d="M12 4v10M12 18.500v.5"/>'),
  all: svg('<path d="M5 13h4l1.500 2.500h3L15 13h4M5 13l2.500-7h9l2.500 7v5a1.500 1.500 0 0 1-1.500 1.500h-11A1.500 1.500 0 0 1 5 18z"/>'),
  someday: svg('<rect x="4" y="5" width="16" height="4" rx="1.500"/><path d="M5.500 9v8.500A1.500 1.500 0 0 0 7 19h10a1.500 1.500 0 0 0 1.500-1.500V9M10 13h4"/>'),
  done: svg('<circle cx="12" cy="12" r="8"/><path d="m8.500 12.300 2.500 2.500 4.500-5"/>'),
  inbox: svg('<path d="M4 13h4l1.500 3h5l1.500-3h4M4 13v5a1.500 1.500 0 0 0 1.500 1.500h13A1.500 1.500 0 0 0 20 18v-5M12 4v7M9 8.500l3 3 3-3"/>'),
  area: svg('<path d="M12 3.500 19.500 7.500v9L12 20.500 4.500 16.500v-9zM4.700 8.700 12 12.500l7.300-3.800"/>'),
  more: svg('<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="3"/>'),
  undo: svg('<path d="M9 6 4.500 10.500 9 15M5 10.500h8a6 6 0 0 1 6 6V18"/>'),
  alarm: svg('<circle cx="12" cy="13" r="6.500"/><path d="M12 9.500V13l2 1.500M4.500 7 7 4.800M19.500 7 17 4.800"/>'),
  down: svg('<path d="m6 9.500 6 6 6-6"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  search: svg('<circle cx="11" cy="11" r="6"/><path d="m15.500 15.500 4 4"/>'),
  steps: svg('<path d="M10 6.500h10M10 12h10M10 17.500h10M5 6.500h.01M5 12h.01M5 17.500h.01" /><path d="M5 6.500h.01M5 12h.01M5 17.500h.01" stroke-width="3.500"/>'),
  flag: svg('<path d="M6 20V4.500h11.500L15 8.500l2.500 4H6"/>'),
  folder: svg('<path d="M4 17V7a1.500 1.500 0 0 1 1.500-1.500h4l2 2.500h7A1.500 1.500 0 0 1 20 9.500V17a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 17z"/>'),
  trash: svg('<path d="M5 7h14M9.500 7V4.500h5V7M7 7l.8 12.500h8.400L17 7M10.500 10.500v5.500M13.500 10.500v5.500"/>'),
  filter: svg('<path d="M4 7h16M7 12h10M10 17h4"/>'),
  eye: svg('<path d="M3 12s3.300-6 9-6 9 6 9 6-3.300 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.600"/>'),
  pin: svg('<path d="M12 20.500s6.500-5.500 6.500-10.500a6.500 6.500 0 0 0-13 0c0 5 6.500 10.500 6.500 10.500z"/><circle cx="12" cy="10" r="2.300"/>'),
  link: svg('<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>'),
  note: svg('<path d="M7 4h7l4 4v12H7zM10 12h5M10 16h5"/>'),
};

export const NO_LIST = 'Aucune liste';
export const LISTS = {
  all: 'Toutes', today: "Aujourd'hui", urgent: 'Urgentes', done: 'Terminées',
};
