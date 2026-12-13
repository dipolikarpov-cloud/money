/* ExpenseTracker — service worker: works offline after the first visit.
   After changing ANY app file, bump VERSION so phones pick up the update. */
const VERSION = 'et-2026-12-13-3';
const FILES = [
  './',
  "css/app.css",
  "index.html",
  "js/app.js",
  "js/backup.js",
  "js/cloud.js",
  "js/recurring.js",
  "js/screens/entry.js",
  "js/screens/expenses.js",
  "js/screens/income.js",
  "js/screens/settings.js",
  "js/screens/stats.js",
  "js/stats.js",
  "js/store.js",
  "js/ui.js",
  "js/util.js",
  "manifest.webmanifest",
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(VERSION).then(function (cache) { return cache.addAll(FILES); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// network first (fresh code when online), cache as fallback (offline)
self.addEventListener('fetch', function (event) {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // no-cache: always ask the server (GitHub Pages caches files for 10 min otherwise)
  event.respondWith(fetch(req.url, { cache: 'no-cache' }).then(function (res) {
    if (res && res.ok) {
      const copy = res.clone();
      caches.open(VERSION).then(function (cache) { cache.put(req, copy); });
    }
    return res;
  }).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (hit) {
      return hit || caches.match('./');
    });
  }));
});
