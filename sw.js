// Service worker — Lecture page par page
// Hors ligne complet après la première visite : l'app shell et PDF.js
// sont précachés, les fichiers annexes (cmaps, polices, modules
// Markdown/Word chargés paresseusement) sont mis en cache à la
// première utilisation, puis disponibles hors ligne.
// Pour publier une mise à jour : augmenter CACHE_VERSION ci-dessous.

const CACHE_VERSION = 'lppp-v12'; // v1.4.0 nouveaux formats (images, TXT, Markdown, Word)

const PRECACHE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './privacy.html',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon.ico',
  './vendor/pdf.min.mjs',
  './vendor/pdf.worker.min.mjs',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigation : réseau d'abord (pour recevoir les mises à jour),
  // sinon la page en cache (hors ligne).
  if (request.mode === 'navigate') {
    const isPrivacy = url.pathname.endsWith('/privacy.html');
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) =>
              cache.put(isPrivacy ? './privacy.html' : './index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match(isPrivacy ? './privacy.html' : './index.html'))
    );
    return;
  }

  // Assets : cache d'abord, réseau en secours, et mise en cache
  // de ce qui est récupéré (cmaps et polices PDF.js notamment).
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
