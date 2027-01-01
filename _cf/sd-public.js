/* Cloudflare server code for the PUBLIC Study Decks (study-decks-public.wills-steven02.workers.dev).

   /api/*  accounts and decks, stored in the D1 database "study-decks-public" (binding DB):
     POST /api/signup   {username, password}       -> makes an account, signs in, returns a recovery code (shown once)
     POST /api/login    {username, password}
     POST /api/recover  {username, code, password}  -> new password with the recovery code
     POST /api/logout
     GET  /api/me                                   -> {user} or {user:null}
     GET  /api/decks                                -> this user's decks
     PUT  /api/decks/:id   {deck}                   -> save one deck
     DELETE /api/decks/:id
     POST /api/share/:id                            -> {code}  share link for one of your decks
     GET  /api/shared/:code                         -> the shared deck (anyone with the link)
   Everything else: _cf/public.js (the app's files, minus the private paths in BLOCK).

   Safety: passwords are hashed (PBKDF2-SHA256, salted), sessions are random tokens kept only as a hash,
   the cookie is HttpOnly + Secure, failed logins lock an account for 15 minutes after 8 tries (counted before each check),
   new accounts are limited per network, and sizes are capped. No emails are collected. */

import files from "./public.js";

const DAY = 86400000, SESSION_DAYS = 90, ITER = 100000;
const MAX_DECK = 400 * 1024, MAX_DECKS = 60;
const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const rand = (n) => b64(crypto.getRandomValues(new Uint8Array(n))).replace(/[+/=]/g, "").slice(0, n);
const sha = async (s) => b64(await crypto.subtle.digest("SHA-256", enc.encode(s)));
async function pbkdf2(pw, salt) {
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return b64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: ITER }, key, 256));
}
function same(a, b) { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; }
const json = (status, data, headers = {}) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
const err = (status, message) => json(status, { error: message });
const cookie = (token, maxAge) => `sd_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const okName = (u) => /^[a-zA-Z0-9_.-]{3,24}$/.test(u || "");
const RECOVERY_WORDS = "amber birch cedar delta ember fable grove harbor iris juniper kettle lantern maple north ocean pine quartz river sage tundra umber violet willow yarrow zephyr canyon meadow summit".split(" ");
function recoveryCode() { const w = crypto.getRandomValues(new Uint32Array(5)); return Array.from(w, (x) => RECOVERY_WORDS[x % RECOVERY_WORDS.length]).join("-") + "-" + (w[0] % 90 + 10); }

async function body(req, max = MAX_DECK + 4096) {
  const t = await req.text();
  if (t.length > max) throw Object.assign(new Error("That's too big."), { status: 413 });
  try { return JSON.parse(t || "{}") || {}; } catch (e) { throw Object.assign(new Error("Bad request."), { status: 400 }); }
}
async function currentUser(req, env) {
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)sd_session=([A-Za-z0-9]+)/);
  if (!m) return null;
  const row = await env.DB.prepare("SELECT u.id, u.username, s.expires FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?").bind(await sha(m[1])).first();
  if (!row || row.expires < Date.now()) return null;
  return { id: row.id, username: row.username };
}
async function startSession(env, userId, extra = {}) {
  const token = rand(40);
  await env.DB.prepare("INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)").bind(await sha(token), userId, Date.now() + SESSION_DAYS * DAY).run();
  await env.DB.prepare("DELETE FROM sessions WHERE expires < ?").bind(Date.now()).run();
  return { token, ...extra };
}
/* Decks can be opened by other people, so keep only what a quiz needs, as plain text and numbers.
   Used when saving AND when sending a deck out, so older saved decks are covered too. */
function cleanCategories(cats) {
  const s = (v) => String(v == null ? "" : v), num = (v) => (Array.isArray(v) ? v.map(Number).filter(Number.isFinite) : Number(v) || 0);
  return (Array.isArray(cats) ? cats : []).filter((c) => c && Array.isArray(c.questions)).map((c) => {
    const out = { category: s(c.category), questions: c.questions.filter((q) => q && Array.isArray(q.options)).map((q) => {
      const o = { id: s(q.id).replace(/[<>"]/g, ""), type: q.type !== "mc" && (q.type === "multi" || Array.isArray(q.answer)) ? "multi" : "mc", question: s(q.question), options: q.options.map(s), answer: num(q.answer), explanation: s(q.explanation) };
      if (Array.isArray(q.answers)) o.answers = num(q.answers);
      return o;
    }) };
    if (/^#[0-9a-f]{3,8}$/i.test(c.color || "")) out.color = c.color;
    return out;
  });
}
const outDeck = (text) => { const d = JSON.parse(text); d.categories = cleanCategories(d.categories); return d; };
function cleanDeck(d, id) {
  if (!d || typeof d !== "object" || !Array.isArray(d.categories)) throw Object.assign(new Error("That deck is missing its questions."), { status: 400 });
  const out = { id, title: String(d.title || "My deck").slice(0, 60), subtitle: String(d.subtitle || "").slice(0, 90), categories: cleanCategories(d.categories), _count: Number(d._count) || 0 };
  const s = JSON.stringify(out);
  if (s.length > MAX_DECK) throw Object.assign(new Error("That deck is too big (400 KB max)."), { status: 413 });
  return { out, s };
}

async function api(req, env, url) {
  const p = url.pathname.slice(5), M = req.method;
  if (!env.DB) return err(503, "Accounts aren't set up on this server yet.");
  if (M !== "GET" && req.headers.get("origin") && req.headers.get("origin") !== url.origin) return err(403, "Not allowed.");

  if (p === "me" && M === "GET") return json(200, { user: await currentUser(req, env) });

  if (p === "signup" && M === "POST") {
    const { username, password } = await body(req, 2048);
    if (!okName(username)) return err(400, "Usernames are 3 to 24 letters, numbers, dots, dashes or underscores.");
    if (typeof password !== "string" || password.length < 8 || password.length > 200) return err(400, "Use a password with at least 8 characters.");
    const ip = req.headers.get("cf-connecting-ip") || "?", now = Date.now();
    if (await env.DB.prepare("SELECT 1 FROM users WHERE username = ?").bind(username).first()) return err(409, "That username is taken.");
    const slot = await env.DB.prepare("INSERT INTO signup_log (ip, at) SELECT ?, ? WHERE (SELECT COUNT(*) FROM signup_log WHERE ip = ? AND at > ?) < 5").bind(ip, now, ip, now - DAY).run();
    if (!slot.meta.changes) return err(429, "Too many new accounts from this network today. Try again tomorrow.");
    const salt = rand(16), id = "u" + rand(14), rec = recoveryCode();
    await env.DB.prepare("INSERT INTO users (id, username, pw_hash, pw_salt, rec_hash, created) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, username, await pbkdf2(password, salt), salt, await pbkdf2(rec, salt + "r"), now).run();
    await env.DB.prepare("DELETE FROM signup_log WHERE at < ?").bind(now - 2 * DAY).run();
    const s = await startSession(env, id);
    return json(200, { user: { id, username }, recovery: rec }, { "set-cookie": cookie(s.token, SESSION_DAYS * 86400) });
  }

  if ((p === "login" || p === "recover") && M === "POST") {
    const b = await body(req, 2048);
    const u = okName(b.username) && await env.DB.prepare("SELECT * FROM users WHERE username = ?").bind(b.username).first();
    const now = Date.now();
    // Count this try BEFORE checking it. The database does these one at a time, so sending many guesses at once can't slip past.
    if (u) {
      const t = await env.DB.prepare("UPDATE users SET fails = fails + 1 WHERE id = ? AND locked_until <= ? RETURNING fails").bind(u.id, now).first();
      if (t && t.fails > 8) await env.DB.prepare("UPDATE users SET fails = 0, locked_until = ? WHERE id = ?").bind(now + 15 * 60000, u.id).run();
      if (!t || t.fails > 8) return err(429, "Too many tries. Wait 15 minutes and try again.");
    }
    let good = false;
    if (u && p === "login") good = same(await pbkdf2(String(b.password || ""), u.pw_salt), u.pw_hash);
    if (u && p === "recover") good = same(await pbkdf2(String(b.code || "").trim().toLowerCase(), u.pw_salt + "r"), u.rec_hash);
    if (!good) {
      return err(401, p === "login" ? "Wrong username or password." : "That recovery code doesn't match.");
    }
    let extra = {};
    if (p === "recover") {
      const pw = String(b.password || "");
      if (pw.length < 8 || pw.length > 200) return err(400, "Use a new password with at least 8 characters.");
      const salt = rand(16), rec = recoveryCode();
      await env.DB.prepare("UPDATE users SET pw_hash = ?, pw_salt = ?, rec_hash = ? WHERE id = ?").bind(await pbkdf2(pw, salt), salt, await pbkdf2(rec, salt + "r"), u.id).run();
      await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(u.id).run();
      extra.recovery = rec;
    }
    await env.DB.prepare("UPDATE users SET fails = 0, locked_until = 0 WHERE id = ?").bind(u.id).run();
    const s = await startSession(env, u.id);
    return json(200, { user: { id: u.id, username: u.username }, ...extra }, { "set-cookie": cookie(s.token, SESSION_DAYS * 86400) });
  }

  if (p === "logout" && M === "POST") {
    const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)sd_session=([A-Za-z0-9]+)/);
    if (m) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha(m[1])).run();
    return json(200, { ok: true }, { "set-cookie": cookie("", 0) });
  }

  if (p.startsWith("shared/") && M === "GET") {
    const code = p.slice(7);
    if (!/^[A-Za-z0-9]{6,16}$/.test(code)) return err(404, "That share link doesn't work.");
    const row = await env.DB.prepare("SELECT title, body FROM shares WHERE code = ?").bind(code).first();
    if (!row) return err(404, "That share link doesn't work anymore.");
    await env.DB.prepare("UPDATE shares SET opens = opens + 1 WHERE code = ?").bind(code).run();
    return json(200, { deck: outDeck(row.body) });
  }

  const user = await currentUser(req, env);
  if (!user) return err(401, "Sign in first.");

  if (p === "decks" && M === "GET") {
    const r = await env.DB.prepare("SELECT body, updated FROM decks WHERE user_id = ? ORDER BY updated").bind(user.id).all();
    const gone = await env.DB.prepare("SELECT id FROM deleted_decks WHERE user_id = ?").bind(user.id).all();
    return json(200, { deleted: (gone.results || []).map((x) => x.id), decks: (r.results || []).map((x) => Object.assign(outDeck(x.body), { _updated: x.updated })) });
  }
  const dm = p.match(/^decks\/([A-Za-z0-9_-]{1,40})$/);
  if (dm && M === "PUT") {
    const { deck } = await body(req);
    const { out, s } = cleanDeck(deck, dm[1]);
    if (await env.DB.prepare("SELECT 1 FROM deleted_decks WHERE user_id = ? AND id = ?").bind(user.id, dm[1]).first()) return err(410, "That deck was deleted on another device.");
    const n = await env.DB.prepare("SELECT COUNT(*) n FROM decks WHERE user_id = ? AND id != ?").bind(user.id, dm[1]).first();
    if (n && n.n >= MAX_DECKS) return err(400, `You can keep up to ${MAX_DECKS} decks. Delete one first.`);
    const now = Date.now();
    await env.DB.prepare("INSERT INTO decks (id, user_id, title, body, updated) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id, id) DO UPDATE SET title = excluded.title, body = excluded.body, updated = excluded.updated")
      .bind(dm[1], user.id, out.title, s, now).run();
    await env.DB.prepare("UPDATE shares SET title = ?, body = ? WHERE user_id = ? AND deck_id = ?").bind(out.title, s, user.id, dm[1]).run();
    return json(200, { ok: true, updated: now });
  }
  if (dm && M === "DELETE") {
    await env.DB.prepare("INSERT INTO deleted_decks (user_id, id, at) VALUES (?, ?, ?) ON CONFLICT(user_id, id) DO NOTHING").bind(user.id, dm[1], Date.now()).run();
    await env.DB.prepare("DELETE FROM decks WHERE user_id = ? AND id = ?").bind(user.id, dm[1]).run();
    await env.DB.prepare("DELETE FROM shares WHERE user_id = ? AND deck_id = ?").bind(user.id, dm[1]).run();
    return json(200, { ok: true });
  }
  const sm = p.match(/^share\/([A-Za-z0-9_-]{1,40})$/);
  if (sm && M === "POST") {
    const existing = await env.DB.prepare("SELECT code FROM shares WHERE user_id = ? AND deck_id = ?").bind(user.id, sm[1]).first();
    if (existing) return json(200, { code: existing.code });
    const d = await env.DB.prepare("SELECT title, body FROM decks WHERE user_id = ? AND id = ?").bind(user.id, sm[1]).first();
    if (!d) return err(404, "Save that deck to your account first.");
    const code = rand(10);
    await env.DB.prepare("INSERT INTO shares (code, user_id, deck_id, title, body, created) VALUES (?, ?, ?, ?, ?, ?)").bind(code, user.id, sm[1], d.title, d.body, Date.now()).run();
    return json(200, { code });
  }
  if (sm && M === "DELETE") {
    await env.DB.prepare("DELETE FROM shares WHERE user_id = ? AND deck_id = ?").bind(user.id, sm[1]).run();
    return json(200, { ok: true });
  }
  return err(404, "Not found.");
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try { return await api(request, env, url); }
      catch (e) { return err(e.status || 500, e.status ? e.message : "Something went wrong. Try again."); }
    }
    return files.fetch(request, env, ctx);
  },
};
