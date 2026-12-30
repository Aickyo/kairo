// Avant une copie : ce qui a changé depuis la dernière. Kairo garde sur l'appareil les données telles qu'elles étaient alors.
import * as L from './logic.js';
import { app, esc, ICON, plural } from './store.js';

const KEPT = 'kairo:copie';
export function remember(state) {
  try { localStorage.setItem(KEPT, JSON.stringify(state)); }
  catch { localStorage.removeItem(KEPT); } // plus de place : la prochaine copie se fera sans comparaison
}
export function reference() {
  try { const raw = localStorage.getItem(KEPT); return raw ? L.normalize(JSON.parse(raw)) : null; } catch { return null; }
}

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const quote = s => `« ${s || 'Sans titre'} »`;
const days = list => (list.length === 7 ? 'tous les jours' : list.length ? list.map(d => L.DAYS[d].slice(0, 3)).join(', ') : 'aucun jour');

// type : '+' ajouté, '~' modifié, '-' supprimé. n : le nombre d'éléments que compte la ligne.
export function changes(old, now, today) {
  const groups = [], group = (title, rows) => { if (rows.length) groups.push({ title, rows }); };
  const day = d => (d ? L.dayLabel(d, today) : 'aucune');
  const compare = (before, after, about, added = () => '') => {
    const was = new Map(before.map(x => [x.id, x])), is = new Set(after.map(x => x.id)), rows = [];
    for (const x of after) {
      const o = was.get(x.id);
      if (!o) { rows.push({ type: '+', name: x.title, detail: added(x) }); continue; }
      const notes = about(o, x).filter(Boolean);
      if (o.title !== x.title) notes.unshift(`s'appelait ${quote(o.title)}`);
      if (notes.length) rows.push({ type: '~', name: x.title, detail: notes.join(' · ') });
    }
    for (const o of before) if (!is.has(o.id)) rows.push({ type: '-', name: o.title, detail: '' });
    return rows.sort((a, b) => '+~-'.indexOf(a.type) - '+~-'.indexOf(b.type));
  };
  const place = (state, home) => L.homeLabel(state, home) || 'aucune liste';

  group('Tâches', compare(old.tasks, now.tasks, (o, t) => [
    !o.doneOn && t.doneOn ? 'terminée' : o.doneOn && !t.doneOn ? 'à refaire' : '',
    o.date !== t.date ? `date : ${day(o.date)} → ${day(t.date)}` : '',
    o.time !== t.time ? `heure : ${o.time || 'aucune'} → ${t.time || 'aucune'}` : '',
    o.home !== t.home ? `liste : ${place(old, o.home)} → ${place(now, t.home)}` : '',
    o.note !== t.note ? (!o.note ? 'note ajoutée' : t.note ? 'note modifiée' : 'note supprimée') : '',
    same((o.checks ?? []).map(({ on, ...c }) => c), (t.checks ?? []).map(({ on, ...c }) => c)) ? '' : 'étapes modifiées',
    !!o.urgent !== !!t.urgent ? (t.urgent ? 'urgente' : "n'est plus urgente") : '',
    (o.every ?? '') !== (t.every ?? '') ? (t.every ? `revient tous les ${L.everyLabel(t.every)}`.replace('tous les 1 ', 'chaque ') : 'ne se répète plus') : '',
  ], t => [t.doneOn ? 'déjà terminée' : '', t.date && !t.doneOn ? day(t.date) : '', t.time].filter(Boolean).join(' · ')));

  const plan = r => r.versions.at(-1), hours = r => plan(r).slots.map(s => s.time || 'sans heure').sort().join(', ');
  group('Routines', compare(old.routines, now.routines, (o, r) => [
    !o.end && r.end ? 'arrêtée' : o.end && !r.end ? 'reprise' : '',
    L.isOff(o) === L.isOff(r) ? '' : L.isOff(r) ? 'désactivée' : 'réactivée',
    hours(o) !== hours(r) ? `heures : ${hours(o) || 'aucune'} → ${hours(r) || 'aucune'}` : '',
    same([...plan(o).days].sort(), [...plan(r).days].sort()) ? '' : `jours : ${days(plan(r).days)}`,
    o.note !== r.note ? 'note modifiée' : '',
  ], hours));

  const holder = (o, x) => [(o.note ?? '') !== (x.note ?? '') ? 'note modifiée' : '', (o.icon ?? '') !== (x.icon ?? '') ? 'icône changée' : '',
    (o.area ?? '') !== (x.area ?? '') ? 'domaine changé' : '', !o.doneOn && x.doneOn ? 'terminé' : o.doneOn && !x.doneOn ? 'rouvert' : '', same(o.sections ?? [], x.sections ?? []) ? '' : 'sections modifiées'];
  group('Domaines et projets', [...compare(old.areas, now.areas, holder, () => 'domaine'), ...compare(old.projects, now.projects, holder, () => 'projet')]);
  group('Comptes à rebours', compare(old.counts, now.counts, (o, c) => [o.date !== c.date ? `date : ${day(o.date)} → ${day(c.date)}` : ''], c => day(c.date)));

  // Les mesures : une ligne par sorte, avec le nombre de jours.
  const measure = (name, a, b, unit = 'jour') => {
    const n = { '+': 0, '~': 0, '-': 0 };
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (!same(a[k], b[k])) n[!(k in a) ? '+' : k in b ? '~' : '-']++;
    return Object.entries(n).filter(([, x]) => x).map(([type, x]) => ({ type, name, n: x, detail: plural(x, unit) }));
  };
  const flat = marks => Object.fromEntries(Object.entries(marks).flatMap(([d, m]) => Object.keys(m).map(k => [`${d}|${k}`, 1])));
  group('Suivi', [...measure('Routines cochées', flat(old.done), flat(now.done), 'fois').map(r => ({ ...r, detail: `${r.n} fois` })), ...measure('Eau', old.water, now.water), ...measure('Pas', old.steps, now.steps),
    ...measure('Distance', old.walks, now.walks), ...measure('Sommeil', old.nights, now.nights), ...measure('Poids', old.weights, now.weights)]);

  const set = (name, key, text = String) => (same(old[key], now[key]) ? [] : [{ type: '~', name, detail: `${text(old[key])} → ${text(now[key])}` }]);
  const flips = [...new Set([...Object.keys(old.hide), ...Object.keys(now.hide)])].filter(k => !!old.hide[k] !== !!now.hide[k]).length;
  const shelves = measure('Rayons des courses', old.aisles, now.aisles, 'article');
  group('Réglages', [...set('Prénom', 'name', x => x || 'aucun'), ...set('Ville de la météo', 'place', x => x?.name ?? 'aucune'), ...set("Objectif d'eau", 'waterGoal', L.liters), ...set("Taille d'un verre", 'waterGlass', x => `${x} ml`),
    ...set('Objectif de pas', 'stepGoal', x => x.toLocaleString('fr-FR')), ...set('Objectif de distance', 'walkGoal', x => (x ? `${x} km` : 'aucun')), ...set('Objectif de sommeil', 'sleepGoal', L.duration),
    ...set('Fenêtre du soir', 'eveningAt', x => `${x} h`), ...set('Résumé du matin', 'morningAt', x => (Number.isFinite(x) ? L.toTime(x) : 'au lever')), ...set('Délai des rendez-vous', 'pushBefore', x => `${x} min`), ...(flips ? [{ type: '~', name: "Options d'affichage et de notification", n: flips, detail: plural(flips, 'changement') }] : []), ...shelves]);
  return groups;
}
export function tally(groups) {
  const n = { '+': 0, '~': 0, '-': 0 };
  for (const g of groups) for (const r of g.rows) n[r.type] += r.n ?? 1;
  return n;
}

