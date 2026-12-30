// Accueil : un bandeau (score, prochain rendez-vous, prochaine étape), puis tâches, eau, météo et routines.
import { triable } from './tri.js';
import { inbox } from './push.js';
import * as L from './logic.js';
import { app, esc, ICON } from './store.js';
import * as agenda from './agenda.js';
import { weather, weatherIcon, describe } from './weather.js';
import { row, head, fold } from './parts.js';
import { trainBoard } from './train.js';
import { countStrip } from './count.js';
import { THEMES, feastOn, nextFeasts, garland } from './feast.js';

// app.feast : un thème regardé en avance depuis les réglages.
export function feastNow() {
  if (app.feast) return { theme: app.feast, wish: nextFeasts(app.today).find(f => f.theme === app.feast)?.wish ?? '', line: `Aperçu : ${THEMES[app.feast].name}` };
  return app.state.hide.feasts ? { theme: '', wish: '', line: '' } : feastOn(app.today);
}

// Les anniversaires ont leur carte : dans le bandeau, ils cacheraient le titre du jour.
const meetings = day => agenda.eventsOn(day).filter(e => app.state.hide['home:birthdays'] || !e.allDay || !L.isBirthday(e));

export function viewToday() {
  const { state, today } = app, { hide } = state;
  const now = new Date(), time = L.nowTime(now);
  const all = L.occurrences(state, today, today);
  const { done, total } = L.progress(state, today, today);
  const next = L.nextStep(all, time);
  const feast = feastNow(), hang = feast.theme ? garland(feast.theme) : '';
  const hello = feast.wish || (now.getHours() >= 18 || now.getHours() < 5 ? 'Bonsoir' : 'Bonjour');
  const date = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  const step = next
    ? `<div class="glass step"><button type="button" class="glass-text" data-act="edit" data-kind="${next.kind}" data-id="${esc(next.id)}"><span class="spectrum">${next.lateFrom ? 'En retard' : next.time || "Aujourd'hui"}</span><b>${esc(next.title)}</b></button>
        <button type="button" class="go" data-act="toggle" data-kind="${next.kind}" data-id="${esc(next.id)}" data-key="${esc(next.key)}" data-day="${today}" aria-label="C'est fait : ${esc(next.title)}">${ICON.check}</button></div>`
    : `<div class="glass step"><div class="glass-text"><span class="spectrum">${total ? 'Tout est coché' : 'Rien de prévu'}</span><b>${total ? 'Journée bouclée' : 'Ta journée est libre'}</b></div></div>`;

  const ahead = hide['home:agenda'] ? { whole: [], items: [] } : L.dayAhead(meetings(today), today, time);
  const busy = ahead.whole.length + ahead.items.length > 0;
  const later = hide['home:agenda'] ? null : L.nextMeeting(meetings, today, busy);
  const tiles = [hide['home:water'] ? '' : waterWidget(time), hide['home:weather'] ? '' : weatherWidget()].filter(Boolean);
  return `<div class="narrow home">${head(feast.line ? `${date} · <b class="spectrum">${feast.line}</b>` : date, `${hello}${state.name ? ` ${esc(state.name)}` : ''}`, inbox().length ? `<button type="button" class="round bell" data-act="push-in" aria-label="Notifications : ${inbox().length}">${ICON.bell}<b>${inbox().length}</b></button>` : '')}
      ${busy ? poster(ahead, later, step, done, total, hang) : `<section class="hero" aria-label="Journée : ${done} sur ${total}">${hang}<div class="hero-top"><strong class="score">${done}<span>/${total}</span></strong>${later ? soon(later) : ''}</div>${step}</section>`}
      ${countStrip()}
      ${notice(now)}
      ${hide['home:tasks'] ? '' : taskList(all.filter(o => o.kind === 'task'))}
      ${tiles.length ? `<div class="tiles n${tiles.length}" data-k="tiles">${tiles.join('')}</div>` : ''}
      ${hide['home:rer'] ? '' : trainBoard()}
      ${hide['home:routines'] ? '' : routineStrip(all.filter(o => o.kind === 'routine'), time)}</div>`;
}

