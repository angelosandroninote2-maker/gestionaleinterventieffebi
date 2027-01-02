/* Service worker: l'app si apre anche con poco campo. Non intercetta mai i dati (Firestore/Auth). */
const VERSION = 'v86';
const SHELL = 'shell-' + VERSION, SDK = 'sdk-' + VERSION;
const SHELL_FILES = ['./', 'index.html', 'css/base.css', 'css/grafica.css',
  'js/base.js', 'js/interventi.js', 'js/clienti-fatture.js', 'js/ordine-bft.js', 'js/magazzino.js', 'js/notifiche.js',
  'js/eventi.js', 'js/firebase.js', 'js/laboratorio.js', 'js/impianti.js', 'js/codici.js', 'js/chiusura.js', 'js/furgone.js', 'js/controllo.js', 'js/avvio.js',
  'fonts/ibm-plex-sans.woff2', 'fonts/ibm-plex-mono-500.woff2', 'fonts/ibm-plex-mono-600.woff2',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon-48.png', 'babbo-natale.webp', 'babbo-natale-birra.webp'];
self.addEventListener('install', e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== SHELL && k !== SDK).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  // librerie Firebase: cache dopo il primo uso (il file è versionato nell'URL)
  if (u.hostname === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/')) {
    e.respondWith(caches.open(SDK).then(async c => { const hit = await c.match(r); if (hit) return hit; const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res; })); return; }
  if (u.origin !== location.origin) return;           // dati e login: sempre in rete, mai in cache
  // pagina: prima la rete (versione aggiornata), se manca il campo l'ultima copia salvata
  e.respondWith(fetch(r, {cache: 'no-cache'}).then(res => { if (res.ok) caches.open(SHELL).then(c => c.put(r, res.clone())); return res; })
    .catch(() => caches.match(r).then(h => h || caches.match('index.html'))));
});

// notifica spedita dall'orologio di GitHub (Firebase Cloud Messaging, messaggio solo "data"): la mostriamo noi
self.addEventListener('push', e => {
  let p = {}; try { p = e.data ? e.data.json() : {}; } catch(x) { p = {data: {body: e.data ? e.data.text() : ''}}; }
  const d = Object.assign({}, p.notification || {}, p.data || {});
  const giorno = /^\d{4}-\d{2}-\d{2}$/.test(d.giorno || '') ? d.giorno : '';
  const apri = d.apri === 'rimanda' ? 'rimanda' : '';
  const url = self.registration.scope + (giorno ? '?giorno=' + giorno : apri ? '?apri=' + apri : '');
  e.waitUntil(self.registration.showNotification(d.title || 'Effebi Gestionale', {body: d.body || '', tag: d.tag || 'effebi', renotify: true,
    icon: 'icon-192.png', badge: 'icon-192.png', data: {url, giorno, apri}}));
});

// tocco su una notifica: porta in primo piano l'app (o la apre); con un giorno apre Assegna su quel giorno
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const d = e.notification.data || {}, url = d.url || self.registration.scope;
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(list => {
    for (const c of list) { if (c.url.startsWith(self.registration.scope) && 'focus' in c) {
      if (d.giorno) c.postMessage({tipo: 'apri-giorno', giorno: d.giorno});
      if (d.apri === 'rimanda') c.postMessage({tipo: 'apri-rimanda'});
      return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
