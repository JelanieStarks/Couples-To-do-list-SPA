const scope = self.registration.scope;
const prefix = 'couples-shell:' + scope + ':';
const index = new URL('index.html', scope).href;
let cacheName;

async function currentCache() {
  if (cacheName) return cacheName;
  const names = await caches.keys();
  cacheName = names.filter(name => name.startsWith(prefix)).at(-1);
  return cacheName;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const response = await fetch(new URL('offline-shell.json', scope), { cache: 'reload' });
    if (!response.ok) throw new Error('Offline planner files are unavailable.');
    const { version, files } = await response.json();
    const next = prefix + version;
    const cache = await caches.open(next);
    await cache.addAll([index, ...files.map(file => new URL(file, scope).href)]);
    cacheName = next;
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const current = await currentCache();
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== current)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  event.respondWith((async () => {
    const name = await currentCache();
    if (!name) return fetch(request);
    const cache = await caches.open(name);
    if (request.mode === 'navigate') {
      try { return await fetch(request); }
      catch { return (await cache.match(index)) ?? Response.error(); }
    }
    return (await cache.match(request)) ?? fetch(request);
  })());
});
