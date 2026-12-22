// Wazza service worker:
//  * shows push notifications and opens the right page when one is tapped;
//  * keeps the first few feed clips (small quick-start copies) and their preview images on the
//    phone, so the next launch starts playing right away instead of downloading again.
// Pages themselves are never cached (the app always loads fresh).

const MEDIA = "wz-media-v1";
const MAX_ITEMS = 16;            // a few clips plus their preview images
const MAX_BYTES = 15 * 1024 * 1024;

// Signed links change their token but not their path, so files are stored by path.
const keyFor = (url) => { const u = new URL(url); return u.origin + u.pathname; };
const isClipMedia = (url) => { try { return new URL(url).pathname.includes("/storage/v1/object/sign/clips/"); } catch { return false; } };

async function remember(url) {
  if (APPLE || !isClipMedia(url)) return;
  const cache = await caches.open(MEDIA);
  if (await cache.match(keyFor(url))) return;
  const res = await fetch(url, { credentials: "omit" });
  if (!res.ok || res.status !== 200) return;
  const len = Number(res.headers.get("content-length") || 0);
  if (len > MAX_BYTES) return;
  const blob = await res.blob();
  if (blob.size > MAX_BYTES) return;
  saved.add(keyFor(url));
  await cache.put(keyFor(url), new Response(blob, { headers: { "content-type": res.headers.get("content-type") || "application/octet-stream", "x-saved-at": String(Date.now()) } }));
  // Oldest out first.
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_ITEMS))) { saved.delete(k.url); await cache.delete(k); }
}

// Videos are read in pieces ("Range" requests), so answer with the piece asked for.
async function fromCache(request) {
  const cache = await caches.open(MEDIA);
  const hit = await cache.match(keyFor(request.url));
  if (!hit) return null;
  const range = request.headers.get("range");
  if (!range) return hit;
  const blob = await hit.blob();
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  const start = m && m[1] ? Number(m[1]) : 0;
  const end = m && m[2] ? Math.min(Number(m[2]), blob.size - 1) : blob.size - 1;
  if (start >= blob.size) return new Response(null, { status: 416, headers: { "content-range": `bytes */${blob.size}` } });
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      "content-type": hit.headers.get("content-type") || "video/mp4",
      "content-range": `bytes ${start}-${end}/${blob.size}`,
      "content-length": String(end - start + 1),
      "accept-ranges": "bytes",
    },
  });
}

// Safari (every browser on iPhone and iPad) can fail to play video that passes through a service
// worker, so on Apple devices the worker never touches clip downloads at all.
const APPLE = /iPhone|iPad|iPod|Macintosh/.test(self.navigator.userAgent) && !/Chrome|Chromium|Edg|Firefox|Android/.test(self.navigator.userAgent)
  || /iPhone|iPad|iPod/.test(self.navigator.userAgent);

// Only clips already saved on this device are answered here; everything else goes straight to the
// network untouched (the worker doesn't even look at it).
const saved = new Set();
caches.open(MEDIA).then((c) => c.keys()).then((ks) => ks.forEach((k) => saved.add(k.url))).catch(() => {});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (APPLE || req.method !== "GET" || !isClipMedia(req.url) || !saved.has(keyFor(req.url))) return;
  event.respondWith(fromCache(req).then((r) => r || fetch(req)).catch(() => fetch(req)));
});

self.addEventListener("message", (event) => {
  const d = event.data || {};
  if (d.type === "remember-media" && Array.isArray(d.urls)) {
    event.waitUntil((async () => { for (const u of d.urls.slice(0, 8)) { try { await remember(u); } catch { /* skip */ } } })());
  }
});

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  if (/iPhone|iPad|iPod/.test(self.navigator.userAgent)) await caches.delete("wz-media-v1");
  await self.clients.claim();
})()));

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: "Wazza", body: event.data ? event.data.text() : "" }; }
  const title = data.title || "Wazza";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/activity" },
      tag: data.url || undefined, // a newer alert about the same thing replaces the older one
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/activity", self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin === self.location.origin) {
        await w.focus();
        if ("navigate" in w) return w.navigate(url);
        return;
      }
    }
    return self.clients.openWindow(url);
  })());
});
