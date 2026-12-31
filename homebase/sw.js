/* sw.js — the "works with no signal" helper.
   The phone runs this in the background. Every time the app asks for one of its
   own files, this tries the internet FIRST (so your newest edits show up) and
   only uses the saved copy when there is no signal. You rarely need to touch it. */
const CACHE = 'homebase-files';
const FILES = ['./', 'index.html', 'style.css', 'settings.js', 'recipes.js', 'scanner.js', 'screenshots.js', 'pics.js', 'lock.js', 'app.js',
  'manifest.webmanifest', 'fonts/400.woff2', 'fonts/700.woff2', 'icons/192.png',
  'lib/barcode-detector.js', 'lib/zxing_reader.wasm'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const mine = e.request.url.startsWith(self.registration.scope);
  if (e.request.method !== 'GET' || !mine) return;      // other websites: leave alone
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(res => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(hit => hit || Response.error()))
  );
});
