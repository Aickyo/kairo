// Les gestes au doigt : glisser une ligne, revenir depuis le bord, changer de mois, déplacer en appui long.
import * as L from './logic.js';
import { app, $, commit, toast, snapshot, undoTo } from './store.js';
import { editing } from './tasks.js';
import { scroller, calm, EASE, spot, behind } from './motion.js';
import { rowUnder } from './plus.js';

const view = $('#view');
const NEAR = 76, EDGE = 30, HOLD = 380;
const SWIPES = {
  toggle: ['Terminer', '#1f6fe0'], reopen: ['Rouvrir', '#4a4a54'], tomorrow: ['Demain', '#a85a00'], today: ["Aujourd'hui", '#a85a00'],
  skip: ["Pas aujourd'hui", '#4a4a54'], delete: ['Supprimer', '#d42f35'],
};
let g = null, swallow = false, does = {};

export const busy = () => !!g;
export function initGestures(actions) { does = actions; }

view.addEventListener('pointerdown', e => {
  swallow = false;
  if (g || !e.isPrimary || e.button || editing() || e.target.closest('input, textarea, select')) return;
  const line = e.target.closest('[data-right]'), item = e.target.closest('[data-sort] > [data-id]'), grid = e.target.closest('.cal-grid');
  const back = e.clientX < EDGE && view.querySelector('.bar-top > .back');
  if (!line && !item && !grid && !back) return;
  g = { kind: back ? 'back' : line ? 'line' : grid ? 'month' : '', el: back || line || grid, item, x: e.clientX, y: e.clientY, at: e.timeStamp, dx: 0, on: false };
  if (item) g.timer = setTimeout(lift, HOLD);
});

addEventListener('pointermove', e => {
  if (!g || !e.isPrimary) return;
  const dx = e.clientX - g.x, dy = e.clientY - g.y;
  g.cy = e.clientY;
  if (g.kind === 'lift') return follow();
  if (!g.on) {
    if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) return drop();
    if (Math.abs(dx) < 10) return;
    if (!g.kind) return drop();
    clearTimeout(g.timer);
    g.on = true;
    if (g.kind === 'line') openLine();
    if (g.kind === 'back') { g.under = does.under(g.el); view.firstElementChild.classList.add('sliding', 'over'); }
  }
  g.dx = dx;
  if (g.kind === 'line') slideLine();
  else if (g.kind === 'month') g.el.style.transform = `translateX(${dx}px)`;
  else {
    g.dx = Math.max(0, dx);
    view.firstElementChild.style.transform = `translateX(${g.dx}px)`;
    Object.assign(g.under.style, behind(Math.min(1, g.dx / innerWidth)));
  }
});

const drop = () => { clearTimeout(g?.timer); g = null; };
function release(e) {
  if (!g || !e.isPrimary) return;
  const now = g, ok = e.type === 'pointerup', fast = Math.abs(now.dx) / Math.max(1, e.timeStamp - now.at) > .5;
  drop();
  if (!now.on) return;
  swallow = true;
  setTimeout(() => { swallow = false; }, 50);
  if (now.kind === 'lift') return land(now, ok);
  if (now.kind === 'line') return closeLine(now, ok);
  const go = ok && (now.kind === 'back' ? now.dx : Math.abs(now.dx)) > (fast ? 40 : 90);
  const moved = now.kind === 'month' ? now.el : view.firstElementChild;
  // Le retour reprend la page là où le doigt l'a laissée.
  if (go && now.kind === 'back') { now.under.remove(); return does.back(now.el); }
  moved.style.transform = '';
  if (now.kind === 'back') setTimeout(() => { now.under.remove(); moved.classList.remove('sliding', 'over'); }, calm.matches ? 0 : 220);
  if (!go) return calm.matches || moved.animate([{ transform: `translateX(${now.dx}px)` }, { transform: 'none' }], { duration: 220, easing: EASE });
  does.month(now.dx < 0 ? 1 : -1);
}
addEventListener('pointerup', release);
addEventListener('pointercancel', release);
// Le clic qui suit un geste ne doit rien ouvrir.
view.addEventListener('click', e => { if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false; } }, true);

