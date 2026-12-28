// 2Dops by Djinja-C: keeps the app shell so it installs and opens offline.
// Every /api/ request and every other origin goes straight to the network.
// Change VERSION whenever a shell file changes.
const VERSION = 'dops-shell-22';
const SHELL = ['./', './index.html', './manifest.webmanifest', './websites.css', './websites.js', './assets/djinja-visuals.css', './assets/djinja-app.js', './assets/app-hex.jpg', './assets/logo.png', './assets/icon_48.png', './assets/icon_128.png', './assets/icon.png', './assets/icon_512.png', './assets/icon_maskable_512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => /^dops-shell-/.test(k) && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.indexOf('/api/') >= 0) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(VERSION).then((x) => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
