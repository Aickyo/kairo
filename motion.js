// Mouvements : à chaque rendu, ce qui reste glisse vers sa nouvelle place, ce qui arrive apparaît, ce qui part s'efface.
// Les éléments suivis portent un attribut data-k, unique à l'écran.
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const EASE = 'cubic-bezier(.2,.8,.2,1)';
const view = document.querySelector('#view');
export const scroller = document.querySelector('#scroll'); // la page est fixe : c'est lui qui défile

// Position dans la page, sans tenir compte des animations en cours.
export function spot(el) {
  let x = 0, y = 0;
  for (let n = el; n; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

export function capture() {
  if (calm.matches) return null;
  return new Map([...view.querySelectorAll('[data-k]')].filter(el => el.offsetHeight).map(el => [el.dataset.k, { el, ...spot(el) }]));
}

export function play(before) {
  if (!before) return;
  // Tout mesurer, puis tout animer : le navigateur ne recalcule la page qu'une fois.
  const host = view.firstElementChild, from = spot(host);
  const rows = [...view.querySelectorAll('[data-k]')].filter(el => el.offsetHeight).map(el => [el, spot(el)]);
  // Ce qui se passe hors de l'écran n'a pas besoin de bouger.
  const top = scroller.scrollTop - 80, low = top + innerHeight + 160, seen = s => s.y < low && s.y + s.h > top;
  for (const [el, now] of rows) {
    const old = before.get(el.dataset.k);
    before.delete(el.dataset.k);
    if (!seen(now) && !(old && seen(old))) continue;
    if (!old || old.el.dataset.gone) {
      el.animate([{ opacity: 0, transform: 'translateY(-10px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: EASE });
      continue;
    }
    if (old.x !== now.x || old.y !== now.y) el.animate([{ transform: `translate(${old.x - now.x}px, ${old.y - now.y}px)` }, { transform: 'none' }], { duration: 300, easing: EASE });
    if (el.matches('.edit-card') && old.h < now.h) el.animate([{ clipPath: `inset(0 0 ${now.h - old.h}px round 18px)` }, { clipPath: 'inset(0 0 0 round 18px)' }], { duration: 300, easing: EASE });
  }
  for (const { el, x, y, w, h } of before.values()) {
    if (!seen({ y, h }) || el.dataset.gone || el.matches('.leaving')) continue;
    const ghost = document.createElement(el.matches('li') ? 'ul' : 'div'), copy = el.cloneNode(true);
    for (const n of [copy, ...copy.querySelectorAll('[id], [data-k], [data-act], [data-fill]')]) for (const a of ['id', 'data-k', 'data-act', 'data-fill']) n.removeAttribute(a);
    copy.style.margin = 0;
    ghost.className = 'ghost';
    ghost.inert = true;
    ghost.append(copy);
    host.append(ghost);
    Object.assign(ghost.style, { left: `${x - from.x}px`, top: `${y - from.y}px`, width: `${w}px` });
    ghost.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.94)' }], { duration: 200, easing: 'ease-out', fill: 'forwards' });
    setTimeout(() => ghost.remove(), 200);
  }
}

// Arrivée sur un écran : d'un bloc depuis le côté, ou élément après élément.
export function arrive(from = 0) {
  const host = view.firstElementChild;
  if (calm.matches || !host) return;
  if (from) host.animate([{ transform: `translateX(${from}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: EASE });
  else [...host.children].slice(0, 9).forEach((el, i) => el.animate([{ transform: 'translateY(16px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, delay: i * 28, easing: EASE, fill: 'backwards' }));
}

/* ---------- D'une page à l'autre : la nouvelle glisse par-dessus, l'ancienne recule ---------- */

const BACK = 26; // recul de la page du dessous, en % de la largeur
export const behind = part => ({ transform: `translateX(${-BACK * (1 - part)}%)`, opacity: .35 + .65 * part });

// Pose une page hors du rendu, figée à l'écran, sous ou sur la page affichée.
export function layer(page, { left, top, width }, over) {
  for (const n of [page, ...page.querySelectorAll('[id], [data-k], [data-act], [data-fill]')]) for (const a of ['id', 'data-k', 'data-act', 'data-fill']) n.removeAttribute(a);
  const box = document.createElement('div');
  box.className = `layer sliding${over ? ' over' : ''}`;
  box.inert = true;
  Object.assign(box.style, { left: `${left}px`, top: `${top}px`, width: `${width}px` });
  box.append(page);
  view.append(box);
  return box;
}

export function slide(old, rect, from) {
  const host = view.firstElementChild, w = innerWidth, dx = parseFloat(old.style.transform.slice(11)) || 0, time = { duration: dx ? 240 : 340, easing: EASE, fill: 'forwards' };
  old.style.transform = '';
  old.classList.remove('sliding');
  const box = layer(old, { left: rect.left - dx, top: rect.top, width: rect.width }, from < 0);
  host.classList.add('sliding');
  host.classList.toggle('over', from > 0);
  const moves = from > 0
    ? [host.animate([{ transform: `translateX(${w}px)` }, { transform: 'none' }], time), box.animate([behind(1), behind(0)], time)]
    : [host.animate([behind(dx / w), behind(1)], time), box.animate([{ transform: `translateX(${dx}px)` }, { transform: `translateX(${w}px)` }], time)];
  setTimeout(() => { box.remove(); host.classList.remove('sliding', 'over'); moves[0].cancel(); }, time.duration);
}

export const pop = el => { if (el && !calm.matches) el.animate([{ transform: 'scale(.6)' }, { transform: 'scale(1.22)' }, { transform: 'none' }], { duration: 340, easing: 'ease-out' }); };
