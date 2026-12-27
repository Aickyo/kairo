// Les rayons du magasin : à quel rayon va un article, d'après son nom, et ce que l'on achète d'habitude.

import * as L from './logic.js';

// Dans l'ordre d'un supermarché : le frais et le surgelé avant la caisse, le lourd au milieu.
const WORDS = {
  legumes: `pomme de terre|patate|patate douce|carotte|tomate|tomate cerise|salade|laitue|roquette|mache|epinard|poireau|oignon|echalote|ail|courgette|aubergine|poivron|concombre|cornichon frais|avocat|brocoli|chou|chou fleur|chou de bruxelles|champignon|haricot vert|petit pois|radis|navet|betterave|celeri|fenouil|artichaut|asperge|courge|potiron|potimarron|butternut|citrouille|endive|panais|gingembre|persil|basilic|coriandre|menthe|ciboulette|thym|romarin|herbe|legume|fruit|pomme|poire|banane|orange|clementine|mandarine|citron|citron vert|pamplemousse|kiwi|raisin|fraise|framboise|myrtille|mure|cerise|abricot|peche|nectarine|prune|melon|pasteque|ananas|mangue|grenade|figue|litchi|datte|noix de coco|chataigne`,
  pain: `pain|pain de mie|baguette|brioche|croissant|pain au chocolat|chocolatine|viennoiserie|pain burger|galette des roi|tradition|ficelle|patisserie`,
  viande: `viande|poulet|dinde|boeuf|porc|veau|agneau|canard|steak|steak hache|saucisse|merguez|chipolata|lardon|jambon|saucisson|charcuterie|pate de campagne|rillette|bacon|chorizo|escalope|roti|cote|filet|blanc de poulet|foie gras|boudin|poisson|saumon|saumon fume|cabillaud|colin|truite|crevette|moule|huitre|surimi|fruit de mer`,
  frais: `lait|lait demi ecreme|beurre|margarine|creme|creme fraiche|creme liquide|yaourt|yogourt|skyr|fromage|fromage blanc|fromage rape|petit suisse|emmental|comte|camembert|brie|chevre|feta|mozzarella|parmesan|raclette|roquefort|mascarpone|ricotta|oeuf|dessert|mousse au chocolat|compote fraiche|pate feuilletee|pate brisee|pate a pizza|pate a tarte|houmous|tofu|gnocchi|ravioli frais|lait d avoine|lait d amande|lait de soja`,
  epicerie: `pate|spaghetti|tagliatelle|coquillette|penne|nouille|ravioli|riz|semoule|couscous|quinoa|boulgour|lentille|pois chiche|haricot rouge|haricot blanc|farine|sucre|sel|poivre|epice|curry|paprika|cumin|cannelle|huile|huile d olive|vinaigre|moutarde|mayonnaise|ketchup|sauce|sauce tomate|sauce soja|pesto|concentre de tomate|bouillon|soupe|conserve|thon|sardine|maquereau|mais|olive|cornichon|cereale|muesli|granola|flocon d avoine|avoine|biscotte|biscuit|gateau|cookie|chocolat|tablette de chocolat|bonbon|confiture|miel|pate a tartiner|nutella|compote|levure|levure chimique|sucre vanille|vanille|cafe|capsule|capsule de cafe|dosette|the|tisane|infusion|chicoree|cacao|chip|cacahuete|aperitif|amande|noix|noisette|noix de cajou|cracker|barre de cereale|creme de marron|lait de coco|lait concentre|tortilla|wrap|puree|crouton|beurre de cacahuete|sirop d erable|fruit sec|raisin sec`,
  boissons: `eau|eau gazeuse|eau petillante|jus|jus d orange|jus de pomme|jus de fruit|soda|coca|coca cola|limonade|ice tea|the glace|sirop|biere|vin|vin rouge|vin blanc|champagne|cidre|rhum|whisky|vodka|perrier|orangina|schweppe|boisson`,
  surgeles: `surgele|glace|sorbet|frite|pizza|glacon|poisson pane|esquimau|buche glacee`,
  hygiene: `shampoing|shampooing|gel douche|savon|dentifrice|brosse a dent|fil dentaire|bain de bouche|deodorant|rasoir|lame de rasoir|mousse a raser|creme solaire|creme hydratante|creme pour les main|creme main|coton|coton tige|mouchoir|papier toilette|pq|serviette hygienique|tampon|maquillage|demaquillant|parfum|pansement|doliprane|magnesium|medicament|vitamine|preservatif|lait corporel|apres shampoing`,
  maison: `lessive|adoucissant|liquide vaisselle|pastille|pastille lave vaisselle|tablette lave vaisselle|sel lave vaisselle|eponge|sopalin|essuie tout|sac poubelle|sac a poubelle|javel|eau de javel|vinaigre blanc|bicarbonate|nettoyant|desinfectant|produit vitre|produit menager|produit sol|anti calcaire|deboucheur|papier aluminium|papier cuisson|film alimentaire|film etirable|sac congelation|pile|ampoule|bougie|allumette|balai|serpilliere|chiffon|gant de menage|serviette en papier|desodorisant|insecticide|briquet|filtre a cafe|croquette|patee|litiere|couche|lingette`,
};
export const AISLES = [['legumes', 'Fruits et légumes'], ['pain', 'Boulangerie'], ['viande', 'Viande et poisson'], ['frais', 'Produits frais'], ['epicerie', 'Épicerie'], ['boissons', 'Boissons'], ['hygiene', 'Hygiène et santé'], ['maison', 'Maison'], ['surgeles', 'Surgelés'], ['autres', 'Autres']];

