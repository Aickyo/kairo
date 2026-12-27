// Kairo s'ouvre depuis la copie gardée sur l'appareil, sans attendre le réseau.
// Le nom de cette copie est l'empreinte des fichiers : c'est lui qui fait arriver les mises à jour.
// Après tout changement dans site/ : node tests/empreinte.mjs
const CACHE = 'kairo-0e65371b8b';
// Le personnage en 3D est lourd : téléchargé à la première ouverture de l'onglet Santé, puis gardé. Changer ce nom quand 3d/ change.
const HEAVY = 'kairo-3d-2';
const FILES = ['./', 'style.css', 'app.js', 'store.js', 'home.js', 'tasks.js', 'gestures.js', 'plus.js', 'find.js', 'count.js', 'push.js', 'quote.js', 'news.js', 'motion.js', 'morph.js', 'views.js', 'parts.js', 'settings.js', 'weather.js', 'train.js', 'trip.js', 'map.js', 'plan.js', 'shop.js', 'rayons.js', 'health.js', 'avatar.js', 'sheets.js', 'logic.js', 'ics.js', 'agenda.js', 'hero.js', 'feast.js', 'manifest.webmanifest',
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

// Une notification envoyée par le programme Cloudflare. L'iPhone exige d'en montrer une à chaque fois.
self.addEventListener('push', e => {
  let said = {};
  try { said = e.data.json(); } catch { /* message vide ou illisible */ }
  e.waitUntil(self.registration.showNotification(said.title || 'Kairo', { body: said.body || '', icon: 'icons/icon-192.png', tag: said.tag || 'kairo' }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(list => (list[0] ? list[0].focus() : self.clients.openWindow('./'))));
});
