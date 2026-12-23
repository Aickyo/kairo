// Les feuilles qui montent du bas : ajout, domaines et projets, bilans, réglages.
import * as L from './logic.js';
import * as agenda from './agenda.js';
import { app, $, esc, plural, commit, toast, snapshot, undoTo, ICON, LISTS } from './store.js';
import { eventRow } from './views.js';

const sheet = $('#sheet');
let draft = null, place = null, live = null; // live : feuille à redessiner quand l'état change

function openSheet(html, redraw = null) {
  live = redraw;
  const scroll = sheet.open ? sheet.scrollTop : 0;
  const toastEl = $('#toast');
  document.body.append(toastEl);
  sheet.innerHTML = html;
  if (!sheet.open) sheet.showModal(); else sheet.append(toastEl);
  sheet.scrollTop = scroll;
}
export const closeSheet = () => sheet.close();
export const refreshSheet = () => { if (sheet.open && live) live(); };
sheet.addEventListener('close', () => { live = null; document.body.append($('#toast')); });
sheet.addEventListener('cancel', e => { if ($('#welcome')) e.preventDefault(); });
sheet.addEventListener('click', e => { if (e.target === sheet && !$('#welcome')) sheet.close(); });

const sheetHead = title => `<div class="sheet-head"><h2 id="sheet-title">${title}</h2><button type="button" class="round" data-act="close" aria-label="Fermer">${ICON.close}</button></div>`;
const press = (on, act, label, data = '') => `<button type="button" data-act="${act}" aria-pressed="${on}"${data}>${label}</button>`;
function problem(text, target) { toast(text); $(target)?.focus(); }

/* ---------- Ajouter, modifier ---------- */

const newSlot = (time = '') => ({ id: L.uid(), time });

export function openEditor(values = {}) {
  draft = { kind: null, id: null, repeat: false, title: '', note: '', date: app.today, time: '', urgent: false, home: '', days: [...L.EVERY_DAY], slots: [newSlot('08:00')], ...values };
  renderEditor();
  if (!draft.id) $('#f-title').focus();
}

// Le bouton + tient compte de l'endroit où l'on est.
export function addHere() {
  const { tab, list, today, state } = app;
  if (tab === 'routines') return openEditor({ repeat: true });
  if (tab !== 'tasks') return openEditor({ date: today });
  const home = state.areas.concat(state.projects).some(x => x.id === list) ? list : '';
  openEditor({ home, urgent: list === 'urgent', date: list === 'today' || list === 'planned' ? today : null });
}

export function editItem(kind, id) {
  if (kind === 'task') return openEditor({ ...app.state.tasks.find(t => t.id === id), kind });
  const r = app.state.routines.find(x => x.id === id);
  if (r.end) return toast('Cette routine est arrêtée.');
  const v = L.currentVersion(r);
  openEditor({ kind, id, repeat: true, title: r.title, note: r.note, days: [...v.days], slots: v.slots.map(s => ({ ...s })) });
}

function homeSelect(value) {
  const { areas, projects } = app.state;
  const option = (x, label) => `<option value="${esc(x.id)}"${x.id === value ? ' selected' : ''}>${esc(label)}</option>`;
  const loose = projects.filter(p => !p.area);
  return `<select data-field="home"><option value="">${LISTS.inbox}</option>
    ${areas.map(a => `<optgroup label="${esc(a.title)}">${option(a, a.title)}${projects.filter(p => p.area === a.id).map(p => option(p, `${a.title} › ${p.title}`)).join('')}</optgroup>`).join('')}
    ${loose.length ? `<optgroup label="Projets">${loose.map(p => option(p, p.title)).join('')}</optgroup>` : ''}</select>`;
}

const PRESETS = [['Tous les jours', L.EVERY_DAY], ['En semaine', [1, 2, 3, 4, 5]], ['Week-end', [6, 0]]];

