const CACHE_NAME = 'sklad-pro-pwa-v10-10-safe-v2';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg'
];

self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      return cache.addAll(ASSETS);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.filter(function(k) { return k !== CACHE_NAME; }).map(function(k) { return caches.delete(k); })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', function(event) {
  if (event.request.method !== 'GET') return;
  if (event.request.url.indexOf(self.location.origin) !== 0) return;

  // Stale-while-revalidate: serves offline cache immediately, updates cache in background when online
  event.respondWith(
    caches.match(event.request).then(function(cachedResp) {
      var fetchPromise = fetch(event.request).then(function(networkResp) {
        if (networkResp && networkResp.status === 200) {
          var clone = networkResp.clone();
          caches.open(CACHE_NAME).then(function(cache) {
            cache.put(event.request, clone);
          });
        }
        return networkResp;
      }).catch(function() {
        return cachedResp || caches.match('./index.html');
      });
      return cachedResp || fetchPromise;
    })
  );
});
