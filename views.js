// Calendrier, Tâches et Routines, en HTML. Aucune modification de l'état ici.
import * as L from './logic.js';
import { app, esc, plural, ICON, LISTS } from './store.js';
import * as agenda from './agenda.js';
import { monthWeeks } from './ics.js';
import { row, head, round, fold } from './parts.js';

/* ---------- Calendrier : uniquement les agendas externes ---------- */

export function viewCalendar() {
  const { today, month } = app;
  const calendars = agenda.list();
  const title = L.toDate(`${month}-01`).toLocaleDateString('fr-FR', { month: 'long' });
  const year = month.slice(0, 4);
  const weeks = monthWeeks(month, agenda.eventsOn).map(({ days, bars, more }) => `<div class="cal-week">
      ${days.map((day, i) => {
        const n = agenda.eventsOn(day).length;
        return `<button type="button" class="cal-day${day === today ? ' now' : ''}${day.slice(0, 7) !== month ? ' out' : ''}" style="grid-column:${i + 1}" data-act="day" data-day="${day}"
          aria-label="${L.toDate(day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}${n ? `, ${plural(n, 'événement')}` : ''}"><span>${Number(day.slice(8))}</span></button>`;
      }).join('')}
      ${bars.map(b => `<i class="cal-bar${b.e.last < today ? ' past' : ''}${b.before ? ' before' : ''}${b.after ? ' after' : ''}" style="--c:${b.e.color};grid-area:${b.lane + 2} / ${b.start + 1} / auto / span ${b.span}">${esc(b.e.title)}</i>`).join('')}
      ${days.map((day, i) => (more[day] ? `<i class="cal-more" style="grid-area:5 / ${i + 1}">+${more[day]}</i>` : '')).join('')}</div>`).join('');

  return `<div class="cal">
    <header class="cal-head">${calendars.length ? round('calendars', 'Choisir les agendas affichés', 'filter') : ''}<h1>${title}<small>${year}</small></h1><div class="head-actions">
      ${month === today.slice(0, 7) ? '' : `<button type="button" class="round" data-act="now" aria-label="Revenir à aujourd'hui"><b class="cal-now">${Number(today.slice(8))}</b></button>`}
      ${round('month', 'Mois précédent', 'prev', ' data-step="-1"')}${round('month', 'Mois suivant', 'next', ' data-step="1"')}</div></header>
    ${agenda.status.error ? `<p class="warn cal-note">${esc(agenda.status.error)}</p>` : ''}
    <div class="cal-names" aria-hidden="true">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => `<span${month === today.slice(0, 7) && (L.weekday(today) + 6) % 7 === i ? ' class="now"' : ''}>${d}</span>`).join('')}</div>
    <div class="cal-grid">${weeks}</div>
    ${calendars.length ? '' : `<button type="button" class="pill cal-add" data-act="agenda">Ajouter un agenda Proton<i>${ICON.plus}</i></button>`}</div>`;
}

/* ---------- Tâches ---------- */

function taskRow(t, { date = true, place = true } = {}) {
  const late = t.date && t.date < app.today && !t.doneOn;
  const when = date && t.date ? (late ? `<em>${esc(L.dayLabel(t.date, app.today))}</em>` : esc(L.dayLabel(t.date, app.today))) : '';
  return row({ ...t, kind: 'task', key: t.id, done: !!t.doneOn }, { sub: [when, place ? esc(L.homeLabel(app.state, t.home)) : ''].filter(Boolean).join(' · ') });
}

const count = n => (app.state.hide.counts ? '' : `<span class="n">${n || ''}</span>`);
const openIn = id => L.tasksIn(app.state, id, app.today).length;

export function ring(p, big = false) {
  const s = L.projectStatus(app.state, p);
  return `<button type="button" class="ring${s.complete ? ' full' : ''}${big ? ' big' : ''}" data-act="ring" data-id="${esc(p.id)}" role="checkbox" aria-checked="${s.complete}" aria-label="Projet ${esc(p.title)}, ${s.part} % terminé"><i data-fill="${esc(p.id)}" style="--p:${s.complete ? 100 : s.part}%">${ICON.check}</i></button>`;
}
function projectRow(p) {
  const s = L.projectStatus(app.state, p);
  return `<li class="project${s.complete ? ' complete' : ''}">${ring(p)}<button type="button" class="place" data-act="open" data-list="${esc(p.id)}"><b>${esc(p.title)}</b>${count(s.open)}</button></li>`;
}
const visible = projects => projects.filter(p => !app.state.hide['done-projects'] || !L.projectStatus(app.state, p).complete);

export function viewTasks() {
  return `<div class="narrow">${app.list ? viewList() : viewPlaces()}</div>`;
}

// Un emoji en tête de nom devient l'icône de la liste.
const TINTS = ['#ff9f0a', '#30b35c', '#8e7bff', '#ff5d8f', '#22a7d6', '#c98a4b'];
function badge(title, tint, icon) {
  const emoji = /^\p{Extended_Pictographic}[\uFE0F\u{1F3FB}-\u{1F3FF}]*(?:\u200D\p{Extended_Pictographic}\uFE0F?)*/u.exec(title)?.[0];
  return [`<span class="badge" style="--c:${tint}">${emoji ?? icon}</span>`, emoji ? title.slice(emoji.length).trim() || title : title];
}

