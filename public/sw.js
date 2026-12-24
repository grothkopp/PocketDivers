// Pages come from the network first so updates arrive at once. Hashed assets and versioned audio come from the cache.
const C = 'pocketdivers-2';
const stem = u => u.pathname.replace(/-[\w-]{8}(?=\.\w+$)/, '');
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('pocketdivers-') && n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
/** store a response and drop older versions of the same file */
const put = async (r, res) => { const c = await caches.open(C), u = new URL(r.url); await c.put(r, res); if (r.mode === 'navigate') return; for (const k of await c.keys()) { const v = new URL(k.url); if (k.url !== r.url && stem(v) === stem(u)) await c.delete(k); } };
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin || r.headers.has('range')) return;
  const fixed = u.pathname.includes('/assets/') || (u.pathname.includes('/audio/') && u.search);
  const net = () => fetch(r).then(res => { if (res.ok && res.status === 200) e.waitUntil(put(r, res.clone()).catch(() => {})); return res; });
  e.respondWith(fixed ? caches.match(r).then(h => h || net()) : net().catch(() => caches.match(r, { ignoreSearch: true }).then(h => h || Response.error())));
});
