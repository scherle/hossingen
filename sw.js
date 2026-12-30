// Offline-Speicher: Die Seite lädt alle Dateien aus offline.json in den Cache "hossingen", dieser Service Worker liefert sie von dort aus.
const V = 'bc78ff3305'; // wird von .werkzeug/offline.py gesetzt, damit neue Versionen ankommen
const C = 'hossingen';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method === 'GET' && u.origin === location.origin && u.pathname === '/api/profilbild' && u.searchParams.get('v')) { // Profilbilder: versioniert, also dauerhaft speichern (offline sichtbar)
    e.respondWith(caches.open('hossingen-pb').then(c => c.match(r).then(a => a || fetch(r).then(n => { if (n.ok) c.put(r, n.clone()); return n; })))); return; }
  if (r.method === 'GET' && u.origin === location.origin && u.pathname === '/api/stimme/ton' && u.searchParams.get('f')) { // 🎙️ freigegebene Aufnahmen: dauerhaft speichern (offline hörbar), Range für Safari aus dem Cache
    const rg = /^bytes=(\d*)-(\d*)$/.exec(r.headers.get('range') || ''), k = u.pathname + u.search;
    e.respondWith(caches.open('hossingen-stimme').then(c => c.match(k).then(a => a || fetch(k).then(n => { if (n.ok && n.status === 200) c.put(k, n.clone()); return n; }))).then(async a => {
      if (!rg || !a.ok || a.status !== 200) return a;
      const b = await a.arrayBuffer(), n = b.byteLength, von = rg[1] === '' ? Math.max(0, n - +(rg[2] || 0)) : +rg[1], bis = rg[1] !== '' && rg[2] !== '' ? Math.min(+rg[2], n - 1) : n - 1;
      return new Response(b.slice(von, bis + 1), {status: 206, headers: {'content-type': a.headers.get('content-type') || 'audio/wav', 'content-range': `bytes ${von}-${bis}/${n}`, 'accept-ranges': 'bytes'}}); })); return; }
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.endsWith('.mp4') || u.pathname === '/offline.json') return;
  const pfad = u.pathname === '/' ? '/index.html' : u.pathname;
  if (u.searchParams.has('frisch')) { e.respondWith(fetch(r)); return; } // Nachladen fürs Offline-Spielen: immer vom Netz, nie aus dem alten Speicher
  if (r.mode === 'navigate' && pfad !== '/index.html') return; // andere Seiten (z. B. /admin) nie als Spielseite speichern
  if (pfad === '/index.html') { // Seite selbst: erst Netz (neue Version), sonst gespeicherte
    e.respondWith(Promise.race([fetch(r).then(a => { if (a.ok) { const k = a.clone(); caches.open(C).then(c => c.put('/index.html', k)); } return a; }), new Promise((_, nein) => setTimeout(nein, 4000))])
      .catch(() => caches.match('/index.html').then(a => a || fetch(r))));
    return;
  }
  e.respondWith(caches.open(C).then(c => c.match(pfad).then(a => a || fetch(r).then(n => { if (n.ok && n.status === 200) c.put(pfad, n.clone()); return n; }))));
});
// Push-Nachrichten (im Duell geschlagen, vom 1. Platz verdrängt)
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = {text: e.data && e.data.text()}; }
  e.waitUntil(self.registration.showNotification(d.titel || 'Es war einmal in Hossingen', {body: d.text || '', icon: '/icon-192.png', badge: '/favicon-32.png', tag: d.tag, renotify: !!d.tag, data: {url: d.url || '/'}}));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = new URL((e.notification.data && e.notification.data.url) || '/', location.origin).href;
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(l => { const w = l.find(c => c.url.startsWith(location.origin)); if (w) { w.postMessage({url}); return w.focus(); } return self.clients.openWindow(url); }));
});
