// La recherche partout : tâches et notes, rendez-vous, routines et listes. On l'ouvre en tirant l'accueil vers le bas.
import * as L from './logic.js';
import { app, $, esc, ICON } from './store.js';
import * as agenda from './agenda.js';
import { scroller, calm, EASE } from './motion.js';

let text = '';
export function findView(sheetHead) {
  text = '';
  return `<div class="sheet-body" id="find">${sheetHead('Rechercher')}
    <label class="search">${ICON.search}<input id="find-q" type="search" placeholder="Tâche, note, rendez-vous…" aria-label="Rechercher partout" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"></label>
    <div id="find-out" aria-live="polite">${results()}</div></div>`;
}
const MAX = 8;
const line = (act, data, icon, title, sub, done = false) => `<button type="button" class="set-row${done ? ' done' : ''}" data-act="${act}" ${data}>${icon}<span>${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></button>`;
// Le passage de la note où se trouve le mot cherché.
function extract(note) {
  const at = Math.max(0, L.bare(note).indexOf(L.bare(text).trim().split(/\s+/)[0])), from = at < 24 ? 0 : note.indexOf(' ', at - 20) + 1 || at;
  return `${from ? '…' : ''}${note.slice(from, from + 70).replace(/\s+/g, ' ').trim()}${note.length > from + 70 ? '…' : ''}`;
}
function results() {
  const found = L.findAll(app.state, agenda.allDays(), text, app.today);
  if (!found) return '';
  const { today, state } = app, day = d => L.dayLabel(d, today);
  const groups = [
    ['Tâches', found.tasks.map(({ t, why }) => line('find-item', `data-kind="task" data-id="${esc(t.id)}"`, t.doneOn ? ICON.done : '<i class="box"></i>', t.title, why === 'note' ? extract(t.note) : why || [t.doneOn ? 'Terminée' : t.date ? day(t.date) : '', L.homeLabel(state, t.home)].filter(Boolean).join(' · '), !!t.doneOn))],
    ['Rendez-vous', found.events.map(({ e, day: d }) => line('find-day', `data-day="${d}"`, `<u class="cal-dot" style="background:${esc(e.color)}"></u>`, e.title, [day(d), e.allDay ? '' : e.time, e.place].filter(Boolean).join(' · '), d < today))],
    ['Routines', found.routines.map(r => line('find-item', `data-kind="routine" data-id="${esc(r.id)}"`, ICON.routines, r.title, ''))],
    ['Listes', found.places.map(p => line('find-open', `data-list="${esc(p.id)}"`, ICON.folder, p.title, p.area ? L.homeLabel(state, p.area) : ''))],
  ].filter(([, rows]) => rows.length);
  if (!groups.length) return `<p class="hint">Rien pour « ${esc(text.trim())} ».</p>`;
  return groups.map(([label, rows]) => `<section><h3>${label}</h3><div class="set-box places">${rows.slice(0, MAX).join('')}</div>${rows.length > MAX ? `<p class="hint">Et ${rows.length - MAX} de plus : précise ta recherche.</p>` : ''}</section>`).join('');
}
document.addEventListener('input', e => { if (e.target.id === 'find-q') { text = e.target.value; $('#find-out').innerHTML = results(); } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'find-q') { e.preventDefault(); e.target.blur(); } });

/* ---------- Tirer l'accueil vers le bas ---------- */

const FAR = 96;
export function initPull(open, blocked) {
  const pill = Object.assign(document.createElement('div'), { className: 'pull', innerHTML: `${ICON.search}<span></span>` });
  pill.setAttribute('aria-hidden', 'true');
  document.body.append(pill);
  let p = null;
  const show = dy => {
    const far = dy > FAR;
    if (far !== p?.far) { pill.lastChild.textContent = far ? 'Relâche pour rechercher' : 'Rechercher'; pill.classList.toggle('far', far); if (far) navigator.vibrate?.(8); }
    pill.style.transform = `translate(-50%, ${Math.min(64, dy * .6) - 64}px)`;
    pill.style.opacity = Math.min(1, dy / 60);
    if (p) p.far = far;
  };
  const hide = () => {
    if (p?.on && !calm.matches) pill.animate([{ transform: pill.style.transform, opacity: pill.style.opacity }, { transform: 'translate(-50%, -64px)', opacity: 0 }], { duration: 180, easing: EASE });
    pill.style.transform = pill.style.opacity = '';
    p = null;
  };
  scroller.addEventListener('touchstart', e => {
    if (p) return hide(); // un deuxième doigt
    if (app.tab !== 'today' || !app.state.ready || scroller.scrollTop > 0 || e.touches.length > 1 || e.target.closest('input, textarea') || blocked()) return;
    p = { x: e.touches[0].clientX, y: e.touches[0].clientY, on: false, far: undefined };
  }, { passive: true });
  scroller.addEventListener('touchmove', e => {
    if (!p) return;
    const dx = e.touches[0].clientX - p.x, dy = e.touches[0].clientY - p.y;
    if (!p.on) {
      if (Math.hypot(dx, dy) < 10) return;
      if (dy < Math.abs(dx) * 1.5 || blocked()) { p = null; return; }
      p.on = true;
    }
    show(Math.max(0, dy));
  }, { passive: true });
  scroller.addEventListener('touchend', () => { const go = p?.on && p.far; hide(); if (go) open(); });
  scroller.addEventListener('touchcancel', hide);
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && app.state.ready && !document.querySelector('dialog[open]')) { e.preventDefault(); open(); } });
}
