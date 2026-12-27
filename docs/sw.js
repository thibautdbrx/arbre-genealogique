// Consultation hors ligne. Les fichiers mis en cache restent chiffrés.
const C = 'arbre-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const store = r => { if (r.ok) { const c = r.clone(); caches.open(C).then(k => k.put(e.request, c)); } return r; };
  e.respondWith(u.pathname.includes('/data/p/')
    ? caches.match(e.request).then(r => r || fetch(e.request).then(store))
    : fetch(e.request, { cache: 'no-cache' }).then(store).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
