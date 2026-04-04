/* ════════════════════════════════════════
   NOVA AI — Service Worker (sw.js)
   Strategy: Cache-first for assets, Network-first for API
   ════════════════════════════════════════ */

const SW_VERSION = 'nova-v1.0.0';

const STATIC_CACHE = `${SW_VERSION}-static`;
const DYNAMIC_CACHE = `${SW_VERSION}-dynamic`;

/* Files to pre-cache on install */
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/style.css',
  '/app.js',
  '/mobile/pwa.js',
  '/mobile/manifest.json',
  /* Google Fonts — cache fallback */
  'https://fonts.googleapis.com/css2?family=Sora:wght@300;400;500;600;700&family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,400&display=swap',
];

/* Hosts that should NEVER go through cache (LM Studio local API) */
const BYPASS_HOSTS = [
  '172.16.0.2',
  'localhost',
  '127.0.0.1',
];

/* ─────────── INSTALL ─────────── */
self.addEventListener('install', (event) => {
  console.log('[SW] Installing', SW_VERSION);
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => {
      return cache.addAll(PRECACHE_URLS).catch((err) => {
        /* Don't fail install if Google Fonts can't be cached offline */
        console.warn('[SW] Pre-cache partial failure (likely offline):', err);
      });
    }).then(() => self.skipWaiting())
  );
});

/* ─────────── ACTIVATE ─────────── */
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating', SW_VERSION);
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== STATIC_CACHE && k !== DYNAMIC_CACHE)
          .map((k) => {
            console.log('[SW] Deleting old cache:', k);
            return caches.delete(k);
          })
      )
    ).then(() => self.clients.claim())
  );
});

/* ─────────── FETCH ─────────── */
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  /* 1. Skip non-GET requests */
  if (request.method !== 'GET') return;

  /* 2. Skip chrome-extension, dev tools, etc. */
  if (!url.protocol.startsWith('http')) return;

  /* 3. Bypass local LM Studio API — always go to network */
  if (BYPASS_HOSTS.some((h) => url.hostname === h)) return;

  /* 4. For same-origin static assets → Cache First */
  if (url.origin === self.location.origin) {
    event.respondWith(cacheFirst(request));
    return;
  }

  /* 5. For Google Fonts → Cache First (they're immutable) */
  if (url.hostname.includes('fonts.googleapis.com') || url.hostname.includes('fonts.gstatic.com')) {
    event.respondWith(cacheFirst(request));
    return;
  }

  /* 6. Everything else → Network First with dynamic cache fallback */
  event.respondWith(networkFirst(request));
});

/* ─────────── STRATEGIES ─────────── */

/** Cache First: serve from cache, fetch & update if missing */
async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(STATIC_CACHE);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    return offlineFallback(request);
  }
}

/** Network First: try network, fallback to cache */
async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(DYNAMIC_CACHE);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    return cached || offlineFallback(request);
  }
}

/** Offline fallback: return index.html for navigation requests */
function offlineFallback(request) {
  if (request.destination === 'document') {
    return caches.match('/index.html');
  }
  /* Return empty 503 for other assets rather than an opaque error */
  return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
}

/* ─────────── BACKGROUND SYNC ─────────── */
self.addEventListener('sync', (event) => {
  if (event.tag === 'nova-sync') {
    console.log('[SW] Background sync triggered');
    /* Placeholder: could flush queued messages here */
  }
});

/* ─────────── PUSH NOTIFICATIONS ─────────── */
self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload;
  try {
    payload = event.data.json();
  } catch {
    payload = { title: 'NOVA', body: event.data.text() };
  }

  const options = {
    body: payload.body || 'You have a new message',
    icon: '/mobile/icons/icon-192.png',
    badge: '/mobile/icons/icon-96.png',
    vibrate: [100, 50, 100],
    data: { url: payload.url || '/' },
    actions: [
      { action: 'open', title: 'Open NOVA' },
      { action: 'dismiss', title: 'Dismiss' },
    ],
  };

  event.waitUntil(
    self.registration.showNotification(payload.title || 'NOVA · AI Chat', options)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;

  const targetUrl = event.notification.data?.url || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === targetUrl && 'focus' in client) return client.focus();
      }
      return clients.openWindow(targetUrl);
    })
  );
});

/* ─────────── MESSAGE BRIDGE ─────────── */
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data?.type === 'GET_VERSION') {
    event.ports[0]?.postMessage({ version: SW_VERSION });
  }
});