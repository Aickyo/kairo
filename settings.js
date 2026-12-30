// L'onglet Réglages : tout ce qui se règle, au même endroit.
import { weather, describe } from './weather.js';
import { linked as pushLinked, problem as pushProblem, inbox } from './push.js';
import * as L from './logic.js';
import { app, $, esc, ICON, LISTS, VERSION } from './store.js';
import * as agenda from './agenda.js';
import { head, toggle } from './parts.js';
import { hasKey } from './train.js';
import { SPOTS, spotAt } from './trip.js';

const group = (title, html, hint = '') => `<section class="set"><h2>${title}</h2><div class="set-box">${html}</div>${hint ? `<p class="hint">${hint}</p>` : ''}</section>`;
const link = (act, label, value = '') => `<button type="button" class="set-row" data-act="${act}"><span>${label}</span><em>${value}</em>${ICON.next}</button>`;
export const show = (key, label) => toggle(label, !app.state.hide[key], `data-act="hide" data-key="${esc(key)}"`);
export const stepper = (key, label, value, by) => `<div class="set-row"><span>${label}</span><button type="button" class="round" data-act="step" data-key="${key}" data-by="-${by}" aria-label="Diminuer">${ICON.minus}</button>
  <b class="step-value">${value}</b><button type="button" class="round" data-act="step" data-key="${key}" data-by="${by}" aria-label="Augmenter">${ICON.plus}</button></div>`;

export const displayToggles = () => {
  const { areas } = app.state;
  return { lists: Object.entries(LISTS).map(([id, label]) => show(`list:${id}`, label)).join(''), areas: areas.map(a => show(`area:${a.id}`, esc(a.title))).join(''),
    details: show('counts', 'Nombre de tâches sur les cartes') + show('details', 'Dates, projets et notes sous les tâches') + show('done-projects', 'Projets terminés') };
};

export const syncBar = () => {
  const { part } = agenda.progress();
  return `<span class="sync" role="progressbar" aria-label="Lecture de l'agenda" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(part * 100)}"><i style="transform: scaleX(${part.toFixed(3)})"></i></span>`;
};
export function agendaStatus() {
  if (agenda.status.asking) return `<span class="sync-step">${agenda.progress().label}</span>${syncBar()}`;
  const { syncedAt, error } = agenda.status;
  if (error) return `<span class="warn">${esc(error)}</span>`;
  if (!syncedAt) return 'Tes événements Proton, en lecture seule.';
  const when = syncedAt.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  return Date.now() - syncedAt > 86400000 ? `<span class="warn">Dernière lecture le ${when}. La tâche « Agenda » semble arrêtée : relance-la dans l'onglet Actions de GitHub.</span>` : `Dernière lecture le ${when}.`;
}

/* ---------- Version ---------- */

