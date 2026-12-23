// Accueil : une suite de widgets (journée, eau, météo, agenda, routines), puis les tâches du jour.
import * as L from './logic.js';
import { app, esc, ICON } from './store.js';
import * as agenda from './agenda.js';
import { weather, weatherIcon, describe, nextHours } from './weather.js';
import { row, head, fold } from './parts.js';

export function viewToday() {
  const { state, today } = app, { hide } = state;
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

  return `<div class="narrow home">${head(date, `${hello}${state.name ? ` ${esc(state.name)}` : ''}`)}
      <section class="hero" aria-label="Journée : ${done} sur ${total}"><strong class="score">${done}<span>/${total}</span></strong>${step}</section>
      ${notice(now, total)}
      ${hide['home:water'] ? '' : waterWidget(time)}
      ${hide['home:weather'] ? '' : weatherWidget()}
      ${hide['home:agenda'] ? '' : agendaStrip(time)}
      ${hide['home:routines'] ? '' : routineStrip(all.filter(o => o.kind === 'routine'))}
      ${hide['home:tasks'] ? '' : taskList(all.filter(o => o.kind === 'task'))}</div>`;
}

const title = (label, act, data, link) => `<div class="strip-head"><h2>${label}</h2><button type="button" class="link" data-act="${act}"${data}>${link}</button></div>`;
const ml = n => `${n.toLocaleString('fr-FR')} ml`;

/* ---------- Eau ---------- */

function waterWidget(time) {
  const { state, today } = app, drunk = state.water[today] ?? 0, goal = state.waterGoal, glass = state.waterGlass;
  const part = Math.round(drunk / goal * 100), at = L.nextDrink(state, today, time);
  const advice = drunk >= goal ? 'Bravo, objectif atteint' : !at ? '' : at <= time ? "C'est l'heure d'un verre" : `Prochain verre vers ${at}`;
  const amounts = [Math.max(50, Math.round(glass * .6 / 50) * 50), glass, glass * 2];
  return `<section class="water" aria-label="Eau">
    <button type="button" class="cup" data-act="water" aria-label="Voir le détail de l'eau"><span class="cup-in"><i data-fill="water" style="--p:${Math.min(100, part)}%"></i></span>
      <svg viewBox="0 0 70 160" preserveAspectRatio="none" aria-hidden="true"><path d="M3 3 12 157H58L67 3"/></svg></button>
    <div class="water-text"><div class="water-top"><span>Aujourd'hui · ${part}&nbsp;%</span>${L.lastSip(state, today) ? `<button type="button" data-act="undrink" aria-label="Annuler le dernier ajout">${ICON.undo}</button>` : ''}</div>
      <strong>${ml(drunk)}</strong><b>${drunk >= goal ? `Objectif ${ml(goal)}` : `${ml(goal - drunk)} restants`}</b><small>${advice}</small></div>
    <div class="water-add">${amounts.map((n, i) => `<button type="button" class="${i === 1 ? 'main' : ''}" data-act="drink" data-ml="${n}" aria-label="Ajouter ${n} ml">+${n}</button>`).join('')}</div></section>`;
}

/* ---------- Météo ---------- */

function weatherWidget() {
  const { place } = app.state, data = weather(place);
  if (!data) return `<button type="button" class="sky sky-cloud empty-sky" data-act="city"><b>${place ? `Météo indisponible (${esc(place.name)})` : 'Ajouter la météo de ta ville'}</b>${ICON.pin}</button>`;
  const { current: c, daily: d } = data, [kind, label] = describe(c.weather_code, c.is_day);
  return `<button type="button" class="sky sky-${c.is_day ? kind : 'night'}" data-act="weather" aria-label="Météo, ${esc(place.name)} : ${Math.round(c.temperature_2m)} degrés, ${label}. Voir le détail">
    <span class="sky-now"><span><b>${esc(place.name)}</b><strong>${Math.round(c.temperature_2m)}°</strong></span>
      <span class="sky-side">${weatherIcon(c.weather_code, c.is_day)}<b>${label}</b><small>${Math.round(d.temperature_2m_min[0])}° / ${Math.round(d.temperature_2m_max[0])}°</small></span></span>
    <span class="sky-hours">${nextHours(data, 7).slice(1).map(h => `<span><small>${h.hour}</small>${weatherIcon(h.code, h.isDay)}<b>${h.temp}°</b></span>`).join('')}</span></button>`;
}

