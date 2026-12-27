// Les comptes à rebours : une carte par événement attendu sur l'accueil, et la fenêtre pour les choisir.
import * as L from './logic.js';
import { app, esc, ICON } from './store.js';
import * as agenda from './agenda.js';

const list = () => L.countdowns(app.state, agenda.eventsOn, app.today);
const inDays = n => (n === 0 ? "Aujourd'hui" : n === 1 ? 'Demain' : `Dans ${n} jours`);

// Sur l'accueil : le nombre de jours en grand, puis ce que l'on attend.
export function countStrip() {
  const all = list();
  if (!all.length) return '';
  return `<section class="counts${all.length > 1 ? ' many' : ''}${all.length > 2 ? ' slide' : ''}" data-k="counts" aria-label="Compte à rebours">${all.map(c => `<button type="button" class="count ${c.kind}${c.n ? '' : ' now'}" data-k="c-${esc(c.id)}" data-act="counts" aria-label="${esc(c.title)}${c.kind === 'birthday' ? ', anniversaire' : ''} : ${inDays(c.n).toLowerCase()}">
    ${c.n ? `<strong>${c.n}<small>${c.n > 1 ? 'jours' : 'jour'}</small></strong>` : `<i>${c.kind === 'birthday' ? ICON.gift : ICON.star}</i>`}
    <span><b>${esc(c.title)}</b><small>${c.n ? (c.kind === 'birthday' ? 'Anniversaire' : L.dayLabel(c.day, app.today)) : "C'est aujourd'hui"}</small></span></button>`).join('')}</section>`;
}

export function countView(sheetHead) {
  const own = list().filter(c => c.kind === 'count'), ideas = L.countable(app.state, agenda.eventsOn, app.today), party = L.nextBirthdays(agenda.eventsOn, app.today, 364).slice(0, 4);
  const block = (label, html) => (html ? `<div class="field"><span class="label">${label}</span><div class="set-box">${html}</div></div>` : '');
  return `<div class="sheet-body">${sheetHead('Compte à rebours')}
    ${block('Sur l\'accueil', own.map(c => `<div class="set-row"><span>${esc(c.title)}<small>${inDays(c.n)}${c.n > 1 ? ` · ${L.dayLabel(c.day, app.today)}` : ''}</small></span><button type="button" class="round" data-act="count-drop" data-id="${esc(c.id)}" aria-label="Retirer ${esc(c.title)}">${ICON.close}</button></div>`).join(''))}
    ${block('Dans ton agenda', ideas.map(e => `<button type="button" class="set-row" data-act="count-pick" data-title="${esc(e.title)}" data-day="${e.day}"><u class="cal-dot" style="background:${esc(e.color)}"></u><span>${esc(e.title)}<small>${inDays(e.n)}</small></span>${ICON.plus}</button>`).join(''))}
    <form id="count" class="field" autocomplete="off"><span class="label">Autre chose</span><input name="title" placeholder="Vacances, concert…" aria-label="Ce que tu attends" maxlength="80" enterkeyhint="done" required>
      <div class="count-when"><input type="date" name="date" aria-label="Date" min="${app.today}" required><button class="quiet white">Ajouter</button></div></form>
    ${block('Prochains anniversaires', party.map(b => `<div class="set-row"><span>${esc(b.title)}</span><em>${b.n < 2 ? inDays(b.n) : L.dayLabel(b.day, app.today)}</em></div>`).join(''))}
    <p class="hint">${party.length ? "Les anniversaires viennent de ton agenda. Ils s'affichent sur l'accueil une semaine avant." : "Aucun anniversaire trouvé dans ton agenda. Kairo les reconnaît au mot « anniversaire » dans le titre ou dans le nom de l'agenda."}</p></div>`;
}