// Le numéro est celui du message « version X » sur GitHub, quel qu'il soit : on y cherche la publication dont l'empreinte
// (le nom de la copie, dans sw.js) est celle du Kairo installé. Le résultat est gardé, pour l'afficher sans réseau.
const KEPT = 'kairo:version';
let known = {}, online = '', checked = 0, asking = false; // known : { print, number } ; online : une version plus récente que celle-ci
try { known = JSON.parse(localStorage.getItem(KEPT)) ?? {}; } catch { /* rien de gardé */ }
const PRINT = /kairo-[0-9a-f]{10}/;
const mine = 'caches' in window ? caches.keys().then(keys => keys.find(k => PRINT.test(k)) ?? '', () => '') : Promise.resolve('');
let installed = known.print ?? '';
mine.then(print => { installed = print; });
export const version = () => (known.number && known.print === installed ? known.number : VERSION);
const versionNote = () => (!checked ? '' : online ? `La version ${online} est sur GitHub. Elle s'installera toute seule : ferme et rouvre Kairo dans quelques minutes.` : 'À jour : c\'est la dernière version sur GitHub.');
// Les rappels à venir, tels qu'ils partiront.
const sky = day => {
  const d = weather(app.state.place)?.daily, i = d?.time.indexOf(day) ?? -1;
  if (i < 0) return '';
  const rain = d.precipitation_probability_max?.[i] ?? 0;
  const [icon, words] = describe(d.weather_code[i]), wet = ['rain', 'storm', 'snow'].includes(icon);
  return `${words}${rain >= 30 ? (wet ? ` à ${rain} %` : `, pluie à ${rain} %`) : ''}, ${Math.round(d.temperature_2m_min[i])}° à ${Math.round(d.temperature_2m_max[i])}°`;
};
export const upcoming = () => L.reminders(app.state, app.today, Date.now(), agenda.eventsOn, 14, 250, sky);
const badge = () => show('badge', "Pastille sur l'icône");
function notifications(notif, hint) {
  const { state } = app;
  if (!pushLinked()) return group('Quand Kairo est fermé', link('push', 'Activer les notifications'), 'Routines, tâches, rendez-vous, anniversaires : ton téléphone te prévient à l\'heure.')
    + group('Autres moyens', link('ics', 'Ajouter mes rappels au Calendrier') + (notif === 'default' ? link('notify', 'Activer la pastille') : '') + badge(), `La pastille compte ce qu'il te reste à faire aujourd'hui. ${hint}`);
  const [next] = upcoming(), when = next && `${next.at < Date.now() + 86400000 && L.dayKey(new Date(next.at)) === app.today ? '' : `${L.dayLabel(L.dayKey(new Date(next.at)), app.today)}, `}${next.time}`;
  return (pushProblem() ? '<p class="hint warn push-warn" role="alert">Les derniers rappels ne sont pas partis. Touche « Liaison » pour savoir pourquoi.</p>' : '')
    + group('Mes notifications', link('push-in', 'À traiter', inbox().length || 'Aucune') + link('push-next', 'À venir', when || 'Aucune'))
    + group('Me prévenir pour', show('push:routines', 'Routines') + show('push:tasks', 'Tâches avec une heure') + show('push:events', 'Rendez-vous') + (state.hide['push:events'] ? '' : stepper('pushBefore', 'Délai', state.pushBefore ? `${state.pushBefore} min avant` : "À l'heure", 5)) + show('push:birthdays', 'Anniversaires, à 9 h') + show('push:water', 'Boire, si je suis en retard') + show('push:morning', 'Résumé du matin') + (state.hide['push:morning'] ? '' : stepper('morningAt', 'Heure du matin', L.morningTime(state, app.today).replace(':', ' h '), 15)) + (state.hide.evening ? '' : show('push:evening', `Bilan du soir, à ${state.eveningAt} h`)))
    + group('Icône de Kairo', badge(), 'Elle compte tes tâches du jour et les notifications reçues, et baisse quand tu les coches ou les effaces.')
    + group('Cloudflare', link('push', 'Liaison', 'Reliée'), 'Ouvre Kairo après un changement dans Proton, et au moins une fois toutes les deux semaines.');
}
async function checkVersion() {
  const repo = agenda.repo();
  if (!repo || asking || Date.now() - checked < 5 * 60000) return;
  asking = true;
  const get = async url => { const r = await fetch(url, { signal: AbortSignal.timeout?.(12000) }); if (!r.ok) throw new Error(r.status); return r; };
  try {
    const print = await mine, commits = await (await get(`https://api.github.com/repos/${repo}/commits?per_page=30`)).json();
    const named = i => commits.slice(i).map(x => /^v(?:ersion)?\s*(\d+(?:\.\d+)*)/i.exec(x.commit.message)?.[1]).find(Boolean) ?? '';
    // La plus récente d'abord ; on ne remonte que si celle-ci n'est pas encore installée.
    for (let i = 0; i < Math.min(commits.length, 6); i++) {
      const theirs = PRINT.exec(await (await get(`https://raw.githubusercontent.com/${repo}/${commits[i].sha}/sw.js`)).text())?.[0];
      online = i || theirs !== print ? named(0) : '';
      if (theirs !== print) continue;
      if (named(i)) { known = { print, number: named(i) }; localStorage.setItem(KEPT, JSON.stringify(known)); }
      break;
    }
    checked = Date.now();
  } catch { /* hors ligne : on réessaiera */ } finally { asking = false; }
  if ($('#version-note')) { $('#version-note').textContent = versionNote(); $('[data-act=news] em').textContent = version(); }
}

