// Logique pure de Kairo : aucune dépendance au navigateur, testée dans tests/logic.test.mjs.
// Les jours sont des clés locales « AAAA-MM-JJ », les heures des chaînes « HH:MM » ('' = dans la journée).

export const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const EVERY_DAY = [1, 2, 3, 4, 5, 6, 0];

const pad = n => String(n).padStart(2, '0');
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- Dates ---------- */

export const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// Midi évite les surprises de changement d'heure.
export const toDate = day => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 12); };
export const addDays = (day, n) => { const d = toDate(day); d.setDate(d.getDate() + n); return dayKey(d); };
export const weekday = day => toDate(day).getDay();
export const toMinutes = time => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
export const toTime = min => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
export const nowTime = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export function dayLabel(day, today) {
  if (day === today) return "Aujourd'hui";
  if (day === addDays(today, 1)) return 'Demain';
  if (day === addDays(today, -1)) return 'Hier';
  const d = toDate(day);
  const year = day.slice(0, 4) === today.slice(0, 4) ? '' : ` ${d.getFullYear()}`;
  return `${DAYS[d.getDay()].slice(0, 3)}. ${d.getDate()} ${MONTHS[d.getMonth()]}${year}`;
}

/* ---------- État ---------- */

const starterAreas = () => [
  { id: 'd-perso', title: 'Personnel & quotidien' }, { id: 'd-achats', title: 'Achats & envies' }, { id: 'd-voyages', title: 'Voyages & loisirs' },
];
const starterProjects = () => [{ id: 'p-acheter', title: 'À acheter', area: 'd-achats' }, { id: 'p-vendre', title: 'À vendre', area: 'd-achats' }];

// Icônes d'un domaine : celle choisie, sinon une devinée d'après son nom.
export const AREA_ICONS = { home: 'Maison', basket: 'Achats', plane: 'Voyage', work: 'Travail', people: 'Famille et amis', health: 'Santé', wallet: 'Argent', car: 'Voiture', book: 'Études', tools: 'Travaux', gift: 'Cadeau', star: 'Étoile' };
const GUESSES = [['basket', /achat|course|envie|shopping/], ['plane', /voyage|vacance|loisir|sortie/], ['work', /travail|boulot|bureau|pro\b|client/], ['people', /famille|ami|enfant/], ['health', /sante|sport|bien-etre/],
  ['wallet', /argent|budget|finance|banque|admin|papier/], ['car', /voiture|auto|moto|garage/], ['book', /etude|cours|lecture|livre|ecole/], ['tools', /travaux|brico|jardin/], ['gift', /cadeau|noel|anniversaire/], ['home', /maison|appart|perso|quotidien|menage/]];
export function areaIcon({ icon, title }) {
  if (Object.hasOwn(AREA_ICONS, icon ?? '')) return icon;
  const name = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return GUESSES.find(([, words]) => words.test(name))?.[0] ?? 'star';
}

// task.home : identifiant d'un domaine ou d'un projet, '' si elle n'est dans aucune liste.
export const emptyState = () => ({
  v: 2, name: '', ready: false, areas: starterAreas(), projects: starterProjects(),
  routines: [], tasks: [], done: {}, skips: {}, dismissed: {}, reviews: { day: '', week: '' },
  muted: [], // rappels à venir supprimés un par un : { id, at }
  later: [], // rappels remis à plus tard : { day, key, at }
  water: {}, sips: { day: '', list: [] }, waterGoal: 1500, waterGlass: 250, // en millilitres
  place: null, // ville de la météo : { name, lat, lon }
  steps: {}, stepGoal: 10000, stepsAt: 0, // pas par jour, objectif, moment du dernier relevé
  walks: {}, walkGoal: 0, weights: {}, // kilomètres et kilos, par jour ; walkGoal à 0 : pas d'objectif
  nights: {}, sleepGoal: 480, aisles: {}, // aisles : rayon choisi à la main pour un article ; { bed, up } rangé au jour du lever ; objectif en minutes
  backup: { last: '', later: '' }, // jour de la dernière copie, et du dernier « plus tard »
  pushBefore: 15, // minutes entre la notification et le rendez-vous
  morningAt: null, // résumé du matin, en minutes depuis minuit ; null : l'heure de la routine du lever
  eveningAt: 20, // heure à partir de laquelle s'ouvre la fenêtre du soir
  counts: [], // comptes à rebours : { id, title, date, cal } ; cal : l'événement vient de l'agenda
  hide: {}, closed: {}, // ce que l'utilisateur a masqué ou replié
});

const clamp = (n, min, max, fallback) => (Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback);
// Les ajouts du jour sont gardés un par un, pour annuler le dernier et proposer l'heure du suivant.
export function drink(state, day, ml, time = '') {
  const before = state.water[day] ?? 0;
  state.water[day] = clamp(before + ml, 0, 20000, 0);
  if (state.sips.day !== day) state.sips = { day, list: [] };
  if (state.water[day] !== before) state.sips.list.push({ ml: state.water[day] - before, time });
}
export const lastSip = (state, day) => (state.sips.day === day ? state.sips.list.at(-1) : undefined);
export function undrink(state, day) {
  const sip = lastSip(state, day);
  if (!sip) return;
  state.sips.list.pop();
  state.water[day] = clamp((state.water[day] ?? 0) - sip.ml, 0, 20000, 0);
}
// Répartit ce qui reste à boire entre le dernier verre (ou 8 h) et 21 h.
export function nextDrink(state, day, time) {
  const left = state.waterGoal - (state.water[day] ?? 0), end = 21 * 60;
  if (left <= 0 || toMinutes(time) >= end) return '';
  const last = state.sips.day === day ? state.sips.list.findLast(s => s.ml > 0)?.time : '';
  const from = last ? toMinutes(last) : 8 * 60;
  return toTime(Math.min(end, Math.round((from + (end - from) / Math.ceil(left / state.waterGlass)) / 5) * 5));
}
export function setWater(state, key, by) {
  if (key === 'stepGoal') state.stepGoal = clamp(state.stepGoal + by, 1000, 50000, 10000);
  else if (key === 'sleepGoal') state.sleepGoal = clamp(state.sleepGoal + by, 240, 720, 480);
  else if (key === 'eveningAt') state.eveningAt = clamp(state.eveningAt + by, 17, 23, 20);
  else if (key === 'morningAt') state.morningAt = clamp(toMinutes(morningTime(state, dayKey(new Date()))) + by, 240, 720, 450);
  else if (key === 'pushBefore') state.pushBefore = clamp(state.pushBefore + by, 0, 120, 15);
  else if (key === 'walkGoal') state.walkGoal = clamp(state.walkGoal + by, 0, 100, 0);
  else if (key === 'waterGoal') state.waterGoal = clamp(state.waterGoal + by, 250, 6000, 1500);
  else state.waterGlass = clamp(state.waterGlass + by, 50, 1000, 250);
}
const MAX_STEPS = 200000;
export const liters = ml => `${(ml / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} L`;

const isDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const isTime = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const isObject = o => !!o && typeof o === 'object' && !Array.isArray(o);

