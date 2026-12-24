// Pages come from the network first so updates arrive at once; hashed assets and audio come from the cache.
const C = 'pocketdivers-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin || r.headers.has('range')) return;
  const hashed = u.pathname.includes('/assets/'); const keep = res => { if (res.ok && res.status === 200) { const c = res.clone(); caches.open(C).then(s => s.put(r, c)); } return res; };
  e.respondWith(hashed ? caches.match(r).then(h => h || fetch(r).then(keep)) : fetch(r).then(keep).catch(() => caches.match(r, { ignoreSearch: true }).then(h => h || Response.error())));
});
