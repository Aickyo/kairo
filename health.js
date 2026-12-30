// L'onglet Santé : le bonhomme en 3D et, autour de lui, les pas, le poids, l'eau, la distance et le sommeil.
// Une app web ne peut pas lire Santé : un raccourci copie le relevé, Kairo le colle. Le poids se note à la main, l'eau est celle de l'accueil. Tout reste sur l'appareil.
import * as L from './logic.js';
import { app, $, commit, toast, ICON } from './store.js';
import { head } from './parts.js';
import { calm, EASE } from './motion.js';

export const SHORTCUT = 'Mes pas';
export const count = n => n.toLocaleString('fr-FR');
export const kilos = n => n.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const decimal = n => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
export const changeLabel = ({ since, by }) => `${by > 0 ? '+' : by < 0 ? '−' : ''}${by ? `${kilos(Math.abs(by))} kg` : 'Stable'} depuis ${since === L.addDays(app.today, -1) ? 'hier' : `le ${L.dayLabel(since, app.today).replace(/^\S+ /, '')}`}`;

const MEASURES = { nights: ['Sommeil', 'moon', '#ffd27a', 7], steps: ['Pas', 'footsteps', '#7df0d0', 7], weights: ['Poids', 'scale', '#ff8fc4', 30], water: ['Eau', 'drop', '#5cbcff', 7], walks: ['Distance', 'pin', '#b98cff', 7] };
const valuesOf = m => (m === 'nights' ? L.sleeps(app.state) : app.state[m]);
const water = () => app.state.water[app.today] ?? 0;
let picked = null, seen = null, shown = null, tall = 0; // rien de choisi à l'arrivée ; seen : le jour touché dans la semaine ; shown et tall : mesure et hauteur du rendu précédent
// La distance n'apparaît qu'une fois lue ; chaque mesure se masque dans les réglages.
const visible = () => Object.keys(MEASURES).filter(m => !app.state.hide[`health:${m}`] && (m !== 'walks' || Object.keys(app.state.walks).length));
export const current = () => (visible().includes(picked) ? picked : null);
export const choose = m => { picked = m; seen = null; };
// Le jour affiché en grand : aujourd'hui, ou l'un des six précédents.
export const dayShown = () => (seen && seen < app.today && seen >= L.addDays(app.today, -6) ? seen : app.today);
export const showDay = day => { seen = day === dayShown() ? null : day; };
// En revenant sur l'onglet, on repart du bonhomme seul.
export const unpick = () => { picked = waiting() ? 'steps' : null; seen = null; shown = null; tall = 0; };
// Raccourci lancé depuis Kairo : pendant dix minutes, on attend son relevé, même si l'iPhone a fermé Kairo entre-temps.
const WAIT = 'kairo:wait';
const setWait = on => { try { if (on) localStorage.setItem(WAIT, Date.now()); else localStorage.removeItem(WAIT); } catch { /* stockage indisponible */ } };
export const waiting = () => { try { return Math.abs(Date.now() - Number(localStorage.getItem(WAIT))) < 6e5; } catch { return false; } };
let avatar = null, loading = null, failed = false;

const readWhen = () => { const d = new Date(app.state.stepsAt), day = L.dayKey(d); return day === app.today ? L.nowTime(d) : L.dayLabel(day, app.today).toLowerCase(); };
const readLine = () => {
  const { stepsAt } = app.state, d = new Date(stepsAt), day = L.dayKey(d);
  if (!stepsAt) return 'Tes pas viendront de l\'app Santé';
  return day === app.today ? `Mis à jour à ${L.nowTime(d)}` : `Dernier relevé : ${L.dayLabel(day, app.today).toLowerCase()}`;
};