function renderEditor() {
  const d = draft, { today } = app, tomorrow = L.addDays(today, 1);
  const same = days => days.length === d.days.length && days.every(x => d.days.includes(x));
  const once = `<div class="field"><span class="label">Quand</span>
      <div class="chips">${press(d.date === today, 'date-today', "Aujourd'hui")}${press(d.date === tomorrow, 'date-tomorrow', 'Demain')}${press(!d.date, 'date-none', 'Sans date')}</div>
      <div class="pair"><label><span>Date</span><input type="date" data-field="date" value="${d.date ?? ''}"></label>
        <label><span>Heure (facultatif)</span><input type="time" data-field="time" value="${d.time}"${d.date ? '' : ' disabled'}></label></div></div>
    <label class="field"><span class="label">Domaine ou projet</span>${homeSelect(d.home)}</label>
    <button type="button" class="switch" data-act="urgent" role="switch" aria-checked="${d.urgent}"><span class="c-icon c-urgent">${ICON.urgent}</span>Urgent<i></i></button>`;
  const repeat = `<div class="field"><span class="label">Jours</span>
      <div class="chips">${PRESETS.map(([label, days], i) => press(same(days), 'preset', label, ` data-i="${i}"`)).join('')}</div>
      <div class="weekpick">${L.EVERY_DAY.map(x => press(d.days.includes(x), 'pick-day', L.DAYS[x][0].toUpperCase(), ` data-d="${x}" aria-label="${L.DAYS[x]}"`)).join('')}</div></div>
    <div class="field"><span class="label">Horaires</span>
      ${d.slots.map((s, i) => `<div class="slot"><input type="time" data-slot="${i}" value="${s.time}" aria-label="Horaire ${i + 1}">
        ${d.slots.length > 1 ? `<button type="button" class="round" data-act="slot-del" data-i="${i}" aria-label="Retirer l'horaire ${i + 1}">${ICON.close}</button>` : '<span class="hint">Vide : dans la journée</span>'}</div>`).join('')}
      <button type="button" class="quiet wide" data-act="slot-add">${ICON.plus}Ajouter un horaire</button></div>`;
  const task = d.kind === 'task' ? app.state.tasks.find(t => t.id === d.id) : null;
  const canMove = task && !task.doneOn && (!task.date || task.date <= today);
  const routine = d.kind === 'routine' ? app.state.routines.find(r => r.id === d.id) : null;
  const canSkip = routine && L.routineDay(app.state, routine, today);

  openSheet(`<form method="dialog" id="editor">
    ${sheetHead(d.id ? 'Modifier' : 'Ajouter')}
    <div class="field tight"><input id="f-title" class="big" data-field="title" value="${esc(d.title)}" placeholder="Course à pied samedi 10h" aria-label="Titre" maxlength="200" autocomplete="off" enterkeyhint="done">
      <textarea data-field="note" rows="${Math.min(8, Math.max(2, d.note.split('\n').length))}" placeholder="Description" aria-label="Description" maxlength="5000">${esc(d.note)}</textarea></div>
    <div id="understood"></div>
    ${d.id ? '' : `<div class="segmented">${press(!d.repeat, 'once', 'Une fois')}${press(d.repeat, 'repeat', 'Se répète')}</div>`}
    ${d.repeat ? repeat : once}
    <button class="pill full">Enregistrer<i>${ICON.check}</i></button>
    ${d.id ? `<div class="chips">${canMove ? `<button type="button" data-act="move-one">Reporter à demain</button>` : ''}${canSkip ? `<button type="button" data-act="skip-one">Pas aujourd'hui</button>` : ''}
      <button type="button" data-act="ics-one">Alarme dans Calendrier</button><button type="button" class="danger" data-act="delete">Supprimer</button></div>` : ''}
  </form>`);
  renderUnderstood();
}

// Relit le titre au fil de la frappe et propose jour et heure.
function renderUnderstood() {
  const q = draft.id ? null : L.parseQuick(draft.title, app.today);
  $('#understood').innerHTML = q ? `<button type="button" class="understood" data-act="understood"><span class="spectrum">Compris</span><b>${esc(L.quickLabel(q, app.today))}</b><i>Appliquer</i></button>` : '';
}

function applyUnderstood() {
  const q = L.parseQuick(draft.title, app.today);
  if (!q) return;
  draft.title = q.title;
  if (q.urgent) draft.urgent = true;
  // Plusieurs horaires sans jour précisé (« matin, midi et soir ») : c'est une routine.
  if (q.days || (!q.date && q.times.length > 1)) {
    Object.assign(draft, { repeat: true, days: q.days ?? [...L.EVERY_DAY], slots: (q.times.length ? q.times : ['']).map(newSlot) });
  } else if (q.date || q.times.length) Object.assign(draft, { repeat: false, date: q.date ?? draft.date ?? app.today, time: q.times[0] ?? '' });
}

