// Makes the app installable and opens it even with a weak signal.
// Network first, so a new version is picked up as soon as it is published.
const CACHE = 'tienda-v5';
const ARCHIVOS = ['./', 'index.html', 'estilos.css', 'config.js', 'logica.js', 'app.js',
  'manifest.json', 'fonts/nunito-latin.woff2', 'icons/icono-192.png', 'icons/icono-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // API calls go straight out
  e.respondWith(fetch(e.request, { cache: 'no-cache' }) // revalidate so updates show on the next open
    .then((r) => {
      const copia = r.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copia));
      return r;
    })
    .catch(() => caches.match(e.request)));
});
