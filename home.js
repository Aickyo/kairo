// Accueil : un bandeau (score, prochain rendez-vous, prochaine étape), puis tâches, eau, météo et routines.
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

  const ahead = hide['home:agenda'] ? { whole: [], items: [] } : L.dayAhead(agenda.eventsOn(today), today, time);
  const busy = ahead.whole.length + ahead.items.length > 0;
  const later = hide['home:agenda'] ? null : L.nextMeeting(agenda.eventsOn, today, busy);
  const tiles = [hide['home:water'] ? '' : waterWidget(time), hide['home:weather'] ? '' : weatherWidget()].filter(Boolean);
  return `<div class="narrow home">${head(date, `${hello}${state.name ? ` ${esc(state.name)}` : ''}`)}
      ${busy ? poster(ahead, later, step, done, total) : `<section class="hero" aria-label="Journée : ${done} sur ${total}"><div class="hero-top"><strong class="score">${done}<span>/${total}</span></strong>${later ? soon(later) : ''}</div>${step}</section>`}
      ${notice(now, total)}
      ${hide['home:tasks'] ? '' : taskList(all.filter(o => o.kind === 'task'))}
      ${tiles.length ? `<div class="tiles n${tiles.length}" data-k="tiles">${tiles.join('')}</div>` : ''}
      ${hide['home:routines'] ? '' : routineStrip(all.filter(o => o.kind === 'routine'))}</div>`;
}

const title = (label, act, data, link) => `<div class="strip-head" data-k="h-${act}${esc(data)}"><h2>${label}</h2><button type="button" class="link" data-act="${act}"${data}>${link}</button></div>`;
const ml = n => `${n.toLocaleString('fr-FR')} ml`;

/* ---------- Eau ---------- */

function waterWidget(time) {
  const { state, today } = app, drunk = state.water[today] ?? 0, goal = state.waterGoal, glass = state.waterGlass;
  const part = Math.round(drunk / goal * 100), at = L.nextDrink(state, today, time);
  const advice = drunk >= goal || !at ? '' : at <= time ? "C'est l'heure d'un verre" : `Prochain vers ${at}`;
  return `<section class="water" aria-label="Eau"><div class="water-top"><span>Eau · ${part}&nbsp;%</span>${L.lastSip(state, today) ? `<button type="button" data-act="undrink" aria-label="Annuler le dernier ajout">${ICON.undo}</button>` : ''}</div>
    <button type="button" class="water-main" data-act="water" aria-label="${ml(drunk)} sur ${ml(goal)}. Voir le détail"><span class="cup"><span class="cup-in"><i data-fill="water" style="--p:${Math.min(100, part)}%"></i></span>
      <svg viewBox="0 0 70 160" preserveAspectRatio="none" aria-hidden="true"><path d="M3 3 12 157H58L67 3"/></svg></span>
      <span class="water-text"><strong>${ml(drunk)}</strong><b>${drunk >= goal ? 'Objectif atteint' : `${ml(goal - drunk)} restants`}</b><small>${advice}</small></span></button>
    <div class="water-add">${[glass, glass * 2].map((n, i) => `<button type="button" class="${i ? '' : 'main'}" data-act="drink" data-ml="${n}" aria-label="Ajouter ${n} ml">+${n}</button>`).join('')}</div></section>`;
}

/* ---------- Météo ---------- */

function weatherWidget() {
  const { place } = app.state, data = weather(place);
  if (!data) return `<button type="button" class="sky sky-cloud empty-sky" data-act="city"><b>${place ? `Météo indisponible (${esc(place.name)})` : 'Ajouter la météo de ta ville'}</b>${ICON.pin}</button>`;
  const { current: c, daily: d } = data, [kind, label] = describe(c.weather_code, c.is_day);
  return `<button type="button" class="sky sky-${c.is_day ? kind : 'night'}" data-act="weather" aria-label="Météo, ${esc(place.name)} : ${Math.round(c.temperature_2m)} degrés, ${label}. Voir le détail">
    <span class="sky-top"><b>${esc(place.name)}</b>${weatherIcon(c.weather_code, c.is_day)}</span>
    <span class="sky-main"><strong>${Math.round(c.temperature_2m)}°</strong><span><b>${label}</b><small>${Math.round(d.temperature_2m_min[0])}° / ${Math.round(d.temperature_2m_max[0])}°</small></span></span>
    <span class="sky-hours">${nextHours(data, 4).slice(1).map(h => `<span><small>${h.hour}</small>${weatherIcon(h.code, h.isDay)}<b>${h.temp}°</b></span>`).join('')}</span></button>`;
}

