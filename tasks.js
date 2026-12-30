// L'onglet Tâches, dans l'esprit de Things : recherche, listes, projets à sections, et une carte qui s'ouvre sur place.
import { triable } from './tri.js';
import * as L from './logic.js';
import { app, $, esc, save, commit, toast, snapshot, undoTo, ICON, LISTS, NO_LIST } from './store.js';
import { row, head, round, barTop, hasLink, linked, linkChips } from './parts.js';

/* ---------- Lignes ---------- */

// usual : la liste est pour aujourd'hui, seule une autre date (ou aucune) s'affiche.
function taskRow(t, { date = true, place = true, usual = false } = {}) {
  if (edit?.id === t.id) return card();
  const late = t.date && t.date < app.today && !t.doneOn, label = usual && t.date === app.today ? '' : t.date ? esc(L.dayLabel(t.date, app.today)) : usual && !t.doneOn ? 'Sans date' : '';
  const home = app.state.projects.find(p => p.id === t.home)?.area ?? t.home;
  return row({ ...t, kind: 'task', key: t.id, done: !!t.doneOn }, { style: tint(home), sub: place ? esc(L.homeLabel(app.state, t.home)) : '', aside: date && label ? (late ? `<em>${label}</em>` : `${label}${t.time ? ` ${t.time}` : ''}`) : t.time });
}


// Chaque domaine a sa couleur, que reprennent ses projets, leurs ronds et leurs sections.
const TINTS = ['#5cc8f2', '#ffb347', '#f2789f', '#b39bff', '#6fcf97', '#f2cf66'];
const tint = id => { const i = app.state.areas.findIndex(a => a.id === id); return `--a:${i < 0 ? '#6ea8ff' : TINTS[i % TINTS.length]}`; };

const mark = a => `<i class="mark">${ICON[L.areaIcon(a)]}</i>`;
function ring(p, big = false) {
  const s = L.projectStatus(app.state, p);
  return `<button type="button" class="ring${s.complete ? ' full' : ''}${big ? ' big' : ''}" data-act="ring" data-id="${esc(p.id)}" role="checkbox" aria-checked="${s.complete}" aria-label="Projet ${esc(p.title)}, ${s.part} % terminé"><i data-fill="${esc(p.id)}" style="--p:${s.complete ? 100 : s.part}%">${ICON.check}</i></button>`;
}
function projectRow(p) {
  const s = L.projectStatus(app.state, p);
  return `<li class="project${s.complete ? ' complete' : ''}" style="${tint(p.area)}" data-k="p-${esc(p.id)}" data-drop="project:${esc(p.id)}" data-id="${esc(p.id)}">${ring(p)}<button type="button" class="place" data-act="open" data-list="${esc(p.id)}"><b>${esc(p.title)}</b></button></li>`;
}
const visible = projects => projects.filter(p => !app.state.hide['done-projects'] || !L.projectStatus(app.state, p).complete);

export function viewTasks() {
  const id = app.list?.replace(/^done:/, ''), p = app.state.projects.find(x => x.id === id);
  return `<div class="narrow tasks" style="${tint(p ? p.area : id)}">${app.list ? viewList() : viewPlaces()}</div>`;
}

/* ---------- Racine : recherche, quatre cartes, domaines ---------- */

let query = '';
export const clearSearch = () => { query = ''; };

// Les longues listes de tâches terminées s'affichent par morceaux.
let room = 40, roomFor = null;
const more = n => (n > room ? '<button type="button" class="quiet wide" data-act="more-done">Voir plus</button>' : '');

function viewPlaces() {
  return `${head('', 'Tâches', round('display', "Choisir ce qui s'affiche", 'eye'))}
    <label class="search">${ICON.search}<input id="search" type="search" value="${esc(query)}" placeholder="Recherche rapide" aria-label="Rechercher une tâche, un projet ou un domaine" autocomplete="off" enterkeyhint="search"></label>
    <div id="places">${placesBody()}</div>`;
}

const deckIcon = id => (id === 'today' ? `<i class="deck-date">${Number(app.today.slice(8))}</i>` : { all: ICON.inbox, urgent: ICON.alarm, done: ICON.check }[id] ?? ICON[id]);

