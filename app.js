// Démarrage : rendu, navigation, gestes et rappels.
import { syncSoon as pushSoon, flush as pushNow, linked as pushLinked, takeTap, inbox, sweep } from './push.js';
import * as L from './logic.js';
import * as agenda from './agenda.js';
import { app, $, commit, save, toast, snapshot, undoTo, ICON } from './store.js';
import { viewCalendar, viewRoutines, fitCalendar } from './views.js';
import { viewTasks, startEdit, openCard, focusCard, removeTask, finishEdit, keepEdit, editing, clearSearch, growAll, backTarget, EDIT_ACTIONS } from './tasks.js';
import { viewToday, feastNow, onPageScroll, goToPage, restorePage, showDoses } from './home.js';
import { viewSettings, upcoming } from './settings.js';
import { refreshWeather } from './weather.js';
import { refreshTrains, turnBoard, holdBoard, setWay, way } from './train.js';
import { SHEET_ACTIONS, openMorning, openEvening, openTap, addHere, editItem, openWelcome, openFind, refreshSheet, moveTo, skipKeys, openPlace } from './sheets.js';
import { viewHealth, placeAvatar, retryAvatar, warmAvatar, choose, current, unpick, showDay, light, waiting } from './health.js';
import { createHero } from './hero.js';
import { THEMES, createFlurry } from './feast.js';
import { initGestures, holdLists, busy as gesturing } from './gestures.js';
import { adding, initPlus, openMenu } from './plus.js';
import { initPull } from './find.js';
import { morph } from './morph.js';
import { scroller, calm, EASE, capture, play, arrive, slide, layer, pop } from './motion.js';

const flurry = createFlurry(), hero = createHero(), busy = () => gesturing() || adding();
const VIEWS = { today: viewToday, calendar: viewCalendar, tasks: viewTasks, health: viewHealth, routines: viewRoutines, settings: viewSettings };
const TABS = [['today', 'Accueil'], ['calendar', 'Calendrier'], ['tasks', 'Tâches'], ['health', 'Santé'], ['settings', 'Réglages']];
let shown = '', html = ''; // écran affiché, et son contenu
// index.html a déjà posé le dernier accueil connu : le premier rendu le corrige au lieu de tout refaire.
let still = !!$('#view').firstElementChild;