function viewPlaces() {
  const { state, today } = app, { hide, closed } = state;
  const card = (id, icon) => (hide[`list:${id}`] ? '' : `<button type="button" class="deck deck-${id}" data-act="open" data-list="${id}"><span>${icon}${id === 'done' || hide.counts ? '' : `<strong>${openIn(id)}</strong>`}</span><b>${LISTS[id]}</b></button>`);
  const cards = card('today', `<i class="deck-date">${Number(today.slice(8))}</i>`) + card('planned', ICON.planned) + card('all', ICON.inbox) + card('urgent', ICON.alarm) + card('done', ICON.check);
  const area = (a, i) => {
    if (hide[`area:${a.id}`]) return '';
    const projects = visible(state.projects.filter(p => p.area === a.id)), shut = closed[`area:${a.id}`];
    const [icon, name] = badge(a.title, TINTS[i % TINTS.length], ICON.area);
    return `<li><div class="area-head"><button type="button" class="place" data-act="open" data-list="${esc(a.id)}">${icon}<b>${esc(name)}</b>${count(projects.reduce((n, p) => n + openIn(p.id), openIn(a.id)))}</button>
      ${projects.length ? `<button type="button" class="chevron" data-act="fold" data-key="area:${esc(a.id)}" aria-expanded="${!shut}" aria-label="${shut ? 'Déplier' : 'Replier'} ${esc(a.title)}">${ICON.down}</button>` : `<span class="chevron">${ICON.next}</span>`}</div>
      ${shut || !projects.length ? '' : `<ul class="projects">${projects.map(projectRow).join('')}</ul>`}</li>`;
  };
  const loose = visible(state.projects.filter(p => !p.area));
  const inbox = hide['list:inbox'] ? '' : `<li><div class="area-head"><button type="button" class="place" data-act="open" data-list="inbox"><span class="badge" style="--c:#3b82f6">${ICON.inbox}</span><b>${LISTS.inbox}</b>${count(openIn('inbox'))}</button><span class="chevron">${ICON.next}</span></div></li>`;
  const lists = inbox + state.areas.map(area).join('') + (loose.length ? `<li><ul class="projects loose">${loose.map(projectRow).join('')}</ul></li>` : '');
  return `${head('', 'Tâches', round('display', "Choisir ce qui s'affiche", 'eye'))}
    ${cards ? `<div class="decks">${cards}</div>` : ''}
    <div class="strip-head"><h2>Mes listes</h2><button type="button" class="link" data-act="new-list">Nouvelle liste</button></div>
    ${lists ? `<ul class="lists">${lists}</ul>` : ''}`;
}

function viewList() {
  const { state, today, list: id } = app;
  const smart = LISTS[id], project = state.projects.find(p => p.id === id);
  const isArea = !smart && !project, parent = project?.area ? state.areas.find(a => a.id === project.area) : null;
  const tasks = L.tasksIn(state, id, today);
  const projects = isArea ? visible(state.projects.filter(p => p.area === id)) : [];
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
  const icon = smart ? `<span class="s-icon s-${id}">${ICON[id]}</span>` : isArea ? `<span class="s-icon s-area">${ICON.area}</span>` : ring(project, true);
  const empty = { done: 'Rien de terminé pour le moment.', planned: 'Aucune tâche datée.' }[id];

  return `<div class="bar-top"><button type="button" class="round" data-act="${parent ? 'open' : 'close-list'}"${parent ? ` data-list="${esc(parent.id)}"` : ''} aria-label="Retour à ${esc(parent?.title ?? 'Tâches')}">${ICON.prev}</button>
      ${smart ? '' : round('edit-place', isArea ? 'Options du domaine' : 'Options du projet', 'more')}</div>
    <h1 class="list-title">${icon}<span>${esc(smart ?? L.homeLabel(state, id))}</span></h1>
    ${projects.length ? `<ul class="projects">${projects.map(projectRow).join('')}</ul>` : ''}
    ${body || (empty ? `<p class="empty">${empty}</p>` : '')}
    ${id === 'done' || id === 'planned' ? '' : `<form class="quick"><span></span><input id="quick" name="quick" placeholder="Nouvelle tâche" aria-label="Nouvelle tâche" maxlength="200" autocomplete="off" enterkeyhint="done"></form>`}
    ${isArea ? `<button type="button" class="link new-list" data-act="new-project" data-area="${esc(id)}">${ICON.plus}Nouveau projet</button>` : ''}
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

  return `<div class="narrow"><div class="bar-top"><button type="button" class="round" data-act="tab" data-tab="settings" aria-label="Retour aux réglages">${ICON.prev}</button>${round('add', 'Nouvelle routine', 'plus')}</div>
    ${head(active.length ? plural(active.length, 'routine') : 'Aucune routine', 'Routines')}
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
    </div></div>`;
}
