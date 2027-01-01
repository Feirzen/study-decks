/* Progress that follows you (PRIVATE Study Decks only): /api/progress

   GET  /api/progress              -> { items: { key: rev } }          what's saved, and how new
   POST /api/progress/get {keys}   -> { items: { key: { rev, v } } }   the saved values
   PUT  /api/progress {k, rev, v}  -> { rev }                          save one; 409 if something newer is there
   POST /api/progress/backup {k, v, who}                               keep a copy before a device's first merge

   Who may use it: only you. The Flag Hub checks your Cloudflare sign-in (the same check flags use).
   Older versions are kept in progress_history (at most one every 10 minutes per item, newest 30),
   so nothing is ever lost for good. Database: D1 "study-decks-progress" (binding DB).
   Branch previews have no DB on purpose, so a test build can never touch real progress. */

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const KEY = /^(?:fc:(?:exam:|adv:|hl:)?[A-Za-z0-9_-]{1,60})$/;
const MAX = 1000 * 1024;

async function isYou(request, env) {
  const pass = request.headers.get("cf-access-jwt-assertion");
  if (!pass || !env.HUB) return false;
  try {
    const r = await env.HUB.fetch(new Request("https://hub.internal/_fh/ping", { headers: { "cf-access-jwt-assertion": pass } }));
    return r.ok && (await r.json()).ok === true;
  } catch { return false; }
}

export async function progressApi(request, env, url) {
  if (!env.DB) return json(503, { error: "Progress saving isn't set up on this copy." });
  const M = request.method, p = url.pathname;
  if (M !== "GET" && request.headers.get("origin") !== url.origin) return json(403, { error: "Not allowed." });
  if (!(await isYou(request, env))) return json(401, { error: "Sign in first." });

  if (p === "/api/progress" && M === "GET") {
    const r = await env.DB.prepare("SELECT k, rev FROM progress").all();
    return json(200, { items: Object.fromEntries((r.results || []).map((x) => [x.k, x.rev])) });
  }

  let b;
  try { const t = await request.text(); if (t.length > MAX + 2048) return json(413, { error: "Too big." }); b = JSON.parse(t) || {}; } catch { return json(400, { error: "Bad request." }); }

  if (p === "/api/progress/get" && M === "POST") {
    const keys = (Array.isArray(b.keys) ? b.keys : []).filter((k) => typeof k === "string" && KEY.test(k)).slice(0, 50);
    if (!keys.length) return json(200, { items: {} });
    const r = await env.DB.prepare(`SELECT k, rev, v FROM progress WHERE k IN (${keys.map(() => "?").join(",")})`).bind(...keys).all();
    return json(200, { items: Object.fromEntries((r.results || []).map((x) => [x.k, { rev: x.rev, v: x.v }])) });
  }

  if (typeof b.k !== "string" || !KEY.test(b.k) || typeof b.v !== "string") return json(400, { error: "Bad request." });
  try { JSON.parse(b.v); } catch { return json(400, { error: "Bad request." }); }
  const now = Date.now();

  if (p === "/api/progress/backup" && M === "POST") {
    await env.DB.prepare("INSERT INTO progress_history (k, v, at, why) VALUES (?, ?, ?, ?)").bind(b.k, b.v, now, ("first sync " + String(b.who || "")).slice(0, 60)).run();
    return json(200, { ok: true });
  }

  if (p === "/api/progress" && M === "PUT") {
    const rev = Number(b.rev) || 0;
    if (!rev) {
      const ins = await env.DB.prepare("INSERT INTO progress (k, rev, v, updated) VALUES (?, 1, ?, ?) ON CONFLICT(k) DO NOTHING").bind(b.k, b.v, now).run();
      return ins.meta.changes ? json(200, { rev: 1 }) : json(409, { error: "Something newer is saved." });
    }
    // copy the version being replaced, then replace it, but only if it's still the one this device saw
    const [, up] = await env.DB.batch([
      env.DB.prepare("INSERT INTO progress_history (k, v, at, why) SELECT k, v, ?, 'replaced' FROM progress WHERE k = ? AND rev = ? AND NOT EXISTS (SELECT 1 FROM progress_history WHERE k = ? AND why = 'replaced' AND at > ?)").bind(now, b.k, rev, b.k, now - 600000),
      env.DB.prepare("UPDATE progress SET v = ?, rev = rev + 1, updated = ? WHERE k = ? AND rev = ?").bind(b.v, now, b.k, rev),
      env.DB.prepare("DELETE FROM progress_history WHERE k = ? AND why = 'replaced' AND id NOT IN (SELECT id FROM progress_history WHERE k = ? AND why = 'replaced' ORDER BY id DESC LIMIT 30)").bind(b.k, b.k),
    ]);
    return up.meta.changes ? json(200, { rev: rev + 1 }) : json(409, { error: "Something newer is saved." });
  }
  return json(404, { error: "Not found." });
}
