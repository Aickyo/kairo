// Morceaux d'interface partagés par les écrans et les feuilles.
import * as L from './logic.js';
import { app, esc, ICON } from './store.js';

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

export function row(o, { sub = '', aside = o.time } = {}) {
  const swipe = swipeOf(o), plainRow = app.state.hide.details;
  return `<li class="row${o.done || o.skipped ? ' done' : ''}"${swipe ? ` data-swipe="${swipe[0]}" data-id="${esc(o.id)}" data-key="${esc(o.key)}"` : ''}>
    ${swipe ? `<span class="swipe" aria-hidden="true">${swipe[1]}</span>` : ''}
    <div class="row-in">${checkbox(o, app.today)}
    <button type="button" class="row-body" data-act="edit" data-kind="${o.kind}" data-id="${esc(o.id)}">
      <span class="row-text"><b>${o.urgent ? '<i class="bang" aria-label="Urgent">!</i>' : ''}<span class="t">${esc(o.title)}</span>${o.note && o.kind === 'task' && !plainRow ? `<span class="has-note" aria-label="Avec description">${ICON.note}</span>` : ''}${o.checks?.length && !plainRow ? `<span class="has-note">${ICON.steps}<small>${o.checks.filter(c => c.done).length}/${o.checks.length}</small></span>` : ''}</b>${sub && !plainRow ? `<small>${sub}</small>` : ''}</span>
      ${aside ? `<time>${aside}</time>` : ''}
    </button></div></li>`;
}

export function eventRow(e, day, over = false) {
  const long = e.last > e.first;
  const when = long && e.last > day ? `Jusqu'au ${L.dayLabel(e.last, app.today).toLowerCase()}` : e.allDay ? 'Journée' : e.end ? `${e.time} – ${e.end}` : e.time;
  return `<li class="row event${over ? ' over' : ''}"><div class="row-in"><i class="bar" style="background:${e.color}"></i><div class="row-body"><span class="row-text"><b>${esc(e.title)}</b>
    <small>${when}${e.place ? ` · ${esc(e.place)}` : ''}</small></span></div></div></li>`;
}

export const head = (kicker, title, action = '') => `<header class="head"><div>${kicker ? `<p>${kicker}</p>` : ''}<h1>${title}</h1></div>${action}</header>`;
export const round = (act, label, icon, data = '') => `<button type="button" class="round" data-act="${act}" aria-label="${label}"${data}>${ICON[icon]}</button>`;
export const fold = (keep, label, count, html) => `<details data-keep="${keep}"><summary>${label} <span>${count}</span></summary><ul>${html}</ul></details>`;
export const toggle = (label, on, data) => `<button type="button" class="switch" role="switch" aria-checked="${on}" ${data}><span>${label}</span><i></i></button>`;
