/* ===================================================================
   review.js: Today's review, a small side feature on the home screen.
   Brings back cards from every deck just before you'd forget them.

   What it saves: ONE item, "fc:review", and nothing else.
     { v:1, c:{ "<setId>|<qid>": [step, dueDay, lastMs] }, off:{ "<setId>":[0|1, ms] }, n:{ d:day, n:new cards met today } }
     step = right answers in a row on days it was due. dueDay = local day number.
   It only READS deck progress. Review answers never change scores, misses,
   stars, streaks or battles. Answers from Quiz, Shuffle and Battle count here
   too: the decks already note when each question was last answered (lastAt),
   so this file just looks at that when it builds a session.
   No streaks and no overdue counts, on purpose. Skip a month, get 20 cards.
   psync.js saves "fc:review" to your account (mergeReview there).
   A deck with "drip": true in sets/manifest.json also hands out a few cards you haven't met yet.
   Loaded after extras.js and before qtools.js.
   =================================================================== */
const RV = { q: [], i: 0, total: 0, right: 0, back: 0, sel: [], fb: null, idk: false, busy: false, msg: "", missed: {} };

(function () {
  const KEY = "fc:review", GAP = [1, 3, 7, 16, 35, 60], SIZE = 20, MORE = 10, NEW_A_DAY = 5;
  const dayOf = ms => Math.floor((ms - new Date(ms).getTimezoneOffset() * 60000) / 864e5);
  const load = () => {
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
    d = d && typeof d === "object" ? d : {}; d.v = 1; d.c = d.c || {}; d.off = d.off || {}; d.n = d.n || { d: 0, n: 0 };
    return d;
  };
  const save = d => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { } };
  const isOff = (d, id) => !!(d.off[id] && d.off[id][0]);
  const decks = () => ((S.manifest && S.manifest.classes) || []).flatMap(c => (c.sets || []).map(s => ({ id: s.id, title: s.title, cls: c.name, file: s.file, drip: !!s.drip })));

  /* Where a card stands, mixing in anything you answered elsewhere since. null = never met. */
  function stand(d, setId, p, qid) {
    const r = d.c[setId + "|" + qid], res = p.results[qid], at = (p.lastAt || {})[qid] || 0;
    let c = r ? { s: r[0], due: r[1], last: r[2] } : null;
    if (!res) return c;
    if (!c) {
      const s = res === "incorrect" ? 0 : (p.streaks[qid] || 0) >= 2 ? 2 : 1;
      return { s, due: at ? dayOf(at) + GAP[Math.max(0, s - 1)] : 0, last: at };
    }
    if (at > c.last) c = res === "incorrect" ? { s: 0, due: dayOf(at) + 1, last: at } : step(c, true, at);
    return c;
  }
  function step(c, ok, ms) {
    const day = dayOf(ms);
    if (!ok) return { s: 0, due: day + 1, last: ms };
    if (c && c.due > day) return { s: c.s, due: c.due, last: ms };          // early and right: the date stays put
    const s = Math.min(GAP.length, (c ? c.s : 0) + 1); let g = GAP[s - 1];
    if (g >= 7) g += Math.round((Math.random() - 0.5) * 0.2 * g);            // spread a little so cards don't all land on one day
    return { s, due: day + Math.min(60, g), last: ms };
  }
  Object.assign(RV, { stand, step, dayOf, load });                           // for tests

  async function pictureReady(q) {
    if (!q.img || navigator.onLine !== false) return true;
    try { return !!(await caches.match(new URL(typeof q.img === "string" ? q.img : q.img.src, location.href).href)); } catch (e) { return false; }
  }

  async function build(size, skip) {
    const d = load(), today = dayOf(Date.now()), due = [], fresh = [];
    await Promise.all(decks().filter(k => !isOff(d, k.id)).map(async k => {
      let set; try { set = await loadSetFile(k.file); } catch (e) { return; }
      set.id = set.id || k.id;
      const p = peekProgress(k.id);
      allQuestions(set).forEach(q => {
        const key = k.id + "|" + q.id; if (skip[key]) return;
        const c = stand(d, k.id, p, q.id), card = { key, set, q, deck: k };
        if (!c) { if (k.drip) fresh.push(card); }
        else if (c.due <= today) due.push(Object.assign(card, { c, w: (c.s === 0 ? 2 : 0) + Math.min(1, (today - c.due) / 30) + Math.random() }));
      });
    }));
    due.sort((a, b) => b.w - a.w);
    const left = Math.max(0, NEW_A_DAY - (d.n.d === today ? d.n.n : 0));
    const pick = [];
    const nu = fresh.slice(0, left); let n = nu.length;
    for (const x of due) { if (pick.length + n >= size) break; if (await pictureReady(x.q)) pick.push(x); }
    for (const x of nu) if (pick.length < size && await pictureReady(x.q)) pick.push(Object.assign(x, { nu: true }));
    return shuffle(pick);
  }

  /* point the shared helpers (lesson button, equation sheet, diagrams) at this card's deck. Read only. */
  function aim() {
    const x = RV.q[RV.i]; if (!x) return;
    S.set = x.set; progress = peekProgress(x.deck.id);
    freshOrder(x.q); RV.sel = []; RV.fb = null; RV.idk = false;
  }
  async function start(more) {
    if (RV.busy) return; RV.busy = true; RV.msg = "";
    if (!more) RV.seen = {};
    const q = await build(more ? MORE : SIZE, RV.seen);
    RV.busy = false;
    if (S.screen !== "home" && S.screen !== "review") return;                // you went somewhere else meanwhile
    Object.assign(RV, { q, i: 0, total: q.length, right: 0, back: 0, missed: {} });
    aim(); if (q.length) sfx.modeStart();
    goto("review");
  }
  function leave() { S.set = null; progress = null; RV.q = []; closeModal(); sfx.tick(); goto("home"); }

  function submit() {
    const x = RV.q[RV.i]; if (!x || RV.fb) return;
    const ok = !RV.idk && grade(x.q, RV.sel);
    RV.fb = ok ? "ok" : "no";
    if (!x.again) {
      const d = load(), now = Date.now(), today = dayOf(now), c = step(stand(d, x.deck.id, peekProgress(x.deck.id), x.q.id), ok, now);
      d.c[x.key] = [c.s, c.due, c.last];
      if (x.nu) d.n = { d: today, n: (d.n.d === today ? d.n.n : 0) + 1 };
      save(d); RV.seen[x.key] = 1;
      if (ok) RV.right++; else RV.back++;
    }
    if (!ok && (x.again || 0) < 2) RV.q.splice(Math.min(RV.q.length, RV.i + 5), 0, Object.assign({}, x, { again: (x.again || 0) + 1 }));
    render();
    if (ok) { sfx.correct(); flashGlow("var(--ok)", 700); } else { sfx.wrong(); flashGlow("var(--bad)", 500); }
  }

  /* ---------- screens ---------- */
  const head = mid => `<div class="rv-head"><button class="backbtn" data-act="rvExit" aria-label="Back to home">${I.chevL}</button><span class="eyebrow" style="color:var(--accent)">Today's review</span><span style="flex:1"></span>${mid || ""}</div>`;
  function viewReview() {
    const x = RV.q[RV.i];
    if (!x) {
      const t = RV.total;
      return `<div class="wrap">${head()}<div class="card rv-end" style="cursor:default">
        <div class="rv-big">${t ? "That's it for today" : "Nothing to review right now"}</div>
        <div class="dim" style="font-size:15px;line-height:1.6;margin-top:8px">${t ? `You got ${RV.right} of ${t} the first time.${RV.back ? ` The ${RV.back === 1 ? "other one comes" : "other " + RV.back + " come"} back soon.` : ""}` : "Cards show up here after you've answered them in any deck."}</div>
        ${RV.msg ? `<div class="muted" style="font-size:13.5px;margin-top:10px">${esc(RV.msg)}</div>` : ""}
        <div style="display:flex;gap:10px;margin-top:18px">${t ? '<button class="ghost" data-act="rvMore">A few more</button>' : ""}<button class="primary" data-act="rvExit" style="background:var(--accent);flex:1">Done</button></div>
        <button class="linkbtn" data-act="rvDecks" style="margin:16px auto 0;display:block">Choose decks</button>
      </div></div>`;
    }
    const q = x.q, col = ck(q._cat.color), order = optionOrder(q);
    const opts = order.map((o, pos) => {
      const sel = RV.sel.includes(pos), good = q.type === "mc" ? q.answer === o : (q.answers || []).includes(o);
      let b = "var(--border)", bg = "var(--surface)";
      if (sel && !RV.fb) { b = col; bg = tint(q._cat.color, 14); }
      if (RV.fb && good) { b = "var(--ok)"; bg = "var(--okBg)"; }
      if (RV.fb && sel && !good) { b = "var(--bad)"; bg = "var(--badBg)"; }
      return `<button class="opt" data-act="rvPick" data-pos="${pos}" style="border-color:${b};background:${bg}"><span class="box ${q.type === "mc" ? "mc" : "multi"}" style="border-color:${sel ? col : "var(--border2)"};background:${sel ? col : "transparent"}">${sel ? '<span class="dot"></span>' : ""}</span><span>${esc(q.options[o])}</span></button>`;
    }).join("");
    const ok = RV.fb === "ok", n = RV.right + RV.back;
    const fb = RV.fb ? `<div class="fb fbpop" style="background:${ok ? "var(--okBg)" : "var(--badBg)"};border:1px solid ${ok ? "var(--ok)" : "var(--bad)"};margin-bottom:18px">${ok ? I.check("var(--ok)") : I.x("var(--bad)")}<div><div style="font-weight:bold;color:${ok ? "var(--ok)" : "var(--bad)"};margin-bottom:4px">${ok ? "Correct!" : RV.idk ? "No problem. Here's how it works:" : "Not quite"}</div><div class="dim" style="font-size:14px;line-height:1.6">${esc(q.explanation || "")}</div></div></div>` : "";
    const btn = RV.fb ? `<button class="primary" data-act="rvNext" style="background:var(--accent)">Next →</button>`
      : `<div style="display:flex;gap:10px"><button class="ghost" data-act="rvIdk">I don't know</button><button class="primary" data-act="rvSubmit" style="background:${RV.sel.length ? "var(--accent)" : "var(--border)"};color:${RV.sel.length ? "#fff" : "var(--muted)"};flex:1" ${RV.sel.length ? "" : "disabled"}>Submit Answer</button></div>`;
    return `<div class="wrap${RV.sel.length || RV.fb ? "" : " rv"}">${head(`<span class="rv-tools"></span>${typeof lessonBtn === "function" ? lessonBtn(q) : ""}`)}
      <div class="progressbar" style="margin-bottom:14px"><div style="width:${n / RV.total * 100}%;background:var(--accent)"></div></div>
      <div class="card" style="cursor:default;margin-bottom:14px">
        <div class="rv-from" style="color:${col}">${esc(x.deck.cls)} · ${esc(x.deck.title)}${x.nu ? " · new" : x.again ? " · again" : ""}</div>
        <div style="font-size:18px;line-height:1.5">${esc(q.question)}</div>${typeof qFig === "function" ? qFig(q) : ""}
      </div>
      <div style="display:grid;gap:10px;margin-bottom:16px">${opts}</div>${fb}<div>${btn}</div></div>`;
  }
  function decksHtml() {
    const d = load();
    return `<div style="font-size:18px;font-weight:bold;margin-bottom:4px">Decks in Today's review</div><div class="muted" style="font-size:13px;margin-bottom:12px">Turn off any you're done with. Their scores stay exactly as they are.</div>
      <div class="rv-list">${decks().map(k => `<button class="rv-row" role="switch" aria-checked="${!isOff(d, k.id)}" data-act="rvToggle" data-id="${esc(k.id)}"><span><b>${esc(k.title)}</b><span class="muted">${esc(k.cls)}</span></span><i></i></button>`).join("")}</div>
      <button class="primary" data-act="closeModal" style="background:var(--accent);margin-top:14px">Done</button>`;
  }

  /* ---------- a quiet row at the bottom of the home screen ---------- */
  const _rvHome = viewHome;
  viewHome = function () {
    const html = _rvHome(), at = html.indexOf('<button class="hallbtn hallmini"');
    if (at < 0) return html;
    const row = `<button class="hallbtn hallmini rvmini" data-act="rvOpen"><span class="rv-ic" aria-hidden="true">↻</span><span style="flex:1;text-align:left"><b>Today's review</b><span class="muted"> · ${RV.busy ? "picking cards…" : "a few minutes, all decks"}</span></span><span style="color:var(--accent)">›</span></button>`;
    return html.slice(0, at) + row + html.slice(at);
  };
  const _rvRender = render;
  render = function () {
    _rvRender();
    if (S.screen !== "review") return;
    document.getElementById("app").innerHTML = viewReview();
    if (document.body.classList.contains("kbd")) paintNav();
  };
  BACK_ACTS.push("rvExit");
  document.addEventListener("click", ev => {
    const t = ev.target.closest("[data-act]"); if (!t) return;
    const act = t.dataset.act;
    if (act === "rvOpen") { sfx.tick(); start(false); if (RV.busy) render(); return; }
    if (act === "rvToggle") {
      const d = load(), id = t.dataset.id; d.off[id] = [isOff(d, id) ? 0 : 1, Date.now()]; save(d);
      sfx.select(); t.setAttribute("aria-checked", String(!isOff(d, id))); return;
    }
    if (S.screen !== "review") return;
    if (act === "rvExit") return leave();
    if (act === "rvDecks") { sfx.tick(); return showModal(decksHtml()); }
    if (act === "rvMore") { sfx.tick(); return start(true).then(() => { if (!RV.q.length) { RV.msg = "You're all caught up."; render(); } }); }
    if (act === "rvPick") {
      if (RV.fb) return; const pos = +t.dataset.pos, q = RV.q[RV.i].q;
      RV.sel = q.type === "mc" ? [pos] : RV.sel.includes(pos) ? RV.sel.filter(i => i !== pos) : RV.sel.concat(pos);
      sfx.select(); return render();
    }
    if (act === "rvSubmit") return submit();
    if (act === "rvIdk") { if (RV.fb) return; RV.idk = true; RV.sel = []; return submit(); }
    if (act === "rvNext") { RV.i++; if (RV.i < RV.q.length) aim(); sfx.tick(); render(); window.scrollTo(0, 0); }
  });

  const st = document.createElement("style");
  st.textContent = `
.rvmini { margin-bottom: 0; } .rvmini + .hallmini { margin-top: 10px; }
.rvmini:hover, .rvmini:focus-visible { border-color: color-mix(in srgb, var(--accent) 55%, var(--border)); }
.rv-ic { width: 26px; text-align: center; font-size: 19px; color: var(--accent); transition: transform .5s cubic-bezier(.2,.8,.2,1); }
@media (hover: hover) { .rvmini:hover .rv-ic { transform: rotate(180deg); } }
.rv-head { display: flex; align-items: center; gap: 10px; margin: 22px 0 14px; min-height: 34px; } .rv-head .eyebrow, .rv-head .lessonbtn { white-space: nowrap; }
.rv-from { font-size: 12.5px; font-weight: bold; margin-bottom: 9px; }
.rv-end { text-align: center; padding: 30px 20px; } .rv-big { font-size: 22px; font-weight: bold; }
.rv .card, .rv-end { animation: rvIn .28s cubic-bezier(.2,.8,.2,1) both; }
@keyframes rvIn { from { opacity: 0; transform: translateY(6px); } }
.rv-list { max-height: 50vh; overflow: auto; }
.rv-row { display: flex; align-items: center; gap: 12px; width: 100%; padding: 11px 2px; border: 0; border-bottom: 1px solid var(--border); background: none; color: var(--text); font: inherit; font-size: 14.5px; text-align: left; cursor: pointer; }
.rv-row > span { flex: 1; } .rv-row .muted { display: block; font-size: 12px; margin-top: 1px; }
.rv-row i { width: 40px; height: 24px; border-radius: 99px; background: var(--border2); position: relative; transition: background .2s; flex: none; }
.rv-row i::after { content: ""; position: absolute; width: 18px; height: 18px; left: 3px; top: 3px; border-radius: 50%; background: #fff; transition: transform .2s cubic-bezier(.2,.8,.2,1); }
.rv-row[aria-checked="true"] i { background: var(--accent); } .rv-row[aria-checked="true"] i::after { transform: translateX(16px); }
@media (prefers-reduced-motion: reduce) { .rv .card, .rv-end { animation: none; } .rv-ic { transition: none; } }`;
  document.head.appendChild(st);

  /* the home screen can draw before this file has loaded (a cached deck list arrives fast): draw it again with the row in */
  if (S.manifest && S.screen === "home" && !document.querySelector(".rvmini")) render();
})();