/* ---------- Glisser une ligne ---------- */

function openLine() {
  g.inner = g.el.querySelector('.row-in');
  g.label = document.createElement('span');
  g.label.className = 'swipe';
  g.label.append(document.createElement('b'));
  g.el.prepend(g.label);
  g.el.classList.add('dragging');
}
function slideLine() {
  const { el, dx, label } = g, far = Math.min(210, el.offsetWidth * .55);
  const acts = (dx > 0 ? el.dataset.right : el.dataset.left).split(' ');
  const act = Math.abs(dx) > far && acts[1] ? acts[1] : acts[0], armed = Math.abs(dx) > NEAR;
  g.inner.style.transform = `translateX(${dx}px)`;
  label.firstChild.textContent = SWIPES[act][0];
  label.style.justifyContent = dx > 0 ? 'flex-start' : 'flex-end';
  label.style.background = armed ? SWIPES[act][1] : '#26262c';
  if (armed && g.act !== act) { navigator.vibrate?.(8); if (!calm.matches) label.firstChild.animate([{ transform: 'scale(1.18)' }, { transform: 'none' }], 180); }
  g.act = armed ? act : '';
}
function closeLine({ el, inner, label, dx, act }, ok) {
  const leaves = ok && act && !['toggle', 'reopen'].includes(act), to = leaves ? Math.sign(dx) * el.offsetWidth : 0;
  const end = () => {
    label.remove();
    el.classList.remove('dragging');
    inner.style.transform = '';
    if (leaves) { el.dataset.gone = 1; does.swipe(act, el); }
  };
  if (ok && act && !leaves) does.swipe(act, el);
  inner.style.transform = `translateX(${to}px)`;
  if (calm.matches) return end();
  inner.animate([{ transform: `translateX(${dx}px)` }, { transform: `translateX(${to}px)` }], { duration: 200, easing: EASE });
  setTimeout(end, 190); // un délai, pas la fin de l'animation : l'action a lieu même si l'écran rame
}

/* ---------- Appui long : déplacer une tâche ou un projet ---------- */