// Remet d'aplomb des données lues (stockage ou sauvegarde importée) ; lève une erreur si ce n'est pas du Kairo.
export function normalize(raw) {
  if (!isObject(raw) || !Array.isArray(raw.routines) || !Array.isArray(raw.tasks)) throw new Error('Format inconnu');
  const text = (s, max) => String(s ?? '').slice(0, max);
  const routines = raw.routines.filter(r => isObject(r) && r.id && Array.isArray(r.versions)).map(r => ({
    id: text(r.id, 40), title: text(r.title, 200), note: text(r.note, 500),
    start: isDay(r.start) ? r.start : '2000-01-01', end: isDay(r.end) ? r.end : null,
    ...(Array.isArray(r.pauses) && r.pauses.some(p => isDay(p?.from)) ? { pauses: r.pauses.filter(p => isDay(p?.from)).slice(-100).map(p => ({ from: p.from, to: isDay(p.to) ? p.to : null })) } : {}),
    versions: r.versions.filter(v => isObject(v) && isDay(v.from) && Array.isArray(v.days) && Array.isArray(v.slots)).map(v => ({
      from: v.from,
      days: v.days.filter(d => EVERY_DAY.includes(d)),
      slots: v.slots.filter(s => isObject(s) && s.id).map(s => ({ id: text(s.id, 40), time: isTime(s.time) ? s.time : '' })),
    })),
  })).filter(r => r.versions.length);
  // Les données d'avant les domaines (v1) reçoivent ceux de départ.
  const named = list => list.filter(x => isObject(x) && x.id).map(x => ({ ...x, id: text(x.id, 40), title: text(x.title, 200) }));
  const areas = Array.isArray(raw.areas) ? named(raw.areas).map(({ id, title, note, icon }) => ({ id, title, ...(Object.hasOwn(AREA_ICONS, icon ?? '') ? { icon } : {}), ...(note ? { note: text(note, 5000) } : {}) })) : starterAreas();
  const projects = (Array.isArray(raw.projects) ? named(raw.projects) : starterProjects())
    .map(({ id, title, area, doneOn, note, sections }) => ({ id, title, ...(note ? { note: text(note, 5000) } : {}), ...(Array.isArray(sections) ? { sections: named(sections).map(s => ({ id: s.id, title: s.title })) } : {}), area: areas.some(a => a.id === area) ? area : '', ...(isDay(doneOn) ? { doneOn } : {}) }));
  const homes = new Set([...areas, ...projects].map(x => x.id));
  const tasks = raw.tasks.filter(t => isObject(t) && t.id).map(t => ({
    id: text(t.id, 40), title: text(t.title, 200), note: text(t.note, 5000),
    date: isDay(t.date) ? t.date : null, time: isTime(t.time) ? t.time : '', doneOn: isDay(t.doneOn) ? t.doneOn : null,
    ...(isEvery(t.every) ? { every: t.every } : {}), ...(t.next ? { next: text(t.next, 40) } : {}),
    ...(t.buy ? { buy: true } : {}), urgent: !!t.urgent, home: homes.has(t.home) ? t.home : '', ...(t.via ? { via: true } : {}),
    ...(t.section ? { section: text(t.section, 40) } : {}), ...(Array.isArray(t.checks) ? { checks: named(t.checks).map(c => ({ id: c.id, title: c.title, done: !!c.done, ...(c.done && isDay(c.on) ? { on: c.on } : {}) })) } : {}),
  }));
  const flags = o => Object.fromEntries(Object.entries(isObject(o) ? o : {}).filter(([, v]) => v).map(([k]) => [k, true]));
  const p = raw.place;
  const measures = (o, min, max, digits) => Object.fromEntries(Object.entries(isObject(o) ? o : {}).filter(([d, n]) => isDay(d) && Number.isFinite(n) && n >= min && n <= max).map(([d, n]) => [d, Number(n.toFixed(digits))]));
  const byDay = source => Object.fromEntries(Object.entries(isObject(source) ? source : {})
    .filter(([day, marks]) => isDay(day) && isObject(marks)).map(([day, marks]) => [day, { ...marks }]));
  return {
    v: 2, name: text(raw.name, 40), ready: !!raw.ready, areas, projects, routines, tasks, done: byDay(raw.done), skips: byDay(raw.skips),
    dismissed: isObject(raw.dismissed) ? { ...raw.dismissed } : {},
    muted: (Array.isArray(raw.muted) ? raw.muted : []).filter(m => typeof m?.id === 'string' && Number.isFinite(m.at)).slice(-200).map(({ id, at }) => ({ id: text(id, 400), at })),
    later: (Array.isArray(raw.later) ? raw.later : []).filter(l => isDay(l?.day) && typeof l.key === 'string' && Number.isFinite(l.at)).slice(-50).map(({ day, key, at }) => ({ day, key, at })),
    reviews: { day: isDay(raw.reviews?.day) ? raw.reviews.day : '', week: isDay(raw.reviews?.week) ? raw.reviews.week : '' },
    water: Object.fromEntries(Object.entries(isObject(raw.water) ? raw.water : {}).filter(([d, n]) => isDay(d) && n > 0).map(([d, n]) => [d, clamp(Number(n), 0, 20000, 0)])),
    sips: { day: isDay(raw.sips?.day) ? raw.sips.day : '', list: (Array.isArray(raw.sips?.list) ? raw.sips.list : []).filter(s => Number.isFinite(s?.ml)).map(s => ({ ml: s.ml, time: /^\d\d:\d\d$/.test(s.time) ? s.time : '' })) },
    waterGoal: clamp(raw.waterGoal, 250, 6000, 1500), waterGlass: clamp(raw.waterGlass, 50, 1000, 250),
    steps: Object.fromEntries(Object.entries(isObject(raw.steps) ? raw.steps : {}).filter(([d, n]) => isDay(d) && Number.isFinite(n) && n >= 0).map(([d, n]) => [d, clamp(n, 0, MAX_STEPS, 0)])),
    stepGoal: clamp(raw.stepGoal, 1000, 50000, 10000), stepsAt: Number.isFinite(raw.stepsAt) && raw.stepsAt > 0 ? raw.stepsAt : 0,
    walks: measures(raw.walks, 0, 300, 2), walkGoal: clamp(raw.walkGoal, 0, 100, 0), weights: measures(raw.weights, 20, 400, 1),
    place: isObject(p) && Number.isFinite(p.lat) && Number.isFinite(p.lon) ? { name: text(p.name, 80), lat: p.lat, lon: p.lon } : null,
    nights: Object.fromEntries(Object.entries(isObject(raw.nights) ? raw.nights : {}).filter(([d, n]) => isDay(d) && isTime(n?.bed) && isTime(n.up) && asleep(n)).map(([d, n]) => [d, { bed: n.bed, up: n.up }])),
    sleepGoal: clamp(raw.sleepGoal, 240, 720, 480),
    backup: { last: isDay(raw.backup?.last) ? raw.backup.last : '', later: isDay(raw.backup?.later) ? raw.backup.later : '' },
    eveningAt: clamp(raw.eveningAt, 17, 23, 20), pushBefore: clamp(raw.pushBefore, 0, 120, 15), morningAt: Number.isFinite(raw.morningAt) ? clamp(raw.morningAt, 240, 720, 450) : null,
    aisles: Object.fromEntries(Object.entries(isObject(raw.aisles) ? raw.aisles : {}).filter(([, v]) => typeof v === 'string').slice(0, 500).map(([k, v]) => [text(k, 200), text(v, 20)])),
    counts: (Array.isArray(raw.counts) ? named(raw.counts) : []).filter(c => isDay(c.date) && c.title).slice(0, 30).map(c => ({ id: c.id, title: text(c.title, 80), date: c.date, ...(c.cal ? { cal: true } : {}) })),
    hide: flags(raw.hide), closed: flags(raw.closed),
  };
}

// Durée d'une nuit en minutes ; null au-delà de 16 h, signe d'une heure mal saisie.
export function asleep({ bed, up }) {
  const n = (toMinutes(up) - toMinutes(bed) + 1440) % 1440;
  return n > 0 && n <= 960 ? n : null;
}
export const sleeps = state => Object.fromEntries(Object.entries(state.nights).map(([day, night]) => [day, asleep(night)]));
export const duration = min => `${Math.floor(min / 60)} h${min % 60 ? ` ${pad(min % 60)}` : ''}`;
// La routine du lever, reconnue à son nom : « Me lever », « Réveil », « Me lever à 7 h »…
export const isWake = title => /^(me |se |mon |le )?(lever|reveiller|reveil)( tot| a .*)?$/.test(title.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
// Heure du lever d'après la case cochée. Cochée plus d'une heure après l'horaire, on garde l'horaire : c'était un oubli.
export function wakeTime(state, day) {
  for (const o of occurrences(state, day, day)) {
    const at = o.kind === 'routine' && o.done && isWake(o.title) ? state.done[day][o.key] : 0;
    if (!at) continue;
    const real = new Date(at), time = nowTime(real);
    if (dayKey(real) === day && (o.time ? Math.abs(toMinutes(time) - toMinutes(o.time)) <= 60 : time < '13:00')) return time;
    if (o.time) return o.time;
  }
  return null;
}
// Heure moyenne de coucher sur 7 nuits. On compte depuis midi : 23:30 et 00:30 donnent bien minuit.
export function bedtime(state, today) {
  const list = Array.from({ length: 7 }, (_, i) => state.nights[addDays(today, -i)]).filter(Boolean).map(n => (toMinutes(n.bed) + 720) % 1440);
  return list.length ? toTime((Math.round(list.reduce((a, b) => a + b, 0) / list.length / 5) * 5 + 720) % 1440) : null;
}

// Résumé d'une mesure quotidienne. La journée en cours fausserait la moyenne : elle n'y compte pas.
export function stats(values, today, goal = 0) {
  const span = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => addDays(today, from + i));
  const read = days => days.map(d => values[d]).filter(n => n !== undefined), sum = list => list.reduce((a, b) => a + b, 0), mean = list => (list.length ? sum(list) / list.length : null);
  const last = read(span(-7, -1)), before = read(span(-14, -8)), days = span(-6, 0), all = Object.keys(values).filter(d => d <= today);
  return {
    days, mean: mean(last), total: sum(read(days)), best: all.length ? Math.max(...all.map(d => values[d])) : null,
    wins: goal ? read(days).filter(n => n >= goal).length : 0,
    // Écart avec la semaine d'avant, en pour cent, s'il y a assez de jours pour comparer.
    trend: last.length > 3 && before.length > 3 && mean(before) ? Math.round((mean(last) / mean(before) - 1) * 100) : null,
  };
}

/* ---------- Lumière du jour ---------- */

// Lever et coucher du soleil, en minutes depuis minuit (à quelques minutes près). offset : minutes de décalage avec l'heure universelle.
export function sun(date, { lat, lon }, offset = -date.getTimezoneOffset()) {
  const rad = Math.PI / 180, n = (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 0)) / 864e5;
  const tilt = -23.44 * Math.cos(2 * Math.PI / 365 * (n + 10)) * rad, b = 2 * Math.PI * (n - 81) / 364;
  const noon = 720 - 4 * lon - (9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b)) + offset;
  const cos = (Math.sin(-.833 * rad) - Math.sin(lat * rad) * Math.sin(tilt)) / (Math.cos(lat * rad) * Math.cos(tilt));
  const half = Math.acos(Math.min(1, Math.max(-1, cos))) / rad * 4;
  return { rise: noon - half, set: noon + half };
}
// Part de nuit, matin, jour et soir à cet instant : deux moments se fondent l'un dans l'autre, leur somme fait 1.
export function daylight(minutes, { rise, set }) {
  const middle = (rise + set) / 2, marks = [[rise - 50, 'night'], [rise + 10, 'morning'], [Math.min(middle, rise + 100), 'day'], [Math.max(middle, set - 100), 'day'], [set - 10, 'evening'], [set + 50, 'night']];
  const next = marks.findIndex(([at]) => minutes < at);
  if (next < 1) return { night: 1 };
  const [[from, a], [to, b]] = [marks[next - 1], marks[next]], k = (minutes - from) / (to - from);
  return a === b ? { [a]: 1 } : { [a]: 1 - k, [b]: k };
}

/* ---------- Routines ---------- */

// Chaque changement d'horaire crée une version datée : le passé garde le programme de l'époque.
export const versionOn = (routine, day) => routine.versions.filter(v => v.from <= day).at(-1);
export const currentVersion = routine => routine.versions.at(-1);

export const isScheduled = (routine, day) =>
  day >= routine.start && (!routine.end || day <= routine.end) && !routine.pauses?.some(p => day >= p.from && (!p.to || day <= p.to)) && !!versionOn(routine, day)?.days.includes(weekday(day));
// Désactivée : la routine n'attend plus rien à partir d'aujourd'hui. Le passé et la série sont gardés.
export const isOff = routine => !!routine.pauses?.length && !routine.pauses.at(-1).to;
export function switchRoutine(state, id, today) {
  const r = state.routines.find(x => x.id === id);
  if (!r) return;
  if (isOff(r)) { const { from } = r.pauses.pop(), to = addDays(today, -1); if (to >= from) r.pauses.push({ from, to }); }
  else r.pauses = [...(r.pauses ?? []), { from: today, to: null }];
  if (!r.pauses.length) delete r.pauses;
}

export function setSchedule(routine, days, slots, today) {
  const version = { from: today, days: [...days], slots: slots.map(s => ({ ...s })) };
  routine.versions = [...routine.versions.filter(v => v.from < today), version];
}

