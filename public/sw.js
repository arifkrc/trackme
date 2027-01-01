/* MeTracker Ultra-Lightweight Offline Service Worker
 * - Scope-aware (works cleanly at both root "/" and GitHub Pages "/trackme/")
 * - Zero background sync, zero polling, zero wake locks (0% idle CPU/RAM/battery)
 * - Automatically purges old version caches on activate so storage never grows
 */
const CACHE_NAME = 'metracker-pwa-v2';

function getBasePath() {
  try {
    const scopePath = new URL('./', self.registration.scope).pathname;
    return scopePath.endsWith('/') ? scopePath : `${scopePath}/`;
  } catch {
    return '/';
  }
}

self.addEventListener('install', (event) => {
  const base = getBasePath();
  const appShell = [
    base,
    `${base}index.html`,
    `${base}manifest.json`,
    `${base}icon-192.png`,
    `${base}icon-512.png`,
    `${base}apple-touch-icon.png`,
  ];

  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(appShell))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const base = getBasePath();

  // Navigation requests: network-first with instant offline index.html fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(`${base}index.html`, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(`${base}index.html`))
    );
    return;
  }

  // Immutable hashed bundles & static assets: cache-first, populate on miss
  const isStaticAsset =
    url.pathname.startsWith(`${base}_expo/`) ||
    url.pathname.startsWith(`${base}assets/`) ||
    /\.(?:js|css|ttf|woff2?|png|jpe?g|ico|svg|json)$/.test(url.pathname);

  if (isStaticAsset) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        });
      })
    );
  }
});
