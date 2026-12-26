// Le bouton + de l'onglet Tâches : un menu pour tout créer, ou à faire glisser jusqu'à l'endroit voulu.
import { app, $, esc, ICON, LISTS } from './store.js';
import { scroller } from './motion.js';

const view = $('#view'), nav = $('#nav'), fab = $('#fab');
fab.innerHTML = ICON.plus;
let does = {}, d = null, menu = null, swallow = false;
export const adding = () => !!d?.on;
export function initPlus(actions) { does = actions; }

const named = id => [...app.state.areas, ...app.state.projects].find(x => x.id === id)?.title ?? LISTS[id];

/* ---------- Le menu ---------- */

export function closeMenu() {
  menu?.remove();
  menu = null;
  document.body.classList.remove('adding');
}
// area : le domaine sur lequel on a déposé le bouton.
export function openMenu({ area = '' } = {}) {
  if (menu) return closeMenu();
  const { state, list } = app, inProject = !area && state.projects.some(p => p.id === list), into = named(area) ?? (LISTS[list] ? '' : named(list));
  const item = (type, icon, label, text) => `<button type="button" role="menuitem" data-type="${type}"><i>${ICON[icon]}</i><span><b>${label}</b><small>${text}</small></span></button>`;
  menu = document.createElement('div');
  menu.className = 'plus';
  menu.innerHTML = `<div class="plus-menu" role="menu" aria-label="Créer">${into ? `<p>Dans « ${esc(into)} »</p>` : ''}
    ${item('task', 'check', 'Tâche', 'Une chose à faire')}${inProject ? item('section', 'steps', 'Section', 'Pour ranger ce projet') : ''}${item('project', 'folder', 'Projet', 'Une liste de tâches')}${area ? '' : item('area', 'area', 'Domaine', 'Pour regrouper des projets') + item('shop', 'basket', 'Mode courses', 'Ta liste en grand, à cocher')}
    <p class="tip">Tu peux aussi faire glisser + où tu veux</p></div>`;
  document.body.append(menu);
  document.body.classList.add('adding');
  const box = menu.firstElementChild, r = fab.getBoundingClientRect();
  Object.assign(box.style, { right: `${menu.clientWidth - r.right}px`, bottom: `${menu.clientHeight - r.top + 14}px` });
  box.querySelector('button').focus({ preventScroll: true });
  menu.addEventListener('click', e => {
    const type = e.target.closest('[data-type]')?.dataset.type;
    e.stopPropagation();
    if (!type && e.target.closest('.plus-menu')) return;
    closeMenu();
    if (type) does[type](area);
  });
}
addEventListener('keydown', e => { if (e.key === 'Escape' && menu) closeMenu(); });

/* ---------- Faire glisser le bouton ---------- */

fab.addEventListener('pointerdown', e => {
  swallow = false;
  if (d || !e.isPrimary || e.button) return;
  d = { x: e.clientX, y: e.clientY, on: false };
});
addEventListener('pointermove', e => {
  if (!d || !e.isPrimary) return;
  d.cx = e.clientX;
  d.cy = e.clientY;
  if (!d.on) {
    if (Math.hypot(d.cx - d.x, d.cy - d.y) < 12) return;
    start();
  }
  aim();
});
function finish(e) {
  if (!d || !e.isPrimary) return;
  const { on, target, bubble, line } = d;
  mark(null);
  bubble?.remove();
  line?.remove();
  fab.classList.remove('lent');
  d = null;
  if (!on) return;
  swallow = true;
  setTimeout(() => { swallow = false; }, 50);
  if (e.type === 'pointerup' && target) does.drop(target);
}
addEventListener('pointerup', finish);
addEventListener('pointercancel', finish);
// Le clic qui suit un glissement ne doit pas ouvrir le menu.
document.addEventListener('click', e => { if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false; } }, true);

function start() {
  closeMenu();
  d.on = true;
  d.bubble = Object.assign(document.createElement('div'), { className: 'plus-bubble', innerHTML: `<span></span><i>${ICON.plus}</i>` });
  d.line = Object.assign(document.createElement('div'), { className: 'drop-line', hidden: true });
  document.body.append(d.line, d.bubble);
  fab.classList.add('lent');
  navigator.vibrate?.(12);
  scrollEdges();
}

function mark(el) {
  if (d.into === el) return;
  d.into?.classList.remove('into');
  el?.classList.add('into');
  d.into = el;
  if (el) navigator.vibrate?.(6);
}

// Sur une ligne : dedans. Entre deux lignes : à cet endroit.
export function rowUnder(x, y, kinds) {
  for (const el of view.querySelectorAll('[data-drop]')) {
    const [kind, id] = el.dataset.drop.split(':'), r = el.getBoundingClientRect(), part = (y - r.top) / r.height;
    if (kinds.includes(kind) && x >= r.left && x <= r.right && part >= 0 && part <= 1 && (kind !== 'project' || (part > .24 && part < .76))) return { el, kind, id };
  }
  return null;
}
function slotNear(y) {
  let best = null;
  for (const ul of view.querySelectorAll('[data-sort]')) {
    const rows = [...ul.children].filter(x => x.dataset.id), box = ul.getBoundingClientRect(), { left, width } = box;
    const add = (top, i) => { if (Math.abs(top - y) < (best ? Math.abs(best.top - y) : 46)) best = { type: ul.dataset.sort, ul, top, left, width, after: rows[i - 1]?.dataset.id ?? '', before: rows[i]?.dataset.id ?? '' }; };
    rows.forEach((row, i) => add(row.getBoundingClientRect().top, i));
    add(rows.length ? rows.at(-1).getBoundingClientRect().bottom : box.top + box.height / 2, rows.length);
  }
  return best;
}
function aim() {
  const { cx, cy, bubble, line } = d, on = (el, m) => { const r = el.getBoundingClientRect(); return cx > r.left - m && cx < r.right + m && cy > r.top - m && cy < r.bottom + m; };
  // Reposé sur sa place ou sur la barre : on annule.
  const home = on(fab, 4) || on(nav, 12);
  const row = home ? null : rowUnder(cx, cy, ['area', 'project', 'deck']), slot = home || row ? null : slotNear(cy);
  const any = !home && !row && !slot && LISTS[app.list] && app.list !== 'all';
  mark(row?.el ?? null);
  d.target = row ?? slot ?? (any ? { type: 'task' } : null);
  line.hidden = !slot;
  if (slot) Object.assign(line.style, { left: `${slot.left}px`, top: `${slot.top - 1.5}px`, width: `${slot.width}px` });
  bubble.style.transform = `translate(${cx}px, ${cy}px)`;
  bubble.classList.toggle('ready', !!d.target);
  bubble.style.setProperty('--shift', `${Math.max(120, Math.min(innerWidth - 120, cx)) - cx}px`);
  bubble.firstChild.textContent = row ? `Dans « ${named(row.id)} »` : slot?.type === 'project' ? 'Nouveau projet ici' : d.target ? 'Nouvelle tâche ici' : 'Dépose-moi dans une liste';
}
// Près du haut ou du bas, la page défile ; en bas, seulement une fois le bouton sorti de la barre.
function scrollEdges() {
  if (!d?.on) return;
  const low = innerHeight - 190;
  if (d.cy < low - 30) d.free = true;
  const step = d.cy < 90 ? -7 : d.free && d.cy > low && d.cy < innerHeight - 100 ? 7 : 0;
  if (step) { scroller.scrollTop += step; aim(); }
  requestAnimationFrame(scrollEdges);
}