const title = (label, act, data, link) => `<div class="strip-head" data-k="h-${act}${esc(data)}"><h2>${label}</h2><button type="button" class="link" data-act="${act}"${data}>${link}</button></div>`;
const ml = n => `${n.toLocaleString('fr-FR')} ml`;

/* ---------- Eau ---------- */

function waterWidget(time) {
  const { state, today } = app, drunk = state.water[today] ?? 0, goal = state.waterGoal, glass = state.waterGlass;
  const part = Math.round(drunk / goal * 100), at = L.nextDrink(state, today, time);
  const under = drunk >= goal ? 'Objectif atteint' : at && at <= time ? "C'est l'heure d'un verre" : `sur ${ml(goal)}`;
  return `<section class="water" aria-label="Eau">
    <button type="button" class="water-main" data-act="water" aria-label="${ml(drunk)} sur ${ml(goal)}. Voir le détail"><span class="water-text"><small>Eau · ${part}&nbsp;%</small><strong>${ml(drunk)}</strong><b>${under}</b></span>
      <span class="cup"><span class="cup-in"><i data-fill="water" style="--p:${Math.min(100, part)}%"></i></span><svg viewBox="0 0 70 130" preserveAspectRatio="none" aria-hidden="true"><path d="M3 3 12 127H58L67 3"/></svg></span></button>
    <div class="water-add"><button type="button" class="main" data-act="drink" data-ml="${glass}">+${glass} ml</button>${L.lastSip(state, today) ? `<button type="button" class="undo" data-act="undrink" aria-label="Annuler le dernier ajout">${ICON.undo}</button>` : ''}</div></section>`;
}

/* ---------- Météo ---------- */

function weatherWidget() {
  const { place } = app.state, data = weather(place);
  if (!data) return `<button type="button" class="sky sky-cloud empty-sky" data-act="city"><b>${place ? `Météo indisponible (${esc(place.name)})` : 'Ajouter la météo de ta ville'}</b>${ICON.pin}</button>`;
  const { current: c, daily: d } = data, [kind, label] = describe(c.weather_code, c.is_day);
  return `<button type="button" class="sky sky-${c.is_day ? kind : 'night'}" data-act="weather" aria-label="Météo, ${esc(place.name)} : ${Math.round(c.temperature_2m)} degrés, ${label}. Voir le détail">
    <span class="sky-top"><b>${esc(place.name)}</b>${weatherIcon(c.weather_code, c.is_day)}</span>
    <span class="sky-main"><strong>${Math.round(c.temperature_2m)}°</strong><span><b>${label}</b><small>${Math.round(d.temperature_2m_min[0])}° / ${Math.round(d.temperature_2m_max[0])}°</small></span></span></button>`;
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
  const { n, day, next } = L.dayRun(meetings, event, app.today);
  if (n > 1) return `Jusqu'${n < 7 ? 'à ' : 'au '}${L.toDate(day).toLocaleDateString('fr-FR', n < 7 ? { weekday: 'long' } : { day: 'numeric', month: 'long' })}`;
  return n ? 'Demain aussi' : next ? `Demain, ${esc(next.title)}` : 'Toute la journée';
}

