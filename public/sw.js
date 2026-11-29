const SHELL = "politidex-shell-v1";
const VIEWED = "politidex-viewed-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(["/people", "/fonts/press-start-2p-latin-400-normal.woff2", "/fonts/vt323-latin-400-normal.woff2", "/icons/handheld-192.png"]).catch(() => {})));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok && (url.pathname === "/people" || url.pathname.startsWith("/p/") || url.pathname.startsWith("/fonts/") || url.pathname.startsWith("/icons/"))) {
        const cache = await caches.open(url.pathname.startsWith("/p/") ? VIEWED : SHELL);
        cache.put(request, response.clone());
      }
      return response;
    } catch {
      const cached = await caches.match(request);
      if (cached) return cached;
      throw new Error("offline");
    }
  })());
});