function placesBody() {
  if (query.trim()) return results(query.trim());
  const { state } = app, { hide, closed } = state;
  const deck = id => (hide[`list:${id}`] ? '' : `<button type="button" class="deck deck-${id}"${id === 'done' ? '' : ` data-drop="deck:${id}"`} data-act="open" data-list="${id}"><span>${deckIcon(id)}${id === 'done' || hide.counts ? '' : `<strong>${L.countIn(state, id, app.today)}</strong>`}</span><b>${LISTS[id]}</b></button>`);
  const decks = ['all', 'today', 'urgent', 'done'].map(deck).join('');
  const area = a => {
    if (hide[`area:${a.id}`]) return '';
    const projects = visible(state.projects.filter(p => p.area === a.id)), open = !!closed[`open:${a.id}`];
    return `<li class="area" style="${tint(a.id)}"><div class="area-head" data-k="a-${esc(a.id)}" data-drop="area:${esc(a.id)}"><button type="button" class="place title" data-act="open" data-list="${esc(a.id)}">${mark(a)}<b>${esc(a.title)}</b></button>
      ${projects.length ? `<button type="button" class="chevron" data-act="fold" data-key="open:${esc(a.id)}" aria-expanded="${open}" aria-label="${open ? 'Replier' : 'Déplier'} ${esc(a.title)}">${ICON.down}</button>` : '<span class="chevron"></span>'}</div>
      ${open || !projects.length ? `<ul class="projects" data-sort="project" data-area="${esc(a.id)}">${projects.map(projectRow).join('')}</ul>` : ''}</li>`;
  };
  const loose = visible(state.projects.filter(p => !p.area));
  return `${decks ? `<div class="decks">${decks}</div>` : ''}
    <div class="strip-head" data-k="new-list"><h2>Mes listes</h2></div>
    <ul class="areas">${state.areas.map(area).join('')}${loose.length ? `<li class="area"><ul class="projects" data-sort="project" data-area="">${loose.map(projectRow).join('')}</ul></li>` : ''}</ul>`;
}

const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
function results(text) {
  const { state } = app, q = plain(text), has = s => plain(s ?? '').includes(q);
  const areas = state.areas.filter(a => has(a.title)), projects = state.projects.filter(p => has(p.title));
  const tasks = state.tasks.filter(t => has(t.title) || has(t.note) || t.checks?.some(c => has(c.title))).sort((a, b) => !!a.doneOn - !!b.doneOn).slice(0, 60);
  if (!areas.length && !projects.length && !tasks.length) return `<p class="hollow">Aucun résultat pour « ${esc(text)} ».</p>`;
  return `<ul class="projects">${areas.map(a => `<li class="area-head" style="${tint(a.id)}"><button type="button" class="place title" data-act="open" data-list="${esc(a.id)}">${mark(a)}<b>${esc(a.title)}</b></button></li>`).join('')}${projects.map(projectRow).join('')}</ul>
    <ul class="list">${tasks.map(t => taskRow(t)).join('')}</ul>`;
}

/* ---------- Une liste, un domaine ou un projet ---------- */

// La page précédente : celle d'où l'on vient, sinon le domaine du projet, sinon la racine (null).
export function backTarget() {
  const { state, list, trail } = app, from = trail.at(-1), all = [...state.areas, ...state.projects];
  if (list.startsWith('done:')) return list.slice(5);
  if (from === null) return null;
  if (from && from !== list && (LISTS[from] || all.some(x => x.id === from))) return from;
  return state.projects.find(p => p.id === list)?.area || null;
}

