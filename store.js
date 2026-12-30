// État partagé, enregistrement et petits outils d'affichage.
import * as L from './logic.js';

// Le numéro prévu. Les réglages affichent celui de GitHub (settings.js), et celui-ci seulement tant qu'il n'a pas pu être lu.
export const VERSION = '7.10';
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
  home: svg('<path d="M4 11.500 12 4.500l8 7M6 10v9h12v-9M10 19v-5h4v5"/>'),
  basket: svg('<path d="M4 9.500h16l-1.700 9.500H5.700zM8 9.500 11 4.500M16 9.500l-3-5M10 13v3M14 13v3"/>'),
  plane: svg('<path d="M20.500 3.500 3.500 10.500l6.500 3 3 6.500zM10 13.500l4.500-4.500"/>'),
  work: svg('<rect x="4" y="8" width="16" height="11.500" rx="2.500"/><path d="M9 8V6.500A1.500 1.500 0 0 1 10.500 5h3A1.500 1.500 0 0 1 15 6.500V8M4 13h16"/>'),
  people: svg('<circle cx="9" cy="9" r="3"/><path d="M3.500 19a5.500 5.500 0 0 1 11 0M15.500 6.300a3 3 0 0 1 0 5.400M17 14.300a5.500 5.500 0 0 1 3.500 4.700"/>'),
  wallet: svg('<path d="M17.500 8V6A1.500 1.500 0 0 0 16 4.500H6A2 2 0 0 0 4 6.500V17a2.500 2.500 0 0 0 2.500 2.500h12A1.500 1.500 0 0 0 20 18V9.500A1.500 1.500 0 0 0 18.500 8H5.500M16 13.800h.01"/>'),
  car: svg('<path d="M4 16.500v-4l2-5.500A1.500 1.500 0 0 1 7.400 6h9.200A1.500 1.500 0 0 1 18 7l2 5.500v4zM4.300 12h15.400M6 16.500v2M18 16.500v2M7.500 14.300h.01M16.500 14.300h.01"/>'),
  book: svg('<path d="M12 7c-2-1.500-5-1.800-8-1.500v12.500c3-.3 6 0 8 1.500 2-1.500 5-1.800 8-1.500V5.500C17 5.200 14 5.500 12 7zM12 7v12.500"/>'),
  tools: svg('<path d="M14 7.500a4 4 0 0 1 5-3.800l-2.300 2.300.3 2 2 .3L21 6a4 4 0 0 1-5.500 4.500L8 18.500a2 2 0 0 1-2.800-2.800L13.500 9A4 4 0 0 1 14 7.500z"/>'),
  gift: svg('<rect x="4" y="8.500" width="16" height="4" rx="1"/><path d="M5.500 12.500v7h13v-7M12 8.500v11M12 8.500C10 8.500 7.500 8 7.500 6S10.500 4 12 8.500zM12 8.500c2 0 4.500-.5 4.500-2.500S13.500 4 12 8.500z"/>'),
  star: svg('<path d="m12 4 2.500 5.100 5.600.8-4.100 4 1 5.600-5-2.600-5 2.600 1-5.600-4.100-4 5.600-.8z"/>'),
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
  bell: svg('<path d="M6.500 16.500V11a5.500 5.500 0 0 1 11 0v5.500l1.500 1.500H5zM10 20.500h4"/>'),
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