// L'accueil prend les couleurs de la fête du jour, et les rend ailleurs.
const robe = id => {
  const [a, b] = THEMES[id].tones;
  return { '--spectrum': `linear-gradient(90deg, ${THEMES[id].colors.slice(0, 3).map(c => `color-mix(in srgb, ${c} 82%, #fff)`).join(', ')})`, '--glow': `color-mix(in srgb, ${a} 30%, #0000)`, '--glow-2': `color-mix(in srgb, ${b} 26%, #0000)` };
};
function dress(slot, fresh) {
  const id = slot ? feastNow().theme : '', { style, dataset } = document.body;
  if (id) {
    dataset.feast = id;
    for (const [name, value] of Object.entries(robe(id))) style.setProperty(name, value);
  } else { delete dataset.feast; style.removeProperty('--spectrum'); }
  if (!slot) { app.feast = ''; return flurry.show(''); } // l'aperçu s'arrête en quittant l'accueil
  if (slot.firstChild !== hero.canvas) slot.prepend(hero.canvas);
  hero.tone(id ? THEMES[id].tones : null);
  hero.draw();
  if (id) { if (hero.canvas.nextSibling !== flurry.canvas) hero.canvas.after(flurry.canvas); } else flurry.canvas.remove();
  flurry.show(id, fresh);
}

let menu = '';
function navOf(tab) {
  const link = ([id, label]) => `<button type="button" data-act="tab" data-tab="${id}"${(tab === 'routines' ? 'settings' : tab) === id ? ' aria-current="page"' : ''}>${ICON[id]}<span>${label}</span></button>`;
  return `<b class="logo">Kairo</b>${TABS.map(link).join('')}`;
}
// L'accueil d'aujourd'hui, gardé sur l'appareil pour s'afficher dès l'ouverture suivante.
function keepScreen() {
  try {
    if (!app.state.ready) return localStorage.removeItem('kairo:ecran');
    const id = feastNow().theme;
    localStorage.setItem('kairo:ecran', JSON.stringify({ day: new Date().toDateString(), nav: navOf('today'), html: VIEWS.today(), feast: id || '', robe: id ? robe(id) : {} }));
  } catch { /* stockage plein : l'ouverture se fait sans */ }
}
app.render = function render() {
  const nav = navOf(app.tab);
  if (nav !== menu) morph($('#nav'), menu = nav);
  $('#fab').hidden = app.tab !== 'tasks' || /^done(:|$)/.test(app.list) || editing();

  // On garde le focus clavier et les sections dépliées d'un rendu à l'autre.
  const focus = document.activeElement?.closest?.('#view [data-act]');
  const same = focus && `#view [data-act="${focus.dataset.act}"]${['key', 'day', 'step', 'id', 'list', 'by', 'ml', 'm'].filter(k => focus.dataset[k]).map(k => `[data-${k}="${CSS.escape(focus.dataset[k])}"]`).join('')}`;
  const typing = document.activeElement?.matches?.('#view input, #view textarea') ? document.activeElement : null;
  const levels = new Map([...document.querySelectorAll('#view [data-fill]')].map(x => [x.dataset.fill, x.style.getPropertyValue('--p')]));
  const opened = [...document.querySelectorAll('#view details[open]')].map(d => d.dataset.keep);
  if (app.list && !L.SMART.includes(app.list) && ![...app.state.areas, ...app.state.projects].some(x => x.id === app.list.replace(/^done:/, ''))) app.list = null;
  const screen = `${app.tab}/${app.list}`, fresh = screen !== shown, before = fresh ? null : capture();
  shown = screen;
  if (fresh) unpick();
  html = VIEWS[app.tab]();
  if (fresh && !still) $('#view').innerHTML = html; else morph($('#view'), html);
  if (app.tab === 'calendar' && fitCalendar()) $('#view').innerHTML = html = VIEWS.calendar();
  holdLists();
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
    if (from && from !== to && !calm.matches) x.animate([{ '--p': from }, { '--p': to }], { duration: 500, easing: EASE });
    if (from && from !== to && to === '100%') pop(x.querySelector('svg'));
  }
  if (same) $(same)?.focus({ preventScroll: true });
  const slot = $('.hero');
  dress(slot, fresh);
  if (slot) restorePage(fresh);
  placeAvatar();
  play(before);
  turnBoard(fresh && !still);
  still = false;
  refreshSheet();
};

// Mise à jour en arrière-plan (horloge, météo, trains, agenda) : on ne redessine que si quelque chose a changé.
function refresh() {
  if (app.tab !== 'health' && VIEWS[app.tab]() === html) return refreshSheet();
  app.render();
}

// Les rappels à envoyer quand Kairo est fermé.
// Tant que l'agenda n'est pas lu, on n'envoie rien : la liste partirait sans les rendez-vous.
let agendaRead = false;
const remind = () => { if (agendaRead) pushSoon(upcoming); };
// La pastille de l'icône : les notifications reçues et pas encore traitées. Sans Cloudflare, ce qu'il reste à faire aujourd'hui.
app.onSave = async function updateBadge() {
  remind();
  const { state, today } = app, off = !!state.hide.badge, look = () => inbox().map(n => n.tag + n.title + n.body).join('|'), before = look();
  if (pushLinked()) {
    await sweep(n => L.stillOpen(app.state, app.today, Date.now(), n), off, L.dueTasks(state, today, Date.now()), today);
    if (look() !== before && !busy() && !editing()) refresh();
  }
  if (!('setAppBadge' in navigator)) return;
  const { done, total } = L.progress(state, today, today);
  navigator.setAppBadge(off ? 0 : pushLinked() ? inbox().length : total - done).catch(() => {});
};

// Changer d'écran : une liste arrive de la droite, un retour vient de la gauche, un onglet se compose élément par élément.
// from : 1 pour entrer dans une page, -1 pour en revenir (on retrouve alors sa place), 0 sinon.
const places = new Map(), place = () => `${app.tab}/${app.list}`;
function go(change, from = 0) {
  const old = $('#view').firstElementChild, rect = old.getBoundingClientRect();
  places.set(place(), scroller.scrollTop);
  change();
  if (!app.list) app.trail = [];
  clearSearch();
  app.render();
  scroller.scrollTop = from < 0 ? places.get(place()) ?? 0 : 0;
  markScroll();
  if (from && innerWidth < 900 && !calm.matches) slide(old, rect, from); else arrive(from * 40);
}
// Le titre passe dans la barre du haut quand il sort de l'écran.
const markScroll = () => document.body.classList.toggle('scrolled', scroller.scrollTop > 58);
scroller.addEventListener('scroll', markScroll, { passive: true });

// La page précédente, posée sous le doigt pendant un retour depuis le bord.
function under(button) {
  const { tab, list, trail } = app, host = $('#view').firstElementChild, rect = host.getBoundingClientRect(), page = document.createElement('div');
  if (button.dataset.act === 'tab') Object.assign(app, { tab: button.dataset.tab, list: null });
  else Object.assign(app, { list: backTarget(), trail: trail.slice(0, -1) });
  page.innerHTML = VIEWS[app.tab]();
  const top = places.get(place()) ?? 0;
  Object.assign(app, { tab, list, trail });
  const box = layer(page.firstElementChild, { left: rect.left, top: rect.top + scroller.scrollTop - top, width: rect.width });
  growAll();
  return box;
}

// Une tâche cochée reste visible un instant, le temps de se raviser, puis s'en va.
let settle = 0;
function settleRows() {
  clearTimeout(settle);
  settle = setTimeout(() => {
    if (busy() || editing()) return settleRows();
    document.querySelectorAll('#view .settling').forEach(x => x.classList.add('leaving'));
    settle = setTimeout(app.render, 300);
  }, 1100);
}

function changeMonth(step) {
  if (app.tab !== 'calendar') return;
  const d = L.toDate(`${app.month}-01`);
  d.setMonth(d.getMonth() + step);
  app.month = L.dayKey(d).slice(0, 7);
  app.render();
  if (!calm.matches) $('.cal-grid').animate([{ transform: `translateX(${step * 45}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: EASE });
}

const ACTIONS = {
  ...SHEET_ACTIONS, ...EDIT_ACTIONS,
  tab: el => { setTimeout(syncTrains); const inner = !!el.closest('.bar-top'), back = inner || (app.list && el.dataset.tab === app.tab); go(() => { app.tab = el.dataset.tab; app.list = null; }, back ? -1 : 0); if (!inner) pop($('#nav [aria-current] svg')); },
  page: el => goToPage(+el.dataset.step, calm.matches ? 'auto' : 'smooth'),
  open: el => go(() => { app.trail.push(app.list); app.tab = 'tasks'; app.list = el.dataset.list; }, 1),
  'find-open': el => { $('#sheet').close(); ACTIONS.open(el); },
  back: () => go(() => { app.list = backTarget(); app.trail.pop(); }, -1),
  'train-way': () => { setWay(way() === 'paris' ? 'mitry' : 'paris'); app.render(); },
  'train-retry': () => syncTrains(true),
  'health-day': el => { showDay(el.dataset.day); app.render(); },
  'health-now': () => { showDay(null); app.render(); },
  'health-pick': el => { choose(current() === el.dataset.m ? null : el.dataset.m); app.render(); },
  'avatar-retry': retryAvatar,
  add: () => (app.tab === 'tasks' ? openMenu() : addHere()),
  doses: el => { showDoses(el.dataset.id); app.render(); $('.doses')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); },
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
    const again = kind === 'task' && app.state.tasks.find(t => t.id === app.state.tasks.find(x => x.id === id)?.next);
    if (again) toast(`Prochaine fois : ${L.dayLabel(again.date, app.today).toLowerCase()}`);
    // La case se remplit, puis la ligne s'en va.
    const line = el.closest('#view .row');
    if (line && !calm.matches) {
      const on = el.classList.toggle('on');
      el.setAttribute('aria-checked', on);
      line.classList.toggle('settling');
      settleRows();
    } else {
      app.render();
      if (kind === 'routine') { pop($(`#view .orb[data-id="${CSS.escape(id)}"]`)); pop($(`#view .dose[data-key="${CSS.escape(key)}"] svg`)); }
    }
    // Le lever coché : il ne manque que l'heure du coucher pour noter la nuit.
    if (kind === 'routine' && day === app.today && app.state.done[day]?.[key] && !app.state.nights[day] && !app.state.hide['health:nights'] && L.isWake(app.state.routines.find(r => r.id === id)?.title ?? '')) setTimeout(openMorning, calm.matches ? 0 : 650);
    if (L.progress(app.state, app.today, app.today).done > before) { hero.flow(); pop($('#view .score')); }
  },
  ring: el => {
    const project = app.state.projects.find(p => p.id === el.dataset.id), before = snapshot();
    if (!L.toggleProject(app.state, project.id, app.today)) return toast('Projet complet. Pour le rouvrir, décoche une de ses tâches ou ajoutes-en une.');
    commit();
    toast(L.projectStatus(app.state, project).complete ? `« ${project.title} » terminé` : `« ${project.title} » rouvert`, undoTo(before));
  },
  fold: el => { const { closed } = app.state, { key } = el.dataset; if (closed[key]) delete closed[key]; else closed[key] = true;
    commit();
    if (!calm.matches) $(`#view [data-key="${CSS.escape(key)}"] svg`)?.animate([{ transform: `rotate(${closed[key] ? 0 : 180}deg)` }, { transform: `rotate(${closed[key] ? 180 : 0}deg)` }], { duration: 240, easing: EASE });
  },
  'routine-off': el => { L.switchRoutine(app.state, el.dataset.id, app.today); commit(); },
  hide: el => { const { hide } = app.state, { key } = el.dataset; if (hide[key]) delete hide[key]; else hide[key] = true; commit(); },
  drink: el => {
    const goal = app.state.waterGoal, before = app.state.water[app.today] ?? 0;
    L.drink(app.state, app.today, Number(el.dataset.ml), L.nowTime(new Date()));
    commit();
    const glass = $('#view .water');
    if (glass && !calm.matches) {
      const splash = Object.assign(document.createElement('span'), { className: 'splash', textContent: `+${el.dataset.ml}` });
      glass.append(splash);
      splash.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none', offset: .3 }, { opacity: 0, transform: 'translateY(-34px)' }], { duration: 900, easing: 'ease-out' });
      setTimeout(() => splash.remove(), 880);
      glass.querySelector('.cup').animate([{ transform: 'none' }, { transform: 'rotate(-5deg)' }, { transform: 'rotate(4deg)' }, { transform: 'none' }], 420);
    }
    if (before < goal && app.state.water[app.today] >= goal) toast('Objectif d\'eau atteint');
  },
  undrink: () => { L.undrink(app.state, app.today); commit(); },
  routines: () => go(() => { app.tab = 'routines'; app.list = null; }, 1),
  'set-tab': el => { app.setTab = el.dataset.key; app.render(); scroller.scrollTop = 0; },
  step: el => { L.setWater(app.state, el.dataset.key, Number(el.dataset.by)); commit(); },
  accept: () => { L.applySuggestion(app.state, L.suggestion(app.state, app.today), app.today); commit(); toast('Horaire décalé'); },
  dismiss: () => { app.state.dismissed[L.suggestion(app.state, app.today).key] = app.today; commit(); },
  month: el => changeMonth(Number(el.dataset.step)),
  'agenda-now': () => (agenda.hasPass() ? app.readAgenda(true) : SHEET_ACTIONS['agenda-pass']()),
  now: () => { app.month = app.today.slice(0, 7); app.render(); },
};

// « Ajouter pour aujourd'hui », sur l'accueil.
document.addEventListener('submit', e => {
  if (!e.target.matches('.quick')) return;
  e.preventDefault();
  const input = $('#quick'), text = input.value.trim(), { state, today } = app;
  if (!text) return;
  const q = L.parseQuick(text, today);
  state.tasks.push({ id: L.uid(), title: q?.title ?? text, note: '', date: q?.date ?? today, time: q?.times[0] ?? '', every: q?.every, doneOn: null,
    urgent: !!q?.urgent, home: '' });
  input.value = '';
  commit();
  $('#quick').focus();
});

document.addEventListener('click', e => {
  if (e.target.closest('.note-view a, .links a')) return; // un lien s'ouvre, sans autre effet
  const el = e.target.closest('[data-act]');
  // Toucher en dehors de la carte ouverte l'enregistre et la ferme.
  if (editing() && !e.target.closest('.edit-card, #toast')) finishEdit();
  if (el && !el.disabled) ACTIONS[el.dataset.act](el);
});

initGestures({
  swipe: (act, line) => {
    const { id } = line.dataset;
    if (act === 'toggle' || act === 'reopen') return ACTIONS.toggle(line.querySelector('[data-act=toggle]'));
    if (act === 'delete') return removeTask(id);
    if (act === 'skip') return skipKeys(id, [...new Set([...line.querySelectorAll('[data-act=toggle]')].filter(x => !app.state.done[app.today]?.[x.dataset.key]).map(x => x.dataset.key))]);
    moveTo(id, act === 'today' ? app.today : L.addDays(app.today, 1));
  },
  back: button => ACTIONS[button.dataset.act](button),
  under,
  month: changeMonth,
});
// Une nouvelle tâche : la carte s'ouvre dans la liste, qu'on y soit déjà ou non.
function addIn(id) {
  if (app.list === id) return startEdit();
  go(() => { app.trail.push(app.list); app.list = id; openCard(); });
  focusCard();
}
const areaHere = () => { const { areas, projects } = app.state; return areas.find(a => a.id === app.list)?.id ?? projects.find(p => p.id === app.list)?.area ?? ''; };
initPlus({
  task: area => addIn(area || (app.list && app.list !== 'done' ? app.list : 'all')),
  project: area => openPlace({ type: 'project', area: area || areaHere() }),
  area: () => openPlace({ type: 'area' }),
  section: () => ACTIONS['new-section'](),
  shop: () => ACTIONS.shop(app.state.areas.find(L.isDaily)?.id ?? ''),
  drop: t => {
    if (t.kind === 'area') return openMenu({ area: t.id });
    if (t.kind) return addIn(t.id);
    if (t.type === 'project') return openPlace({ type: 'project', area: t.ul.dataset.area, before: t.before });
    startEdit('', t.ul && { home: t.ul.dataset.home, section: t.ul.dataset.section ?? '', after: t.after });
  },
});
initPull(openFind, () => busy() || !!document.querySelector('dialog[open]'));
let resizing = 0;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(() => { if (app.tab === 'calendar' && !busy()) app.render(); }, 150); });

