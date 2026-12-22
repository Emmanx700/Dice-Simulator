// Network first (so updates show up), saved copy when offline.
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/socket.io")) return;
  e.respondWith(caches.open("dice-v1").then(cache => fetch(e.request)
    .then(r => { if (r.ok) cache.put(e.request, r.clone()); return r; })
    .catch(() => cache.match(e.request).then(r => r || Response.error()))));
});
