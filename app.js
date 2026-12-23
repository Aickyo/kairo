// Démarrage : rendu, navigation, gestes et rappels.
import * as L from './logic.js';
import * as agenda from './agenda.js';
import { app, $, commit, toast, ICON } from './store.js';
import { viewToday, viewCalendar, viewTasks, viewRoutines } from './views.js';
import { SHEET_ACTIONS, addHere, editItem, openWelcome, refreshSheet, tomorrow, skipKeys } from './sheets.js';
import { createHero } from './hero.js';

const hero = createHero();
const VIEWS = { today: viewToday, calendar: viewCalendar, tasks: viewTasks, routines: viewRoutines };
const TABS = [['today', 'Accueil'], ['calendar', 'Calendrier'], ['tasks', 'Tâches'], ['routines', 'Routines']];

app.render = function render() {
  const link = ([id, label]) => `<button type="button" data-act="tab" data-tab="${id}"${app.tab === id ? ' aria-current="page"' : ''}>${ICON[id]}<span>${label}</span></button>`;
  $('#nav').innerHTML = `<b class="logo">Kairo</b>${TABS.slice(0, 2).map(link).join('')}
    <button type="button" class="fab" data-act="add" aria-label="Ajouter">${ICON.plus}<span>Ajouter</span></button>${TABS.slice(2).map(link).join('')}`;

  // On garde le focus clavier et les sections dépliées d'un rendu à l'autre.
  const focus = document.activeElement?.closest?.('#view [data-act]');
  const same = focus && `#view [data-act="${focus.dataset.act}"]${['key', 'day', 'step', 'id', 'list'].filter(k => focus.dataset[k]).map(k => `[data-${k}="${CSS.escape(focus.dataset[k])}"]`).join('')}`;
  const opened = [...document.querySelectorAll('#view details[open]')].map(d => d.dataset.keep);
  if (app.list && !L.SMART.includes(app.list) && ![...app.state.areas, ...app.state.projects].some(x => x.id === app.list)) app.list = null;
  $('#view').innerHTML = VIEWS[app.tab]();
  for (const d of document.querySelectorAll('#view details')) d.open = opened.includes(d.dataset.keep);
  if (same) $(same)?.focus({ preventScroll: true });
  const slot = $('.hero');
  if (slot) { slot.prepend(hero.canvas); hero.draw(); }
  refreshSheet();
};

app.onSave = function updateBadge() {
  if (!('setAppBadge' in navigator)) return;
  const { done, total } = L.progress(app.state, app.today, app.today);
  navigator.setAppBadge(total - done).catch(() => {});
};

const go = change => { change(); app.render(); scrollTo(0, 0); };

const ACTIONS = {
  ...SHEET_ACTIONS,
  tab: el => go(() => { app.tab = el.dataset.tab; app.list = null; }),
  open: el => go(() => { app.tab = 'tasks'; app.list = el.dataset.list; }),
  'close-list': () => go(() => { app.list = null; }),
  add: () => addHere(),
  'cal-toggle': el => {
    const c = agenda.list().find(x => x.id === el.dataset.id);
    agenda.setPref(c.id, { hidden: !c.hidden }, app.today);
    app.render();
  },
  edit: el => editItem(el.dataset.kind, el.dataset.id),
  toggle: el => {
    const { kind, id, key, day } = el.dataset;
    const before = L.progress(app.state, app.today, app.today).done;
    L.toggle(app.state, kind, id, key, day, new Date());
    navigator.storage?.persist?.();
    commit();
    if (L.progress(app.state, app.today, app.today).done > before) hero.flow();
  },
  accept: () => { L.applySuggestion(app.state, L.suggestion(app.state, app.today), app.today); commit(); toast('Horaire décalé'); },
  dismiss: () => { app.state.dismissed[L.suggestion(app.state, app.today).key] = app.today; commit(); },
  day: el => { app.selected = el.dataset.day; app.render(); },
  month: el => { const d = L.toDate(`${app.month}-01`); d.setMonth(d.getMonth() + Number(el.dataset.step)); app.month = L.dayKey(d).slice(0, 7); app.render(); },
  now: () => { app.selected = app.today; app.month = app.today.slice(0, 7); app.render(); },
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) ACTIONS[el.dataset.act](el);
});

