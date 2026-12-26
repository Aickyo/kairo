// Le cours du fonds S&P 500 : une ligne dans le bilan du soir, et sa courbe quand on la touche.
import * as L from './logic.js';
import { app, $, ICON } from './store.js';
import * as agenda from './agenda.js';

const SPANS = { week: ['Semaine', 7, 'sur une semaine'], month: ['Mois', 31, 'sur un mois'], year: ['An', 366, 'sur un an'] };
let span = 'month';
const two = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
const euros = n => `${n.toLocaleString('fr-FR', two)} €`, tone = n => (n > 0 ? 'up' : n < 0 ? 'down' : '');
const percent = value => { const n = Math.round(value * 100) / 100; return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('fr-FR', two)} %`; };
const date = (day, how = { day: 'numeric', month: 'short' }) => L.toDate(day).toLocaleDateString('fr-FR', how);

// La variation de la dernière séance, datée quand ce n'est pas aujourd'hui.
export function quoteLine() {
  const q = app.state.hide['evening:sp500'] ? null : agenda.quote();
  if (!q) return '';
  const day = L.dayKey(new Date(q.at)), when = day === app.today ? "Aujourd'hui" : date(day, { weekday: 'long', day: 'numeric', month: 'long' });
  return `<button type="button" class="quote" data-act="quote"><span><b>S&amp;P 500</b><small>${when} · ${euros(q.price)}</small></span><strong class="${tone(Math.round(q.change * 100))}">${percent(q.change)}</strong>${ICON.next}</button>`;
}

function curve() {
  const q = agenda.quote();
  return q?.points?.length ? L.stretch(q.points, SPANS[span][1], [L.dayKey(new Date(q.at)), q.price]) : null;
}
export function quoteView(sheetHead) {
  const c = curve(), tabs = `<div class="segmented three">${Object.entries(SPANS).map(([id, [label]]) => `<button type="button" data-act="quote-span" data-key="${id}" aria-pressed="${id === span}">${label}</button>`).join('')}</div>`;
  const back = '<button type="button" class="quiet wide" data-act="review-day">Retour au bilan</button>';
  if (!c) return `<div class="sheet-body" id="quote">${sheetHead('S&amp;P 500')}<p class="hint">La courbe arrivera avec la prochaine synchro de ton agenda.</p>${back}</div>`;
  const { list, low, high } = c, x = i => (i / Math.max(1, list.length - 1)) * 300, y = p => (high === low ? 70 : 134 - ((p - low) / (high - low)) * 128);
  const ends = span === 'year' ? { day: 'numeric', month: 'short', year: 'numeric' } : undefined;
  const path = list.map(([, p], i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p).toFixed(1)}`).join('');
  return `<div class="sheet-body" id="quote">${sheetHead('S&amp;P 500')}
    <div class="quote-now"><strong id="quote-price"></strong><p id="quote-say" aria-live="off"></p></div>
    <div class="quote-plot ${tone(c.change)}" role="img" aria-label="Courbe ${SPANS[span][2]} : ${percent(c.change)}, de ${euros(list[0][1])} à ${euros(list.at(-1)[1])}. Plus bas ${euros(low)}, plus haut ${euros(high)}.">
      <svg viewBox="0 0 300 140" preserveAspectRatio="none" aria-hidden="true"><path class="fill" d="${path}L300 140L0 140Z"/><path class="line" vector-effect="non-scaling-stroke" d="${path}"/></svg><u hidden></u><i hidden></i></div>
    <div class="quote-ends"><span>${date(list[0][0], ends)}</span><span>${date(list.at(-1)[0], ends)}</span></div>
    ${tabs}
    <dl class="quote-marks"><div><dt>Plus bas</dt><dd>${euros(low)}</dd></div><div><dt>Plus haut</dt><dd>${euros(high)}</dd></div></dl>
    <p class="hint">BNP Paribas Easy S&amp;P 500, cours de clôture. Glisse le doigt sur la courbe pour voir un jour précis.</p>${back}</div>`;
}
// Le doigt sur la courbe montre un jour ; relâché, on revient au dernier cours.
export function paintQuote() {
  const plot = $('.quote-plot'), c = plot && curve();
  if (!c) return;
  const [rule, dot] = [plot.querySelector('u'), plot.querySelector('i')], last = c.list.length - 1;
  const show = i => {
    const [day, price] = c.list[i ?? last], change = i === undefined ? c.change : (price / c.list[0][1] - 1) * 100;
    $('#quote-price').textContent = euros(price);
    $('#quote-say').innerHTML = `<b class="${tone(Math.round(change * 100))}">${percent(change)}</b> ${i === undefined ? SPANS[span][2] : `le ${date(day, { weekday: 'short', day: 'numeric', month: 'long' })}`}`;
    rule.hidden = dot.hidden = i === undefined;
    if (i === undefined) return;
    rule.style.left = dot.style.left = `${(i / Math.max(1, last)) * 100}%`;
    dot.style.top = `${(c.high === c.low ? 70 : 134 - ((price - c.low) / (c.high - c.low)) * 128) / 1.4}%`;
  };
  const at = e => { const r = plot.getBoundingClientRect(); show(Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * last)); };
  plot.onpointerdown = plot.onpointermove = at;
  plot.onpointerup = plot.onpointercancel = plot.onpointerleave = () => show();
  show();
}
export const QUOTE_ACTIONS = reopen => ({ quote: reopen, 'quote-span': el => { span = el.dataset.key; reopen(); } });