export const createRoutine = ({ title, note = '', days, slots, start }) =>
  ({ id: uid(), title, note, start, end: null, versions: [{ from: start, days: [...days], slots: slots.map(s => ({ ...s })) }] });

export function scheduleLabel(version) {
  const days = version.days;
  const has = list => list.length === days.length && list.every(d => days.includes(d));
  const when = days.length === 7 ? 'Tous les jours' : has([1, 2, 3, 4, 5]) ? 'En semaine' : has([6, 0]) ? 'Le week-end'
    : EVERY_DAY.filter(d => days.includes(d)).map(d => DAYS[d].slice(0, 3)).join(', ');
  const times = version.slots.map(s => s.time).filter(Boolean).sort().join(', ');
  return times ? `${when} · ${times}` : when;
}

/* ---------- Journée ---------- */

export function occurrences(state, day, today) {
  const list = [];
  for (const r of state.routines) {
    if (!isScheduled(r, day)) continue;
    for (const s of versionOn(r, day).slots) {
      const key = `${r.id}:${s.id}`;
      list.push({ kind: 'routine', id: r.id, key, title: r.title, note: r.note, time: s.time,
        done: !!state.done[day]?.[key], skipped: !!state.skips[day]?.[key] });
    }
  }
  for (const t of state.tasks) {
    const late = day === today && t.date && t.date < today && (!t.doneOn || t.doneOn === today);
    if (t.date !== day && !late) continue;
    list.push({ kind: 'task', id: t.id, key: t.id, title: t.title, note: t.note, time: late ? '' : t.time, done: !!t.doneOn, skipped: false, urgent: t.urgent, home: t.home, checks: t.checks, every: t.every, lateFrom: late ? t.date : null });
  }
  return list.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
}

// Les rappels des deux semaines à venir : ce qui a une heure et reste à faire, les rendez-vous un peu avant l'heure,
// les anniversaires à 9 h. Pour une routine ou une tâche, le nom seul : elle sonne à l'heure, et la note se lit en la touchant. Ce qui tombe à la même minute tient en un rappel, sauf les rendez-vous et les anniversaires, à part.
const BIRTHDAY_AT = '09:00';
export function reminders(state, today, now, eventsOn = () => [], days = 14, max = 250, sky = () => '') {
  const groups = new Map();
  const moment = (day, time, before = 0) => { const [y, m, d] = day.split('-').map(Number), minutes = toMinutes(time); return new Date(y, m - 1, d, Math.floor(minutes / 60), minutes % 60 - before).getTime(); };
  const add = (type, day, time, title, note, before, open, key, at = moment(day, time, before)) => {
    if (at <= now) return;
    const id = `${type}${at}`, group = groups.get(id) ?? { id, type, at, until: at + (before + open) * 60000, time, list: [], keys: [] };
    if (!group.list.some(x => type !== 'r' && x.title === title)) group.list.push({ title: title.slice(0, 120), note: (note ?? '').replace(/\s+/g, ' ').trim().slice(0, 90) });
    if (key && group.keys.length < 30) group.keys.push([day, key]);
    groups.set(id, group);
  };
  for (const l of state.later) {
    const o = occurrences(state, l.day, today).find(x => x.key === l.key);
    if (o && !o.done && !o.skipped) add('r', l.day, nowTime(new Date(l.at)), o.title, o.note, 0, 15, o.key, l.at);
  }
  for (let n = 0; n < days; n++) {
    const day = addDays(today, n), whole = d => eventsOn(d).filter(e => e.allDay);
    for (const o of occurrences(state, day, today)) if (o.time && !o.done && !o.skipped && !state.hide[`push:${o.kind}s`]) add('r', day, o.time, o.title, o.note, 0, 15, o.key);
    if (!state.hide['push:morning']) {
      // La routine du lever, à la même minute, se fond dans le résumé : une seule notification au réveil.
      const time = morningTime(state, day), at = moment(day, time), up = groups.get(`r${at}`), wake = up ? occurrences(state, day, today).filter(o => o.kind === 'routine' && o.time === time && isWake(o.title) && up.keys.some(k => k[1] === o.key)) : [];
      if (wake.length && up.keys.length === wake.length) groups.delete(`r${at}`);
      else if (wake.length) { up.keys = up.keys.filter(k => !wake.some(o => o.key === k[1])); up.list = up.list.filter(x => !wake.some(o => o.title.slice(0, 120) === x.title)); }
      if (at > now) groups.set(`m${at}`, { id: `m${at}`, type: 'm', at, until: at + 3 * 3600000, list: [], keys: wake.length ? wake.map(o => [day, o.key]) : [[day]], night: morning(state, day, eventsOn, sky), go: wake.length ? { r: wake.map(o => [day, o.key]) } : null });
    }
    for (const { time, least, drunk } of thirst(state, day, today)) {
      const at = moment(day, time);
      if (at > now) groups.set(`w${at}`, { id: `w${at}`, type: 'w', at, until: at + 90 * 60000, list: [], keys: [], go: { w: day, least }, night: { title: 'Pense à boire', body: `${liters(drunk)} sur ${liters(state.waterGoal)}` } });
    }
    if (!state.hide['push:events']) for (const e of eventsOn(day)) if (e.time && !e.allDay && e.first === day) add('e', day, e.time, e.title, e.place, state.pushBefore, 5, 'e');
    if (!state.hide['push:birthdays']) for (const b of nextBirthdays(whole, day, 0)) add('b', day, BIRTHDAY_AT, b.title, '', 0, 12 * 60);
    if (!state.hide.evening && !state.hide['push:evening'] && state.reviews.day !== day) {
      const at = moment(day, `${pad(state.eveningAt)}:00`), night = evening(state, day, today, eventsOn);
      if (at > now) groups.set(`s${at}`, { id: `s${at}`, type: 's', at, until: Math.min(at + 3 * 3600000, moment(addDays(day, 1), '00:00')), list: [], keys: [[day]], night });
    }
  }
  const muted = new Set(state.muted.map(m => m.id));
  return [...groups.values()].sort((a, b) => a.at - b.at).slice(0, max + muted.size).map(({ id, type, at, until, time, list, keys, night, go }) => {
    const names = list.map(x => x.title), few = names.length < 3, note = list.length === 1 && list[0].note ? ` · ${list[0].note}` : '';
    const base = { id, at, until, time: nowTime(new Date(at)), ...(type === 'b' ? {} : { go: go ?? (type === 'r' ? { r: keys } : { [type]: keys[0][0] }) }) };
    if ('smw'.includes(type)) return { ...base, ...night };
    if (type === 'b') return { ...base, title: `🎂 ${names.join(', ').slice(0, 200)}`, body: names.length > 1 ? "Anniversaires aujourd'hui" : "Anniversaire aujourd'hui" };
    return { ...base, title: few ? names.join(', ') : `${names.length} ${type === 'e' ? 'rendez-vous' : 'choses à faire'}`, body: few ? (type === 'e' ? `Rendez-vous à ${time}${note}` : '') : `${type === 'e' ? `À ${time} : ` : ''}${names.join(', ').slice(0, 300)}` };
  }).filter(r => !muted.has(muteKey(r))).slice(0, max);
}

// Le bilan du soir en deux lignes : ce qu'il reste, puis le premier rendez-vous de demain.
function evening(state, day, today, eventsOn) {
  const next = addDays(day, 1), all = occurrences(state, day, today).filter(o => !o.skipped), left = all.filter(o => !o.done).map(o => o.title.slice(0, 60));
  const first = eventsOn(next).filter(e => e.time && !e.allDay && e.first === next).sort((a, b) => a.time.localeCompare(b.time))[0];
  const title = left.length > 1 ? `Il te reste ${left.length} choses à faire` : left.length ? `Il te reste : ${left[0]}` : all.length ? 'Tout est fait, bravo' : 'Ton bilan du soir';
  const each = [...new Set(left)].map(t => { const n = left.filter(x => x === t).length; return n > 1 ? `${t} ×${n}` : t; });
  const names = left.length > 1 ? `${each.slice(0, 3).join(', ')}${each.length > 3 ? '…' : ''}\n` : '';
  return { title, body: `${names}Demain : ${first ? `${first.title.slice(0, 80)} à ${first.time}` : 'aucun rendez-vous'}` };
}
// Boire : trois moments par jour, et un rappel seulement s'il manque plus d'un verre par rapport à une journée régulière (8 h à 21 h).
// Rien pour qui ne note plus son eau depuis une semaine.
const DRINK_AT = ['11:00', '15:00', '18:30'];
function thirst(state, day, today) {
  if (state.hide['push:water'] || (state.hide['home:water'] && state.hide['health:water']) || !Object.entries(state.water).some(([d, ml]) => ml > 0 && d <= today && daysSince(d, today) < 7)) return [];
  const drunk = state.water[day] ?? 0;
  return DRINK_AT.map(time => ({ time, least: Math.round(state.waterGoal * (toMinutes(time) - 480) / 780 - state.waterGlass), drunk })).filter(x => x.least > 0 && drunk < x.least);
}
// Le résumé du matin : la météo, le premier rendez-vous, les tâches du jour.
export const morningTime = (state, day) => (Number.isFinite(state.morningAt) ? toTime(state.morningAt)
  : state.routines.filter(r => isWake(r.title) && isScheduled(r, day)).flatMap(r => versionOn(r, day).slots).map(s => s.time).filter(t => t && t < '12:00').sort()[0] ?? '07:30');
function morning(state, day, eventsOn, sky) {
  const first = eventsOn(day).filter(e => e.time && !e.allDay && e.first === day).sort((a, b) => a.time.localeCompare(b.time))[0];
  const open = state.tasks.filter(t => !t.doneOn && t.date), due = open.filter(t => t.date === day).map(t => t.title.slice(0, 50)), late = open.filter(t => t.date < day).length;
  const tasks = due.length ? `${due.length > 1 ? `${due.length} tâches` : 'Une tâche'} : ${due.slice(0, 3).join(', ')}${due.length > 3 ? '…' : ''}` : 'Aucune tâche prévue';
  return { title: `Bonjour${state.name ? ` ${state.name}` : ''}`, body: [sky(day), first ? `${first.title.slice(0, 80)} à ${first.time}` : 'Aucun rendez-vous', tasks + (late ? ` · ${late} en retard` : '')].filter(Boolean).join('\n') };
}

