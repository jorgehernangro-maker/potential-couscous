// Mis Finanzas — service worker: la app funciona sin conexión.
// Al publicar una versión nueva, sube el número de VERSION y escribe en NEWS qué trae, en 2-4 líneas sencillas:
// es lo que enseña el aviso «Hay una versión nueva» a quien tenga la anterior.
const VERSION = 'mf-v1.17.1';
const NEWS = [
  'Cuentas para dos, con lo común y lo personal separados.',
  'Plan con casillas: al marcar algo, se apunta solo.',
  'Ocultar los saldos y deshacer lo último.',
];
const FILES = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './favicon.png',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' obliga a descargar los archivos del servidor y no reutilizar copias viejas del navegador
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      // sin skipWaiting: espera a que se pulse «Actualizar», o a que se cierre la app del todo
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
  if (event.data === 'news' && event.ports[0]) event.ports[0].postMessage(NEWS);
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => req.mode === 'navigate' ? caches.match('./index.html') : undefined);
    })
  );
});