function saveDraft() {
  const d = draft, { state, today } = app;
  // Valider sans appuyer sur « Appliquer » : si on n'a touché à aucun réglage, on suit ce qui est écrit.
  if (!d.id && !d.touched) applyUnderstood();
  const title = d.title.trim(), note = d.note.trim();
  if (!title) return problem('Donne un titre pour enregistrer.', '#f-title');
  if (d.repeat && !d.days.length) return problem('Choisis au moins un jour.', '.weekpick button');
  if (d.repeat) {
    const slots = d.slots.filter((s, i, all) => all.findIndex(x => x.time === s.time) === i);
    const routine = state.routines.find(r => r.id === d.id);
    if (routine) {
      Object.assign(routine, { title, note });
      const v = L.currentVersion(routine);
      if (JSON.stringify([v.days, v.slots]) !== JSON.stringify([d.days, slots])) L.setSchedule(routine, d.days, slots, today);
    } else state.routines.push(L.createRoutine({ title, note, days: d.days, slots, start: today }));
  } else {
    const values = { title, note, date: d.date || null, time: d.date ? d.time : '', urgent: d.urgent, home: d.home };
    const task = state.tasks.find(t => t.id === d.id);
    if (task) Object.assign(task, values); else state.tasks.push({ id: L.uid(), doneOn: null, ...values });
  }
  sheet.close();
  commit();
  const where = L.homeLabel(state, d.home) || LISTS.inbox;
  if (!d.id) toast(d.repeat ? 'Routine ajoutée' : `Ajoutée : ${d.date ? L.dayLabel(d.date, today).toLowerCase() : where}`);
}

function removeDraft() {
  const { kind, id, title } = draft, { state, today } = app, before = snapshot();
  if (kind === 'task') state.tasks = state.tasks.filter(t => t.id !== id);
  else {
    // La routine s'arrête hier : l'historique reste dans le calendrier.
    const r = state.routines.find(x => x.id === id);
    if (r.start >= today) state.routines = state.routines.filter(x => x !== r); else r.end = L.addDays(today, -1);
  }
  sheet.close();
  commit();
  toast(`« ${title} » supprimé`, undoTo(before));
}

/* ---------- Reporter, passer ---------- */

export function tomorrow(id) {
  const before = snapshot(), task = app.state.tasks.find(t => t.id === id);
  task.date = L.addDays(app.today, 1);
  commit();
  toast(`« ${task.title} » reportée à demain`, undoTo(before));
}
export function skipKeys(id, keys) {
  const before = snapshot();
  for (const key of keys) L.skip(app.state, key, app.today);
  commit();
  toast(`« ${app.state.routines.find(r => r.id === id).title} » : pas aujourd'hui`, undoTo(before));
}

/* ---------- Domaines et projets ---------- */

function openPlace(values) {
  place = { id: null, title: '', type: 'area', area: '', ...values };
  const isArea = place.type === 'area', name = isArea ? 'domaine' : 'projet';
  openSheet(`<form method="dialog" id="place">${sheetHead(place.id ? `Modifier le ${name}` : place.choose ? 'Nouvelle liste' : `Nouveau ${name}`)}
    ${place.choose ? `<div class="segmented">${press(!isArea, 'place-type', 'Projet', ' data-type="project"')}${press(isArea, 'place-type', 'Domaine', ' data-type="area"')}</div>
      <p class="hint">${isArea ? 'Un domaine regroupe des projets : Achats & envies, Voyages & loisirs…' : 'Un projet contient des tâches : À acheter, Cadeaux…'}</p>` : ''}
    <input id="p-title" class="big" name="title" value="${esc(place.title)}" placeholder="${isArea ? 'Voyages & loisirs' : 'À acheter'}" aria-label="Nom" maxlength="200" autocomplete="off">
    ${isArea ? '' : `<label class="field"><span class="label">Domaine</span><select name="area"><option value="">Aucun</option>${app.state.areas.map(a => `<option value="${esc(a.id)}"${a.id === place.area ? ' selected' : ''}>${esc(a.title)}</option>`).join('')}</select></label>`}
    <button class="pill full">Enregistrer<i>${ICON.check}</i></button>
    ${place.id ? `<div class="chips">${isArea ? `<button type="button" data-act="new-project" data-area="${esc(place.id)}">Nouveau projet</button>` : ''}<button type="button" class="danger" data-act="delete-place">Supprimer le ${name}</button></div><p class="hint">Ses tâches ne sont pas perdues : elles passent dans la boîte de réception.</p>` : ''}</form>`);
  if (!place.id) $('#p-title').focus();
}
function savePlace(data) {
  const { state } = app, title = String(data.get('title')).trim(), isArea = place.type === 'area';
  if (!title) return problem('Donne un nom pour enregistrer.', '#p-title');
  const pool = isArea ? state.areas : state.projects;
  const values = isArea ? { title } : { title, area: String(data.get('area')) };
  const found = pool.find(x => x.id === place.id);
  if (found) Object.assign(found, values);
  else { const id = L.uid(); pool.push({ id, ...values }); app.list = id; }
  sheet.close();
  commit();
}