const plain = s => s.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(w => (w.length > 3 ? w.replace(/[sx]$/, '') : w));
const BOOK = new Map(Object.entries(WORDS).flatMap(([aisle, list]) => list.split('|').map(w => [plain(w).join(' '), aisle])));
// « 2 kg de pommes » ou « acheter des pommes » : le nom seul.
const bare = title => title.trim().replace(/^(r?acheter|prendre)\s+/i, '').replace(/^\d+(?:[.,]\d+)?\s*(?:(?:kg|g|l|cl|ml|x|paquets?|bo[iî]tes?|bouteilles?|sachets?|packs?|pots?)(?=\s))?\s*/i, '').replace(/^(?:de la |de l['’]|du |des |de |d['’]|les? |la |l['’]|une? )\s*/i, '').trim() || title.trim();
export const nameOf = title => plain(bare(title)).join(' ');

// Le premier nom reconnu décide (« soupe de poireaux » : soupe), le plus long l'emporte (« pomme de terre »).
export function aisleOf(title, own = {}) {
  const name = nameOf(title);
  if (own[name]) return own[name];
  const words = name.split(' ');
  if (words.includes('surgele') || words.includes('surgelee')) return 'surgeles';
  for (let i = 0; i < words.length; i++) for (let n = Math.min(4, words.length - i); n; n--) {
    const aisle = BOOK.get(words.slice(i, i + n).join(' '));
    if (aisle) return aisle;
  }
  return 'autres';
}

const homesOf = (state, home) => new Set([home, ...state.projects.filter(p => p.area === home).map(p => p.id)]);
// Les articles déjà pris une fois ou plus, du plus fréquent au moins fréquent, sauf ceux de la liste du moment.
// Une tâche qui n'est pas un article (« Appeler maman ») n'y entre pas : il faut un rayon connu, ou un ajout depuis les courses.
export function habits(state, home, today, max = 12) {
  const homes = homesOf(state, home), found = new Map(), here = new Set();
  const note = (title, done, day, buy) => {
    const name = nameOf(title);
    if (!done || day === today) here.add(name);
    if (!done || (!buy && aisleOf(title, state.aisles) === 'autres')) return;
    const old = found.get(name) ?? { title: '', count: 0, day: '' };
    old.count++;
    if (day >= old.day) { const t = bare(title); Object.assign(old, { day, title: t[0].toUpperCase() + t.slice(1) }); }
    found.set(name, old);
  };
  for (const t of state.tasks) {
    if (!homes.has(t.home)) continue;
    if (t.checks?.length) for (const c of t.checks) note(c.title, !!c.done, c.on ?? t.doneOn ?? today, t.buy || L.isBasket(t));
    else if (!L.isBasket(t)) note(t.title, !!t.doneOn, t.doneOn ?? '', t.buy);
  }
  return [...found].filter(([name]) => !here.has(name)).map(([, x]) => x).sort((a, b) => b.count - a.count || b.day.localeCompare(a.day)).slice(0, max);
}

// Les articles vont dans une seule tâche, « Courses » : celle en cours, sinon celle finie aujourd'hui (elle se rouvre), sinon une nouvelle.
export function intoBasket(state, home, titles, today, now = new Date()) {
  if (!titles.length) return '';
  const all = state.tasks.filter(t => t.home === home && L.isBasket(t));
  let task = all.find(t => !t.doneOn && !(t.date > today)) ?? all.find(t => t.doneOn === today && !t.every), last = '';
  if (!task) state.tasks.push(task = { id: L.uid(), title: 'Courses', note: '', date: null, time: '', doneOn: null, urgent: false, home });
  else if (task.doneOn) L.toggle(state, 'task', task.id, task.id, today, now);
  task.checks ??= [];
  for (const title of titles) {
    // Déjà pris aujourd'hui : on le remet à prendre plutôt que de l'écrire deux fois.
    let c = task.checks.find(x => x.done && (x.on ?? today) === today && nameOf(x.title) === nameOf(title));
    if (c) { c.done = false; delete c.on; } else task.checks.push(c = { id: L.uid(), title: title.slice(0, 200), done: false });
    last = `${task.id}/${c.id}`;
  }
  return last;
}
// Les articles ajoutés un par un par les versions d'avant rejoignent « Courses ». Une tâche que tu as complétée (note, date…) reste à part.
export function gather(state, home, today) {
  const loose = state.tasks.filter(t => t.buy && t.home === home && !t.doneOn && !t.note && !t.date && !t.urgent && !t.every && !t.section && !t.checks?.length && !L.isBasket(t));
  if (!loose.length) return 0;
  state.tasks = state.tasks.filter(t => !loose.includes(t));
  intoBasket(state, home, loose.map(t => t.title), today);
  return loose.length;
}