const MARK = { '+': ['add', 'Ajouté', 'plus'], '~': ['edit', 'Modifié', ''], '-': ['drop', 'Supprimé', 'minus'] }, MOST = 60;
const row = r => `<li class="${MARK[r.type][0]}"><i role="img" aria-label="${MARK[r.type][1]}">${r.type === '~' ? '' : ICON[MARK[r.type][2]]}</i><span><b>${esc(r.name || 'Sans titre')}</b>${r.detail ? `<small>${esc(r.detail)}</small>` : ''}</span></li>`;
// Le contenu de la fenêtre « Enregistrer une copie ».
export function changesView() {
  const old = reference(), { last } = app.state.backup;
  if (!old) return `<p>${last ? "Kairo n'a pas gardé le contenu de ta dernière copie. Choisis son fichier pour voir ce qui a changé, ou enregistre directement : la comparaison sera automatique la prochaine fois." : 'C\'est ta première copie. La prochaine fois, tu verras ici ce qui a changé.'}</p>
    ${last ? '<button type="button" class="quiet wide" data-act="backup-compare">Choisir ma dernière copie</button><input type="file" id="compare" accept=".json,application/json" hidden>' : ''}`;
  const groups = changes(old, app.state, app.today), n = tally(groups), since = old.backup.last ? L.toDate(old.backup.last).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : '';
  if (!groups.length) return `<p>Rien n'a changé depuis ta copie${since ? ` du ${since}` : ''}.</p>`;
  const sums = [['+', 'ajout'], ['~', 'modification'], ['-', 'suppression']].map(([type, word]) => `<div class="${MARK[type][0]}"><strong>${n[type]}</strong><small>${word}${n[type] > 1 ? 's' : ''}</small></div>`).join('');
  return `<p class="hint">Depuis ta copie${since ? ` du ${since}` : ''}</p><div class="sums">${sums}</div>
    <div class="diff">${groups.map(g => `<details data-keep="diff-${g.title}"${groups.length === 1 ? ' open' : ''}><summary>${g.title} <span>${tallyLine(g)}</span></summary><ul>${g.rows.slice(0, MOST).map(row).join('')}</ul>${g.rows.length > MOST ? `<p class="hint">Et ${g.rows.length - MOST} autres.</p>` : ''}</details>`).join('')}</div>`;
}
const tallyLine = g => { const n = tally([g]); return n['+'] + n['~'] + n['-']; };