// « done:maison » : les tâches terminées de ce domaine ou de ce projet, sur leur page.
function viewList() {
  const { state, today } = app, only = app.list.startsWith('done:') ? app.list.slice(5) : '', id = only ? 'done' : app.list;
  const smart = LISTS[id], project = state.projects.find(p => p.id === id), area = state.areas.find(a => a.id === id);
  const home = project ?? area, back = backTarget(), from = LISTS[back] ?? [...state.areas, ...state.projects].find(x => x.id === back)?.title ?? 'Tâches';
  const tasks = L.tasksIn(state, id, today).filter(t => !only || t.home === only);
  const projects = area ? visible(state.projects.filter(p => p.area === id)) : [];
  const closed = home ? state.tasks.filter(t => t.home === id && t.doneOn).length : 0;
  // home : la liste se réordonne au doigt.
  const ul = (rows, options, { section = '', home = null } = {}) => {
    const items = rows.map(t => taskRow(t, options));
    if (edit && !edit.id && edit.at.home === (home ?? '') && edit.at.section === section) items.splice(rows.findIndex(t => t.id === edit.after) + 1, 0, card());
    return items.length || home !== null ? `<ul class="list"${home !== null ? ` data-sort="task" data-home="${esc(home)}"${project ? ` data-section="${esc(section)}"` : ''}` : ''}>${items.join('')}</ul>` : '';
  };

  // Les tâches faites, rangées par jour, du plus récent au plus ancien.
  const byDay = list => {
    const near = list.slice(0, room);
    return [...new Set(near.map(t => t.doneOn))].map(d => `<h3 class="past-day">${esc(L.dayLabel(d, today))}</h3><ul class="list tight">${near.filter(t => t.doneOn === d).map(t => taskRow(t, { date: false, place: !only })).join('')}</ul>`).join('') + more(list.length);
  };
  let body = '';
  if (roomFor !== app.list) { roomFor = app.list; room = 40; }
  if (id === 'done') body = byDay(tasks);
  else if (id === 'all') {
    const link = (p, tag) => `<${tag} style="${tint(tag === 'h2' ? p.id : p.area)}" data-k="g-${esc(p.id)}"><button type="button" data-act="open" data-list="${esc(p.id)}">${tag === 'h2' ? mark(p) : ''}<span>${esc(p.title)}</span>${ICON.next}</button></${tag}>`;
    const own = p => tasks.filter(t => t.home === p.id);
    const part = p => (own(p).length ? link(p, 'h3') + ul(own(p), { place: false }, { home: p.id }) : '');
    body = ul(tasks.filter(t => !t.home), { place: false }, { home: '' }) + state.areas.map(a => {
      const inside = state.projects.filter(p => p.area === a.id).map(part).join('');
      return own(a).length || inside ? `<section class="group">${link(a, 'h2')}${ul(own(a), { place: false, usual: L.isDaily(a) }, { home: a.id })}${inside}</section>` : '';
    }).join('') + state.projects.filter(p => !p.area).map(part).join('');
  } else if (project) {
    const sections = project.sections ?? [], known = new Set(sections.map(s => s.id));
    body = ul(tasks.filter(t => !known.has(t.section)), { place: false }, { home: id }) + sections.map(s => `<div class="section"><h3 data-k="s-${esc(s.id)}"><span>${esc(s.title)}</span>
        <button type="button" data-act="edit-section" data-section="${esc(s.id)}" aria-label="Options de ${esc(s.title)}">${ICON.more}</button></h3>
        ${ul(tasks.filter(t => t.section === s.id), { place: false }, { section: s.id, home: id })}</div>`).join('');
  } else body = (id === 'today' && triable() ? `<button type="button" class="notice" data-act="tri-open"><span><b>Trier les ${triable()} tâches en retard</b></span>${ICON.next}</button>` : '') + ul(tasks, { place: !!smart, usual: id === 'today' || !!area && L.isDaily(area) }, area ? { home: id } : {});

  const icon = smart ? `<span class="tile-icon deck-${id}">${deckIcon(id)}</span>` : area ? mark(area) : ring(project, true), name = esc(smart ?? home.title);
  const heading = label => `<div class="strip-head" data-k="h-${label}"><h2>${label}</h2></div>`;
  const empty = !tasks.length && !edit && !projects.length && !project?.sections?.length;
  const hollow = id === 'done' ? 'Rien de terminé pour le moment.' : 'Touche + pour ajouter une tâche.';
  return `${barTop({ data: 'data-act="back"', label: esc(from) }, name, smart ? '' : round('edit-place', area ? 'Options du domaine' : 'Options du projet', 'more'))}
    <h1 class="list-title">${icon}<span>${name}</span></h1>
    ${home?.note ? `<textarea id="place-note-${esc(id)}" class="place-note" data-place-note="${esc(id)}" rows="1" placeholder="Notes" aria-label="Notes" maxlength="5000">${esc(home.note)}</textarea>` : ''}
    ${projects.length ? heading('Projets') : ''}${projects.length ? `<ul class="projects" data-sort="project" data-area="${esc(id)}">${projects.map(projectRow).join('')}</ul>` : ''}
    ${projects.length && (tasks.length || edit) ? heading('Tâches') : ''}${body}${!empty ? '' : closed ? `<p class="hollow all-done"><i>${ICON.check}</i>Tout est fait</p>` : `<p class="hollow">${hollow}</p>`}
    ${closed ? `<button type="button" class="to-done" data-act="open" data-list="done:${esc(id)}">${closed} terminée${closed > 1 ? 's' : ''}${ICON.next}</button>` : ''}`;
}