// Une page par événement, on glisse de l'une à l'autre : le titre du jour (« Télétravail »),
// puis les rendez-vous à venir, puis le prochain d'un autre jour. Une demi-heure avant, et tant qu'il dure,
// un rendez-vous passe devant : le titre du jour devient la petite ligne en dessous.
let ahead = '', jump = false;
function poster({ whole, items }, later, step, done, total, hang) {
  const { today } = app, up = L.upfront(items, today), rest = items.filter(i => i !== up), first = rest[0];
  // Il vient de passer devant : on y revient, même si une autre page était affichée.
  if ((up?.e.id ?? '') !== ahead) { ahead = up?.e.id ?? ''; jump = !!up; if (up) seen = null; }
  const pill = first ? `<span class="page-pill glass" style="--c:${first.e.color}"><i></i><span>${first.wait ? first.e.time : 'En ce moment,'} ${esc(first.e.title)}</span></span>` : '';
  const timed = ({ e, wait }) => ({
    e, day: today, when: wait ? `Dans ${during(wait)}` : 'En ce moment',
    hours: e.first !== today ? (e.last === today && e.end ? `Jusqu'à ${e.end}` : 'Toute la journée') : e.end && e.last === today ? `${e.time} – ${e.end}` : e.time,
  });
  const pages = whole.map((e, i) => ({ e, day: today, when: "Aujourd'hui", hours: after(e), pill: i ? '' : pill }));
  if (up) pages.unshift({ ...timed(up), up: true, pill: whole[0] ? `<span class="page-pill glass" style="--c:${whole[0].color}"><i></i><span>${esc(whole[0].title)}</span></span>` : '' });
  pages.push(...rest.map(timed));
  if (later) pages.push({ e: later.e, day: later.day, when: dayName(later), hours: later.e.end && later.e.last === later.day ? `${later.e.time} – ${later.e.end}` : later.e.time });
  const page = ({ e, day, when, hours, pill = '', up: front }) => `<button type="button" class="page${front ? ' up' : ''}" style="--c:${e.color}" data-key="${esc(`${day}|${e.id}`)}" ${openDay(day)}><span class="page-when">${when}</span><strong class="${e.title.length > 12 ? 'long' : ''}" style="--longest:${Math.min(16, Math.max(6, ...e.title.split(/[\s-]+/).map(w => w.length)))}">${esc(e.title)}</strong><span class="page-hours">${hours}</span>${pill}</button>`;
  const dots = pages.length < 2 ? '' : `<div class="dots">${pages.map((p, i) => `<button type="button" data-act="page" data-step="${i}" aria-label="Événement ${i + 1} sur ${pages.length}"><i></i></button>`).join('')}</div>`;
  return `<section class="hero poster" style="--c:${pages[0].e.color}" aria-label="Agenda du jour et prochaine étape">${hang}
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
  if (jump) box.scrollLeft = 0;
  jump = false;
  const i = [...box.children].findIndex(p => p.dataset.key === seen);
  if (i > 0) box.scrollLeft = i * box.clientWidth;
  tint(box);
}

/* ---------- Routines : un anneau chacune, un arc par prise ---------- */

const tone = time => (!time ? 'day' : time < '11:00' ? 'morning' : time < '17:00' ? 'day' : 'evening');

const TONES = { morning: '#ffb347', day: '#5cc8f2', evening: '#b39bff' };

// Les prises autour de l'anneau : pleines une fois faites, grises si on les passe.
function arcs(slots) {
  const part = 100 / slots.length, gap = slots.length > 1 ? 2.5 : 0;
  return `conic-gradient(${slots.map((s, i) => {
    const color = TONES[tone(s.time)], from = i * part, to = from + part;
    return `#0000 ${from}% ${from + gap}%, ${s.skipped ? '#3a3a42' : s.done ? color : `color-mix(in srgb, ${color} 28%, #000)`} ${from + gap}% ${to - gap}%, #0000 ${to - gap}% ${to}%`;
  }).join(', ')})`;
}

let opened = ''; // routine dont on voit toutes les prises
export const showDoses = id => { opened = opened === id ? '' : id; };

function routineStrip(list, time) {
  if (!list.length) return '';
  const groups = [...new Set(list.map(o => o.id))].map(id => list.filter(o => o.id === id));
  const ring = slots => {
    const due = slots.filter(s => !s.skipped), done = due.filter(s => s.done).length, full = due.length > 0 && done === due.length;
    const o = L.nextStep(slots, time) ?? due.at(-1) ?? slots.at(-1), state = full ? 'terminée' : due.length ? `${done} sur ${due.length}, ${o.time || 'dans la journée'}` : "pas aujourd'hui";
    // Une seule prise : on coche l'anneau. Plusieurs : il ouvre la liste, pour cocher et décocher chacune.
    const many = slots.length > 1, act = many ? `data-act="doses" data-id="${esc(o.id)}" aria-expanded="${opened === o.id}"` : `data-act="toggle" data-kind="routine" data-id="${esc(o.id)}" data-key="${esc(o.key)}" data-day="${app.today}" role="checkbox" aria-checked="${full}"`;
    return `<li class="habit ${tone(o.time)}${full ? ' full' : ''}${due.length ? '' : ' off'}${many && opened === o.id ? ' open' : ''}" data-k="r-${esc(o.id)}">
      <button type="button" class="orb" ${act} aria-label="${esc(o.title)}, ${state}"><i style="background:${arcs(slots)}"></i>${full ? ICON.check : `<span>${due.length ? o.time || 'Libre' : 'Repos'}</span>`}</button>
      <button type="button" class="habit-name" data-act="edit" data-kind="routine" data-id="${esc(o.id)}"><span>${esc(o.title)}</span></button></li>`;
  };
  const cols = groups.length < 5 ? groups.length : groups.length < 7 ? 3 : 4, items = groups.map(ring), at = groups.findIndex(g => g[0].id === opened && g.length > 1);
  if (at >= 0) items.splice(Math.ceil((at + 1) / cols) * cols, 0, doses(groups[at]));
  return `<section>${title(`Routines <span>${list.filter(o => o.done).length} sur ${list.filter(o => !o.skipped).length}</span>`, 'routines', '', 'Gérer')}<ul class="habits" style="--n:${cols}">${items.join('')}</ul></section>`;
}

const doses = slots => `<li class="doses" data-k="doses-${esc(slots[0].id)}">${slots.map(s => `<button type="button" class="dose ${tone(s.time)}${s.done ? ' on' : ''}${s.skipped ? ' skipped' : ''}" data-act="toggle" data-kind="routine" data-id="${esc(s.id)}" data-key="${esc(s.key)}" data-day="${app.today}" role="checkbox" aria-checked="${s.done}" aria-label="${esc(s.title)}, ${s.time || 'dans la journée'}${s.skipped ? ', passée' : ''}">${s.done ? ICON.check : ''}${s.time || 'Libre'}</button>`).join('')}</li>`;

/* ---------- Tâches ---------- */

// Tout est coché : la liste quitte l'accueil. Les tâches terminées restent dans l'onglet Tâches.
function taskList(list) {
  if (list.every(o => o.done)) return '';
  const line = o => row(o, { aside: o.lateFrom && !o.done ? '<em>En retard</em>' : o.time });
  const open = list.filter(o => !o.done), closed = list.filter(o => o.done);
  return `<section>${title('Tâches', 'tab', ' data-tab="tasks"', 'Tout voir')}<ul class="list">${open.map(line).join('')}</ul>
    <form class="quick" data-k="quick"><span></span><input id="quick" name="quick" placeholder="Ajouter pour aujourd'hui" aria-label="Ajouter une tâche pour aujourd'hui" maxlength="200" autocomplete="off" enterkeyhint="done"></form>
    ${closed.length ? fold('fait', 'Terminées', closed.length, closed.map(line).join('')) : ''}</section>`;
}

const weekHasData = w => w.total + w.tasksDone > 0 || w.night !== null;
// Une seule proposition à la fois : le bilan de la semaine (dimanche soir, lundi), puis la copie de sauvegarde, puis un horaire à décaler.
function notice(now) {
  const { state, today } = app, end = L.weekEnd(today);
  if ((L.weekday(today) ? L.weekday(today) === 1 : now.getHours() >= 18) && state.reviews.week !== end && weekHasData(L.weekReview(state, end))) return `<button type="button" class="notice week-card" data-act="review-week"><span><b>Ta semaine est prête</b><small>Tâches, routines et sommeil</small></span>${ICON.next}</button>`;
  const late = triable();
  if (late) return `<button type="button" class="notice" data-act="tri-open"><span><b>${late} tâches en retard</b><small>Les trier en une minute</small></span>${ICON.next}</button>`;
  if (L.backupDue(state, today)) return `<div class="notice"><span><b>Sauvegarder Kairo</b><small>${state.backup.last ? `Dernière copie il y a ${L.daysSince(state.backup.last, today)} jours` : 'Aucune copie pour l\'instant'}</small></span><button type="button" class="round" data-act="backup-later" aria-label="Plus tard">${ICON.close}</button>
    <button type="button" class="quiet white" data-act="backup">Enregistrer</button></div>`;
  const s = L.suggestion(state, today);
  return s ? `<div class="notice"><b>Décaler « ${esc(s.title)} » à ${s.to} ?</b><button type="button" class="round" data-act="dismiss" aria-label="Non merci">${ICON.close}</button>
    <button type="button" class="round white" data-act="accept" aria-label="Décaler de ${s.from} à ${s.to}">${ICON.check}</button></div>` : '';
}
