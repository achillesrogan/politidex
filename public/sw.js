const SHELL = "politidex-shell-v2";
const VIEWED = "politidex-viewed-v2";
const KEEP = new Set([SHELL, VIEWED]);

function isPageNavigation(request) {
  if (request.mode !== "navigate") return false;
  if (request.headers.get("RSC") === "1") return false;
  if (request.headers.get("Next-Router-Prefetch")) return false;
  const accept = request.headers.get("accept") || "";
  if (accept.includes("text/x-component")) return false;
  const url = new URL(request.url);
  if (url.searchParams.has("_rsc")) return false;
  if (url.pathname.startsWith("/api/")) return false;
  return url.pathname === "/people" || url.pathname.startsWith("/p/");
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(["/people", "/fonts/press-start-2p-latin-400-normal.woff2", "/fonts/vt323-latin-400-normal.woff2", "/icons/handheld-192.png"]).catch(() => {})));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => !KEEP.has(key)).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (!isPageNavigation(request)) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok) {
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
