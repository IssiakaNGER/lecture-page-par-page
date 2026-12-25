// Service worker — Lecture page par page
// Hors ligne complet après la première visite : l'app shell, PDF.js
// et les modules de formats sont précachés. Les fichiers annexes
// (cmaps, polices) vivent dans un cache runtime persistant qui
// survit aux mises à jour. Seuls les caches préfixés « lppp- »
// sont purgés : l'origine est partagée avec d'autres projets.
// Pour publier une mise à jour : augmenter CACHE_VERSION ci-dessous.

const CACHE_VERSION = 'lppp-v29'; // v1.7.0 interface en anglais (choix Français / English)
const RUNTIME_CACHE = 'lppp-runtime-v1';

const PRECACHE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './privacy.html',
  './privacy-en.html',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon.ico',
  './vendor/pdf.min.mjs',
  './vendor/pdf.worker.min.mjs',
  './vendor/formats/marked.mjs',
  './vendor/formats/dompurify.mjs',
  './vendor/formats/mammoth.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => Promise.allSettled(
        PRECACHE.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('lppp-')
            && key !== CACHE_VERSION && key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key))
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
  // sinon la page en cache (hors ligne ou erreur serveur).
  if (request.mode === 'navigate') {
    const isPrivacyEn = url.pathname.endsWith('/privacy-en.html');
    const isPrivacy = url.pathname.endsWith('/privacy.html');
    const fallback = isPrivacyEn ? './privacy-en.html'
      : isPrivacy ? './privacy.html' : './index.html';
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE_VERSION)
              .then((cache) => cache.put(fallback, copy))
              .catch(() => {}));
            return response;
          }
          return caches.match(fallback).then((cached) => cached || response);
        })
        .catch(() => caches.match(fallback))
    );
    return;
  }

  // Assets : cache d'abord (versionné ou runtime), réseau en
  // secours, mise en cache runtime de ce qui est récupéré
  // (cmaps et polices PDF.js notamment).
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && response.status !== 206) {
          const copy = response.clone();
          event.waitUntil(caches.open(RUNTIME_CACHE)
            .then((cache) => cache.put(request, copy))
            .catch(() => {}));
        }
        return response;
      });
    })
  );
});
