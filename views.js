// Les quatre écrans, en HTML. Aucune modification de l'état ici.
import * as L from './logic.js';
import { app, esc, plural, ICON, LISTS } from './store.js';
import * as agenda from './agenda.js';

/* ---------- Morceaux communs ---------- */

function checkbox(o, day) {
  return `<button type="button" class="check ${o.kind}${o.done ? ' on' : ''}${o.skipped ? ' skipped' : ''}" data-act="toggle" data-kind="${o.kind}" data-id="${esc(o.id)}" data-key="${esc(o.key)}" data-day="${day}"
    role="checkbox" aria-checked="${o.done}" aria-label="${esc(o.title)}${o.time ? `, ${o.time}` : ''}"><span>${ICON.check}</span></button>`;
}

// Glisser vers la gauche : une tâche passe à demain, une routine est passée pour aujourd'hui.
function swipeOf(o) {
  if (o.done || o.skipped) return null;
  if (o.kind === 'routine') return ['skip', "Pas aujourd'hui"];
  return !o.date || o.date <= app.today ? ['tomorrow', 'Demain'] : null;
}

function row(o, { sub = '', aside = o.time } = {}) {
  const swipe = swipeOf(o);
  return `<li class="row${o.done || o.skipped ? ' done' : ''}"${swipe ? ` data-swipe="${swipe[0]}" data-id="${esc(o.id)}" data-key="${esc(o.key)}"` : ''}>
    ${swipe ? `<span class="swipe" aria-hidden="true">${swipe[1]}</span>` : ''}
    <div class="row-in">${checkbox(o, app.today)}
    <button type="button" class="row-body" data-act="edit" data-kind="${o.kind}" data-id="${esc(o.id)}">
      <span class="row-text"><b>${o.urgent ? '<i class="bang" aria-label="Urgent">!</i>' : ''}${esc(o.title)}${o.note && o.kind === 'task' ? `<span class="has-note" aria-label="Avec description">${ICON.note}</span>` : ''}</b>${sub ? `<small>${sub}</small>` : ''}</span>
      ${aside ? `<time>${aside}</time>` : ''}
    </button></div></li>`;
}

export const eventRow = e => `<li class="row event"><div class="row-in"><i class="bar" style="background:${e.color}"></i><div class="row-body"><span class="row-text"><b>${esc(e.title)}</b>
  ${e.place ? `<small>${esc(e.place)}</small>` : ''}</span><time>${e.allDay ? 'Journée' : e.end ? `${e.time} – ${e.end}` : e.time}</time></div></div></li>`;

const head = (kicker, title, action = '') => `<header class="head"><div>${kicker ? `<p>${kicker}</p>` : ''}<h1>${title}</h1></div>${action}</header>`;
const round = (act, label, icon, data = '') => `<button type="button" class="round" data-act="${act}" aria-label="${label}"${data}>${ICON[icon]}</button>`;
const fold = (keep, label, count, html) => `<details data-keep="${keep}"><summary>${label} <span>${count}</span></summary><ul>${html}</ul></details>`;

/* ---------- Accueil ---------- */