/* ---------- La carte : créer ou modifier une tâche sur place ---------- */

let edit = null; // brouillon ; id vide pour une nouvelle tâche
export const editing = () => !!edit;

// value : « maison » ou « maison#section ».
export function homeOptions(value) {
  const { areas, projects } = app.state;
  const option = (v, label) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(label)}</option>`;
  const project = (p, before = '') => option(p.id, before + p.title) + (p.sections ?? []).map(s => option(`${p.id}#${s.id}`, `${before}${p.title} › ${s.title}`)).join('');
  const loose = projects.filter(p => !p.area);
  return `${option('', NO_LIST)}${areas.map(a => `<optgroup label="${esc(a.title)}">${option(a.id, a.title)}${projects.filter(p => p.area === a.id).map(p => project(p, `${a.title} › `)).join('')}</optgroup>`).join('')}
    ${loose.length ? `<optgroup label="Projets">${loose.map(p => project(p)).join('')}</optgroup>` : ''}`;
}

// Des choix simples ; le reste s'écrit dans le titre (« tous les 10 jours »).
const EVERY = ['1 day', '2 day', '3 day', '1 week', '2 week', '3 week', '1 month', '2 month', '3 month', '6 month', '1 year'];
export const everyOptions = value => ['', ...EVERY, ...(value && !EVERY.includes(value) ? [value] : [])].map(v => `<option value="${v}"${v === (value || '') ? ' selected' : ''}>${v ? `Revient ${L.everyLabel(v)} après` : 'Ne revient pas'}</option>`).join('');

