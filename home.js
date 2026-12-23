// Accueil : la carte du jour, météo et eau, puis agenda, routines et tâches, chacun dans son bloc.
import * as L from './logic.js';
import { app, esc, ICON } from './store.js';
import * as agenda from './agenda.js';
import { weather, weatherIcon, describe } from './weather.js';
import { row, eventRow, head, fold } from './parts.js';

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

  const open = all.filter(o => o !== next && !o.done && !o.skipped), closed = all.filter(o => o.done || o.skipped);
  const line = o => row(o, { aside: o.skipped ? 'Passée' : o.lateFrom && !o.done ? '<em>En retard</em>' : o.time });
  const block = (key, title, count, html) => {
    if (!html) return '';
    const shut = state.closed[`home:${key}`];
    return `<section class="card block"><button type="button" class="block-head" data-act="fold" data-key="home:${key}" aria-expanded="${!shut}"><h2>${title}</h2><span>${count}</span>${ICON.down}</button>
      ${shut ? '' : `<ul class="list">${html}</ul>`}</section>`;
  };
  const events = state.hide['home:agenda'] ? [] : agenda.eventsOn(today);
  const of = kind => open.filter(o => o.kind === kind);
  const tiles = [state.hide['home:weather'] ? '' : weatherTile(), state.hide['home:water'] ? '' : waterTile()].filter(Boolean);

  return `<div class="narrow">${head(date, `${hello}${state.name ? ` ${esc(state.name)}` : ''}`)}
      <section class="hero" aria-label="Journée : ${done} sur ${total}"><strong class="score">${done}<span>/${total}</span></strong>${step}</section>
      ${notice(now, total)}
      ${tiles.length ? `<div class="tiles n${tiles.length}">${tiles.join('')}</div>` : ''}
      ${block('agenda', 'Agenda', events.length, events.map(e => eventRow(e, today, !e.allDay && e.last === today && (e.end || e.time) < time && !(e.end === '00:00' && e.time > e.end))).join(''))}
      ${block('routines', 'Routines', of('routine').length, of('routine').map(line).join(''))}
      ${block('tasks', 'Tâches', of('task').length, of('task').map(line).join(''))}
      ${closed.length ? fold('fait', 'Terminé', closed.length, closed.map(line).join('')) : ''}</div>`;
}

function weatherTile() {
  const { place } = app.state, data = weather(place);
  if (!place) return `<button type="button" class="tile" data-act="city"><span class="tile-top"><span>Météo</span>${ICON.pin}</span><b class="tile-text">Choisir ma ville</b></button>`;
  if (!data) return `<button type="button" class="tile" data-act="city"><span class="tile-top"><span>${esc(place.name)}</span></span><b class="tile-text">Météo indisponible pour l'instant</b></button>`;
  const { current: c, daily: d } = data;
  return `<button type="button" class="tile" data-act="weather"><span class="tile-top"><span>${esc(place.name)}</span>${weatherIcon(c.weather_code, c.is_day)}</span>
    <strong>${Math.round(c.temperature_2m)}°</strong><small>${describe(c.weather_code, c.is_day)[1]} · ${Math.round(d.temperature_2m_min[0])}° / ${Math.round(d.temperature_2m_max[0])}°</small></button>`;
}

function waterTile() {
  const { state, today } = app, ml = state.water[today] ?? 0, part = Math.min(100, Math.round(ml / state.waterGoal * 100));
  return `<div class="tile water${part >= 100 ? ' full' : ''}" data-fill="water" style="--p:${part}%"><button type="button" class="tile-main" data-act="water" aria-label="Eau : ${L.liters(ml)} sur ${L.liters(state.waterGoal)}. Ouvrir le détail">
      <span class="tile-top"><span>Eau</span></span><strong>${L.liters(ml)}</strong><small>${part >= 100 ? 'Objectif atteint' : `sur ${L.liters(state.waterGoal)}`}</small></button>
    <button type="button" class="round white" data-act="drink" data-ml="${state.waterGlass}" aria-label="Ajouter un verre de ${state.waterGlass} ml">${ICON.plus}</button></div>`;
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