/* ---------- Bilans ---------- */

function openDayReview() {
  const { state, today } = app, next = L.addDays(today, 1);
  const left = L.occurrences(state, today, today).filter(o => !o.done && !o.skipped);
  const { done, total } = L.progress(state, today, today);
  const plan = L.occurrences(state, next, today), booked = agenda.eventsOn(next);
  const tasks = left.filter(o => o.kind === 'task');
  openSheet(`<form method="dialog" id="evening">${sheetHead('Bilan du soir')}
    <p class="lead"><strong>${done} sur ${total}.</strong> ${total && done === total ? 'Tout est fait, belle journée.' : `${plural(left.length, 'case')} encore ouverte${left.length > 1 ? 's' : ''}.`}</p>
    ${left.length ? `<div class="field"><span class="label">Ce qui reste</span><ul class="review-list">${left.map(o => `<li><span><b>${esc(o.title)}</b>${o.time ? `<small>${o.time}</small>` : ''}</span>
      <button type="button" class="quiet" data-act="${o.kind === 'task' ? 'rv-move' : 'rv-skip'}" data-id="${esc(o.id)}" data-key="${esc(o.key)}">${o.kind === 'task' ? 'Demain' : 'Passer'}</button>
      <button type="button" class="round white" data-act="toggle" data-kind="${o.kind}" data-id="${esc(o.id)}" data-key="${esc(o.key)}" data-day="${today}" aria-label="C'est fait : ${esc(o.title)}">${ICON.check}</button></li>`).join('')}</ul>
      ${tasks.length > 1 ? `<button type="button" class="quiet wide" data-act="rv-move-all">Reporter les ${tasks.length} tâches à demain</button>` : ''}</div>` : ''}
    <div class="field"><span class="label">Demain, ${esc(L.toDate(next).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))}</span>
      ${booked.length || plan.length ? `<ul class="tomorrow">${[...booked.map(e => [e.allDay ? '' : e.time, eventRow(e)]), ...plan.map(o => [o.time || '99', `<li><b>${esc(o.title)}</b><time>${o.time}</time></li>`])]
        .sort((a, b) => a[0].localeCompare(b[0])).map(x => x[1]).join('')}</ul>` : '<p>Rien de prévu pour le moment.</p>'}
      <div class="slot"><input name="next" placeholder="Ajouter pour demain" aria-label="Ajouter pour demain" maxlength="200" autocomplete="off"><button class="round" aria-label="Ajouter">${ICON.plus}</button></div></div>
    <button type="button" class="pill full" data-act="rv-close">Clore la journée<i>${ICON.check}</i></button></form>`, openDayReview);
}

function addTomorrow(text) {
  if (!text) return;
  const { state, today } = app, q = L.parseQuick(text, today);
  state.tasks.push({ id: L.uid(), title: q?.title ?? text, note: '', date: q?.date ?? L.addDays(today, 1), time: q?.times[0] ?? '', doneOn: null, urgent: !!q?.urgent, home: '' });
  commit();
  $('#evening [name=next]').focus();
}

