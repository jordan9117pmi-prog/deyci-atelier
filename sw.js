// Offline cache: app shell first, network for the rest.
const C = 'atelier-v13';
const SHELL = ['./', 'index.html', 'css/style.css', 'js/app.js', 'js/db.js', 'js/garments.js', 'js/avatar.js', 'js/pattern.js', 'js/workshop.js', 'js/ai.js', 'js/i18n.js', 'js/body.js', 'js/school.js', 'js/measure.js', 'js/glbavatar.js', 'js/humanbody.js', 'avatar/body.bin', 'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.includes('workers.dev')) return;
  e.respondWith(fetch(e.request, u.origin === location.origin ? { cache: 'no-cache' } : {}).then(r => { if (r.ok && (u.origin === location.origin || u.host === 'cdn.jsdelivr.net' || u.host.includes('fonts.g'))) { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); } return r; }).catch(() => caches.match(e.request)));
});