/* Les tâches en retard, de la plus ancienne à la plus récente. */
export const lateTasks = (state, today) => state.tasks.filter(t => !t.doneOn && t.date && t.date < today).sort((a, b) => a.date.localeCompare(b.date));
// Une heure déjà passée n'a plus de sens aujourd'hui.
export function moveLate(task, day, today, now) {
  task.date = day;
  if (!day || (day === today && task.time <= now)) task.time = '';
}
// « Plus tard » : le week-end s'il est à plus d'un jour, lundi prochain, dans un mois, ou sans date.
export function laterDays(today) {
  const w = weekday(today), sat = (6 - w + 7) % 7, mon = (8 - w) % 7 || 7;
  return [...(sat > 1 && w !== 0 ? [{ label: 'Ce week-end', day: addDays(today, sat) }] : []), { label: mon > 1 ? 'Lundi' : 'Lundi en huit', day: addDays(today, mon > 1 ? mon : 8) }, { label: 'Dans un mois', day: addEvery(today, '1 month') }, { label: 'Sans date', day: '' }];
}

// Supprimer un seul rappel à venir. Si son contenu change, il revient ; le bilan du soir, lui, change tout le temps.
const muteKey = r => ('sm'.includes(r.id[0]) ? r.id : `${r.id}|${r.title}`.slice(0, 400));
export const muteReminder = (state, r, now) => { state.muted = [...state.muted.filter(m => m.at > now), { id: muteKey(r), at: r.at }]; };
// Une notification reçue compte encore tant qu'elle n'est ni périmée, ni faite, ni remise à plus tard.
// Les tâches datées pas encore faites, pour la cloche et la pastille. Les jours suivants servent quand Kairo reste fermé.
export const dueTasks = (state, today, now) => state.tasks.filter(t => !t.doneOn && t.date && t.date <= addDays(today, 14) && !state.later.some(l => l.key === t.id && l.at > now))
  .map(t => ({ key: t.id, day: t.date, title: t.title, body: t.date < today ? 'En retard' : `Aujourd'hui${t.time ? ` à ${t.time}` : ''}` }));
export function stillOpen(state, today, now, n) {
  if (!(n.fin > now)) return false;
  if (n.go?.m) return false; // le résumé du matin est lu dès que Kairo s'ouvre
  if (n.go?.w) return n.go.w === today && (state.water[today] ?? 0) < n.go.least;
  if (n.go?.s) return state.reviews.day !== n.go.s;
  if (!Array.isArray(n.go?.r)) return true;
  return n.go.r.some(([day, key]) => { const o = occurrences(state, day, today).find(x => x.key === key); return o && !o.done && !o.skipped && !state.later.some(l => l.day === day && l.key === key && l.at > now); });
}
// « Dans 1 heure » : l'heure prévue ne change pas, un second rappel s'ajoute.
export function postpone(state, day, keys, now, minutes = 60) {
  const at = Math.floor(now / 60000) * 60000 + minutes * 60000;
  state.later = [...state.later.filter(l => l.at > now && !(l.day === day && keys.includes(l.key))), ...keys.map(key => ({ day, key, at }))].slice(-50);
  return at;
}