export function viewToday() {
  const { state, today } = app;
  const now = new Date(), time = L.nowTime(now);
  const all = L.occurrences(state, today, today);
  const { done, total } = L.progress(state, today, today);
  const next = L.nextStep(all, time);
  const hello = now.getHours() >= 18 || now.getHours() < 5 ? 'Bonsoir' : 'Bonjour';
  const date = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  const step = next
    ? `<div class="glass"><button type="button" class="glass-text" data-act="edit" data-kind="${next.kind}" data-id="${esc(next.id)}"><span class="spectrum">${next.lateFrom ? 'En retard' : next.time || "Aujourd'hui"}</span><b>${esc(next.title)}</b></button>
        <button type="button" class="go" data-act="toggle" data-kind="${next.kind}" data-id="${esc(next.id)}" data-key="${esc(next.key)}" data-day="${today}" aria-label="C'est fait : ${esc(next.title)}">${ICON.check}</button></div>`
    : `<div class="glass"><div class="glass-text"><span class="spectrum">${total ? 'Tout est coché' : 'Rien de prévu'}</span><b>${total ? 'Journée bouclée' : 'Ta journée est libre'}</b></div></div>`;

  // Une seule liste, dans l'ordre de la journée. La prochaine étape est déjà dans la carte du haut.
  const over = e => !e.allDay && (e.end || e.time) < time;
  const events = agenda.eventsOn(today).map(e => ({ at: e.allDay ? '' : e.time, closed: over(e), html: eventRow(e) }));
  const items = all.filter(o => o !== next).map(o => ({
    at: o.lateFrom ? '' : o.time || '99', closed: o.done || o.skipped,
    html: row(o, { aside: o.skipped ? 'Passée' : o.lateFrom && !o.done ? '<em>En retard</em>' : o.time }),
  }));
  const rows = [...events, ...items].sort((a, b) => a.at.localeCompare(b.at));
  const open = rows.filter(r => !r.closed), closed = rows.filter(r => r.closed);

  return `<div class="narrow">${head(date, `${hello}${state.name ? ` ${esc(state.name)}` : ''}`, round('settings', 'Réglages', 'settings'))}
      <section class="hero" aria-label="Journée : ${done} sur ${total}"><strong class="score">${done}<span>/${total}</span></strong>${step}</section>
      ${notice(now, total)}
      ${open.length ? `<ul class="list day-list">${open.map(r => r.html).join('')}</ul>` : ''}
      ${closed.length ? fold('fait', 'Terminé', closed.length, closed.map(r => r.html).join('')) : ''}</div>`;
}

// Une seule proposition à la fois : le bilan du soir, puis celui de la semaine, puis un horaire à décaler.
function notice(now, total) {
  const { state, today } = app, end = L.weekEnd(today);
  const link = (act, label) => `<button type="button" class="notice" data-act="${act}"><b>${label}</b>${ICON.next}</button>`;
  if (now.getHours() >= 18 && state.reviews.day !== today && total) return link('review-day', 'Faire le bilan du soir');
  if ([0, 1].includes(L.weekday(today)) && state.reviews.week !== end && L.weekReview(state, end).total) return link('review-week', 'Voir le bilan de la semaine');
  const s = L.suggestion(state, today);
  return s ? `<div class="notice"><b>Décaler « ${esc(s.title)} » à ${s.to} ?</b><button type="button" class="round" data-act="dismiss" aria-label="Non merci">${ICON.close}</button>
    <button type="button" class="round white" data-act="accept" aria-label="Décaler de ${s.from} à ${s.to}">${ICON.check}</button></div>` : '';
}

/* ---------- Calendrier : uniquement les agendas externes ---------- */

