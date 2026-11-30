const CACHE_NAME = 'demandas-iep-v5';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './solicitar.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/firebase-config.js',
  './js/db.js',
  './js/pwa.js',
  './js/ui.js',
  './js/export.js',
  './js/app.js',
  './js/solicitar.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

const BYPASS_HOSTS = [
  'firestore.googleapis.com',
  'firebaseio.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (BYPASS_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith('.' + host))) {
    return;
  }

  if (request.mode === 'navigate') {
    const fallbackUrl = url.pathname.endsWith('/solicitar.html')
      ? './solicitar.html'
      : './index.html';
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(fallbackUrl, copy));
          }
          return response;
        })
        .catch(() => caches.match(fallbackUrl))
    );
    return;
  }

  if (url.origin === self.location.origin) {
    const ehCodigoOuDados = /\.(?:js|css|html|webmanifest)$/i.test(url.pathname);
    if (ehCodigoOuDados) {
      event.respondWith(
        fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => caches.match(request))
      );
      return;
    }

    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
  }
});
