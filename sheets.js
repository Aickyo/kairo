// Les feuilles qui montent du bas : ajout, domaines et projets, bilans, météo, eau, agendas.
import * as L from './logic.js';
import * as agenda from './agenda.js';
import { app, $, esc, plural, commit, save, toast, snapshot, undoTo, ICON, NO_LIST } from './store.js';
import * as W from './weather.js';
import { THEMES, nextFeasts } from './feast.js';
import * as T from './train.js';
import { tripView, paintTrip, wakeTrip, freshTrip, TRIP_ACTIONS } from './trip.js';
import * as S from './health.js';
import { shopView, paintShop, SHOP_ACTIONS } from './shop.js';
import { eventRow, linkChips } from './parts.js';
import { quoteLine, quoteView, paintQuote, QUOTE_ACTIONS } from './quote.js';
import { findView } from './find.js';
import { countView } from './count.js';
import * as P from './push.js';
import { changesView, remember } from './changes.js';
import { startTri, triView, TRI_ACTIONS } from './tri.js';
import { NEWS } from './news.js';
import { homeOptions, everyOptions } from './tasks.js';
import { scroller, calm, EASE } from './motion.js';
import { agendaStatus, displayToggles, stepper, upcoming, version } from './settings.js';

const sheet = $('#sheet');
let draft = null, place = null, live = null; // live : feuille à redessiner quand l'état change

function openSheet(html, redraw = null, popup = false) {
  live = redraw;
  sheet.classList.toggle('popup', popup); // une fenêtre au milieu, au lieu d'une feuille qui monte
  const scroll = sheet.open ? sheet.scrollTop : 0;
  const toastEl = $('#toast');
  document.body.append(toastEl);
  sheet.innerHTML = html;
  sheet.classList.toggle('shop', !!$('#shop')); // plein écran
  sheet.classList.toggle('find', !!$('#find')); // une zone en haut : le clavier ne peut pas la couvrir
  if (!sheet.open) sheet.showModal(); else sheet.append(toastEl);
  sheet.scrollTop = scroll;
}
// Fermer en douceur : la feuille redescend. from : où le doigt l'a laissée.
function dismiss(from = 0) {
  if (sheet.matches('.find')) document.activeElement?.blur();
  if (sheet.matches('.popup, .find') && !calm.matches) {
    sheet.animate([{}, { transform: 'scale(.94)', opacity: 0 }], { duration: 160, easing: 'ease-in', fill: 'forwards' });
    return void setTimeout(() => { sheet.getAnimations().forEach(a => a.cancel()); sheet.close(); }, 150);
  }
  if (calm.matches || matchMedia('(min-width: 900px)').matches) return sheet.close();
  sheet.animate([{ transform: `translateY(${from}px)` }, { transform: 'translateY(100%)' }], { duration: 200, easing: 'ease-in', fill: 'forwards' });
  setTimeout(() => { sheet.getAnimations().forEach(a => a.cancel()); sheet.style.transform = ''; sheet.close(); }, 190);
}
// Tirer l'en-tête vers le bas referme la feuille.
let pull = null;
sheet.addEventListener('pointerdown', e => { pull = e.isPrimary && e.target.closest('.sheet-head') && !e.target.closest('button') && !$('#welcome') && !sheet.matches('.popup') ? { y: e.clientY, at: e.timeStamp, dy: 0 } : null; if (pull) sheet.setPointerCapture(e.pointerId); });
sheet.addEventListener('pointermove', e => { if (pull) { pull.dy = Math.max(0, e.clientY - pull.y); sheet.style.transform = `translateY(${pull.dy}px)`; } });
const letGo = e => {
  if (!pull) return;
  const { dy, at } = pull;
  pull = null;
  if (e.type === 'pointerup' && (dy > 110 || (dy > 30 && dy / (e.timeStamp - at) > .5))) return dismiss(dy);
  sheet.style.transform = '';
  if (dy && !calm.matches) sheet.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 220, easing: EASE });
};
sheet.addEventListener('pointerup', letGo);
sheet.addEventListener('pointercancel', letGo);
export const refreshSheet = () => { if (sheet.open && live) live(); };
sheet.addEventListener('close', () => { live = null; if (sheet.querySelector('.stage')) { sheet.querySelector('.stage').remove(); S.placeAvatar(); } document.body.append($('#toast')); });
sheet.addEventListener('cancel', e => { if ($('#welcome')) e.preventDefault(); });
sheet.addEventListener('click', e => { const r = sheet.getBoundingClientRect(); if (e.target === sheet && !$('#welcome') && (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right || e.clientY > r.bottom)) dismiss(); });

// Le clavier du téléphone recouvre le bas de l'écran : la feuille remonte juste au-dessus.
const screenNow = window.visualViewport;
// iOS laisse parfois la page décalée ou trop courte quand le clavier se ferme ou au retour dans l'application : on la remet en place.
const tallest = {}; // la plus grande hauteur vue pour chaque largeur d'écran
let settling = 0;
// L'application installée peut rester plus courte que l'écran : on le signale au style, une fois passée la première seconde.
function gauge() {
  const alone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches, missing = screen.height - innerHeight;
  document.documentElement.classList.toggle('short', alone && innerWidth < innerHeight && missing > 30 && missing < 120 && performance.now() > 1500);
}
addEventListener('resize', gauge);
setTimeout(gauge, 1600);
function straighten() {
  gauge();
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || screenNow?.scale > 1.05) return;
  document.body.classList.remove('keys');
  const root = document.documentElement;
  if (scrollX || scrollY || screenNow?.offsetTop > 0) { scrollTo(0, 0); root.scrollTop = document.body.scrollTop = 0; }
  const best = tallest[innerWidth] = Math.max(tallest[innerWidth] ?? 0, innerHeight);
  if (best - innerHeight < 20 || sheet.open) return;
  const { scrollTop } = scroller; // relire la hauteur de l'écran oblige à le recomposer
  document.body.style.display = 'none';
  void root.offsetHeight;
  document.body.style.display = '';
  scroller.scrollTop = scrollTop;
  delete tallest[innerWidth];
}
function settle() { clearTimeout(settling); requestAnimationFrame(straighten); settling = setTimeout(straighten, 350); }
straighten();
document.addEventListener('focusout', () => setTimeout(settle, 60));
document.addEventListener('visibilitychange', () => { if (!document.hidden) settle(); });
for (const name of ['pageshow', 'orientationchange', 'scroll']) addEventListener(name, settle, { passive: true });
function dodge() {
  const hidden = document.documentElement.clientHeight - screenNow.height - screenNow.offsetTop, up = document.documentElement.clientHeight - screenNow.height > 100 && screenNow.scale < 1.05;
  const was = sheet.classList.contains('typing'), { style } = document.documentElement;
  sheet.classList.toggle('typing', up);
  document.body.classList.toggle('keys', up);
  if (!up) settle();
  style.setProperty('--kb', `${up ? Math.max(0, Math.round(hidden)) : 0}px`);
  style.setProperty('--pan', `${up ? Math.max(0, Math.round(screenNow.offsetTop)) : 0}px`);
  style.setProperty('--seen', up ? `${Math.round(screenNow.height)}px` : '100dvh');
  if (up && !was && sheet.contains(document.activeElement)) document.activeElement.scrollIntoView({ block: 'nearest' });
}
if (screenNow) { screenNow.addEventListener('resize', dodge); screenNow.addEventListener('scroll', dodge); }
// iOS décale parfois la page sans prévenir quand le clavier monte : on remesure.
if (screenNow) sheet.addEventListener('focusin', e => { if (e.target.matches('input, textarea')) for (const ms of [150, 400, 800]) setTimeout(dodge, ms); });

const sheetHead = title => `<div class="sheet-head"><h2 id="sheet-title">${title}</h2><button type="button" class="round" data-act="close" aria-label="Fermer">${ICON.close}</button></div>`;
const press = (on, act, label, data = '') => `<button type="button" data-act="${act}" aria-pressed="${on}"${data}>${label}</button>`;
function problem(text, target) { toast(text); $(target)?.focus(); }

/* ---------- Ajouter, modifier ---------- */

const newSlot = (time = '') => ({ id: L.uid(), time });

export function openEditor(values = {}) {
  draft = { kind: null, id: null, repeat: false, title: '', note: '', date: app.today, time: '', every: '', urgent: false, home: '', days: [...L.EVERY_DAY], slots: [newSlot('08:00')], ...values };
  renderEditor();
  if (!draft.id) $('#f-title').focus();
}

export const addHere = () => openEditor(app.tab === 'routines' ? { repeat: true } : { date: app.today });

const withSection = id => { const t = app.state.tasks.find(x => x.id === id); return { home: t.section ? `${t.home}#${t.section}` : t.home }; };
export function editItem(kind, id) {
  if (kind === 'task') return openEditor({ ...app.state.tasks.find(t => t.id === id), kind, ...withSection(id) });
  const r = app.state.routines.find(x => x.id === id);
  if (r.end) return toast('Cette routine est arrêtée.');
  const v = L.currentVersion(r);
  openEditor({ kind, id, repeat: true, title: r.title, note: r.note, days: [...v.days], slots: v.slots.map(s => ({ ...s })) });
}

const PRESETS = [['Tous les jours', L.EVERY_DAY], ['En semaine', [1, 2, 3, 4, 5]], ['Week-end', [6, 0]]];

