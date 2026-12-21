'use strict';
/* オフラインキャッシュ（相対パス、サブパス配信対応） */
const CACHE = 'poker-pwa-v82';
const ASSETS = [
  './',
  'index.html',
  'style.css?v=82',
  'core.js?v=82',
  'app.js?v=82',
  'manifest.json',
  'assets.js?v=82',
];
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  // ネットワーク優先（更新をすぐ反映）、オフライン時はキャッシュ
  event.respondWith(
    fetch(event.request).then(res => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(cache => cache.put(event.request, copy));
      }
      return res;
    }).catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