export function viewCalendar() {
  const { today, selected, month } = app;
  const calendars = agenda.list();
  const first = `${month}-01`;
  const lead = (L.weekday(first) + 6) % 7;
  const count = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  const title = L.toDate(first).toLocaleDateString('fr-FR', { month: 'long' });
  const cells = Array.from({ length: count }, (_, i) => {
    const day = L.addDays(first, i), booked = agenda.eventsOn(day);
    const colors = [...new Set(booked.map(e => e.color))].slice(0, 4);
    const label = `${L.toDate(day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}${booked.length ? `, ${plural(booked.length, 'événement')}` : ''}`;
    return `<button type="button" class="day${day === today ? ' now' : ''}${day === selected ? ' sel' : ''}" data-act="day" data-day="${day}" aria-label="${label}" aria-pressed="${day === selected}">
      <span>${i + 1}</span><i class="marks">${colors.map(c => `<u style="background:${c}"></u>`).join('')}</i></button>`;
  }).join('');
  const booked = agenda.eventsOn(selected);
  const away = month !== today.slice(0, 7) || selected !== today;

  return `${head(month.slice(0, 4), title.charAt(0).toUpperCase() + title.slice(1), `<div class="head-actions">
      ${round('month', 'Mois précédent', 'prev', ' data-step="-1"')}${round('month', 'Mois suivant', 'next', ' data-step="1"')}</div>`)}
    <div class="split"><section class="month"><div class="weekdays" aria-hidden="true">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => `<span>${d}</span>`).join('')}</div>
        <div class="days">${lead ? `<span style="grid-column:span ${lead}"></span>` : ''}${cells}</div>
        ${calendars.length ? `<div class="calendars">${calendars.map(c => `<button type="button" data-act="cal-toggle" data-id="${esc(c.id)}" aria-pressed="${!c.hidden}"><u style="--c:${c.color}"></u>${esc(c.name)}</button>`).join('')}
          <button type="button" class="more" data-act="agenda" aria-label="Gérer les agendas">${ICON.plus}</button></div>` : ''}</section>
      ${calendars.length || agenda.agendaKey() ? `<section><div class="card-head"><h2>${L.dayLabel(selected, today)}</h2>${away ? '<button type="button" class="link" data-act="now">Aujourd\'hui</button>' : ''}</div>
        ${agenda.status.error ? `<p class="warn">${esc(agenda.status.error)}</p>` : ''}
        ${booked.length ? `<ul class="list">${booked.map(eventRow).join('')}</ul>` : '<p class="empty">Aucun événement.</p>'}</section>`
      : `<section class="card"><h2>Connecte ton agenda Proton</h2><p class="empty">Tes événements s'afficheront ici. Tu peux en ajouter plusieurs.</p>
        <button type="button" class="pill" data-act="agenda">Ajouter un agenda<i>${ICON.plus}</i></button></section>`}</div>`;
}

/* ---------- Tâches ---------- */

function taskRow(t, { date = true, place = true } = {}) {
  const late = t.date && t.date < app.today && !t.doneOn;
  const when = date && t.date ? (late ? `<em>${esc(L.dayLabel(t.date, app.today))}</em>` : esc(L.dayLabel(t.date, app.today))) : '';
  return row({ ...t, kind: 'task', key: t.id, done: !!t.doneOn }, { sub: [when, place ? esc(L.homeLabel(app.state, t.home)) : ''].filter(Boolean).join(' · ') });
}

const openIn = id => L.tasksIn(app.state, id, app.today).length;

function projectRow(p) {
  const done = app.state.tasks.filter(t => t.home === p.id && t.doneOn).length, open = openIn(p.id);
  const part = done + open ? Math.round(done / (done + open) * 100) : 0;
  return `<li><button type="button" class="place" data-act="open" data-list="${esc(p.id)}"><i class="pie" style="--p:${part}%"></i><b>${esc(p.title)}</b><span>${open || ''}</span></button></li>`;
}

export function viewTasks() {
  return `<div class="narrow">${app.list ? viewList() : viewPlaces()}</div>`;
}

function viewPlaces() {
  const { state } = app;
  const smart = id => `<li><button type="button" class="place" data-act="open" data-list="${id}"><span class="s-icon s-${id}">${ICON[id]}</span><b>${LISTS[id]}</b><span>${openIn(id) || ''}</span></button></li>`;
  const area = a => `<section class="area"><button type="button" class="place title" data-act="open" data-list="${esc(a.id)}">${ICON.area}<b>${esc(a.title)}</b><span>${openIn(a.id) || ''}</span></button>
    <ul>${state.projects.filter(p => p.area === a.id).map(projectRow).join('')}</ul></section>`;
  const loose = state.projects.filter(p => !p.area);
  return `${head('', 'Tâches')}
    <ul class="smart">${smart('inbox')}</ul>
    <ul class="smart">${['today', 'planned', 'urgent', 'someday', 'done'].map(smart).join('')}</ul>
    ${loose.length ? `<section class="area"><ul>${loose.map(projectRow).join('')}</ul></section>` : ''}
    ${state.areas.map(area).join('')}
    <button type="button" class="link new-list" data-act="new-list">${ICON.plus}Nouvelle liste</button>`;
}

