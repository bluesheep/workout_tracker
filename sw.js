/* Offline-first service worker: serve from cache, refresh in the background (stale-while-revalidate).
   VERSION must match APP_VERSION in js/core.js (checked by tests/version.test.js). Bump both on every release. */
const VERSION = 'gymlog-v1.2.0';
const ASSETS = ['./', 'index.html', 'styles.css', 'js/data.js', 'js/charts.js', 'js/core.js', 'js/editor.js', 'js/views.js', 'js/backup.js', 'js/main.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  // cache: 'reload' skips the browser's HTTP cache: GitHub Pages sends max-age=600, so a plain addAll can
  // precache the previous release's files under the new version.
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => {
    // revalidate with the server (a cheap 304) rather than trust max-age. Navigations keep their own request: their
    // redirect mode must stay 'manual', or a followed redirect (e.g. adding the trailing slash) can't be served.
    const net = (r.mode === 'navigate' ? fetch(r) : fetch(r, { cache: 'no-cache' })).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(r, copy)); }
      return res;
    }).catch(() => hit || (r.mode === 'navigate' ? caches.match('index.html') : undefined));
    return hit || net;
  }));
});