/* ---------- Glisser une ligne vers la gauche ---------- */

const REACH = 96;
let drag = null, swallow = false;
const view = $('#view');

view.addEventListener('pointerdown', e => {
  const line = e.target.closest('[data-swipe]');
  swallow = false;
  if (line && e.isPrimary && e.button === 0) drag = { line, inner: line.querySelector('.row-in'), x: e.clientX, y: e.clientY, dx: 0, on: false };
});
view.addEventListener('pointermove', e => {
  if (!drag || !e.isPrimary) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.on) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
    if (dx > -10) return;
    drag.on = true;
    drag.line.classList.add('dragging');
    drag.line.setPointerCapture(e.pointerId);
  }
  drag.dx = Math.min(0, dx);
  drag.inner.style.transform = `translateX(${drag.dx}px)`;
  drag.line.classList.toggle('ready', drag.dx < -REACH);
});
function release(e) {
  if (!drag) return;
  const { line, inner, dx, on } = drag;
  drag = null;
  if (!on) return;
  swallow = true;
  setTimeout(() => { swallow = false; }, 50);
  line.classList.remove('dragging', 'ready');
  inner.style.transform = '';
  if (e.type !== 'pointerup' || dx > -REACH) return;
  if (line.dataset.swipe === 'tomorrow') tomorrow(line.dataset.id); else skipKeys(line.dataset.id, [line.dataset.key]);
}
view.addEventListener('pointerup', release);
view.addEventListener('pointercancel', release);
// Le clic qui suit un glissement ne doit pas ouvrir la fiche.
view.addEventListener('click', e => { if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false; } }, true);

/* ---------- Horloge et rappels ---------- */

let lastMinute = L.nowTime(new Date()), lastSync = 0;

async function syncAgenda() {
  if (!agenda.agendaKey() || Date.now() - lastSync < 15 * 60000) return;
  lastSync = Date.now();
  await agenda.sync(app.today);
  if (!drag) app.render();
}

function tick() {
  const now = new Date(), time = L.nowTime(now), day = L.dayKey(now);
  if (day !== app.today) {
    if (app.selected === app.today) { app.selected = day; app.month = day.slice(0, 7); }
    app.today = day;
    lastMinute = '';
    agenda.rebuild(day);
    app.render();
    app.onSave();
  }
  if (time === lastMinute) return;
  // Au retour d'une mise en veille, on ne rejoue que les 10 dernières minutes.
  const since = L.toTime(Math.max(0, L.toMinutes(time) - 10));
  const isDue = at => at && at <= time && at > lastMinute && at >= since;
  const due = [...L.occurrences(app.state, day, day).filter(o => !o.done && !o.skipped), ...agenda.eventsOn(day)].filter(o => isDue(o.time));
  lastMinute = time;
  if (app.tab === 'today' && !drag && !$('#sheet').open) app.render();
  syncAgenda();
  if (!due.length) return;
  const text = due.map(o => o.title).join(', ');
  toast(`${due[0].time} · ${text}`);
  if ('Notification' in window && Notification.permission === 'granted') {
    navigator.serviceWorker?.ready.then(r => r.showNotification(text, { body: due[0].time, icon: 'icons/icon-192.png', tag: `kairo-${time}` })).catch(() => {});
  }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
setInterval(tick, 15000);

/* ---------- Démarrage ---------- */

app.render();
app.onSave();
if (!app.state.ready) openWelcome();
agenda.start(app.today).then(() => { app.render(); return syncAgenda(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
