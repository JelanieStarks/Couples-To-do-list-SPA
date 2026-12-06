/* global importScripts */
importScripts('./offline-shell.js');

const scope = self.registration.scope;
const { version, files } = self.couplesShell;
const prefix = 'couples-shell:' + scope + ':';
const cacheName = prefix + version;
const index = new URL('index.html', scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([index, ...files.map(file => new URL(file, scope).href)]);
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    if (request.mode === 'navigate') {
      try {
        const response = await fetch(request);
        if (response.status < 500) return response;
        return (await cache.match(index)) ?? response;
      } catch {
        return (await cache.match(index)) ?? Response.error();
      }
    }
    return (await cache.match(request)) ?? fetch(request);
  })());
});