function openWeekReview() {
  const { state, today } = app, end = L.weekEnd(today), w = L.weekReview(state, end), tips = L.advice(state, today);
  const gap = w.previous === null || w.rate === null ? null : w.rate - w.previous;
  const short = day => L.toDate(day).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const tip = (a, i) => `<div class="tip"><p>${a.day !== undefined ? `<b>« ${esc(a.title)} » n'est jamais coché le ${L.DAYS[a.day]}.</b> Retirer ce jour ?` : `<b>« ${esc(a.title)} »${a.time ? ` de ${a.time}` : ''} est souvent oublié.</b> Retirer cet horaire ?`}</p>
    <div class="actions"><button type="button" class="quiet white" data-act="tip-yes" data-i="${i}">Retirer</button><button type="button" class="quiet" data-act="tip-no" data-i="${i}">Garder</button></div></div>`;
  openSheet(`<form method="dialog" id="weekly">${sheetHead('Bilan de la semaine')}
    <div class="lead"><p>Du ${short(w.from)} au ${short(end)}</p><strong class="huge">${w.rate ?? 0}<span>%</span></strong>
      <p>${gap === null ? `${w.done} sur ${w.total} cochés` : gap === 0 ? 'Comme la semaine d\'avant' : `${Math.abs(gap)} points de ${gap > 0 ? 'plus' : 'moins'} que la semaine d'avant`}${w.tasksDone ? ` · ${plural(w.tasksDone, 'tâche')} terminée${w.tasksDone > 1 ? 's' : ''}` : ''}</p></div>
    <div class="field"><span class="label">Routine par routine</span><ul class="rates">${w.rows.map(r => `<li><span><b>${esc(r.title)}</b><small>${r.done} sur ${r.total}</small></span><i style="--p:${Math.round(r.done / r.total * 100)}%"></i></li>`).join('')}</ul></div>
    ${tips.length ? `<div class="field"><span class="label">À ajuster</span>${tips.map(tip).join('')}</div>` : ''}
    <button type="button" class="pill full" data-act="rv-week">C'est vu<i>${ICON.check}</i></button></form>`, openWeekReview);
}

/* ---------- Bienvenue, réglages ---------- */

const STARTERS = [
  { title: 'Me lever', times: ['07:15'], days: L.EVERY_DAY }, { title: 'Magnésium', times: ['08:00', '12:30', '20:00'], days: L.EVERY_DAY },
  { title: 'Lire', times: ['21:30'], days: L.EVERY_DAY }, { title: 'Course à pied', times: ['10:00'], days: [6] },
];

export function openWelcome() {
  openSheet(`<form method="dialog" id="welcome"><div class="sheet-head"><h2 id="sheet-title">Bienvenue dans Kairo</h2></div>
    <label class="field"><span class="label">Ton prénom</span><input name="name" maxlength="40" autocomplete="given-name"></label>
    <fieldset class="field"><legend class="label">Pour commencer</legend>${STARTERS.map((s, i) => `<label class="option"><input type="checkbox" name="s${i}"${i < 3 ? ' checked' : ''}>
      <span><b>${s.title}</b><small>${L.scheduleLabel({ days: s.days, slots: s.times.map(time => ({ time })) })}</small></span></label>`).join('')}
      <p class="hint">Tout se modifie ensuite en touchant une ligne.</p></fieldset>
    <button class="pill full">Commencer<i>${ICON.check}</i></button></form>`);
}