/* ---------- Horloge et rappels ---------- */

let lastMinute = L.nowTime(new Date()), lastSync = 0;

async function syncAgenda() {
  if (!agenda.agendaKey() || Date.now() - lastSync < 5 * 60000) return;
  lastSync = Date.now();
  await agenda.sync(app.today);
  remind();
  if (!busy() && !editing()) refresh();
  if (agenda.isStale()) app.readAgenda(false);
}
// La barre de lecture avance sans redessiner l'écran.
function fill() {
  const { label, part } = agenda.progress();
  for (const bar of document.querySelectorAll('.sync')) { bar.setAttribute('aria-valuenow', Math.round(part * 100)); bar.firstElementChild.style.transform = `scaleX(${part.toFixed(3)})`; }
  for (const step of document.querySelectorAll('.sync-step')) if (step.textContent !== label) step.textContent = label;
}
function advance() { if (agenda.status.asking) { fill(); setTimeout(advance, 500); } }
// Demande à GitHub de relire Proton, puis attend la nouvelle copie. asked : l'utilisateur l'a demandé, on lui répond.
app.readAgenda = async function readAgenda(asked) {
  if (agenda.status.asking) return '';
  const draw = () => { if (!busy() && !editing()) app.render(); };
  const reading = agenda.request();
  draw();
  advance();
  const why = await reading;
  if (why) {
    draw();
    if (asked || why === 'key') toast({ key: 'Ta clé GitHub est refusée ou a expiré. Change-la dans Réglages.', right: 'Ta clé GitHub ne permet pas de lancer la lecture. Revois ses droits dans Réglages.', net: 'Pas de connexion à GitHub. Réessaie dans un instant.', fail: 'GitHub ne répond pas bien. Réessaie dans un instant.' }[why]);
    return why;
  }
  agenda.follow(app.today).then(async done => {
    remind();
    if (done === true) { fill(); await new Promise(r => setTimeout(r, 500)); } // la barre finit sa course
    draw();
    refreshSheet();
    if (asked) toast(done === 'failed' ? 'GitHub n\'a pas réussi à lire Proton. Réessaie dans un instant.' : done ? 'Agenda à jour' : 'GitHub met plus de temps que prévu. Ton agenda suivra.');
  });
  return '';
};

