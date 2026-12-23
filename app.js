// Démarrage : rendu, navigation, gestes et rappels.
import * as L from './logic.js';
import * as agenda from './agenda.js';
import { app, $, commit, save, toast, snapshot, undoTo, ICON } from './store.js';
import { viewCalendar, viewRoutines } from './views.js';
import { viewTasks, startEdit, finishEdit, keepEdit, editing, clearSearch, growAll, EDIT_ACTIONS } from './tasks.js';
import { viewToday } from './home.js';
import { viewSettings } from './settings.js';
import { refreshWeather } from './weather.js';
import { SHEET_ACTIONS, addHere, editItem, openWelcome, refreshSheet, tomorrow, skipKeys } from './sheets.js';
import { createHero } from './hero.js';

const hero = createHero();
const VIEWS = { today: viewToday, calendar: viewCalendar, tasks: viewTasks, routines: viewRoutines, settings: viewSettings };
const TABS = [['today', 'Accueil'], ['calendar', 'Calendrier'], ['tasks', 'Tâches'], ['settings', 'Réglages']];
const calm = matchMedia('(prefers-reduced-motion: reduce)');

app.render = function render() {
  const link = ([id, label]) => `<button type="button" data-act="tab" data-tab="${id}"${(app.tab === 'routines' ? 'settings' : app.tab) === id ? ' aria-current="page"' : ''}>${ICON[id]}<span>${label}</span></button>`;
  $('#nav').innerHTML = `<b class="logo">Kairo</b>${TABS.slice(0, 2).map(link).join('')}
    <button type="button" class="fab" data-act="add" aria-label="Ajouter">${ICON.plus}<span>Ajouter</span></button>${TABS.slice(2).map(link).join('')}`;

  // On garde le focus clavier et les sections dépliées d'un rendu à l'autre.
  const focus = document.activeElement?.closest?.('#view [data-act]');
  const same = focus && `#view [data-act="${focus.dataset.act}"]${['key', 'day', 'step', 'id', 'list', 'by', 'ml'].filter(k => focus.dataset[k]).map(k => `[data-${k}="${CSS.escape(focus.dataset[k])}"]`).join('')}`;
  const typing = document.activeElement?.matches?.('#view input, #view textarea') ? document.activeElement : null;
  const levels = new Map([...document.querySelectorAll('#view [data-fill]')].map(x => [x.dataset.fill, x.style.getPropertyValue('--p')]));
  const scrolls = new Map([...document.querySelectorAll('#view [data-scroll]')].map(x => [x.dataset.scroll, x.scrollLeft]));
  const opened = [...document.querySelectorAll('#view details[open]')].map(d => d.dataset.keep);
  if (app.list && !L.SMART.includes(app.list) && ![...app.state.areas, ...app.state.projects].some(x => x.id === app.list)) app.list = null;
  $('#view').innerHTML = VIEWS[app.tab]();
  for (const d of document.querySelectorAll('#view details')) d.open = opened.includes(d.dataset.keep);
  // Une saisie en cours survit au rendu ; les jauges glissent de l'ancien niveau au nouveau.
  const field = typing?.id && document.getElementById(typing.id);
  if (field) {
    const { selectionStart: a, selectionEnd: b } = typing;
    field.value = typing.value;
    field.focus({ preventScroll: true });
    try { field.setSelectionRange(a, b); } catch { /* champ sans curseur : date, heure */ }
  }
  growAll();
  for (const x of document.querySelectorAll('#view [data-fill]')) {
    const from = levels.get(x.dataset.fill), to = x.style.getPropertyValue('--p');
    if (from && from !== to && !calm.matches) x.animate([{ '--p': from }, { '--p': to }], { duration: 500, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  for (const x of document.querySelectorAll('#view [data-scroll]')) x.scrollLeft = scrolls.get(x.dataset.scroll) ?? (x.querySelector('[data-first]')?.offsetLeft ?? 0) - 16;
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

// Changer d'écran : le nouveau arrive de la droite, un retour vient de la gauche.
function go(change, from = 0) {
  change();
  clearSearch();
  app.render();
  scrollTo(0, 0);
  if (from && !calm.matches) $('#view').firstElementChild.animate([{ transform: `translateX(${from}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
}

// Une tâche cochée reste visible un instant, le temps de se raviser, puis s'en va.
let settle = 0;
function settleRows() {
  clearTimeout(settle);
  settle = setTimeout(() => {
    if (drag || editing()) return settleRows();
    document.querySelectorAll('#view .settling').forEach(x => x.classList.add('leaving'));
    settle = setTimeout(app.render, 300);
  }, 1100);
}

function changeMonth(step) {
  const d = L.toDate(`${app.month}-01`);
  d.setMonth(d.getMonth() + step);
  app.month = L.dayKey(d).slice(0, 7);
  app.render();
}

const ACTIONS = {
  ...SHEET_ACTIONS, ...EDIT_ACTIONS,
  tab: el => go(() => { app.tab = el.dataset.tab; app.list = null; }),
  open: el => go(() => { app.tab = 'tasks'; app.list = el.dataset.list; }, el.closest('.bar-top') ? -40 : 40),
  'close-list': () => go(() => { app.list = null; }, -40),
  add: () => (app.tab === 'tasks' && app.list && app.list !== 'done' ? startEdit() : addHere()),
  'cal-toggle': el => {
    const c = agenda.list().find(x => x.id === el.dataset.id);
    agenda.setPref(c.id, { hidden: !c.hidden }, app.today);
    app.render();
  },
  edit: el => (app.tab === 'tasks' && app.list ? startEdit(el.dataset.id) : editItem(el.dataset.kind, el.dataset.id)),
  toggle: el => {
    const { kind, id, key, day } = el.dataset;
    const before = L.progress(app.state, app.today, app.today).done;
    L.toggle(app.state, kind, id, key, day, new Date());
    navigator.storage?.persist?.();
    save();
    // La case se remplit, puis la ligne s'en va.
    const line = el.closest('#view .row');
    if (line && !calm.matches) {
      const on = el.classList.toggle('on');
      el.setAttribute('aria-checked', on);
      line.classList.toggle('settling');
      settleRows();
    } else {
      app.render();
      if (!calm.matches) $(`#view .bubble[data-key="${CSS.escape(key)}"] i`)?.animate([{ transform: 'scale(.8)' }, { transform: 'scale(1.12)' }, { transform: 'none' }], 320);
    }
    if (L.progress(app.state, app.today, app.today).done > before) hero.flow();
  },
  ring: el => {
    const project = app.state.projects.find(p => p.id === el.dataset.id), before = snapshot();
    if (!L.toggleProject(app.state, project.id, app.today)) return toast('Projet complet. Pour le rouvrir, décoche une de ses tâches ou ajoutes-en une.');
    commit();
    toast(L.projectStatus(app.state, project).complete ? `« ${project.title} » terminé` : `« ${project.title} » rouvert`, undoTo(before));
  },
  fold: el => { const { closed } = app.state, { key } = el.dataset; if (closed[key]) delete closed[key]; else closed[key] = true;
    commit();
    if (closed[key] && !calm.matches) $(`#view [data-key="${CSS.escape(key)}"]`)?.closest('li')?.querySelector('.projects')?.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], 220);
  },
  hide: el => { const { hide } = app.state, { key } = el.dataset; if (hide[key]) delete hide[key]; else hide[key] = true; commit(); },
  drink: el => {
    const goal = app.state.waterGoal, before = app.state.water[app.today] ?? 0;
    L.drink(app.state, app.today, Number(el.dataset.ml), L.nowTime(new Date()));
    commit();
    if (before < goal && app.state.water[app.today] >= goal) toast('Objectif d\'eau atteint');
  },
  undrink: () => { L.undrink(app.state, app.today); commit(); },
  routines: () => go(() => { app.tab = 'routines'; app.list = null; }),
  step: el => { L.setWater(app.state, el.dataset.key, Number(el.dataset.by)); commit(); },
  accept: () => { L.applySuggestion(app.state, L.suggestion(app.state, app.today), app.today); commit(); toast('Horaire décalé'); },
  dismiss: () => { app.state.dismissed[L.suggestion(app.state, app.today).key] = app.today; commit(); },
  month: el => changeMonth(Number(el.dataset.step)),
  now: () => { app.month = app.today.slice(0, 7); app.render(); },
};

// « Ajouter pour aujourd'hui », sur l'accueil.
document.addEventListener('submit', e => {
  if (!e.target.matches('.quick')) return;
  e.preventDefault();
  const input = $('#quick'), text = input.value.trim(), { state, today } = app;
  if (!text) return;
  const q = L.parseQuick(text, today);
  state.tasks.push({ id: L.uid(), title: q?.title ?? text, note: '', date: q?.date ?? today, time: q?.times[0] ?? '', doneOn: null,
    urgent: !!q?.urgent, home: '' });
  input.value = '';
  commit();
  $('#quick').focus();
});

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  // Toucher en dehors de la carte ouverte l'enregistre et la ferme.
  if (editing() && !e.target.closest('.edit-card, #toast')) finishEdit();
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

// Glisser le calendrier de côté change de mois.
let swipe = null;
view.addEventListener('pointerdown', e => { swipe = e.isPrimary && e.target.closest('.cal-grid') ? { x: e.clientX, y: e.clientY } : null; });
view.addEventListener('pointercancel', () => { swipe = null; });
view.addEventListener('pointerup', e => {
  if (!swipe) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 2) return;
  swallow = true;
  setTimeout(() => { swallow = false; }, 50);
  changeMonth(dx < 0 ? 1 : -1);
});
// Le clic qui suit un glissement ne doit pas ouvrir la fiche.
view.addEventListener('click', e => { if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false; } }, true);

/* ---------- Horloge et rappels ---------- */

let lastMinute = L.nowTime(new Date()), lastSync = 0;

async function syncAgenda() {
  if (!agenda.agendaKey() || Date.now() - lastSync < 15 * 60000) return;
  lastSync = Date.now();
  await agenda.sync(app.today);
  if (!drag && !editing()) app.render();
}

async function syncWeather() {
  if (await refreshWeather(app.state.place) && app.tab === 'today' && !drag) app.render();
}

function tick() {
  const now = new Date(), time = L.nowTime(now), day = L.dayKey(now);
  if (day !== app.today) {
    if (app.month === app.today.slice(0, 7)) app.month = day.slice(0, 7);
    app.today = day;
    lastMinute = '';
    agenda.rebuild(day);
    if (!editing()) app.render();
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
  syncWeather();
  if (!due.length) return;
  const text = due.map(o => o.title).join(', ');
  toast(`${due[0].time} · ${text}`);
  if ('Notification' in window && Notification.permission === 'granted') {
    navigator.serviceWorker?.ready.then(r => r.showNotification(text, { body: due[0].time, icon: 'icons/icon-192.png', tag: `kairo-${time}` })).catch(() => {});
  }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) keepEdit(); else tick(); });
setInterval(tick, 15000);

/* ---------- Démarrage ---------- */

app.render();
app.onSave();
if (!app.state.ready) openWelcome();
agenda.start(app.today).then(() => { app.render(); return syncAgenda(); });
syncWeather();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