function openSettings() {
  const notif = !('Notification' in window) ? 'none' : Notification.permission;
  const count = agenda.list().length;
  openSheet(`<form method="dialog" id="settings">${sheetHead('Réglages')}
    <label class="field"><span class="label">Prénom</span><input name="name" value="${esc(app.state.name)}" maxlength="40" autocomplete="given-name"></label>
    <div class="field"><span class="label">Agendas Proton</span>${agendaStatus()}
      <button type="button" class="quiet wide" data-act="agenda">${count ? `Gérer ${count > 1 ? `mes ${count} agendas` : 'mon agenda'}` : 'Ajouter un agenda'}</button></div>
    <div class="field"><span class="label">Rappels</span>
      <p>Pour que le téléphone sonne même quand Kairo est fermé, ajoute tes horaires à l'app Calendrier. Refais-le quand tu changes un horaire, en supprimant l'ancien événement.</p>
      <button type="button" class="quiet wide" data-act="ics">Ajouter tous mes rappels au Calendrier</button>
      ${notif === 'default' ? '<button type="button" class="quiet wide" data-act="notify">Activer la pastille et les notifications</button>' : ''}
      <p class="hint">${notif === 'granted' ? "Notifications actives tant que l'app est ouverte." : notif === 'denied' ? 'Notifications refusées : à rétablir dans les réglages du téléphone.' : notif === 'none' ? "Sur iPhone, les notifications demandent d'abord d'ajouter Kairo à l'écran d'accueil." : "Elles fonctionnent tant que l'app est ouverte."}</p></div>
    <div class="field"><span class="label">Données</span><p>Tes routines et tes tâches restent sur cet appareil. Garde une copie de temps en temps.</p>
      <button type="button" class="quiet wide" data-act="backup">Enregistrer une copie</button>
      <button type="button" class="quiet wide" data-act="restore">Restaurer une copie</button>
      <input type="file" id="restore" accept=".json,application/json" hidden></div>
    <button class="pill full">Terminé<i>${ICON.check}</i></button></form>`);
}

function agendaStatus() {
  const { syncedAt, error } = agenda.status;
  if (error) return `<p class="warn">${esc(error)}</p>`;
  if (syncedAt) {
    const old = Date.now() - syncedAt > 86400000;
    const when = syncedAt.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    return `<p${old ? ' class="warn"' : ''}>Dernière lecture le ${when}.${old ? ' La tâche « Agenda » semble arrêtée : relance-la dans l\'onglet Actions de GitHub.' : ''}</p>`;
  }
  return '<p>Tes événements Proton s\'affichent dans le calendrier et sur l\'accueil, en lecture seule.</p>';
}

function openAgenda(key = agenda.agendaKey()) {
  const list = agenda.list(), active = agenda.agendaKey();
  openSheet(`<form method="dialog" id="agenda">${sheetHead('Agendas Proton')}
    ${list.length ? `<div class="field"><span class="label">Mes agendas</span>${list.map(c => `<div class="slot"><u class="cal-dot" style="background:${c.color}"></u><input data-cal="${esc(c.id)}" value="${esc(c.name)}" maxlength="60" aria-label="Nom de l'agenda" autocomplete="off">
      ${c.isFile ? `<button type="button" class="round" data-act="agenda-remove" data-id="${esc(c.id)}" aria-label="Retirer ${esc(c.name)}">${ICON.close}</button>` : ''}</div>`).join('')}</div>` : ''}
    <div class="field"><span class="label">Importer</span><p>Un ou plusieurs fichiers .ics exportés depuis Proton. Ils ne se mettent pas à jour seuls : réimporte un agenda pour le remplacer.</p>
      <button type="button" class="quiet wide" data-act="agenda-file">Choisir des fichiers .ics</button><input type="file" id="agenda-file" accept=".ics,text/calendar" multiple hidden></div>
    <div class="field"><span class="label">Synchroniser automatiquement</span>${active ? agendaStatus() : ''}</div>
    <details${active && !agenda.status.error ? '' : ' open'}><summary>${active ? 'Ajouter un agenda, revoir les étapes' : 'Étapes'}</summary>
    <ol class="steps">
      <li><b>Dans Proton Calendar, sur ordinateur</b><p>Réglages → Tous les réglages → Calendriers, choisis ton agenda, puis « Partager avec tout le monde » → Créer un lien, en vue complète. Fais-le pour chaque agenda à afficher. Cette option demande un abonnement Proton payant.</p></li>
      <li><b>Dans ton dépôt GitHub</b><p>Settings → Secrets and variables → Actions → New repository secret. Crée <code>AGENDA_URL</code> avec tes liens, <b>un par ligne</b>, puis <code>AGENDA_CLE</code> avec la clé ci-dessous. Pour ajouter un agenda plus tard, modifie <code>AGENDA_URL</code> en y remettant tous les liens.</p></li>
      <li><b>Onglet Actions</b><p>Ouvre « Agenda » puis Run workflow. Ensuite, la lecture se fait toute seule chaque heure.</p></li></ol></details>
    <label class="field"><span class="label">Clé de lecture</span><input name="key" value="${esc(key)}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Crée une clé ou colle la tienne"></label>
    <div class="chips">${active ? '' : '<button type="button" data-act="key-new">Créer une clé</button>'}<button type="button" data-act="key-copy">Copier</button></div>
    <p class="hint">Ton dépôt est public, donc l'agenda y est déposé chiffré. Sans cette clé, personne ne peut le lire : ne la mets que dans le secret GitHub.</p>
    <button class="pill full">Synchroniser maintenant<i>${ICON.check}</i></button>
    ${agenda.agendaKey() ? '<div class="chips"><button type="button" class="danger" data-act="key-forget">Arrêter la synchronisation</button></div>' : ''}</form>`);
}
async function saveAgenda(key) {
  if (!agenda.validKey(key)) return problem('Cette clé est incomplète : elle compte 43 caractères.', '#agenda [name=key]');
  await agenda.setKey(key, app.today);
  app.render();
  if (agenda.status.error) openAgenda(key); else { sheet.close(); toast('Agenda synchronisé'); }
}

