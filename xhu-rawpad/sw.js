// Hämtar alltid senaste versionen. Den sparade kopian används bara utan nät.
const PREFIX = 'xhu-rawpad-';
const CACHE = PREFIX + 'pwa-1';
const ASSETS = ["./", "index.html", "styles.css", "app.js", "logo.png", "pwa.js", "manifest.webmanifest", "icons/icon-192.png"];

self.addEventListener('install', event => { event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS))); self.skipWaiting(); });
// Andra XHU-appar delar samma adress, så bara de egna gamla kopiorna tas bort.
const mine = key => key.startsWith(PREFIX) || /^rawpad-v/.test(key);
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => mine(key) && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

const OWN = new Set(ASSETS.map(file => new URL(file, self.registration.scope).pathname));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin || !OWN.has(url.pathname)) return;
  event.respondWith(fetch(event.request).then(response => {
    if (response.ok) { const copy = response.clone(); event.waitUntil(caches.open(CACHE).then(cache => cache.put(url.pathname, copy))); }
    return response;
  }).catch(() => caches.match(url.pathname).then(saved => saved || Response.error())));
});
