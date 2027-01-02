/* qtools.js - question-time tools: a small scientific calculator and the deck's equation sheet.
   - 🧮 and 📄 buttons sit next to the star on every question (Quiz, Shuffle, Battle, map
     questions, practice exam). 📄 only shows when the deck has an equation sheet (set.exam.sheet).
   - Both open as floating cards outside #app, so answering, re-renders and battles never close them.
     Drag them by the top bar; each remembers its spot (localStorage "fc:qtools"). Nothing here
     touches progress, battle saves or the exam record.
   - Also keeps battle nameplates inside the arena (long boss names used to run off the edge).
   Loaded after every screen script so its render hook runs last. */

(function () {
  const KEY = "fc:qtools";
  let mem = {};
  try { mem = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { mem = {}; }
  const remember = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) {} };
  const QSCREENS = ["quiz", "shuffle", "battle", "map", "exam", "review"];

  /* ---------- math: a tiny parser (no eval) ---------- */
  const FN = {
    sin: x => Math.sin(toRad(x)), cos: x => Math.cos(toRad(x)), tan: x => Math.tan(toRad(x)),
    asin: x => fromRad(Math.asin(x)), acos: x => fromRad(Math.acos(x)), atan: x => fromRad(Math.atan(x)),
    log: x => Math.log10(x), ln: x => Math.log(x), sqrt: x => Math.sqrt(x),
  };
  const NAMES = ["asin", "acos", "atan", "sqrt", "sin", "cos", "tan", "log", "ans", "ln", "pi", "e"];
  const toRad = x => mem.rad ? x : x * Math.PI / 180;
  const fromRad = x => mem.rad ? x : x * 180 / Math.PI;
  function tokenize(src) {
    const s = src.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/π/g, "pi").replace(/√/g, "sqrt")
      .replace(/sin⁻¹/g, "asin").replace(/cos⁻¹/g, "acos").replace(/tan⁻¹/g, "atan").replace(/²/g, "^2").replace(/\s+/g, "");
    const out = []; let i = 0;
    while (i < s.length) {
      const c = s[i];
      const num = /^(\d+\.?\d*|\.\d+)(E[+-]?\d+)?/i.exec(s.slice(i));
      if (num) { out.push({ t: "n", v: parseFloat(num[0]) }); i += num[0].length; continue; }
      const rest = s.slice(i).toLowerCase();
      const name = NAMES.find(n => rest.startsWith(n));     // longest names first, so "2πe" and "esin(30)" read right
      if (name) {
        if (FN[name]) out.push({ t: "f", v: name });
        else out.push({ t: "n", v: name === "pi" ? Math.PI : name === "e" ? Math.E : (mem.ans || 0) });
        i += name.length; continue;
      }
      if ("+-*/^()".includes(c)) { out.push({ t: c }); i++; continue; }
      throw new Error("?");
    }
    return out;
  }
  function evaluate(src) {
    const tk = tokenize(src); let p = 0;
    const peek = () => tk[p], take = () => tk[p++];
    const startsFactor = x => x && (x.t === "n" || x.t === "f" || x.t === "(");
    function expr() { let v = term(); while (peek() && (peek().t === "+" || peek().t === "-")) { const o = take().t, r = term(); v = o === "+" ? v + r : v - r; } return v; }
    function term() {
      let v = unary();
      for (;;) {
        const x = peek();
        if (x && (x.t === "*" || x.t === "/")) { take(); const r = unary(); v = x.t === "*" ? v * r : v / r; }
        else if (startsFactor(x)) v *= power();          // 2π, 3(4), 2sin(30)
        else return v;
      }
    }
    function unary() { if (peek() && peek().t === "-") { take(); return -unary(); } if (peek() && peek().t === "+") { take(); return unary(); } return power(); }
    function power() { const b = atom(); if (peek() && peek().t === "^") { take(); return Math.pow(b, unary()); } return b; }
    function atom() {
      const x = take();
      if (!x) throw new Error("?");
      if (x.t === "n") return x.v;
      if (x.t === "f") { const a = atom(); return FN[x.v](a); }
      if (x.t === "(") { const v = expr(); if (peek() && peek().t === ")") take(); return v; }   // a missing ")" is forgiven
      throw new Error("?");
    }
    const v = expr();
    if (p < tk.length) throw new Error("?");
    return v;
  }
  const SUP = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
  function fmt(v) {
    if (!isFinite(v)) return isNaN(v) ? "Not a number" : (v > 0 ? "∞" : "−∞");
    if (Math.abs(v) < 1e-12) return "0";
    const a = Math.abs(v);
    if (a >= 1e10 || a < 1e-5) {
      const [m, e] = v.toExponential(5).split("e");
      return m.replace(/\.?0+$/, "") + " × 10" + String(+e).split("").map(ch => SUP[ch] || ch).join("");
    }
    return String(+v.toPrecision(11));
  }
  window.qtEvaluate = evaluate;          // for quick checks from the console

  /* ---------- floating cards ---------- */
  function place(el, id) {
    const pos = mem[id + "Pos"];
    const w = el.offsetWidth, h = el.offsetHeight;
    let x = pos ? pos.x : window.innerWidth - w - 18, y = pos ? pos.y : (id === "calc" ? 70 : 90);
    x = Math.max(6, Math.min(window.innerWidth - w - 6, x)); y = Math.max(6, Math.min(window.innerHeight - 50, y));
    el.style.left = x + "px"; el.style.top = y + "px";
  }
  function draggable(el, id) {
    const bar = el.querySelector(".qt-bar");
    bar.addEventListener("pointerdown", ev => {
      if (ev.target.closest("button")) return;
      ev.preventDefault();
      const r = el.getBoundingClientRect(), dx = ev.clientX - r.left, dy = ev.clientY - r.top;
      bar.setPointerCapture(ev.pointerId); el.classList.add("dragging");
      const move = e => { el.style.left = Math.max(6 - r.width + 60, Math.min(window.innerWidth - 60, e.clientX - dx)) + "px"; el.style.top = Math.max(0, Math.min(window.innerHeight - 40, e.clientY - dy)) + "px"; };
      const up = () => {
        bar.removeEventListener("pointermove", move); bar.removeEventListener("pointerup", up); bar.removeEventListener("pointercancel", up);
        el.classList.remove("dragging");
        mem[id + "Pos"] = { x: parseInt(el.style.left), y: parseInt(el.style.top) }; remember();
      };
      bar.addEventListener("pointermove", move); bar.addEventListener("pointerup", up); bar.addEventListener("pointercancel", up);
    });
    // keys typed in a card never reach the app (Backspace would leave the screen, 1-4 would answer)
    el.addEventListener("keydown", ev => ev.stopPropagation());
  }
  function card(id, title, extraBar, body) {
    let el = document.getElementById("qt-" + id);
    if (el) { el.classList.remove("qt-out"); el.style.zIndex = ++zTop; return el; }
    el = document.createElement("div");
    el.id = "qt-" + id; el.className = "qt-card qt-" + id;
    el.innerHTML = `<div class="qt-bar"><span class="qt-grip" aria-hidden="true">⠿</span><b>${title}</b>${extraBar || ""}<button class="qt-x" aria-label="Close" title="Close">✕</button></div>${body}`;
    document.body.appendChild(el);
    el.style.zIndex = ++zTop;
    el.addEventListener("pointerdown", () => { el.style.zIndex = ++zTop; }, true);
    el.querySelector(".qt-x").addEventListener("click", () => closeCard(id));
    draggable(el, id); place(el, id);
    return el;
  }
  let zTop = 60;
  function closeCard(id) {
    const el = document.getElementById("qt-" + id); if (!el) return;
    el.classList.add("qt-out"); setTimeout(() => el.remove(), 180);
    if (typeof sfx !== "undefined" && sfx.tick) sfx.tick();
  }
  function toggle(id, open) {
    if (document.getElementById("qt-" + id) && !document.getElementById("qt-" + id).classList.contains("qt-out")) return closeCard(id);
    if (typeof sfx !== "undefined" && sfx.tick) sfx.tick();
    open();
  }

  /* ---------- calculator ---------- */
  const KEYS = [
    ["sin", "cos", "tan", "(", ")"],
    ["sin⁻¹", "cos⁻¹", "tan⁻¹", "log", "ln"],
    ["x²", "√", "^", "EE", "π"],
    ["7", "8", "9", "÷", "DEL"],
    ["4", "5", "6", "×", "AC"],
    ["1", "2", "3", "−", "ans"],
    ["0", ".", "e", "+", "="],
  ];
  const INSERT = { sin: "sin(", cos: "cos(", tan: "tan(", "sin⁻¹": "sin⁻¹(", "cos⁻¹": "cos⁻¹(", "tan⁻¹": "tan⁻¹(",
    log: "log(", ln: "ln(", "√": "√(", "x²": "²", EE: "E", ans: "ans" };
  function openCalc() {
    const keys = KEYS.map(r => r.map(k => {
      const cls = /^[0-9.]$/.test(k) ? "d" : k === "=" ? "eq" : (k === "AC" || k === "DEL") ? "clr" : /^[÷×−+^]$/.test(k) ? "op" : "fn";
      const label = k === "EE" ? "×10ⁿ" : k;
      return `<button class="qt-k ${cls}" data-k="${k}" title="${k === "EE" ? "Times ten to the power (type E)" : k}">${label}</button>`;
    }).join("")).join("");
    const el = card("calc", "Calculator",
      `<button class="qt-histbtn" title="Past calculations">History</button><button class="qt-mode" title="Angles in degrees or radians">${mem.rad ? "RAD" : "DEG"}</button>`,
      `<div class="qt-screen"><input class="qt-in" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="0" aria-label="Expression"><div class="qt-out-line" aria-live="polite"></div></div>
       <div class="qt-hist" hidden><div class="qt-hist-top"><span>Select any line to copy it. Tap ↵ to reuse an answer.</span><button class="qt-hist-clear">Clear</button></div><div class="qt-hist-list"></div></div>
       <div class="qt-keys">${keys}</div>`);
    const inp = el.querySelector(".qt-in"), outL = el.querySelector(".qt-out-line");
    const histBox = el.querySelector(".qt-hist"), histList = el.querySelector(".qt-hist-list");
    function drawHist() {
      const hs = mem.hist || [];
      histList.innerHTML = hs.length ? hs.map((x, i) => `<div class="qt-hrow"><span class="qt-hx">${esc(x.e)} = <b>${esc(x.r)}</b></span><button class="qt-huse" data-i="${i}" title="Use this answer">↵</button></div>`).join("")
        : `<div class="muted" style="padding:6px 2px;font-size:12px">Nothing yet. Answers show up here after you press =.</div>`;
    }
    const preview = () => {
      const v = inp.value.trim();
      if (!v) { outL.textContent = mem.ans !== undefined ? "ans = " + fmt(mem.ans) : ""; outL.classList.remove("err"); return; }
      try { outL.textContent = "= " + fmt(evaluate(v)); outL.classList.remove("err"); } catch (e) { outL.textContent = ""; }
    };
    const equals = () => {
      const v = inp.value.trim(); if (!v) return;
      try { const r = evaluate(v); mem.ans = r; mem.hist = [{ e: v, r: fmt(r) }].concat(mem.hist || []).slice(0, 30); remember(); drawHist(); outL.textContent = v + " ="; inp.value = fmt(r).replace(" × 10", "E").replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]/g, ch => ({ "⁻": "-", "⁰": 0, "¹": 1, "²": 2, "³": 3, "⁴": 4, "⁵": 5, "⁶": 6, "⁷": 7, "⁸": 8, "⁹": 9 })[ch]); el.classList.remove("shake"); }
      catch (e) { outL.textContent = "Check that one"; outL.classList.add("err"); el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); }
    };
    const insert = txt => {
      const a = inp.selectionStart ?? inp.value.length, b = inp.selectionEnd ?? inp.value.length;
      inp.value = inp.value.slice(0, a) + txt + inp.value.slice(b);
      const at = a + txt.length; inp.setSelectionRange(at, at); preview();
    };
    if (el.dataset.wired) { inp.focus(); return; }
    el.dataset.wired = "1";
    drawHist();
    el.querySelector(".qt-histbtn").addEventListener("click", ev => { histBox.hidden = !histBox.hidden; ev.target.classList.toggle("on", !histBox.hidden); });
    el.querySelector(".qt-hist-clear").addEventListener("click", () => { mem.hist = []; remember(); drawHist(); });
    histList.addEventListener("click", ev => {
      const u = ev.target.closest(".qt-huse"); if (!u) return;
      const x = (mem.hist || [])[+u.dataset.i]; if (!x) return;
      insert(x.r.replace(" × 10", "E").replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]/g, ch => ({ "⁻": "-", "⁰": 0, "¹": 1, "²": 2, "³": 3, "⁴": 4, "⁵": 5, "⁶": 6, "⁷": 7, "⁸": 8, "⁹": 9 })[ch]));
    });
    inp.addEventListener("input", preview);
    inp.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === "=") { ev.preventDefault(); equals(); } else if (ev.key === "Escape") closeCard("calc"); });
    el.querySelector(".qt-mode").addEventListener("click", ev => { mem.rad = !mem.rad; remember(); ev.target.textContent = mem.rad ? "RAD" : "DEG"; preview(); });
    el.querySelector(".qt-keys").addEventListener("pointerdown", ev => { if (ev.target.closest(".qt-k")) ev.preventDefault(); });   // keep the cursor in the box
    el.querySelector(".qt-keys").addEventListener("click", ev => {
      const b = ev.target.closest(".qt-k"); if (!b) return;
      const k = b.dataset.k;
      if (k === "=") equals();
      else if (k === "AC") { inp.value = ""; preview(); }
      else if (k === "DEL") {
        const a = inp.selectionStart ?? inp.value.length, z = inp.selectionEnd ?? a;
        if (a !== z) { inp.value = inp.value.slice(0, a) + inp.value.slice(z); inp.setSelectionRange(a, a); }
        else if (a > 0) { const m = /(sin⁻¹\(|cos⁻¹\(|tan⁻¹\(|sin\(|cos\(|tan\(|log\(|ln\(|√\(|ans)$/.exec(inp.value.slice(0, a)); const n = m ? m[0].length : 1; inp.value = inp.value.slice(0, a - n) + inp.value.slice(a); inp.setSelectionRange(a - n, a - n); }
        preview();
      }
      else insert(INSERT[k] || k);
      if (matchMedia("(pointer:fine)").matches) inp.focus();
    });
    preview();
    if (matchMedia("(pointer:fine)").matches) setTimeout(() => inp.focus(), 30);
  }

  /* ---------- equation sheet ---------- */
  function sheetOf() { return typeof sheetImgs === "function" && sheetImgs(S.set).length ? true : null; }   // real sheet pictures only
  function openSheet() {
    const sh = sheetOf(); if (!sh) return;
    const old = document.getElementById("qt-sheet");
    if (old && old.dataset.set !== S.set.id) old.remove();
    const el = card("sheet", "Equation sheet", "",
      `<div class="qt-sheet-body">${sheetImgsHtml(S.set)}<div class="muted" style="font-size:11.5px">Tap the sheet to zoom. Drag the corner to make this bigger.</div></div>`);
    el.dataset.set = S.set.id;
  }

  /* ---------- buttons next to the star ---------- */
  document.addEventListener("click", ev => {
    const t = ev.target.closest("[data-qt]"); if (!t) return;
    ev.preventDefault(); ev.stopPropagation();
    if (t.dataset.qt === "calc") toggle("calc", openCalc);
    else toggle("sheet", openSheet);
  }, true);

  function addButtons() {
    if (!S.set || !QSCREENS.includes(S.screen)) return;
    const star = document.querySelector('#app .star[data-act="star"], #app .star[data-act="examFlag"], #app .rv-tools');
    if (!star || star.dataset.hide || star.parentElement.querySelector(".qt-btn")) return;
    const make = (kind, icon, tip) => { const b = document.createElement("button"); b.className = "qt-btn"; b.dataset.qt = kind; b.dataset.nonav = "1"; b.title = tip; b.setAttribute("aria-label", tip); b.textContent = icon; return b; };
    if (sheetOf()) star.before(make("sheet", "📄", "Equation sheet"));
    star.before(make("calc", "🧮", "Calculator"));
  }

  /* ---------- nameplates stay inside the arena ---------- */
  function fitPlates() {
    const arena = document.getElementById("arena"); if (!arena) return;
    const ar = arena.getBoundingClientRect(), pad = 6;
    arena.querySelectorAll(".nameplate").forEach(pl => {
      pl.style.translate = "";
      const r = pl.getBoundingClientRect();
      let dx = 0, dy = 0;
      if (r.right > ar.right - pad) dx = ar.right - pad - r.right;
      if (r.left + dx < ar.left + pad) dx = ar.left + pad - r.left;
      if (r.top < ar.top + pad) dy = ar.top + pad - r.top;
      if (arena.classList.contains("cx-mirror")) dx = -dx;    // the arena is flipped, so its x runs backwards
      if (dx || dy) pl.style.translate = `${Math.round(dx)}px ${Math.round(dy)}px`;
    });
  }

  const _qtBaseRender = render;
  render = function () {
    _qtBaseRender.apply(this, arguments);
    try { addButtons(); } catch (e) {}
    try { fitPlates(); requestAnimationFrame(fitPlates); setTimeout(fitPlates, 700); } catch (e) {}
    const sh = document.getElementById("qt-sheet");
    if (sh && (!S.set || sh.dataset.set !== S.set.id)) sh.remove();     // a different deck's sheet doesn't follow you
  };
  window.addEventListener("resize", () => { ["calc", "sheet"].forEach(id => { const el = document.getElementById("qt-" + id); if (el) place(el, id); }); fitPlates(); });

  /* ---------- look ---------- */
  const st = document.createElement("style");
  st.textContent = `
.qt-btn { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 30px; padding: 0; font-size: 15px; line-height: 1;
  border-radius: 999px; background: var(--surface); border: 1px solid var(--border2); color: var(--text); cursor: pointer;
  transition: transform .15s ease, border-color .2s ease; margin-right: 6px; vertical-align: middle; }
.qt-btn:hover { transform: translateY(-1px); border-color: var(--accent); }
.qt-card { position: fixed; z-index: 60; width: min(292px, calc(100vw - 16px)); color: var(--text);
  background: color-mix(in srgb, var(--surface) 82%, transparent); border: 1px solid var(--border2); border-radius: 16px;
  -webkit-backdrop-filter: blur(16px) saturate(1.3); backdrop-filter: blur(16px) saturate(1.3);
  box-shadow: 0 18px 44px rgba(0,0,0,.32), inset 0 1px 0 rgba(255,255,255,.08);
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; animation: qtIn .22s cubic-bezier(.2,.8,.2,1) both; }
.qt-card.qt-sheet { width: min(440px, calc(100vw - 16px)); resize: both; overflow: hidden; display: flex; flex-direction: column; min-width: 240px; min-height: 160px; }
.qt-card.qt-sheet .qt-sheet-body { flex: 1; max-height: none; }
.qt-card.qt-out { animation: qtOut .18s ease both; pointer-events: none; }
.qt-card.dragging { box-shadow: 0 24px 60px rgba(0,0,0,.4); transition: none; }
@keyframes qtIn { from { opacity: 0; transform: translateY(8px) scale(.97); } }
@keyframes qtOut { to { opacity: 0; transform: translateY(6px) scale(.97); } }
.qt-bar { display: flex; align-items: center; gap: 8px; padding: 9px 10px 7px 12px; cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
.qt-card.dragging .qt-bar { cursor: grabbing; }
.qt-bar b { font-size: 12px; letter-spacing: 1.6px; text-transform: uppercase; color: var(--muted); flex: 1; }
.qt-grip { color: var(--dim); font-size: 13px; }
.qt-x, .qt-mode { border: 1px solid var(--border2); background: var(--surface2); color: var(--text); border-radius: 999px; cursor: pointer; font: inherit; }
.qt-x { width: 26px; height: 26px; font-size: 12px; padding: 0; }
.qt-histbtn { border: 1px solid var(--border2); background: var(--surface2); color: var(--muted); border-radius: 999px; cursor: pointer; font: 700 11px ui-sans-serif, system-ui, sans-serif; padding: 4px 9px; }
.qt-histbtn.on { color: var(--accent); border-color: var(--accent); }
.qt-hist { margin: 0 10px 8px; border: 1px solid var(--border); border-radius: 11px; background: var(--bg); padding: 6px 8px; }
.qt-hist-top { display: flex; align-items: center; gap: 8px; font-size: 11px; color: var(--muted); margin-bottom: 4px; }
.qt-hist-top span { flex: 1; }
.qt-hist-clear { border: 0; background: none; color: var(--bad); font: 700 11px ui-sans-serif, system-ui, sans-serif; cursor: pointer; }
.qt-hist-list { max-height: 150px; overflow-y: auto; }
.qt-hrow { display: flex; align-items: center; gap: 6px; padding: 4px 0; border-top: 1px solid var(--border); }
.qt-hrow:first-child { border-top: 0; }
.qt-hx { flex: 1; font: 12.5px ui-monospace, "SF Mono", Menlo, Consolas, monospace; user-select: text; -webkit-user-select: text; overflow-wrap: anywhere; cursor: text; }
.qt-huse { border: 1px solid var(--border2); background: var(--surface2); color: var(--text); border-radius: 7px; width: 26px; height: 24px; cursor: pointer; padding: 0; }
.qt-mode { font-size: 11px; font-weight: 700; letter-spacing: 1px; padding: 4px 9px; color: var(--accent); }
.qt-screen { margin: 0 10px 8px; padding: 8px 10px; border-radius: 11px; background: var(--bg); border: 1px solid var(--border); }
.qt-in { width: 100%; border: 0; outline: none; background: transparent; color: var(--text); text-align: right;
  font: 600 20px/1.3 ui-monospace, "SF Mono", Menlo, Consolas, monospace; padding: 0; }
.qt-out-line { min-height: 17px; text-align: right; font: 13px ui-monospace, "SF Mono", Menlo, Consolas, monospace; color: var(--muted); overflow-wrap: anywhere; }
.qt-out-line.err { color: var(--bad); }
.qt-keys { display: grid; grid-template-columns: repeat(5, 1fr); gap: 5px; padding: 0 10px 11px; }
.qt-k { height: 34px; border-radius: 9px; border: 1px solid var(--border); background: var(--surface2); color: var(--text); cursor: pointer;
  font: 600 14px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; transition: transform .08s ease, background .15s ease; padding: 0; }
.qt-k.fn { font-size: 12px; color: var(--dim); }
.qt-k.op { color: var(--accent); font-size: 16px; }
.qt-k.clr { color: var(--bad); font-size: 12px; }
.qt-k.eq { background: var(--accent); color: var(--bg); border-color: transparent; font-size: 17px; }
.qt-k:hover { filter: brightness(1.12); }
.qt-k:active { transform: scale(.94); }
.qt-card.shake { animation: qtShake .3s ease; }
@keyframes qtShake { 25% { translate: -4px 0; } 75% { translate: 4px 0; } }
.qt-sheet-body { max-height: min(62vh, 520px); overflow: auto; padding: 0 12px 12px; }
.qt-card.qt-sheet:not([style*=height]) .qt-sheet-body { max-height: min(62vh, 520px); }
@media (prefers-reduced-motion: reduce) { .qt-card, .qt-card.qt-out { animation: none; } }
`;
  document.head.appendChild(st);
})();
