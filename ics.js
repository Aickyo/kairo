// Lecture d'un agenda .ics (Proton, Google, Apple…) : événements simples, sur plusieurs jours et récurrents.
// Une « heure murale » est stockée comme si elle était en UTC, puis convertie avec le fuseau de l'événement.

import { dayKey, addDays, nowTime, toDate } from './logic.js';

const DAY = 86400000;
const CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

const unescape = s => s.replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c)).trim();

function wall(value) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?)?(Z)?$/.exec(value);
  return m && { ms: Date.UTC(m[1], m[2] - 1, m[3], m[4] ?? 0, m[5] ?? 0, m[6] ?? 0), dateOnly: !m[4], utc: !!m[7] };
}

const formats = new Map();
function formatFor(zone) {
  if (!formats.has(zone)) {
    let format = null;
    try {
      format = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    } catch { /* fuseau inconnu : on lira l'heure comme locale */ }
    formats.set(zone, format);
  }
  return formats.get(zone);
}
function instant(ms, zone) {
  if (zone === 'UTC') return ms;
  const format = zone && formatFor(zone);
  if (!format) {
    const d = new Date(ms);
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()).getTime();
  }
  const offset = at => {
    const p = Object.fromEntries(format.formatToParts(at).map(x => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - at;
  };
  const guess = ms - offset(ms);
  return ms - offset(guess);
}

export function calendarName(text) {
  const m = /^X-WR-CALNAME[^:\r\n]*:(.*)$/m.exec(text.replace(/\r?\n[ \t]/g, ''));
  return m ? unescape(m[1]).slice(0, 60) : '';
}

const cssColor = s => /^#[0-9a-f]{6}/i.exec(s.trim())?.[0] ?? (/^[a-z]{3,20}$/i.test(s.trim()) ? s.trim() : '');
// Couleur de l'agenda, si le fichier la donne avant le premier événement.
export function calendarColor(text) {
  const m = /^(?:X-APPLE-CALENDAR-COLOR|COLOR)[^:\r\n]*:(.*)$/m.exec(text.split('BEGIN:VEVENT')[0]);
  return m ? cssColor(m[1]) : '';
}

// Un mois en semaines, façon agenda : chaque événement est une barre posée sur une ligne libre.
export function monthWeeks(month, eventsOn, rows = 3) {
  const first = `${month}-01`, weeks = [];
  let day = addDays(first, -((toDate(first).getDay() + 6) % 7));
  while (day.slice(0, 7) <= month) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(day, i)), seen = new Map(), lanes = [], bars = [], more = {};
    for (const d of days) for (const e of eventsOn(d)) if (!seen.has(e.id)) seen.set(e.id, { e, start: days.indexOf(d), end: e.last > days[6] ? 6 : days.indexOf(e.last) });
    const sorted = [...seen.values()].sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start) || b.e.allDay - a.e.allDay || a.e.time.localeCompare(b.e.time));
    for (const { e, start, end } of sorted) {
      let lane = lanes.findIndex(busy => busy < start);
      if (lane < 0) lane = lanes.length;
      lanes[lane] = end;
      if (lane < rows) bars.push({ e, lane, start, span: end - start + 1, before: e.first < days[0], after: e.last > days[6] });
      else for (let i = start; i <= end; i++) more[days[i]] = (more[days[i]] ?? 0) + 1;
    }
    weeks.push({ days, bars, more });
    day = addDays(day, 7);
  }
  return weeks;
}

export function parseICS(text) {
  if (!/BEGIN:VCALENDAR/.test(text)) throw new Error("Ce n'est pas un agenda");
  const events = [];
  let current = null, nested = 0;
  for (const line of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    if (line === 'BEGIN:VEVENT') { current = { exdates: [] }; nested = 0; continue; }
    if (!current) continue;
    if (line === 'END:VEVENT') { if (current.start && current.uid) events.push(current); current = null; continue; }
    if (line.startsWith('BEGIN:')) { nested++; continue; }
    if (line.startsWith('END:')) { nested--; continue; }
    const m = nested ? null : /^([A-Z-]+)((?:;[^=:;]+=(?:"[^"]*"|[^;:]*))*):(.*)$/i.exec(line);
    if (!m) continue;
    const name = m[1].toUpperCase(), value = m[3];
    const zone = /;TZID="?([^";:]+)/i.exec(m[2])?.[1];
    const date = v => { const w = wall(v); return w && { ...w, zone: w.utc ? 'UTC' : zone ?? null }; };
    if (name === 'UID') current.uid = value;
    else if (name === 'SUMMARY') current.title = unescape(value);
    else if (name === 'LOCATION') current.place = unescape(value);
    else if (name === 'COLOR') current.color = cssColor(value);
    else if (name === 'STATUS') current.cancelled = value === 'CANCELLED';
    else if (name === 'DTSTART') current.start = date(value);
    else if (name === 'DTEND') current.end = date(value);
    else if (name === 'DURATION') current.duration = value;
    else if (name === 'RECURRENCE-ID') current.replaces = date(value);
    else if (name === 'EXDATE') current.exdates.push(...value.split(',').map(date).filter(Boolean));
    else if (name === 'RRULE') current.rule = Object.fromEntries(value.split(';').map(p => p.split('=')));
  }
  return events;
}

function lengthOf(e) {
  if (e.end) {
    const same = e.end.zone === e.start.zone;
    return Math.max(0, same ? e.end.ms - e.start.ms : instant(e.end.ms, e.end.zone) - instant(e.start.ms, e.start.zone));
  }
  const m = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(e.duration ?? '');
  if (m) return ((+m[1] || 0) * 7 + (+m[2] || 0)) * DAY + (+m[3] || 0) * 3600000 + (+m[4] || 0) * 60000;
  return e.start.dateOnly ? DAY : 0;
}

