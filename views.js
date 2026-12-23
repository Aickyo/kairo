// Les quatre écrans, en HTML. Aucune modification de l'état ici.
import * as L from './logic.js';
import { app, esc, plural, ICON, LISTS } from './store.js';
import { eventsOn } from './agenda.js';

/* ---------- Morceaux communs ---------- */

export function checkbox(o, day, disabled = false) {
  return `<button type="button" class="check${o.done ? ' on' : ''}${o.skipped ? ' skipped' : ''}" data-act="toggle" data-kind="${o.kind}" data-id="${esc(o.id)}" data-key="${esc(o.key)}" data-day="${day}"
    role="checkbox" aria-checked="${o.done}" aria-label="${esc(o.title)}${o.time ? `, ${o.time}` : ''}"${disabled ? ' disabled' : ''}><span>${ICON.check}</span></button>`;
}

// Glisser vers la gauche : une tâche passe à demain, une routine est passée pour aujourd'hui.
function swipeOf(o, day) {
  if (o.done || o.skipped || day !== app.today) return null;
  if (o.kind === 'routine') return ['skip', "Pas aujourd'hui"];
  return !o.date || o.date <= app.today ? ['tomorrow', 'Demain'] : null;
}

function row(o, day, detail = '') {
  const swipe = swipeOf(o, day);
  const late = o.lateFrom ? `<em>Prévue ${esc(L.dayLabel(o.lateFrom, app.today).toLowerCase())}</em>` : '';
  const sub = [o.skipped ? "Pas aujourd'hui" : '', late, detail].filter(Boolean).join(' · ');
  return `<li class="row${o.done || o.skipped ? ' done' : ''}"${swipe ? ` data-swipe="${swipe[0]}" data-id="${esc(o.id)}" data-key="${esc(o.key)}"` : ''}>
    ${swipe ? `<span class="swipe" aria-hidden="true">${swipe[1]}</span>` : ''}
    <div class="row-in">${checkbox(o, day, o.kind === 'routine' && day > app.today)}
    <button type="button" class="row-body" data-act="edit" data-kind="${o.kind}" data-id="${esc(o.id)}">
      <span class="row-text"><b>${o.urgent ? '<i class="bang" aria-label="Urgent">!</i>' : ''}${esc(o.title)}</b>${sub ? `<small>${sub}</small>` : ''}${o.note ? `<small class="note">${esc(o.note)}</small>` : ''}</span>
      ${o.time ? `<time>${o.time}</time>` : ''}
    </button></div></li>`;
}

const eventRow = e => `<li class="row event"><div class="row-in"><i class="bar"></i><div class="row-body"><span class="row-text"><b>${esc(e.title)}</b>
  ${e.place ? `<small>${esc(e.place)}</small>` : ''}</span><time>${e.allDay ? 'Journée' : e.end ? `${e.time} – ${e.end}` : e.time}</time></div></div></li>`;

const items = (occurrences, day) => occurrences.map(o => ({ time: o.time, html: row(o, day, esc(L.homeLabel(app.state, o.home))) }));
const events = list => list.map(e => ({ time: e.time, event: e, html: eventRow(e) }));
const list = rows => `<ul class="list">${rows.map(r => r.html).join('')}</ul>`;
const byTime = (a, b) => (a.time || '99').localeCompare(b.time || '99');

const head = (kicker, title, action = '') => `<header class="head"><div><p>${kicker}</p><h1>${title}</h1></div>${action}</header>`;
const round = (act, label, icon, data = '') => `<button type="button" class="round" data-act="${act}" aria-label="${label}"${data}>${ICON[icon]}</button>`;

const counter = id => `<button type="button" class="counter c-${id}" data-act="open" data-list="${id}">
  <span class="c-icon">${ICON[id]}</span><strong>${L.tasksIn(app.state, id, app.today).length}</strong><span class="c-label">${LISTS[id]}</span></button>`;

/* ---------- Accueil ---------- */

