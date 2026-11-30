/* BUSINESS OS service worker — offline app shell.
 * Strategy: navigations are network-first (so new deployments arrive), falling back to the cached
 * shell when offline; same-origin static assets are cache-first (Vite file names are content-hashed).
 * No data ever passes through here: business data lives in IndexedDB, not in HTTP caches.
 */
const VERSION = 'bos-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon.svg', './icons/apple-touch-icon.png', './icons/icon-192.png'];

// Pre-cache the shell plus the hashed JS/CSS that index.html references, so the very first
// offline launch works (those files were fetched before this worker took control).
async function precache() {
  const cache = await caches.open(VERSION);
  await cache.addAll(SHELL);
  const res = await cache.match('./index.html');
  const html = res ? await res.text() : '';
  const assets = [...html.matchAll(/(?:src|href)="\.?\/?(assets\/[^"]+)"/g)].map((m) => './' + m[1]);
  if (assets.length) await cache.addAll(assets);
}

self.addEventListener('install', (e) => {
  e.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./'))),
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