function lift() {
  const { item } = g, type = item.parentElement.dataset.sort, base = spot(item), slots = [];
  Object.assign(g, { kind: 'lift', on: true, base, cy: g.y, grab: g.y + scroller.scrollTop - base.y });
  // Chaque endroit où la ligne peut être posée, et le haut qu'elle y aurait.
  for (const ul of view.querySelectorAll(`[data-sort="${type}"]`)) {
    const rows = [...ul.children].filter(x => x !== item);
    for (const row of rows) slots.push({ ul, before: row, y: spot(row).y });
    const last = rows.at(-1), s = spot(last ?? ul);
    slots.push({ ul, before: null, y: last ? s.y + s.h : s.y });
  }
  // La place d'origine d'abord : à égalité, la ligne ne bouge pas.
  g.home = { ul: item.parentElement, before: item.nextElementSibling, y: base.y };
  g.slots = [g.home, ...slots];
  g.others = [...view.querySelectorAll('[data-k]')].filter(x => x !== item && x.offsetHeight).map(el => ({ el, y: spot(el).y }));
  item.classList.add('lifted');
  navigator.vibrate?.(15);
  follow();
  scrollEdges();
}
function follow() {
  const { base, item, slots, others } = g, type = item.parentElement.dataset.sort, top = g.cy + scroller.scrollTop - g.grab;
  const lands = s => (s.y > base.y ? s.y - base.h : s.y);
  item.style.transform = `translateY(${top - base.y}px) scale(1.03)`;
  // Sur un projet ou un domaine, la ligne se range dedans ; sinon elle se glisse entre deux autres.
  const under = rowUnder(g.x, g.cy, type === 'task' ? ['project', 'area'] : ['area']), into = under && under.id !== (type === 'task' ? '' : app.state.projects.find(p => p.id === item.dataset.id).area) ? under : null;
  if (into?.el !== g.into?.el) { g.into?.el.classList.remove('into'); into?.el.classList.add('into'); if (into) navigator.vibrate?.(6); }
  g.into = into;
  item.classList.toggle('aimed', !!into);
  if (into) return;
  g.slot = slots.reduce((best, s) => (Math.abs(lands(s) - top) < Math.abs(lands(best) - top) ? s : best));
  const at = g.slot.y;
  for (const { el, y } of others) el.style.transform = y > base.y && y < at ? `translateY(${-base.h}px)` : y < base.y && y >= at ? `translateY(${base.h}px)` : '';
}
function scrollEdges() {
  if (g?.kind !== 'lift') return;
  const step = g.cy < 90 ? -7 : g.cy > innerHeight - 130 ? 7 : 0;
  if (step) { scroller.scrollTop += step; follow(); }
  requestAnimationFrame(scrollEdges);
}
function land({ item, slot, home, others, base, cy, grab, into }, ok) {
  const { state } = app, before = snapshot(), type = item.parentElement.dataset.sort, { id } = item.dataset, top = cy + scroller.scrollTop - grab;
  item.classList.remove('lifted', 'aimed');
  into?.el.classList.remove('into');
  item.style.transform = '';
  for (const o of others) o.el.style.transform = '';
  let from = '', to = '';
  if (ok && into) {
    if (type === 'task') Object.assign(state.tasks.find(x => x.id === id), { home: into.id, section: '' });
    else state.projects.find(x => x.id === id).area = into.id;
    commit();
    toast(`Déplacé dans « ${L.homeLabel(state, into.id)} »`, undoTo(before));
  } else if (ok && slot !== home) {
    slot.ul.insertBefore(item, slot.before);
    const ids = [...view.querySelectorAll(`[data-sort="${type}"] > [data-id]`)].map(x => x.dataset.id);
    if (type === 'task') {
      const t = state.tasks.find(x => x.id === id), section = slot.ul.dataset.section;
      from = t.home;
      if (section !== undefined || t.home !== slot.ul.dataset.home) t.section = section ?? '';
      t.home = to = slot.ul.dataset.home;
      state.tasks = L.arrange(state.tasks, ids);
    } else {
      const p = state.projects.find(x => x.id === id);
      from = p.area;
      p.area = to = slot.ul.dataset.area;
      state.projects = L.arrange(state.projects, ids);
    }
    commit();
    if (from !== to) toast(to ? `Déplacé dans « ${L.homeLabel(state, to)} »` : 'Retiré de sa liste', undoTo(before));
  }
  const now = view.querySelector(`[data-sort="${type}"] > [data-id="${CSS.escape(id)}"]`);
  if (now && !calm.matches) {
    now.getAnimations().forEach(a => a.cancel());
    now.animate([{ transform: `translateY(${(ok ? top : base.y) - spot(now).y}px) scale(1.03)`, background: '#1b1b20' }, { transform: 'none', background: '#1b1b20' }], { duration: 240, easing: EASE });
  }
}
// Pendant un déplacement, la page ne défile pas sous le doigt et le menu du téléphone ne s'ouvre pas.
// Seulement sur les listes à déplacer : ailleurs, le téléphone défile sans attendre notre réponse.
const still = e => { if (g?.kind === 'lift') e.preventDefault(); };
export const holdLists = () => { for (const ul of view.querySelectorAll('[data-sort]')) ul.addEventListener('touchmove', still, { passive: false }); };
view.addEventListener('contextmenu', e => { if (e.target.closest('[data-sort] > [data-id]') && matchMedia('(pointer: coarse)').matches) e.preventDefault(); });
