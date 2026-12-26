// Service worker de l'appli SCSP : l'appli s'ouvre même sans réseau.
// Stratégie « réseau d'abord » : on prend toujours la dernière version en ligne,
// le cache ne sert que hors connexion. Les données (Supabase) ne sont jamais mises en cache.
const CACHE = 'scsp-v2';
const FICHIERS = [
  './',
  './index.html',
  './app.css',
  './app.js',
  './en.js',
  './config.js',
  './vendor/supabase.js',
  './fonts/BebasNeue-Regular.ttf',
  './icons/logo.png',
  './icons/icon-192.png',
  './manifest.webmanifest',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copie = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copie));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then((r) => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))
        .then((r) => r || new Response('Hors connexion', { status: 503 }))),
  );
});

// Notifications (Vince, 26/12) : la fonction Supabase « notifier » envoie { titre, texte, fil }, chiffré pour ce téléphone.
// Une notification par discussion (les suivantes la remplacent) ; la toucher ouvre la discussion.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { texte: e.data ? e.data.text() : '' }; }
  const lien = d.fil ? `#/fil/${encodeURIComponent(d.fil)}` : '#/discussions';
  e.waitUntil(self.registration.showNotification(d.titre || 'SCSP', {
    body: d.texte || '',
    icon: 'icons/icon-192.png',
    badge: 'icons/badge-96.png',
    tag: d.fil || 'scsp',
    renotify: true,
    data: { lien },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const lien = (e.notification.data && e.notification.data.lien) || '#/discussions';
  e.waitUntil((async () => {
    const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const appli = fenetres.find((c) => c.url.startsWith(self.registration.scope));
    if (appli) {
      appli.postMessage({ aller: lien });
      try { await appli.focus(); } catch (err) { /* déjà au premier plan */ }
      return;
    }
    await self.clients.openWindow(new URL(`./${lien}`, self.registration.scope).href);
  })());
});
