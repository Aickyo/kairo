import * as L from './logic.js';
import { createHero } from './hero.js';

const STORE = 'kairo:v1';
const $ = selector => document.querySelector(selector);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

/* ---------- État ---------- */

let state = load();
let tab = 'today';
let today = L.dayKey(new Date());
let selected = today;
let month = today.slice(0, 7);
let draft = null;
const hero = createHero();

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
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(state)); }
  catch { toast("Enregistrement impossible : le stockage du téléphone est plein ou bloqué."); }
  updateBadge();
}
const commit = () => { save(); render(); };

/* ---------- Icônes ---------- */

const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  today: svg('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>'),
  calendar: svg('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>'),
  tasks: svg('<path d="M10 6h10M10 12h10M10 18h10M3.5 6l1.3 1.3L7.200 5M3.500 12l1.300 1.300L7.200 11M3.500 18l1.300 1.300L7.200 17"/>'),
  routines: svg('<path d="M4 11a8 8 0 0 1 14-4.500L20 8M20 4v4h-4M20 13a8 8 0 0 1-14 4.500L4 16M4 20v-4h4"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  check: svg('<path d="m6.500 12.500 3.500 3.500 7.500-8"/>'),
  prev: svg('<path d="m14.500 6-6 6 6 6"/>'),
  next: svg('<path d="m9.500 6 6 6-6 6"/>'),
  close: svg('<path d="m7 7 10 10M17 7 7 17"/>'),
  settings: svg('<path d="M4 8h9M19 8h1M4 16h1M11 16h9"/><circle cx="16" cy="8" r="2.500"/><circle cx="8" cy="16" r="2.500"/>'),
};
const TABS = [['today', "Aujourd'hui"], ['calendar', 'Calendrier'], ['tasks', 'Tâches'], ['routines', 'Routines']];

/* ---------- Morceaux d'interface ---------- */

const checkbox = (o, day, disabled = false) =>
  `<button class="check${o.done ? ' on' : ''}" data-act="toggle" data-kind="${o.kind}" data-id="${esc(o.id)}" data-key="${esc(o.key)}" data-day="${day}"
    role="checkbox" aria-checked="${o.done}" aria-label="${esc(o.title)}${o.time ? `, ${o.time}` : ''}"${disabled ? ' disabled' : ''}><span>${ICON.check}</span></button>`;

function row(o, day, aside = o.time) {
  const detail = o.lateFrom ? `<em>Prévu ${esc(L.dayLabel(o.lateFrom, today).toLowerCase())}</em>` : esc(o.note);
  const locked = o.kind === 'routine' && day > today;
  return `<li class="row${o.done ? ' done' : ''}">${checkbox(o, day, locked)}
    <button class="row-body" data-act="edit" data-kind="${o.kind}" data-id="${esc(o.id)}">
      <span class="row-text"><b>${esc(o.title)}</b>${detail ? `<small>${detail}</small>` : ''}</span>
      ${aside ? `<time>${esc(aside)}</time>` : ''}
    </button></li>`;
}
const listOf = (items, day) => `<ul class="list">${items.map(o => row(o, day)).join('')}</ul>`;
const pageHead = (kicker, title, action = '') =>
  `<header class="head"><div><p>${kicker}</p><h1>${title}</h1></div>${action}</header>`;
const settingsButton = `<button class="round" data-act="settings" aria-label="Réglages">${ICON.settings}</button>`;
const addButton = `<button class="round" data-act="add" aria-label="Ajouter">${ICON.plus}</button>`;

/* ---------- Aujourd'hui ---------- */

