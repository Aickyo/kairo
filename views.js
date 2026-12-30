// Calendrier et Routines, en HTML. Aucune modification de l'état ici.
import * as L from './logic.js';
import { app, esc, plural, ICON } from './store.js';
import * as agenda from './agenda.js';
import { monthWeeks } from './ics.js';
import { head, round, barTop } from './parts.js';
import { syncBar } from './settings.js';

/* ---------- Calendrier : uniquement les agendas externes ---------- */

let lanes = 3; // lignes d'événements par semaine, selon la hauteur de l'écran
// Après l'affichage, on mesure : vrai s'il faut redessiner avec plus ou moins de lignes.
export function fitCalendar() {
  const week = document.querySelector('.cal-week');
  if (!week) return false;
  const fit = Math.max(1, Math.min(9, Math.floor((week.clientHeight - 51) / (matchMedia('(min-width: 900px)').matches ? 24 : 20))));
  if (fit === lanes) return false;
  lanes = fit;
  return true;
}

export function viewCalendar() {
  const { today, month } = app;
  const calendars = agenda.list();
  const title = L.toDate(`${month}-01`).toLocaleDateString('fr-FR', { month: 'long' });
  const year = month.slice(0, 4), syncing = agenda.status.asking && month === today.slice(0, 7);
  const weeks = monthWeeks(month, agenda.eventsOn, lanes).map(({ days, bars, more }) => `<div class="cal-week" style="--lanes:${lanes}">
      ${days.map((day, i) => {
        const n = agenda.eventsOn(day).length;
        return `<button type="button" class="cal-day${day === today ? ' now' : ''}${day.slice(0, 7) !== month ? ' out' : ''}" style="grid-column:${i + 1}" data-act="day" data-day="${day}"
          aria-label="${L.toDate(day).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}${n ? `, ${plural(n, 'événement')}` : ''}"><span>${Number(day.slice(8))}</span></button>`;
      }).join('')}
      ${bars.map(b => `<i class="cal-bar${b.e.last < today ? ' past' : ''}${b.before ? ' before' : ''}${b.after ? ' after' : ''}" style="--c:${b.e.color};grid-area:${b.lane + 2} / ${b.start + 1} / auto / span ${b.span}">${esc(b.e.title)}</i>`).join('')}
      ${days.map((day, i) => (more[day] ? `<i class="cal-more" style="grid-area:${lanes + 2} / ${i + 1}">+${more[day]}</i>` : '')).join('')}</div>`).join('');

  return `<div class="cal">
    <header class="cal-head">${calendars.length ? round('calendars', 'Choisir les agendas affichés', 'filter') : ''}<h1>${title}<small${syncing ? ' class="sync-step"' : ''}>${syncing ? agenda.progress().label : year}</small></h1><div class="head-actions">
      ${agenda.agendaKey() && month === today.slice(0, 7) ? `<button type="button" class="round${agenda.status.asking ? ' turning' : ''}" data-act="agenda-now" aria-label="${agenda.status.asking ? 'Lecture en cours' : "Actualiser l'agenda"}"${agenda.status.asking ? ' disabled' : ''}>${ICON.sync}</button>` : ''}
      ${month === today.slice(0, 7) ? '' : `<button type="button" class="round" data-act="now" aria-label="Revenir à aujourd'hui"><b class="cal-now">${Number(today.slice(8))}</b></button>`}
      ${round('month', 'Mois précédent', 'prev', ' data-step="-1"')}${round('month', 'Mois suivant', 'next', ' data-step="1"')}</div>${syncing ? syncBar() : ''}</header>
    ${agenda.status.error ? `<p class="warn cal-note">${esc(agenda.status.error)}</p>` : ''}
    <div class="cal-names" aria-hidden="true">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => `<span${month === today.slice(0, 7) && (L.weekday(today) + 6) % 7 === i ? ' class="now"' : ''}>${d}</span>`).join('')}</div>
    <div class="cal-grid">${weeks}</div>
    ${calendars.length ? '' : `<button type="button" class="pill cal-add" data-act="agenda">Ajouter un agenda Proton<i>${ICON.plus}</i></button>`}</div>`;
}

/* ---------- Routines ---------- */

export function viewRoutines() {
  const { state, today } = app;
  const week = Array.from({ length: 7 }, (_, i) => L.addDays(today, i - 6));
  const stats = week.map(day => state.routines.map(r => L.routineDay(state, r, day)).filter(Boolean)
    .reduce((s, d) => ({ day, done: s.done + d.done, total: s.total + d.total }), { day, done: 0, total: 0 }));
  const total = stats.reduce((n, s) => n + s.total, 0), done = stats.reduce((n, s) => n + s.done, 0);
  const active = state.routines.filter(r => !r.end);

  return `<div class="narrow">${barTop({ data: 'data-act="tab" data-tab="settings"', label: 'Réglages' }, 'Routines', round('add', 'Nouvelle routine', 'plus'))}
    ${head(active.length ? plural(active.length, 'routine') : 'Aucune routine', 'Routines')}
    <div class="stack">
      ${total ? `<section class="card"><div class="week"><div><p>7 derniers jours</p><strong>${Math.round(done / total * 100)}<span>%</span></strong><small>${done} sur ${total} cochés</small></div>
        <div class="bars" role="img" aria-label="${stats.map(s => `${L.dayLabel(s.day, today)} ${s.done} sur ${s.total}`).join(', ')}">
        ${stats.map(s => `<div><i style="--p:${s.total ? Math.max(6, s.done / s.total * 100) : 6}%"></i><span>${L.DAYS[L.weekday(s.day)][0].toUpperCase()}</span></div>`).join('')}</div></div>
        ${L.weekReview(state, L.weekEnd(today)).total ? '<button type="button" class="quiet wide" data-act="review-week">Voir le bilan de la semaine</button>' : ''}</section>` : ''}
      ${active.length ? `<ul class="routines">${active.map(r => {
        const n = L.streak(state, r, today), off = L.isOff(r);
        const days = week.map(day => { const d = L.routineDay(state, r, day), all = d && d.done === d.total; return `<span class="${d ? all ? 'on' : '' : 'off'}${day === today ? ' now' : ''}"><i style="--p:${d ? Math.round(d.done / d.total * 100) : 0}%">${all ? ICON.check : ''}</i>${L.DAYS[L.weekday(day)][0].toUpperCase()}</span>`; }).join('');
        return `<li class="card${off ? ' off' : ''}" data-k="r-${esc(r.id)}"><button type="button" data-act="edit" data-kind="routine" data-id="${esc(r.id)}"><span class="routine-top"><span class="row-text"><b>${esc(r.title)}</b><small>${off ? 'Désactivée' : esc(L.scheduleLabel(L.currentVersion(r)))}</small></span>
          ${n > 1 ? `<span class="run"><b>${n}</b> jours de suite</span>` : ''}</span><span class="days7" aria-hidden="true">${days}</span></button></li>`;
      }).join('')}</ul>` : `<section class="card"><h2>Installe une habitude</h2><p class="empty">Une routine revient d'elle-même les jours choisis, à une ou plusieurs heures.</p>
        <button type="button" class="pill" data-act="add">Nouvelle routine<i>${ICON.plus}</i></button></section>`}
    </div></div>`;
}