function bubble(m) {
  const [name, icon, color] = MEASURES[m], { steps, walks } = app.state, kg = L.lastWeight(app.state, app.today)?.kg;
  const night = app.state.nights[app.today], slept = night ? L.asleep(night) : 0, never = m === 'weights' ? kg === undefined : m === 'nights' && !Object.keys(app.state.nights).length;
  const value = { nights: night ? L.duration(slept) : never ? 'Ajouter' : 'À noter', steps: steps[app.today] === undefined ? '–' : count(steps[app.today]), weights: kg === undefined ? 'Ajouter' : `${kilos(kg)} kg`, walks: walks[app.today] === undefined ? '–' : `${decimal(walks[app.today])} km`, water: `${count(water())} ml` }[m];
  // La bulle se remplit jusqu'à l'objectif ; le poids n'en a pas, la distance seulement si on lui en donne un.
  const part = Math.min(100, Math.round(({ nights: slept / app.state.sleepGoal, steps: (steps[app.today] ?? 0) / app.state.stepGoal, water: water() / app.state.waterGoal, walks: app.state.walkGoal ? (walks[app.today] ?? 0) / app.state.walkGoal : 0 }[m] ?? 0) * 100));
  const fill = m === 'weights' ? '' : `<i data-fill="${m}" style="--p:${part}%"></i>`;
  // Le flottement reprend où il en était d'un rendu à l'autre.
  const phase = Math.round(performance.now() + { nights: 5500, steps: 0, weights: 4000, water: 2500, walks: 7000 }[m]) % 10000;
  return `<button type="button" class="bubble at-${m}${part === 100 ? ' full' : ''}" data-act="${never ? (m === 'nights' ? 'night' : 'weight') : 'health-pick'}" data-m="${m}" aria-pressed="${m === current()}" style="--c:${color};animation-delay:-${phase}ms">${fill}<small>${ICON[icon]}${name}</small><b${m === 'steps' && current() !== 'steps' ? ' id="steps-count"' : ''}>${value}</b></button>`;
}
export function spark(m) {
  const [, , color, length] = MEASURES[m], points = L.curve(app.state[m], app.today, length);
  if (points.length < 2) return '';
  const low = Math.min(...points.map(p => p.y)), high = Math.max(...points.map(p => p.y));
  return `<svg class="spark" viewBox="0 0 300 44" preserveAspectRatio="none" aria-hidden="true" style="--c:${color}"><path vector-effect="non-scaling-stroke" d="M${points.map(p => `${(4 + p.x * 292).toFixed(1)} ${high === low ? 22 : (39 - (p.y - low) / (high - low) * 34).toFixed(1)}`).join('L')}"/></svg>`;
}
const say = (m, n) => (n === undefined ? 'pas de mesure' : m === 'nights' ? L.duration(n) : m === 'walks' ? `${decimal(n)} km` : m === 'water' ? `${count(n)} ml` : `${count(n)} pas`);
// Sept jours en barres, à toucher : pleine couleur quand l'objectif est atteint.
function week(m, goal) {
  const values = valuesOf(m), { days } = L.stats(values, app.today), top = Math.max(goal, ...days.map(d => values[d] ?? 0)) || 1, on = dayShown();
  return `<div class="step-bars week" role="group" aria-label="7 derniers jours" style="--c:${MEASURES[m][2]};--goal:${goal / top * 100}%">${days.map(d => `<button type="button" data-act="health-day" data-day="${d}" aria-pressed="${d === on}" aria-label="${L.dayLabel(d, app.today)} : ${say(m, values[d])}" class="${(values[d] ?? 0) >= goal ? 'won' : ''}"><p${goal ? '' : ' class="free"'}><i style="height:${(values[d] ?? 0) / top * 100}%"></i></p><span>${L.DAYS[L.weekday(d)][0].toUpperCase()}</span></button>`).join('')}</div>`;
}
// Trois chiffres utiles par mesure.
function facts(m) {
  const { stepGoal, waterGoal, walkGoal, waterGlass, weights } = app.state, goal = { nights: app.state.sleepGoal, steps: stepGoal, water: waterGoal, walks: walkGoal }[m];
  if (m === 'weights') {
    const from = L.addDays(app.today, -30), list = Object.keys(weights).filter(d => d >= from && d <= app.today).map(d => weights[d]), change = L.weightChange(app.state, app.today);
    if (!list.length) return [];
    return [['Sur 30 jours', !change ? '–' : change.by ? `${change.by > 0 ? '+' : '−'}${kilos(Math.abs(change.by))} kg` : 'Stable'], ['Plus bas', `${kilos(Math.min(...list))} kg`], ['Plus haut', `${kilos(Math.max(...list))} kg`]];
  }
  const s = L.stats(valuesOf(m), app.today, goal), mean = s.mean === null ? null : m === 'steps' || m === 'nights' ? Math.round(s.mean) : m === 'water' ? Math.round(s.mean / 10) * 10 : s.mean;
  const average = [`Moyenne${s.trend ? ` <em>${s.trend > 0 ? '+' : '−'}${Math.abs(s.trend)} %</em>` : ''}`, mean === null ? '–' : m === 'nights' ? L.duration(mean) : m === 'steps' ? count(mean) : m === 'water' ? `${count(mean)} ml` : `${decimal(mean)} km`], wins = ['Objectif atteint', `${s.wins} jour${s.wins > 1 ? 's' : ''} sur 7`];
  if (m === 'nights') return [average, ['Coucher moyen', L.bedtime(app.state, app.today) ?? '–'], wins];
  if (m === 'steps') return [average, ['Record', s.best === null ? '–' : count(s.best)], wins];
  const left = Math.ceil((waterGoal - water()) / waterGlass);
  if (m === 'water') return [average, ['Encore à boire', left > 0 ? `${left} verre${left > 1 ? 's' : ''}` : 'Rien'], wins];
  return [average, ['Record', s.best === null ? '–' : `${decimal(s.best)} km`], walkGoal ? wins : ['Sur 7 jours', `${decimal(s.total)} km`]];
}
const factsRow = m => `<dl class="facts">${facts(m).map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>`;