function viewToday() {
  const now = new Date();
  const list = L.occurrences(state, today, today);
  const done = list.filter(o => o.done).length;
  const next = L.nextStep(list, L.nowTime(now));
  const hello = now.getHours() >= 18 || now.getHours() < 5 ? 'Bonsoir' : 'Bonjour';
  const date = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const parts = [['En retard', o => o.lateFrom], ['Matin', o => o.time && o.time < '12:00'], ['Après-midi', o => o.time >= '12:00' && o.time < '18:00'],
    ['Soir', o => o.time >= '18:00'], ['Dans la journée', o => !o.time && !o.lateFrom]];

  const card = next
    ? `<div class="glass"><p class="spectrum">Prochaine étape${next.time ? ` · ${next.time}` : ''}</p><h2>${esc(next.title)}</h2>
        ${next.note ? `<p class="glass-note">${esc(next.note)}</p>` : ''}
        <button class="pill" data-act="toggle" data-kind="${next.kind}" data-id="${esc(next.id)}" data-key="${esc(next.key)}" data-day="${today}">C'est fait<i>${ICON.check}</i></button></div>`
    : list.length
      ? '<div class="glass"><p class="spectrum">Journée bouclée</p><h2>Tout est coché</h2><p class="glass-note">À demain.</p></div>'
      : `<div class="glass"><p class="spectrum">Rien de prévu</p><h2>Ta journée est libre</h2><button class="pill" data-act="add">Ajouter<i>${ICON.plus}</i></button></div>`;

  return `${pageHead(date, `${hello}${state.name ? ` ${esc(state.name)}` : ''}`, settingsButton)}
    <div class="today">
      <section class="hero" aria-label="Journée : ${done} sur ${list.length}">
        <div class="score"><p>Journée</p><strong>${done}<span>/${list.length}</span></strong></div>
        ${card}
        <div class="segments" aria-hidden="true">${list.map((_, i) => `<i class="${i < done ? 'on' : ''}" style="--k:${list.length > 1 ? i / (list.length - 1) : 0}"></i>`).join('')}</div>
      </section>
      ${suggestionCard()}
      ${list.length ? `<section class="card plan">${parts.map(([label, test]) => {
        const items = list.filter(test);
        return items.length ? `<h3>${label}</h3>${listOf(items, today)}` : '';
      }).join('')}</section>` : ''}
    </div>`;
}

function suggestionCard() {
  const s = L.suggestion(state, today);
  if (!s) return '';
  return `<section class="card suggestion"><h2>Suggestion</h2>
    <p><b>Tu coches souvent « ${esc(s.title)} » vers ${s.to}.</b> Décaler l'horaire de ${s.from} à ${s.to} ?</p>
    <div class="actions"><button class="pill" data-act="accept">Décaler<i>${ICON.check}</i></button><button class="quiet" data-act="dismiss">Non merci</button></div></section>`;
}

/* ---------- Calendrier ---------- */

function viewCalendar() {
  const first = `${month}-01`;
  const lead = (L.weekday(first) + 6) % 7;
  const count = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  const title = L.toDate(first).toLocaleDateString('fr-FR', { month: 'long' });
  const cells = Array.from({ length: count }, (_, i) => {
    const day = L.addDays(first, i);
    const p = L.progress(state, day, today);
    const events = state.tasks.filter(t => t.date === day).length;
    const ratio = day <= today && p.total ? p.done / p.total : 0;
    const label = `${L.toDate(day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}, ${p.done} sur ${p.total}${events ? `, ${plural(events, 'tâche')}` : ''}`;
    return `<button class="day${day === today ? ' now' : ''}${day === selected ? ' sel' : ''}" data-act="day" data-day="${day}" aria-label="${label}" aria-pressed="${day === selected}">
      <span>${i + 1}</span><i class="fill${ratio ? '' : ' none'}" style="--p:${Math.round(ratio * 100)}%"></i><i class="dot${events ? '' : ' none'}"></i></button>`;
  }).join('');
  const list = L.occurrences(state, selected, today);
  const p = L.progress(state, selected, today);

  return `${pageHead(month.slice(0, 4), title.charAt(0).toUpperCase() + title.slice(1), `<div class="nav-month">
      <button class="round" data-act="month" data-step="-1" aria-label="Mois précédent">${ICON.prev}</button>
      <button class="round" data-act="month" data-step="1" aria-label="Mois suivant">${ICON.next}</button></div>`)}
    <div class="split">
      <section class="card month"><div class="weekdays" aria-hidden="true">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => `<span>${d}</span>`).join('')}</div>
        <div class="days"><span style="grid-column:span ${lead || 1}"${lead ? '' : ' hidden'}></span>${cells}</div>
        ${month !== today.slice(0, 7) || selected !== today ? '<button class="quiet back" data-act="now">Revenir à aujourd\'hui</button>' : ''}</section>
      <section class="card"><div class="card-head"><h2>${L.dayLabel(selected, today)}</h2><span>${p.total ? `${p.done} sur ${p.total}` : ''}</span></div>
        ${list.length ? listOf(list, selected) : '<p class="empty">Rien de prévu ce jour-là.</p>'}
        <button class="quiet wide" data-act="add" data-day="${selected}">${ICON.plus}Ajouter ce jour</button></section>
    </div>`;
}