/* ---------- Agenda, dans le bandeau ---------- */

const openDay = day => `data-act="day" data-day="${day}"`;

const during = min => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, '0')}` : ''}`);
const dayName = ({ day, n }) => {
  if (n === 1) return 'Demain';
  const name = L.toDate(day).toLocaleDateString('fr-FR', n < 7 ? { weekday: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' });
  return name[0].toUpperCase() + name.slice(1);
};

// Rien aujourd'hui : le prochain rendez-vous tient sur une ligne, sous le score.
const soon = later => `<button type="button" class="glass soon" style="--c:${later.e.color}" ${openDay(later.day)}><i></i><span>${dayName(later)}, ${esc(later.e.title)}</span></button>`;

// La suite de la journée, sous son titre : « Demain aussi », « Jusqu'à vendredi » ou « Demain, Bureau ».
function after(event) {
  const { n, day, next } = L.dayRun(agenda.eventsOn, event, app.today);
  if (n > 1) return `Jusqu'${n < 7 ? 'à ' : 'au '}${L.toDate(day).toLocaleDateString('fr-FR', n < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long' })}`;
  return n ? 'Demain aussi' : next ? `Demain, ${esc(next.title)}` : 'Toute la journée';
}

// Une page par événement, on glisse de l'une à l'autre : le titre du jour (« Télétravail »),
// puis les rendez-vous à venir, puis le prochain d'un autre jour.
function poster({ whole, items }, later, step, done, total) {
  const { today } = app, first = items[0];
  const pill = first ? `<span class="page-pill glass" style="--c:${first.e.color}"><i></i><span>${first.wait ? first.e.time : 'En ce moment,'} ${esc(first.e.title)}</span></span>` : '';
  const pages = whole.map((e, i) => ({ e, day: today, when: "Aujourd'hui", hours: after(e), pill: i ? '' : pill }));
  pages.push(...items.map(({ e, wait }) => ({
    e, day: today, when: wait ? `Dans ${during(wait)}` : 'En ce moment',
    hours: e.first !== today ? (e.last === today && e.end ? `Jusqu'à ${e.end}` : 'Toute la journée') : e.end && e.last === today ? `${e.time} – ${e.end}` : e.time,
  })));
  if (later) pages.push({ e: later.e, day: later.day, when: dayName(later), hours: later.e.end && later.e.last === later.day ? `${later.e.time} – ${later.e.end}` : later.e.time });
  const page = ({ e, day, when, hours, pill = '' }) => `<button type="button" class="page" style="--c:${e.color}" data-key="${esc(`${day}|${e.id}`)}" ${openDay(day)}><span class="page-when">${when}</span><strong class="${e.title.length > 12 ? 'long' : ''}" style="--longest:${Math.min(16, Math.max(6, ...e.title.split(/[\s-]+/).map(w => w.length)))}">${esc(e.title)}</strong><span class="page-hours">${hours}</span>${pill}</button>`;
  const dots = pages.length < 2 ? '' : `<div class="dots">${pages.map((p, i) => `<button type="button" data-act="page" data-step="${i}" aria-label="Événement ${i + 1} sur ${pages.length}"><i></i></button>`).join('')}</div>`;
  return `<section class="hero poster" style="--c:${pages[0].e.color}" aria-label="Agenda du jour et prochaine étape">
      <span class="mini" role="img" aria-label="${done} sur ${total} fait"><i data-fill="score" style="--p:${total ? Math.round(done / total * 100) : 0}%"></i><b>${done}/${total}</b></span>
      <div class="pages">${pages.map(page).join('')}</div><div class="hero-stack">${dots}${step}</div></section>`;
}

let seen = null; // page choisie en glissant ; null : la première, donc toujours le prochain rendez-vous
const pagesOf = () => document.querySelector('.pages');

// Le fond prend la couleur de la page affichée.
function tint(box) {
  const i = Math.max(0, Math.min(box.children.length - 1, Math.round(box.scrollLeft / (box.clientWidth || 1)))), hero = box.closest('.hero');
  hero.style.setProperty('--c', box.children[i].style.getPropertyValue('--c'));
  hero.querySelectorAll('.dots button').forEach((d, n) => d.setAttribute('aria-current', n === i));
  return i;
}
export function onPageScroll(box) {
  const i = tint(box);
  seen = i ? box.children[i].dataset.key : null;
}
export function goToPage(i, behavior) {
  const box = pagesOf();
  box?.scrollTo({ left: i * box.clientWidth, behavior });
}
// Après un rendu, on retrouve la page que l'on regardait.
export function restorePage(fresh) {
  const box = pagesOf();
  if (fresh) seen = null;
  if (!box) return;
  const i = [...box.children].findIndex(p => p.dataset.key === seen);
  if (i > 0) box.scrollLeft = i * box.clientWidth;
  tint(box);
}

/* ---------- Routines : une ligne chacune, le rond se remplit au fil des prises ---------- */

const tone = time => (!time ? 'day' : time < '11:00' ? 'morning' : time < '17:00' ? 'day' : 'evening');

function routineStrip(list) {
  if (!list.length) return '';
  const { state, today } = app, groups = [...new Set(list.map(o => o.id))].map(id => list.filter(o => o.id === id));
  const data = o => `data-act="toggle" data-kind="routine" data-id="${esc(o.id)}" data-key="${esc(o.key)}" data-day="${today}" role="checkbox"`;
  const line = slots => {
    const o = slots[0], due = slots.filter(s => !s.skipped), done = due.filter(s => s.done).length, all = due.length > 0 && done === due.length;
    const next = due.find(s => !s.done) ?? slots.at(-1), n = L.streak(state, state.routines.find(r => r.id === o.id), today);
    const under = slots.length > 1 ? '' : `<small>${o.skipped ? "Pas aujourd'hui" : o.time || 'Dans la journée'}</small>`;
    return `<li class="row habit ${tone(o.time)}${all || !due.length ? ' done' : ''}" data-k="r-${esc(o.id)}" data-id="${esc(o.id)}" data-right="${due.some(s => !s.done) ? 'toggle' : 'reopen'}" data-left="skip"><div class="row-in">
      <button type="button" class="ring${all ? ' full' : ''}" ${data(next)} aria-checked="${all}" aria-label="${esc(o.title)}, ${done} sur ${due.length}"><i data-fill="r-${esc(o.id)}" style="--p:${due.length ? Math.round(done / due.length * 100) : 0}%">${ICON.check}</i></button>
      <div class="habit-text"><button type="button" class="row-text" data-act="edit" data-kind="routine" data-id="${esc(o.id)}"><b>${esc(o.title)}</b>${under}</button>
      ${slots.length > 1 ? `<div class="slots">${slots.map(s => `<button type="button" class="slot-pill ${tone(s.time)}${s.done ? ' on' : ''}${s.skipped ? ' skipped' : ''}" ${data(s)} aria-checked="${s.done}" aria-label="${esc(o.title)}, ${s.time || 'dans la journée'}${s.skipped ? ', passée' : ''}">${s.done ? ICON.check : ''}${s.time || 'Libre'}</button>`).join('')}</div>` : ''}</div>
      ${n > 1 ? `<span class="run"><b>${n}</b> jours de suite</span>` : ''}</div></li>`;
  };
  return `<section>${title(`Routines <span>${list.filter(o => o.done).length} sur ${list.filter(o => !o.skipped).length}</span>`, 'routines', '', 'Gérer')}<ul class="list">${groups.map(line).join('')}</ul></section>`;
}

/* ---------- Tâches ---------- */

function taskList(list) {
  if (!list.length) return '';
  const line = o => row(o, { aside: o.lateFrom && !o.done ? '<em>En retard</em>' : o.time });
  const open = list.filter(o => !o.done), closed = list.filter(o => o.done);
  return `<section>${title('Tâches', 'tab', ' data-tab="tasks"', 'Tout voir')}<ul class="list">${open.map(line).join('')}</ul>
    <form class="quick" data-k="quick"><span></span><input id="quick" name="quick" placeholder="Ajouter pour aujourd'hui" aria-label="Ajouter une tâche pour aujourd'hui" maxlength="200" autocomplete="off" enterkeyhint="done"></form>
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
