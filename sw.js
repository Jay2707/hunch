// Keeps Hunch working offline. The page is saved on the first visit, the second reader once it has been used.
const CACHE = 'hunch-5';
const FILES = ['./', 'style.css', 'icon.svg', 'manifest.webmanifest', 'data/score.json', 'samples/tenancy-agreement.txt',
  ...['app', 'check', 'cords', 'facts', 'files', 'model', 'reader', 'rope', 'samples'].map(f => `js/${f}.js`),
  ...['pdf.js', 'pdf.worker.js', 'special-gothic.woff2', 'special-gothic-ext.woff2', 'special-gothic-wide.woff2', 'special-gothic-wide-ext.woff2'].map(f => `vendor/${f}`)];

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  await self.clients.claim();
  for (const k of await caches.keys()) if (k.startsWith('hunch-') && k !== CACHE) await caches.delete(k);
  await (await caches.open(CACHE)).addAll(FILES);
})()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || e.request.headers.has('range')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Libraries and the model never change without a new CACHE name. Everything else: newest first, saved copy when offline.
    const saved = /\/(?:vendor|model)\//.test(url.pathname) && await cache.match(e.request);
    if (saved) return saved;
    try {
      const r = await fetch(e.request);
      if (r.ok) e.waitUntil(cache.put(e.request, r.clone()));
      return r;
    } catch (err) {
      const old = await cache.match(e.request, { ignoreSearch: true });
      if (!old) throw err;
      return old;
    }
  })());
});