/* ---------- Tâches ---------- */

function viewTasks() {
  const open = state.tasks.filter(t => !t.doneOn).sort((a, b) => (`${a.date ?? '9999'}${a.time || '99'}`).localeCompare(`${b.date ?? '9999'}${b.time || '99'}`));
  const closed = state.tasks.filter(t => t.doneOn).sort((a, b) => b.doneOn.localeCompare(a.doneOn)).slice(0, 30);
  const groups = [['En retard', t => t.date && t.date < today], ["Aujourd'hui", t => t.date === today], ['À venir', t => t.date > today], ['Un jour', t => !t.date]];
  const item = (t, withDate) => row({ ...t, kind: 'task', key: t.id, done: !!t.doneOn,
    note: [withDate && t.date ? L.dayLabel(t.date, today) : '', t.note].filter(Boolean).join(' · ') }, today);
  const cards = groups.map(([label, test]) => {
    const items = open.filter(test);
    return items.length ? `<section class="card"><div class="card-head"><h2>${label}</h2><span>${items.length}</span></div>
      <ul class="list">${items.map(t => item(t, label !== "Aujourd'hui")).join('')}</ul></section>` : '';
  }).join('');
  return `${pageHead(open.length ? `${plural(open.length, 'tâche')} à faire` : 'Rien en attente', 'Tâches', addButton)}
    <div class="stack">${cards || `<section class="card empty-card"><h2>Aucune tâche en attente</h2><p>Note ce qui te passe par la tête, avec ou sans date.</p>
      <button class="pill" data-act="add">Nouvelle tâche<i>${ICON.plus}</i></button></section>`}
    ${closed.length ? `<details class="card"><summary>Terminées <span>${closed.length}</span></summary><ul class="list">${closed.map(t => item(t, true)).join('')}</ul></details>` : ''}</div>`;
}

/* ---------- Routines ---------- */