/* ---------- Agenda ---------- */

function agendaStrip(time) {
  const { today } = app;
  if (!agenda.list().length) return '';
  const card = e => {
    const start = e.first === today ? e.time : '', end = e.last === today && !(e.end === '00:00' && e.time > e.end) ? e.end : '';
    const over = !e.allDay && e.last === today && (end || (e.end ? '' : e.time) || '24') < time;
    const wait = start ? L.toMinutes(start) - L.toMinutes(time) : 0;
    const when = e.allDay ? (e.last > today ? `Jusqu'au ${L.toDate(e.last).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}` : 'Journée') : e.end ? `${e.time} – ${e.end}` : e.time;
    const tag = over ? 'Terminé' : e.allDay ? '' : wait > 0 ? (wait <= 90 ? `Dans ${wait} min` : '') : 'En cours';
    return { over, html: `<button type="button" class="ev${over ? ' over' : ''}" style="--c:${e.color}" data-act="day" data-day="${today}"><small>${when}</small><b>${esc(e.title)}</b><span>${tag || esc(e.place)}</span></button>` };
  };
  const cards = agenda.eventsOn(today).map(card).sort((a, b) => a.over - b.over);
  return `<section>${title('Agenda', 'tab', ' data-tab="calendar"', 'Calendrier')}${cards.length ? `<div class="strip" data-scroll="agenda">${cards.map(c => c.html).join('')}</div>` : "<p class=\"empty\">Rien à l'agenda aujourd'hui.</p>"}</section>`;
}

/* ---------- Routines : une pastille par horaire, on touche pour cocher ---------- */

function routineStrip(list) {
  if (!list.length) return '';
  const { today } = app, first = list.find(o => !o.done && !o.skipped);
  const tone = o => (!o.time ? 'day' : o.time < '11:00' ? 'morning' : o.time < '17:00' ? 'day' : 'evening');
  return `<section>${title(`Routines <span>${list.filter(o => o.done).length} sur ${list.filter(o => !o.skipped).length}</span>`, 'routines', '', 'Gérer')}
    <div class="strip bubbles" data-scroll="routines">${list.map(o => `<button type="button" class="bubble ${tone(o)}${o.done ? ' on' : ''}${o.skipped ? ' skipped' : ''}"${o === first ? ' data-first' : ''} role="checkbox" aria-checked="${o.done}"
      data-act="toggle" data-kind="routine" data-id="${esc(o.id)}" data-key="${esc(o.key)}" data-day="${today}" aria-label="${esc(o.title)}${o.time ? `, ${o.time}` : ''}${o.skipped ? ', passée' : ''}"><i>${o.done ? ICON.check : o.skipped ? 'Passée' : o.time || 'Libre'}</i><span>${esc(o.title)}</span></button>`).join('')}</div></section>`;
}

/* ---------- Tâches ---------- */

function taskList(list) {
  const line = o => row(o, { aside: o.lateFrom && !o.done ? '<em>En retard</em>' : o.time });
  const open = list.filter(o => !o.done), closed = list.filter(o => o.done);
  return `<section>${title('Tâches', 'tab', ' data-tab="tasks"', 'Tout voir')}<ul class="list">${open.map(line).join('')}</ul>
    <form class="quick"><span></span><input id="quick" name="quick" placeholder="Ajouter pour aujourd'hui" aria-label="Ajouter une tâche pour aujourd'hui" maxlength="200" autocomplete="off" enterkeyhint="done"></form>
    ${closed.length ? fold('fait', 'Terminées', closed.length, closed.map(line).join('')) : ''}</section>`;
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