function details(m) {
  const { steps, stepGoal, stepsAt, walks } = app.state, n = steps[app.today], last = L.lastWeight(app.state, app.today);
  if (m === 'weights') return { value: last ? `${kilos(last.kg)} kg` : '–', text: last ? `Pesée : ${L.dayLabel(last.day, app.today).toLowerCase()}` : 'Note ta première pesée' };
  const day = dayShown();
  if (day !== app.today) {
    const v = valuesOf(m)[day], goal = { nights: app.state.sleepGoal, steps: stepGoal, water: app.state.waterGoal, walks: app.state.walkGoal }[m], { bed, up } = app.state.nights[day] ?? {};
    const text = v === undefined ? 'pas de mesure' : m === 'nights' ? `de ${bed} à ${up}` : goal && v >= goal ? 'objectif atteint' : goal ? `sur ${say(m, goal)}` : 'à pied';
    return { value: v === undefined ? '–' : m === 'steps' ? count(v) : say(m, v), text: `${L.dayLabel(day, app.today)} · ${text}` };
  }
  const night = app.state.nights[app.today];
  if (m === 'nights') return { value: night ? L.duration(L.asleep(night)) : '–', text: night ? `De ${night.bed} à ${night.up}` : 'Nuit pas encore notée' };
  if (m === 'water') return { value: `${count(water())} ml`, text: water() >= app.state.waterGoal ? 'Objectif atteint' : `sur ${count(app.state.waterGoal)} ml` };
  if (m === 'walks') return { value: walks[app.today] === undefined ? '–' : `${decimal(walks[app.today])} km`, text: !app.state.walkGoal ? "à pied aujourd'hui" : walks[app.today] >= app.state.walkGoal ? 'Objectif atteint' : `sur ${app.state.walkGoal} km` };
  return { value: n === undefined ? '–' : count(n), text: n >= stepGoal ? 'Objectif atteint' : `sur ${count(stepGoal)} pas` };
}
const button = (act, label, white) => `<button type="button" class="quiet${white ? ' white' : ''}" data-act="${act}">${label}</button>`;

const drinks = () => `<button type="button" class="quiet white" data-act="drink" data-ml="${app.state.waterGlass}">+${app.state.waterGlass} ml</button>${L.lastSip(app.state, app.today) ? `<button type="button" class="quiet undo" data-act="undrink" aria-label="Annuler le dernier ajout">${ICON.undo}</button>` : ''}`;

