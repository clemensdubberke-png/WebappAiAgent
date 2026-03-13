// sw.js — Service Worker for Kai PWA

var CACHE_VERSION = 'kai-v1';
var BASE_PATH = self.location.pathname.replace(/sw\.js$/, '');

var STATIC_ASSETS = [
  '',
  'index.html',
  'styles.css',
  'storage.js',
  'ui.js',
  'api.js',
  'proactive.js',
  'app.js',
  'manifest.json',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png'
].map(function(asset) { return BASE_PATH + asset; });

// Install — cache static assets
self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(function(cache) {
      return cache.addAll(STATIC_ASSETS);
    }).then(function() {
      return self.skipWaiting();
    })
  );
});

// Activate — clean old caches
self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(names) {
      return Promise.all(
        names.filter(function(name) {
          return name !== CACHE_VERSION;
        }).map(function(name) {
          return caches.delete(name);
        })
      );
    }).then(function() {
      return self.clients.claim();
    })
  );
});

// Fetch — cache-first for static, network-first for API
self.addEventListener('fetch', function(event) {
  var url = new URL(event.request.url);

  // Never cache API requests
  if (url.hostname === 'api.anthropic.com') {
    return;
  }

  event.respondWith(
    caches.match(event.request).then(function(cached) {
      if (cached) {
        // Return cached, but update in background
        var fetchPromise = fetch(event.request).then(function(response) {
          if (response && response.ok) {
            var clone = response.clone();
            caches.open(CACHE_VERSION).then(function(cache) {
              cache.put(event.request, clone);
            });
          }
          return response;
        }).catch(function() {});
        return cached;
      }

      return fetch(event.request).then(function(response) {
        if (response && response.ok && url.origin === self.location.origin) {
          var clone = response.clone();
          caches.open(CACHE_VERSION).then(function(cache) {
            cache.put(event.request, clone);
          });
        }
        return response;
      });
    })
  );
});

// Notification click — focus or open app
self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(clientList) {
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        if (client.url.indexOf(BASE_PATH) !== -1 && 'focus' in client) {
          return client.focus();
        }
      }
      return self.clients.openWindow(BASE_PATH);
    })
  );
});
