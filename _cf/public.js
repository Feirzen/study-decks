/* Cloudflare server code for the PUBLIC copy of this app (<app>-public.wills-steven02.workers.dev).
   Built from the same repo as the private app, with wrangler.public.jsonc.

   - Serves the app's files, except anything listed in BLOCK (private data files).
   - The settings gear: /_fh/kit.js comes from the public Flag Hub repo. The kit sees the
     "-public" address and shows Look only, never flags.
   - Nothing else under /_fh/ works here, so strangers can never reach the Flag Hub. */

const KIT = "https://raw.githubusercontent.com/Feirzen/flag-hub/main/kit/kit.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = decodeURIComponent(url.pathname);
    if (path === "/_fh/kit.js") {
      const cache = caches.default, key = new Request(KIT);
      let res = await cache.match(key);
      if (!res) {
        const up = await fetch(KIT);
        if (!up.ok) return new Response("// kit unavailable", { status: 200, headers: { "content-type": "text/javascript" } });
        res = new Response(up.body, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "public, max-age=3600" } });
        ctx.waitUntil(cache.put(key, res.clone()));
      }
      return res;
    }
    if (path.startsWith("/_fh/")) return new Response("Not available in the public version.", { status: 404 });
    const blocked = String(env.BLOCK || "").split(",").map((s) => s.trim()).filter(Boolean);
    if (blocked.some((b) => path === b || (b.endsWith("/") && path.startsWith(b)))) return new Response("Not found", { status: 404 });
    return env.ASSETS.fetch(request);
  },
};
