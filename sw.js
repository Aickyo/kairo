// Réseau d'abord (les mises à jour arrivent seules), copie locale si le réseau manque ou traîne.
const CACHE = 'kairo-41';
// Le personnage en 3D est lourd : téléchargé à la première ouverture de l'onglet Santé, puis gardé. Changer ce nom quand 3d/ change.
const HEAVY = 'kairo-3d-2';
const FILES = ['./', 'style.css', 'app.js', 'store.js', 'home.js', 'tasks.js', 'gestures.js', 'plus.js', 'motion.js', 'views.js', 'parts.js', 'settings.js', 'weather.js', 'train.js', 'trip.js', 'map.js', 'health.js', 'avatar.js', 'sheets.js', 'logic.js', 'ics.js', 'agenda.js', 'hero.js', 'feast.js', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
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
  const key = request.mode === 'navigate' ? self.registration.scope : request.url;
  const network = fetch(key, { cache: 'no-cache' }).then(async response => {
    if (response.ok) await (await caches.open(CACHE)).put(key, response.clone());
    return response;
  });
  const slow = new Promise(resolve => setTimeout(resolve, 2500));
  e.respondWith((async () => {
    const fresh = await Promise.race([network.catch(() => null), slow]);
    return fresh ?? (await caches.match(key)) ?? network;
  })());
  e.waitUntil(network.catch(() => {}));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(list => (list[0] ? list[0].focus() : self.clients.openWindow('./'))));
});
