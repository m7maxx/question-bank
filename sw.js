/* بنك الأسئلة — service worker
   App shell + whole question bank are one HTML file, so precaching the shell
   makes the app fully offline. Updates: a new sw.js activates immediately
   (skipWaiting + clients.claim); index.html is refreshed in the background on
   every navigation, so the next open shows a changed build. */
var BUILD = '2026-12-09.1';
var CACHE = 'question-bank-' + BUILD;
var SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './icon-180.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil((async function () {
    var cache = await caches.open(CACHE);
    await Promise.all(SHELL.map(async function (url) {
      try {
        var res = await fetch(new Request(url, { cache: 'reload' }));
        if (res && res.ok) await cache.put(url, res);
      } catch (e) { /* a missing optional asset must not break install */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    var keys = await caches.keys();
    await Promise.all(keys.map(function (k) {
      return k === CACHE ? Promise.resolve() : caches.delete(k);
    }));
    await self.clients.claim();
  })());
});

self.addEventListener('message', function (event) {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

async function shellResponse(event, request) {
  var cache = await caches.open(CACHE);
  var cached = await cache.match('./index.html');
  var network = fetch(request).then(function (res) {
    if (res && res.ok) cache.put('./index.html', res.clone()).catch(function () {});
    return res;
  }).catch(function () { return null; });
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  var fresh = await network;
  return fresh || (await cache.match('./')) || Response.error();
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith(shellResponse(event, req));
    return;
  }
  event.respondWith((async function () {
    var cache = await caches.open(CACHE);
    var hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      var res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone()).catch(function () {});
      return res;
    } catch (e) {
      var fallback = await cache.match('./index.html');
      return fallback || Response.error();
    }
  })());
});
