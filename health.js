// L'onglet Santé : les pas du jour, et le bonhomme en 3D qui avance vers son drapeau. Poids et distance tiennent en dessous.
// Une app web ne peut pas lire Santé : un raccourci copie le relevé, Kairo le colle. Le poids se note à la main. Tout reste sur l'appareil.
import * as L from './logic.js';
import { app, $, commit, toast } from './store.js';
import { head } from './parts.js';
import { calm, EASE } from './motion.js';

export const SHORTCUT = 'Mes pas';
export const count = n => n.toLocaleString('fr-FR');
export const kilos = n => n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const decimal = n => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
export const changeLabel = ({ since, by }) => `${by > 0 ? '+' : by < 0 ? '−' : ''}${by ? `${kilos(Math.abs(by))} kg` : 'Stable'} depuis ${since === L.addDays(app.today, -1) ? 'hier' : `le ${L.dayLabel(since, app.today).replace(/^\S+ /, '')}`}`;

const MEASURES = { weights: ['#ff8fc4', 30] };
const onPhone = /iPhone|iPad/.test(navigator.userAgent);
let avatar = null, loading = null, failed = false;

const readNote = () => {
  const { stepsAt } = app.state, d = new Date(stepsAt), day = L.dayKey(d);
  if (!stepsAt) return '';
  return ` · ${day === app.today ? `à ${L.nowTime(d)}` : `relevé : ${L.dayLabel(day, app.today).toLowerCase()}`}`;
};
const reached = () => Math.min(1, (app.state.steps[app.today] ?? 0) / app.state.stepGoal);
const seen = m => !app.state.hide[`health:${m}`];
export function spark(m) {
  const [color, length] = MEASURES[m], points = L.curve(app.state[m], app.today, length);
  if (points.length < 2) return '';
  const low = Math.min(...points.map(p => p.y)), high = Math.max(...points.map(p => p.y));
  return `<svg class="spark" viewBox="0 0 300 44" preserveAspectRatio="none" aria-hidden="true" style="--c:${color}"><path vector-effect="non-scaling-stroke" d="M${points.map(p => `${(4 + p.x * 292).toFixed(1)} ${high === low ? 22 : (39 - (p.y - low) / (high - low) * 34).toFixed(1)}`).join('L')}"/></svg>`;
}
// La distance n'apparaît qu'une fois lue ; poids et distance se masquent dans les réglages.
function others() {
  const { walks } = app.state, kg = L.lastWeight(app.state, app.today)?.kg, list = [];
  if (seen('weights')) list.push(['weight', 'Poids', kg === undefined ? 'Ajouter' : `${kilos(kg)} kg`]);
  if (seen('walks') && Object.keys(walks).length) list.push(['walks-week', 'Distance', walks[app.today] === undefined ? '–' : `${decimal(walks[app.today])} km`]);
  return list.map(([act, name, value]) => `<button type="button" data-act="${act}">${name} <b>${value}</b></button>`).join('');
}
const button = (act, label, white) => `<button type="button" class="quiet${white ? ' white' : ''}" data-act="${act}">${label}</button>`;

export function viewHealth() {
  const { steps, stepGoal, stepsAt } = app.state, n = steps[app.today], won = n >= stepGoal, known = n !== undefined;
  const note = failed ? `<div class="stage-note"><p>Ton bonhomme n'a pas pu se charger.</p>${button('avatar-retry', 'Réessayer')}</div>` : avatar ? '' : '<div class="stage-note"><p>Ton bonhomme arrive…</p></div>';
  const actions = stepsAt ? `${onPhone ? button('steps-run', 'Lire') : ''}${button('steps-paste', 'Coller mon relevé', true)}` : button('steps-guide', 'Préparer', true) + button('steps-paste', 'Coller mon relevé');
  return `<div class="narrow steps-page">${head('', 'Santé')}
    <button type="button" class="steps-now" data-act="steps-week" aria-label="${known ? `${count(n)} pas` : 'Pas du jour pas encore lus'} sur ${count(stepGoal)}. Voir les 7 derniers jours"><b id="steps-count"${known ? '' : ' class="unread"'}>${known ? count(n) : '–'}</b><span${won ? ' class="won"' : ''}>${won ? 'Objectif atteint' : `sur ${count(stepGoal)} pas`}${readNote()}</span></button>
    <div class="way"><div class="track">${note}<svg class="goal-flag" viewBox="0 0 34 70" aria-hidden="true"><path d="M4 3v67" stroke="#fff" stroke-width="4"/><path d="M6 5h26l-8 9 8 9H6z" fill="#7df0a8" stroke="none"/></svg><div class="path" data-fill="way" style="--p:${reached() * 100}%"><i></i></div></div></div>
    <div class="steps-do">${actions}</div><div class="others">${others()}</div></div>`;
}

// Après chaque rendu : le même bonhomme reprend sa place dans la page.
let at = null; // où il se tenait au rendu précédent
export function placeAvatar() {
  const track = $('#view .track');
  if (!track) return;
  if (!avatar) return void load();
  const { canvas } = avatar;
  if (!track.contains(canvas)) track.prepend(canvas);
  const wide = track.clientWidth, x = Math.round(Math.min(wide - 62, Math.max(34, reached() * wide)) - canvas.offsetWidth / 2), from = at;
  canvas.style.left = `${x}px`;
  at = x;
  if (from !== null && from !== x && !calm.matches) canvas.animate([{ left: `${from}px` }, { left: `${x}px` }], { duration: 1300, easing: EASE });
  avatar.set((app.state.steps[app.today] ?? 0) / app.state.stepGoal);
  avatar.start();
}
async function load() {
  if (loading || failed) return;
  loading = import('./avatar.js').then(m => m.createAvatar(calm));
  try { avatar = await loading; } catch { failed = true; }
  loading = null;
  if (app.tab === 'health') app.render();
}
// Un module qui a échoué n'est pas retéléchargé par le navigateur : on relance la page, sur cet onglet.
export function retryAvatar() {
  try { sessionStorage.setItem('kairo:tab', 'health'); } catch { /* on reviendra sur l'accueil */ }
  location.reload();
}

const WHY = {
  none: 'Je ne trouve pas de pas dans ce que tu as copié. Lance d\'abord le raccourci.',
  group: 'Plusieurs relevés pour un même jour. Dans le raccourci, choisis « Regrouper par : Jour ».',
};
// Renvoie true si des pas ont été lus.
export function takeSteps(text) {
  const { days, walks, why } = L.readSteps(text, app.today), before = app.state.steps[app.today] ?? 0;
  if (why) { toast(WHY[why]); return false; }
  L.keepSteps(app.state, { days, walks }, app.today, Date.now());
  commit();
  const now = app.state.steps[app.today];
  if (!Object.keys(days).length) toast('Distance ajoutée');
  else if (now === undefined) toast('Jours précédents ajoutés. Aucun pas lu pour aujourd\'hui.');
  else if (before < app.state.stepGoal && now >= app.state.stepGoal) toast('Objectif atteint, bravo !');
  else toast(`${count(now)} pas aujourd'hui`);
  climb(before, now ?? 0);
  return true;
}
function climb(from, to) {
  const start = performance.now();
  if (calm.matches || from === to) return;
  requestAnimationFrame(function next(now) {
    const el = $('#steps-count'), k = Math.min(1, Math.max(0, now - start) / 1100);
    if (!el || app.state.steps[app.today] !== to) return;
    el.textContent = count(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
    if (k < 1) requestAnimationFrame(next);
  });
}
export const runShortcut = () => { location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT)}`; };