/* Une tâche qui revient : « 2 week », comptées depuis le jour où elle est faite. */
const UNITS = { day: 'jour', week: 'semaine', month: 'mois', year: 'an' };
export const isEvery = s => typeof s === 'string' && /^[1-9]\d{0,2} (day|week|month|year)$/.test(s);
export function everyLabel(every) {
  const [n, unit] = every.split(' ');
  return `${n} ${UNITS[unit]}${n > 1 && unit !== 'month' ? 's' : ''}`;
}
export function addEvery(day, every) {
  const [n, unit] = [Number(every.split(' ')[0]), every.split(' ')[1]];
  if (unit === 'day' || unit === 'week') return addDays(day, unit === 'week' ? n * 7 : n);
  const d = toDate(day), date = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + (unit === 'year' ? n * 12 : n));
  // Le 31 devient le dernier jour d'un mois plus court.
  d.setDate(Math.min(date, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return dayKey(d);
}
// Cochée, la suivante se crée ; décochée, elle disparaît, sauf si elle est déjà faite.
function comeBack(state, task) {
  if (task.doneOn && task.every && !task.next) {
    const { doneOn, checks, ...rest } = task, id = uid();
    task.next = id;
    state.tasks.splice(state.tasks.indexOf(task) + 1, 0, { ...rest, id, doneOn: null, date: addEvery(doneOn, task.every), ...(checks ? { checks: checks.map(c => ({ ...c, id: uid(), done: false })) } : {}) });
  } else if (!task.doneOn && task.next) {
    const next = state.tasks.find(t => t.id === task.next);
    if (next && !next.doneOn) state.tasks.splice(state.tasks.indexOf(next), 1); else delete task.every;
    delete task.next;
  }
}

export function toggle(state, kind, id, key, day, now) {
  if (kind === 'task') {
    const task = state.tasks.find(t => t.id === id);
    if (!task) return;
    task.doneOn = task.doneOn ? null : dayKey(now);
    delete task.via;
    comeBack(state, task);
    return;
  }
  if (state.skips[day]?.[key]) { delete state.skips[day][key]; return; }
  const checks = (state.done[day] ??= {});
  if (checks[key]) delete checks[key]; else checks[key] = now.getTime();
}

// Le mode courses : tout ce qui reste dans un domaine et ses projets, puis ce qui vient d'être pris.
// Une tâche à étapes (« Légumes » : carottes, poireaux) laisse la place à ses étapes ; sub rappelle son nom.
// Une tâche prévue pour plus tard attend son jour.
// La tâche « Courses » contient les articles : elle-même n'en est pas un. Un article pris un autre jour (on) n'est plus montré.
export const isBasket = t => /^(?:(?:faire )?(?:les |mes |des )?)courses?$/.test(bare(t.title).trim());
export function shopList(state, home, today) {
  const todo = [], done = [];
  for (const place of [{ id: home, title: '' }, ...state.projects.filter(p => p.area === home)]) {
    for (const t of state.tasks.filter(x => x.home === place.id)) {
      const item = { key: t.id, id: t.id, step: null, title: t.title, sub: place.title, done: !!t.doneOn }, steps = t.checks ?? [];
      if (t.doneOn ? t.doneOn !== today : t.date > today) continue;
      if (isBasket(t) && !steps.length) continue;
      if (!steps.length || (t.doneOn && steps.some(c => !c.done))) { (t.doneOn ? done : todo).push(item); continue; }
      steps.forEach((c, step) => { if (!c.done || !c.on || c.on === today) (c.done ? done : todo).push({ ...item, key: `${t.id}/${c.id}`, step, title: c.title, sub: isBasket(t) ? '' : t.title, done: !!c.done }); });
    }
  }
  return { todo, done };
}
export const isDaily = area => area.id === 'd-perso' || /quotidien/i.test(area.title);

// « Pas aujourd'hui » : la case sort du compte du jour et la série n'est pas cassée.
export function skip(state, key, day) {
  delete state.done[day]?.[key];
  (state.skips[day] ??= {})[key] = 1;
}

export function progress(state, day, today) {
  const list = occurrences(state, day, today).filter(o => !o.skipped);
  return { done: list.filter(o => o.done).length, total: list.length };
}

// Ce qui vient de passer (moins d'une heure) reste « la prochaine étape » : on coche rarement à la minute.
export function nextStep(list, time) {
  const open = list.filter(o => !o.done && !o.skipped);
  return open.find(o => o.time && toMinutes(o.time) >= toMinutes(time) - 60) ?? open.find(o => !o.time) ?? open[0] ?? null;
}

// Compte d'une routine un jour donné, cases passées exclues ; null si rien n'était attendu.
export function routineDay(state, routine, day) {
  if (!isScheduled(routine, day)) return null;
  const keys = versionOn(routine, day).slots.map(s => `${routine.id}:${s.id}`).filter(k => !state.skips[day]?.[k]);
  return keys.length ? { done: keys.filter(k => state.done[day]?.[k]).length, total: keys.length } : null;
}

// Jours prévus d'affilée entièrement cochés. Aujourd'hui ne casse pas la série tant qu'il n'est pas fini.
export function streak(state, routine, today) {
  let count = 0;
  for (let day = today; day >= routine.start; day = addDays(day, -1)) {
    const d = routineDay(state, routine, day);
    if (!d) continue;
    if (d.done === d.total) count++;
    else if (day !== today) break;
  }
  return count;
}

/* ---------- Agenda dans le bandeau ---------- */

// Ce qu'il reste aujourd'hui : whole, la journée entière ; items, les rendez-vous en cours ou à venir.
// wait : minutes avant le début, 0 si c'est en cours.
export function dayAhead(events, day, time) {
  const now = toMinutes(time);
  const items = events.filter(e => !e.allDay).map(e => {
    const start = e.first === day ? toMinutes(e.time) : 0;
    const end = e.last !== day ? 1440 : e.end ? (toMinutes(e.end) || 1440) : start + 30;
    return { e, start, end, wait: Math.max(0, start - now) };
  }).filter(i => i.end > now).sort((a, b) => a.start - b.start);
  return { whole: events.filter(e => e.allDay), items };
}

// Le prochain événement qui commence après aujourd'hui ; timed : seulement ceux à heure fixe.
// Le rendez-vous à mettre en avant, devant l'événement de la journée : celui qui commence dans la demi-heure, sinon celui en cours.
export const UPFRONT = 30;
export const upfront = (items, day) => items.find(i => i.wait > 0 && i.wait <= UPFRONT) ?? items.findLast(i => !i.wait && i.e.first === day) ?? null;
export function nextMeeting(eventsOn, today, timed = true, within = 60) {
  for (let n = 1; n <= within; n++) {
    const day = addDays(today, n), e = eventsOn(day).find(x => x.first === day && !(timed && x.allDay));
    if (e) return { e, day, n };
  }
  return null;
}

// La suite d'une journée entière : n jours de plus avec le même titre, jusqu'à day ; next : ce qui la remplace demain.
export function dayRun(eventsOn, event, today) {
  const whole = day => eventsOn(day).filter(e => e.allDay), same = e => e.title === event.title;
  let n = 0;
  while (n < 60 && whole(addDays(today, n + 1)).some(same)) n++;
  return { n, day: addDays(today, n), next: n ? null : whole(addDays(today, 1)).find(e => e.first > today) ?? null };
}

/* ---------- Compte à rebours et anniversaires ---------- */

// Un anniversaire se reconnaît à son titre, ou au nom de son agenda (« Anniversaires »).
const PARTY = /\banniv|\bbirthday|🎂/i;
export const isBirthday = e => PARTY.test(e.title) || PARTY.test(e.calendar ?? '');
// « 🎂 Anniversaire de Paul » : Paul. Un anniversaire de mariage garde son titre.
export function birthdayName(title) {
  const whole = title.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\s+/g, ' ').trim();
  const name = /mariage|rencontre|pacs/i.test(whole) ? whole : whole
    .replace(/^(?:joyeux |bon )?anniv(?:ersaires?)?\b\.?\s*[:–-]?\s*(?:de la |de l['’]|de |du |des |d['’])?/i, '')
    .replace(/['’]s birthday$|^birthday(?: of)?\s*:?\s*/i, '').replace(/[\s:–(-]+(?:anniv(?:ersaire)?\.?|birthday)\)?$/i, '').trim();
  return name ? name[0].toUpperCase() + name.slice(1) : 'Anniversaire';
}
export function nextBirthdays(eventsOn, today, within = 7) {
  const out = [];
  for (let n = 0; n <= within; n++) {
    const day = addDays(today, n), names = new Set();
    for (const e of eventsOn(day)) {
      const title = birthdayName(e.title);
      if (e.first !== day || !isBirthday(e) || names.has(title)) continue;
      names.add(title);
      out.push({ kind: 'birthday', id: `${day}|${title}`, title, day, n });
    }
  }
  return out;
}
// Déplacé dans l'agenda, l'événement garde son compte à rebours : on prend sa date la plus proche, à un mois près.
function countDay({ title, date, cal }, eventsOn) {
  if (!cal) return date;
  for (let i = 0; i <= 31; i++) for (const day of [addDays(date, i), addDays(date, -i)]) if (eventsOn(day).some(e => e.title === title && e.first === day)) return day;
  return date;
}
// Ce que montre l'accueil, du plus proche au plus lointain ; un compte à rebours passé disparaît.
export function countdowns(state, eventsOn, today) {
  const own = state.counts.map(c => { const day = countDay(c, eventsOn); return { kind: 'count', id: c.id, title: c.title, day, n: daysSince(today, day) }; }).filter(c => c.n >= 0);
  const party = state.hide['home:birthdays'] ? [] : nextBirthdays(eventsOn, today).filter(b => !own.some(c => c.day === b.day && birthdayName(c.title) === b.title));
  return [...own, ...party].sort((a, b) => a.n - b.n);
}
// Dans l'agenda, ce qui mérite d'être attendu : les événements qui n'arrivent qu'une fois.
export function countable(state, eventsOn, today, max = 5) {
  const found = new Map();
  for (let n = 1; n <= 365; n++) {
    const day = addDays(today, n);
    for (const e of eventsOn(day)) if (e.first === day && !isBirthday(e)) found.set(e.title, found.has(e.title) ? null : { title: e.title, day, n, color: e.color });
  }
  return [...found.values()].filter(x => x && !state.counts.some(c => c.title === x.title)).slice(0, max);
}
export function addCount(state, title, date, cal = false) {
  const name = title.trim().slice(0, 80);
  if (!name || !isDay(date) || state.counts.some(c => c.title === name && c.date === date)) return false;
  state.counts.push({ id: uid(), title: name, date, ...(cal ? { cal: true } : {}) });
  return true;
}

/* ---------- Tâches, domaines, projets ---------- */

export const SMART = ['today', 'planned', 'urgent', 'all', 'someday', 'done', 'inbox'];

// Tâches d'une liste : une liste intelligente, ou l'identifiant d'un domaine ou d'un projet.
export function tasksIn(state, list, today) {
  const test = {
    today: t => t.date && t.date <= today, planned: t => t.date, urgent: t => t.urgent, all: () => true, someday: t => !t.date, inbox: t => !t.home,
  }[list] ?? (t => t.home === list);
  if (list === 'done') return state.tasks.filter(t => t.doneOn).sort((a, b) => b.doneOn.localeCompare(a.doneOn));
  const rank = t => `${t.date ?? '9999'}${t.time || '99'}`;
  const open = state.tasks.filter(t => !t.doneOn && test(t));
  // « Toutes » et les listes gardent l'ordre choisi à la main ; les autres suivent la date.
  return list === 'all' || !SMART.includes(list) ? open : open.sort((a, b) => rank(a).localeCompare(rank(b)));
}

// Les cartes du haut ne comptent que ce qui demande de l'attention : le quotidien, et tout ce qui a une date.
export function countIn(state, list, today) {
  const area = state.areas.find(a => a.id === 'd-perso') ?? state.areas.find(a => /^personnel/i.test(a.title));
  const daily = new Set(area ? [area.id, ...state.projects.filter(p => p.area === area.id).map(p => p.id)] : []);
  return tasksIn(state, list, today).filter(t => t.date || daily.has(t.home)).length;
}

// Découpe un texte en morceaux ; un lien porte son adresse complète dans href.
export function splitLinks(text) {
  const parts = [];
  let last = 0;
  for (const m of text.matchAll(/(?:https?:\/\/[^\s<>"]+|(?:[a-z0-9-]+\.)+(?:fr|com|net|org|io|eu|be|ch|co|app|dev|me|tv|info|shop|store)(?![\w.-]*@)(?![a-z0-9-])(?:[/?#][^\s<>"]*)?)/gi)) {
    if (/[\w@.-]/.test(text[m.index - 1] ?? ' ')) continue; // fin d'une adresse e-mail ou d'un mot
    // La ponctuation finale appartient à la phrase ; une parenthèse fermante, seulement si elle s'ouvre dans le lien.
    let link = m[0].replace(/[.,;:!?»'\]]+$/, '');
    while (link.endsWith(')') && link.split(')').length > link.split('(').length) link = link.slice(0, -1);
    const href = /^https?:/i.test(link) ? link : `https://${link}`;
    try { new URL(href); } catch { continue; }
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    parts.push({ text: link, href });
    last = m.index + link.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

// Range les éléments cités dans l'ordre donné, sans déplacer les autres.
export function arrange(list, ids) {
  const byId = new Map(list.map(x => [x.id, x])), order = ids.filter(id => byId.has(id)), moved = new Set(order);
  let i = 0;
  return list.map(x => (moved.has(x.id) ? byId.get(order[i++]) : x));
}

// Avancement d'un projet. Il est complet quand il ne reste rien, et se rouvre dès qu'on y ajoute une tâche.
export function projectStatus(state, project) {
  const tasks = state.tasks.filter(t => t.home === project.id), done = tasks.filter(t => t.doneOn).length;
  return { done, open: tasks.length - done, part: tasks.length ? Math.round(done / tasks.length * 100) : 0, complete: done === tasks.length && (done > 0 || !!project.doneOn) };
}

// Toucher le rond termine le projet et ses tâches ; le toucher à nouveau rouvre celles-là, pas celles cochées une à une.
export function toggleProject(state, id, today) {
  const project = state.projects.find(p => p.id === id), tasks = state.tasks.filter(t => t.home === id);
  if (projectStatus(state, project).complete) {
    const reopen = tasks.filter(t => t.via);
    if (!project.doneOn && !reopen.length) return false;
    delete project.doneOn;
    for (const t of reopen) { t.doneOn = null; delete t.via; }
    return true;
  }
  project.doneOn = today;
  for (const t of tasks) if (!t.doneOn) { t.doneOn = today; t.via = true; }
  return true;
}

// Supprimer une section laisse ses tâches dans le projet.
export function removeSection(state, project, id) {
  project.sections = project.sections.filter(s => s.id !== id);
  for (const t of state.tasks) if (t.home === project.id && t.section === id) delete t.section;
}

export function homeLabel(state, home) {
  const project = state.projects.find(p => p.id === home);
  return project?.title ?? state.areas.find(a => a.id === home)?.title ?? '';
}

// Supprimer un contenant ne supprime jamais ses tâches : elles restent dans « Toutes ».
export function removePlace(state, id) {
  state.areas = state.areas.filter(a => a.id !== id);
  state.projects = state.projects.filter(p => p.id !== id);
  for (const p of state.projects) if (p.area === id) p.area = '';
  for (const t of state.tasks) if (t.home === id) { t.home = ''; delete t.section; }
}

/* ---------- Copie de sauvegarde ---------- */

export const daysSince = (day, today) => Math.round((toDate(today) - toDate(day)) / 86400000);
// Une fois par mois ; sans aucune copie, dès qu'il y a une semaine de données à perdre. « Plus tard » laisse sept jours.
export function backupDue(state, today) {
  const { last, later } = state.backup;
  if (state.hide['home:backup'] || (later && daysSince(later, today) < 7)) return false;
  if (last) return daysSince(last, today) >= 30;
  const first = [...Object.keys(state.done), ...Object.keys(state.water), ...Object.keys(state.steps), ...Object.keys(state.weights), ...Object.keys(state.nights), ...state.tasks.map(t => t.doneOn).filter(Boolean)].sort()[0];
  return !!first && daysSince(first, today) >= 7;
}

/* ---------- Fenêtre du soir ---------- */

// La journée en deux comptes ; une tâche sans date cochée aujourd'hui compte aussi.
export function dayReview(state, today) {
  const list = occurrences(state, today, today).filter(o => !o.skipped), routines = list.filter(o => o.kind === 'routine'), left = list.filter(o => o.kind === 'task' && !o.done);
  const finished = state.tasks.filter(t => t.doneOn === today).length;
  return { tasks: { done: finished, total: finished + left.length }, routines: { done: routines.filter(o => o.done).length, total: routines.length }, left: left.map(o => o.id) };
}
// Une fois par soir, à partir de l'heure choisie.
export const eveningDue = (state, today, time) => state.ready && !state.hide.evening && state.reviews.day !== today && toMinutes(time) >= state.eveningAt * 60;

/* ---------- Le lien entre les mesures ---------- */

// Compare les jours deux à deux (nuit et pas, pas et nuit suivante…) sur 90 jours. On ne dit rien sans au moins 14 jours,
// 5 de chaque côté et un écart trop grand pour être un hasard ordinaire. Une phrase par semaine, chacune son tour.
export function link(state, today) {
  const days = Array.from({ length: 90 }, (_, i) => addDays(today, -i - 1)), night = d => (state.nights[d] ? asleep(state.nights[d]) : null), steps = d => state.steps[d] || null;
  const habits = d => { const list = occurrences(state, d, today).filter(o => o.kind === 'routine' && !o.skipped); return list.length ? list.filter(o => o.done).length / list.length * 100 : null; };
  const count = n => (Math.round(n / 100) * 100).toLocaleString('fr-FR'), percent = n => `${Math.round(n)} %`, hours = n => duration(Math.round(n / 5) * 5);
  const pairs = (x, y) => days.map(d => [x(d), y(d)]).filter(([a, b]) => a !== null && b !== null);
  const next = d => (addDays(d, 1) <= today ? night(addDays(d, 1)) : null), free = d => (weekday(d) % 6 ? 0 : 1);
  const slept = c => `les jours où tu dors ${duration(c)} ou plus`, walked = c => `après une journée à ${count(c)} pas ou plus`;
  const all = [
    { list: pairs(night, steps), goal: state.sleepGoal, unit: 30, least: 600, say: (up, c) => `Tu marches ${up ? 'plus' : 'moins'} ${slept(c)}`, show: n => `${count(n)} pas` },
    { list: pairs(steps, next), goal: state.stepGoal, unit: 500, least: 15, say: (up, c) => `Tu dors ${up ? 'plus' : 'moins'} longtemps ${walked(c)}`, show: hours },
    { list: pairs(night, habits), goal: state.sleepGoal, unit: 30, least: 8, say: (up, c) => `Tu coches ${up ? 'plus' : 'moins'} de routines ${slept(c)}`, show: percent },
    { list: pairs(free, steps), goal: 1, unit: 1, least: 600, say: up => `Tu marches ${up ? 'plus' : 'moins'} le week-end qu'en semaine`, show: n => `${count(n)} pas` },
    { list: pairs(free, d => night(d)), goal: 1, unit: 1, least: 15, say: up => `Tu dors ${up ? 'plus' : 'moins'} longtemps le week-end qu'en semaine`, show: hours },
  ];
  const mean = l => l.reduce((a, b) => a + b, 0) / l.length, spread = l => { const m = mean(l); return l.reduce((a, b) => a + (b - m) ** 2, 0) / (l.length - 1) / l.length; };
  const found = all.flatMap(({ list, goal, unit, least, say, show }) => {
    if (list.length < 14) return [];
    const split = c => [list.filter(p => p[0] >= c).map(p => p[1]), list.filter(p => p[0] < c).map(p => p[1])];
    const middle = Math.round(list.map(p => p[0]).sort((a, b) => a - b)[list.length >> 1] / unit) * unit;
    const cut = [goal, middle].find(c => split(c).every(l => l.length >= 5));
    if (cut === undefined) return [];
    const [high, low] = split(cut), gap = mean(high) - mean(low), noise = Math.sqrt(spread(high) + spread(low));
    if (Math.abs(gap) < least || Math.abs(gap) < 2.5 * noise) return [];
    return [{ text: say(gap > 0, cut), detail: `${show(mean(high))} en moyenne, contre ${show(mean(low))}` }];
  });
  if (found.length) return found[Math.floor(daysSince('2024-01-01', today) / 7) % found.length];
  const most = Math.max(...all.map(x => x.list.length));
  return { text: '', left: most < 14 ? 14 - most : 0, any: Object.keys(state.steps).length + Object.keys(state.nights).length > 0 };
}

/* ---------- Bilan de la semaine ---------- */

// Le dimanche clôt la semaine en cours ; les autres jours, on regarde la dernière terminée.
export const weekEnd = today => addDays(today, -weekday(today));

export function weekReview(state, end) {
  const total = (from, to) => {
    const rows = state.routines.map(r => {
      const row = { id: r.id, title: r.title, done: 0, total: 0 };
      for (let day = from; day <= to; day = addDays(day, 1)) {
        const d = routineDay(state, r, day);
        if (d) { row.done += d.done; row.total += d.total; }
      }
      return row;
    }).filter(r => r.total);
    const done = rows.reduce((n, r) => n + r.done, 0), all = rows.reduce((n, r) => n + r.total, 0);
    return { rows, done, total: all, rate: all ? Math.round(done / all * 100) : null };
  };
  const from = addDays(end, -6);
  const now = total(from, end), before = total(addDays(from, -7), addDays(from, -1));
  now.rows.sort((a, b) => b.done / b.total - a.done / a.total);
  const nights = Array.from({ length: 7 }, (_, i) => state.nights[addDays(from, i)]).filter(Boolean).map(asleep);
  return { ...now, from, end, previous: before.rate, night: nights.length ? Math.round(nights.reduce((a, b) => a + b, 0) / nights.length) : null, tasksDone: state.tasks.filter(t => t.doneOn >= from && t.doneOn <= end).length };
}

// Ce qui ne prend pas depuis trois semaines : un jour jamais coché, ou un horaire souvent sauté.
export function advice(state, today) {
  const out = [];
  for (const r of state.routines) {
    if (r.end || isOff(r)) continue;
    const { days, slots } = currentVersion(r);
    const byDay = {}, bySlot = {};
    for (let i = 1; i <= 21; i++) {
      const day = addDays(today, -i);
      if (!isScheduled(r, day)) continue;
      for (const s of versionOn(r, day).slots) {
        const key = `${r.id}:${s.id}`;
        if (state.skips[day]?.[key]) continue;
        const hit = state.done[day]?.[key] ? 1 : 0;
        for (const [map, k] of [[byDay, weekday(day)], [bySlot, s.id]]) { map[k] ??= { n: 0, hit: 0 }; map[k].n++; map[k].hit += hit; }
      }
    }
    const kept = Object.values(bySlot).some(s => s.hit);
    const deadDay = days.length > 1 && kept && days.find(d => byDay[d]?.n >= 3 && !byDay[d].hit);
    if (deadDay !== undefined && deadDay !== false) out.push({ key: `jour:${r.id}:${deadDay}`, routineId: r.id, title: r.title, day: deadDay });
    const weak = slots.length > 1 && slots.find(s => bySlot[s.id]?.n >= 7 && bySlot[s.id].hit / bySlot[s.id].n < 0.35);
    if (weak) out.push({ key: `horaire:${r.id}:${weak.id}`, routineId: r.id, title: r.title, slot: weak.id, time: weak.time });
  }
  return out.filter(a => !(state.dismissed[a.key] > addDays(today, -21))).slice(0, 2);
}

export function applyAdvice(state, a, today) {
  const r = state.routines.find(x => x.id === a.routineId), v = currentVersion(r);
  setSchedule(r, v.days.filter(d => d !== a.day), v.slots.filter(s => s.id !== a.slot), today);
}

/* ---------- Suggestion d'horaire ---------- */

export function suggestion(state, today) {
  for (const r of state.routines) {
    if (r.end || isOff(r)) continue;
    for (const s of currentVersion(r).slots) {
      const key = `${r.id}:${s.id}`;
      if (!s.time || (state.dismissed[key] && state.dismissed[key] > addDays(today, -14))) continue;
      const gaps = [];
      for (let i = 1; i <= 7; i++) {
        const day = addDays(today, -i);
        const stamp = state.done[day]?.[key];
        if (typeof stamp !== 'number' || versionOn(r, day)?.slots.find(x => x.id === s.id)?.time !== s.time) continue;
        const at = new Date(stamp);
        if (dayKey(at) === day) gaps.push(at.getHours() * 60 + at.getMinutes() - toMinutes(s.time));
      }
      if (gaps.length < 4) continue;
      const median = gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
      if (median < 20 || median > 180) continue;
      const to = Math.round((toMinutes(s.time) + median) / 5) * 5;
      if (to < 1440) return { key, routineId: r.id, slotId: s.id, title: r.title, from: s.time, to: toTime(to) };
    }
  }
  return null;
}

export function applySuggestion(state, sug, today) {
  const routine = state.routines.find(r => r.id === sug.routineId);
  const { days, slots } = currentVersion(routine);
  setSchedule(routine, days, slots.map(s => (s.id === sug.slotId ? { ...s, time: sug.to } : s)), today);
}

/* ---------- Saisie en français : « Course à pied samedi 10h » ---------- */

const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function parseQuick(input, today) {
  // On cherche dans une copie sans accents de même longueur, pour découper le texte d'origine aux mêmes positions.
  let text = input.normalize('NFC').replace(/[’]/g, "'");
  const out = { title: '', date: null, days: null, times: [] };
  let found = false;
  const take = (pattern, use) => {
    const re = new RegExp(`(^|[\\s,])(?:${pattern})(?=$|[\\s,.!])`, 'i');
    const flat = [...text].map(c => plain(c) || c).join('');
    const m = flat.length === text.length ? re.exec(flat) : null;
    if (!m || use(...m.slice(2)) === false) return false;
    text = `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`;
    return (found = true);
  };
  const D = DAYS.join('|');
  const dayIndex = name => DAYS.findIndex(d => name.toLowerCase().startsWith(d));

  take('urgente?', () => { out.urgent = true; });

  // Revient après avoir été faite
  const UNIT = { jour: 'day', semaine: 'week', mois: 'month', an: 'year' };
  take('tou(?:s|tes) les (\\d{1,3}) (jour|semaine|mois|an)s?', (n, unit) => (Number(n) ? void (out.every = `${Number(n)} ${UNIT[unit.toLowerCase()]}`) : false))
    || take('(?:tou(?:s|tes) les|chaque) (semaine|mois|an)s?', unit => { out.every = `1 ${UNIT[unit.toLowerCase()]}`; });

  // Répétitions
  take(`(?:tous les|chaque) ((?:${D})s?(?:(?:\\s*,\\s*|\\s+et\\s+)(?:${D})s?)*)`, list => {
    out.days = list.split(/\s*,\s*|\s+et\s+/i).map(dayIndex);
  });
  if (!out.days) take('tous les jours|chaque jour|quotidiennement', () => { out.days = [...EVERY_DAY]; });
  if (!out.days) take('(?:tous les|chaque)(?= (?:matin|midi|soir)s?(?:$|[\\s,]))', () => { out.days = [...EVERY_DAY]; });
  if (!out.days) take('en semaine', () => { out.days = [1, 2, 3, 4, 5]; });
  if (!out.days) take('(?:tous les|chaque|le) week-?ends?', () => { out.days = [6, 0]; });

  // Date unique
  const setDate = day => { out.date = day; };
  const realDate = (y, m, d) => { const k = `${y}-${pad(m)}-${pad(d)}`; return dayKey(toDate(k)) === k ? k : null; };
  const upcoming = (m, d) => {
    const year = Number(today.slice(0, 4));
    const day = realDate(year, m, d);
    return day && day >= today ? day : realDate(year + 1, m, d);
  };
  if (!out.days) {
    take('apres-demain', () => setDate(addDays(today, 2)))
      || take('demain', () => setDate(addDays(today, 1)))
      || take("aujourd'hui", () => setDate(today))
      || take('ce(?= (?:soir|matin|midi))', () => setDate(today))
      || take('dans (\\d{1,3}) jours?', n => setDate(addDays(today, Number(n))))
      || take(`(?:le )?(?:(?:${D}) )?(\\d{1,2})(?:er)? (${MONTHS.map(plain).join('|')})`, (d, m) => {
        const day = upcoming(MONTHS.map(plain).indexOf(m.toLowerCase()) + 1, Number(d));
        return day ? setDate(day) : false;
      })
      || take('(?:le )?(\\d{1,2})/(\\d{1,2})', (d, m) => {
        const day = Number(m) >= 1 && Number(m) <= 12 ? upcoming(Number(m), Number(d)) : null;
        return day ? setDate(day) : false;
      })
      || take(`(${D})(?: prochain)?`, name => setDate(addDays(today, ((dayIndex(name) - weekday(today) + 6) % 7) + 1)));
  }

  if (out.every && !out.date) out.date = today;

  // Heures
  const addTime = (h, m) => {
    if (Number(h) > 23 || Number(m || 0) > 59) return false;
    out.times.push(`${pad(h)}:${pad(m || 0)}`);
  };
  while (take('(?:(?:a|vers|et) )?(\\d{1,2}) ?[h:] ?(\\d{2})?', addTime)) { /* toutes les heures écrites */ }
  const moments = [['apres-midi', '15:00'], ['matins?', '08:00'], ['midis?', '12:30'], ['soirs?', '20:00']];
  const explicit = out.times.length > 0;
  for (const [word, time] of moments) {
    take(`(?:(?:et|le|a|l') ?)?${word}`, () => { if (!explicit) out.times.push(time); });
  }
  out.times = [...new Set(out.times)].sort();

  out.title = text.replace(/\s*,\s*(?=,|$)/g, ' ').replace(/\s+/g, ' ').trim().replace(/(?:\s+(?:et|à|le|vers)|\s*,)+$/i, '').replace(/^,\s*/, '');
  return found && out.title ? out : null;
}

export function quickLabel(q, today) {
  const when = q.days ? scheduleLabel({ days: q.days, slots: [] }) : dayLabel(q.date ?? today, today);
  return [when, ...(q.times.length ? [q.times.join(', ')] : []), ...(q.every ? [`puis ${everyLabel(q.every)} après`] : []), ...(q.urgent ? ['urgent'] : [])].join(' · ');
}

/* ---------- Export calendrier (.ics) : c'est l'iPhone qui sonne ---------- */

const icsText = s => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');

// La norme limite les lignes à 75 octets ; on coupe sans casser un caractère accentué.
function fold(line) {
  const encoder = new TextEncoder();
  const parts = [];
  let current = '', size = 0;
  for (const c of line) {
    const n = encoder.encode(c).length;
    if (size + n > 74) { parts.push(current); current = ''; size = 0; }
    current += c; size += n;
  }
  return [...parts, current].join('\r\n ');
}

export function toICS(state, today, onlyId = null) {
  const CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kairo//FR', 'CALSCALE:GREGORIAN'];
  let count = 0;
  const event = (id, title, note, day, time, rule) => {
    count++;
    const start = `${day.replace(/-/g, '')}T${time.replace(':', '')}00`;
    lines.push('BEGIN:VEVENT', `UID:${id}@kairo`, `DTSTAMP:${stamp}`, `DTSTART:${start}`, 'DURATION:PT15M', `SUMMARY:${icsText(title)}`);
    if (note) lines.push(`DESCRIPTION:${icsText(note)}`);
    if (rule) lines.push(`RRULE:${rule}`);
    lines.push('TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(title)}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
  };
  for (const r of state.routines) {
    if (r.end || isOff(r) || (onlyId && r.id !== onlyId)) continue;
    const { days, slots } = currentVersion(r);
    if (!days.length) continue;
    let first = r.start > today ? r.start : today;
    while (!days.includes(weekday(first))) first = addDays(first, 1);
    const rule = days.length === 7 ? 'FREQ=DAILY' : `FREQ=WEEKLY;BYDAY=${EVERY_DAY.filter(d => days.includes(d)).map(d => CODES[d]).join(',')}`;
    for (const s of slots) if (s.time) event(`${r.id}-${s.id}`, r.title, r.note, first, s.time, rule);
  }
  for (const t of state.tasks) {
    if (t.doneOn || !t.date || !t.time || t.date < today || (onlyId && t.id !== onlyId)) continue;
    event(t.id, t.title, t.note, t.date, t.time);
  }
  lines.push('END:VCALENDAR');
  return { count, text: lines.map(fold).join('\r\n') + '\r\n' };
}

/* ---------- RER ---------- */

// Île-de-France Mobilités (format SIRI) : une valeur arrive seule, dans un objet ou dans une liste.
const siri = x => { const v = Array.isArray(x) ? x[0] : x; return String((v && typeof v === 'object' ? v.value : v) ?? ''); };
// Garde les RER B qui partent de la gare. Renvoie null si la réponse n'a pas la forme attendue.
export function readTrains(raw) {
  const visits = raw?.Siri?.ServiceDelivery?.StopMonitoringDelivery;
  if (!Array.isArray(visits)) return null;
  const list = [];
  for (const { MonitoredVehicleJourney: j } of visits.flatMap(d => d.MonitoredStopVisit ?? [])) {
    const c = j?.MonitoredCall;
    if (!c || !siri(j.LineRef).includes('C01743')) continue;
    const real = Date.parse(c.ExpectedDepartureTime), plan = Date.parse(c.AimedDepartureTime), at = real || plan || Date.parse(c.ExpectedArrivalTime);
    const to = (siri(j.DestinationName) || siri(c.DestinationDisplay) || siri(j.DirectionName)).replace(/^Gare (de |d')/i, '');
    if (!at || !to || /villeparisis/i.test(to)) continue;
    list.push({ at, late: real && plan ? Math.max(0, Math.round((real - plan) / 60000)) : 0, to, way: /^mitry/i.test(to) ? 'mitry' : 'paris', track: siri(c.DeparturePlatformName) || siri(c.ArrivalPlatformName), live: !!real, off: /cancel/i.test(siri(c.DepartureStatus) || siri(c.ArrivalStatus)) });
  }
  return list.sort((a, b) => a.at - b.at);
}
// Les perturbations de la ligne, dates au format 20261224T104500.
const ms = s => { const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)/.exec(s ?? ''); return m ? new Date(m[1], m[2] - 1, m[3], m[4], m[5]).getTime() : NaN; };
export function readAlerts(raw) {
  return (raw?.disruptions ?? []).filter(d => !(d.tags ?? []).includes('Ascenseur')).map(d => {
    const said = name => d.messages?.find(m => m.channel?.name === name)?.text;
    return { title: said('titre') ?? d.severity?.name ?? 'Perturbation', text: said('moteur') ?? said('email') ?? '', on: (d.application_periods ?? []).map(p => [ms(p.begin) || 0, ms(p.end) || 8e15]) };
  });
}
/* ---------- Trajets ---------- */

export const readPlaces = raw => (raw?.places ?? []).filter(p => p.id && p.name).map(p => ({ id: p.id, name: p.name }));

const hex = (s, other) => (/^[0-9a-f]{6}$/i.test(s ?? '') ? `#${s}` : other), spot = p => (p?.stop_point?.name ?? p?.name ?? '').replace(/ \([^()]*\)$/, '');
const TROUBLE = ['NO_SERVICE', 'REDUCED_SERVICE', 'SIGNIFICANT_DELAYS', 'DETOUR', 'MODIFIED_SERVICE'];
// Chaque trajet devient une suite simple : à pied, en transport, changement.
export function readJourneys(raw) {
  const troubles = new Map((raw?.disruptions ?? []).filter(d => TROUBLE.includes(d.severity?.effect) && !(d.tags ?? []).includes('Ascenseur')).map(d => [d.id, d.messages?.find(m => m.channel?.name === 'titre')?.text ?? 'Trafic perturbé']));
  const seen = new Set(), list = [];
  for (const j of raw?.journeys ?? []) {
    const parts = [];
    let gap = [];
    const all = j.sections ?? [], minutes = s => Math.round((s.duration ?? 0) / 60), onFoot = s => ['street_network', 'transfer', 'crow_fly'].includes(s.type) && s.transfer_type !== 'stay_in';
    const flush = (last, next) => {
      const feet = gap.filter(onFoot), walk = Math.round(feet.reduce((n, s) => n + (s.duration ?? 0), 0) / 60), path = feet.flatMap(s => s.geojson?.coordinates ?? []);
      if (last && next) parts.push({ kind: 'change', walk, wait: Math.max(0, Math.round((next - last.arr) / 60000) - walk), stay: gap.some(s => s.transfer_type === 'stay_in'), path });
      else if (walk) parts.push({ kind: 'walk', min: walk, dep: ms(feet[0].departure_date_time), arr: ms(feet.at(-1).arrival_date_time), path });
      gap = [];
    };
    for (const s of all) {
      const i = s.display_informations;
      if (!i || !['public_transport', 'on_demand_transport'].includes(s.type)) { gap.push(s); continue; }
      const dep = ms(s.departure_date_time), arr = ms(s.arrival_date_time), base = ms(s.base_departure_date_time), mode = (i.commercial_mode ?? '').replace('Metro', 'Métro');
      flush(parts.findLast?.(p => p.kind === 'ride') ?? parts.filter(p => p.kind === 'ride').at(-1), dep);
      parts.push({ kind: 'ride', label: `${mode} ${i.code ?? ''}`.trim() || i.label || 'Ligne', color: hex(i.color, '#6a6a73'), ink: hex(i.text_color, '#ffffff'), dir: spot({ name: i.direction || i.headsign }), from: spot(s.from), to: spot(s.to), dep, arr,
        min: minutes(s), stops: Math.max(0, (s.stop_date_times ?? []).length - 1), late: base ? Math.round((dep - base) / 60000) : 0, path: s.geojson?.coordinates ?? [], trouble: (i.links ?? []).map(l => troubles.get(l.id)).find(Boolean) ?? '' });
    }
    flush();
    const rides = parts.filter(p => p.kind === 'ride'), dep = ms(j.departure_date_time), arr = ms(j.arrival_date_time), key = `${dep} ${arr} ${rides.map(p => p.label)}`;
    if (!dep || !arr || !parts.length || seen.has(key)) continue;
    seen.add(key);
    list.push({ dep, arr, min: Math.round((arr - dep) / 60000), rides: rides.length, changes: Math.max(0, rides.length - 1 - parts.filter(p => p.stay).length), walk: parts.reduce((n, p) => n + (p.kind === 'walk' ? p.min : p.walk ?? 0), 0), parts });
  }
  return list.sort((a, b) => a.dep - b.dep || a.arr - b.arr);
}
// Le trajet montré d'abord : celui qui arrive le premier, ou celui qui part le plus tard si l'heure d'arrivée est fixée.
export const bestJourney = (list, arrival) => list.reduce((best, j, i) => ((arrival ? j.dep > list[best].dep : j.arr < list[best].arr || (j.arr === list[best].arr && j.dep > list[best].dep)) ? i : best), 0);

export const minutesTo = (at, now) => Math.floor(at / 60000) - Math.floor(now / 60000);
export const nextTrains = (list, way, now) => (list ?? []).filter(t => t.way === way && minutesTo(t.at, now) >= 0);

/* ---------- Trajets fréquents ---------- */

// often : [{ from, to, n, last }]. Le même trajet relu dans la demi-heure ne compte qu'une fois.
export function noteTrip(often, from, to, now) {
  const old = often.find(x => x.from.id === from.id && x.to.id === to.id), pair = p => ({ id: p.id, name: p.name });
  if (old && now - old.last < 30 * 60000) return often;
  return [{ from: pair(from), to: pair(to), n: (old?.n ?? 0) + 1, last: now }, ...often.filter(x => x !== old)].slice(0, 12);
}
// Les trois plus utiles : un trajet compte moins quand il date.
export const oftenTrips = (often, now) => often.map(x => ({ x, w: x.n / (1 + (now - x.last) / (14 * 86400000)) })).sort((a, b) => b.w - a.w || b.x.last - a.x.last).slice(0, 3).map(({ x }) => x);

/* ---------- Cours ---------- */

// points : [[jour, prix]] du plus ancien au plus récent ; now : le dernier cours, qui remplace ou complète celui du jour.
export function stretch(points, days, now) {
  const all = [...points.filter(([d]) => d < now[0]), now], from = addDays(now[0], -days), start = Math.max(0, all.findLastIndex(([d]) => d <= from));
  const list = all.slice(start), prices = list.map(([, p]) => p);
  return { list, low: Math.min(...prices), high: Math.max(...prices), change: (now[1] / prices[0] - 1) * 100 };
}

/* ---------- Recherche partout ---------- */

// Sans accents ni majuscules ; la longueur ne change pas, pour retrouver le passage dans le texte.
export const bare = s => [...String(s ?? '')].map(c => (c.length > 1 ? c : plain(c).toLowerCase().slice(0, 1) || c)).join('');
// Tous les mots doivent y être. Un rendez-vous qui se répète ne sort qu'une fois : le prochain, sinon le dernier passé.
export function findAll(state, days, input, today) {
  const words = bare(input).split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const hit = (...texts) => { const all = bare(texts.join(' ')); return words.every(w => all.includes(w)); };
  const rank = title => (bare(title).startsWith(words[0]) ? 0 : 1), byTitle = (a, b) => rank(a.title) - rank(b.title);
  const tasks = state.tasks.map(t => {
    const steps = (t.checks ?? []).map(c => c.title);
    return hit(t.title) ? { t, why: '' } : hit(t.title, t.note) ? { t, why: 'note' } : hit(t.title, t.note, ...steps) ? { t, why: steps.find(s => words.some(w => bare(s).includes(w))) ?? '' } : null;
  }).filter(Boolean).sort((a, b) => !!a.t.doneOn - !!b.t.doneOn || !!a.why - !!b.why || byTitle(a.t, b.t));
  const seen = new Map();
  for (const day of Object.keys(days).sort()) for (const e of days[day]) {
    if (!hit(e.title, e.place)) continue;
    const key = `${e.calendar}|${e.title}`, kept = seen.get(key);
    if (!kept || kept.day < today) seen.set(key, { e, day });
  }
  const events = [...seen.values()].sort((a, b) => (a.day < today) - (b.day < today) || (a.day < today ? b.day.localeCompare(a.day) : a.day.localeCompare(b.day)));
  return { tasks, events, routines: state.routines.filter(r => !r.end && hit(r.title, r.note)).sort(byTitle), places: [...state.areas, ...state.projects].filter(p => hit(p.title, p.note)).sort(byTitle) };
}

/* ---------- Pas ---------- */

// « 5 320 », « 5,320 » ou « 5320.0 » : trois chiffres après un séparateur sont des milliers, sauf après un grand nombre.
function readCount(text) {
  const m = text.replace(/[\s\u00a0\u202f]/g, '').match(/\d+(?:[.,]\d+)*/);
  if (!m) return null;
  const parts = m[0].split(/[.,]/), whole = parts[0].length <= 3 && parts.slice(1).every(x => x.length === 3);
  const n = Math.round(Number(whole ? parts.join('') : `${parts[0]}.${parts[1] ?? 0}`));
  return n <= MAX_STEPS ? n : null;
}
function readDay(line, today) {
  const at = (m, y, mo, d) => { const day = `${y}-${pad(mo)}-${pad(d)}`; return isDay(day) && dayKey(toDate(day)) === day ? { day, rest: line.replace(m[0], ' ') } : null; };
  let m = line.match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?/);
  if (m) return at(m, m[1], m[2], m[3]);
  m = line.match(/(\d{1,2})[/.](\d{1,2})[/.](\d{4}|\d{2})(?!\d)/);
  if (m) return at(m, m[3].length === 2 ? `20${m[3]}` : m[3], m[2], m[1]);
  m = line.match(/aujourd.?hui|\bhier\b/i);
  if (m) return { day: /hier/i.test(m[0]) ? addDays(today, -1) : today, rest: line.replace(m[0], ' ') };
  m = line.match(/(\d{1,2})(?:er)?\s+(\p{L}{3,9})\.?(?:\s+(\d{4})(?!\d))?/u);
  const month = m ? MONTHS.findIndex(x => plain(x).startsWith(plain(m[2].toLowerCase()))) : -1;
  if (month < 0) return null;
  // Sans année : la dernière fois que ce jour est passé.
  const year = m[3] ?? today.slice(0, 4), found = at(m, year, month + 1, m[1]);
  return !m[3] && (!found || found.day > today) ? at(m, year - 1, month + 1, m[1]) : found;
}
// « 3,9 » ou « 70.25 » : ici, le séparateur est toujours une virgule.
export function readDecimal(text, min, max, digits) {
  const m = String(text ?? '').replace(/[\s\u00a0\u202f]/g, '').match(/\d+(?:[.,]\d+)?/);
  const n = m ? Number(Number(m[0].replace(',', '.')).toFixed(digits)) : NaN;
  return n >= min && n <= max ? n : null;
}
// Le relevé copié par le raccourci : une ligne par jour, date puis nombre de pas. Une ligne qui commence par « km » donne la distance.
// Un nombre seul vaut pour les pas d'aujourd'hui.
export function readSteps(text, today) {
  const source = String(text ?? '').slice(0, 20000).normalize('NFC').trim(), days = {}, walks = {};
  if (/^[\d\s.,\u00a0\u202f]+(?:pas|steps|count)?$/i.test(source) && !/\n/.test(source) && !readDay(source, today)) {
    const n = readCount(source);
    return n === null ? { days, walks, why: 'none' } : { days: { [today]: n }, walks, why: '' };
  }
  for (const line of source.split(/\r?\n/)) {
    const found = readDay(line, today);
    if (!found || found.day > today) continue;
    const km = /^\s*(?:km|distance)(?!\p{L})/iu.test(line), kind = km ? walks : days;
    const rest = found.rest.replace(/(?:à|,)?\s*\d{1,2}[:h]\d{2}(?::\d{2})?/g, ' '), n = km ? readDecimal(rest, 0, 300, 2) : readCount(rest);
    if (n === null) continue;
    if (found.day in kind) return { days: {}, walks: {}, why: 'group' };
    kind[found.day] = n;
  }
  return { days, walks, why: Object.keys({ ...days, ...walks }).length ? '' : 'none' };
}
// Le premier jour d'un relevé peut être coupé : pour un jour passé, on garde le plus grand nombre.
export function keepSteps(state, { days, walks }, today, at) {
  for (const [from, to] of [[days, state.steps], [walks, state.walks]]) {
    for (const [day, n] of Object.entries(from)) to[day] = day === today ? n : Math.max(n, to[day] ?? 0);
  }
  state.stepsAt = at;
}

/* ---------- Poids ---------- */

const known = o => Object.keys(o).sort();
export const lastWeight = (state, today) => { const day = known(state.weights).filter(d => d <= today).at(-1); return day ? { day, kg: state.weights[day] } : null; };
// Évolution depuis la plus ancienne pesée des 30 derniers jours, null s'il n'y en a qu'une.
export function weightChange(state, today) {
  const days = known(state.weights).filter(d => d <= today && d >= addDays(today, -30));
  return days.length < 2 ? null : { since: days[0], by: Number((state.weights[days.at(-1)] - state.weights[days[0]]).toFixed(1)) };
}
// Points d'une courbe, de 0 à 1 en largeur ; un jour sans mesure n'en a pas.
export const curve = (values, today, length) => Array.from({ length }, (_, i) => ({ x: i / (length - 1), y: values[addDays(today, i - length + 1)] })).filter(p => p.y !== undefined);
