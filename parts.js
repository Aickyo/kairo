// Morceaux d'interface partagés par les écrans et les feuilles.
import * as L from './logic.js';
import { app, esc, ICON } from './store.js';

function checkbox(o, day) {
  return `<button type="button" class="check ${o.kind}${o.done ? ' on' : ''}${o.skipped ? ' skipped' : ''}" data-act="toggle" data-kind="${o.kind}" data-id="${esc(o.id)}" data-key="${esc(o.key)}" data-day="${day}"
    role="checkbox" aria-checked="${o.done}" aria-label="${esc(o.title)}${o.time ? `, ${o.time}` : ''}"><span>${ICON.check}</span></button>`;
}

// Glisser à gauche supprime ; à droite, reporte, ou rouvre une tâche terminée. Terminer se fait avec la case.
function swipes(o) {
  if (o.done) return ['reopen', 'delete'];
  return [!o.date || o.date <= app.today ? 'tomorrow' : 'today', 'delete'];
}

export function row(o, { sub = '', aside = o.time, style = '' } = {}) {
  const [right, left] = swipes(o), plainRow = app.state.hide.details;
  return `<li class="row${o.done || o.skipped ? ' done' : ''}"${style ? ` style="${style}"` : ''} data-k="t-${esc(o.id)}" data-id="${esc(o.id)}" data-right="${right}" data-left="${left}">
    <div class="row-in">${checkbox(o, app.today)}
    <button type="button" class="row-body" data-act="edit" data-kind="${o.kind}" data-id="${esc(o.id)}">
      <span class="row-text"><b>${o.urgent ? '<i class="bang" aria-label="Urgent">!</i>' : ''}<span class="t">${esc(o.title)}</span>${o.note && o.kind === 'task' && !plainRow ? `<span class="has-note" aria-label="Avec description">${ICON.note}</span>` : ''}${o.checks?.length && !plainRow ? `<span class="has-note">${ICON.steps}<small>${o.checks.filter(c => c.done).length}/${o.checks.length}</small></span>` : ''}${o.every && !plainRow ? `<span class="has-note" aria-label="Revient ${L.everyLabel(o.every)} après">${ICON.sync}</span>` : ''}</b>${sub && !plainRow ? `<small>${sub}</small>` : ''}</span>
      ${aside ? `<time>${aside}</time>` : ''}
    </button></div></li>`;
}

export function eventRow(e, day, over = false, extra = '') {
  const long = e.last > e.first;
  const when = long && e.last > day ? `Jusqu'au ${L.dayLabel(e.last, app.today).toLowerCase()}` : e.allDay ? 'Journée' : e.end ? `${e.time} – ${e.end}` : e.time;
  return `<li class="row event${over ? ' over' : ''}"><div class="row-in"><i class="bar" style="background:${e.color}"></i><div class="row-body"><span class="row-text"><b>${esc(e.title)}</b>
    <small>${when}${e.place ? ` · ${esc(e.place)}` : ''}</small></span>${extra}</div></div></li>`;
}

const anchor = (href, label) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
export const hasLink = text => L.splitLinks(text).some(p => p.href);
// Un texte dont les liens se touchent.
export const linked = text => L.splitLinks(text).map(p => (p.href ? anchor(p.href, esc(p.text)) : esc(p.text))).join('');
// Les liens d'un texte en cours de saisie, à toucher sous le champ.
export const linkChips = text => L.splitLinks(text).filter(p => p.href).map(p => anchor(p.href, `${ICON.link}<span>${esc(p.text.replace(/^https?:\/\/(www\.)?/i, ''))}</span>`)).join('');

export const head = (kicker, title, action = '') => `<header class="head"><div>${kicker ? `<p>${kicker}</p>` : ''}<h1>${title}</h1></div>${action}</header>`;
export const round = (act, label, icon, data = '') => `<button type="button" class="round" data-act="${act}" aria-label="${label}"${data}>${ICON[icon]}</button>`;
export const fold = (keep, label, count, html) => `<details data-keep="${keep}"><summary>${label} <span>${count}</span></summary><ul>${html}</ul></details>`;
export const toggle = (label, on, data) => `<button type="button" class="switch" role="switch" aria-checked="${on}" ${data}><span>${label}</span><i></i></button>`;
// Barre du haut d'une page intérieure : retour à gauche, titre au défilement, options à droite.
export const barTop = (back, title, action = '') => `<div class="bar-top"><button type="button" class="back" ${back.data} aria-label="Retour : ${back.label}">${ICON.prev}<span>${back.label}</span></button><b class="bar-title" aria-hidden="true">${title}</b>${action || '<i></i>'}</div>`;
