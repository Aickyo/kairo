// L'onglet Pas : le bonhomme en 3D, les pas du jour et le collage du relevé fait par l'app Raccourcis.
// Une app web ne peut pas lire Santé : le raccourci copie les pas, Kairo les colle. Tout reste sur l'appareil.
import * as L from './logic.js';
import { app, $, commit, toast } from './store.js';
import { head } from './parts.js';
import { calm } from './motion.js';

export const SHORTCUT = 'Mes pas';
export const count = n => n.toLocaleString('fr-FR');
const onPhone = /iPhone|iPad/.test(navigator.userAgent);
let avatar = null, loading = null, failed = false;

const readLine = () => {
  const { stepsAt } = app.state, d = new Date(stepsAt), day = L.dayKey(d);
  if (!stepsAt) return 'Tes pas viendront de l\'app Santé';
  return day === app.today ? `Mis à jour à ${L.nowTime(d)}` : `Dernier relevé : ${L.dayLabel(day, app.today).toLowerCase()}`;
};

export function viewSteps() {
  const { steps, stepGoal, stepsAt } = app.state, n = steps[app.today];
  return `<div class="narrow steps-page">${head('', 'Pas')}
    <div class="stage">${failed ? '<div class="stage-note"><p>Ton bonhomme n\'a pas pu se charger.</p><button type="button" class="quiet" data-act="avatar-retry">Réessayer</button></div>' : avatar ? '' : '<div class="stage-note"><p>Ton bonhomme arrive…</p></div>'}</div>
    <button type="button" class="steps-now" data-act="steps-week" aria-label="${n === undefined ? 'Pas du jour pas encore lus' : `${count(n)} pas`} sur ${count(stepGoal)}. Voir les 7 derniers jours"><b id="steps-count">${n === undefined ? '–' : count(n)}</b><span>${n >= stepGoal ? 'Objectif atteint' : `sur ${count(stepGoal)} pas`}</span></button>
    <div class="steps-do">${stepsAt ? `${onPhone ? '<button type="button" class="quiet" data-act="steps-run">Lire mes pas</button>' : ''}<button type="button" class="quiet white" data-act="steps-paste">Coller mes pas</button>` : '<button type="button" class="quiet white" data-act="steps-guide">Préparer</button><button type="button" class="quiet" data-act="steps-paste">Coller mes pas</button>'}</div>
    <p class="hint">${readLine()}</p></div>`;
}

// Après chaque rendu : le même bonhomme reprend sa place dans la page.
export function placeAvatar() {
  const stage = $('#view .stage');
  if (!stage) return;
  if (!avatar) return void load();
  if (!stage.contains(avatar.canvas)) stage.replaceChildren(avatar.canvas);
  avatar.set((app.state.steps[app.today] ?? 0) / app.state.stepGoal);
  avatar.start();
}
async function load() {
  if (loading || failed) return;
  loading = import('./avatar.js').then(m => m.createAvatar(calm));
  try { avatar = await loading; } catch { failed = true; }
  loading = null;
  if (app.tab === 'steps') app.render();
}
// Un module qui a échoué n'est pas retéléchargé par le navigateur : on relance la page, sur cet onglet.
export function retryAvatar() {
  try { sessionStorage.setItem('kairo:tab', 'steps'); } catch { /* on reviendra sur l'accueil */ }
  location.reload();
}

const WHY = {
  none: 'Je ne trouve pas de pas dans ce que tu as copié. Lance d\'abord le raccourci.',
  group: 'Plusieurs relevés pour un même jour. Dans le raccourci, choisis « Regrouper par : Jour ».',
};
// Renvoie true si des pas ont été lus.
export function takeSteps(text) {
  const { days, why } = L.readSteps(text, app.today), before = app.state.steps[app.today] ?? 0;
  if (why) { toast(WHY[why]); return false; }
  L.keepSteps(app.state, days, app.today, Date.now());
  commit();
  const now = app.state.steps[app.today];
  if (now === undefined) toast('Jours précédents ajoutés. Aucun pas lu pour aujourd\'hui.');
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
