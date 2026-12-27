// Trier les tâches en retard : une seule à la fois, en grand, avec un choix à toucher.
import * as L from './logic.js';
import { app, esc, ICON, commit, snapshot, undoTo } from './store.js';

let log = [], passed = new Set(), later = false; // log : ce qui a été décidé { what, before }
export const startTri = () => { log = []; passed = new Set(); later = false; };
const queue = () => L.lateTasks(app.state, app.today).filter(t => !passed.has(t.id));
// Sur l'accueil et en haut de la liste du jour, à partir de deux tâches.
export const triable = () => (app.state.hide['home:late'] ? 0 : (n => (n > 1 ? n : 0))(L.lateTasks(app.state, app.today).length));

const WORDS = { today: ["pour aujourd'hui", "pour aujourd'hui"], tomorrow: ['pour demain', 'pour demain'], later: ['pour plus tard', 'pour plus tard'], done: ['terminée', 'terminées'], drop: ['supprimée', 'supprimées'], pass: ['laissée en retard', 'laissées en retard'] };
const choice = (what, label, icon, more = '') => `<button type="button" class="tri-pick ${more}" data-act="tri" data-what="${what}">${ICON[icon]}<b>${label}</b></button>`;
export function triView(sheetHead) {
  const list = queue(), t = list[0], back = log.length ? `<button type="button" class="quiet" data-act="tri-undo">${ICON.undo}Annuler le dernier</button>` : '';
  if (!t) {
    const n = {};
    for (const { what } of log) n[what] = (n[what] ?? 0) + 1;
    return `<div class="sheet-body" id="tri">${sheetHead("C'est trié")}
      <ul class="tri-sum">${Object.keys(WORDS).filter(k => n[k]).map(k => `<li><strong>${n[k]}</strong>${WORDS[k][n[k] > 1 ? 1 : 0]}</li>`).join('')}</ul>
      <button type="button" class="pill full" data-act="close">Terminé<i>${ICON.check}</i></button>${back ? `<div class="tri-foot">${back}</div>` : ''}</div>`;
  }
  const ago = L.daysSince(t.date, app.today), home = L.homeLabel(app.state, t.home), total = log.length + list.length, steps = t.checks?.length ? `${t.checks.filter(c => c.done).length} étape${t.checks.length > 1 ? 's' : ''} sur ${t.checks.length}` : '';
  const spots = L.laterDays(app.today);
  return `<div class="sheet-body" id="tri">${sheetHead('En retard')}
    <div class="tri-bar" role="progressbar" aria-label="Tâche ${log.length + 1} sur ${total}" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${log.length}"><i style="--p:${Math.round(log.length / total * 100)}%"></i></div>
    <article class="tri-card" data-k="tri-${esc(t.id)}"><small>${ago > 1 ? `Il y a ${ago} jours` : 'Hier'}${home ? ` · ${esc(home)}` : ''}</small><h3>${esc(t.title)}</h3>${t.note ? `<p>${esc(t.note.slice(0, 160))}</p>` : ''}${steps ? `<p>${steps}</p>` : ''}</article>
    ${later ? `<div class="tri-grid">${spots.map(s => `<button type="button" class="tri-pick" data-act="tri" data-what="later" data-day="${s.day}"><b>${s.label}</b>${s.day ? `<small>${esc(L.dayLabel(s.day, app.today))}</small>` : '<small>Dans Toutes</small>'}</button>`).join('')}</div><div class="tri-foot"><button type="button" class="quiet" data-act="tri-later">${ICON.prev}Retour</button></div>`
      : `<div class="tri-grid">${choice('today', "Aujourd'hui", 'today', 'main')}${choice('tomorrow', 'Demain', 'next')}<button type="button" class="tri-pick" data-act="tri-later">${ICON.calendar}<b>Plus tard</b></button>${choice('done', "C'est fait", 'check')}</div>
    <div class="tri-foot">${back || '<span></span>'}<button type="button" class="quiet" data-act="tri" data-what="pass">Passer</button><button type="button" class="quiet danger" data-act="tri" data-what="drop" aria-label="Supprimer la tâche">${ICON.trash}</button></div>`}</div>`;
}
export const TRI_ACTIONS = {
  'tri-later': () => { later = !later; app.render(); },
  tri: el => {
    const [t] = queue(), { what, day } = el.dataset;
    if (!t) return;
    log.push({ what, before: snapshot(), id: t.id });
    later = false;
    if (what === 'pass') { passed.add(t.id); return app.render(); }
    if (what === 'drop') app.state.tasks = app.state.tasks.filter(x => x.id !== t.id);
    else if (what === 'done') L.toggle(app.state, 'task', t.id, t.id, app.today, new Date());
    else L.moveLate(t, what === 'today' ? app.today : what === 'tomorrow' ? L.addDays(app.today, 1) : day || null, app.today, L.nowTime(new Date()));
    commit();
  },
  'tri-undo': () => { const last = log.pop(); later = false; if (!last) return; if (last.what === 'pass') { passed.delete(last.id); return app.render(); } undoTo(last.before)(); },
};