function card() {
  const d = edit, { today } = app, tomorrow = L.addDays(today, 1);
  const tool = (act, icon, label, on) => `<button type="button" class="tool${on ? ' on' : ''}" data-act="${act}" aria-label="${label}" aria-pressed="${!!on}">${ICON[icon]}</button>`;
  const day = (value, label) => `<button type="button" data-act="e-day" data-day="${value}" aria-pressed="${(d.date ?? '') === value}">${label}</button>`;
  return `<li class="edit-card" data-k="t-${esc(d.id || d.key)}"><div class="edit-main"><span class="edit-box"></span><div>
      <input id="e-title" value="${esc(d.title)}" placeholder="Nouvelle tâche" aria-label="Titre" maxlength="200" autocomplete="off" enterkeyhint="done">
      ${!d.typing && hasLink(d.note) ? `<div class="note-view" data-act="e-note">${linked(d.note)}</div>`
    : `<textarea id="e-note" rows="1" placeholder="Notes" aria-label="Notes" maxlength="5000">${esc(d.note)}</textarea><div class="links" id="e-links">${linkChips(d.note)}</div>`}</div></div>
    ${d.checks.length ? `<ul class="edit-checks">${d.checks.map((c, i) => `<li class="${c.done ? 'on' : ''}"><button type="button" class="dot" data-act="e-check" data-i="${i}" role="checkbox" aria-checked="${!!c.done}" aria-label="${esc(c.title || 'Étape')}"><i></i></button>
      <input id="e-c-${esc(c.id)}" data-check="${i}" value="${esc(c.title)}" placeholder="Étape" aria-label="Étape ${i + 1}" maxlength="200" autocomplete="off" enterkeyhint="next"><button type="button" class="dot" data-act="e-check-del" data-i="${i}" aria-label="Retirer l'étape ${i + 1}">${ICON.close}</button></li>`).join('')}</ul>` : ''}
    ${d.when ? `<div class="edit-when"><div class="chips">${day(today, "Aujourd'hui")}${day(tomorrow, 'Demain')}${day('', 'Sans date')}</div>
      <div class="pair"><input id="e-date" type="date" value="${d.date ?? ''}" aria-label="Date"><input id="e-time" type="time" value="${d.time}" aria-label="Heure"${d.date ? '' : ' disabled'}></div>
      <label class="edit-every${d.every ? ' on' : ''}">${ICON.sync}<select id="e-every" aria-label="Revient après l'avoir faite">${everyOptions(d.every)}</select></label></div>` : ''}
    <div class="edit-tools">${tool('e-when', 'planned', 'Date, heure et répétition', d.date || d.every)}${d.date ? `<button type="button" class="edit-date" data-act="e-when">${esc(L.dayLabel(d.date, today))}${d.time ? ` ${d.time}` : ''}</button>` : ''}${tool('e-add-check', 'steps', 'Ajouter une étape', d.checks.length)}${tool('e-urgent', 'flag', 'Urgent', d.urgent)}
      <label class="tool${d.home ? ' on' : ''}">${ICON.folder}<select id="e-home" aria-label="Déplacer vers">${homeOptions(d.section ? `${d.home}#${d.section}` : d.home)}</select></label>
      <button type="button" class="edit-ok" data-act="e-done" aria-label="Terminer la saisie">${ICON.check}</button></div></li>`;
}

// Dans « Personnel & quotidien », une nouvelle tâche est pour aujourd'hui, sauf si on change sa date.
// home et section : où la ranger ; after : la tâche sous laquelle elle se place, sinon en tête de liste.
function blank({ home = LISTS[app.list] ? '' : app.list, section = '', after = '' } = {}) {
  const { today, list, state } = app, daily = state.areas.some(a => a.id === home && L.isDaily(a));
  return { id: '', key: L.uid(), after, at: { home, section }, title: '', note: '', checks: [], date: list === 'today' || daily ? today : null, time: '', every: '', urgent: list === 'urgent', home, section, when: false };
}
export function openCard(id = '', at) {
  const t = app.state.tasks.find(x => x.id === id);
  edit = t ? { ...t, section: t.section ?? '', checks: (t.checks ?? []).map(c => ({ ...c })), when: false } : blank(at);
}
export function focusCard() {
  if (!edit.id) $('#e-title')?.focus({ preventScroll: true });
  reveal();
}
export function startEdit(id, at) { openCard(id, at); app.render(); focusCard(); }
const reveal = () => $('.edit-card')?.scrollIntoView({ block: 'nearest' });

// Range le brouillon dans l'état. Une nouvelle tâche vide disparaît sans bruit.
function store() {
  const d = edit, { state, today } = app, checks = d.checks.map(c => ({ ...c, title: c.title.trim() })).filter(c => c.title);
  let title = d.title.trim(), task = state.tasks.find(t => t.id === d.id), understood = '';
  if (d.id && !task) return '';
  if (!task && !title && !d.note.trim() && !checks.length) return '';
  if (!task && !d.dated) {
    const q = L.parseQuick(title, today);
    if (q && !q.days && q.times.length < 2) {
      ({ title } = q);
      if (q.urgent) d.urgent = true;
      if (q.every) d.every = q.every;
      if (q.date || q.times[0]) { d.date = q.date ?? d.date ?? today; d.time = q.times[0] ?? ''; understood = `Ajoutée : ${L.dayLabel(d.date, today).toLowerCase()}${d.time ? ` à ${d.time}` : ''}${d.every ? `, puis ${L.everyLabel(d.every)} après` : ''}`; }
    }
  }
  if (!task) { task = { id: d.key, title: 'Sans titre', doneOn: null }; state.tasks.splice(state.tasks.findIndex(t => t.id === d.after) + 1, 0, task); }
  Object.assign(task, { title: title || task.title, note: d.note.trim(), checks, date: d.date || null, time: d.date ? d.time : '', every: d.every || undefined, urgent: d.urgent, home: d.home, section: d.section });
  d.id = task.id;
  return understood;
}
// again : enchaîne sur une nouvelle tâche, juste en dessous, sans refermer le clavier.
export function finishEdit(again = false) {
  if (!edit) return;
  const { key, at } = edit, text = store();
  edit = again === true ? blank({ ...at, after: key }) : null;
  if (edit) $('#e-title').value = '';
  commit();
  if (edit) focusCard();
  if (text) toast(text);
}
// L'app passe en arrière-plan : on enregistre sans fermer la carte.
export function keepEdit() { if (edit) { store(); save(); } }

export function removeTask(id) {
  const before = snapshot(), { title } = app.state.tasks.find(t => t.id === id);
  app.state.tasks = app.state.tasks.filter(t => t.id !== id);
  commit();
  toast(`« ${title} » supprimée`, undoTo(before));
}

const redraw = fn => el => { fn(el); app.render(); };
export const EDIT_ACTIONS = {
  'more-done': () => { room += 100; app.render(); },
  'e-done': () => finishEdit(),
  'e-note': () => { edit.typing = true; app.render(); const note = $('#e-note'); note.focus(); note.setSelectionRange(note.value.length, note.value.length); },
  'e-when': () => { edit.when = !edit.when; app.render(); reveal(); },
  'e-day': redraw(el => { edit.date = el.dataset.day || null; edit.dated = true; if (!edit.date) edit.time = ''; }),
  'e-urgent': redraw(() => { edit.urgent = !edit.urgent; }),
  'e-add-check': () => addCheck(edit.checks.length),
  'e-check': redraw(el => { const c = edit.checks[el.dataset.i]; c.done = !c.done; if (c.done) c.on = app.today; else delete c.on; }),
  'e-check-del': redraw(el => { edit.checks.splice(Number(el.dataset.i), 1); }),
};
function addCheck(at) {
  const c = { id: L.uid(), title: '', done: false };
  edit.checks.splice(at, 0, c);
  app.render();
  document.getElementById(`e-c-${c.id}`)?.focus();
}

const grow = el => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; };
export const growAll = () => document.querySelectorAll('#e-note, .place-note').forEach(grow);

document.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'search') { query = el.value; $('#places').innerHTML = placesBody(); return; }
  if (el.dataset.placeNote) {
    const place = [...app.state.areas, ...app.state.projects].find(x => x.id === el.dataset.placeNote);
    place.note = el.value;
    save();
    return grow(el);
  }
  if (!edit) return;
  if (el.id === 'e-title') edit.title = el.value;
  else if (el.id === 'e-note') { edit.note = el.value; edit.typing = true; $('#e-links').innerHTML = linkChips(el.value); grow(el); }
  else if (el.dataset.check) edit.checks[el.dataset.check].title = el.value;
  else if (el.id === 'e-time') edit.time = el.value;
});
document.addEventListener('change', e => {
  if (!edit) return;
  if (e.target.id === 'e-date') { edit.date = e.target.value || null; edit.dated = true; app.render(); }
  if (e.target.id === 'e-every') { edit.every = e.target.value; app.render(); }
  if (e.target.id === 'e-home') { [edit.home, edit.section = ''] = e.target.value.split('#'); app.render(); }
});
document.addEventListener('keydown', e => {
  if (!edit || e.isComposing) return;
  if (e.key === 'Escape' || (e.key === 'Enter' && e.target.id === 'e-title')) { e.preventDefault(); finishEdit(e.key === 'Enter' && !edit.id && !!edit.title.trim()); }
  else if (e.key === 'Enter' && e.target.dataset.check) { e.preventDefault(); if (e.target.value.trim()) addCheck(Number(e.target.dataset.check) + 1); else e.target.blur(); }
});