export function viewHealth() {
  const { stepsAt } = app.state, m = current(), d = m && details(m), turn = m && !shown ? ' opening' : '';
  shown = m;
  const note = failed ? `<div class="stage-note"><p>Ton bonhomme n'a pas pu se charger.</p>${button('avatar-retry', 'Réessayer')}</div>` : avatar ? '' : '<div class="stage-note"><p>Ton bonhomme arrive…</p></div>';
  // Les pas : une seule commande. Discrète une fois le raccourci prêt, elle devient « Ajouter mes pas » au retour du raccourci.
  const wait = m === 'steps' && waiting(), first = m === 'steps' && !stepsAt && !wait;
  // Un jour passé est affiché : rien à ajouter, seulement revenir.
  const past = m && m !== 'weights' && !wait && dayShown() !== app.today, back = `<button type="button" class="update" data-act="health-now">${ICON.undo}<b>Revenir à aujourd'hui</b></button>`;
  const actions = past ? (m === 'nights' || m === 'water' ? button('health-now', "Revenir à aujourd'hui") : '') : m === 'nights' ? button('night', app.state.nights[app.today] ? 'Modifier ma nuit' : 'Noter ma nuit', true) : m === 'weights' ? button('weight', 'Noter mon poids', true) : m === 'water' ? drinks() : wait ? button('steps-paste', 'Ajouter mes pas', true) : first ? button('steps-guide', 'Préparer', true) + button('steps-update', 'Lire mes pas') : '';
  const foot = past ? (actions ? '' : back) : m === 'steps' && !wait && !first ? `<button type="button" class="update" data-act="steps-update" aria-label="Mettre à jour mes pas. ${readLine()}">${ICON.sync}<b>Mettre à jour</b>${readWhen()}</button>` : wait ? 'Touche ce bouton, puis « Coller » si ton iPhone le demande' : m === 'steps' || m === 'walks' ? readLine() : visible().length ? '' : 'Choisis tes mesures dans les réglages.';
  return `<div class="narrow steps-page${turn}${m ? ' picked' : ''}">${head('', 'Santé')}
    <div class="stage">${note}${visible().map(bubble).join('')}</div>
    ${m ? `<div class="measure"><button type="button" class="steps-now" data-act="health-more" aria-label="${MEASURES[m][0]} : ${d.value === '–' ? 'pas encore de mesure' : d.value}, ${d.text}. Voir le détail"><b${m === 'steps' && dayShown() === app.today ? ' id="steps-count"' : ''}>${d.value}</b><span>${d.text}</span></button>
    ${m === 'weights' ? spark(m) : week(m, { nights: app.state.sleepGoal, steps: app.state.stepGoal, water: app.state.waterGoal, walks: app.state.walkGoal }[m])}${factsRow(m)}</div>` : ''}${actions ? `<div class="steps-do">${actions}</div>` : ''}
    <div class="hint">${foot}</div></div>`;
}

