// Le mode courses, ouvert depuis le bouton + : la liste du quotidien en plein écran, à cocher d'une main. Ce qui est pris descend en bas.
import * as L from './logic.js';
import { app, $, esc, save, ICON } from './store.js';
import { calm, EASE } from './motion.js';

let home = '', later = 0, lock = null;

const line = x => `<li data-key="${esc(x.key)}"><button type="button" class="shop-row${x.done ? ' on' : ''}${x.step === null ? '' : ' step'}" data-act="shop-tick" data-id="${esc(x.id)}"${x.step === null ? '' : ` data-step="${x.step}"`} role="checkbox" aria-checked="${x.done}"><i>${ICON.check}</i><span>${esc(x.title)}</span></button></li>`;
function body() {
  const { todo, done } = L.shopList(app.state, home, app.today), groups = [...new Set(todo.map(x => x.group))];
  return `${groups.map(g => `${g ? `<h3>${esc(g)}</h3>` : ''}<ul>${todo.filter(x => x.group === g).map(line).join('')}</ul>`).join('')}
    ${todo.length ? '' : `<p class="hollow">${done.length ? 'Tout est pris.' : 'La liste est vide.'}</p>`}
    ${done.length ? `<h3>Déjà pris</h3><ul>${done.map(line).join('')}</ul>` : ''}`;
}
function count() {
  const { todo, done } = L.shopList(app.state, home, app.today), all = todo.length + done.length;
  $('#shop-count').textContent = all ? `${done.length} sur ${all}` : '';
  $('#shop-bar').style.width = `${all ? done.length / all * 100 : 0}%`;
}

export function shopView(sheetHead) {
  return `<div id="shop"><div>${sheetHead('Courses <small id="shop-count"></small>')}
      <div class="shop-bar"><i id="shop-bar"></i></div>
      <div class="shop-add"><input id="shop-new" placeholder="Ajouter un article" aria-label="Ajouter un article" maxlength="200" autocomplete="off" enterkeyhint="done"><button type="button" class="round" data-act="shop-add" aria-label="Ajouter">${ICON.plus}</button></div></div>
    <div id="shop-list">${body()}</div></div>`;
}

// Chaque ligne glisse vers sa nouvelle place.
export function paintShop() {
  const list = $('#shop-list');
  if (!list) return;
  clearTimeout(later);
  later = 0;
  const top = el => el.getBoundingClientRect().top, before = new Map([...list.querySelectorAll('li')].map(li => [li.dataset.key, top(li)])), { scrollTop } = list;
  list.innerHTML = body();
  list.scrollTop = scrollTop;
  count();
  if (calm.matches) return;
  for (const [li, now] of [...list.querySelectorAll('li')].map(x => [x, top(x)])) {
    const old = before.get(li.dataset.key);
    if (old === undefined) li.animate([{ opacity: 0 }, { opacity: 1 }], 250);
    else if (old !== now) li.animate([{ transform: `translateY(${old - now}px)` }, { transform: 'none' }], { duration: 340, easing: EASE });
  }
}

function tick(el) {
  const { id, step } = el.dataset, task = app.state.tasks.find(t => t.id === id);
  if (!task) return paintShop();
  if (step === undefined) L.toggle(app.state, 'task', id, id, app.today, new Date()); else task.checks[step].done = !task.checks[step].done;
  save();
  const on = step === undefined ? !!task.doneOn : task.checks[step].done;
  el.classList.toggle('on', on);
  el.setAttribute('aria-checked', on);
  if (on) navigator.vibrate?.(10);
  count();
  // Un court instant pour voir la case se remplir ; plusieurs articles cochés à la suite descendent ensemble.
  clearTimeout(later);
  later = setTimeout(paintShop, 450);
}
function add() {
  const input = $('#shop-new'), title = input.value.trim();
  if (!title) return input.focus();
  app.state.tasks.push({ id: L.uid(), title, note: '', date: null, time: '', doneOn: null, urgent: false, home });
  input.value = '';
  save();
  paintShop();
}
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'shop-new') { e.preventDefault(); add(); } });

// L'écran reste allumé tant que la liste est ouverte.
async function awake() {
  if (lock || document.hidden || !$('#shop')) return;
  try {
    lock = await navigator.wakeLock?.request('screen') ?? null;
    lock?.addEventListener('release', () => { lock = null; });
    if (!$('#shop')) lock?.release();
  } catch { /* batterie faible ou téléphone trop ancien : l'écran s'éteindra comme d'habitude */ }
}
document.addEventListener('visibilitychange', awake);
$('#sheet').addEventListener('close', () => {
  if (!$('#shop')) return;
  clearTimeout(later);
  $('#shop').remove();
  lock?.release();
  app.render();
});

// open : affiche la feuille.
export const SHOP_ACTIONS = open => ({ shop: id => { home = id; open(); count(); awake(); }, 'shop-tick': tick, 'shop-add': add });