async function syncWeather() {
  if (!await refreshWeather(app.state.place)) return;
  if (app.tab === 'today' && !busy()) refresh(); else refreshSheet();
}

// La fenêtre du soir s'ouvre d'elle-même, sans jamais couper une saisie.
function tonight() {
  if (document.hidden || busy() || editing() || waiting() || document.querySelector('dialog[open]') || document.activeElement?.matches('input, textarea, select')) return;
  if (!L.eveningDue(app.state, app.today, L.nowTime(new Date()))) return;
  openEvening();
  save();
}

const goHome = () => { if (app.tab !== 'today') go(() => { app.tab = 'today'; app.list = null; }); };
// Une notification vient d'être touchée : on ouvre ce qu'elle rappelait.
async function tapped() {
  const go = await takeTap();
  if (go?.m && !document.querySelector('dialog[open]') && !editing()) return goHome();
  if (go && !editing()) openTap(go);
}
navigator.serviceWorker?.addEventListener('message', e => { if (e.data === 'tap') tapped(); if (e.data === 'in') app.onSave(); });

function tick() {
  light();
  const now = new Date(), time = L.nowTime(now), day = L.dayKey(now);
  if (day !== app.today) {
    if (app.month === app.today.slice(0, 7)) app.month = day.slice(0, 7);
    app.today = day;
    lastMinute = '';
    agenda.rebuild(day);
    if (!editing()) app.render();
    app.onSave();
  }
  tonight();
  if (time === lastMinute) return;
  // Au retour d'une mise en veille, on ne rejoue que les 10 dernières minutes.
  const since = L.toTime(Math.max(0, L.toMinutes(time) - 10));
  const isDue = at => at && at <= time && at > lastMinute && at >= since;
  const due = [...L.occurrences(app.state, day, day).filter(o => !o.done && !o.skipped), ...agenda.eventsOn(day)].filter(o => isDue(o.time));
  lastMinute = time;
  if (app.tab === 'today' && !busy() && !$('#sheet').open) refresh();
  syncAgenda();
  syncWeather();
  syncTrains();
  app.onSave();
  if (!due.length) return;
  const text = due.map(o => o.title).join(', ');
  toast(`${due[0].time} · ${text}`);
  // Relié à Cloudflare, le rappel d'une routine, d'une tâche ou d'un rendez-vous arrive déjà par là.
  const alone = due.filter(o => !pushLinked() || app.state.hide[`push:${o.kind ?? 'event'}s`]);
  if (alone.length && 'Notification' in window && Notification.permission === 'granted') {
    navigator.serviceWorker?.ready.then(r => r.showNotification(alone.map(o => o.title).join(', '), { body: alone[0].time, icon: 'icons/icon-192.png', tag: `kairo-${time}` })).catch(() => {});
  }
}
// Les horaires ne se lisent que si l'accueil est à l'écran.
async function syncTrains(force) {
  const seen = () => app.tab === 'today' && !document.hidden;
  if (!seen() || app.state.hide['home:rer']) return;
  if (await refreshTrains(force === true) && seen() && !busy() && !document.activeElement?.matches('#view input')) refresh();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { keepEdit(); remind(); pushNow(true); return keepScreen(); } tapped(); tick(); app.onSave(); if (app.tab === 'health' && waiting() && !document.querySelector('dialog[open]')) { choose('steps'); app.render(); } });