function renderEditor() {
  const d = draft, { today } = app, tomorrow = L.addDays(today, 1);
  const same = days => days.length === d.days.length && days.every(x => d.days.includes(x));
  const once = `<div class="field"><span class="label">Quand</span>
      <div class="chips">${press(d.date === today, 'date-today', "Aujourd'hui")}${press(d.date === tomorrow, 'date-tomorrow', 'Demain')}${press(!d.date, 'date-none', 'Sans date')}</div>
      <div class="pair"><label><span>Date</span><input type="date" data-field="date" value="${d.date ?? ''}"></label>
        <label><span>Heure (facultatif)</span><input type="time" data-field="time" value="${d.time}"${d.date ? '' : ' disabled'}></label></div></div>
    <label class="field"><span class="label">Une fois faite</span><select data-field="every">${everyOptions(d.every)}</select></label>
    <label class="field"><span class="label">Domaine ou projet</span><select data-field="home">${homeOptions(d.home)}</select></label>
    <button type="button" class="switch" data-act="urgent" role="switch" aria-checked="${d.urgent}"><span class="c-icon c-urgent">${ICON.urgent}</span>Urgent<i></i></button>`;
  const repeat = `<div class="field"><span class="label">Jours</span>
      <div class="chips">${PRESETS.map(([label, days], i) => press(same(days), 'preset', label, ` data-i="${i}"`)).join('')}</div>
      <div class="weekpick">${L.EVERY_DAY.map(x => press(d.days.includes(x), 'pick-day', L.DAYS[x][0].toUpperCase(), ` data-d="${x}" aria-label="${L.DAYS[x]}"`)).join('')}</div></div>
    <div class="field"><span class="label">Horaires</span>
      ${d.slots.map((s, i) => `<div class="slot"><input type="time" data-slot="${i}" value="${s.time}" aria-label="Horaire ${i + 1}">
        ${d.slots.length > 1 ? `<button type="button" class="round" data-act="slot-del" data-i="${i}" aria-label="Retirer l'horaire ${i + 1}">${ICON.close}</button>` : '<span class="hint">Vide : dans la journée</span>'}</div>`).join('')}
      <button type="button" class="quiet wide" data-act="slot-add">${ICON.plus}Ajouter un horaire</button></div>`;
  const task = d.kind === 'task' ? app.state.tasks.find(t => t.id === d.id) : null;
  const canMove = task && !task.doneOn && (!task.date || task.date <= today);
  const routine = d.kind === 'routine' ? app.state.routines.find(r => r.id === d.id) : null;
  const canSkip = routine && L.routineDay(app.state, routine, today);

  openSheet(`<form method="dialog" id="editor">
    ${sheetHead(d.id ? 'Modifier' : 'Ajouter')}
    <div class="field tight"><input id="f-title" class="big" data-field="title" value="${esc(d.title)}" placeholder="Course à pied samedi 10h" aria-label="Titre" maxlength="200" autocomplete="off" enterkeyhint="done">
      <textarea data-field="note" rows="${Math.min(8, Math.max(2, d.note.split('\n').length))}" placeholder="Description" aria-label="Description" maxlength="5000">${esc(d.note)}</textarea><div class="links" id="f-links">${linkChips(d.note)}</div></div>
    <div id="understood"></div>
    ${d.id ? '' : `<div class="segmented">${press(!d.repeat, 'once', 'Une fois')}${press(d.repeat, 'repeat', 'Se répète')}</div>`}
    ${d.repeat ? repeat : once}
    <button class="pill full">Enregistrer<i>${ICON.check}</i></button>
    ${d.id ? `<div class="chips">${canMove ? `<button type="button" data-act="move-one">Reporter à demain</button>` : ''}${canSkip ? `<button type="button" data-act="skip-one">Pas aujourd'hui</button>` : ''}
      <button type="button" data-act="ics-one">Alarme dans Calendrier</button><button type="button" class="danger" data-act="delete">Supprimer</button></div>` : ''}
  </form>`);
  renderUnderstood();
}

// Relit le titre au fil de la frappe et propose jour et heure.
function renderUnderstood() {
  const q = draft.id ? null : L.parseQuick(draft.title, app.today);
  $('#understood').innerHTML = q ? `<button type="button" class="understood" data-act="understood"><span class="spectrum">Compris</span><b>${esc(L.quickLabel(q, app.today))}</b><i>Appliquer</i></button>` : '';
}

function applyUnderstood() {
  const q = L.parseQuick(draft.title, app.today);
  if (!q) return;
  draft.title = q.title;
  if (q.urgent) draft.urgent = true;
  // Plusieurs horaires sans jour précisé (« matin, midi et soir ») : c'est une routine.
  if (q.days || (!q.date && q.times.length > 1)) {
    Object.assign(draft, { repeat: true, days: q.days ?? [...L.EVERY_DAY], slots: (q.times.length ? q.times : ['']).map(newSlot) });
  } else if (q.date || q.times.length) Object.assign(draft, { repeat: false, date: q.date ?? draft.date ?? app.today, time: q.times[0] ?? '', every: q.every ?? draft.every });
}

function saveDraft() {
  const d = draft, { state, today } = app;
  // Valider sans appuyer sur « Appliquer » : si on n'a touché à aucun réglage, on suit ce qui est écrit.
  if (!d.id && !d.touched) applyUnderstood();
  const title = d.title.trim(), note = d.note.trim();
  if (!title) return problem('Donne un titre pour enregistrer.', '#f-title');
  if (d.repeat && !d.days.length) return problem('Choisis au moins un jour.', '.weekpick button');
  if (d.repeat) {
    const slots = d.slots.filter((s, i, all) => all.findIndex(x => x.time === s.time) === i);
    const routine = state.routines.find(r => r.id === d.id);
    if (routine) {
      Object.assign(routine, { title, note });
      const v = L.currentVersion(routine);
      if (JSON.stringify([v.days, v.slots]) !== JSON.stringify([d.days, slots])) L.setSchedule(routine, d.days, slots, today);
    } else state.routines.push(L.createRoutine({ title, note, days: d.days, slots, start: today }));
  } else {
    const values = { title, note, date: d.date || null, time: d.date ? d.time : '', every: d.every || undefined, urgent: d.urgent, home: d.home.split('#')[0], section: d.home.split('#')[1] ?? '' };
    const task = state.tasks.find(t => t.id === d.id);
    if (task) Object.assign(task, values); else state.tasks.push({ id: L.uid(), doneOn: null, ...values });
  }
  sheet.close();
  commit();
  const where = L.homeLabel(state, d.home.split('#')[0]) || NO_LIST.toLowerCase();
  if (!d.id) toast(d.repeat ? 'Routine ajoutée' : `Ajoutée : ${d.date ? L.dayLabel(d.date, today).toLowerCase() : where}`);
}

function removeDraft() {
  const { kind, id, title } = draft, { state, today } = app, before = snapshot();
  if (kind === 'task') state.tasks = state.tasks.filter(t => t.id !== id);
  else {
    // La routine s'arrête hier : l'historique reste dans le calendrier.
    const r = state.routines.find(x => x.id === id);
    if (r.start >= today) state.routines = state.routines.filter(x => x !== r); else r.end = L.addDays(today, -1);
  }
  sheet.close();
  commit();
  toast(`« ${title} » supprimé`, undoTo(before));
}

/* ---------- Reporter, passer ---------- */

export function moveTo(id, day) {
  const before = snapshot(), task = app.state.tasks.find(t => t.id === id);
  task.date = day;
  commit();
  toast(`« ${task.title} » : ${L.dayLabel(day, app.today).toLowerCase()}`, undoTo(before));
}
const tomorrow = id => moveTo(id, L.addDays(app.today, 1));
export function skipKeys(id, keys) {
  const before = snapshot();
  for (const key of keys) L.skip(app.state, key, app.today);
  commit();
  toast(`« ${app.state.routines.find(r => r.id === id).title} » : pas aujourd'hui`, undoTo(before));
}

/* ---------- Domaines et projets ---------- */

// before : le projet devant lequel ranger le nouveau.
export function openPlace(values) {
  place = { id: null, title: '', type: 'area', area: '', ...values };
  const isArea = place.type === 'area', name = isArea ? 'domaine' : 'projet';
  openSheet(`<form method="dialog" id="place">${sheetHead(place.id ? `Modifier le ${name}` : `Nouveau ${name}`)}
    <input id="p-title" class="big" name="title" value="${esc(place.title)}" placeholder="${isArea ? 'Voyages & loisirs' : 'À acheter'}" aria-label="Nom" maxlength="200" autocomplete="off">
    ${isArea ? '' : `<label class="field"><span class="label">Domaine</span><select name="area"><option value="">Aucun</option>${app.state.areas.map(a => `<option value="${esc(a.id)}"${a.id === place.area ? ' selected' : ''}>${esc(a.title)}</option>`).join('')}</select></label>`}
    ${isArea ? `<fieldset class="icons"><legend class="label">Icône</legend>${Object.entries(L.AREA_ICONS).map(([id, label]) => `<label><input type="radio" name="icon" value="${id}"${id === (place.id ? L.areaIcon(place) : '') ? ' checked' : ''}><span>${ICON[id]}</span><b>${label}</b></label>`).join('')}</fieldset>` : ''}
    <button class="pill full">Enregistrer<i>${ICON.check}</i></button>
    ${place.id ? `<div class="chips">${isArea ? '<button type="button" data-act="hide-area">Masquer</button>' : ''}<button type="button" class="danger" data-act="delete-place">Supprimer le ${name}</button></div><p class="hint">Ses tâches ne sont pas perdues : elles restent dans « Toutes ».</p>` : ''}</form>`);
  if (!place.id) $('#p-title').focus();
}
function savePlace(data) {
  const { state } = app, title = String(data.get('title')).trim(), isArea = place.type === 'area';
  if (!title) return problem('Donne un nom pour enregistrer.', '#p-title');
  const pool = isArea ? state.areas : state.projects;
  // Sans choix, l'icône suit le nom.
  const icon = data.get('icon'), values = isArea ? { title, ...(icon && (!place.id || place.icon || icon !== L.areaIcon(place)) ? { icon } : {}) } : { title, area: String(data.get('area')) };
  const found = pool.find(x => x.id === place.id);
  if (found) Object.assign(found, values);
  else { const id = L.uid(), at = pool.findIndex(x => x.id === place.before); pool.splice(at < 0 ? pool.length : at, 0, { id, ...values }); app.trail.push(app.list); app.list = id; }
  sheet.close();
  commit();
}

function openSection(id = '') {
  const project = app.state.projects.find(p => p.id === app.list), found = project.sections?.find(x => x.id === id);
  sectionId = id;
  openSheet(`<form method="dialog" id="section">${sheetHead(found ? 'Modifier la section' : 'Nouvelle section')}
    <input id="s-title" class="big" name="title" value="${esc(found?.title)}" placeholder="IKEA, À la maison…" aria-label="Nom de la section" maxlength="200" autocomplete="off">
    <button class="pill full">Enregistrer<i>${ICON.check}</i></button>
    ${found ? '<div class="chips"><button type="button" class="danger" data-act="delete-section">Supprimer la section</button></div><p class="hint">Ses tâches restent dans le projet.</p>' : ''}</form>`);
  if (!found) $('#s-title').focus();
}
let sectionId = '';
function saveSection(title) {
  if (!title) return problem('Donne un nom pour enregistrer.', '#s-title');
  const project = app.state.projects.find(p => p.id === app.list), found = project.sections?.find(x => x.id === sectionId);
  if (found) found.title = title; else (project.sections ??= []).push({ id: L.uid(), title });
  sheet.close();
  commit();
}

/* ---------- Bilans ---------- */

