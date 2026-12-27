// Le mode courses, ouvert depuis le bouton + : la liste du quotidien en plein écran, à cocher d'une main. Ce qui est pris descend en bas.
import * as L from './logic.js';
import { app, $, esc, save, toast, ICON } from './store.js';
import { AISLES, aisleOf, gather, habits, intoBasket, nameOf } from './rayons.js';
import { calm, EASE } from './motion.js';

let home = '', later = 0, lock = null;

// Le rayon se change en touchant les points à droite : le choix du téléphone s'ouvre par-dessus.
const mover = x => `<label class="shop-move">${ICON.more}<select data-name="${esc(nameOf(x.title))}" aria-label="Rayon de ${esc(x.title)}">${AISLES.map(([id, label]) => `<option value="${id}"${id === aisleOf(x.title, app.state.aisles) ? ' selected' : ''}>${label}</option>`).join('')}</select></label>`;
const line = x => `<li data-key="${esc(x.key)}"><button type="button" class="shop-row${x.done ? ' on' : ''}" data-act="shop-tick" data-id="${esc(x.id)}"${x.step === null ? '' : ` data-step="${x.step}"`} role="checkbox" aria-checked="${x.done}"><i>${ICON.check}</i><span>${esc(x.title)}${x.sub && !x.done ? `<small>${esc(x.sub)}</small>` : ''}</span></button>${x.done ? '' : mover(x)}</li>`;
function body() {
  const { todo, done } = L.shopList(app.state, home, app.today), rows = AISLES.map(([id, label]) => [label, todo.filter(x => aisleOf(x.title, app.state.aisles) === id)]).filter(([, list]) => list.length);
  return `${rows.map(([label, list]) => `${rows.length > 1 || label !== 'Autres' ? `<h3 data-key="rayon ${label}">${label}</h3>` : ''}<ul>${list.map(line).join('')}</ul>`).join('')}
    ${todo.length ? '' : `<p class="hollow">${done.length ? 'Tout est pris.' : 'La liste est vide.'}</p>`}
    ${done.length ? `<h3 data-key="pris">Déjà pris</h3><ul>${done.map(line).join('')}</ul>` : ''}`;
}
const usual = () => habits(app.state, home, app.today).map(x => `<button type="button" data-act="shop-usual" data-title="${esc(x.title)}">${ICON.plus}${esc(x.title)}</button>`).join('');
function count() {
  const { todo, done } = L.shopList(app.state, home, app.today), all = todo.length + done.length;
  $('#shop-count').textContent = all ? `${done.length} sur ${all}` : '';
  $('#shop-bar').style.width = `${all ? done.length / all * 100 : 0}%`;
}

export function shopView(sheetHead) {
  return `<div id="shop"><div>${sheetHead('Courses <small id="shop-count"></small>')}
      <div class="shop-bar"><i id="shop-bar"></i></div>
      <div class="shop-add"><input id="shop-new" placeholder="Pain, lait, œufs…" aria-label="Ajouter un article" maxlength="200" autocomplete="off" enterkeyhint="done"><button type="button" class="round" data-act="shop-add" aria-label="Ajouter">${ICON.plus}</button></div>
      <div class="shop-usual" id="shop-usual" aria-label="Tes habitués">${usual()}</div></div>
    <div id="shop-list">${body()}</div></div>`;
}

// Chaque ligne glisse vers sa nouvelle place.
export function paintShop() {
  const list = $('#shop-list');
  if (!list) return;
  clearTimeout(later);
  later = 0;
  const top = el => el.getBoundingClientRect().top, before = new Map([...list.querySelectorAll('[data-key]')].map(li => [li.dataset.key, top(li)])), { scrollTop } = list;
  list.innerHTML = body();
  list.scrollTop = scrollTop;
  $('#shop-usual').innerHTML = usual();
  count();
  if (calm.matches) return;
  for (const [li, now] of [...list.querySelectorAll('[data-key]')].map(x => [x, top(x)])) {
    const old = before.get(li.dataset.key);
    if (old === undefined) li.animate([{ opacity: 0 }, { opacity: 1 }], 250);
    else if (old !== now) li.animate([{ transform: `translateY(${old - now}px)` }, { transform: 'none' }], { duration: 340, easing: EASE });
  }
}

function tick(el) {
  const { id, step } = el.dataset, task = app.state.tasks.find(t => t.id === id);
  if (!task) return paintShop();
  if (step === undefined) L.toggle(app.state, 'task', id, id, app.today, new Date()); else {
    // La dernière étape prise termine la tâche ; en reposer une la rouvre.
    const c = task.checks[step];
    c.done = !c.done;
    if (c.done) c.on = app.today; else delete c.on;
    if (task.checks.every(c => c.done) !== !!task.doneOn) L.toggle(app.state, 'task', id, id, app.today, new Date());
  }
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
// « Pain, lait, œufs » : un article par virgule, tous dans la tâche « Courses ». Ce qui est déjà dans la liste n'est pas ajouté deux fois.
function put(text) {
  const names = text.split(/[;\n]|,(?!\d)/).map(s => s.trim()).filter(Boolean), here = new Set(L.shopList(app.state, home, app.today).todo.map(x => nameOf(x.title)));
  const fresh = [];
  for (const title of names) {
    if (here.has(nameOf(title))) { if (names.length === 1) toast(`« ${title} » est déjà dans la liste`); continue; }
    here.add(nameOf(title));
    fresh.push(title);
  }
  const last = intoBasket(app.state, home, fresh, app.today);
  save();
  paintShop();
  return last;
}
function add() {
  const input = $('#shop-new'), text = input.value.trim();
  if (!text) return input.focus();
  input.value = '';
  // Rangé dans son rayon, l'article peut être hors de l'écran : on le montre.
  const id = put(text);
  if (id) $(`#shop-list li[data-key="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
}
$('#sheet').addEventListener('change', e => {
  const { name } = e.target.dataset;
  if (!e.target.closest('.shop-move')) return;
  app.state.aisles[name] = e.target.value;
  save();
  paintShop();
});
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
export const SHOP_ACTIONS = open => ({ shop: id => { home = id; if (gather(app.state, home, app.today)) save(); open(); count(); awake(); }, 'shop-tick': tick, 'shop-add': add, 'shop-usual': el => put(el.dataset.title) });