function viewRoutines() {
  const week = Array.from({ length: 7 }, (_, i) => L.addDays(today, i - 6));
  const stats = week.map(day => {
    const on = state.routines.filter(r => L.isScheduled(r, day)).flatMap(r => L.versionOn(r, day).slots.map(s => !!state.done[day]?.[`${r.id}:${s.id}`]));
    return { day, done: on.filter(Boolean).length, total: on.length };
  });
  const total = stats.reduce((n, s) => n + s.total, 0);
  const done = stats.reduce((n, s) => n + s.done, 0);
  const active = state.routines.filter(r => !r.end);

  return `${pageHead(active.length ? `${plural(active.length, 'routine')}` : 'Aucune routine', 'Routines', addButton)}
    <div class="stack">
      ${total ? `<section class="card week"><div><p>7 derniers jours</p><strong>${Math.round(done / total * 100)}<span>%</span></strong><small>${done} sur ${total} cochés</small></div>
        <div class="bars" role="img" aria-label="${stats.map(s => `${L.dayLabel(s.day, today)} ${s.done} sur ${s.total}`).join(', ')}">
        ${stats.map(s => `<div><i style="--p:${s.total ? Math.max(6, s.done / s.total * 100) : 6}%"></i><span>${L.DAYS[L.weekday(s.day)][0].toUpperCase()}</span></div>`).join('')}</div></section>` : ''}
      ${active.length ? `<section class="card"><ul class="list routines">${active.map(r => {
        const n = L.streak(state, r, today);
        const dots = week.map(d => `<i class="${!L.isScheduled(r, d) ? 'off' : L.routineDone(state, r, d) ? 'on' : ''}"></i>`).join('');
        return `<li><button data-act="edit" data-kind="routine" data-id="${esc(r.id)}"><span class="row-text"><b>${esc(r.title)}</b><small>${esc(L.scheduleLabel(L.currentVersion(r)))}</small></span>
          <span class="streak"><b>${n > 1 ? `${n} d'affilée` : ''}</b><span class="dots" aria-hidden="true">${dots}</span></span></button></li>`;
      }).join('')}</ul></section>` : `<section class="card empty-card"><h2>Installe une habitude</h2><p>Une routine revient d'elle-même les jours choisis, à une ou plusieurs heures.</p>
        <button class="pill" data-act="add-routine">Nouvelle routine<i>${ICON.plus}</i></button></section>`}
    </div>`;
}

/* ---------- Rendu ---------- */

const VIEWS = { today: viewToday, calendar: viewCalendar, tasks: viewTasks, routines: viewRoutines };

function render() {
  const link = ([id, label]) => `<button data-act="tab" data-tab="${id}"${tab === id ? ' aria-current="page"' : ''}>${ICON[id]}<span>${label}</span></button>`;
  $('#nav').innerHTML = `<b class="logo">Kairo</b>${TABS.slice(0, 2).map(link).join('')}
    <button class="fab" data-act="add" aria-label="Ajouter">${ICON.plus}<span>Ajouter</span></button>${TABS.slice(2).map(link).join('')}`;

  // On garde le focus clavier sur la même case après le rendu.
  const focus = document.activeElement?.closest?.('#view [data-act]');
  const same = focus && `#view [data-act="${focus.dataset.act}"]${['key', 'day', 'step', 'id'].filter(k => focus.dataset[k]).map(k => `[data-${k}="${CSS.escape(focus.dataset[k])}"]`).join('')}`;
  const opened = $('#view details')?.open;
  $('#view').innerHTML = VIEWS[tab]();
  if (opened && $('#view details')) $('#view details').open = true;
  if (same) $(same)?.focus({ preventScroll: true });
  const slot = $('.hero');
  if (slot) { slot.prepend(hero.canvas); hero.draw(); }
}

