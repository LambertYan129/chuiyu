// Cache a complete public shell. Never intercept Supabase or store user pictures.
const base = self.registration.scope,
  version = "a0b7df64b5f2",
  prefix = "chuiyu:" + base + ":",
  cacheName = prefix + version;
const files = ["config.js","supabase.js","591.supabase.js","fonts.css","reader.css","glass.css","reader.js","data.js","details.js","comments.js","submission.js","dashboard.js","boot.js","wide.webp","tall.webp"].map(
  (f) =>
    new URL(f + (f.endsWith(".webp") || f.startsWith("591.") ? "" : "?v=" + version), base).href,
);
self.addEventListener("install", (e) =>
  e.waitUntil(
    (async () => {
      const store = await caches.open(cacheName);
      await store.addAll([base, ...files].map((url) => new Request(url, {
        cache: url.includes("?v=") ? "force-cache" : "reload"
      })));
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key === "chuiyu-shell-v1:" + base || (key.startsWith(prefix) && key !== cacheName))
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  // Store only the font subsets that this browser actually needs.
  if (e.request.destination === "font" && url.href.startsWith(base + "fonts/") &&
      url.pathname.endsWith(".woff2")) {
    e.respondWith((async () => {
      const store = await caches.open(cacheName);
      const cached = await store.match(e.request);
      if (cached) return cached;
      const res = await fetch(e.request);
      if (res.ok && !res.redirected && !res.headers.get("content-type")?.includes("html"))
        await store.put(e.request, res.clone()).catch(() => {});
      return res;
    })());
    return;
  }
  if (files.includes(url.href)) {
    e.respondWith(
      caches
        .open(cacheName)
        .then(async (store) => (await store.match(e.request)) || fetch(e.request)),
    );
    return;
  }
  if (url.href !== base && url.href !== new URL("index.html", base).href) return;
  e.respondWith(
    (async () => {
      const ctl = new AbortController(),
        timer = setTimeout(() => ctl.abort(), 3500);
      try {
        const res = await fetch(e.request, { signal: ctl.signal });
        if (res.ok) return res;
        return (await caches.match(base, { cacheName })) || res;
      } catch (err) {
        return (await caches.match(base, { cacheName })) || Response.error();
      } finally {
        clearTimeout(timer);
      }
    })(),
  );
});