export function viewToday() {
  const { state, today } = app;
  const now = new Date(), time = L.nowTime(now);
  const all = L.occurrences(state, today, today);
  const { done, total } = L.progress(state, today, today);
  const next = L.nextStep(all, time);
  const hello = now.getHours() >= 18 || now.getHours() < 5 ? 'Bonsoir' : 'Bonjour';
  const date = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  // L'heure passée depuis plus d'une heure : à rattraper. Le reste suit le fil de la journée.
  const limit = L.toTime(Math.max(0, L.toMinutes(time) - 60));
  const open = all.filter(o => !o.done && !o.skipped), closed = all.filter(o => o.done || o.skipped);
  const isLate = o => o.lateFrom || (o.time && o.time < limit);
  const agenda = eventsOn(today), past = agenda.filter(e => !e.allDay && (e.end || e.time) < time);
  const coming = [...events(agenda.filter(e => !past.includes(e))), ...items(open.filter(o => o.time && !isLate(o)), today)]
    .sort((a, b) => (a.event?.allDay ? -1 : b.event?.allDay ? 1 : byTime(a, b)));
  const parts = [['À venir', coming], ['À rattraper', items(open.filter(isLate), today)], ['Dans la journée', items(open.filter(o => !o.time && !o.lateFrom), today)]];
  const finished = [...events(past), ...items(closed, today)].sort(byTime);

  const step = next
    ? `<div class="glass"><div><p class="spectrum">Prochaine étape${next.time ? ` · ${next.time}` : ''}</p><h2>${esc(next.title)}</h2></div>
        <button type="button" class="go" data-act="toggle" data-kind="${next.kind}" data-id="${esc(next.id)}" data-key="${esc(next.key)}" data-day="${today}" aria-label="C'est fait : ${esc(next.title)}">${ICON.check}</button></div>`
    : `<div class="glass"><div><p class="spectrum">${total ? 'Journée bouclée' : 'Rien de prévu'}</p><h2>${total ? 'Tout est coché' : 'Ta journée est libre'}</h2></div>
        ${total ? '' : `<button type="button" class="go" data-act="add" aria-label="Ajouter">${ICON.plus}</button>`}</div>`;

  return `${head(date, `${hello}${state.name ? ` ${esc(state.name)}` : ''}`, round('settings', 'Réglages', 'settings'))}
    <div class="home">
      <section class="hero" aria-label="Journée : ${done} sur ${total}">
        <div class="score"><p>Journée</p><strong>${done}<span>/${total}</span></strong></div>
        ${step}
        <div class="segments" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i class="${i < done ? 'on' : ''}" style="--k:${total > 1 ? i / (total - 1) : 0}"></i>`).join('')}</div>
      </section>
      <div class="side"><nav class="counters strip" aria-label="Tâches">${['today', 'planned', 'urgent', 'done'].map(counter).join('')}</nav>
        ${reviewCards(now, total)}${suggestionCard()}</div>
      <section class="card plan">${parts.map(([label, rows]) => (rows.length ? `<h3>${label}</h3>${list(rows)}` : '')).join('')}
        ${parts.some(p => p[1].length) ? '' : `<p class="empty">${total ? 'Plus rien au programme.' : 'Ajoute une tâche ou une routine avec le bouton +.'}</p>`}
        ${finished.length ? `<details data-keep="fait"><summary>Passé <span>${finished.length}</span></summary>${list(finished)}</details>` : ''}</section>
    </div>`;
}

function reviewCards(now, total) {
  const { state, today } = app, end = L.weekEnd(today);
  const card = (act, kicker, title) => `<button type="button" class="card review" data-act="${act}"><span><span class="spectrum">${kicker}</span><b>${title}</b></span>${ICON.next}</button>`;
  const evening = now.getHours() >= 18 && state.reviews.day !== today && total;
  const week = [0, 1].includes(L.weekday(today)) && state.reviews.week !== end && L.weekReview(state, end).total;
  return `${evening ? card('review-day', 'Bilan du soir', 'Clore la journée, préparer demain') : ''}${week ? card('review-week', 'Bilan de la semaine', 'Ce qui a tenu, ce qui a glissé') : ''}`;
}

function suggestionCard() {
  const s = L.suggestion(app.state, app.today);
  if (!s) return '';
  return `<section class="card suggestion"><h2>Suggestion</h2>
    <p><b>Tu coches souvent « ${esc(s.title)} » vers ${s.to}.</b> Décaler l'horaire de ${s.from} à ${s.to} ?</p>
    <div class="actions"><button type="button" class="pill" data-act="accept">Décaler<i>${ICON.check}</i></button><button type="button" class="quiet" data-act="dismiss">Non merci</button></div></section>`;
}

/* ---------- Calendrier ---------- */

export function viewCalendar() {
  const { state, today, selected, month } = app;
  const first = `${month}-01`;
  const lead = (L.weekday(first) + 6) % 7;
  const count = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  const title = L.toDate(first).toLocaleDateString('fr-FR', { month: 'long' });
  const cells = Array.from({ length: count }, (_, i) => {
    const day = L.addDays(first, i);
    const p = L.progress(state, day, today);
    const tasks = state.tasks.filter(t => t.date === day).length, booked = eventsOn(day).length;
    const ratio = day <= today && p.total ? p.done / p.total : 0;
    const label = [L.toDate(day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }), p.total ? `${p.done} sur ${p.total}` : '',
      tasks ? plural(tasks, 'tâche') : '', booked ? plural(booked, 'événement') : ''].filter(Boolean).join(', ');
    return `<button type="button" class="day${day === today ? ' now' : ''}${day === selected ? ' sel' : ''}" data-act="day" data-day="${day}" aria-label="${label}" aria-pressed="${day === selected}">
      <span>${i + 1}</span><i class="fill${ratio ? '' : ' none'}" style="--p:${Math.round(ratio * 100)}%"></i><i class="marks">${booked ? '<u class="m-event"></u>' : ''}${tasks ? '<u></u>' : ''}</i></button>`;
  }).join('');
  const booked = eventsOn(selected);
  const rows = [...events(booked.filter(e => e.allDay)), ...[...events(booked.filter(e => !e.allDay)), ...items(L.occurrences(state, selected, today), selected)].sort(byTime)];
  const p = L.progress(state, selected, today);

  return `${head(month.slice(0, 4), title.charAt(0).toUpperCase() + title.slice(1), `<div class="head-actions">
      ${round('month', 'Mois précédent', 'prev', ' data-step="-1"')}${round('month', 'Mois suivant', 'next', ' data-step="1"')}</div>`)}
    <div class="split">
      <section class="card month"><div class="weekdays" aria-hidden="true">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => `<span>${d}</span>`).join('')}</div>
        <div class="days">${lead ? `<span style="grid-column:span ${lead}"></span>` : ''}${cells}</div>
        <p class="legend"><span><u class="m-event"></u>Agenda</span><span><u></u>Tâche</span></p>
        ${month !== today.slice(0, 7) || selected !== today ? '<button type="button" class="quiet back" data-act="now">Revenir à aujourd\'hui</button>' : ''}</section>
      <section class="card"><div class="card-head"><h2>${L.dayLabel(selected, today)}</h2><span>${p.total ? `${p.done} sur ${p.total}` : ''}</span></div>
        ${rows.length ? list(rows) : '<p class="empty">Rien de prévu ce jour-là.</p>'}
        <button type="button" class="quiet wide" data-act="add" data-day="${selected}">${ICON.plus}Ajouter ce jour</button></section>
    </div>`;
}

/* ---------- Tâches ---------- */

const taskRow = (t, { date = true, place = true } = {}) => row({ ...t, kind: 'task', key: t.id, done: !!t.doneOn }, app.today, [
  date && t.date ? (t.date < app.today && !t.doneOn ? `<em>${esc(L.dayLabel(t.date, app.today))}</em>` : esc(L.dayLabel(t.date, app.today))) : '',
  place ? esc(L.homeLabel(app.state, t.home)) : ''].filter(Boolean).join(' · '));

const openIn = id => L.tasksIn(app.state, id, app.today).length;

function projectRow(p) {
  const done = app.state.tasks.filter(t => t.home === p.id && t.doneOn).length, open = openIn(p.id);
  const part = done + open ? Math.round(done / (done + open) * 100) : 0;
  return `<li><button type="button" class="place" data-act="open" data-list="${esc(p.id)}"><i class="pie" style="--p:${part}%"></i><b>${esc(p.title)}</b><span>${open || ''}</span></button></li>`;
}

export function viewTasks() {
  return app.list ? viewList() : viewPlaces();
}

function viewPlaces() {
  const { state } = app;
  const loose = state.projects.filter(p => !p.area);
  const add = area => `<button type="button" class="place add" data-act="new-project" data-area="${esc(area)}">${ICON.plus}<span>Nouveau projet</span></button>`;
  const area = a => `<section class="card area"><button type="button" class="place title" data-act="open" data-list="${esc(a.id)}">${ICON.area}<b>${esc(a.title)}</b><span>${openIn(a.id) || ''}</span></button>
    <ul>${state.projects.filter(p => p.area === a.id).map(projectRow).join('')}</ul>${add(a.id)}</section>`;
  const waiting = openIn('all');
  return `${head(waiting ? `${plural(waiting, 'tâche')} à faire` : 'Rien en attente', 'Tâches', round('add', 'Ajouter une tâche', 'plus'))}
    <nav class="counters" aria-label="Listes">${['today', 'planned', 'urgent', 'all', 'someday', 'done'].map(counter).join('')}</nav>
    <div class="areas">
      <section class="card area"><button type="button" class="place title" data-act="open" data-list="inbox">${ICON.inbox}<b>${LISTS.inbox}</b><span>${openIn('inbox') || ''}</span></button></section>
      ${state.areas.map(area).join('')}
      ${loose.length ? `<section class="card area"><h3>Projets sans domaine</h3><ul>${loose.map(projectRow).join('')}</ul></section>` : ''}
    </div>
    <button type="button" class="quiet wide" data-act="new-area">${ICON.plus}Nouveau domaine</button>`;
}

function viewList() {
  const { state, today, list: id } = app;
  const smart = LISTS[id], project = state.projects.find(p => p.id === id);
  const parent = project?.area ? state.areas.find(a => a.id === project.area) : null;
  const tasks = L.tasksIn(state, id, today);
  const projects = smart ? [] : state.projects.filter(p => p.area === id);
  const closed = smart ? [] : state.tasks.filter(t => t.home === id && t.doneOn).sort((a, b) => b.doneOn.localeCompare(a.doneOn)).slice(0, 50);
  const ul = (rows, options) => `<ul class="list">${rows.map(t => taskRow(t, options)).join('')}</ul>`;
  const group = (rows, keyOf, labelOf, options) => {
    const map = new Map();
    for (const t of rows) { const k = keyOf(t); map.set(k, [...(map.get(k) ?? []), t]); }
    return [...map].map(([k, g]) => `<section class="card"><div class="card-head"><h2>${esc(labelOf(k))}</h2><span>${g.length}</span></div>${ul(g, options)}</section>`).join('');
  };
  const body = !tasks.length ? '' : id === 'planned' ? group(tasks, t => (t.date < today ? '' : t.date), k => (k ? L.dayLabel(k, today) : 'En retard'), {})
    : id === 'done' ? group(tasks.slice(0, 100), t => t.doneOn, k => L.dayLabel(k, today), { date: false })
      : id === 'all' ? group(tasks, t => t.home, k => L.homeLabel(state, k) || LISTS.inbox, { place: false })
        : `<section class="card">${ul(tasks, { place: !!smart, date: true })}</section>`;
  const empty = { done: 'Rien de terminé pour le moment.', urgent: 'Rien d\'urgent. Tant mieux.', today: "Aucune tâche pour aujourd'hui.", inbox: 'Tout est rangé.' }[id] ?? 'Aucune tâche ici.';
  const back = parent ? `data-list="${esc(parent.id)}"` : '';
  return `<button type="button" class="crumb" data-act="${parent ? 'open' : 'close-list'}" ${back}>${ICON.prev}${esc(parent?.title ?? 'Tâches')}</button>
    ${head(tasks.length ? plural(tasks.length, id === 'done' ? 'terminée' : 'tâche') : 'Vide', esc(smart ?? L.homeLabel(state, id)), `<div class="head-actions">
      ${smart ? '' : round('edit-place', 'Modifier', 'edit')}${id === 'done' ? '' : round('add', 'Ajouter une tâche', 'plus')}</div>`)}
    <div class="stack">
      ${smart || project ? '' : `<section class="card area"><ul>${projects.map(projectRow).join('')}</ul><button type="button" class="place add" data-act="new-project" data-area="${esc(id)}">${ICON.plus}<span>Nouveau projet</span></button></section>`}
      ${body || `<section class="card"><p class="empty">${empty}</p></section>`}
      ${closed.length ? `<details class="card" data-keep="terminees"><summary>Terminées <span>${closed.length}</span></summary>${ul(closed, { place: false })}</details>` : ''}
    </div>`;
}

/* ---------- Routines ---------- */

export function viewRoutines() {
  const { state, today } = app;
  const week = Array.from({ length: 7 }, (_, i) => L.addDays(today, i - 6));
  const stats = week.map(day => state.routines.map(r => L.routineDay(state, r, day)).filter(Boolean)
    .reduce((s, d) => ({ day, done: s.done + d.done, total: s.total + d.total }), { day, done: 0, total: 0 }));
  const total = stats.reduce((n, s) => n + s.total, 0), done = stats.reduce((n, s) => n + s.done, 0);
  const active = state.routines.filter(r => !r.end);

  return `${head(active.length ? plural(active.length, 'routine') : 'Aucune routine', 'Routines', round('add', 'Ajouter une routine', 'plus'))}
    <div class="stack">
      ${total ? `<section class="card"><div class="week"><div><p>7 derniers jours</p><strong>${Math.round(done / total * 100)}<span>%</span></strong><small>${done} sur ${total} cochés</small></div>
        <div class="bars" role="img" aria-label="${stats.map(s => `${L.dayLabel(s.day, today)} ${s.done} sur ${s.total}`).join(', ')}">
        ${stats.map(s => `<div><i style="--p:${s.total ? Math.max(6, s.done / s.total * 100) : 6}%"></i><span>${L.DAYS[L.weekday(s.day)][0].toUpperCase()}</span></div>`).join('')}</div></div>
        ${L.weekReview(state, L.weekEnd(today)).total ? '<button type="button" class="quiet wide" data-act="review-week">Voir le bilan de la semaine</button>' : ''}</section>` : ''}
      ${active.length ? `<section class="card"><ul class="routines">${active.map(r => {
        const n = L.streak(state, r, today);
        const dots = week.map(day => { const d = L.routineDay(state, r, day); return `<i class="${!d ? 'off' : d.done === d.total ? 'on' : ''}"></i>`; }).join('');
        return `<li><button type="button" data-act="edit" data-kind="routine" data-id="${esc(r.id)}"><span class="row-text"><b>${esc(r.title)}</b><small>${esc(L.scheduleLabel(L.currentVersion(r)))}</small></span>
          <span class="streak"><b>${n > 1 ? `${n} d'affilée` : ''}</b><span class="dots" aria-hidden="true">${dots}</span></span></button></li>`;
      }).join('')}</ul></section>` : `<section class="card"><h2>Installe une habitude</h2><p class="empty">Une routine revient d'elle-même les jours choisis, à une ou plusieurs heures.</p>
        <button type="button" class="pill" data-act="add">Nouvelle routine<i>${ICON.plus}</i></button></section>`}
    </div>`;
}

export { row, eventRow };