let toastTimer;
function toast(text, undo) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(text)}</span>${undo ? '<button>Annuler</button>' : ''}`;
  if (undo) el.querySelector('button').onclick = () => { undo(); el.classList.remove('show'); };
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), undo ? 6000 : 4500);
}

/* ---------- Feuille d'ajout et de modification ---------- */

const sheet = $('#sheet');
const newSlot = (time = '') => ({ id: L.uid(), time });

function openSheet(html) {
  sheet.innerHTML = html;
  if (!sheet.open) sheet.showModal();
}
const sheetHead = title => `<div class="sheet-head"><h2 id="sheet-title">${title}</h2><button type="button" class="round" data-act="close" aria-label="Fermer">${ICON.close}</button></div>`;

function openEditor(values) {
  draft = { kind: null, id: null, repeat: false, title: '', note: '', date: today, time: '', days: [...L.EVERY_DAY], slots: [newSlot('08:00')], ...values };
  renderEditor();
  if (!draft.id) $('#f-title').focus();
}

function renderEditor() {
  const d = draft, seg = (on, act, label) => `<button type="button" data-act="${act}" aria-pressed="${on}">${label}</button>`;
  const tomorrow = L.addDays(today, 1);
  const presets = [['Tous les jours', L.EVERY_DAY], ['En semaine', [1, 2, 3, 4, 5]], ['Week-end', [6, 0]]];
  const same = list => list.length === d.days.length && list.every(x => d.days.includes(x));
  const once = `<div class="field"><span class="label">Quand</span>
      <div class="chips">${seg(d.date === today, 'date-today', "Aujourd'hui")}${seg(d.date === tomorrow, 'date-tomorrow', 'Demain')}${seg(!d.date, 'date-none', 'Un jour')}</div>
      ${d.date ? `<div class="pair"><label><span>Date</span><input type="date" data-field="date" value="${d.date}"></label>
        <label><span>Heure (facultatif)</span><input type="time" data-field="time" value="${d.time}"></label></div>` : '<p class="hint">Sans date, la tâche attend dans « Un jour ».</p>'}</div>`;
  const repeat = `<div class="field"><span class="label">Jours</span>
      <div class="chips">${presets.map(([label, list], i) => `<button type="button" data-act="preset" data-i="${i}" aria-pressed="${same(list)}">${label}</button>`).join('')}</div>
      <div class="weekpick">${L.EVERY_DAY.map(x => `<button type="button" data-act="pick-day" data-d="${x}" aria-pressed="${d.days.includes(x)}" aria-label="${L.DAYS[x]}">${L.DAYS[x][0].toUpperCase()}</button>`).join('')}</div></div>
    <div class="field"><span class="label">Horaires</span>
      ${d.slots.map((s, i) => `<div class="slot"><input type="time" data-slot="${i}" value="${s.time}" aria-label="Horaire ${i + 1}">
        ${d.slots.length > 1 ? `<button type="button" class="round" data-act="slot-del" data-i="${i}" aria-label="Retirer l'horaire ${i + 1}">${ICON.close}</button>` : '<span class="hint">Vide : dans la journée</span>'}</div>`).join('')}
      <button type="button" class="quiet wide" data-act="slot-add">${ICON.plus}Ajouter un horaire</button></div>`;

  const scroll = sheet.scrollTop;
  openSheet(`<form method="dialog" id="editor">
    ${sheetHead(d.id ? 'Modifier' : 'Ajouter')}
    <input id="f-title" class="big" data-field="title" value="${esc(d.title)}" placeholder="Course à pied samedi 10h" aria-label="Titre" maxlength="200" autocomplete="off" enterkeyhint="done">
    <div id="understood"></div>
    ${d.id ? '' : `<div class="segmented">${seg(!d.repeat, 'once', 'Une fois')}${seg(d.repeat, 'repeat', 'Se répète')}</div>`}
    ${d.repeat ? repeat : once}
    <label class="field"><span class="label">Note</span><input data-field="note" value="${esc(d.note)}" placeholder="45 min, 2 gélules, lieu…" maxlength="500" autocomplete="off"></label>
    <button class="pill full">Enregistrer<i>${ICON.check}</i></button>
    ${d.id ? `<div class="actions spread"><button type="button" class="quiet" data-act="ics-one">Alarme dans Calendrier</button><button type="button" class="quiet danger" data-act="delete">Supprimer</button></div>` : ''}
  </form>`);
  sheet.scrollTop = scroll;
  renderUnderstood();
}

// Relit le titre au fil de la frappe et propose jour et heure ; rien ne change sans un appui.
function renderUnderstood() {
  const q = draft.id ? null : L.parseQuick(draft.title, today);
  $('#understood').innerHTML = q ? `<button type="button" class="understood" data-act="understood"><span class="spectrum">Compris</span><b>${esc(L.quickLabel(q, today))}</b><i>Appliquer</i></button>` : '';
}

function saveDraft() {
  const d = draft;
  // Valider sans appuyer sur « Appliquer » : si on n'a touché à rien d'autre, on suit ce qui est écrit.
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
    const values = { title, note, date: d.date || null, time: d.date ? d.time : '' };
    const task = state.tasks.find(t => t.id === d.id);
    if (task) Object.assign(task, values); else state.tasks.push({ id: L.uid(), doneOn: null, ...values });
  }
  sheet.close();
  commit();
  if (!d.id) toast(d.repeat ? 'Routine ajoutée' : d.date ? `Ajouté : ${L.dayLabel(d.date, today).toLowerCase()}` : 'Ajouté dans « Un jour »');
}
function problem(text, target) { toast(text); $(target)?.focus(); }

function applyUnderstood() {
  const q = L.parseQuick(draft.title, today);
  if (!q) return;
  draft.title = q.title;
  // Plusieurs horaires sans jour précisé (« matin, midi et soir ») : c'est une routine.
  if (q.days || (!q.date && q.times.length > 1)) {
    Object.assign(draft, { repeat: true, days: q.days ?? [...L.EVERY_DAY], slots: (q.times.length ? q.times : ['']).map(newSlot) });
  } else Object.assign(draft, { repeat: false, date: q.date ?? draft.date ?? today, time: q.times[0] ?? '' });
}

function removeDraft() {
  const { kind, id, title } = draft;
  const before = JSON.stringify(state);
  if (kind === 'task') state.tasks = state.tasks.filter(t => t.id !== id);
  else {
    // La routine s'arrête hier : l'historique reste dans le calendrier.
    const r = state.routines.find(x => x.id === id);
    if (r.start >= today) state.routines = state.routines.filter(x => x !== r); else r.end = L.addDays(today, -1);
  }
  sheet.close();
  commit();
  toast(`« ${title} » supprimé`, () => { state = L.normalize(JSON.parse(before)); commit(); });
}

/* ---------- Réglages, sauvegarde, rappels ---------- */

const STARTERS = [
  { title: 'Me lever', times: ['07:15'], days: L.EVERY_DAY },
  { title: 'Magnésium', times: ['08:00', '12:30', '20:00'], days: L.EVERY_DAY },
  { title: 'Lire', times: ['21:30'], days: L.EVERY_DAY },
  { title: 'Course à pied', times: ['10:00'], days: [6] },
];

function openWelcome() {
  openSheet(`<form method="dialog" id="welcome"><div class="sheet-head"><h2 id="sheet-title">Bienvenue dans Kairo</h2></div>
    <label class="field"><span class="label">Ton prénom</span><input name="name" maxlength="40" autocomplete="given-name"></label>
    <fieldset class="field"><legend class="label">Pour commencer</legend>${STARTERS.map((s, i) => `<label class="option"><input type="checkbox" name="s${i}"${i < 3 ? ' checked' : ''}>
      <span><b>${s.title}</b><small>${L.scheduleLabel({ days: s.days, slots: s.times.map(time => ({ time })) })}</small></span></label>`).join('')}
      <p class="hint">Tout se modifie ensuite en touchant une ligne.</p></fieldset>
    <button class="pill full">Commencer<i>${ICON.check}</i></button></form>`);
}

function openSettings() {
  const notif = !('Notification' in window) ? 'none' : Notification.permission;
  openSheet(`<form method="dialog" id="settings">${sheetHead('Réglages')}
    <label class="field"><span class="label">Prénom</span><input name="name" value="${esc(state.name)}" maxlength="40" autocomplete="given-name"></label>
    <div class="field"><span class="label">Rappels</span>
      <p>Pour que le téléphone sonne même quand Kairo est fermé, ajoute tes horaires à l'app Calendrier. Refais-le quand tu changes un horaire, en supprimant l'ancien événement.</p>
      <button type="button" class="quiet wide" data-act="ics">Ajouter tous mes rappels au Calendrier</button>
      ${notif === 'default' ? '<button type="button" class="quiet wide" data-act="notify">Activer la pastille et les notifications</button>' : ''}
      <p class="hint">${notif === 'granted' ? "Notifications actives tant que l'app est ouverte." : notif === 'denied' ? 'Notifications refusées : à rétablir dans les réglages du téléphone.' : notif === 'none' ? "Sur iPhone, les notifications demandent d'abord d'ajouter Kairo à l'écran d'accueil." : "Elles fonctionnent tant que l'app est ouverte."}</p></div>
    <div class="field"><span class="label">Données</span><p>Tout reste sur cet appareil. Garde une copie de temps en temps.</p>
      <button type="button" class="quiet wide" data-act="backup">Enregistrer une copie</button>
      <button type="button" class="quiet wide" data-act="restore">Restaurer une copie</button>
      <input type="file" id="restore" accept=".json,application/json" hidden></div>
    <button class="pill full">Terminé<i>${ICON.check}</i></button></form>`);
}

// Sur téléphone, la feuille de partage ; ailleurs, un téléchargement.
async function deliver(name, type, text) {
  const file = new File([text], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function exportICS(id) {
  const { count, text } = L.toICS(state, today, id);
  if (!count) return toast("Aucun horaire à venir : ajoute une heure pour créer un rappel.");
  return deliver('kairo-rappels.ics', 'text/calendar', text);
}

async function restore(file) {
  try {
    const next = L.normalize(JSON.parse(await file.text()));
    const before = state;
    state = { ...next, ready: true };
    sheet.close();
    commit();
    toast('Copie restaurée', () => { state = before; commit(); });
  } catch { toast("Ce fichier n'est pas une copie de Kairo."); }
}

function updateBadge() {
  if (!('setAppBadge' in navigator)) return;
  const { done, total } = L.progress(state, today, today);
  navigator.setAppBadge(total - done).catch(() => {});
}

let lastMinute = L.nowTime(new Date());
function tick() {
  const now = new Date(), time = L.nowTime(now), day = L.dayKey(now);
  if (day !== today) {
    if (selected === today) { selected = day; month = day.slice(0, 7); }
    today = day;
    lastMinute = '';
    render();
    updateBadge();
  }
  if (time === lastMinute) return;
  // Au retour d'une mise en veille, on ne rejoue que les 10 dernières minutes.
  const since = L.toTime(Math.max(0, L.toMinutes(time) - 10));
  const due = L.occurrences(state, today, today).filter(o => !o.done && o.time && o.time <= time && o.time > lastMinute && o.time >= since);
  lastMinute = time;
  if (tab === 'today') render();
  if (!due.length) return;
  const text = due.map(o => o.title).join(', ');
  toast(`${due[0].time} · ${text}`);
  if ('Notification' in window && Notification.permission === 'granted') {
    navigator.serviceWorker?.ready.then(r => r.showNotification(text, { body: due[0].note || due[0].time, icon: 'icons/icon-192.png', tag: `kairo-${time}` })).catch(() => {});
  }
}

/* ---------- Actions ---------- */

const change = fn => el => { draft.touched = true; fn(el); renderEditor(); };

const ACTIONS = {
  tab: el => { tab = el.dataset.tab; render(); scrollTo(0, 0); },
  settings: openSettings,
  close: () => sheet.close(),
  add: el => openEditor({ date: el.dataset.day ?? (tab === 'calendar' ? selected : today), repeat: tab === 'routines' }),
  'add-routine': () => openEditor({ repeat: true }),
  edit: el => {
    if (el.dataset.kind === 'task') openEditor({ ...state.tasks.find(t => t.id === el.dataset.id), kind: 'task' });
    else {
      const r = state.routines.find(x => x.id === el.dataset.id);
      if (r.end) return toast('Cette routine est arrêtée.');
      const v = L.currentVersion(r);
      openEditor({ kind: 'routine', id: r.id, repeat: true, title: r.title, note: r.note, days: [...v.days], slots: v.slots.map(s => ({ ...s })) });
    }
  },
  toggle: el => {
    const { kind, id, key, day } = el.dataset;
    const before = L.progress(state, today, today).done;
    L.toggle(state, kind, id, key, day, new Date());
    navigator.storage?.persist?.();
    commit();
    if (L.progress(state, today, today).done > before) hero.flow();
  },
  accept: () => { L.applySuggestion(state, L.suggestion(state, today), today); commit(); toast('Horaire décalé'); },
  dismiss: () => { state.dismissed[L.suggestion(state, today).key] = today; commit(); },
  day: el => { selected = el.dataset.day; render(); },
  month: el => { const d = L.toDate(`${month}-01`); d.setMonth(d.getMonth() + Number(el.dataset.step)); month = L.dayKey(d).slice(0, 7); render(); },
  now: () => { selected = today; month = today.slice(0, 7); render(); },

  understood: change(applyUnderstood),
  once: change(() => { draft.repeat = false; }),
  repeat: change(() => { draft.repeat = true; }),
  'date-today': change(() => { draft.date = today; }),
  'date-tomorrow': change(() => { draft.date = L.addDays(today, 1); }),
  'date-none': change(() => { draft.date = null; }),
  preset: change(el => { draft.days = [[...L.EVERY_DAY], [1, 2, 3, 4, 5], [6, 0]][el.dataset.i]; }),
  'pick-day': change(el => { const d = Number(el.dataset.d); draft.days = L.EVERY_DAY.filter(x => (x === d) !== draft.days.includes(x)); }),
  'slot-add': change(() => { draft.slots.push(newSlot(['08:00', '12:30', '20:00'].find(t => !draft.slots.some(s => s.time === t)) ?? '')); }),
  'slot-del': change(el => { draft.slots.splice(Number(el.dataset.i), 1); }),
  delete: removeDraft,

  ics: () => exportICS(),
  'ics-one': () => exportICS(draft.id),
  notify: async () => { await Notification.requestPermission(); updateBadge(); openSettings(); },
  backup: () => deliver(`kairo-${today}.json`, 'application/json', JSON.stringify(state, null, 1)),
  restore: () => $('#restore').click(),
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) ACTIONS[el.dataset.act](el);
  else if (e.target === sheet && sheet.querySelector('#welcome') === null) sheet.close();
});
document.addEventListener('input', e => {
  const { field, slot } = e.target.dataset;
  if (slot) { draft.slots[slot].time = e.target.value; draft.touched = true; }
  if (!field) return;
  draft[field] = e.target.value;
  if (field === 'title') renderUnderstood();
  if (field === 'time' || field === 'date') draft.touched = true;
});
document.addEventListener('change', e => {
  if (e.target.id === 'restore' && e.target.files[0]) restore(e.target.files[0]);
  if (e.target.dataset.field === 'date') renderEditor();
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'editor') return saveDraft();
  const data = new FormData(e.target);
  state.name = String(data.get('name')).trim();
  if (e.target.id === 'welcome') {
    state.ready = true;
    STARTERS.forEach((s, i) => { if (data.get(`s${i}`)) state.routines.push(L.createRoutine({ title: s.title, days: s.days, slots: s.times.map(newSlot), start: today })); });
  }
  sheet.close();
  commit();
});
sheet.addEventListener('cancel', e => { if (sheet.querySelector('#welcome')) e.preventDefault(); });

/* ---------- Démarrage ---------- */

addEventListener('storage', e => { if (e.key === STORE) { state = load(); render(); } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
setInterval(tick, 15000);

render();
updateBadge();
if (!state.ready) openWelcome();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
