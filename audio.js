/* ===================================================================
   audio.js: narrated lessons + overview tracks
   Optional per-set data:
     categories[i].lessons[j].audio = "audio/<class>/<id>.mp3", audioSecs = 245
     set.audio = [{ id, title, file, secs }]          (overview tracks)
   One shared <audio> element plays everything, so a track keeps going
   while you move around the deck. A mini bar at the bottom shows what's
   playing whenever its own player isn't on screen.
   Remembers playback speed (fc:audioSpeed) and where you left off in
   each track (fc:audioPos:<file>). Loaded after exam.js.
   Captions: tracks listed in captions.json have <track>.cc.json next to the
   mp3 ([start, end, line] cues, made by tools/audio/captions.py). CC turns a
   one-line caption bar on (fc:audioCC), Aa on that bar sizes it (fc:audioCCSize).
   =================================================================== */

const AUD = { el: null, file: null, title: "", sub: "" };
const SPEEDS = [1, 1.25, 1.5, 0.85];
function lsGet(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function audSpeed() { const s = lsGet("fc:audioSpeed", 1); return SPEEDS.includes(s) ? s : 1; }
function audFmt(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }

function audEl() {
  if (AUD.el) return AUD.el;
  const a = new Audio();
  a.preload = "metadata";
  a.addEventListener("timeupdate", () => { audPaint(); if (AUD.file && Math.floor(a.currentTime) % 5 === 0) lsSet("fc:audioPos:" + AUD.file, a.currentTime); });
  a.addEventListener("play", audPaint);
  a.addEventListener("pause", () => { if (AUD.file) lsSet("fc:audioPos:" + AUD.file, a.currentTime); audPaint(); });
  a.addEventListener("loadedmetadata", audPaint);
  a.addEventListener("ended", () => { if (AUD.file) lsSet("fc:audioPos:" + AUD.file, 0); audPaint(); });
  AUD.el = a;
  return a;
}
function audPlay(file, title, sub) {
  const a = audEl();
  if (AUD.file === file) { if (a.paused) a.play().catch(() => {}); else a.pause(); return; }
  if (AUD.file) lsSet("fc:audioPos:" + AUD.file, a.currentTime);
  AUD.file = file; AUD.title = title || ""; AUD.sub = sub || "";
  a.src = file;
  a.playbackRate = audSpeed();
  const pos = lsGet("fc:audioPos:" + file, 0);
  a.addEventListener("loadedmetadata", function once() {
    a.removeEventListener("loadedmetadata", once);
    if (pos > 3 && pos < a.duration - 5) a.currentTime = pos - 2;    // back up a hair so you catch the sentence
    a.playbackRate = audSpeed();
  });
  a.play().catch(() => {});
  if ("mediaSession" in navigator) {
    try { navigator.mediaSession.metadata = new MediaMetadata({ title: AUD.title, artist: AUD.sub || "Study Decks" }); } catch (e) {}
    try {
      navigator.mediaSession.setActionHandler("seekbackward", d => audSkip(AUD.file, -((d && d.seekOffset) || 10)));
      navigator.mediaSession.setActionHandler("seekforward", d => audSkip(AUD.file, (d && d.seekOffset) || 10));
    } catch (e) {}
  }
  audPaint();
}

/* ---------- player markup ---------- */
function audPlayer(file, title, sub, secs, big) {
  const playing = AUD.file === file && AUD.el && !AUD.el.paused;
  const cur = AUD.file === file && AUD.el ? AUD.el.currentTime : lsGet("fc:audioPos:" + file, 0);
  const dur = AUD.file === file && AUD.el && AUD.el.duration ? AUD.el.duration : secs || 0;
  return `<div class="au ${big ? "au-big" : ""} ${playing ? "on" : ""}" data-aud="${esc(file)}">
    <div class="au-ctl">
      <button class="au-skip" data-act="audSkip" data-by="-10" data-file="${esc(file)}" aria-label="Back 10 seconds" title="Back 10 seconds">${AU_BACK}</button>
      <button class="au-btn" data-act="audToggle" data-file="${esc(file)}" data-title="${esc(title)}" data-sub="${esc(sub || "")}" aria-label="${playing ? "Pause" : "Play"}">${playing ? AU_PAUSE : AU_PLAY}</button>
      <button class="au-skip" data-act="audSkip" data-by="10" data-file="${esc(file)}" aria-label="Forward 10 seconds" title="Forward 10 seconds">${AU_FWD}</button>
    </div>
    <div class="au-mid">
      <div class="au-t">${esc(title)}</div>
      <input class="au-range" type="range" min="0" max="${Math.round(dur) || 1}" step="1" value="${Math.round(cur)}" data-file="${esc(file)}" aria-label="Seek" data-nonav>
      <div class="au-time"><span class="au-cur">${audFmt(cur)}</span><span>${audFmt(dur)}</span></div>
    </div>
    <div class="au-side">
      <button class="au-sp" data-act="audSpeed" title="Playback speed">${audSpeed()}x</button>
      ${ccHas(file) ? `<button class="au-cc ${ccOn() ? "on" : ""}" data-act="audCC" aria-pressed="${ccOn()}" title="Captions">CC</button>` : ""}
    </div>
  </div>`;
}
const AU_PLAY = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>';
const AU_BACK = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 3.5v4h4"/><text x="12" y="15.6" text-anchor="middle" font-size="8.5" font-weight="700" fill="currentColor" stroke="none" font-family="system-ui,sans-serif">10</text></svg>';
const AU_FWD = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 3.5v4h-4"/><text x="12" y="15.6" text-anchor="middle" font-size="8.5" font-weight="700" fill="currentColor" stroke="none" font-family="system-ui,sans-serif">10</text></svg>';
/* jump back or ahead. If that track isn't the one loaded, just move its saved spot so play picks up there */
function audSkip(file, by) {
  const a = AUD.el;
  if (a && AUD.file === file) {
    const end = a.duration || Infinity;
    a.currentTime = Math.max(0, Math.min(end - 0.5, a.currentTime + by));
    if (AUD.file) lsSet("fc:audioPos:" + AUD.file, a.currentTime);
    return audPaint();
  }
  const box = document.querySelector(`.au[data-aud="${CSS.escape(file)}"]`);
  const r = box && box.querySelector(".au-range");
  const max = r ? +r.max : Infinity;
  const pos = Math.max(0, Math.min(max, lsGet("fc:audioPos:" + file, 0) + by));
  lsSet("fc:audioPos:" + file, pos + (pos > 3 ? 2 : 0));   // audPlay backs up 2s on resume, so add them here
  if (r) r.value = Math.round(pos);
  const c = box && box.querySelector(".au-cur"); if (c) c.textContent = audFmt(pos);
}
const AU_PAUSE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1.2"/><rect x="13.5" y="5" width="4" height="14" rx="1.2"/></svg>';

/* live-update every player on screen without re-rendering the page */
function audPaint() {
  const a = AUD.el;
  document.querySelectorAll(".au").forEach(box => {
    const mine = a && box.dataset.aud === AUD.file;
    const playing = mine && !a.paused;
    box.classList.toggle("on", !!playing);
    const btn = box.querySelector(".au-btn");
    // only swap the icon when the state really changes: swapping it on every tick ate clicks that landed mid-swap
    if (btn) { const st = playing ? "pause" : "play"; if (btn.dataset.st !== st) { btn.dataset.st = st; btn.innerHTML = playing ? AU_PAUSE : AU_PLAY; btn.setAttribute("aria-label", playing ? "Pause" : "Play"); } }
    if (!mine) return;
    const r = box.querySelector(".au-range");
    if (r && a.duration) { r.max = Math.round(a.duration); if (!r._drag) r.value = Math.round(a.currentTime); }
    const c = box.querySelector(".au-cur"); if (c) c.textContent = audFmt(a.currentTime);
    const t = box.querySelectorAll(".au-time span")[1]; if (t && a.duration) t.textContent = audFmt(a.duration);
  });
  audMini();
  ccPaint();
}

/* is this track's full player actually on screen and usable right now?
   With a pop-up open, only a player inside the pop-up counts (the page behind is covered),
   and it has to be scrolled into view, not just somewhere in the page. */
function audFullInView() {
  const sel = `.au[data-aud="${CSS.escape(AUD.file)}"]`;
  const inModal = typeof modalOpen === "function" && modalOpen();
  const boxes = document.querySelectorAll((inModal ? "#overlay " : "#app ") + sel);
  const vh = window.innerHeight || document.documentElement.clientHeight;
  for (const box of boxes) {
    if (box.offsetParent === null) continue;
    const r = box.getBoundingClientRect();
    let top = 0, bot = vh;
    const sc = box.closest(".modal");
    if (sc) { const m = sc.getBoundingClientRect(); top = Math.max(top, m.top); bot = Math.min(bot, m.bottom); }
    if (r.bottom - 12 > top && r.top + 12 < bot) return true;
  }
  return false;
}
/* mini bar: shows whenever a track is going (or paused partway) and its full player isn't in view,
   on every screen and on top of pop-ups, so play/pause/rewind is always in reach */
function audMini() {
  let bar = document.getElementById("auMini");
  const a = AUD.el;
  const show = a && AUD.file && !a.ended && (a.currentTime > 0 || !a.paused) && !audFullInView();
  document.body.classList.toggle("aum-up", !!show);
  if (!show) { if (bar) bar.classList.remove("up"); return; }
  if (!bar) {
    bar = document.createElement("div"); bar.id = "auMini";
    document.body.appendChild(bar);
  }
  const p = a.duration ? (a.currentTime / a.duration) * 100 : 0;
  if (bar.dataset.file !== AUD.file || !bar.firstChild) {   // build once per track, then just update the bits that change
    bar.dataset.file = AUD.file;
    bar.innerHTML = `<div class="aum-fill"></div>
    <button class="au-skip" data-act="audSkip" data-by="-10" data-file="${esc(AUD.file)}" aria-label="Back 10 seconds">${AU_BACK}</button>
    <button class="au-btn" data-act="audToggle" data-file="${esc(AUD.file)}" aria-label="Play or pause"></button>
    <button class="au-skip" data-act="audSkip" data-by="10" data-file="${esc(AUD.file)}" aria-label="Forward 10 seconds">${AU_FWD}</button>
    <div class="aum-t"><b>${esc(AUD.title)}</b><span></span></div>
    <button class="aum-x" data-act="audStop" aria-label="Stop">✕</button>`;
  }
  bar.querySelector(".aum-fill").style.width = p + "%";
  const mb = bar.querySelector(".au-btn"), st = a.paused ? "play" : "pause";
  if (mb.dataset.st !== st) { mb.dataset.st = st; mb.innerHTML = a.paused ? AU_PLAY : AU_PAUSE; }
  bar.querySelector(".aum-t span").textContent = audFmt(a.currentTime) + " / " + audFmt(a.duration);
  requestAnimationFrame(() => bar.classList.add("up"));
}

/* ---------- events ---------- */
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-act]");
  if (!t) return;
  const act = t.dataset.act;
  if (act === "audToggle") { ev.stopPropagation(); return audPlay(t.dataset.file, t.dataset.title || AUD.title, t.dataset.sub || AUD.sub); }
  if (act === "audSkip") { ev.stopPropagation(); return audSkip(t.dataset.file, +t.dataset.by); }
  if (act === "audSpeed") {
    const s = SPEEDS[(SPEEDS.indexOf(audSpeed()) + 1) % SPEEDS.length];
    lsSet("fc:audioSpeed", s);
    if (AUD.el) AUD.el.playbackRate = s;
    document.querySelectorAll(".au-sp").forEach(b => b.textContent = s + "x");
    return;
  }
  if (act === "audCC") {
    ev.stopPropagation();
    lsSet("fc:audioCC", !ccOn());
    document.querySelectorAll(".au-cc").forEach(b => { b.classList.toggle("on", ccOn()); b.setAttribute("aria-pressed", ccOn()); });
    return ccPaint();
  }
  if (act === "audCCSize") { ev.stopPropagation(); lsSet("fc:audioCCSize", (ccSize() + 1) % CC_SIZES.length); return ccPaint(true); }
  if (act === "audStop") { if (AUD.el) { AUD.el.pause(); lsSet("fc:audioPos:" + AUD.file, AUD.el.currentTime); } AUD.file = null; return audMini(); }
}, true);
document.addEventListener("input", ev => {
  const r = ev.target.closest && ev.target.closest(".au-range");
  if (!r) return;
  r._drag = true;
  const c = r.closest(".au").querySelector(".au-cur"); if (c) c.textContent = audFmt(+r.value);
});
document.addEventListener("change", ev => {
  const r = ev.target.closest && ev.target.closest(".au-range");
  if (!r) return;
  r._drag = false;
  const f = r.dataset.file;
  if (AUD.file !== f) { lsSet("fc:audioPos:" + f, +r.value + 2); const box = r.closest(".au"); const b = box.querySelector(".au-btn"); return audPlay(f, b.dataset.title, b.dataset.sub); }
  AUD.el.currentTime = +r.value;
});
// keep arrow keys / Enter from the app's keyboard nav off the slider
document.addEventListener("keydown", ev => { if (ev.target.classList && ev.target.classList.contains("au-range")) ev.stopPropagation(); }, true);
// Space plays/pauses the narration when a player is around, instead of falling through to whatever button the keyboard nav has highlighted (like Reset)
document.addEventListener("keydown", ev => {
  if (ev.key !== " ") return;
  const tg = ev.target;
  if (tg && (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA" || tg.isContentEditable)) return;
  if (typeof modalOpen === "function" && modalOpen()) return;
  if (typeof S !== "undefined" && ["battle", "map", "quiz", "exam", "shuffle"].includes(S.screen)) return;
  const onPage = document.querySelector("#app .au");
  const mini = document.querySelector("#auMini.up");
  if (!onPage && !mini) return;
  ev.preventDefault(); ev.stopPropagation();
  if (ev.repeat) return;
  if (AUD.file && (mini || document.querySelector(`#app .au[data-aud="${CSS.escape(AUD.file)}"]`))) return audPlay(AUD.file, AUD.title, AUD.sub);
  const b = onPage.querySelector(".au-btn");   // nothing loaded yet: start the first player on the page
  audPlay(b.dataset.file, b.dataset.title, b.dataset.sub);
}, true);

/* ---------- captions ---------- */
const CC = { list: null, cues: {}, file: null, line: -1 };
const CC_SIZES = [15, 18, 22, 27];
function ccOn() { return lsGet("fc:audioCC", false) === true; }
function ccSize() { const n = lsGet("fc:audioCCSize", 1); return n >= 0 && n < CC_SIZES.length ? n : 1; }
function ccHas(file) { return !!(CC.list && CC.list.has(file)); }
fetch("captions.json").then(r => r.ok ? r.json() : []).then(l => {
  CC.list = new Set(Array.isArray(l) ? l : []);
  if (CC.list.size && typeof S !== "undefined" && document.querySelector("#app .au")) render();   // add the CC buttons
}).catch(() => { CC.list = new Set(); });
function ccCues(file) {
  if (CC.cues[file] !== undefined) return CC.cues[file];
  CC.cues[file] = null;   // loading
  fetch(file.replace(/\.mp3$/, ".cc.json")).then(r => r.ok ? r.json() : []).then(c => { CC.cues[file] = Array.isArray(c) ? c : []; ccPaint(); })
    .catch(() => { CC.cues[file] = []; });
  return null;
}
/* one line at a time, along the bottom; sits just above the mini player when that's up */
function ccPaint(sizeOnly) {
  let bar = document.getElementById("auCC");
  const a = AUD.el;
  const live = a && AUD.file && !a.ended && (a.currentTime > 0 || !a.paused);
  const cues = live && ccOn() && ccHas(AUD.file) ? ccCues(AUD.file) : null;
  document.body.classList.toggle("cc-up", !!(cues && cues.length));
  if (!cues || !cues.length) { if (bar) { bar.classList.remove("up"); CC.line = -1; } return; }
  if (!bar) {
    bar = document.createElement("div"); bar.id = "auCC"; bar.setAttribute("aria-live", "off");
    bar.innerHTML = `<div class="cc-line"></div><button class="cc-aa" data-act="audCCSize" aria-label="Caption size" title="Caption size"><small>A</small>A</button>`;
    document.body.appendChild(bar);
  }
  bar.style.setProperty("--cc", CC_SIZES[ccSize()] + "px");
  bar.classList.toggle("over", !!document.querySelector("#auMini.up"));
  const t = a.currentTime + 0.12;   // a hair early reads better than a hair late
  let i = CC.line;
  if (!(cues[i] && cues[i][0] <= t && (cues[i + 1] ? cues[i + 1][0] > t : true))) {
    let lo = 0, hi = cues.length - 1; i = 0;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (cues[m][0] <= t) { i = m; lo = m + 1; } else hi = m - 1; }
  }
  const el = bar.querySelector(".cc-line");
  if (CC.file !== AUD.file || i !== CC.line) {
    CC.file = AUD.file; CC.line = i;
    el.textContent = cues[i][0] <= t ? cues[i][2] : "";
    el.classList.remove("in"); void el.offsetWidth; el.classList.add("in");
  }
  if (!sizeOnly) requestAnimationFrame(() => bar.classList.add("up"));
}

/* ---------- hooks ---------- */
const _audBaseLesson = viewLesson;
viewLesson = function () {
  const html = _audBaseLesson();
  const hit = findLesson(S.lessonId);
  if (!hit || !hit.l.audio) return html;
  const anchor = '<div class="card ls-body"';
  const i = html.indexOf(anchor);
  if (i < 0) return html;
  const player = `<div class="au-wrap">${audPlayer(hit.l.audio, hit.l.title, hit.c.category, hit.l.audioSecs, true)}</div>`;
  return html.slice(0, i) + player + html.slice(i);
};
const _audBasePeek = lessonPeekHtml;
lessonPeekHtml = function (id) {
  const html = _audBasePeek(id);
  const hit = findLesson(id);
  if (!html || !hit || !hit.l.audio) return html;
  // docked at the bottom of the pop-up so play/pause stays in reach while you scroll the reading
  return html + `<div class="pk-au">${audPlayer(hit.l.audio, hit.l.title, hit.c.category, hit.l.audioSecs)}</div>`;
};
const _audBaseSetHome = viewSetHome;
viewSetHome = function () {
  const html = _audBaseSetHome();
  const tracks = S.set.audio || [];
  const nLessons = S.set.categories.reduce((n, c) => n + catLessons(c).filter(l => l.audio).length, 0);
  if (!tracks.length) return html;
  const block = `<div class="eyebrow" style="margin:0 0 10px">🎧 Listen</div>
    <div class="au-list">${tracks.map(t => audPlayer(t.file, t.title, S.set.class, t.secs)).join("")}</div>
    ${nLessons ? `<div class="muted" style="font-size:12px;margin:-4px 0 20px">Every 📖 lesson page also has its own narrated track at the top.</div>` : ""}`;
  const anchor = '<div class="eyebrow" style="margin-bottom:10px">Quiz by chapter</div>';
  const i = html.indexOf(anchor);
  return i < 0 ? html : html.slice(0, i) + block + html.slice(i);
};
// scrolling the page or a pop-up can move the full player out of view (or back), so re-check then
let _audScrollRaf = 0;
function audScrollCheck() {
  if (_audScrollRaf || !AUD.file) return;
  _audScrollRaf = requestAnimationFrame(() => { _audScrollRaf = 0; audMini(); });
}
window.addEventListener("scroll", audScrollCheck, { capture: true, passive: true });
window.addEventListener("resize", audScrollCheck, { passive: true });
// pop-ups open and close without a render, so watch the overlay too
new MutationObserver(audScrollCheck).observe(document.getElementById("overlay") || document.body, { childList: true });
const _audBaseRender = render;
render = function () { _audBaseRender(); audPaint(); };

(function () {
  const st = document.createElement("style");
  st.id = "audio-css";
  st.textContent = `
.au { display: flex; align-items: center; gap: 12px; background: var(--surface); border: 1.5px solid var(--border); border-radius: 14px; padding: 10px 12px; margin-bottom: 8px; transition: border-color .25s, box-shadow .25s; }
.au.on { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accBg); }
.au-big { margin-bottom: 14px; }
.au-wrap { animation: auIn .35s cubic-bezier(.22,.8,.3,1) both; }
@keyframes auIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.au-btn { flex: 0 0 42px; width: 42px; height: 42px; border-radius: 50%; border: none; background: var(--accent); color: var(--bg); display: grid; place-items: center; cursor: pointer; padding: 0; transition: transform .15s cubic-bezier(.175,.885,.32,1.275); }
.au-btn:active { transform: scale(.9); }
.au-btn svg { margin-left: 1px; }
.au.on .au-btn { animation: auPulse 2.4s ease-in-out infinite; }
@keyframes auPulse { 0%,100% { box-shadow: 0 0 0 0 var(--accBg); } 50% { box-shadow: 0 0 0 7px transparent; } }
@media (prefers-reduced-motion: reduce) { .au.on .au-btn, .au-wrap { animation: none; } }
.au-ctl { flex: 0 0 auto; display: flex; align-items: center; gap: 2px; }
.au-skip { flex: 0 0 32px; width: 32px; height: 32px; border-radius: 50%; border: none; background: transparent; color: var(--dim); display: grid; place-items: center; cursor: pointer; padding: 0; transition: color .15s, transform .15s cubic-bezier(.175,.885,.32,1.275); }
.au-skip:hover { color: var(--accent); }
.au-skip:active { transform: scale(.88); }
#auMini .au-skip { flex-basis: 30px; width: 30px; height: 30px; }
@media (max-width: 380px) { .au { gap: 8px; } .au-skip { flex-basis: 28px; width: 28px; height: 28px; } }
.au-mid { flex: 1; min-width: 0; }
.au-t { font-size: 13.5px; font-weight: bold; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 4px; }
.au-range { width: 100%; height: 18px; margin: 0; accent-color: var(--accent); cursor: pointer; background: transparent; }
.au-time { display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }
.au-side { flex: 0 0 auto; display: flex; flex-direction: column; align-items: stretch; gap: 5px; }
.au-cc { background: var(--surface2); border: 1px solid var(--border); color: var(--dim); border-radius: 999px; padding: 3px 10px; font-size: 11px; font-weight: 700; letter-spacing: .5px; cursor: pointer; font-family: inherit; transition: background .2s, color .2s, border-color .2s; }
.au-cc.on { background: var(--accent); border-color: var(--accent); color: var(--bg); }
.au-sp { flex: 0 0 auto; background: var(--surface2); border: 1px solid var(--border); color: var(--dim); border-radius: 999px; padding: 6px 10px; font-size: 12px; cursor: pointer; font-family: inherit; min-width: 50px; }
.au-list { margin-bottom: 14px; }
.pk-au { position: sticky; bottom: -22px; z-index: 2; margin: 14px -20px -22px; padding: 10px 20px 14px; background: var(--surface); border-top: 1px solid var(--border); box-shadow: 0 -10px 18px -12px var(--shadow); }
.pk-au .au { margin-bottom: 0; }
#auMini { position: fixed; left: 50%; bottom: 14px; transform: translate(-50%, 140%); width: min(560px, calc(100% - 24px)); display: flex; align-items: center; gap: 12px;
  background: var(--surface); border: 1.5px solid var(--accent); border-radius: 16px; padding: 8px 10px; box-shadow: 0 10px 30px var(--shadow); z-index: 9995; overflow: hidden;
  transition: transform .4s cubic-bezier(.22,.8,.3,1); }
#auMini.up { transform: translate(-50%, 0); }
#auMini .au-btn { flex-basis: 36px; width: 36px; height: 36px; }
.aum-fill { position: absolute; left: 0; bottom: 0; height: 3px; background: var(--accent); transition: width .3s linear; }
.aum-t { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 12.5px; }
.aum-t b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.aum-t span { color: var(--muted); font-size: 11px; font-variant-numeric: tabular-nums; }
body.aum-up #app { padding-bottom: 76px; }
body.aum-up .modalbg { padding-bottom: 86px; }
body.aum-up .modal.wide { max-height: calc(100vh - 120px); }
#auCC { position: fixed; left: 50%; bottom: 14px; transform: translate(-50%, 12px); opacity: 0; pointer-events: none; width: min(640px, calc(100% - 24px)); display: flex; align-items: center; gap: 6px;
  padding: 10px 8px 10px 16px; border-radius: 16px; color: #fff; background: rgba(12, 14, 20, .62); -webkit-backdrop-filter: blur(14px) saturate(1.3); backdrop-filter: blur(14px) saturate(1.3);
  border: 1px solid rgba(255,255,255,.14); box-shadow: 0 10px 30px rgba(0,0,0,.28); z-index: 9994; transition: transform .4s cubic-bezier(.22,.8,.3,1), opacity .3s ease, bottom .4s cubic-bezier(.22,.8,.3,1); }
#auCC.up { transform: translate(-50%, 0); opacity: 1; pointer-events: auto; }
#auCC.over { bottom: 84px; }
.cc-line { flex: 1; min-width: 0; font-size: var(--cc, 18px); line-height: 1.3; font-weight: 600; text-align: center; text-shadow: 0 1px 2px rgba(0,0,0,.4); min-height: 1.3em; }
.cc-line.in { animation: ccIn .28s ease-out both; }
@keyframes ccIn { from { opacity: 0; transform: translateY(3px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .cc-line.in { animation: none; } #auCC { transition: opacity .2s; } }
.cc-aa { flex: 0 0 auto; align-self: flex-start; background: rgba(255,255,255,.12); border: 1px solid rgba(255,255,255,.18); color: #fff; border-radius: 10px; padding: 4px 8px; font: 700 14px/1 system-ui, sans-serif; cursor: pointer; }
.cc-aa small { font-size: 10px; margin-right: 1px; }
body.cc-up #app { padding-bottom: 150px; }
.aum-x { background: none; border: none; color: var(--muted); font-size: 15px; cursor: pointer; padding: 6px 8px; }
`;
  document.head.appendChild(st);
})();
