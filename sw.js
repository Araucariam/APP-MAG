/**
 * sw.js — Service Worker APP-MAG
 *
 * Stratégie :
 * - Installation : cache des assets statiques (Cache First)
 * - Runtime :
 *   · Fonts Google → StaleWhileRevalidate
 *   · Assets app   → CacheFirst
 *   · Autres       → NetworkFirst avec fallback
 *
 * Pas de dépendance Workbox pour garder le fichier léger
 * et compréhensible sans toolchain.
 */

const CACHE_VERSION = 'v1.2';
const CACHE_STATIC  = `appmag-static-${CACHE_VERSION}`;
const CACHE_RUNTIME = `appmag-runtime-${CACHE_VERSION}`;

/** Assets mis en cache à l'installation */
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/base.css',
  './css/layout.css',
  './css/components.css',
  './js/app.js',
  './js/storage.js',
  './js/store.js',
  './js/items.js',
  './js/categories.js',
  './js/filters.js',
  './js/ui.js',
  './js/router.js',
  './js/pwa.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

// ── Installation ──────────────────────────────────────────
self.addEventListener('install', event => {
  console.info(`[SW] Installation ${CACHE_VERSION}`);
  event.waitUntil(
    caches.open(CACHE_STATIC).then(cache => {
      return cache.addAll(STATIC_ASSETS).catch(err => {
        // Ne pas bloquer l'installation si un asset manque
        console.warn('[SW] Certains assets n\'ont pas pu être mis en cache :', err);
      });
    }).then(() => self.skipWaiting())
  );
});

// ── Activation — nettoyage des anciens caches ─────────────
self.addEventListener('activate', event => {
  console.info(`[SW] Activation ${CACHE_VERSION}`);
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k.startsWith('appmag-') && k !== CACHE_STATIC && k !== CACHE_RUNTIME)
          .map(k => {
            console.info(`[SW] Suppression ancien cache : ${k}`);
            return caches.delete(k);
          })
      )
    ).then(() => self.clients.claim())
  );
});

// ── Fetch ─────────────────────────────────────────────────
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Ignorer les requêtes non-GET et les extensions Chrome
  if (request.method !== 'GET') return;
  if (url.protocol === 'chrome-extension:') return;

  // Fonts Google → StaleWhileRevalidate
  if (url.hostname.includes('fonts.googleapis.com') ||
      url.hostname.includes('fonts.gstatic.com')) {
    event.respondWith(staleWhileRevalidate(request, CACHE_RUNTIME));
    return;
  }

  // Assets statiques → CacheFirst
  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(request, CACHE_STATIC));
    return;
  }

  // Autres → NetworkFirst avec fallback
  event.respondWith(networkFirst(request, CACHE_RUNTIME));
});

// ═══════════════════════════════════════════════════════════
// STRATÉGIES DE CACHE
// ═══════════════════════════════════════════════════════════

/** Cache First : réseau seulement si absent du cache */
async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    return new Response('Ressource non disponible hors ligne', {
      status: 503,
      statusText: 'Service Unavailable',
    });
  }
}

/** Network First : réseau prioritaire, cache en fallback */
async function networkFirst(request, cacheName) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    return cached || caches.match('./index.html'); // SPA fallback
  }
}

/** Stale While Revalidate : cache immédiat + mise à jour en fond */
async function staleWhileRevalidate(request, cacheName) {
  const cached = await caches.match(request);

  const fetchPromise = fetch(request).then(async response => {
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  }).catch(() => null);

  return cached || await fetchPromise;
}

/** Vérifier si un asset est dans la liste statique */
function isStaticAsset(url) {
  return STATIC_ASSETS.some(asset => {
    try {
      return new URL(asset, self.location.href).pathname === url.pathname;
    } catch {
      return false;
    }
  });
}

// ── Message : skip waiting forcé depuis l'app ─────────────
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});