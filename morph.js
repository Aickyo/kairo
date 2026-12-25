// Met l'écran à jour sans le reconstruire : seuls les éléments qui changent sont touchés.
// Le résultat est le même qu'avec innerHTML ; les images, le défilement et les animations en cours restent en place.
const cast = html => { const t = document.createElement('template'); t.innerHTML = html; return t.content; };
// Les toiles (décor, neige, bonhomme) sont posées par l'application, pas par le rendu : elles ne bougent pas.
const drawn = n => n.nodeName === 'CANVAS', key = n => n.dataset?.k ?? '';
// Une ligne qui vient de partir, ou une palette qui tourne, est remplacée d'un bloc.
const whole = n => n.dataset?.gone || n.classList?.contains('leaving') || n.classList?.contains('settling') || n.classList?.contains('flaps');
const akin = (a, b) => a.nodeName === b.nodeName && key(a) === key(b) && (a.id ?? '') === (b.id ?? '') && !whole(a);

function patch(a, b) {
  if (a.isEqualNode(b)) return;
  if (a.nodeType !== 1) { a.data = b.data; return; }
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  children(a, b);
}

function children(live, next) {
  let olds = [...live.childNodes].filter(n => !drawn(n)), news = [...next.childNodes], from = 0, end = 0;
  // Le début et la fin inchangés restent tels quels : le plus souvent, il ne reste qu'un élément à traiter.
  while (from < olds.length && from < news.length && olds[from].isEqualNode(news[from])) from++;
  while (end < olds.length - from && end < news.length - from && olds.at(-1 - end).isEqualNode(news.at(-1 - end))) end++;
  const after = end ? olds.at(-end) : null;
  olds = olds.slice(from, olds.length - end);
  news = news.slice(from, news.length - end);
  const keyed = new Map(olds.filter(key).map(n => [key(n), n])), plain = olds.filter(n => !key(n)), kept = new Set();
  const pairs = news.map(b => {
    const at = key(b) ? -1 : plain.findIndex(a => akin(a, b)), a = key(b) ? keyed.get(key(b)) : plain[at];
    if (!a || !akin(a, b)) return [null, b];
    if (at >= 0) plain.splice(0, at + 1);
    kept.add(a);
    keyed.delete(key(b));
    return [a, b];
  });
  for (const a of olds) if (!kept.has(a)) a.remove();
  const skip = n => { while (n && drawn(n)) n = n.nextSibling; return n; };
  let cursor = skip(kept.size ? olds.find(a => kept.has(a)) : after);
  for (const [a, b] of pairs) {
    if (a) patch(a, b);
    if (a && a === cursor) { cursor = skip(a.nextSibling); continue; }
    live.insertBefore(a ?? b, cursor);
  }
}

export function morph(live, html) {
  children(live, cast(html));
  // Comme après un rendu complet : un champ non enregistré reprend sa valeur, sauf celui en cours de saisie.
  for (const x of live.querySelectorAll('input, textarea, select')) {
    if (x === document.activeElement) continue;
    if (x.matches('select')) { for (const o of x.options) if (o.selected !== o.defaultSelected && x.querySelector('[selected]')) o.selected = o.defaultSelected; } else if (/checkbox|radio/.test(x.type)) x.checked = x.defaultChecked;
    else if (x.value !== x.defaultValue) x.value = x.defaultValue;
  }
}
