// Hors ligne : l'app et les leçons sont prises en ligne si possible, sinon dans le téléphone. Les voix sont gardées dès la première écoute.
const SHELL = 'aisance-shell', AUDIO = 'aisance-audio';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'fonts/cabin.woff2', 'fonts/cabin-ext.woff2', 'data/content.json', 'data/audio.json', 'icons/icon-192.png', 'icons/icon-180.png', ...['app', 'ui', 'store', 'media', 'engine', 'exercises', 'flows', 'talk', 'prep', 'listen', 'screens'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => { await self.clients.claim(); await tidy(); })()));
/** Enlève du cache les paquets de voix qui n'existent plus dans la version actuelle. */
async function tidy() {
  const r = await caches.match('data/audio.json', { ignoreSearch: true }); if (!r) return; const A = await r.json(), keep = new Set([...Object.values(A.w).flat().map(p => p.f), ...A.sf, ...Object.values(A.f || {}).flat().map(p => p.f), A.x?.f]);
  const c = await caches.open(AUDIO); for (const q of await c.keys()) if (!keep.has(q.url.split('/').pop())) await c.delete(q);
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.includes('/audio/')) return e.respondWith((async () => {
    const c = await caches.open(AUDIO), hit = await c.match(u.pathname); if (hit) return hit; if (e.request.headers.get('range')) return fetch(e.request); const r = await fetch(u.pathname); if (r.status === 200) await c.put(u.pathname, r.clone()); return r;
  })());
  e.respondWith((async () => {
    const c = await caches.open(SHELL), old = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request, { cache: 'no-cache' }).then(async r => { if (r.ok) { await c.put(e.request, r.clone()); if (u.pathname.endsWith('/audio.json')) tidy(); } return r; });
    if (!old) return net; return Promise.race([net.catch(() => old), new Promise(r => setTimeout(r, 3500, old))]).then(r => r.ok ? r.clone() : old);
  })());
});