function viewList() {
  const { state, today, list: id } = app;
  const smart = LISTS[id], project = state.projects.find(p => p.id === id);
  const isArea = !smart && !project, parent = project?.area ? state.areas.find(a => a.id === project.area) : null;
  const tasks = L.tasksIn(state, id, today);
  const projects = isArea ? state.projects.filter(p => p.area === id) : [];
  const closed = smart ? [] : state.tasks.filter(t => t.home === id && t.doneOn).sort((a, b) => b.doneOn.localeCompare(a.doneOn)).slice(0, 50);
  const ul = (rows, options) => `<ul class="list">${rows.map(t => taskRow(t, options)).join('')}</ul>`;
  const byDay = (rows, keyOf, options) => {
    const map = new Map();
    for (const t of rows) { const k = keyOf(t); map.set(k, [...(map.get(k) ?? []), t]); }
    return [...map].map(([k, g]) => `<h3>${k ? esc(L.dayLabel(k, today)) : 'En retard'}</h3>${ul(g, options)}`).join('');
  };
  const body = id === 'planned' ? byDay(tasks, t => (t.date < today ? '' : t.date), { date: false })
    : id === 'done' ? byDay(tasks.slice(0, 100), t => t.doneOn, { date: false })
      : tasks.length ? ul(tasks, { place: !!smart, date: id !== 'today' || tasks.some(t => t.date < today) }) : '';
  const icon = smart ? `<span class="s-icon s-${id}">${ICON[id]}</span>` : isArea ? `<span class="s-icon s-area">${ICON.area}</span>` : '';
  const empty = { done: 'Rien de terminé pour le moment.', urgent: "Rien d'urgent. Tant mieux.", today: "Aucune tâche pour aujourd'hui.", inbox: 'Tout est rangé.' }[id] ?? 'Touche + pour ajouter une tâche.';

  return `<div class="bar-top"><button type="button" class="round" data-act="${parent ? 'open' : 'close-list'}"${parent ? ` data-list="${esc(parent.id)}"` : ''} aria-label="Retour à ${esc(parent?.title ?? 'Tâches')}">${ICON.prev}</button>
      ${smart ? '' : round('edit-place', isArea ? 'Options du domaine' : 'Options du projet', 'more')}</div>
    <h1 class="list-title">${icon}<span>${esc(smart ?? L.homeLabel(state, id))}</span></h1>
    ${projects.length ? `<ul class="projects">${projects.map(projectRow).join('')}</ul>` : ''}
    ${body || (projects.length ? '' : `<p class="empty">${empty}</p>`)}
    ${isArea && !projects.length ? `<button type="button" class="link new-list" data-act="new-project" data-area="${esc(id)}">${ICON.plus}Nouveau projet</button>` : ''}
    ${closed.length ? fold('terminees', 'Terminées', closed.length, closed.map(t => taskRow(t, { place: false })).join('')) : ''}`;
}

/* ---------- Routines ---------- */

export function viewRoutines() {
  const { state, today } = app;
  const week = Array.from({ length: 7 }, (_, i) => L.addDays(today, i - 6));
  const stats = week.map(day => state.routines.map(r => L.routineDay(state, r, day)).filter(Boolean)
    .reduce((s, d) => ({ day, done: s.done + d.done, total: s.total + d.total }), { day, done: 0, total: 0 }));
  const total = stats.reduce((n, s) => n + s.total, 0), done = stats.reduce((n, s) => n + s.done, 0);
  const active = state.routines.filter(r => !r.end);

  return `${head(active.length ? plural(active.length, 'routine') : 'Aucune routine', 'Routines')}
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