// La fenêtre du soir : la journée d'un coup d'œil, puis demain (météo, agenda, tâches).
let eveningOf = '';
export function openEvening() {
  const { state, today } = app;
  eveningOf = state.reviews.day = today;
  drawEvening();
}
function drawEvening() {
  const { state, today } = app, next = L.addDays(today, 1);
  if (eveningOf !== today) return sheet.close(); // minuit est passé
  const { tasks, routines, left } = L.dayReview(state, today), done = tasks.done + routines.done, total = tasks.total + routines.total, part = total ? done / total : 0;
  const drunk = state.hide['home:water'] ? 0 : state.water[today] ?? 0;
  const line = [tasks.total ? `${tasks.done} sur ${plural(tasks.total, 'tâche')}` : '', routines.total ? `${routines.done} sur ${plural(routines.total, 'routine')}` : '', drunk ? `${L.liters(drunk)} d'eau` : ''].filter(Boolean);
  const mood = !total ? 'Journée tranquille' : part === 1 ? 'Tout est fait, bravo' : part >= .6 ? 'Belle journée' : 'Ta journée';
  const data = W.weather(state.place), at = data?.daily.time.indexOf(next) ?? -1, d = data?.daily, rain = d?.precipitation_probability_max?.[at] ?? 0;
  const events = agenda.eventsOn(next), plan = L.occurrences(state, next, today).filter(o => o.kind === 'task' && !o.done);
  openSheet(`<div class="sheet-body" id="evening"><div class="sheet-head"><h2 id="sheet-title">Bonsoir${state.name ? ` ${esc(state.name)}` : ''}</h2><button type="button" class="round" data-act="close" aria-label="Fermer">${ICON.close}</button></div>
    <section class="today-sum">${total ? `<div class="ring-day" style="--p:${Math.round(part * 100)}%"><b>${done}<small>/${total}</small></b></div>` : ''}<div><h3>${mood}</h3>${line.map(l => `<p>${l}</p>`).join('')}</div></section>
    ${left.length ? `<button type="button" class="quiet wide" data-act="rv-move-all">${left.length > 1 ? `Reporter les ${left.length} tâches restantes` : 'Reporter la tâche restante'} à demain</button>` : ''}
    ${quoteLine()}
    <section class="next-day"><h3>Demain<small>${esc(L.toDate(next).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))}</small></h3>
      ${at < 0 ? '' : `<div class="morrow">${W.weatherIcon(d.weather_code[at], 1)}<span><b>${W.describe(d.weather_code[at])[1]}</b>${rain >= 10 ? `<small>${rain} % de risque de pluie</small>` : ''}</span><strong>${Math.round(d.temperature_2m_max[at])}°<small>${Math.round(d.temperature_2m_min[at])}°</small></strong></div>`}
      ${events.length || plan.length ? `<ul class="tomorrow">${events.map(e => eventRow(e, next)).join('')}${plan.map(o => `<li class="row todo"><div class="row-in"><i class="box"></i><div class="row-body"><span class="row-text"><b>${esc(o.title)}</b></span>${o.time ? `<time>${o.time}</time>` : ''}</div></div></li>`).join('')}</ul>` : '<p class="hint">Rien de prévu, profites-en.</p>'}</section>
    <button type="button" class="pill full" data-act="close">Bonne nuit<i>${ICON.moon}</i></button></div>`, drawEvening, true);
}

// Une notification touchée : ce qu'elle rappelait, à cocher ou à remettre d'une heure.
let recalled = [];
function drawReminder() {
  const { state, today } = app;
  const items = recalled.map(([day, key]) => ({ day, o: L.occurrences(state, day, today).find(x => x.key === key) })).filter(x => x.o), left = items.filter(x => !x.o.done && !x.o.skipped);
  if (!items.length) return sheet.close();
  openSheet(`<div class="sheet-body" id="recall">${sheetHead(left.length ? 'À faire' : "C'est fait")}
    <ul class="recall">${items.map(({ day, o }) => `<li><button type="button" class="recall-row" data-act="recall-one" data-kind="${o.kind}" data-id="${esc(o.id)}" data-key="${esc(o.key)}" data-day="${day}" aria-pressed="${o.done}"><i class="box">${o.done ? ICON.check : ''}</i><span><b>${esc(o.title)}</b>${o.note ? `<small>${esc(o.note.slice(0, 200))}</small>` : ''}</span>${o.time ? `<time>${o.time}</time>` : ''}</button></li>`).join('')}</ul>
    ${left.length ? `<div class="recall-acts"><button type="button" class="pill full" data-act="recall-done">${left.length > 1 ? 'Tout est fait' : 'Fait'}<i>${ICON.check}</i></button>${P.linked() ? `<button type="button" class="quiet wide" data-act="recall-later">${ICON.alarm}Dans 1 heure</button>` : ''}</div>` : ''}</div>`, drawReminder, true);
}
const recallLeft = () => recalled.filter(([day, key]) => { const o = L.occurrences(app.state, day, app.today).find(x => x.key === key); return o && !o.done && !o.skipped; });
export function openTap(go) {
  if (!app.state.ready) return;
  // Une saisie en cours passe avant.
  if (document.querySelector('dialog[open] :is(input:not([type=hidden], [type=file]), textarea)')) return toast('Ferme cette fenêtre pour retrouver ton rappel.');
  if (Array.isArray(go?.r)) { recalled = go.r.filter(x => typeof x?.[0] === 'string' && typeof x[1] === 'string'); return drawReminder(); }
  if (typeof go?.e === 'string') return openDay(go.e);
  if (go?.w) return openWater();
  if (go?.s === app.today) { openEvening(); save(); }
}
const RECALL = {
  'recall-one': el => { const { kind, id, key, day } = el.dataset; L.toggle(app.state, kind, id, key, day, new Date()); commit(); },
  'recall-done': () => {
    const before = snapshot();
    for (const [day, key] of recallLeft()) { const o = L.occurrences(app.state, day, app.today).find(x => x.key === key); L.toggle(app.state, o.kind, o.id, key, day, new Date()); }
    dismiss(); commit(); toast('Bravo, c\'est fait', undoTo(before));
  },
  'recall-later': () => {
    let at = 0;
    for (const [day, key] of recallLeft()) at = L.postpone(app.state, day, [key], Date.now());
    dismiss(); commit(); toast(`Je te le rappelle à ${L.nowTime(new Date(at))}`);
  },
};

// Le lien entre les mesures : une phrase, ou ce qu'il manque pour en trouver un.
function linkCard() {
  const { text, detail, left, any } = L.link(app.state, app.today);
  if (text) return `<div class="link-card"><small>Ce que disent tes mesures</small><b>${text}</b><span>${detail}</span></div>`;
  return any ? `<p class="week-line">${left ? `Encore ${plural(left, 'jour')} de mesures pour chercher un lien entre ton sommeil et tes pas` : 'Pas de lien net entre tes mesures pour l\'instant'}</p>` : '';
}

function openWeekReview() {
  const { state, today } = app, end = L.weekEnd(today), w = L.weekReview(state, end), tips = L.advice(state, today);
  const gap = w.previous === null || w.rate === null ? null : w.rate - w.previous;
  const short = day => L.toDate(day).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const tip = (a, i) => `<div class="tip"><p>${a.day !== undefined ? `<b>« ${esc(a.title)} » n'est jamais coché le ${L.DAYS[a.day]}.</b> Retirer ce jour ?` : `<b>« ${esc(a.title)} »${a.time ? ` de ${a.time}` : ''} est souvent oublié.</b> Retirer cet horaire ?`}</p>
    <div class="actions"><button type="button" class="quiet white" data-act="tip-yes" data-i="${i}">Retirer</button><button type="button" class="quiet" data-act="tip-no" data-i="${i}">Garder</button></div></div>`;
  const mood = w.rate === null ? 'Ta semaine' : w.rate >= 80 ? 'Belle semaine' : w.rate >= 50 ? 'Bonne semaine' : 'Semaine tranquille', open = !!$('#weekly details[open]');
  openSheet(`<form method="dialog" id="weekly">${sheetHead(mood)}
    <div class="stage"></div>
    <dl class="facts"><div><dt>${w.tasksDone > 1 ? 'Tâches finies' : 'Tâche finie'}</dt><dd>${w.tasksDone}</dd></div><div><dt>Routines</dt><dd>${w.rate === null ? '–' : `${w.rate} %`}</dd></div><div><dt>Nuit moyenne</dt><dd>${w.night === null ? '–' : L.duration(w.night)}</dd></div></dl>
    <p class="week-line">Du ${short(w.from)} au ${short(end)}${gap === null ? '' : gap === 0 ? '<br>Autant de routines que la semaine d\'avant' : `<br>Routines : ${Math.abs(gap)} point${Math.abs(gap) > 1 ? 's' : ''} de ${gap > 0 ? 'plus' : 'moins'} que la semaine d'avant`}</p>
    ${linkCard()}
    ${w.rows.length ? `<details${open ? ' open' : ''}><summary>Routine par routine</summary><ul class="rates">${w.rows.map(r => `<li><span><b>${esc(r.title)}</b><small>${r.done} sur ${r.total}</small></span><i style="--p:${Math.round(r.done / r.total * 100)}%"></i></li>`).join('')}</ul></details>` : ''}
    ${tips.length ? `<div class="field"><span class="label">À ajuster</span>${tips.map(tip).join('')}</div>` : ''}
    <button type="button" class="pill full" data-act="rv-week">C'est vu<i>${ICON.check}</i></button></form>`, openWeekReview);
  // Il fête une semaine tenue à 80 %, sinon il marche.
  S.lendAvatar($('#weekly .stage'), w.rate >= 80 ? 1 : Math.max(.3, (w.rate ?? 0) / 100));
}

/* ---------- Bienvenue ---------- */

const STARTERS = [
  { title: 'Me lever', times: ['07:15'], days: L.EVERY_DAY }, { title: 'Magnésium', times: ['08:00', '12:30', '20:00'], days: L.EVERY_DAY },
  { title: 'Lire', times: ['21:30'], days: L.EVERY_DAY }, { title: 'Course à pied', times: ['10:00'], days: [6] },
];

export function openWelcome() {
  openSheet(`<form method="dialog" id="welcome"><div class="sheet-head"><h2 id="sheet-title">Bienvenue dans Kairo</h2></div>
    <label class="field"><span class="label">Ton prénom</span><input name="name" maxlength="40" autocomplete="given-name"></label>
    <fieldset class="field"><legend class="label">Pour commencer</legend>${STARTERS.map((s, i) => `<label class="option"><input type="checkbox" name="s${i}"${i < 3 ? ' checked' : ''}>
      <span><b>${s.title}</b><small>${L.scheduleLabel({ days: s.days, slots: s.times.map(time => ({ time })) })}</small></span></label>`).join('')}
      <p class="hint">Tout se modifie ensuite en touchant une ligne.</p></fieldset>
    <button class="pill full">Commencer<i>${ICON.check}</i></button></form>`);
}


