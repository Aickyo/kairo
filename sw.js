// Kairo s'ouvre depuis la copie gardée sur l'appareil, sans attendre le réseau.
// Le nom de cette copie est l'empreinte des fichiers : c'est lui qui fait arriver les mises à jour.
// Après tout changement dans site/ : node tests/empreinte.mjs
const CACHE = 'kairo-e2cb336c18';
// Le personnage en 3D est lourd : téléchargé à la première ouverture de l'onglet Santé, puis gardé. Changer ce nom quand 3d/ change.
const HEAVY = 'kairo-3d-2';
const FILES = ['./', 'style.css', 'app.js', 'store.js', 'home.js', 'tasks.js', 'gestures.js', 'plus.js', 'find.js', 'count.js', 'push.js', 'changes.js', 'tri.js', 'quote.js', 'news.js', 'motion.js', 'morph.js', 'views.js', 'parts.js', 'settings.js', 'weather.js', 'train.js', 'trip.js', 'map.js', 'plan.js', 'shop.js', 'rayons.js', 'health.js', 'avatar.js', 'sheets.js', 'logic.js', 'ics.js', 'agenda.js', 'hero.js', 'feast.js', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

const OWN = new Set(FILES.map(f => new URL(f, self.registration.scope).href));

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // github.io est partagé entre tous les projets d'un compte : ne toucher qu'aux caches de Kairo.
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('kairo-') && k !== CACHE && k !== HEAVY).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  if (request.url.startsWith(`${self.registration.scope}3d/`)) {
    e.respondWith(caches.open(HEAVY).then(async c => {
      const kept = await c.match(request.url);
      if (kept) return kept;
      const response = await fetch(request.url);
      if (response.ok) await c.put(request.url, response.clone()).catch(() => {});
      return response;
    }));
    return;
  }
  // Seule l'adresse de l'application ouvre l'application : la vidéo de présentation, à côté, reste une vidéo.
  const page = request.url.split(/[?#]/)[0], home = self.registration.scope;
  const key = request.mode === 'navigate' && (page === home || page === `${home}index.html`) ? home : request.url;
  if (!OWN.has(key)) return;
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(key)) ?? fetch(key, { cache: 'no-cache' })));
});

// Les notifications reçues sont gardées ici jusqu'à ce qu'elles soient faites ou effacées. La pastille les compte, avec les tâches du jour
// que Kairo a laissées dans « tasks ». Même règle que waitingList(), push.js.
const BOX = 'kairo.tap', slot = tag => `n/${encodeURIComponent(tag)}`;
async function count() {
  const box = await caches.open(BOX), all = await Promise.all((await box.keys()).filter(r => r.url.includes('/n/')).map(async r => (await box.match(r)).json()));
  const read = async name => (await box.match(name))?.json(), d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const due = (await read('tasks') ?? []).filter(t => t.day <= day), keys = new Set(due.map(t => t.key)), kept = await read('cleared'), cleared = kept?.day === day ? kept.keys : {};
  const twin = x => Array.isArray(x.go?.r) && x.go.r.every(([, k]) => keys.has(k) && !(cleared[k] < x.at));
  const n = await box.match('mute') ? 0 : all.filter(x => x.fin > Date.now() && !x.go?.m && !twin(x)).length + due.filter(t => !(t.key in cleared)).length;
  await self.navigator.setAppBadge?.(n);
}
async function receive(said) {
  const tag = said.tag || 'kairo', now = Date.now(), fin = said.go?.r ? now + 12 * 3600000 : said.fin || now + 3600000;
  await (await caches.open(BOX)).put(slot(tag), new Response(JSON.stringify({ tag, title: said.title || 'Kairo', body: said.body || '', go: said.go ?? null, at: now, fin })));
  await count();
  for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage('in');
}

// Une notification envoyée par le programme Cloudflare. L'iPhone exige d'en montrer une à chaque fois.
self.addEventListener('push', e => {
  let said = {};
  try { said = e.data.json(); } catch { /* message vide ou illisible */ }
  e.waitUntil(Promise.all([receive(said).catch(() => {}), self.registration.showNotification(said.title || 'Kairo', { body: said.body || '', icon: 'icons/icon-192.png', tag: said.tag || 'kairo', data: said.go ?? null })]));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  // Ce qui a été touché est laissé dans un petit casier : Kairo le lit en s'ouvrant, ou tout de suite s'il est déjà ouvert.
  const leave = async () => {
    const { data, tag } = e.notification;
    await caches.open(BOX).then(c => c.delete(slot(tag))).then(count).catch(() => {});
    if (data) await caches.open(BOX).then(c => c.put('tap', new Response(JSON.stringify({ at: Date.now(), go: data })))).catch(() => {});
    const [open] = await self.clients.matchAll({ type: 'window' });
    if (!open) return self.clients.openWindow('./');
    open.postMessage('tap');
    return open.focus();
  };
  e.waitUntil(leave());
});
