// Cupinator app helper (hosted site only). Lets Android install the site as an app and open it without a
// connection. Pages and files always come fresh from the site when online; the saved copy is only used offline.
// The locked data files (on raw.githubusercontent.com) are never stored here.
const CACHE = "cup-f85db0659e";
self.addEventListener("install", e => { self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;          // data and fonts: straight to the network
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match("flow.html"))));
});