// Une ligne par routine ; deux du même nom se distinguent par leurs heures.
const routineSwitches = () => {
  const list = app.state.routines.filter(r => !r.end), hours = r => L.currentVersion(r).slots.map(s => s.time).filter(Boolean).join(', ');
  return list.map(r => toggle(esc(r.title) + (list.some(x => x !== r && x.title === r.title) && hours(r) ? `, ${hours(r)}` : ''), !L.isOff(r), `data-act="routine-off" data-id="${esc(r.id)}"`)).join('');
};
export function viewSettings() {
  const { state } = app, calendars = agenda.list();
  const notif = !('Notification' in window) ? 'none' : Notification.permission;
  const notifHint = { granted: "Les notifications fonctionnent tant que l'app est ouverte.", denied: 'Notifications refusées : à rétablir dans les réglages du téléphone.',
    none: "Sur iPhone, ajoute d'abord Kairo à l'écran d'accueil pour les notifications." }[notif] ?? '';
  const pages = {
    general: ['Général', () => group('Profil', `<label class="set-row"><span>Prénom</span><input id="set-name" value="${esc(state.name)}" placeholder="Ton prénom" maxlength="40" autocomplete="given-name"></label>`)
      + group('Données', link('backup', 'Enregistrer une copie', state.backup.last ? L.toDate(state.backup.last).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : 'Jamais') + link('restore', 'Restaurer une copie') + show('home:backup', 'Me le rappeler chaque mois') + '<input type="file" id="restore" accept=".json,application/json" hidden>', 'Tout reste sur cet appareil. Sur iPhone, choisis « Enregistrer dans Fichiers », puis iCloud Drive.')
      + `<section class="set"><h2>À propos</h2><div class="set-box">${link('news', 'Version', version())}</div><p class="hint" id="version-note">${versionNote()}</p></section>`],
    home: ['Accueil', () => group('Ce qui s\'affiche', show('home:weather', 'Météo') + show('home:water', "Suivi de l'eau") + show('home:rer', 'RER B à Villeparisis') + show('home:agenda', 'Agenda dans le bandeau') + show('home:routines', 'Routines') + show('home:tasks', 'Tâches du jour') + show('home:late', 'Proposer de trier les retards'))
      + group('Compte à rebours', link('counts', 'Mes comptes à rebours') + show('home:birthdays', 'Anniversaires de la semaine'), "Les anniversaires viennent de ton agenda Proton.")
      + group('Thèmes de fête', show('feasts', 'Changer de thème les jours de fête') + link('feasts', 'Prochaines fêtes'), "Noël, Nouvel An, Pâques, Halloween… L'accueil s'habille tout seul et te prévient des jours fériés.")
      + group('Fenêtre du soir', show('evening', "L'ouvrir chaque soir") + stepper('eveningAt', 'À partir de', `${state.eveningAt} h`, 1) + show('evening:sp500', 'Cours du S&P 500') + link('review-day', 'La voir maintenant'), 'Le bilan de ta journée, le S&P 500, puis la météo, les rendez-vous et les tâches de demain.')
      + group('Météo', link('city', 'Ville', esc(state.place?.name ?? 'À choisir')), 'Prévisions Open-Meteo. Seule la position arrondie de ta ville leur est envoyée.')
      + group('RER et trajets', link('train-key', 'Clé des horaires', hasKey() ? 'Ajoutée' : 'À ajouter') + Object.entries(SPOTS).map(([id, [label]]) => `<button type="button" class="set-row" data-act="trip-spot" data-key="${id}"><span>${label}</span><em>${esc(spotAt(id) || 'À ajouter')}</em>${ICON.next}</button>`).join(''), "Horaires en direct d'Île-de-France Mobilités. La maison et le travail servent à tes trajets.")],
    push: ['Notifs', () => notifications(notif, notifHint)],
    agenda: ['Agenda', () => group('Agendas Proton', calendars.map(c => `<button type="button" class="set-row" data-act="agenda"><u class="cal-dot" style="background:${c.color}"></u><span>${esc(c.name)}</span><em>${c.hidden ? 'Masqué' : ''}</em>${ICON.next}</button>`).join('') + link('agenda', calendars.length ? 'Noms, couleurs et synchronisation' : 'Ajouter un agenda') + (agenda.agendaKey() ? link('agenda-pass', "Actualiser à l'ouverture", !agenda.hasPass() ? 'À activer' : ['key', 'right'].includes(agenda.status.refused) ? 'Clé à revoir' : 'Actif') : ''), agendaStatus())],
    tasks: ['Tâches', () => group('Affichage', link('display', "Choisir ce qui s'affiche"))
      + group('Routines', link('routines', 'Mes routines', state.routines.filter(r => !r.end).length || '') + routineSwitches(), "Une routine désactivée disparaît de tes journées et ne sonne plus. Ton historique et ta série sont gardés.")],
    health: ['Santé', () => group('Suivi et objectifs', show('health:steps', 'Pas') + show('health:weights', 'Poids') + show('health:water', 'Eau') + show('health:walks', 'Distance') + show('health:nights', 'Sommeil') + stepper('stepGoal', 'Objectif de pas', state.stepGoal.toLocaleString('fr-FR'), 500) + stepper('sleepGoal', 'Objectif de sommeil', L.duration(state.sleepGoal), 15) + stepper('walkGoal', 'Objectif de distance', state.walkGoal ? `${state.walkGoal} km` : 'Aucun', 1) + link('steps-guide', "Raccourci de l'iPhone"), "Tes pas et ta distance viennent de l'app Santé, par un raccourci à préparer une fois. Ton poids et ton sommeil se notent dans Kairo. L'eau est la même que sur l'accueil.")
      + group('Eau', stepper('waterGoal', 'Objectif par jour', L.liters(state.waterGoal), 250) + stepper('waterGlass', "Taille d'un verre", `${state.waterGlass} ml`, 50))],
  };
  const now = pages[app.setTab] ? app.setTab : 'general';
  if (now === 'general') checkVersion();
  return `<div class="narrow">${head('', 'Réglages')}
    <div class="set-tabs" role="group" aria-label="Parties des réglages">${Object.entries(pages).map(([id, [label]]) => `<button type="button" data-act="set-tab" data-key="${id}" aria-pressed="${id === now}">${label}</button>`).join('')}</div>
    ${pages[now][1]()}</div>`;
}
