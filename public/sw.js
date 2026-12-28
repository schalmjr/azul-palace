// `vite build` fills in both placeholders (see precacheServiceWorker in vite.config.ts),
// so each release caches its own matching index.html, JS, and CSS.
const CACHE_NAME = 'azul-palace-__BUILD_ID__';
const BUILD_ASSETS = [/* __BUILD_ASSETS__ */];
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/favicon-32.png',
  '/icons/apple-touch-icon.png',
  '/icons/icon-192.png',
  ...BUILD_ASSETS,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Never intercept Firebase Auth handlers, Google APIs, or cross-origin requests
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/__/')) return;

  if (request.mode === 'navigate') {
    // The offline copy stays the precached one: a newer index.html would point at assets not cached yet
    event.respondWith(fetch(request).catch(() => caches.match('/index.html')));
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
