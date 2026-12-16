/* ===================== CONTROLLER SUPPORT =====================
   Xbox (and any "standard" layout) controller. Rides on the app's own
   keyboard system where it exists, and adds its own highlight for the
   places the keyboard never reached: popups, the settings tray, God
   mode, the calculator, figures, sliders, dropdowns and text boxes.

   A ............ select / press
   B ............ back / close
   X ............ star the question
   Y / Menu ..... open or close settings
   D-pad / left stick ... move (hold to walk on the map)
   Right stick .. scroll
   LB / RB ...... previous / next (on the map: the buttons around it)
   LT / RT ...... page up / page down
   View ......... hold for the big map, a quick tap goes back

   Nothing here does anything until a controller sends input, so mouse,
   touch and keyboard behave exactly as before.                        */
(function () {
  if (!("getGamepads" in navigator)) return;

  const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
  const DEAD = 0.45;               // stick has to be pushed about halfway before it counts as a direction
  const FIRST = 380, REPEAT = 120; // hold-to-repeat timing for menus (ms)
  const GP = { on: false, raf: 0, idx: null, prev: [], dir: null, dirNext: 0, walk: null,
    viewAt: 0, viewBig: false, el: null, layerKey: null, scrollBox: null, hinted: false, osk: null };
  const ARROW = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" };
  const EXTRA_BACK = ["examLeave", "twClose", "arcBack", "arcExit", "ptBack", "ptQuit", "toAdvMenu", "toAdvHero", "toAdvClass", "home2"];

  /* ---------- helpers ---------- */
  const $ = (q, r) => (r || document).querySelector(q);
  const $$ = (q, r) => Array.from((r || document).querySelectorAll(q));
  function visible(el) {
    if (!el || !el.isConnected || el.closest("[hidden],[inert]")) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity < 0.05) return false;
    }
    return true;
  }
  const screen = () => (typeof S !== "undefined" ? S.screen : "");
  const isText = el => !!el && (el.tagName === "TEXTAREA" || el.isContentEditable || (el.tagName === "INPUT" && !/^(checkbox|radio|range|button|submit|color|file|hidden)$/i.test(el.type)));
  const typing = () => isText(document.activeElement) && !(GP.el && GP.el !== document.activeElement && GP.el.isConnected) && !(document.querySelector("#app .kbfocus") && !GP.el);
  const inApp = el => !!el && !!el.closest("#app, #auMini");
  const sound = n => { try { sfx[n](); } catch (e) {} };

  function key(k, type) {
    const a = document.activeElement;
    const t = a && a !== document.body ? a : document.body;
    t.dispatchEvent(new KeyboardEvent(type || "keydown", { key: k, code: k === " " ? "Space" : k, bubbles: true, cancelable: true }));
  }
  const tap = k => { key(k, "keydown"); key(k, "keyup"); };

  function press(el) {
    if (!el) return;
    if (el.tagName === "SELECT") return cycleSelect(el, 1);
    if (el.tagName === "INPUT" && el.type === "range") return nudge(el, 1);
    if (isText(el)) return openOsk(el);
    if (el.tagName === "INPUT" && /^(checkbox|radio)$/i.test(el.type)) return el.click();
    if (el.tagName === "LABEL") { const inp = el.control || $("input, select", el); if (inp) return press(inp); }
    if (el.tagName === "SUMMARY") { el.parentElement.open = !el.parentElement.open; return; }
    el.click();
  }
  function nudge(el, d) {
    const min = el.min === "" ? 0 : +el.min, max = el.max === "" ? 100 : +el.max, step = +el.step || 1;
    const s = Math.max(step, Math.round((max - min) / 20 / step) * step);
    const v = Math.min(max, Math.max(min, +el.value + d * s));
    if (v === +el.value) return;
    el.value = v;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    sound("tick");
  }
  function cycleSelect(el, d) {
    const n = el.options.length; if (!n) return;
    let i = el.selectedIndex;
    for (let k = 0; k < n; k++) { i = (i + d + n) % n; if (!el.options[i].disabled) break; }
    el.selectedIndex = i;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    sound("tick");
  }
  function rumble(ms, w) {
    const p = GP.idx != null && navigator.getGamepads()[GP.idx];
    const a = p && p.vibrationActuator;
    if (a && a.playEffect) a.playEffect("dual-rumble", { duration: ms, weakMagnitude: w, strongMagnitude: w * 0.4 }).catch(() => {});
  }

  /* ---------- highlight + moving it by screen position ---------- */
  function paint(el) {
    $$(".padfocus").forEach(x => x !== el && x.classList.remove("padfocus"));
    GP.el = el || null;
    GP.sig = el ? sig(el) : null;
    if (!el) return;
    document.body.classList.add("kbd");
    $$(".kbfocus").forEach(x => x.classList.remove("kbfocus"));
    el.classList.add("padfocus");
    try { el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" }); } catch (e) {}
  }
  // remembers which button was highlighted, so it can be found again after the screen redraws
  const sig = el => (el.dataset.act || el.dataset.gm || el.dataset.bag || el.dataset.k || el.dataset.id || el.tagName) + "|" + JSON.stringify(Object.assign({}, el.dataset)).replace(/"padfocus"/g, "") + "|" + (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30);
  function refind(list) {
    if (!GP.sig) return null;
    return list.find(x => sig(x) === GP.sig) || list.find(x => sig(x).split("|")[0] === GP.sig.split("|")[0] && sig(x).split("|")[1] === GP.sig.split("|")[1]) || null;
  }
  function geoMove(list, cur, dir) {
    if (!list.length) return null;
    if (!cur || !list.includes(cur)) return list[0];
    const cr = cur.getBoundingClientRect(), cx = cr.left + cr.width / 2, cy = cr.top + cr.height / 2;
    let best = null, bestScore = Infinity;
    list.forEach(el => {
      if (el === cur) return;
      const r = el.getBoundingClientRect();
      const dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
      const along = dir === "down" ? dy : dir === "up" ? -dy : dir === "right" ? dx : -dx;
      // sideways distance counts the gap between the two boxes, so a wide card right below still wins
      const gap = (a0, a1, b0, b1) => Math.max(0, Math.max(a0, b0) - Math.min(a1, b1));
      const across = dir === "down" || dir === "up" ? Math.min(Math.abs(dx), gap(cr.left, cr.right, r.left, r.right)) : Math.min(Math.abs(dy), gap(cr.top, cr.bottom, r.top, r.bottom));
      if (along < 6) return;
      const s = along + across * 2.4;
      if (s < bestScore) { bestScore = s; best = el; }
    });
    if (best) return best;
    const i = list.indexOf(cur), fwd = dir === "down" || dir === "right";
    return list[(i + (fwd ? 1 : -1) + list.length) % list.length];
  }
  const FOCUSABLE = "button, [data-act], [data-gm], [data-bag], [data-qt], [data-fz], a[href], input:not([type=hidden]), select, textarea, summary, [role=button]";
  function collect(roots) {
    const out = [];
    roots.forEach(r => { if (r.matches(FOCUSABLE)) out.push(r); $$(FOCUSABLE, r).forEach(el => out.push(el)); });
    return out.filter((el, i) => out.indexOf(el) === i && !el.disabled && el.getAttribute("aria-disabled") !== "true" && visible(el) &&
      !el.classList.contains("au-range") && !el.classList.contains("ex-dot") && el.id !== "mapcv" &&
      !(el.tagName === "INPUT" && el.type === "file") &&
      el.dataset.act !== "modalbg" &&
      !(el.parentElement && el.parentElement.closest("button, a[href], summary, [role=button]")));   // a button inside a button: the outer one counts
  }

  /* ---------- layers: whatever sits on top owns the controller ----------
     find() returns the layer's root element(s) or null. close() runs on B.   */
  const LAYERS = [];
  window.GP_LAYER = (find, close, opts) => LAYERS.push(Object.assign({ find, close }, opts || {}));
  function topLayer() {
    for (const L of LAYERS) {
      let r = null;
      try { r = L.find(); } catch (e) { r = null; }
      if (!r) continue;
      const roots = (Array.isArray(r) ? r : [r]).filter(Boolean);
      if (roots.some(visible)) return { L, roots };
    }
    return null;
  }
  const layerItems = t => collect(t.roots);
  function firstOf(t, list) {
    if (t.L.first) { const f = t.L.first(list); if (f) return f; }
    // a yes / cancel choice starts on Cancel, so a double press never deletes or resets anything
    const safe = list.find(x => x.tagName === "BUTTON" && /^\s*(cancel|not now|keep|no\b|stay)/i.test(x.textContent));
    if (safe && list.length > 1) return safe;
    return list.find(x => x.classList.contains("primary") || x.classList.contains("fk-go")) ||
      list.find(x => !/fk-x|qt-x|rd-x|fk-gear/.test(x.className) && x.id !== "sdGear" && x.dataset.gm !== "close") || list[0];
  }

  /* ---------- #app: the app's own keyboard nav plus what it skips ---------- */
  function appExtras() {
    const q = "#app [data-act][data-nonav], #app [data-bag], #app [data-qt], #app button.fig-img, #app details > summary, #app a[href], " +
      "#app input:not([type=hidden]), #app select, #app textarea, #auMini.up [data-act]";
    return collect($$(q)).filter(el => !(el.tagName === "INPUT" && el.closest("label") && el.closest("#app")) || true)
      .map(el => (el.tagName === "INPUT" && /^(checkbox|radio)$/.test(el.type) && el.closest("label")) ? el.closest("label") : el)
      .filter((el, i, a) => a.indexOf(el) === i && !/chamTone|chamLock|setTheme|themeMenu/.test(el.dataset.act || ""));
  }
  const coreItems = () => (typeof navItems === "function" ? navItems() : []);
  function appList() {
    const base = coreItems();
    return base.concat(appExtras().filter(el => !base.includes(el)));
  }
  function appCurrent() {
    if (GP.el && GP.el.isConnected && inApp(GP.el)) return GP.el;
    return $("#app .kbfocus") || null;
  }
  function appFocus(el) {
    const ci = coreItems().indexOf(el);
    if (ci >= 0) { paint(null); S.navIdx = ci; S.navEl = el; paintNav(); }
    else { $$("#app .kbfocus").forEach(x => x.classList.remove("kbfocus")); paint(el); }
  }
  function appMove(dir) {
    document.body.classList.add("kbd");
    const cur = appCurrent();
    const next = geoMove(appList(), cur, dir);
    if (!next || next === cur) return;
    appFocus(next); sound("nav");
  }
  function appPress() {
    document.body.classList.add("kbd");
    const cur = appCurrent();
    if (!cur) { const l = appList(); if (l[0]) appFocus(l[0]); return; }   // first press just shows where you are
    if (GP.el === cur) return press(cur);
    if (isBackBtn(cur) && cur !== S.navEl) { appStart(); return; }
    tap("Enter");                                    // the app's own Enter logic (it knows about back buttons)
  }
  const isBackBtn = x => x.classList.contains("backbtn") || (typeof BACK_ACTS !== "undefined" ? BACK_ACTS : []).concat(EXTRA_BACK).includes(x.dataset.act);
  function appStart() {
    if (typing() && inApp(document.activeElement) && document.activeElement !== GP.el) document.activeElement.blur();   // boxes that grab focus on their own (hero name)
    const cur = appCurrent();
    if (cur && !isBackBtn(cur) && cur === S.navEl) return;     // you already moved somewhere
    const l = coreItems();
    const f = l.find(x => x.classList.contains("primary") && !isBackBtn(x)) || l.find(x => !isBackBtn(x) && x.dataset.act !== "star");
    if (f) appFocus(f);
  }
  function appBack() {
    const acts = (typeof BACK_ACTS !== "undefined" ? BACK_ACTS : []).concat(EXTRA_BACK);
    const b = $$("#app .backbtn").concat(acts.map(a => $(`#app [data-act="${a}"]`))).find(x => x && visible(x));
    paint(null);
    if (b) b.click(); else tap("Backspace");
  }

  /* ---------- the map: hold to walk, LB / RB for the buttons around it ---------- */
  function mapWalking() {
    if (screen() !== "map" || topLayer() || GP.osk) return false;
    if (typeof mapBusy === "function" && mapBusy()) return false;
    return true;
  }
  function setWalk(dir) {
    const k = dir ? ARROW[dir] : null;
    if (k === GP.walk) return;
    if (GP.walk) key(GP.walk, "keyup");
    GP.walk = k;
    if (k) key(k, "keydown");
  }
  function mapCycle(d) {
    const list = appList().sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return (ra.top - rb.top) || (ra.left - rb.left); });
    if (!list.length) return;
    const i = list.indexOf(GP.el);
    const next = list[i < 0 ? (d > 0 ? 0 : list.length - 1) : (i + d + list.length) % list.length];
    $$("#app .kbfocus").forEach(x => x.classList.remove("kbfocus"));
    paint(next); sound("nav");
  }

  /* ---------- button actions ---------- */
  function onMove(dir) {
    if (typing()) { document.activeElement.blur(); if (dir === "left" || dir === "right") return; }
    const t = topLayer();
    if ((dir === "left" || dir === "right") && GP.el && GP.el.isConnected && GP.el.type === "range") return nudge(GP.el, dir === "right" ? 1 : -1);
    if (t) {
      const list = layerItems(t);
      const cur = list.includes(GP.el) ? GP.el : null;
      const next = cur ? geoMove(list, cur, dir) : firstOf(t, list);
      if (next && next !== cur) { paint(next); sound("nav"); }
      return;
    }
    appMove(dir);
  }
  function onA() {
    if (typing()) return openOsk(document.activeElement);
    const t = topLayer();
    if (t) {
      const list = layerItems(t);
      if (!list.includes(GP.el)) { const f = firstOf(t, list); if (f) paint(f); return; }
      return press(GP.el);
    }
    if (mapWalking()) { if (GP.el && GP.el.isConnected && inApp(GP.el)) return press(GP.el); return tap("Enter"); }
    appPress();
  }
  function onB() {
    if (typing()) return document.activeElement.blur();
    const t = topLayer();
    if (t) { if (t.L.back) return t.L.back(t.roots); paint(null); return t.L.close ? t.L.close(t.roots) : tap("Escape"); }
    if (GP.el && screen() === "map" && mapWalking()) return paint(null);      // drop the HUD highlight first
    if (screen() === "map" && S.mapDlg) { const c = $('#app [data-act="mapDlgClose"]'); if (c) return c.click(); }
    if (screen() === "home") return;
    appBack();
  }
  function onX() {
    if (GP.osk) return oskType(" ");
    const st = $$("#app [data-act='star'], #app [data-act='examFlag']").find(visible);
    if (st) st.click();
  }
  function onMenu() {
    if (GP.osk) return oskDone();
    const g = $("#sdGear");
    if (!g) return;
    paint(null); g.click();
    setTimeout(() => { const t = topLayer(); if (t) { const f = firstOf(t, layerItems(t)); if (f) paint(f); } }, 280);
  }
  function onShoulder(d) {
    if (GP.el && GP.el.isConnected && GP.el.type === "range") return nudge(GP.el, d);
    if (GP.el && GP.el.isConnected && GP.el.tagName === "SELECT") return cycleSelect(GP.el, d);
    if (GP.osk) return d < 0 ? oskBack() : oskType(" ");
    if (mapWalking()) return mapCycle(d);
    onMove(d > 0 ? "right" : "left");
  }
  function findScroll(roots) {
    for (const r of roots) {
      if (canScroll(r)) return r;
      const inner = $$("*", r).find(canScroll);
      if (inner) return inner;
      for (let n = r.parentElement; n && n !== document.body; n = n.parentElement) if (canScroll(n)) return n;
    }
    return null;
  }
  function canScroll(n) {
    const cs = getComputedStyle(n);
    return (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 4) || (/(auto|scroll)/.test(cs.overflowX) && n.scrollWidth > n.clientWidth + 4);
  }
  function scrollBy(x, y) {
    const box = GP.scrollBox && GP.scrollBox.isConnected ? GP.scrollBox : (document.scrollingElement || document.documentElement);
    box.scrollBy({ left: x, top: y, behavior: "auto" });
  }

  /* ---------- on-screen keyboard (for names and codes) ---------- */
  const ROWS = ["1234567890", "qwertyuiop", "asdfghjkl'", "zxcvbnm-.@"];
  function openOsk(input) {
    closeOsk();
    const box = document.createElement("div");
    box.className = "padosk";
    box.innerHTML = `<div class="po-top"><span class="po-val"></span></div>` +
      ROWS.map(r => `<div class="po-row">${[...r].map(c => `<button data-k="${c}">${c}</button>`).join("")}</div>`).join("") +
      `<div class="po-row"><button data-k="shift" class="po-w">⇧ Shift</button><button data-k=" " class="po-sp">Space</button><button data-k="back" class="po-w">⌫</button><button data-k="done" class="po-w po-ok">Done</button></div>
      <div class="po-hint"><i class="pb a">A</i>type <i class="pb b">B</i>delete <i class="pb">X</i>space <i class="pb">☰</i>done</div>`;
    document.body.appendChild(box);
    GP.osk = { input, box, shift: false };
    input.blur();
    box.addEventListener("click", ev => {
      const b = ev.target.closest("[data-k]"); if (!b) return;
      const k = b.dataset.k;
      if (k === "shift") { GP.osk.shift = !GP.osk.shift; return oskPaint(); }
      if (k === "back") return oskBack();
      if (k === "done") return oskDone();
      oskType(GP.osk.shift ? k.toUpperCase() : k);
      if (GP.osk && GP.osk.shift) { GP.osk.shift = false; oskPaint(); }
    });
    oskPaint();
    requestAnimationFrame(() => box.classList.add("on"));
    paint($('[data-k="q"]', box));
  }
  function oskPaint() {
    const o = GP.osk; if (!o) return;
    const masked = o.input.type === "password" ? "•".repeat(o.input.value.length) : o.input.value;
    $(".po-val", o.box).textContent = masked || o.input.placeholder || "";
    $(".po-val", o.box).classList.toggle("ph", !o.input.value);
    $$("[data-k]", o.box).forEach(b => { if (b.dataset.k.length === 1 && b.dataset.k !== " ") b.textContent = o.shift ? b.dataset.k.toUpperCase() : b.dataset.k; });
    $('[data-k="shift"]', o.box).classList.toggle("on", o.shift);
  }
  function setVal(v) {
    const o = GP.osk, inp = o.input;
    const max = inp.maxLength > 0 ? inp.maxLength : 1e9;
    inp.value = v.slice(0, max);
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    oskPaint(); sound("tick");
  }
  const oskType = c => GP.osk && setVal(GP.osk.input.value + c);
  const oskBack = () => GP.osk && GP.osk.input.value && setVal(GP.osk.input.value.slice(0, -1));   // B only deletes; Done / Menu / View close it
  function oskDone() {
    const o = GP.osk; if (!o) return;
    const inp = o.input;
    inp.dispatchEvent(new Event("change", { bubbles: true }));
    closeOsk();
    if (inp.dataset.enter) { const b = $(`#app [data-act="${inp.dataset.enter}"]`); if (b) return b.click(); }
    paint(inp.isConnected && visible(inp) ? inp : null);
  }
  function closeOsk() {
    const o = GP.osk; if (!o) return;
    GP.osk = null; paint(null);
    o.box.classList.remove("on");
    setTimeout(() => o.box.remove(), 260);
  }

  /* ---------- polling ---------- */
  function pad() {
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    if (GP.idx != null && list[GP.idx] && list[GP.idx].connected) return list[GP.idx];
    for (const p of list) if (p && p.connected) { GP.idx = p.index; return p; }
    GP.idx = null; return null;
  }
  const down = (p, i) => { const b = p.buttons[i]; return !!b && (b.pressed || b.value > 0.5); };
  function stickDir(p) {
    if (down(p, B.UP)) return "up"; if (down(p, B.DOWN)) return "down";
    if (down(p, B.LEFT)) return "left"; if (down(p, B.RIGHT)) return "right";
    const x = p.axes[0] || 0, y = p.axes[1] || 0;
    if (Math.max(Math.abs(x), Math.abs(y)) < DEAD) return null;
    return Math.abs(x) > Math.abs(y) ? (x > 0 ? "right" : "left") : (y > 0 ? "down" : "up");
  }

  function loop() {
    GP.raf = 0;
    const p = pad();
    if (!p) { setWalk(null); GP.prev = []; return; }
    const now = performance.now();
    const cur = p.buttons.map((_, i) => down(p, i));
    const hit = i => cur[i] && !GP.prev[i];
    if (!GP.on && (cur.some(Boolean) || p.axes.some(a => Math.abs(a) > DEAD))) { wake(); GP.prev = cur; GP.raf = requestAnimationFrame(loop); return; }

    if (GP.on) {
      // follow the screen: when the top layer changes, move the highlight into it
      const t = topLayer();
      const lk = t ? t.roots[0] : (GP.osk ? GP.osk.box : document.getElementById("app"));
      if (lk !== GP.layerKey) {
        GP.layerKey = lk;
        GP.scrollBox = t ? findScroll(t.roots) : null;
        if (t) { paint(null); GP.firstAt = now + (t.L.delay || 140); }     // let it finish opening, then pick a starting spot
        else if (GP.el && !inApp(GP.el) && !(GP.osk && GP.osk.box.contains(GP.el))) paint(null);
      }
      // a new screen: start on its first real choice instead of the back arrow
      const scr = screen();
      if (scr !== GP.scr) { GP.scr = scr; GP.scrAt = now + 160; }
      if (GP.scrAt && now >= GP.scrAt) { GP.scrAt = 0; if (!t && !GP.osk && !mapWalking()) appStart(); }
      if (GP.firstAt && now >= GP.firstAt) { GP.firstAt = 0; if (t && !layerItems(t).includes(GP.el)) { const f = firstOf(t, layerItems(t)); if (f) paint(f); } }
      if (GP.el && !GP.el.isConnected) {                // redrawn: find the same button again
        const keep = GP.sig;
        const back = t ? refind(layerItems(t)) : (inApp(GP.el) ? null : refind(appList()));
        if (back) paint(back); else { GP.el = null; GP.sig = keep; if (t) { const l = layerItems(t), f = refind(l) || firstOf(t, l); if (f) paint(f); } }
      }
      if (!t && !GP.scrollBox && GP.el) GP.scrollBox = null;

      const dir = stickDir(p);
      if (mapWalking() && !typing()) {
        if (dir && GP.el) paint(null);               // start walking: drop the HUD highlight
        setWalk(dir); GP.dir = dir;
      } else {
        setWalk(null);
        if (dir !== GP.dir) { GP.dir = dir; if (dir) { onMove(dir); GP.dirNext = now + FIRST; } }
        else if (dir && now >= GP.dirNext) { onMove(dir); GP.dirNext = now + REPEAT; }
      }

      if (hit(B.A)) onA();
      if (hit(B.B)) { if (GP.osk) oskBack(); else onB(); }
      if (hit(B.X)) onX();
      if (hit(B.Y) || hit(B.MENU)) onMenu();
      if (hit(B.LB)) onShoulder(-1);
      if (hit(B.RB)) onShoulder(1);
      if (hit(B.LT)) scrollBy(0, -innerHeight * 0.8);
      if (hit(B.RT)) scrollBy(0, innerHeight * 0.8);

      // View: hold for the big map on the map screen, a quick tap goes back
      if (hit(B.VIEW)) { GP.viewAt = now; GP.viewBig = false; }
      if (cur[B.VIEW] && !GP.viewBig && now - GP.viewAt > 220 && screen() === "map" && typeof bigMap === "function") { GP.viewBig = true; bigMap(true, "pad"); }
      if (!cur[B.VIEW] && GP.prev[B.VIEW]) { if (GP.viewBig) { if (typeof bigMap === "function") bigMap(false); } else if (GP.osk) closeOsk(); else onB(); GP.viewBig = false; }

      // right stick scrolls
      const rx = p.axes[2] || 0, ry = p.axes[3] || 0;
      const sp = v => Math.abs(v) > 0.2 ? Math.sign(v) * v * v * 24 : 0;
      if (sp(rx) || sp(ry)) scrollBy(sp(rx), sp(ry));
    }
    GP.prev = cur;
    GP.raf = requestAnimationFrame(loop);
  }

  function wake() {
    GP.on = true;
    document.body.classList.add("kbd", "pad");
    const t = topLayer();
    if (t) { const f = firstOf(t, layerItems(t)); if (f) paint(f); }
    else if (!$("#app .kbfocus") && typeof paintNav === "function" && !mapWalking()) paintNav();
    if (!GP.hinted) { GP.hinted = true; hint(); }
  }
  function sleep() { GP.on = false; setWalk(null); paint(null); closeOsk(); document.body.classList.remove("pad"); }
  const start = () => { if (!GP.raf) GP.raf = requestAnimationFrame(loop); };
  // the mouse or a finger takes over: hide the controller highlight until the pad is used again
  document.addEventListener("pointerdown", ev => { if (GP.on && ev.isTrusted && !(GP.osk && GP.osk.box.contains(ev.target))) { GP.on = false; paint(null); document.body.classList.remove("pad"); } }, true);
  window.addEventListener("gamepadconnected", start);
  window.addEventListener("gamepaddisconnected", () => { if (!pad()) sleep(); });
  window.addEventListener("blur", () => setWalk(null));
  setInterval(() => { if (!GP.raf && pad()) start(); }, 1000);   // some browsers only report a controller after its first press

  /* ---------- "controller ready" card ---------- */
  function hint() {
    let seen = false; try { seen = localStorage.getItem("sd:padHint") === "1"; } catch (e) {}
    const h = document.createElement("div");
    h.className = "padhint";
    h.innerHTML = seen ? `<span class="pdi">🎮</span><span>Controller ready</span>`
      : `<span class="pdi">🎮</span><span><b>Controller ready</b><small><i class="pb a">A</i>select <i class="pb b">B</i>back <i class="pb">☰</i>settings <i class="pb">⧉</i>hold for big map</small></span>`;
    document.body.appendChild(h);
    requestAnimationFrame(() => h.classList.add("on"));
    setTimeout(() => { h.classList.remove("on"); setTimeout(() => h.remove(), 500); }, seen ? 1800 : 4500);
    try { localStorage.setItem("sd:padHint", "1"); } catch (e) {}
  }

  /* ---------- a gentle buzz for right and wrong answers ---------- */
  if (typeof celebrate === "function") {
    const _cel = celebrate;
    celebrate = function (ok) { if (GP.on) rumble(ok ? 70 : 160, ok ? 0.25 : 0.5); return _cel.apply(this, arguments); };
  }

  /* ---------- layers, topmost first ---------- */
  // on-screen keyboard
  GP_LAYER(() => GP.osk && GP.osk.box, () => oskBack(), { first: l => l.find(x => x.dataset.k === "q") });
  // the shared kit's panels (Look, flags, sliders)
  GP_LAYER(() => $$(".fk-sheet, .fk-panel, .fk-dock, .fk-aimbar").filter(visible).slice(-1)[0] || null,
    r => { const x = $(".fk-x, .fk-dx, .fk-aimx", r[0]); if (x) x.click(); else tap("Escape"); });
  // figure viewer
  GP_LAYER(() => $$(".figbox").filter(visible).slice(-1)[0] || null,
    r => { const x = $('[data-fz="close"]', r[0]); if (x) x.click(); else tap("Escape"); },
    { first: l => l.find(x => x.dataset.fz === "zoom") });
  // God mode panel
  GP_LAYER(() => (typeof GM !== "undefined" && GM.open) ? $("#gmLayer") : null,
    () => { if (typeof gmClose === "function") gmClose(); }, { first: l => l.find(x => x.dataset.gm !== "close") });
  // popups
  GP_LAYER(() => { const o = $("#overlay"); return o && o.firstElementChild ? ($(".modal", o) || o.firstElementChild) : null; },
    () => { if (typeof closeModal === "function") closeModal(); });
  // the settings tray under the gear
  GP_LAYER(() => {
    const bar = $(".fk-bar.open");
    if (!bar) return null;
    const parts = [$(".fk-tray", bar) || bar];
    const tok = $(".fk-tok-float"); if (tok && visible(tok)) parts.push(tok);
    const g = $("#sdGear"); if (g) parts.push(g);
    return parts;
  }, () => { const g = $("#sdGear"); if (g) g.click(); }, { first: l => l.find(x => x.dataset.id === "look") || l.find(x => x.id !== "sdGear") });
  // tower floor picker
  GP_LAYER(() => $("#app .tw-pick"), () => { const x = $('#app [data-act="twClose"]'); if (x) x.click(); },
    { delay: 560, first: l => l.find(x => x.classList.contains("cur")) || l.find(x => x.dataset.act === "twGo") });
  // map: help card and choice dialogs
  GP_LAYER(() => (screen() === "map" && S.mapHelpOpen) ? $("#app .maphelp") : null, () => { const b = $('#app [data-act="mapHelpOk"]'); if (b) b.click(); });
  GP_LAYER(() => (screen() === "map" && S.mapDlg && S.mapDlg.actions && !S.mapQ) ? $("#app .mapdlg") : null,
    () => { const b = $('#app [data-act="mapDlgClose"]'); if (b) b.click(); });
  // calculator / equation sheet cards: they float over the question, so the question stays reachable too
  GP_LAYER(() => { const c = $$(".qt-card:not(.qt-out)").filter(visible); return c.length ? c.concat(coreItems()) : null; },
    r => { const c = r.filter(x => x.matches && x.matches(".qt-card, #qt-calc, #qt-sheet")).slice(-1)[0]; const x = c && $(".qt-x", c); if (x) x.click(); },
    { first: l => l.find(x => x.closest("#qt-calc, #qt-sheet, .qt-card") && !x.classList.contains("qt-x")) });

  /* ---------- look ---------- */
  const st = document.createElement("style");
  st.textContent = `
body.kbd .padfocus { outline: 2px solid var(--accent); outline-offset: 3px; border-radius: 12px; }
body.pad .padfocus, body.pad .kbfocus { box-shadow: 0 0 0 6px color-mix(in srgb, var(--accent) 18%, transparent); transition: box-shadow .2s ease; }
body.pad, body.pad * { cursor: none !important; }
input[type=range].padfocus { outline-offset: 6px; }
.padhint { position: fixed; left: 50%; bottom: max(22px, env(safe-area-inset-bottom)); z-index: 99999; display: flex; gap: 12px; align-items: center;
  padding: 12px 18px; border-radius: 16px; color: var(--text); pointer-events: none;
  background: color-mix(in srgb, var(--surface) 78%, transparent); border: 1px solid color-mix(in srgb, var(--text) 12%, transparent);
  -webkit-backdrop-filter: blur(14px) saturate(1.3); backdrop-filter: blur(14px) saturate(1.3); box-shadow: 0 18px 50px -24px #000;
  opacity: 0; transform: translate(-50%, 14px) scale(.97); transition: opacity .45s ease, transform .5s cubic-bezier(.22,.8,.3,1); }
.padhint.on { opacity: 1; transform: translate(-50%, 0) scale(1); }
.padhint .pdi { font-size: 22px; }
.padhint b { display: block; font-size: 14.5px; }
.padhint small, .po-hint { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: center; margin-top: 4px; font-size: 12px; color: var(--muted); }
.pb { display: inline-grid; place-items: center; min-width: 18px; height: 18px; padding: 0 3px; margin-right: 3px; border-radius: 9px; font: bold 10.5px system-ui, sans-serif; font-style: normal;
  background: color-mix(in srgb, var(--text) 14%, transparent); color: var(--text); }
.pb.a { background: #3fae49; color: #fff; } .pb.b { background: #e0413a; color: #fff; }
.padosk { position: fixed; left: 50%; bottom: max(18px, env(safe-area-inset-bottom)); z-index: 99998; width: min(620px, calc(100vw - 24px)); box-sizing: border-box;
  padding: 14px; border-radius: 20px; display: grid; gap: 7px; color: var(--text);
  background: color-mix(in srgb, var(--surface) 82%, transparent); border: 1px solid color-mix(in srgb, var(--text) 12%, transparent);
  -webkit-backdrop-filter: blur(16px) saturate(1.3); backdrop-filter: blur(16px) saturate(1.3); box-shadow: 0 24px 60px -24px #000;
  opacity: 0; transform: translate(-50%, 20px); transition: opacity .3s ease, transform .4s cubic-bezier(.22,.8,.3,1); }
.padosk.on { opacity: 1; transform: translate(-50%, 0); }
.po-top { padding: 10px 14px; border-radius: 12px; background: var(--surface2); border: 1.5px solid var(--border2); min-height: 24px; font-size: 18px; font-weight: bold; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.po-val.ph { color: var(--muted); font-weight: normal; }
.po-row { display: flex; gap: 6px; }
.po-row button { flex: 1; min-width: 0; height: 40px; border-radius: 10px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: 600 16px system-ui, sans-serif; transition: transform .12s, background .2s; }
.po-row button.padfocus { background: color-mix(in srgb, var(--accent) 22%, var(--surface)); transform: translateY(-1px); }
.po-row .po-w { flex: 1.6; font-size: 14px; } .po-row .po-sp { flex: 4; font-size: 14px; }
.po-row .on { background: color-mix(in srgb, var(--accent) 30%, var(--surface)); }
.po-row .po-ok { background: var(--accent); color: #111; }
.po-hint { justify-content: center; margin-top: 2px; }
@media (prefers-reduced-motion: reduce) { .padhint, .padosk { transition: opacity .3s; transform: translate(-50%, 0); } }
`;
  document.head.appendChild(st);

  start();
})();
