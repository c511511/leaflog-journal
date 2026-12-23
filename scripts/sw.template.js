// Install the HTML and its exact static dependencies together before going offline.
const CACHE = "leaflog-shell-__BUILD__";
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const home = await fetch("/", { cache: "reload" });
      if (!home.ok) throw Error("Shell unavailable");
      const html = await home.clone().text();
      const assets = [
        ...new Set(
          html.match(
            /\/_next\/static\/[^"'<>\s\\]+?\.(?:js|css)(?:\?[^"'<>\s\\]*)?/g,
          ) || [],
        ),
      ];
      if (!assets.length) throw Error("Missing shell assets");
      await cache.addAll([
        ...assets,
        "/manifest.webmanifest",
        "/icon-192.png",
        "/icon-512.png",
        "/icon-180.png",
      ]);
      await cache.put("/", home);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("leaflog-shell-") && key !== CACHE)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const r = event.request,
    url = new URL(r.url);
  if (
    r.method !== "GET" ||
    url.origin !== location.origin ||
    url.pathname.startsWith("/api/")
  )
    return;
  if (r.mode === "navigate" && url.pathname === "/") {
    event.respondWith(
      caches.open(CACHE).then(async (c) => (await c.match("/")) || fetch(r)),
    );
    return;
  }
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icon-") ||
    url.pathname === "/manifest.webmanifest"
  )
    event.respondWith(
      caches.open(CACHE).then(async (c) => {
        const stored = await c.match(r);
        if (stored) return stored;
        const response = await fetch(r);
        if (response.ok) await c.put(r, response.clone());
        return response;
      }),
    );
});
