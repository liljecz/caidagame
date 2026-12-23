const CACHE_NAME = 'caida-ve-offline-v3';

const PRECACHE_URLS = [
  '/',
  '/solo',
  '/tutorial',
  '/privacidad',
  '/terminos',
  '/reglas',
  '/manifest.webmanifest',
  '/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' }))
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Nunca interceptar llamadas externas (Supabase) ni endpoints API
  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/')
  ) {
    return;
  }

  // 1. Assets estáticos con hash de Next.js (/ _next/static/*) e iconos: Cache-First
  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/icon.svg' ||
    url.pathname === '/apple-touch-icon.png' ||
    url.pathname === '/manifest.webmanifest'
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
    return;
  }

  // 2. Navegación HTML y peticiones RSC: Network-First con fallback offline exacto (o /solo base si lleva query params)
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(async () => {
        const exactMatch = await caches.match(request);
        if (exactMatch) return exactMatch;

        // Si navegó a /solo?difficulty=ultra sin internet, servir el shell estático de /solo
        if (url.pathname === '/solo') {
          const soloShell = await caches.match('/solo');
          if (soloShell) return soloShell;
        }

        const homeFallback = await caches.match('/');
        if (homeFallback) return homeFallback;

        return new Response(
          '<!doctype html><html lang="es"><body style="background:#082419;color:#fef3c7;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center;padding:24px;"><div><h1>Caída Venezolana</h1><p>Esta sección requiere conexión a internet. Puedes volver al inicio para jugar contra los Bots sin conexión.</p><a href="/" style="color:#facc15;font-weight:bold;">Volver al inicio</a></div></body></html>',
          {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          }
        );
      })
  );
});
