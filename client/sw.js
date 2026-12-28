/* NOVA AI v3.3 — Service Worker (GitHub Pages subpath safe) */
const CACHE_NAME = 'nova-v3.3.0';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/tokens.css',
  './css/layout.css',
  './css/components.css',
  './css/chat.css',
  './js/main.js',
  './js/core/vietnameseNlp.js',
  './js/core/state.js',
  './js/core/memoryEngine.js',
  './js/core/novaFreeEngine.js',
  './js/core/api.js',
  './js/core/pwa.js',
  './js/data/seed.js',
  './js/data/novaDialogueBanks.js',
  './js/ui/modal.js',
  './js/ui/discover.js',
  './js/ui/chats.js',
  './js/ui/chatExtras.js',
  './js/ui/chatRoom.js',
  './js/ui/creator.js',
  './js/ui/settings.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.pathname.includes('/api/') || url.pathname.endsWith('/health')) return;

  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return res;
        })
        .catch(() => caches.match(request).then((c) => c || caches.match('./index.html')))
    );
  }
});
