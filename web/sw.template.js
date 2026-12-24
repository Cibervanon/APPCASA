// Service Worker de AppCasa.
// Guarda la interfaz para abrir la app sin conexión y permite actualizarla desde Ajustes.
const BUILD_ID = '__BUILD_ID__';
const CACHE_PREFIX = 'appcasa-shell-';
const CACHE = CACHE_PREFIX + BUILD_ID;
const SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.allSettled(SHELL.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE).map((k) => caches.delete(k)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return; // la API siempre va a la red

  if (req.mode === 'navigate') {
    // Primero red (para tener siempre la última versión); si no hay conexión, caché.
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(req);
          const cache = await caches.open(CACHE);
          event.waitUntil(cache.put('/index.html', fresh.clone()));
          return fresh;
        } catch {
          const cache = await caches.open(CACHE);
          const cached = (await cache.match('/index.html')) || (await cache.match('/'));
          return cached || Response.error();
        }
      })(),
    );
    return;
  }

  // Recursos estáticos: caché primero (los nombres llevan hash).
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(req);
      if (cached) return cached;
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) event.waitUntil(cache.put(req, fresh.clone()));
        return fresh;
      } catch {
        return cached || Response.error();
      }
    })(),
  );
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'AppCasa', body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'AppCasa', {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: data.tag || 'appcasa',
      data: { url: data.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clients) {
        if ('focus' in client) {
          if ('navigate' in client && url && !client.url.endsWith(url)) {
            try { await client.navigate(url); } catch { /* ignorar */ }
          }
          await client.focus();
          return;
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
