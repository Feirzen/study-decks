/* Study Decks service worker: lets the app open and work offline after one online visit.
   - Pages, scripts, styles and set files: network first (waits ~3s), so updates always show
     when you are online; the saved copy is used when the network is slow or gone.
   - Audio and images: saved copy first (they rarely change and are big).
   - Cross-origin calls (party relay, websockets) /_fh/ (settings kit) and /api/ (accounts) are never touched.
   Bump SW_VERSION when this file's logic changes. */
const SW_VERSION = "15";
const CACHE = "study-decks-v" + SW_VERSION;
const NET_TIMEOUT = 3000;

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    const MAN = /^[a-z0-9-]+-public\./i.test(self.location.hostname) ? "public-sets/manifest.json" : "sets/manifest.json";
    const urls = new Set(["./", "index.html", "play.html", "manifest.json", "favicon.png", MAN]);
    // pull in every script/style the pages use, and every deck file, so the first visit works offline too
    for (const page of ["index.html", "play.html"]) {
      try {
        const html = await (await fetch(page, { cache: "no-cache" })).text();
        html.replace(/(?:src|href)="([^"]+)"/g, (m, u) => { if (!/^(?:[a-z]+:)?\/\//i.test(u) && !u.startsWith("/") && !u.startsWith("data:")) urls.add(u); });
      } catch (err) { /* page unreachable: skip, the fetch handler will cache it later */ }
    }
    try {
      const man = await (await fetch(MAN, { cache: "no-cache" })).json();
      (man.classes || []).forEach(k => (k.sets || []).forEach(s => s.file && urls.add(s.file)));
    } catch (err) { /* ignore */ }
    await Promise.all([...urls].map(u => c.add(new Request(u, { cache: "reload" })).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("study-decks-") && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

const isMedia = u => /\.(?:mp3|m4a|ogg|wav|aac|png|jpe?g|gif|webp|svg|ico|woff2?)$/i.test(u.pathname) || /\/(?:audio|img)\//.test(u.pathname);

// a response that followed a redirect can't answer a page load; rebuild it plain
const plain = r => r.redirected ? new Response(r.body, { status: r.status, statusText: r.statusText, headers: r.headers }) : r;

async function networkFirst(req) {
  const c = await caches.open(CACHE);
  const net = fetch(req).then(res => {
    if (res && res.ok) c.put(req, res.clone());
    return res;
  });
  let res;
  try {
    res = await Promise.race([net, new Promise((_, no) => setTimeout(() => no(new Error("slow")), NET_TIMEOUT))]);
  } catch (err) {
    const hit = (await c.match(req)) || (await c.match(req, { ignoreSearch: true }));
    if (hit) { net.catch(() => {}); return plain(hit); }          // slow or offline: saved copy (net keeps going and refreshes it)
    if (req.mode === "navigate") { const home = await c.match("index.html"); if (home) return plain(home); }
    return net;                                                    // nothing saved: wait for the network and let it fail honestly
  }
  return plain(res);
}

async function cacheFirst(req, evt) {
  const c = await caches.open(CACHE);
  const range = req.headers.get("range");
  let hit = await c.match(req.url);
  if (hit) {
    if (!range) return hit;
    const buf = await hit.arrayBuffer(), m = /bytes=(\d*)-(\d*)/.exec(range);
    const start = m && m[1] ? +m[1] : 0, end = m && m[2] ? Math.min(+m[2], buf.byteLength - 1) : buf.byteLength - 1;
    return new Response(buf.slice(start, end + 1), { status: 206, headers: {
      "Content-Type": hit.headers.get("Content-Type") || "audio/mpeg", "Content-Length": String(end - start + 1),
      "Content-Range": `bytes ${start}-${end}/${buf.byteLength}`, "Accept-Ranges": "bytes" } });
  }
  if (range) {                                                     // players ask for pieces; save the whole file quietly for next time
    evt.waitUntil(fetch(req.url).then(r => { if (r.ok && r.status === 200) return c.put(req.url, r); }).catch(() => {}));
    return fetch(req);
  }
  const res = await fetch(req);
  if (res.ok && res.status === 200) c.put(req.url, res.clone());
  return res;
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin || !/^https?:$/.test(u.protocol)) return;   // relay, workers, CDNs: hands off
  if (u.pathname.startsWith("/_fh/") || u.pathname.startsWith("/api/") || u.pathname.endsWith("/sw.js")) return;
  if (isMedia(u)) e.respondWith(cacheFirst(req, e));
  else e.respondWith(networkFirst(req));
});