setInterval(tick, 15000);
$('#view').addEventListener('scroll', e => { if (e.target.matches?.('.pages')) onPageScroll(e.target); }, true);

/* ---------- Démarrage ---------- */

// L'agenda gardé sur l'appareil se lit d'abord : le bandeau en dépend. On n'attend pas plus de 0,3 s.
const loaded = agenda.start(app.today).catch(() => {});
await Promise.race([loaded, new Promise(r => setTimeout(r, 300))]);
try { if (sessionStorage.getItem('kairo:tab') === 'health' || waiting()) app.tab = 'health'; sessionStorage.removeItem('kairo:tab'); } catch { /* stockage indisponible */ }
if (still && app.tab === 'today') { holdBoard(); app.render(); } else { still = false; app.render(); arrive(); }
app.onSave();
setTimeout(() => { keepScreen(); warmAvatar(); }, 2500);
if (!app.state.ready) openWelcome();
loaded.then(() => { agendaRead = true; remind(); tapped(); if (!editing() && !$('#sheet').open && VIEWS[app.tab]() !== html) { shown = ''; still = true; app.render(); } setTimeout(tonight, 700); return syncAgenda(); });
syncWeather();
syncTrains();
if ('serviceWorker' in navigator) renew(navigator.serviceWorker);

// Une nouvelle version se télécharge pendant que l'ancienne s'affiche, puis prend sa place : tout de suite si Kairo vient
// de s'ouvrir, sinon au prochain retour dans l'application. Jamais pendant une saisie.
function renew(sw) {
  const had = !!sw.controller, opened = performance.now();
  let ready = false, checked = Date.now();
  const swap = () => {
    if (!ready || busy() || editing() || waiting() || document.querySelector('dialog[open]') || document.activeElement?.matches('input, textarea, select')) return;
    try { sessionStorage.setItem('kairo:new', '1'); } catch { /* pas de message, tant pis */ }
    location.reload();
  };
  sw.addEventListener('controllerchange', () => { ready = had; if (performance.now() - opened < 10000 && app.tab === 'today') swap(); });
  sw.register('sw.js').then(reg => document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (ready) return swap();
    if (Date.now() - checked > 30 * 60000) { checked = Date.now(); reg.update().catch(() => {}); }
  })).catch(() => {});
  try { if (sessionStorage.getItem('kairo:new')) { sessionStorage.removeItem('kairo:new'); toast('Kairo est à jour'); } } catch { /* stockage indisponible */ }
}
