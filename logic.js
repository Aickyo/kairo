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

export const emptyState = () => ({ v: 1, name: '', ready: false, routines: [], tasks: [], done: {}, dismissed: {} });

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
    versions: r.versions.filter(v => isObject(v) && isDay(v.from) && Array.isArray(v.days) && Array.isArray(v.slots)).map(v => ({
      from: v.from,
      days: v.days.filter(d => EVERY_DAY.includes(d)),
      slots: v.slots.filter(s => isObject(s) && s.id).map(s => ({ id: text(s.id, 40), time: isTime(s.time) ? s.time : '' })),
    })),
  })).filter(r => r.versions.length);
  const tasks = raw.tasks.filter(t => isObject(t) && t.id).map(t => ({
    id: text(t.id, 40), title: text(t.title, 200), note: text(t.note, 500),
    date: isDay(t.date) ? t.date : null, time: isTime(t.time) ? t.time : '', doneOn: isDay(t.doneOn) ? t.doneOn : null,
  }));
  const done = {};
  for (const [day, checks] of Object.entries(isObject(raw.done) ? raw.done : {})) {
    if (isDay(day) && isObject(checks)) done[day] = { ...checks };
  }
  return {
    v: 1, name: text(raw.name, 40), ready: !!raw.ready, routines, tasks, done,
    dismissed: isObject(raw.dismissed) ? { ...raw.dismissed } : {},
  };
}

/* ---------- Routines ---------- */

// Chaque changement d'horaire crée une version datée : le passé garde le programme de l'époque.
export const versionOn = (routine, day) => routine.versions.filter(v => v.from <= day).at(-1);
export const currentVersion = routine => routine.versions.at(-1);

export const isScheduled = (routine, day) =>
  day >= routine.start && (!routine.end || day <= routine.end) && !!versionOn(routine, day)?.days.includes(weekday(day));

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
      list.push({ kind: 'routine', id: r.id, key, title: r.title, note: r.note, time: s.time, done: !!state.done[day]?.[key] });
    }
  }
  for (const t of state.tasks) {
    const late = day === today && t.date && t.date < today && (!t.doneOn || t.doneOn === today);
    if (t.date !== day && !late) continue;
    list.push({ kind: 'task', id: t.id, key: t.id, title: t.title, note: t.note, time: late ? '' : t.time, done: !!t.doneOn, lateFrom: late ? t.date : null });
  }
  return list.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
}

export function toggle(state, kind, id, key, day, now) {
  if (kind === 'task') {
    const task = state.tasks.find(t => t.id === id);
    if (task) task.doneOn = task.doneOn ? null : dayKey(now);
    return;
  }
  const checks = (state.done[day] ??= {});
  if (checks[key]) delete checks[key]; else checks[key] = now.getTime();
}

export function progress(state, day, today) {
  const list = occurrences(state, day, today);
  return { done: list.filter(o => o.done).length, total: list.length };
}

// Ce qui vient de passer (moins d'une heure) reste « la prochaine étape » : on coche rarement à la minute.
export function nextStep(list, time) {
  const open = list.filter(o => !o.done);
  return open.find(o => o.time && toMinutes(o.time) >= toMinutes(time) - 60) ?? open.find(o => !o.time) ?? open[0] ?? null;
}

export function routineDone(state, routine, day) {
  return versionOn(routine, day).slots.every(s => state.done[day]?.[`${routine.id}:${s.id}`]);
}

// Jours prévus d'affilée entièrement cochés. Aujourd'hui ne casse pas la série tant qu'il n'est pas fini.
export function streak(state, routine, today) {
  let count = 0;
  for (let day = today; day >= routine.start; day = addDays(day, -1)) {
    if (!isScheduled(routine, day)) continue;
    if (routineDone(state, routine, day)) count++;
    else if (day !== today) break;
  }
  return count;
}

/* ---------- Suggestion d'horaire ---------- */

export function suggestion(state, today) {
  for (const r of state.routines) {
    if (r.end) continue;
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
  return [when, ...(q.times.length ? [q.times.join(', ')] : [])].join(' · ');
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
    if (r.end || (onlyId && r.id !== onlyId)) continue;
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