// Heures murales successives d'une règle de répétition, jusqu'à la limite donnée.
function* repeats(e, limit) {
  const { start, rule } = e;
  const step = Math.max(1, Number(rule.INTERVAL) || 1);
  const list = key => rule[key]?.split(',') ?? null;
  const byDay = list('BYDAY')?.map(x => ({ n: parseInt(x, 10) || 0, day: CODES.indexOf(x.slice(-2)) }));
  const months = list('BYMONTH')?.map(Number), monthDays = list('BYMONTHDAY')?.map(Number), positions = list('BYSETPOS')?.map(Number);
  const until = rule.UNTIL ? wall(rule.UNTIL) : null;
  const over = ms => until && (until.utc && !start.dateOnly ? instant(ms, start.zone) > until.ms : until.dateOnly ? ms >= until.ms + DAY : ms > until.ms);
  const first = new Date(start.ms), clock = start.ms % DAY, base = start.ms - clock;
  let left = Number(rule.COUNT) || Infinity;

  const monthSet = (year, month) => {
    const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const all = Array.from({ length: count }, (_, i) => i + 1);
    const dow = d => new Date(Date.UTC(year, month, d)).getUTCDay();
    let days = all;
    if (monthDays) days = days.filter(d => monthDays.includes(d) || monthDays.includes(d - count - 1));
    if (byDay) days = days.filter(d => byDay.some(b => b.day === dow(d) && (!b.n || b.n === Math.ceil(d / 7) || b.n === -Math.ceil((count - d + 1) / 7))));
    if (!monthDays && !byDay) days = all.filter(d => d === first.getUTCDate());
    if (positions) days = positions.map(p => days.at(p > 0 ? p - 1 : p)).filter(Boolean).sort((a, b) => a - b);
    return days.map(d => Date.UTC(year, month, d));
  };
  const period = i => {
    if (rule.FREQ === 'DAILY') {
      const d = new Date(base + i * step * DAY);
      return (!byDay || byDay.some(b => b.day === d.getUTCDay())) && (!months || months.includes(d.getUTCMonth() + 1)) ? [d.getTime()] : [];
    }
    if (rule.FREQ === 'WEEKLY') {
      const lead = (first.getUTCDay() - Math.max(0, CODES.indexOf(rule.WKST ?? 'MO')) + 7) % 7;
      const monday = base - lead * DAY + i * step * 7 * DAY;
      const wanted = byDay?.map(b => b.day) ?? [first.getUTCDay()];
      return Array.from({ length: 7 }, (_, k) => monday + k * DAY).filter(ms => wanted.includes(new Date(ms).getUTCDay()));
    }
    if (rule.FREQ === 'MONTHLY') {
      const d = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + i * step, 1));
      return !months || months.includes(d.getUTCMonth() + 1) ? monthSet(d.getUTCFullYear(), d.getUTCMonth()) : [];
    }
    if (rule.FREQ === 'YEARLY') {
      return (months ?? [first.getUTCMonth() + 1]).slice().sort((a, b) => a - b).flatMap(m => monthSet(first.getUTCFullYear() + i * step, m - 1));
    }
    return i === 0 ? [base] : null;
  };

  for (let i = 0; i < 20000; i++) {
    const days = period(i);
    if (!days) return;
    for (const day of days) {
      const ms = day + clock;
      if (ms < start.ms) continue;
      if (ms > limit || over(ms) || left-- <= 0) return;
      yield ms;
    }
    // Une règle qui ne tombe plus jamais (30 février…) ne doit pas tourner sans fin.
    if (!days.length && base + i * DAY > limit) return;
  }
}

// { 'AAAA-MM-JJ': [{ title, place, time, end, allDay }] } sur la période, en heure de l'appareil.
export function eventsByDay(events, from, to) {
  const out = {};
  const limit = Date.parse(`${to}T23:59:59Z`) + DAY;
  const moved = new Set(events.filter(e => e.replaces).map(e => `${e.uid}|${instant(e.replaces.ms, e.replaces.zone)}`));
  const put = (e, ms) => {
    const length = lengthOf(e), allDay = e.start.dateOnly;
    const key = at => (allDay ? new Date(at).toISOString().slice(0, 10) : dayKey(new Date(at)));
    const begin = allDay ? ms : instant(ms, e.start.zone);
    const finish = allDay ? ms + length : e.end || e.duration ? instant(ms + length, e.start.zone) : begin;
    const first = key(begin), last = key(Math.max(begin, finish - 1));
    for (let day = first < from ? from : first; day <= last && day <= to; day = addDays(day, 1)) {
      const whole = allDay || (day > first && day < last);
      (out[day] ??= []).push({
        id: `${e.uid}|${begin}`, first, last, color: e.color ?? '', title: e.title || 'Occupé', place: e.place ?? '', allDay: whole,
        time: whole ? '' : day === first ? nowTime(new Date(begin)) : '00:00',
        end: whole || day !== last || finish <= begin ? '' : nowTime(new Date(finish)),
      });
    }
  };
  for (const e of events) {
    if (e.cancelled) continue;
    if (!e.rule || e.replaces) { put(e, e.start.ms); continue; }
    const excluded = new Set(e.exdates.map(x => instant(x.ms, x.zone)));
    for (const ms of repeats(e, limit)) {
      const at = instant(ms, e.start.zone);
      if (!excluded.has(at) && !moved.has(`${e.uid}|${at}`)) put(e, ms);
    }
  }
  for (const list of Object.values(out)) list.sort((a, b) => a.time.localeCompare(b.time) || a.title.localeCompare(b.title));
  return out;
}