/* ---------- Recherche partout, nouveautés ---------- */

export function openFind() {
  openSheet(findView());
  sheet.scrollTop = 0;
  $('#find-q').focus({ preventScroll: true });
}
const openNews = () => openSheet(`<div class="sheet-body">${sheetHead('Nouveautés')}${NEWS.map(([v, list], i) => `<section class="news"><h3>Version ${i ? v : version()}${i ? '' : '<small>La tienne</small>'}</h3><ul>${list.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>`).join('')}</div>`);

/* ---------- Notifications ---------- */

const PUSH_SAYS = {
  install: "Ouvre Kairo depuis son icône, sur l'écran d'accueil : dans Safari, l'iPhone ne permet pas les notifications.",
  refused: "Les notifications sont refusées. Autorise-les dans les réglages de l'iPhone : Notifications, puis Kairo.",
  net: "Pas de réponse à cette adresse. Vérifie-la, ainsi que ta connexion.",
  kv: "Le programme répond, mais son espace KV n'est pas relié sous le nom KAIRO.",
  appareil: "Ce programme est déjà relié à un autre appareil. Efface « appareil » dans l'espace KV, puis recommence.",
  push: "L'iPhone n'a pas pu s'inscrire aux notifications. Réessaie dans un instant.",
  send: "Kairo est relié, mais Apple a refusé l'envoi. Retire la liaison, puis recommence.",
  other: "Cette adresse ne répond pas comme prévu. Vérifie le code collé dans Cloudflare.",
};
const pushSays = e => PUSH_SAYS[e.why] ?? PUSH_SAYS.other;
// Les notifications reçues : les ouvrir, ou les effacer.
function openInbox() {
  const list = P.inbox();
  openSheet(`<div class="sheet-body" id="inbox">${sheetHead('Notifications')}
    ${list.length ? `<ul class="notes">${list.map(n => `<li><button type="button" class="note-row" data-act="note-open" data-id="${esc(n.tag)}"><b>${esc(n.title)}</b><small>${esc(n.body || L.nowTime(new Date(n.at)))}</small></button><button type="button" class="round" data-act="note-drop" data-id="${esc(n.tag)}" aria-label="Effacer ${esc(n.title)}">${ICON.close}</button></li>`).join('')}</ul>
    ${list.length > 1 ? '<button type="button" class="quiet wide" data-act="note-clear">Tout effacer</button>' : ''}` : '<p class="hint">Rien à traiter pour le moment.</p>'}</div>`, openInbox);
}
async function dropNotes(tags) { await P.discard(tags, app.today); app.render(); if ($('#inbox')) { if (P.inbox().length) openInbox(); else dismiss(); } app.onSave(); }
// Les rappels à venir : supprimer l'un d'eux ne touche ni la tâche ni la routine.
function openUpcoming() {
  const list = upcoming().slice(0, 30), days = Map.groupBy ? Map.groupBy(list, r => L.dayKey(new Date(r.at))) : list.reduce((m, r) => { const d = L.dayKey(new Date(r.at)); return m.set(d, [...(m.get(d) ?? []), r]); }, new Map());
  openSheet(`<div class="sheet-body" id="upcoming">${sheetHead('À venir')}
    ${list.length ? `<p class="hint">Supprimer un rappel ne supprime ni la tâche, ni la routine, ni le rendez-vous.</p>${[...days].map(([day, rows]) => `<section><h3>${L.dayLabel(day, app.today)}</h3><ul class="notes">${rows.map(r => `<li><div class="note-row"><b>${esc(r.title)}</b><small>${r.time}</small></div><button type="button" class="round" data-act="note-mute" data-id="${r.id}" aria-label="Supprimer le rappel ${esc(r.title)}">${ICON.close}</button></li>`).join('')}</ul></section>`).join('')}` : '<p class="hint">Aucun rappel à venir.</p>'}</div>`, openUpcoming);
}
const NOTES = {
  'push-in': openInbox, 'push-next': openUpcoming,
  'note-open': async el => { const n = P.inbox().find(x => x.tag === el.dataset.id); if (!n) return; if (!n.task) await P.discard([n.tag]); sheet.close(); app.render(); app.onSave(); openTap(n.go); },
  'note-drop': el => dropNotes([el.dataset.id]),
  'note-clear': () => dropNotes(P.inbox().map(n => n.tag)),
  'note-mute': el => { const r = upcoming().find(x => x.id === el.dataset.id), before = snapshot(); if (!r) return; L.muteReminder(app.state, r, Date.now()); commit(); toast('Ce rappel ne sonnera pas', undoTo(before)); },
};
function openPush(message = P.linked() && P.problem() ? PUSH_SAYS[P.problem()] : '', address = '') {
  const note = message ? `<p class="hint warn" role="alert">${message}</p>` : '';
  openSheet(`<form method="dialog" id="push">${sheetHead(P.linked() ? 'Liaison' : 'Notifications')}
    ${P.linked() ? `<p>Kairo est relié à ton programme Cloudflare, qui envoie tes notifications quand il est fermé.</p>${note}
    <p class="hint" id="push-state">Un essai part deux minutes après, une fois Kairo fermé.</p>
    <div class="chips"><button type="button" data-act="push-trial">Essai</button><button type="button" data-act="push-check">Vérifier</button><button type="button" class="danger" data-act="push-forget">Retirer</button></div>`
    : `<p>Pour te prévenir quand il est fermé, Kairo a besoin d'un petit programme gratuit chez Cloudflare. Il se prépare une fois, sur ordinateur.</p>
    <label class="field"><span class="label">Adresse du programme</span><input name="url" value="${esc(address)}" inputmode="url" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="200" placeholder="kairo.ton-nom.workers.dev"></label>
    ${note}<button class="pill full">Activer les notifications<i>${ICON.check}</i></button>
    <p class="hint">Cloudflare ne verra que les heures : les textes sont chiffrés sur ton téléphone.</p>`}</form>`, P.linked() ? () => openPush() : null);
}
async function savePush(text) {
  const url = P.readAddress(text);
  if (!url) return problem("Colle l'adresse entière, elle finit par workers.dev.", '#push [name=url]');
  toast('Liaison en cours…');
  let why = '';
  try { await P.link(url); await P.sync(upcoming()); } catch (e) { why = pushSays(e); }
  app.onSave();
  app.render();
  if (!$('#push')) return;
  openPush(why, url);
  if (!why) toast('Kairo est relié : une notification arrive');
}
async function pushTrial() {
  try { await P.trial(upcoming()); } catch (e) { return openPush(pushSays(e)); }
  if ($('#push-state')) $('#push-state').textContent = "C'est parti. Ferme Kairo et verrouille ton téléphone : la notification arrive dans 2 minutes environ.";
}
async function pushCheck() {
  let says;
  try {
    const { reveil, dernier } = await P.state();
    says = !reveil ? "Le réveil de Cloudflare n'a pas encore tourné. Il peut mettre 15 minutes à démarrer. Ensuite, vérifie le déclencheur Cron."
      : !dernier ? 'Le réveil fonctionne. Aucune notification envoyée pour le moment.'
      : [200, 201].includes(dernier.envoi) ? `Dernier envoi accepté ${L.dayLabel(L.dayKey(new Date(dernier.quand)), app.today).toLowerCase()} à ${L.nowTime(new Date(dernier.quand))}.`
      : `Dernier envoi refusé (code ${dernier.envoi}). Retire la liaison, puis recommence.`;
  } catch (e) { says = pushSays(e); }
  if ($('#push-state')) $('#push-state').textContent = says;
}

/* ---------- Comptes à rebours ---------- */

const openCounts = () => openSheet(countView(sheetHead), openCounts);
function saveCount(title, date, cal) {
  if (date < app.today) return problem('Choisis une date à venir', '#count [name=date]');
  if (!L.addCount(app.state, title, date, cal)) return toast('Déjà dans tes comptes à rebours');
  commit();
  openCounts();
  sheet.scrollTop = 0;
}
function dropCount(id) {
  const before = snapshot();
  app.state.counts = app.state.counts.filter(c => c.id !== id);
  commit();
  openCounts();
  toast('Compte à rebours retiré', undoTo(before));
}

/* ---------- Un jour du calendrier, affichage des tâches ---------- */

const waitable = e => e.first > app.today && !L.isBirthday(e) && !app.state.counts.some(c => c.title === e.title && c.date === e.first);
export function openDay(day) {
  const events = agenda.eventsOn(day);
  const title = L.toDate(day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  openSheet(`<div class="sheet-body">${sheetHead(title[0].toUpperCase() + title.slice(1))}
    ${events.length ? `<ul class="tomorrow">${events.map(e => eventRow(e, day, false, waitable(e) ? `<button type="button" class="round" data-act="count-pick" data-title="${esc(e.title)}" data-day="${e.first}" aria-label="Compter les jours jusqu'à ${esc(e.title)}">${ICON.alarm}</button>` : '')).join('')}</ul>` : '<p class="hint">Rien de prévu ce jour-là.</p>'}</div>`);
}

function openCalendars() {
  openSheet(`<div class="sheet-body">${sheetHead('Agendas affichés')}
    <div class="set-box">${agenda.list().map(c => `<button type="button" class="switch" role="switch" aria-checked="${!c.hidden}" data-act="cal-toggle" data-id="${esc(c.id)}"><u class="cal-dot" style="background:${c.color}"></u><span>${esc(c.name)}</span><i></i></button>`).join('')}</div>
    <button type="button" class="quiet wide" data-act="agenda">Noms, couleurs et synchronisation</button></div>`, openCalendars);
}

function openDisplay() {
  const t = displayToggles();
  const part = (label, html) => (html ? `<div class="field"><span class="label">${label}</span><div class="set-box">${html}</div></div>` : '');
  openSheet(`<div class="sheet-body">${sheetHead('Afficher dans Tâches')}${part('Listes', t.lists)}${part('Domaines', t.areas)}${part('Détails', t.details)}
    <p class="hint">Masquer ne supprime rien : tout réapparaît en réactivant l'interrupteur.</p></div>`, openDisplay);
}

/* ---------- Eau et météo ---------- */

function openWater() {
  const { state, today } = app, ml = state.water[today] ?? 0;
  const days = Array.from({ length: 7 }, (_, i) => L.addDays(today, i - 6));
  openSheet(`<div class="sheet-body">${sheetHead('Eau')}
    <div class="lead"><strong class="huge">${L.liters(ml)}</strong><p>${ml >= state.waterGoal ? 'Objectif atteint' : `Encore ${L.liters(state.waterGoal - ml)} pour atteindre ${L.liters(state.waterGoal)}`}</p></div>
    <div class="drinks">${[[-state.waterGlass, 'minus', 'Retirer'], [state.waterGlass, 'plus', 'Un verre'], [500, 'plus', 'Une bouteille']].map(([n, icon, label]) => `<button type="button" class="quiet${n === state.waterGlass ? ' white' : ''}" data-act="drink" data-ml="${n}"${n < 0 && !ml ? ' disabled' : ''}><b>${label}</b><small>${Math.abs(n)} ml</small></button>`).join('')}</div>
    <div class="field"><span class="label">7 derniers jours</span><div class="bars water-bars" role="img" aria-label="${days.map(d => `${L.dayLabel(d, today)} ${L.liters(state.water[d] ?? 0)}`).join(', ')}">
      ${days.map(d => `<div><i style="--p:${Math.min(100, Math.round((state.water[d] ?? 0) / state.waterGoal * 100))}%"></i><span>${L.DAYS[L.weekday(d)][0].toUpperCase()}</span></div>`).join('')}</div></div>
    <div class="set-box">${stepper('waterGoal', 'Objectif par jour', L.liters(state.waterGoal), 250)}${stepper('waterGlass', "Taille d'un verre", `${state.waterGlass} ml`, 50)}</div></div>`, openWater);
}

/* ---------- Santé ---------- */

const walkSheet = () => S.current() === 'walks';
let stepDay = null, stepWeek = 0; // le jour touché, et de combien de semaines on a reculé
const DAY_SHORT = day => L.dayLabel(day, app.today).replace(/^\S+\. /, '').toLowerCase();
function openSteps() {
  const { state, today } = app, walk = walkSheet(), values = walk ? state.walks : state.steps, show = walk ? S.decimal : S.count;
  const end = L.addDays(today, -7 * stepWeek), days = Array.from({ length: 7 }, (_, i) => L.addDays(end, i - 6)), known = days.filter(d => values[d] !== undefined);
  const older = Object.keys(values).some(d => d < days[0]), on = days.includes(stepDay) ? stepDay : null, unit = walk ? 'km' : 'pas', n = values[on];
  // La journée en cours fausserait la moyenne.
  const past = known.filter(d => d !== today), sum = past.reduce((n, d) => n + values[d], 0) / past.length, mean = past.length ? (walk ? sum : Math.round(sum)) : null;
  const top = Math.max(walk ? .1 : state.stepGoal, ...known.map(d => values[d]));
  openSheet(`<div class="sheet-body">${sheetHead(walk ? 'Distance' : 'Pas')}
    <div class="lead">${on ? `<strong class="huge">${n === undefined ? '–' : show(n)}</strong><p>${n === undefined ? 'Pas de relevé' : unit} · ${L.dayLabel(on, today).toLowerCase()}</p>` : mean === null ? `<p>${older || stepWeek ? 'Pas de relevé cette semaine-là.' : 'Tes jours apparaîtront après ton premier relevé.'}</p>` : `<strong class="huge">${show(mean)}</strong><p>${unit} par jour en moyenne${stepWeek ? '' : ", sans compter aujourd'hui"}</p>`}</div>
    <div class="week-nav"><button type="button" class="round" data-act="step-week" data-by="1" aria-label="Semaine précédente"${older ? '' : ' disabled'}>${ICON.prev}</button><b>${stepWeek ? `${DAY_SHORT(days[0])} – ${DAY_SHORT(end)}` : '7 derniers jours'}</b><button type="button" class="round" data-act="step-week" data-by="-1" aria-label="Semaine suivante"${stepWeek ? '' : ' disabled'}>${ICON.next}</button></div>
    <div class="step-bars${walk ? ' walk' : ''}" role="group" aria-label="Jour par jour" style="--goal:${state.stepGoal / top * 100}%">
      ${days.map(d => { const n = values[d]; return `<button type="button" data-act="step-day" data-day="${d}" aria-pressed="${d === on}" aria-label="${L.dayLabel(d, today)} : ${n === undefined ? 'pas de relevé' : `${show(n)} ${unit}`}" class="${!walk && n >= state.stepGoal ? 'won' : ''}${d === today ? ' now' : ''}"><small>${n === undefined ? '–' : show(n)}</small><p><i style="height:${(n ?? 0) / top * 100}%"></i></p><span>${L.DAYS[L.weekday(d)].slice(0, 3)}</span></button>`; }).join('')}</div>
    <div class="set-box">${walk ? stepper('walkGoal', 'Objectif par jour', state.walkGoal ? `${state.walkGoal} km` : 'Aucun', 1) : stepper('stepGoal', 'Objectif par jour', S.count(state.stepGoal), 500)}<button type="button" class="set-row" data-act="steps-guide"><span>Raccourci de l'iPhone</span>${ICON.next}</button></div></div>`, openSteps);
}
function openWeight() {
  const { state, today } = app, last = L.lastWeight(state, today), change = L.weightChange(state, today);
  const recent = Object.keys(state.weights).filter(d => d <= today).sort().reverse().slice(0, 5);
  openSheet(`<form method="dialog" id="weight">${sheetHead('Mon poids')}
    <div class="weigh"><button type="button" class="round" data-act="weight-by" data-by="-0.1" aria-label="Retirer 100 grammes">${ICON.minus}</button>
      <label><input name="kg" inputmode="decimal" autocomplete="off" maxlength="6" placeholder="00,0" aria-label="Poids en kilos" value="${last ? S.kilos(last.kg) : ''}"><span>kg</span></label>
      <button type="button" class="round" data-act="weight-by" data-by="0.1" aria-label="Ajouter 100 grammes">${ICON.plus}</button></div>
    <button class="pill full">Enregistrer pour aujourd'hui<i>${ICON.check}</i></button>
    ${change ? `<div class="field"><span class="label">${S.changeLabel(change)}</span>${S.spark('weights')}</div>` : ''}
    ${recent.length ? `<div class="set-box">${recent.map(d => `<div class="set-row"><span>${L.dayLabel(d, today)}</span><b>${S.kilos(state.weights[d])} kg</b><button type="button" class="round" data-act="weight-drop" data-day="${d}" aria-label="Retirer la pesée : ${L.dayLabel(d, today).toLowerCase()}">${ICON.trash}</button></div>`).join('')}</div>` : ''}
    <p class="hint">Ton poids reste sur cet appareil et dans tes copies de sauvegarde.</p></form>`);
}
function weightBy(by) {
  const input = $('#weight [name=kg]'), kg = L.readDecimal(input.value, 20, 400, 1);
  if (kg === null) return problem('Écris d\'abord ton poids.', '#weight [name=kg]');
  input.value = S.kilos(Math.min(400, Math.max(20, Number((kg + by).toFixed(1)))));
}
function saveWeight(text) {
  const kg = L.readDecimal(text, 20, 400, 1), before = snapshot();
  if (kg === null || !/^\s*\d{2,3}(?:[.,]\d+)?\s*$/.test(text)) return problem('Écris ton poids en kilos, par exemple 70,5.', '#weight [name=kg]');
  app.state.weights[app.today] = kg;
  S.choose('weights');
  sheet.close();
  commit();
  toast(`${S.kilos(kg)} kg notés`, undoTo(before));
}
function dropWeight(day) {
  const before = snapshot();
  delete app.state.weights[day];
  commit();
  openWeight();
  toast('Pesée retirée', undoTo(before));
}
function openNight() {
  const { state, today } = app, days = Object.keys(state.nights).filter(d => d <= today).sort().reverse(), night = state.nights[today] ?? { ...(state.nights[days[0]] ?? { bed: '23:00', up: '07:15' }), ...(L.wakeTime(state, today) && { up: L.wakeTime(state, today) }) };
  openSheet(`<form method="dialog" id="night">${sheetHead('Ma nuit')}
    <strong class="huge night-long">${L.duration(L.asleep(night))}</strong>
    <div class="pair"><label><span>Coucher</span><input type="time" name="bed" value="${night.bed}" required></label><label><span>Lever</span><input type="time" name="up" value="${night.up}" required></label></div>
    <button class="pill full">Enregistrer cette nuit<i>${ICON.check}</i></button>
    ${days.length ? `<div class="set-box">${days.slice(0, 5).map(d => `<div class="set-row"><span>${L.dayLabel(d, today)}</span><b>${L.duration(L.asleep(state.nights[d]))}</b><button type="button" class="round" data-act="night-drop" data-day="${d}" aria-label="Retirer la nuit : ${L.dayLabel(d, today).toLowerCase()}">${ICON.trash}</button></div>`).join('')}</div>` : ''}</form>`);
}
// Juste après « Me lever » : l'heure du lever est déjà connue.
export function openMorning() {
  const { state, today } = app;
  if (sheet.open || state.nights[today]) return;
  const up = L.wakeTime(state, today), last = Object.keys(state.nights).filter(d => d < today).sort().at(-1), bed = L.bedtime(state, today) ?? state.nights[last]?.bed ?? '23:00';
  if (!up) return;
  openSheet(`<form method="dialog" id="night">${sheetHead('Bien dormi ?')}
    <strong class="huge night-long">${L.asleep({ bed, up }) ? L.duration(L.asleep({ bed, up })) : '–'}</strong>
    <div class="pair"><label><span>Tu t'es couché à</span><input type="time" name="bed" value="${bed}" required></label><label><span>Levé à</span><input type="time" name="up" value="${up}" required></label></div>
    <button class="pill full">C'est noté<i>${ICON.check}</i></button></form>`);
}
function saveNight(bed, up) {
  const night = { bed, up }, before = snapshot();
  if (!/^\d\d:\d\d$/.test(bed) || !/^\d\d:\d\d$/.test(up) || !L.asleep(night)) return problem('Vérifie tes heures de coucher et de lever.', '#night [name=bed]');
  app.state.nights[app.today] = night;
  S.choose('nights');
  sheet.close();
  commit();
  toast(`${L.duration(L.asleep(night))} de sommeil`, undoTo(before));
}
function dropNight(day) {
  const before = snapshot();
  delete app.state.nights[day];
  commit();
  openNight();
  toast('Nuit retirée', undoTo(before));
}
function openStepsGuide() {
  const step = (title, text) => `<li><b>${title}</b><p>${text}</p></li>`;
  openSheet(`<div class="sheet-body">${sheetHead('Préparer mon raccourci')}
    <p class="lead">À faire une seule fois, sur ton iPhone, pour lire tes pas. Les noms peuvent changer un peu selon ta version d'iOS.</p>
    <ol class="steps">
      ${step('Crée le raccourci', `Ouvre l'app Raccourcis, touche +, puis renomme-le exactement « ${S.SHORTCUT} ».`)}
      ${step('Rechercher des échantillons de santé', 'Ajoute cette action. Type : <b>Nombre de pas</b>. Date de début : dans les <b>7 derniers jours</b>. Regrouper par : <b>Jour</b>. Laisse la limite désactivée.')}
      ${step('Répéter avec chacun', 'Ajoute cette action : elle reprend toute seule les échantillons.')}
      ${step('Texte', 'Place cette action <b>à l\'intérieur</b> de la répétition. Insère la variable <b>Élément répété</b>, touche-la et choisis <b>Date de début</b>. Tape un espace, le signe = et un espace. Insère encore <b>Élément répété</b>, touche-la et choisis <b>Valeur</b>.')}
      ${step('Copier dans le presse-papiers', 'Place cette action tout en bas, <b>après</b> « Terminer la répétition ». Elle doit copier <b>Résultats de la répétition</b>.')}
      ${step('Essaie', 'Lance le raccourci, autorise l\'accès aux pas, puis reviens dans Kairo.')}
    </ol>
    <details><summary>Ajouter la distance <span>facultatif</span></summary><ol class="steps">
      ${step('Une deuxième recherche', 'Sous « Terminer la répétition », ajoute encore <b>Rechercher des échantillons de santé</b>. Type : <b>Distance de marche et de course</b>. Unité : <b>km</b>. Mêmes réglages : 7 derniers jours, regrouper par Jour.')}
      ${step('Une deuxième répétition', 'Ajoute <b>Répéter avec chacun</b>, avec un <b>Texte</b> à l\'intérieur, comme pour les pas. Ajoute en plus <b>km</b> et un espace tout au début.')}
      ${step('Réunis les deux', 'Tout en bas, ajoute un <b>Texte</b> avec les deux <b>Résultats de la répétition</b>, un par ligne. « Copier dans le presse-papiers » doit copier ce texte.')}
    </ol></details>
    <button type="button" class="quiet white wide" data-act="steps-paste">Coller mon relevé</button>
    <p class="hint">Compare une fois avec l'app Santé. Tes mesures restent sur cet appareil et dans tes copies de sauvegarde.</p></div>`);
}
// Le téléphone demande de confirmer le collage. S'il refuse, on peut coller à la main.
// Raccourcis peut copier une liste en plusieurs morceaux : on les réunit, un par ligne.
async function readClipboard() {
  if (!navigator.clipboard.read) return navigator.clipboard.readText();
  const parts = [];
  for (const item of await navigator.clipboard.read()) if (item.types.includes('text/plain')) parts.push(await (await item.getType('text/plain')).text());
  return parts.join('\n');
}
async function pasteSteps() {
  let text;
  try { text = await readClipboard(); } catch { return openStepsPaste(); }
  addSteps(text);
}
function addSteps(text) {
  const why = S.takeSteps(text);
  if (why) openStepsPaste(why, text); else if (sheet.open) sheet.close();
}
const WHY = {
  none: "Je n'y trouve pas tes pas.",
  group: 'Il y a plusieurs relevés pour un même jour. Dans le raccourci, choisis « Regrouper par : Jour ».',
  today: "Les autres jours sont ajoutés, mais il manque les pas d'aujourd'hui.",
};
function openStepsPaste(why = '', text = '') {
  const got = String(text).trim();
  openSheet(`<form method="dialog" id="steps-paste">${sheetHead('Coller mon relevé')}
    ${why ? `<p class="lead">${got ? WHY[why] : 'Le presse-papiers ne contient pas de texte. Lance d\'abord le raccourci.'}</p>` : ''}
    ${got ? `<div class="field"><span class="label">Ce que Kairo a reçu</span><pre class="got">${esc(got.slice(0, 600))}</pre></div>` : ''}
    <label class="field"><span class="label">${why ? "Tu peux écrire ton nombre de pas d'aujourd'hui" : 'Colle ton relevé, ou écris ton nombre de pas'}</span><textarea name="text" rows="${why ? 1 : 5}" autocomplete="off" spellcheck="false" placeholder="Par exemple 5320"></textarea></label>
    <button class="pill full">Ajouter<i>${ICON.check}</i></button></form>`);
}

function openWeather() {
  const { place } = app.state, data = W.weather(place);
  if (!data) return openCity();
  const { current: c, daily: d } = data;
  openSheet(`<div class="sheet-body">${sheetHead(esc(place.name))}
    <div class="lead"><strong class="huge">${Math.round(c.temperature_2m)}°</strong><p>${W.describe(c.weather_code, c.is_day)[1]}, ressenti ${Math.round(c.apparent_temperature)}°</p></div>
    <ul class="hours">${W.nextHours(data).map(h => `<li><span>${h.hour}</span>${W.weatherIcon(h.code, h.isDay)}<b>${h.temp}°</b><small>${h.rain >= 10 ? `${h.rain} %` : ''}</small></li>`).join('')}</ul>
    <ul class="forecast">${d.time.map((day, i) => `<li><b>${esc(L.dayLabel(day, app.today))}</b><small>${d.precipitation_probability_max?.[i] >= 10 ? `${d.precipitation_probability_max[i]} %` : ''}</small>${W.weatherIcon(d.weather_code[i], 1)}<span>${Math.round(d.temperature_2m_min[i])}° / ${Math.round(d.temperature_2m_max[i])}°</span></li>`).join('')}</ul>
    <p class="hint">Les pourcentages sont les risques de pluie. Prévisions Open-Meteo.</p>
    <button type="button" class="quiet wide" data-act="city">Changer de ville</button></div>`);
}

function openFeasts() {
  const { today } = app;
  openSheet(`<div class="sheet-body">${sheetHead('Prochaines fêtes')}
    <div class="set-box feasts">${nextFeasts(today).map(f => `<button type="button" class="set-row" data-act="feast" data-key="${f.theme}"><i style="background:linear-gradient(135deg, ${THEMES[f.theme].tones.join(', ')})"></i><span>${THEMES[f.theme].name}<small>${L.toDate(f.day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</small></span>${ICON.eye}</button>`).join('')}</div>
    <p class="hint">Touche une fête pour voir son thème sur l'accueil.</p></div>`);
}

// La fenêtre du RER : les prochains départs dans le sens du widget (Paris par défaut), ou un trajet.
const rerTabs = now => `<div class="segmented">${press(now === 'trains', 'trains', `Vers ${T.wayName()}`)}${press(now === 'trip', 'trip', 'Faire un trajet')}</div>`;
// Le trajet se redessine lui-même : la saisie en cours n'est jamais coupée.
function openTrip(wake = true) {
  if (wake) freshTrip();
  if ($('#trains')) sheet.scrollTop = 0;
  openSheet(tripView(sheetHead, rerTabs('trip')));
  paintTrip();
  if (wake) wakeTrip();
}

const plain = html => new DOMParser().parseFromString(html.replace(/<(br|\/p)[^>]*>/g, ' '), 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
function openTrains() {
  const list = T.trains().slice(0, 8), now = Date.now();
  if ($('#trip')) sheet.scrollTop = 0;
  openSheet(`<div class="sheet-body rer" id="trains">${sheetHead('RER et trajets')}${rerTabs('trains')}
    ${list.length ? `<ul class="trains">${list.map(t => { const min = L.minutesTo(t.at, now); return `<li class="${t.off ? 'off' : ''}"><b>${T.clock(t.at)}</b><span>${esc(t.to)}<small class="${t.off || t.late ? 'late' : ''}">${T.state(t)}${t.track ? ` · voie ${esc(t.track)}` : ''}</small></span><em>${t.off ? '' : min < 1 ? 'Départ' : min < 60 ? `${min} min` : ''}</em></li>`; }).join('')}</ul>` : '<p class="hint">Aucun départ connu dans ce sens pour le moment.</p>'}
    ${T.alerts().map(a => `<details class="traffic" data-keep="${esc(a.title)}"><summary>${esc(a.title)}</summary><p>${esc(plain(a.text))}</p></details>`).join('')}
    <p class="hint">${T.readAt() ? `Horaires lus à ${T.readAt()}. ` : ''}Données Île-de-France Mobilités.</p></div>`, openTrains);
}

function openTrainKey(message = '') {
  openSheet(`<form method="dialog" id="train-key">${sheetHead('Horaires du RER')}
    ${T.hasKey() ? '' : `<ol class="steps"><li><b>Ouvre le site officiel</b><p><a href="https://prim.iledefrance-mobilites.fr" target="_blank" rel="noopener">prim.iledefrance-mobilites.fr</a>, puis « Connexion ». Crée ton compte, c'est gratuit.</p></li><li><b>Crée ta clé</b><p>Dans ton menu personnel, ouvre la page des jetons d'API et touche « Générer ». Copie la clé tout de suite : elle ne s'affiche qu'une fois.</p></li><li><b>Colle-la ici</b></li></ol>`}
    <label class="field"><span class="label">${T.hasKey() ? 'Remplacer la clé' : 'Clé des horaires'}</span><input name="key" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="200" placeholder="${T.hasKey() ? 'Une clé est déjà enregistrée' : 'Colle ta clé'}"></label>
    ${message ? `<p class="hint warn" role="alert">${message}</p>` : ''}
    <button class="pill full">Enregistrer<i>${ICON.check}</i></button>
    <p class="hint">Ta clé reste sur cet appareil. Elle n'est envoyée qu'à Île-de-France Mobilités.</p>
    ${T.hasKey() ? '<div class="chips"><button type="button" class="danger" data-act="train-forget">Retirer la clé</button></div>' : ''}</form>`);
}
async function saveTrainKey(value) {
  // Un en-tête web n'accepte que des caractères simples : une clé mal copiée est refusée tout de suite.
  if (!/^[\x21-\x7e]{8,}$/.test(value)) return problem('Colle la clé entière, sans espace.', '#train-key [name=key]');
  T.setKey(value);
  toast('Vérification de la clé…');
  await T.refreshTrains(true);
  app.render();
  const why = T.problemNow();
  if (!$('#train-key')) return;
  if (why === 'key') return openTrainKey('Clé refusée. Vérifie que tu l\'as copiée en entier.');
  sheet.close();
  toast(why ? 'Clé enregistrée. Les horaires arriveront dès que le service répondra.' : 'Horaires branchés');
}

let cities = [];
function openCity(query = '', message = '') {
  openSheet(`<form method="dialog" id="city">${sheetHead('Ville de la météo')}
    <div class="slot"><input name="q" type="search" value="${esc(query)}" placeholder="Nom de la ville" aria-label="Nom de la ville" maxlength="80" autocomplete="off" enterkeyhint="search"><button class="round white" aria-label="Chercher">${ICON.next}</button></div>
    ${message ? `<p class="hint">${message}</p>` : ''}
    ${cities.length ? `<div class="set-box">${cities.map((c, i) => `<button type="button" class="set-row" data-act="city-pick" data-i="${i}"><span>${esc(c.name)}<small>${esc(c.detail)}</small></span>${ICON.next}</button>`).join('')}</div>` : ''}
    <button type="button" class="quiet wide" data-act="locate">${ICON.pin}Utiliser ma position</button></form>`);
}
async function findCity(query) {
  if (!query) return problem('Écris le nom d\'une ville.', '#city [name=q]');
  cities = [];
  let message = '';
  try { cities = await W.searchCity(query); if (!cities.length) message = 'Aucune ville trouvée. Vérifie l\'orthographe.'; }
  catch { message = 'Recherche impossible : vérifie ta connexion.'; }
  if ($('#city')) openCity(query, message);
}
async function setPlace(place) {
  app.state.place = W.roundPlace(place);
  cities = [];
  sheet.close();
  commit();
  await W.refreshWeather(app.state.place);
  app.render();
  if (!W.weather(app.state.place)) toast('Météo indisponible pour le moment.');
}
function locate() {
  if (!navigator.geolocation) return toast('La position n\'est pas disponible ici : cherche ta ville.');
  toast('Recherche de ta position…');
  navigator.geolocation.getCurrentPosition(p => setPlace({ name: 'Ma position', lat: p.coords.latitude, lon: p.coords.longitude }),
    () => toast('Position refusée ou introuvable : cherche ta ville.'), { timeout: 15000, maximumAge: 600000 });
}

/* ---------- Agendas ---------- */

let palette = ''; // agenda dont on choisit la couleur
function openAgenda(key = agenda.agendaKey()) {
  const list = agenda.list(), active = agenda.agendaKey();
  openSheet(`<form method="dialog" id="agenda">${sheetHead('Agendas Proton')}
    ${list.length ? `<div class="field"><span class="label">Mes agendas</span>${list.map(c => `<div class="slot"><button type="button" class="round" data-act="cal-color" data-id="${esc(c.id)}" aria-expanded="${palette === c.id}" aria-label="Couleur de ${esc(c.name)}"><u class="cal-dot" style="background:${c.color}"></u></button><input data-cal="${esc(c.id)}" value="${esc(c.name)}" maxlength="60" aria-label="Nom de l'agenda" autocomplete="off">
      ${c.isFile ? `<button type="button" class="round" data-act="agenda-remove" data-id="${esc(c.id)}" aria-label="Retirer ${esc(c.name)}">${ICON.close}</button>` : ''}</div>
      ${palette === c.id ? `<div class="palette">${agenda.COLORS.map((color, i) => `<button type="button" data-act="cal-pick" data-id="${esc(c.id)}" data-color="${color}" style="--c:${color}" aria-pressed="${color.toLowerCase() === c.color.toLowerCase()}" aria-label="Couleur ${i + 1}"></button>`).join('')}</div>` : ''}`).join('')}
      <p class="hint">Touche une pastille pour reprendre la couleur que tu as dans Proton.</p></div>` : ''}
    <div class="field"><span class="label">Importer</span><p>Un ou plusieurs fichiers .ics exportés depuis Proton. Ils ne se mettent pas à jour seuls : réimporte un agenda pour le remplacer.</p>
      <button type="button" class="quiet wide" data-act="agenda-file">Choisir des fichiers .ics</button><input type="file" id="agenda-file" accept=".ics,text/calendar" multiple hidden></div>
    <div class="field"><span class="label">Synchroniser automatiquement</span>${active ? `<p>${agendaStatus()}</p>` : ''}</div>
    <details${active && !agenda.status.error ? '' : ' open'}><summary>${active ? 'Ajouter un agenda, revoir les étapes' : 'Étapes'}</summary>
    <ol class="steps">
      <li><b>Dans Proton Calendar, sur ordinateur</b><p>Réglages → Tous les réglages → Calendriers, choisis ton agenda, puis « Partager avec tout le monde » → Créer un lien, en vue complète. Fais-le pour chaque agenda à afficher. Cette option demande un abonnement Proton payant.</p></li>
      <li><b>Dans ton dépôt GitHub</b><p>Settings → Secrets and variables → Actions → New repository secret. Crée <code>AGENDA_URL</code> avec tes liens, <b>un par ligne</b>, puis <code>AGENDA_CLE</code> avec la clé ci-dessous. Pour ajouter un agenda plus tard, modifie <code>AGENDA_URL</code> en y remettant tous les liens.</p></li>
      <li><b>Onglet Actions</b><p>Ouvre « Agenda » puis Run workflow. Ensuite, GitHub la relance de temps en temps. Pour l'avoir à jour à chaque ouverture, active « Actualiser à l'ouverture » dans les réglages.</p></li></ol></details>
    <label class="field"><span class="label">Clé de lecture</span><input name="key" value="${esc(key)}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Crée une clé ou colle la tienne"></label>
    <div class="chips">${active ? '' : '<button type="button" data-act="key-new">Créer une clé</button>'}<button type="button" data-act="key-copy">Copier</button></div>
    <p class="hint">Ton dépôt est public, donc l'agenda y est déposé chiffré. Sans cette clé, personne ne peut le lire : ne la mets que dans le secret GitHub.</p>
    <button class="pill full">Synchroniser maintenant<i>${ICON.check}</i></button>
    ${agenda.agendaKey() ? '<div class="chips"><button type="button" class="danger" data-act="key-forget">Arrêter la synchronisation</button></div>' : ''}</form>`);
}
const NEW_PASS = 'https://github.com/settings/personal-access-tokens/new?name=Kairo&expires_in=366&actions=write';
function openPass(message = '') {
  const has = agenda.hasPass();
  openSheet(`<form method="dialog" id="agenda-pass">${sheetHead("Actualiser à l'ouverture")}
    <p>Kairo demande lui-même la lecture de Proton quand tu l'ouvres. Il lui faut une clé GitHub.</p>
    <details${has ? '' : ' open'}><summary>${has ? 'Créer une nouvelle clé' : 'Créer la clé'}</summary><ol class="steps">
      <li><b>Ouvre la page</b><p><a href="${NEW_PASS}" target="_blank" rel="noopener">Nouvelle clé GitHub</a>. Le nom, la durée et le droit « Actions » sont normalement déjà remplis.</p></li>
      <li><b>Choisis ton dépôt</b><p>Dans « Repository access », touche « Only select repositories », puis choisis <b>kairo</b>.</p></li>
      <li><b>Vérifie le droit</b><p>Dans « Permissions », il doit y avoir <b>Actions : Read and write</b>.</p></li>
      <li><b>Crée et copie</b><p>Touche « Generate token », puis copie la clé : elle ne s'affiche qu'une fois.</p></li></ol></details>
    <label class="field"><span class="label">${has ? 'Remplacer la clé' : 'Clé GitHub'}</span><input name="pass" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="300" placeholder="${has ? 'Une clé est déjà enregistrée' : 'Colle ta clé'}"></label>
    ${message ? `<p class="hint warn" role="alert">${message}</p>` : ''}
    <button class="pill full">Enregistrer<i>${ICON.check}</i></button>
    <p class="hint">Elle reste sur cet appareil, hors des copies de sauvegarde, et n'est envoyée qu'à GitHub.</p>
    ${has ? '<div class="chips"><button type="button" class="danger" data-act="pass-forget">Retirer la clé</button></div>' : ''}</form>`);
}
async function savePass(value) {
  if (!/^[\x21-\x7e]{20,}$/.test(value)) return problem('Colle la clé entière, sans espace.', '#agenda-pass [name=pass]');
  agenda.setPass(value);
  toast('Vérification de la clé…');
  const why = await app.readAgenda(true);
  if (!$('#agenda-pass')) return;
  if (why === 'key') return openPass("GitHub refuse cette clé. Vérifie que tu l'as copiée en entier.");
  if (why === 'right') return openPass('La clé existe, mais il lui manque un droit : choisis le dépôt kairo et « Actions : Read and write ».');
  sheet.close();
  app.render();
}
async function saveAgenda(key) {
  if (!agenda.validKey(key)) return problem('Cette clé est incomplète : elle compte 43 caractères.', '#agenda [name=key]');
  await agenda.setKey(key, app.today);
  app.render();
  if (agenda.status.error) openAgenda(key); else { sheet.close(); toast('Agenda synchronisé'); }
}

// Sur téléphone, la feuille de partage ; ailleurs, un téléchargement.
// Renvoie false si l'on referme le partage sans rien choisir.
async function deliver(name, type, text) {
  const file = new File([text], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
const drawTri = () => openSheet(triView(sheetHead), drawTri, true);
// Avant la copie, ce qui a changé depuis la dernière.
function openBackup() {
  openSheet(`<div class="sheet-body" id="backup">${sheetHead('Enregistrer une copie')}${changesView()}
    <button type="button" class="pill full" data-act="backup-save">Enregistrer la copie<i>${ICON.check}</i></button></div>`);
}
async function compareWith(file) {
  try { remember(L.normalize(JSON.parse(await file.text()))); openBackup(); } catch { toast("Ce fichier n'est pas une copie de Kairo."); }
}
// La copie porte sa propre date ; l'app ne la retient que si elle a bien été enregistrée.
async function backup() {
  const done = { last: app.today, later: '' };
  if (!await deliver(`kairo-${app.today}.json`, 'application/json', JSON.stringify({ ...app.state, backup: done }, null, 1))) return;
  app.state.backup = done;
  remember(app.state);
  if ($('#backup')) sheet.close();
  commit();
  toast('Copie faite. Prochain rappel dans un mois.');
}
function exportICS(id) {
  const { count, text } = L.toICS(app.state, app.today, id);
  if (!count) return toast('Aucun horaire à venir : ajoute une heure pour créer un rappel.');
  return deliver('kairo-rappels.ics', 'text/calendar', text);
}
async function restore(file) {
  try {
    const next = L.normalize(JSON.parse(await file.text())), before = snapshot();
    app.state = { ...next, ready: true };
    remember(app.state);
    sheet.close();
    commit();
    toast('Copie restaurée', undoTo(before));
  } catch { toast("Ce fichier n'est pas une copie de Kairo."); }
}

/* ---------- Actions et formulaires ---------- */

const change = fn => el => { draft.touched = true; fn(el); renderEditor(); };

export const SHEET_ACTIONS = {
  close: () => dismiss(),
  day: el => openDay(el.dataset.day),
  ...RECALL, ...NOTES, ...TRI_ACTIONS, 'tri-open': () => { startTri(); drawTri(); },
  push: () => openPush(), 'push-trial': pushTrial, 'push-check': pushCheck, 'push-forget': async () => { await P.unlink().catch(() => {}); app.onSave(); app.render(); openPush(); toast('Notifications retirées'); },
  counts: openCounts, 'count-pick': el => saveCount(el.dataset.title, el.dataset.day, true), 'count-drop': el => dropCount(el.dataset.id),
  find: openFind, news: openNews, 'find-day': el => openDay(el.dataset.day), 'find-item': el => editItem(el.dataset.kind, el.dataset.id),
  ...QUOTE_ACTIONS(() => { openSheet(quoteView(sheetHead), null, true); paintQuote(); }),
  feasts: openFeasts,
  feast: el => {
    sheet.close();
    Object.assign(app, { feast: el.dataset.key, tab: 'today', list: null });
    app.render();
    scroller.scrollTop = 0;
    toast(`Aperçu : ${THEMES[app.feast].name}`, () => { app.feast = ''; app.render(); });
  },
  display: openDisplay, calendars: openCalendars,
  'health-more': () => ({ nights: openNight, weights: openWeight, water: openWater }[S.current()] ?? (() => { const d = S.dayShown(); stepDay = d === app.today ? null : d; stepWeek = 0; openSteps(); }))(),
  'step-day': el => { stepDay = stepDay === el.dataset.day ? null : el.dataset.day; openSteps(); }, 'step-week': el => { stepWeek = Math.max(0, stepWeek + Number(el.dataset.by)); stepDay = null; openSteps(); },
  night: openNight, 'night-drop': el => dropNight(el.dataset.day), weight: openWeight, 'weight-by': el => weightBy(Number(el.dataset.by)), 'weight-drop': el => dropWeight(el.dataset.day),
  'steps-guide': openStepsGuide, 'steps-paste': pasteSteps, 'steps-update': () => (/iPhone|iPad/.test(navigator.userAgent) ? S.runShortcut() : pasteSteps()),
  water: openWater, weather: openWeather, trains: openTrains, trip: () => openTrip(), ...SHOP_ACTIONS(() => openSheet(shopView(sheetHead), paintShop)), ...TRIP_ACTIONS(() => openTrip(false)), 'train-key': () => openTrainKey(), 'train-forget': () => { T.setKey(''); sheet.close(); app.render(); toast('Clé retirée'); }, city: () => { cities = []; openCity(); }, locate,
  'city-pick': el => setPlace(cities[el.dataset.i]),
  'cal-color': el => { palette = palette === el.dataset.id ? '' : el.dataset.id; openAgenda(); },
  'cal-pick': el => { palette = ''; agenda.setPref(el.dataset.id, { color: el.dataset.color }, app.today); app.render(); openAgenda(); },
  'hide-area': () => {
    const before = snapshot();
    app.state.hide[`area:${place.id}`] = true;
    app.list = null;
    sheet.close();
    commit();
    toast(`« ${place.title} » masqué`, undoTo(before));
  },
  understood: change(applyUnderstood),
  once: change(() => { draft.repeat = false; }),
  repeat: change(() => { draft.repeat = true; }),
  urgent: () => { draft.urgent = !draft.urgent; renderEditor(); },
  'date-today': change(() => { draft.date = app.today; }),
  'date-tomorrow': change(() => { draft.date = L.addDays(app.today, 1); }),
  'date-none': change(() => { draft.date = null; draft.time = ''; }),
  preset: change(el => { draft.days = [...PRESETS[el.dataset.i][1]]; }),
  'pick-day': change(el => { const d = Number(el.dataset.d); draft.days = L.EVERY_DAY.filter(x => (x === d) !== draft.days.includes(x)); }),
  'slot-add': change(() => { draft.slots.push(newSlot(['08:00', '12:30', '20:00'].find(t => !draft.slots.some(s => s.time === t)) ?? '')); }),
  'slot-del': change(el => { draft.slots.splice(Number(el.dataset.i), 1); }),
  delete: removeDraft,
  'move-one': () => { sheet.close(); tomorrow(draft.id); },
  'skip-one': () => {
    sheet.close();
    const r = app.state.routines.find(x => x.id === draft.id);
    skipKeys(r.id, L.versionOn(r, app.today).slots.map(s => `${r.id}:${s.id}`).filter(k => !app.state.done[app.today]?.[k]));
  },

  'edit-place': () => {
    const area = app.state.areas.find(a => a.id === app.list);
    openPlace(area ? { ...area, type: 'area' } : { ...app.state.projects.find(p => p.id === app.list), type: 'project' });
  },
  'delete-place': () => {
    const before = snapshot();
    L.removePlace(app.state, place.id);
    app.list = null;
    sheet.close();
    commit();
    toast(`« ${place.title} » supprimé`, undoTo(before));
  },

  'new-section': () => openSection(),
  'edit-section': el => openSection(el.dataset.section),
  'delete-section': () => {
    const before = snapshot(), project = app.state.projects.find(p => p.id === app.list);
    L.removeSection(app.state, project, sectionId);
    sheet.close();
    commit();
    toast('Section supprimée', undoTo(before));
  },
  'review-day': openEvening,
  'review-week': openWeekReview,
  'rv-move-all': () => {
    const before = snapshot(), ids = L.dayReview(app.state, app.today).left;
    for (const t of app.state.tasks) if (ids.includes(t.id)) t.date = L.addDays(app.today, 1);
    commit();
    toast(ids.length > 1 ? 'Tâches reportées à demain' : 'Tâche reportée à demain', undoTo(before));
  },
  'rv-week': () => { app.state.reviews.week = L.weekEnd(app.today); sheet.close(); commit(); },
  'tip-yes': el => { L.applyAdvice(app.state, L.advice(app.state, app.today)[el.dataset.i], app.today); commit(); },
  'tip-no': el => { app.state.dismissed[L.advice(app.state, app.today)[el.dataset.i].key] = app.today; commit(); },

  agenda: () => { palette = ''; openAgenda(); },
  // La clé est gardée tout de suite : on quitte forcément l'app pour aller la coller dans GitHub.
  'key-new': async () => { await agenda.setKey(agenda.newKey(), app.today); openAgenda(); toast('Clé créée et gardée. Copie-la dans le secret AGENDA_CLE.'); },
  'key-copy': async () => {
    const input = $('#agenda [name=key]');
    if (!input.value) return toast('Crée d\'abord une clé.');
    try { await navigator.clipboard.writeText(input.value); toast('Clé copiée'); } catch { input.select(); toast('Copie la clé sélectionnée.'); }
  },
  'agenda-pass': () => openPass(),
  'pass-forget': () => { agenda.setPass(''); sheet.close(); app.render(); toast('Clé retirée'); },
  'key-forget': async () => { await agenda.setKey('', app.today); sheet.close(); app.render(); toast('Synchronisation arrêtée'); },
  'agenda-file': () => $('#agenda-file').click(),
  'agenda-remove': async el => { await agenda.removeFile(el.dataset.id, app.today); app.render(); openAgenda(); },
  ics: () => exportICS(),
  'ics-one': () => exportICS(draft.id),
  notify: async () => { await Notification.requestPermission(); app.onSave(); app.render(); },
  backup: openBackup, 'backup-save': backup, 'backup-compare': () => $('#compare').click(),
  'backup-later': () => { app.state.backup.later = app.today; commit(); toast('On en reparle dans une semaine'); },
  restore: () => $('#restore').click(),
};

sheet.addEventListener('input', e => {
  if (e.target.closest('#night')) { const f = $('#night').elements, n = f.bed.value && f.up.value ? L.asleep({ bed: f.bed.value, up: f.up.value }) : null; $('.night-long').textContent = n ? L.duration(n) : '–'; return; }
  const { field, slot } = e.target.dataset;
  if (slot) { draft.slots[slot].time = e.target.value; draft.touched = true; }
  if (!field) return;
  draft[field] = e.target.value;
  if (field === 'note') $('#f-links').innerHTML = linkChips(e.target.value);
  if (field === 'title') renderUnderstood();
  if (field === 'time' || field === 'date') draft.touched = true;
});
document.addEventListener('change', async e => {
  const file = e.target.files?.[0];
  if (e.target.id === 'restore' && file) return restore(file);
  if (e.target.id === 'compare' && file) return compareWith(file);
  if (e.target.id === 'agenda-file' && file) {
    const files = [...e.target.files], failed = [];
    for (const f of files) {
      try { await agenda.importFile(await f.text(), f.name, app.today); }
      catch (error) { failed.push(`${f.name} ${error.name === 'QuotaExceededError' ? 'est trop volumineux' : "n'est pas un agenda .ics"}`); }
    }
    app.render();
    openAgenda();
    toast(failed.length ? failed.join(', ') : files.length > 1 ? `${files.length} agendas importés` : 'Agenda importé');
    return;
  }
  if (e.target.dataset.cal) {
    if (e.target.value.trim()) agenda.setPref(e.target.dataset.cal, { name: e.target.value.trim() }, app.today);
    return app.render();
  }
  if (e.target.id === 'set-name') { app.state.name = e.target.value.trim(); return commit(); }
  if (e.target.dataset.field === 'date') renderEditor();
});
sheet.addEventListener('submit', e => {
  e.preventDefault();
  const data = new FormData(e.target);
  if (e.target.id === 'editor') return saveDraft();
  if (e.target.id === 'place') return savePlace(data);
  if (e.target.id === 'push') return savePush(String(data.get('url')));
  if (e.target.id === 'count') return saveCount(String(data.get('title')), String(data.get('date')), false);
  if (e.target.id === 'section') return saveSection(String(data.get('title')).trim());
  if (e.target.id === 'city') return findCity(String(data.get('q')).trim());
  if (e.target.id === 'train-key') return saveTrainKey(String(data.get('key')).trim());
  if (e.target.id === 'night') return saveNight(String(data.get('bed')), String(data.get('up')));
  if (e.target.id === 'weight') return saveWeight(String(data.get('kg')));
  if (e.target.id === 'steps-paste') { addSteps(String(data.get('text'))); return; }
  if (e.target.id === 'agenda-pass') return savePass(String(data.get('pass')).trim());
  if (e.target.id === 'agenda') return saveAgenda(String(data.get('key')).trim());
  if (e.target.id === 'welcome') {
    app.state.name = String(data.get('name')).trim();
    app.state.ready = true;
    STARTERS.forEach((s, i) => { if (data.get(`s${i}`)) app.state.routines.push(L.createRoutine({ title: s.title, days: s.days, slots: s.times.map(newSlot), start: app.today })); });
  }
  sheet.close();
  commit();
});