// Après chaque rendu : le même bonhomme reprend sa place dans la page.
export function placeAvatar() {
  const stage = $('#view .stage');
  if (!stage) return;
  slide(stage);
  light();
  if (!avatar) return void load();
  if (!stage.contains(avatar.canvas)) stage.prepend(avatar.canvas);
  stage.style.setProperty('--drop', `${Math.round(avatar.drop() * .8)}px`); // les bulles le suivent
  // L'anneau suit la mesure et le jour regardés : l'eau, la nuit, sinon les pas. Le poids n'a pas d'objectif, il se vide.
  const { state } = app, day = dayShown(), night = state.nights[day];
  avatar.set({ weights: 0, nights: night ? L.asleep(night) / state.sleepGoal : 0, water: (state.water[day] ?? 0) / state.waterGoal }[current()] ?? (state.steps[day] ?? 0) / state.stepGoal);
  avatar.start();
}
// Fond (centre, bord) et lumières (principale, contour) selon le moment de la journée.
const SKY = {
  night: ['#2a2d5c', '#0f1026', '#e9e8ff', '#b9b6ff'], morning: ['#a9626b', '#2d1d3a', '#ffe6cf', '#ffc09c'],
  day: ['#3f79ab', '#12263f', '#fff8ee', '#d3eaff'], evening: ['#8d4687', '#21133a', '#ffe0cf', '#ffa6c6'],
};
const HERE = { lat: 48.94, lon: 2.61 }; // sans ville choisie pour la météo : Villeparisis
export function light() {
  const stage = $('#view .stage'), now = new Date();
  if (!stage) return;
  const parts = Object.entries(L.daylight(now.getHours() * 60 + now.getMinutes(), L.sun(now, app.state.place ?? HERE)));
  const mix = i => `#${[1, 3, 5].map(at => Math.round(parts.reduce((sum, [name, k]) => sum + parseInt(SKY[name][i].slice(at, at + 2), 16) * k, 0)).toString(16).padStart(2, '0')).join('')}`;
  stage.style.setProperty('--in', mix(0));
  stage.style.setProperty('--out', mix(1));
  avatar?.light(mix(2), mix(3));
}
// Le chiffre s'ouvre ou se ferme : la scène change de hauteur d'un coup, puis tout glisse à sa place sans redessiner le bonhomme.
function slide(stage) {
  const from = tall, to = tall = stage.offsetHeight, time = { duration: 380, easing: EASE };
  if (!from || !to || from === to || calm.matches) return;
  for (const b of stage.querySelectorAll('.bubble')) b.animate([{ translate: `0 ${Math.round(b.offsetTop * (from / to - 1))}px` }, { translate: '0 0' }], time);
  avatar?.canvas.animate([{ transform: `scale(${from / to})` }, { transform: 'none' }], time);
}
function load() {
  if (failed) return null;
  return loading ??= import('./avatar.js').then(m => m.createAvatar(calm)).then(a => { avatar = a; }, () => { failed = true; }).then(() => {
    loading = null;
    if (app.tab === 'health') app.render();
  });
}
// Déjà téléchargé une fois ? Son moteur se prépare pendant que l'accueil est au repos : l'onglet Santé s'ouvre plus vite.
export async function warmAvatar() {
  if (avatar || loading || failed || !('caches' in window)) return;
  if (await caches.match(new URL('3d/bonhomme.glb?2', import.meta.url).href).catch(() => null)) import('./avatar.js').catch(() => {});
}
// Le bonhomme prêté à une feuille (le bilan de la semaine) ; sans lui, sa place disparaît.
export async function lendAvatar(stage, part) {
  if (!avatar) await load();
  if (!stage.isConnected) return;
  if (!avatar) return stage.remove();
  stage.prepend(avatar.canvas);
  light();
  avatar.set(part);
  avatar.start();
}
// Un module qui a échoué n'est pas retéléchargé par le navigateur : on relance la page, sur cet onglet.
export function retryAvatar() {
  try { sessionStorage.setItem('kairo:tab', 'health'); } catch { /* on reviendra sur l'accueil */ }
  location.reload();
}

// Renvoie '' si les pas du jour sont là, sinon ce qui a manqué : 'none', 'group' ou 'today' (d'autres jours ont été lus).
export function takeSteps(text) {
  const { days, walks, why } = L.readSteps(text, app.today), before = app.state.steps[app.today] ?? 0;
  if (why) return why;
  setWait(false);
  choose(['weights', 'water', 'nights'].includes(current()) ? 'steps' : current());
  L.keepSteps(app.state, { days, walks }, app.today, Date.now());
  commit();
  const now = app.state.steps[app.today];
  if (!Object.keys(days).length) toast('Distance ajoutée');
  else if (days[app.today] === undefined) return 'today';
  else if (before < app.state.stepGoal && now >= app.state.stepGoal) toast('Objectif atteint, bravo !');
  else toast(`${count(now)} pas aujourd'hui`);
  climb(before, now ?? 0);
  return '';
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
export const runShortcut = () => {
  setWait(true);
  app.render();
  location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT)}`;
};