// Sur téléphone, la feuille de partage ; ailleurs, un téléchargement.
async function deliver(name, type, text) {
  const file = new File([text], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function exportICS(id) {
  const { count, text } = L.toICS(app.state, app.today, id);
  if (!count) return toast('Aucun horaire à venir : ajoute une heure pour créer un rappel.');
  return deliver('kairo-rappels.ics', 'text/calendar', text);
}
async function restore(file) {
  try {
    const next = L.normalize(JSON.parse(await file.text())), before = snapshot();
    app.state = { ...next, ready: true };
    sheet.close();
    commit();
    toast('Copie restaurée', undoTo(before));
  } catch { toast("Ce fichier n'est pas une copie de Kairo."); }
}

/* ---------- Actions et formulaires ---------- */

const change = fn => el => { draft.touched = true; fn(el); renderEditor(); };

export const SHEET_ACTIONS = {
  close: closeSheet, settings: openSettings,
  understood: change(applyUnderstood),
  once: change(() => { draft.repeat = false; }),
  repeat: change(() => { draft.repeat = true; }),
  urgent: () => { draft.urgent = !draft.urgent; renderEditor(); },
  'date-today': change(() => { draft.date = app.today; }),
  'date-tomorrow': change(() => { draft.date = L.addDays(app.today, 1); }),
  'date-none': change(() => { draft.date = null; draft.time = ''; }),
  preset: change(el => { draft.days = [...PRESETS[el.dataset.i][1]]; }),
  'pick-day': change(el => { const d = Number(el.dataset.d); draft.days = L.EVERY_DAY.filter(x => (x === d) !== draft.days.includes(x)); }),
  'slot-add': change(() => { draft.slots.push(newSlot(['08:00', '12:30', '20:00'].find(t => !draft.slots.some(s => s.time === t)) ?? '')); }),
  'slot-del': change(el => { draft.slots.splice(Number(el.dataset.i), 1); }),
  delete: removeDraft,
  'move-one': () => { sheet.close(); tomorrow(draft.id); },
  'skip-one': () => {
    sheet.close();
    const r = app.state.routines.find(x => x.id === draft.id);
    skipKeys(r.id, L.versionOn(r, app.today).slots.map(s => `${r.id}:${s.id}`).filter(k => !app.state.done[app.today]?.[k]));
  },

  'new-list': () => openPlace({ type: 'project', choose: true }),
  'place-type': el => openPlace({ ...place, type: el.dataset.type, title: $('#p-title').value }),
  'new-project': el => openPlace({ type: 'project', area: el.dataset.area }),
  'edit-place': () => {
    const area = app.state.areas.find(a => a.id === app.list);
    openPlace(area ? { ...area, type: 'area' } : { ...app.state.projects.find(p => p.id === app.list), type: 'project' });
  },
  'delete-place': () => {
    const before = snapshot();
    L.removePlace(app.state, place.id);
    app.list = null;
    sheet.close();
    commit();
    toast(`« ${place.title} » supprimé`, undoTo(before));
  },

  'review-day': openDayReview,
  'review-week': openWeekReview,
  'rv-move': el => { app.state.tasks.find(t => t.id === el.dataset.id).date = L.addDays(app.today, 1); commit(); },
  'rv-skip': el => { L.skip(app.state, el.dataset.key, app.today); commit(); },
  'rv-move-all': () => {
    const ids = L.occurrences(app.state, app.today, app.today).filter(o => o.kind === 'task' && !o.done).map(o => o.id);
    for (const t of app.state.tasks) if (ids.includes(t.id)) t.date = L.addDays(app.today, 1);
    commit();
  },
  'rv-close': () => { app.state.reviews.day = app.today; sheet.close(); commit(); toast('Journée close. À demain.'); },
  'rv-week': () => { app.state.reviews.week = L.weekEnd(app.today); sheet.close(); commit(); },
  'tip-yes': el => { L.applyAdvice(app.state, L.advice(app.state, app.today)[el.dataset.i], app.today); commit(); },
  'tip-no': el => { app.state.dismissed[L.advice(app.state, app.today)[el.dataset.i].key] = app.today; commit(); },

  agenda: () => openAgenda(),
  // La clé est gardée tout de suite : on quitte forcément l'app pour aller la coller dans GitHub.
  'key-new': async () => { await agenda.setKey(agenda.newKey(), app.today); openAgenda(); toast('Clé créée et gardée. Copie-la dans le secret AGENDA_CLE.'); },
  'key-copy': async () => {
    const input = $('#agenda [name=key]');
    if (!input.value) return toast('Crée d\'abord une clé.');
    try { await navigator.clipboard.writeText(input.value); toast('Clé copiée'); } catch { input.select(); toast('Copie la clé sélectionnée.'); }
  },
  'key-forget': async () => { await agenda.setKey('', app.today); sheet.close(); app.render(); toast('Synchronisation arrêtée'); },
  'agenda-file': () => $('#agenda-file').click(),
  'agenda-remove': async el => { await agenda.removeFile(el.dataset.id, app.today); app.render(); openAgenda(); },
  ics: () => exportICS(),
  'ics-one': () => exportICS(draft.id),
  notify: async () => { await Notification.requestPermission(); app.onSave(); openSettings(); },
  backup: () => deliver(`kairo-${app.today}.json`, 'application/json', JSON.stringify(app.state, null, 1)),
  restore: () => $('#restore').click(),
};

sheet.addEventListener('input', e => {
  const { field, slot } = e.target.dataset;
  if (slot) { draft.slots[slot].time = e.target.value; draft.touched = true; }
  if (!field) return;
  draft[field] = e.target.value;
  if (field === 'title') renderUnderstood();
  if (field === 'time' || field === 'date') draft.touched = true;
});
sheet.addEventListener('change', async e => {
  const file = e.target.files?.[0];
  if (e.target.id === 'restore' && file) return restore(file);
  if (e.target.id === 'agenda-file' && file) {
    const files = [...e.target.files], failed = [];
    for (const f of files) {
      try { await agenda.importFile(await f.text(), f.name, app.today); }
      catch (error) { failed.push(`${f.name} ${error.name === 'QuotaExceededError' ? 'est trop volumineux' : "n'est pas un agenda .ics"}`); }
    }
    app.render();
    openAgenda();
    toast(failed.length ? failed.join(', ') : files.length > 1 ? `${files.length} agendas importés` : 'Agenda importé');
    return;
  }
  if (e.target.dataset.cal) {
    if (e.target.value.trim()) agenda.setPref(e.target.dataset.cal, { name: e.target.value.trim() }, app.today);
    return app.render();
  }
  if (e.target.dataset.field === 'date') renderEditor();
});
sheet.addEventListener('submit', e => {
  e.preventDefault();
  const data = new FormData(e.target);
  if (e.target.id === 'editor') return saveDraft();
  if (e.target.id === 'place') return savePlace(data);
  if (e.target.id === 'evening') return addTomorrow(String(data.get('next')).trim());
  if (e.target.id === 'agenda') return saveAgenda(String(data.get('key')).trim());
  app.state.name = String(data.get('name')).trim();
  if (e.target.id === 'welcome') {
    app.state.ready = true;
    STARTERS.forEach((s, i) => { if (data.get(`s${i}`)) app.state.routines.push(L.createRoutine({ title: s.title, days: s.days, slots: s.times.map(newSlot), start: app.today })); });
  }
  sheet.close();
  commit();
});
