// Offline-Speicher: Die Seite lädt alle Dateien aus offline.json in den Cache "hossingen", dieser Service Worker liefert sie von dort aus.
const V = 'b2e6071e94'; // wird von .werkzeug/offline.py gesetzt, damit neue Versionen ankommen
const C = 'hossingen';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.endsWith('.mp4') || u.pathname === '/offline.json') return;
  const pfad = u.pathname === '/' ? '/index.html' : u.pathname;
  if (r.mode === 'navigate' || pfad === '/index.html') { // Seite selbst: erst Netz (neue Version), sonst gespeicherte
    e.respondWith(Promise.race([fetch(r).then(a => { if (a.ok) { const k = a.clone(); caches.open(C).then(c => c.put('/index.html', k)); } return a; }), new Promise((_, nein) => setTimeout(nein, 4000))])
      .catch(() => caches.match('/index.html').then(a => a || fetch(r))));
    return;
  }
  e.respondWith(caches.open(C).then(c => c.match(pfad).then(a => a || fetch(r).then(n => { if (n.ok && n.status === 200) c.put(pfad, n.clone()); return n; }))));
});
