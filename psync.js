/* ===================================================================
   psync.js: progress that follows you (private app only)
   Saves decks, practice exams, adventures, heroes, highlights and arcade
   records to your account, so every device you sign in on has them.

   How it stays safe:
   - This device's copy is always the working copy. Everything still works
     offline and with no account; syncing just catches up later.
   - For each item we remember the last version both sides agreed on
     ("fcs:base:<key>"). Only one side changed: that side wins. Both
     changed: they are merged answer by answer, hero by hero.
   - Newer progress from another device is only brought in on the home
     screens, never in the middle of a deck or a battle.
   - The server keeps older versions, and a copy of each device's
     progress from before its first merge.
   Loaded last. Server side: _cf/progress-api.js.
   =================================================================== */
const PS = { on: false, busy: false, again: false, at: 0, state: "off", timer: 0 };

(function () {
  if (SD_PUBLIC || !/^https?:$/.test(location.protocol) || /\.github\.io$/.test(location.hostname)) return;
  const BASE = "fcs:base:", ls = localStorage;
  const get = k => { try { return ls.getItem(k); } catch (e) { return null; } };
  const parse = s => { try { return s == null ? undefined : JSON.parse(s); } catch (e) { return undefined; } };
  const baseOf = k => { const b = parse(get(BASE + k)); return b && typeof b.v === "string" ? b : null; };

  /* ---------- merging ---------- */
  const isObj = x => !!x && typeof x === "object" && !Array.isArray(x);
  const canon = x => Array.isArray(x) ? "[" + x.map(canon).join() + "]" : isObj(x) ? "{" + Object.keys(x).sort().filter(k => x[k] !== undefined).map(k => JSON.stringify(k) + ":" + canon(x[k])).join() + "}" : JSON.stringify(x);
  const same = (a, b) => canon(a) === canon(b);
  const copy = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
  const hasIds = a => Array.isArray(a) && a.length > 0 && a.every(x => isObj(x) && x.id != null);
  /* b = what both had last time, m = mine, t = theirs. undefined means "not there". */
  function merge3(b, m, t, pick) {
    if (same(m, t)) return copy(m);
    if (b !== undefined && same(b, m)) return copy(t);
    if (b !== undefined && same(b, t)) return copy(m);
    if (b === undefined && m === undefined) return copy(t);
    if (b === undefined && t === undefined) return copy(m);
    if (isObj(m) && isObj(t)) {
      const o = {}, B = isObj(b) ? b : {};
      for (const k of new Set([...Object.keys(t), ...Object.keys(m)])) { const v = merge3(B[k], m[k], t[k], pick); if (v !== undefined) o[k] = v; }
      return o;
    }
    if (Array.isArray(m) && Array.isArray(t) && (hasIds(m) || !m.length) && (hasIds(t) || !t.length)) return mergeList(Array.isArray(b) ? b : [], m, t, pick);
    if (pick) { const v = pick(m, t); if (v !== undefined) return copy(v); }
    if (m === undefined || t === undefined) return copy(m === undefined ? t : m);   // one side removed it, the other changed it: keep the work
    if (typeof m === "number" && typeof t === "number") return Math.max(m, t);
    return copy(m);
  }
  function mergeList(b, m, t, pick) {
    const by = a => new Map(a.map(x => [x.id, x])), B = by(b), M = by(m), T = by(t), out = [];
    for (const id of new Set([...M.keys(), ...T.keys()])) {
      if (B.has(id) && (!M.has(id) || !T.has(id))) continue;                        // removed on one side: stays removed
      const v = merge3(B.get(id), M.get(id), T.get(id), pick); if (v !== undefined) out.push(v);
    }
    return out;
  }
  const answers = (m, t) => m === "correct" || t === "correct" ? "correct" : undefined;   // never turn a right answer back into a miss
  function mergeExam(b, m, t) {
    const all = [...((t && t.history) || []), ...((m && m.history) || [])], seen = new Set();
    const history = all.filter(h => { const c = canon(h); return seen.has(c) ? false : seen.add(c); });
    const size = a => a ? Object.keys(a.sel || {}).length * 1000 + (a.elapsed || 0) / 1000 : -1;
    const ba = b && b.attempt, ma = m && m.attempt, ta = t && t.attempt;
    const attempt = b && same(ba, ma) ? ta : b && same(ba, ta) ? ma : size(ma) >= size(ta) ? ma : ta;
    return Object.assign({}, copy(t), copy(m), { attempt: copy(attempt) || null, history: copy(history) });
  }
  function mergeAdv(b, m, t) {
    const S3 = d => { const s = (d && Array.isArray(d.slots) ? d.slots : []).slice(); while (s.length < 3) s.push(null); return s; };
    const B = b ? S3(b) : null, M = S3(m), T = S3(t), out = [], spare = [];
    const run = s => s ? s.heroId + "|" + s.created : "";
    for (let i = 0; i < Math.max(M.length, T.length); i++) {
      const x = M[i] || null, y = T[i] || null;
      if (same(x, y)) out.push(x);
      else if (B && same(B[i] || null, x)) out.push(y);
      else if (B && same(B[i] || null, y)) out.push(x);
      else if (!x || !y) out.push(x || y);
      else { const mine = (x.updated || 0) >= (y.updated || 0); out.push(mine ? x : y); if (run(x) !== run(y)) spare.push(mine ? y : x); }
    }
    for (const s of spare) { const i = out.findIndex(z => !z); if (i >= 0 && !out.some(z => run(z) === run(s))) out[i] = s; }   // two different adventures in one slot: keep both if there's room
    return Object.assign({}, copy(t), copy(m), { slots: copy(out) });
  }
  function mergeHeroes(b, m, t) {
    const L = d => d && Array.isArray(d.heroes) ? d.heroes : [], B = new Map(L(b).map(h => [h.id, h])), M = new Map(L(m).map(h => [h.id, h])), T = new Map(L(t).map(h => [h.id, h])), out = [];
    for (const id of new Set([...M.keys(), ...T.keys()])) {
      const x = M.get(id), y = T.get(id), z = B.get(id);
      if (z && (!x || !y)) continue;                                                  // retired on one device
      if (!x || !y) { out.push(copy(x || y)); continue; }
      if (same(x, y) || (z && same(z, y))) { out.push(copy(x)); continue; }
      if (z && same(z, x)) { out.push(copy(y)); continue; }
      const h = copy(x); mergeHero(h, y);
      for (const k in y) if (h[k] === undefined) h[k] = copy(y[k]);
      out.push(h);
    }
    return Object.assign({}, copy(t), copy(m), { heroes: out });
  }
  /* Today's review (review.js): each card's schedule moves as one piece and the newest answer wins */
  function mergeReview(m, t) {
    const M = m || {}, T = t || {}, newest = (a, b, i) => { const o = {}; for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) { const x = (a || {})[k], y = (b || {})[k]; o[k] = copy(!y || (x && (x[i] || 0) >= (y[i] || 0)) ? x : y); } return o; };
    const a = M.n || { d: 0, n: 0 }, b = T.n || { d: 0, n: 0 };
    return Object.assign({}, copy(T), copy(M), { c: newest(M.c, T.c, 2), off: newest(M.off, T.off, 1), n: a.d === b.d ? { d: a.d, n: Math.max(a.n, b.n) } : copy(a.d > b.d ? a : b) });
  }
  function mergeKey(k, b, m, t) {
    if (k === "fc:review") return mergeReview(m, t);
    if (k === "fc:heroes") return mergeHeroes(b, m, t);
    if (k.startsWith("fc:adv:")) return mergeAdv(b, m, t);
    if (k.startsWith("fc:exam:")) return mergeExam(b, m, t);
    return merge3(b, m, t, answers);
  }
  PS.mergeKey = mergeKey;   // for tests

  /* ---------- talking to the server ---------- */
  async function call(method, path, body) {
    const r = await fetch("/api/progress" + path, { method, credentials: "same-origin", cache: "no-store", headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 409) return { conflict: true };
    if (!r.ok || !/json/.test(r.headers.get("content-type") || "")) throw Object.assign(new Error("save " + r.status), { status: r.status });
    return r.json();
  }
  const keys = () => ["fc:heroes", "fc:arcade", "fc:review", ...sxDecks().flatMap(d => ["fc:" + d.id, "fc:exam:" + d.id, "fc:adv:" + d.id, "fc:hl:" + d.id])];
  const quiet = () => ["home", "classView", "hall"].includes(S.screen) && !document.querySelector("#overlay .modal");   // safe to bring in other devices' progress
  const setBase = (k, rev, v) => ls.setItem(BASE + k, JSON.stringify({ r: rev, v }));
  const empty = v => { const x = parse(v); return x === undefined || (k0(x)); };
  const k0 = x => isObj(x) && (!Object.keys(x).length || (Array.isArray(x.heroes) && !x.heroes.length));
  const device = () => (/iPhone/.test(navigator.userAgent) ? "iPhone" : /iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? "iPad" : /Windows/.test(navigator.userAgent) ? "Windows" : "other");

  async function run() {
    if (!S.manifest || navigator.onLine === false) return;
    if (PS.busy) { PS.again = true; return; }
    PS.busy = true;
    try {
      const index = (await call("GET", "")).items || {};
      PS.on = true;
      const bring = [], send = [];
      for (const k of keys()) {
        const mine = get(k), b = baseOf(k), rev = index[k] || 0, seen = b ? b.r : 0;
        const changed = mine != null && !empty(mine) && (!b || b.v !== mine) || (b && mine == null && !empty(b.v));
        if (rev !== seen) bring.push(k);
        else if (changed && mine != null) send.push(k);
      }
      for (const k of send) {
        const v = get(k), b = baseOf(k), r = await call("PUT", "", { k, rev: b ? b.r : 0, v });
        if (r.conflict) PS.again = true; else setBase(k, r.rev, v);
      }
      if (bring.length && quiet()) {
        let touched = false;
        for (let i = 0; i < bring.length; i += 8) {
          const got = (await call("POST", "/get", { keys: bring.slice(i, i + 8) })).items || {};
          for (const k in got) {
            if (!quiet()) { PS.again = true; break; }
            const mine = get(k), b = baseOf(k), theirs = got[k];
            if (!b && mine != null && !empty(mine) && !same(parse(mine), parse(theirs.v))) await call("POST", "/backup", { k, v: mine, who: device() });
            if (!quiet() || get(k) !== mine) { PS.again = true; continue; }          // you started something while we were asking
            const m = parse(mine), merged = m === undefined ? theirs.v : JSON.stringify(mergeKey(k, b ? parse(b.v) : undefined, m, parse(theirs.v)));
            if (merged !== mine) { ls.setItem(k, merged); touched = true; if (k === "fc:heroes") _heroes = null; }
            setBase(k, theirs.rev, theirs.v);                                         // if the merge added anything, the next pass sends it
            if (!same(parse(merged), parse(theirs.v))) PS.again = true;
          }
        }
        if (touched && quiet()) { S.set = null; S.battle = null; S.exam = null; S.adv = null; render(); }
      }
      PS.at = Date.now(); PS.state = "ok";
    } catch (e) {
      PS.state = e && e.status === 503 ? "off" : e && e.status && e.status !== 401 ? "error" : navigator.onLine === false ? "offline" : "signin";
      if (e && (e.name === "QuotaExceededError")) PS.state = "full";
      if (e && e.status === 503) PS.on = false;
      PS.again = false;
    }
    PS.busy = false;
    if (PS.again) { PS.again = false; clearTimeout(PS.timer); PS.timer = setTimeout(run, 1500); }
  }
  PS.run = run;

  /* ---------- when to sync: on open, every 20 seconds if something changed, on coming back, on leaving ---------- */
  let asked = 0;
  const dirty = () => keys().some(k => { const v = get(k), b = baseOf(k); return v != null && !empty(v) && (!b || b.v !== v); });
  setInterval(() => { if (document.hidden || !S.manifest) return; if (dirty() || Date.now() - asked > 120000) { asked = Date.now(); run(); } }, 20000);
  document.addEventListener("visibilitychange", () => { if (S.manifest) { asked = Date.now(); run(); } });
  window.addEventListener("online", () => run());
  const _psGoto = goto;
  goto = function (screen) { _psGoto(screen); if (screen === "home" && S.manifest) { clearTimeout(PS.timer); PS.timer = setTimeout(run, 400); } };
  (function first(n) { if (S.manifest) { asked = Date.now(); run(); } else if (n < 60) setTimeout(() => first(n + 1), 250); })(0);

  /* ---------- a line in Transfer, so you can see it working ---------- */
  const line = () => {
    const m = Math.round((Date.now() - PS.at) / 60000), when = !PS.at ? "" : m < 1 ? "just now" : m < 60 ? m + " min ago" : Math.round(m / 60) + "h ago";
    return { ok: "Your progress follows you. Saved to your account " + when + ".", offline: "You're offline. Progress is safe here and saves to your account when you're back.",
      signin: "Not saving to your account right now. Reload the page to sign in again.", error: "Couldn't save to your account just now. It tries again by itself.",
      full: "This device is out of storage, so syncing is paused.", off: "" }[PS.state] || "";
  };
  const _psOpen = openTransfer;
  openTransfer = function () {
    _psOpen();
    const t = line(), sub = document.querySelector("#overlay .sx-pop .fx-sub");
    if (t && sub) { const d = document.createElement("div"); d.className = "sx-msg"; d.style.margin = "0 0 12px"; d.textContent = t; sub.after(d); }
  };
})();
