const CACHE_NAME = "tahaddi-static-v3";
const PRECACHE_URLS = ["/", "/about", "/faq", "/privacy", "/terms", "/contact", "/icons/icon-512.jpg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
      .catch(() => undefined)
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/sessions") || url.pathname.startsWith("/api/admin") || url.pathname.startsWith("/api/reports")) {
    return;
  }

  // Network-first for HTML navigations so users get updates promptly
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(request, clone)).catch(() => undefined);
          return res;
        })
        .catch(() => caches.match(request).then((m) => m || caches.match("/")))
    );
    return;
  }

  // Network-first for question packs so edits reach users immediately;
  // the cache is only a fallback when the network fails.
  if (url.pathname.startsWith("/api/packs/")) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, clone)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => caches.match(request).then((m) => m || Response.error()))
    );
    return;
  }

  // Cache-first for static assets
  if (url.pathname.startsWith("/icons/") || url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((res) => {
            if (res.ok) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(request, clone)).catch(() => undefined);
            }
            return res;
          })
      )
    );
  }
});
