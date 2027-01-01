/* ===================================================================
   app.js — boot, routing, screens, events
   Loaded last; calls boot() at the bottom.
   =================================================================== */

/* ===================== SET METADATA CACHE =====================
   Question totals per deck so the class screen can draw real progress
   bars before you have ever opened a deck. Cached in localStorage and
   refreshed in the background.                                        */
function metaKey(setId) { return "fc:meta:" + setId; }
function loadMeta(setId) {
  if (S.meta[setId]) return S.meta[setId];
  try {
    const raw = localStorage.getItem(metaKey(setId));
    if (raw) return (S.meta[setId] = JSON.parse(raw));
  } catch (e) {}
  return null;
}
function storeMeta(set) {
  const m = { total: 0, cats: {}, ids: [] };
  set.categories.forEach(c => {
    m.cats[c.category] = c.questions.length;
    m.total += c.questions.length;
    c.questions.forEach(q => m.ids.push(q.id));
  });
  S.meta[set.id] = m;
  try { localStorage.setItem(metaKey(set.id), JSON.stringify(m)); } catch (e) {}
  return m;
}
async function prefetchMeta() {
  const jobs = [];
  (S.manifest.classes || []).forEach(c => (c.sets || []).forEach(s => {
    if (loadMeta(s.id)) return;
    jobs.push(loadSetFile(s.file)
      .then(set => { set.id = set.id || s.id; storeMeta(set); })
      .catch(() => {}));
  }));
  if (!jobs.length) return;
  await Promise.all(jobs);
  render();
}

/* Deck-level tallies straight from stored progress + cached meta. */
function deckStats(setId) {
  const p = peekProgress(setId);
  const m = loadMeta(setId);
  let correct = 0, incorrect = 0;
  const ids = m ? m.ids : Object.keys(p.results || {});
  ids.forEach(id => {
    const r = p.results[id];
    if (r === "correct") correct++;
    else if (r === "incorrect") incorrect++;
  });
  const total = m ? m.total : ids.length;
  return { correct, incorrect, total, seen: correct + incorrect, hasMeta: !!m };
}

/* ===================== BOOT ===================== */
async function boot() {
  applyTheme();
  try {
    const res = await fetch(MANIFEST_URL, { cache: "no-cache" });
    if (!res.ok) throw new Error("manifest " + res.status);
    S.manifest = await res.json();
    MyDecks.attach(S.manifest);
    migrateV2();
  } catch (e) {
    document.getElementById("app").innerHTML =
      '<div class="wrap"><div class="empty">Couldn\'t load <code>sets/manifest.json</code>.<br><br>' +
      'If you opened the file directly, use a local server or GitHub Pages —<br>browsers block fetch() on file:// URLs.<br><br>' +
      '<span class="muted">' + esc(e.message) + "</span></div></div>";
    return;
  }
  render();
  prefetchMeta();
  Acct.boot();
}

async function openSet(cls, setMeta) {
  let set;
  try { set = await loadSetFile(setMeta.file); } catch (e) { alert("Couldn't open that deck. " + (e.message || "")); return; }
  set.id = set.id || setMeta.id;
  set._color = setMeta.color || cls.color;
  set._storyId = storyForDeck(setMeta);
  set._deckTitle = cls.name + " · " + setMeta.title;
  S.set = set;
  storeMeta(set);
  progress = loadProgress(set.id);
  S.high = progress.high || 0;
  settings.lastSet = { classId: cls.id, setId: setMeta.id };
  saveSettings();
  rollChameleon();
  S.screen = "setHome";
  S.navIdx = 0;
  render();
}

/* ===================== ROUTER ===================== */
function render() {
  const el = document.getElementById("app");
  let html = "";
  if (S.screen === "home") html = viewHome();
  else if (S.screen === "classView") html = viewClass();
  else if (S.screen === "setHome") html = viewSetHome();
  else if (S.screen === "grid") html = viewQuizGrid();
  else if (S.screen === "quiz") html = viewQuiz();
  else if (S.screen === "shuffle") html = viewShuffle();
  else if (S.screen === "battle") html = viewBattle();
  else if (S.screen === "advMenu") html = viewAdvMenu();
  else if (S.screen === "advClass") html = viewAdvClass();
  else if (S.screen === "advHero") html = viewAdvHero();
  else if (S.screen === "advName") html = viewAdvName();
  else if (S.screen === "advIntro") html = viewAdvIntro();
  else if (S.screen === "hall") html = viewHall();
  else if (S.screen === "map") html = viewMap();
  else if (S.screen === "make") html = viewMake();
  el.innerHTML = topbar() + html + (S.menuOpen ? themeMenu() : "");
  mountSprites();
  if (document.body.classList.contains("kbd")) paintNav();
}
function goto(screen) { S.screen = screen; S.navIdx = 0; render(); window.scrollTo(0, 0); }

/* ===================== TOP BAR ===================== */
const LIZARD_SVG = '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g transform="rotate(-38 12 12) translate(0 -.4)"><path stroke="none" d="M12 .6c1.4.3 2.4 2 2.4 3.6 0 1-.4 1.8-.9 2.4.7 1.1 1.1 2.6 1.1 4.3 0 1.9-.4 3.4-1 4.5h-3.2c-.6-1.1-1-2.6-1-4.5 0-1.7.4-3.2 1.1-4.3-.5-.6-.9-1.4-.9-2.4 0-1.6 1-3.3 2.4-3.6z"/><path fill="none" stroke-width="2.6" d="M12 14.8c0 1.6 0 2.8.3 3.9"/><path fill="none" stroke-width="1.9" d="M12.3 18.7c.4 1.3 1.2 2.3 2.4 2.6"/><path fill="none" stroke-width="1.3" d="M14.7 21.3c1.4.3 2.6-.6 2.5-1.8-.1-.9-.9-1.4-1.6-1.1"/><path fill="none" stroke-width="1.7" d="M10.8 8.8L8.2 8.2 7.4 6.2M13.2 8.8l2.6-.6.8-2M10.7 13.4l-2.4 1.1-.5 2.1M13.3 13.4l2.4 1.1.5 2.1"/><g stroke="none"><circle cx="7.3" cy="5.8" r="1.15"/><circle cx="16.7" cy="5.8" r="1.15"/><circle cx="7.7" cy="17" r="1.15"/><circle cx="16.3" cy="17" r="1.15"/></g></g></svg>';
const LOCK_SVG = on => on
  ? '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2" fill="currentColor"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'
  : '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg>';
const CHAM_TONE_LABEL = { auto: "Any palette", light: "Light palettes only", dark: "Dark palettes only" };

/* Lizard = tone (grey = any, white = light only, black = dark only).
   Little padlock on its corner = freeze the palette. */
function chamControl() {
  const tone = CHAM_TONE_LABEL[settings.chamTone] ? settings.chamTone : "auto";
  const locked = !!settings.chamLock;
  return `<span class="chamwrap">
    <button class="iconbtn cham ${tone}" data-act="chamTone" data-nonav title="${CHAM_TONE_LABEL[tone]} (tap to change)" aria-label="${CHAM_TONE_LABEL[tone]}">${LIZARD_SVG}</button>
    <button class="chamlock ${locked ? "on" : ""}" data-act="chamLock" data-nonav title="${locked ? "Colors frozen (tap to unfreeze)" : "Freeze these colors"}" aria-label="${locked ? "Unfreeze colors" : "Freeze colors"}">${LOCK_SVG(locked)}</button>
  </span>`;
}
const GEAR_SVG = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';
const FS_SVG = on => on
  ? '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3v6H3M15 3v6h6M9 21v-6H3M15 21v-6h6"/></svg>'
  : '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6"/></svg>';

/* Fullscreen: hidden where the browser can't do it (iPhone Safari) or
   when the app is already running full-screen from the home screen. */
function fsSupported() {
  const d = document.documentElement;
  const standalone = navigator.standalone || (window.matchMedia && matchMedia("(display-mode: standalone)").matches);
  return !standalone && !!(d.requestFullscreen || d.webkitRequestFullscreen) &&
    !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
}
function isFs() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
function toggleFullscreen() {
  try {
    if (isFs()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else {
      const d = document.documentElement;
      const r = (d.requestFullscreen || d.webkitRequestFullscreen).call(d);
      if (r && r.catch) r.catch(() => {});
    }
  } catch (e) {}
}
function syncFsBtn() {
  const b = document.querySelector('.topbar [data-act="fullscreen"]');
  if (b) { b.innerHTML = FS_SVG(isFs()); b.title = isFs() ? "Exit fullscreen" : "Fullscreen"; }
}
["fullscreenchange", "webkitfullscreenchange"].forEach(e => document.addEventListener(e, syncFsBtn));

/* Settings gear: the shared kit (Feirzen/flag-hub kit/kit.js) owns it now. The gear
   button lives in index.html outside #app so it survives every re-render, and the kit
   rolls out Look, Flag, Sound, Map and Fullscreen under it (wired at the bottom of this file).
   Views still call topbar(); it has nothing left to draw. */
function topbar() { return ""; }
function themeMenu() {
  const rows = Object.keys(THEMES).map(k => {
    const t = THEMES[k];
    const sel = settings.theme === k;
    return `<button data-act="setTheme" data-theme="${k}" data-nonav class="${sel ? "sel" : ""}">
      <span class="swatch" style="background:${t.swatch}"></span>${t.label}${sel ? " ✓" : ""}
    </button>`;
  }).join("");
  const chamNote = settings.theme === "chameleon"
    ? `<div style="padding:6px 12px 4px;font-size:11px;line-height:1.5;color:var(--muted)">New palette every ${CHAM_EVERY === 1 ? "answer" : CHAM_EVERY + " answers"}. Tap the lizard to switch between any, light only (white) and dark only (black). Tap the lock to freeze a palette.</div>`
    : "";
  return `<div class="thememenu">${rows}${chamNote}</div>`;
}

/* ===================== HOME ===================== */
function firstTrophyStory() {
  let best = null;
  loadHeroes().heroes.forEach(h => (h.trophies || []).forEach(t => { if (!best || t.date > best.date) best = t; }));
  return best ? best.story : "classic";
}
function hallLine() {
  const hs = loadHeroes().heroes, n = hs.reduce((a, h) => a + (h.trophies || []).length, 0);
  if (!hs.length) return "Your heroes and the bosses they've beaten";
  return n + " " + (n === 1 ? "trophy" : "trophies") + " · " + hs.length + " " + (hs.length === 1 ? "hero" : "heroes");
}
function focusName() {
  setTimeout(() => { const el = document.getElementById("heroName"); if (el && !("ontouchstart" in window)) el.focus(); }, 30);
}
function viewHome() {
  const classes = S.manifest.classes || [];

  let gCorrect = 0, gTotal = 0, gSeen = 0;
  classes.forEach(c => (c.sets || []).forEach(s => {
    const d = deckStats(s.id);
    gCorrect += d.correct; gTotal += d.total; gSeen += d.seen;
  }));

  const cards = classes.map(c => {
    const col = ck(c.color || "#0EA5E9");
    let correct = 0, incorrect = 0, total = 0;
    (c.sets || []).forEach(s => { const d = deckStats(s.id); correct += d.correct; incorrect += d.incorrect; total += d.total; });
    const n = (c.sets || []).length;
    const pc = total ? (correct / total) * 100 : 0;
    const pi = total ? (incorrect / total) * 100 : 0;
    return `<button class="card" data-act="openClass" data-id="${esc(c.id)}" style="margin-bottom:12px;padding-left:26px">
      <div class="accentbar" style="background:${col}"></div>
      <div class="row">
        <div style="flex:1">
          <div class="eyebrow" style="color:${col}">${n} set${n === 1 ? "" : "s"}</div>
          <div style="font-size:19px;font-weight:bold;margin-top:3px">${esc(c.name)}</div>
          ${total ? `<div class="segbar"><span style="width:${pc}%;background:var(--ok)"></span><span style="width:${pi}%;background:var(--bad)"></span></div>
          <div class="muted" style="font-size:12px;margin-top:6px">${correct} of ${total} correct</div>` : ""}
        </div>
        <div style="font-size:22px;color:${col}">›</div>
      </div>
    </button>`;
  }).join("");

  let resume = "";
  const ls = settings.lastSet;
  if (ls && classes.some(c => c.id === ls.classId && (c.sets || []).some(s => s.id === ls.setId))) {
    const c = classes.find(x => x.id === ls.classId);
    const s = c.sets.find(x => x.id === ls.setId);
    const d = deckStats(s.id);
    if (d.seen && d.seen < d.total) {
      resume = `<button class="card" data-act="resume" style="margin-bottom:22px;border-color:var(--accent);padding-left:26px">
        <div class="accentbar" style="background:var(--accent)"></div>
        <div class="row">
          <div><div class="eyebrow" style="color:var(--accent)">Pick up where you left off</div>
          <div style="font-size:17px;font-weight:bold;margin-top:3px">${esc(c.name)} · ${esc(s.title)}</div>
          <div class="muted" style="font-size:12px;margin-top:4px">${d.correct}/${d.total} correct</div></div>
          <div style="font-size:22px;color:var(--accent)">›</div>
        </div>
      </button>`;
    }
  }

  return `<div class="wrap">
    <div style="margin:22px 0 26px">
      <div class="eyebrow">${gTotal ? gCorrect + " of " + gTotal + " questions correct" : "Self-hosted quiz decks"}</div>
      <div class="wordmark">Study<span class="l2">Decks</span></div>
      <div class="rule"></div>
    </div>
    ${resume}
    ${SD_PUBLIC ? `<button class="card mk-cta" data-act="openMake"><span class="mk-plus">+</span><span style="flex:1"><b>Make your own deck</b><div class="muted" style="font-size:12px;margin-top:3px">Turn any study guide into a deck with your own AI.</div></span><span style="color:var(--accent);font-size:22px">›</span></button>` : ""}
    ${cards || '<div class="empty">No classes yet. Add one in <code>sets/manifest.json</code>.</div>'}
    <button class="hallbtn hallmini" data-act="openHall">
      <span class="hallcup">${trophyCanvas(firstTrophyStory(), 1)}</span>
      <span style="flex:1;text-align:left"><b>Hall of Fame</b><span class="muted"> · ${hallLine()}</span></span>
      <span style="color:var(--star)">›</span>
    </button>
  </div>`;
}

/* ===================== CLASS (deck list) ===================== */
const DECK_PALETTE = ["#0EA5E9", "#F59E0B", "#EC4899", "#22C55E", "#A78BFA", "#F97316", "#14B8A6", "#EF4444"];

function viewClass() {
  const c = S.manifest.classes.find(x => x.id === S.classId);
  if (!c) { S.screen = "home"; return viewHome(); }
  const classCol = ck(c.color || "#0EA5E9");

  const sets = (c.sets || []).map((s, i) => {
    const col = ck(s.color || DECK_PALETTE[i % DECK_PALETTE.length]);
    const d = deckStats(s.id);
    const pc = d.total ? (d.correct / d.total) * 100 : 0;
    const pi = d.total ? (d.incorrect / d.total) * 100 : 0;
    const label = !d.total ? "Loading…"
      : d.correct === d.total ? "✓ Complete"
      : d.seen ? `${d.correct}/${d.total} correct` : "Not started";
    return `<button class="card" data-act="openSet" data-id="${esc(s.id)}" style="margin-bottom:12px;padding-left:26px;border-color:${d.total && d.correct === d.total ? "var(--ok)" : "var(--border)"}">
      <div class="accentbar" style="background:${col}"></div>
      <div class="fill" style="width:${pc}%;background:${tint(s.color || DECK_PALETTE[i % DECK_PALETTE.length], 9)}"></div>
      <div class="row">
        <div style="flex:1">
          <div class="eyebrow" style="color:${col}">${label}</div>
          <div style="font-size:18px;font-weight:bold;margin-top:3px">${esc(s.title)}</div>
          ${s.subtitle ? `<div class="muted" style="font-size:13px;margin-top:3px;line-height:1.45">${esc(s.subtitle)}</div>` : ""}
          <div class="segbar"><span style="width:${pc}%;background:var(--ok)"></span><span style="width:${pi}%;background:var(--bad)"></span></div>
        </div>
        <div style="font-size:22px;color:${col}">›</div>
      </div>
    </button>`;
  }).join("") || '<div class="empty">No sets in this class yet.</div>';

  return `<div class="wrap">
    <div style="display:flex;align-items:center;gap:12px;margin:22px 0 26px">
      <button class="backbtn" data-act="home">${I.chevL}</button>
      <div><div class="eyebrow" style="color:${classCol}">Class</div>
      <div style="font-size:24px;font-weight:bold">${esc(c.name)}</div></div>
    </div>
    ${sets}
  </div>`;
}

/* ===================== SET HOME ===================== */
/* Shared by app.js and lessons.js so both versions of the screen match. */
function modeButtons() {
  const shufSub = progress.high ? "Best streak " + progress.high : "Weighted toward misses";
  const batSub = advSummary(S.set.id);
  return `<div class="moderow">
    <button class="mode" data-act="startShuffle">
      <span class="mic" style="background:var(--accBg);color:var(--accent)">${I.shuffle}</span>
      <span><span class="mt" style="display:block">Shuffle</span><span class="ms" style="display:block">${shufSub}</span></span>
    </button>
    <button class="mode" data-act="startBattle">
      <span class="mic" style="background:var(--badBg);color:var(--bad)">${I.sword}</span>
      <span><span class="mt" style="display:block">Battle</span><span class="ms" style="display:block">${batSub}</span></span>
    </button>
  </div>`;
}
function filterChips() {
  const f = progress.filters || {}, starredN = starredCount(), missedN = missedCount(), freshN = freshCount();
  const chip = (k, n, icon, cls) => `<button class="chip ${cls} ${f[k] && n ? "active" : ""}" data-act="filter" data-f="${k}" ${n ? "" : "disabled"}>
      ${icon(!!(f[k] && n), 18)}<span>${FILTER_META[k].label}${n ? " · " + n : ""}</span></button>`;
  const on = activeFilters();
  return `<div class="chiprow three" style="margin-bottom:8px">
    ${chip("starred", starredN, I.star, "chip--star")}
    ${chip("missed", missedN, I.flag, "chip--flag")}
    ${chip("fresh", freshN, I.fresh, "chip--fresh")}
  </div>
  <div class="muted" style="font-size:12px;margin:0 2px 20px;line-height:1.5">${on.length
    ? "Shuffle and Battle only use: " + on.map(k => FILTER_META[k].label).join(" + ") + ". Tap again to turn off."
    : "Tap any to narrow Shuffle and Battle. Mix them however you like. Three right in a row clears a question off Misses."}</div>`;
}
function viewSetHome() {
  const set = S.set;
  const qs = allQuestions(set);
  const total = qs.length;
  const correct = qs.filter(q => progress.results[q.id] === "correct").length;
  const incorrect = qs.filter(q => progress.results[q.id] === "incorrect").length;
  const unanswered = total - correct - incorrect;
  const starredN = starredCount();
  const missedN = missedCount();
  const f = progress.filter;
  const setCol = ck(set._color || "#0EA5E9");

  const catCards = set.categories.map(c => {
    const cc = c.questions.filter(q => progress.results[q.id] === "correct").length;
    const ci = c.questions.filter(q => progress.results[q.id] === "incorrect").length;
    const pct = Math.round((cc / c.questions.length) * 100) || 0;
    const done = cc === c.questions.length;
    const col = ck(c.color);
    return `<button class="card" data-act="openCat" data-cat="${esc(c.category)}" style="border-color:${done ? "var(--ok)" : "var(--border)"};margin-bottom:10px">
      <div class="fill" style="width:${pct}%;background:${tint(c.color, 9)}"></div>
      <div class="row">
        <div style="flex:1">
          <div class="eyebrow" style="color:${col}">${done ? "✓ Complete" : cc + "/" + c.questions.length + " correct"}</div>
          <div style="font-size:16px;font-weight:bold;margin-top:2px">${esc(c.category)}</div>
          <div class="segbar" style="margin-top:8px"><span style="width:${(cc / c.questions.length) * 100}%;background:var(--ok)"></span><span style="width:${(ci / c.questions.length) * 100}%;background:var(--bad)"></span></div>
        </div>
        <div style="font-size:19px;color:${col};font-weight:bold">${pct}%</div>
      </div>
    </button>`;
  }).join("");

  return `<div class="wrap">
    <div style="display:flex;align-items:center;gap:12px;margin:22px 0 22px">
      <button class="backbtn" data-act="backToClass">${I.chevL}</button>
      <div><div class="eyebrow" style="color:${setCol}">${esc(set.class)} · ${esc(set.title)}</div>
      <div style="font-size:22px;font-weight:bold;line-height:1.25">${esc(set.subtitle || set.title)}</div></div>
    </div>

    <div class="stats" style="margin-bottom:18px">
      <div class="stat"><div class="n" style="color:var(--ok)">${correct}</div><div class="l">Correct</div></div>
      <div class="stat"><div class="n" style="color:var(--bad)">${incorrect}</div><div class="l">Incorrect</div></div>
      <div class="stat"><div class="n" style="color:var(--muted)">${unanswered}</div><div class="l">Unanswered</div></div>
    </div>

    ${modeButtons()}
    ${filterChips()}

    <div class="eyebrow" style="margin-bottom:10px">Quiz by chapter</div>
    ${catCards}

    <div style="text-align:center;margin-top:34px">
      <button class="linkbtn" data-act="askReset">Reset this deck's progress</button>
    </div>
  </div>`;
}

/* ===================== QUESTION GRID ===================== */
function currentCat() { return S.set.categories.find(c => c.category === S.cat); }

function viewQuizGrid() {
  const c = currentCat();
  if (!c) { S.screen = "setHome"; return viewSetHome(); }
  const col = ck(c.color);
  const done = c.questions.every(q => progress.results[q.id] === "correct");
  const cells = c.questions.map((q, idx) => {
    const st = progress.results[q.id] || "unanswered";
    const cellCol = st === "correct" ? "var(--ok)" : st === "incorrect" ? "var(--bad)" : "var(--muted)";
    const bg = st === "correct" ? "var(--okBg)" : st === "incorrect" ? "var(--badBg)" : "var(--surface)";
    const bd = st === "correct" ? "var(--ok)" : st === "incorrect" ? "var(--bad)" : "var(--border)";
    return `<button class="qcell" data-act="goQ" data-idx="${idx}" style="color:${cellCol};background:${bg};border-color:${bd}">${idx + 1}${progress.starred[q.id] ? '<span class="st">★</span>' : ""}</button>`;
  }).join("");
  return `<div class="wrap">
    <div style="display:flex;align-items:center;gap:12px;margin:22px 0 24px">
      <button class="backbtn" data-act="backToSet">${I.chevL}</button>
      <div><div class="eyebrow" style="color:${col}">${esc(c.category)}</div>
      <div style="font-size:20px;font-weight:bold">Question Grid</div></div>
    </div>
    ${done ? `<div class="fb" style="background:var(--okBg);border:1px solid var(--ok);justify-content:center;margin-bottom:20px;color:var(--ok);font-weight:bold">All correct in this chapter</div>` : ""}
    <div class="grid-q" style="margin-bottom:26px">${cells}</div>
    <button class="primary" data-act="goQ" data-idx="${firstUnfinished(c)}" style="background:${col}">Start / Continue →</button>
  </div>`;
}
function firstUnfinished(c) {
  const i = c.questions.findIndex(q => progress.results[q.id] !== "correct");
  return i < 0 ? 0 : i;
}

/* ===================== QUIZ ===================== */
function viewQuiz() {
  const c = currentCat();
  const q = c.questions[S.qi];
  const col = ck(c.color);
  const order = optionOrder(q);
  const starred = !!progress.starred[q.id];

  const opts = order.map((origIdx, pos) => {
    const isSel = S.selected.includes(pos);
    const isCorrect = q.type === "mc" ? q.answer === origIdx : (q.answers || []).includes(origIdx);
    const reveal = S.feedback === "correct" || (S.feedback === "incorrect" && S.showAnswer);
    let border = "var(--border)", bg = "var(--surface)";
    if (reveal && isCorrect) { border = "var(--ok)"; bg = "var(--okBg)"; }
    if (isSel && !S.feedback) { border = col; bg = tint(c.color, 14); }
    if (S.feedback === "incorrect" && isSel && !isCorrect) { border = "var(--bad)"; bg = "var(--badBg)"; }
    return `<button class="opt" data-act="pick" data-pos="${pos}" style="border-color:${border};background:${bg}">
      <span class="box ${q.type === "mc" ? "mc" : "multi"}" style="border-color:${isSel ? col : "var(--border2)"};background:${isSel ? col : "transparent"}">${isSel ? '<span class="dot"></span>' : ""}</span>
      <span>${esc(q.options[origIdx])}</span>
    </button>`;
  }).join("");

  let fb = "";
  if (S.feedback) {
    const ok = S.feedback === "correct";
    const showExp = S.showAnswer || ok;
    fb = `<div class="fb fbpop" style="background:${ok ? "var(--okBg)" : "var(--badBg)"};border:1px solid ${ok ? "var(--ok)" : "var(--bad)"};margin-bottom:18px">
      ${ok ? I.check("var(--ok)") : I.x("var(--bad)")}
      <div><div style="font-weight:bold;color:${ok ? "var(--ok)" : "var(--bad)"};margin-bottom:4px">${ok ? "Correct!" : S.idk ? "Logged as \"don't know\". Here's how it works:" : "Incorrect"}</div>
      ${showExp ? `<div class="dim" style="font-size:14px;line-height:1.6">${esc(q.explanation || "")}</div>` : ""}</div>
    </div>`;
  }

  let buttons;
  if (!S.feedback) {
    buttons = `<button class="ghost idk" data-act="idk" title="Counts as a miss so your progress stays honest">I don't know</button><button class="primary" data-act="submitQuiz" style="background:${S.selected.length ? col : "var(--border)"};color:${S.selected.length ? "#fff" : "var(--muted)"}" ${S.selected.length ? "" : "disabled"}>Submit Answer</button>`;
  } else if (S.feedback === "incorrect") {
    buttons = `${!S.showAnswer ? `<button class="ghost" data-act="showAns">Show Answer</button>` : ""}
      <button class="ghost" data-act="retry" style="border-color:var(--bad);color:var(--bad)">↻ Retry</button>
      <button class="primary" data-act="nextQuiz" style="background:${col};flex:1">${S.qi < c.questions.length - 1 ? "Next →" : "Finish"}</button>`;
  } else {
    buttons = `<button class="primary" data-act="nextQuiz" style="background:${col}">${S.qi < c.questions.length - 1 ? "Next →" : "Finish"}</button>`;
  }

  return `<div class="wrap">
    <div style="display:flex;justify-content:space-between;align-items:center;margin:22px 0 20px">
      <div style="display:flex;align-items:center;gap:10px">
        <button class="backbtn" data-act="toCatGrid">${I.chevL}</button>
        <span class="eyebrow" style="color:${col}">${esc(c.category)}</span>
      </div>
      <div style="display:flex;align-items:center;gap:12px">
        <button class="star" data-act="star" data-id="${esc(q.id)}" style="color:${starred ? "var(--star)" : "var(--muted)"}">${I.star(starred, 20)}</button>
        <span class="muted" style="font-size:13px">${S.qi + 1}/${c.questions.length}</span>
      </div>
    </div>
    <div class="progressbar" style="margin-bottom:22px"><div style="width:${((S.qi + 1) / c.questions.length) * 100}%;background:${col}"></div></div>
    <div class="card" style="cursor:default;margin-bottom:18px">
      <div class="eyebrow" style="color:${col};margin-bottom:10px">${q.type === "mc" ? "Multiple Choice" : "Select All That Apply"}</div>
      <div style="font-size:18px;line-height:1.55">${esc(q.question)}</div>${typeof qFig === "function" ? qFig(q) : ""}
    </div>
    <div style="display:grid;gap:10px;margin-bottom:18px">${opts}</div>
    ${fb}
    <div style="display:flex;gap:10px">${buttons}</div>
  </div>`;
}

/* ===================== SHUFFLE ===================== */
function startShuffle() {
  const pool = buildPool();
  if (!pool.length) return;
  S.shuffleQ = weightedOrder(pool);
  S.shuffleIdx = 0;
  S.streak = 0;
  resetQ();
  freshOrder(S.shuffleQ[0]);
  sfx.modeStart();
  goto("shuffle");
}
function viewShuffle() {
  const q = S.shuffleQ[S.shuffleIdx];
  if (!q) return `<div class="wrap"><div class="empty">No questions to shuffle.</div></div>`;
  const col = q._cat ? ck(q._cat.color) : "var(--accent)";
  const order = optionOrder(q);
  const starred = !!progress.starred[q.id];
  // the streak number gives one soft pop on the render right after it goes up
  const bump = S.streak > (S._shownStreak || 0);
  S._shownStreak = S.streak;

  const opts = order.map((origIdx, pos) => {
    const isSel = S.selected.includes(pos);
    const isCorrect = q.type === "mc" ? q.answer === origIdx : (q.answers || []).includes(origIdx);
    let border = "var(--border)", bg = "var(--surface)";
    if (S.feedback && isCorrect) { border = "var(--ok)"; bg = "var(--okBg)"; }
    if (isSel && !S.feedback) { border = col; bg = tint(q._cat ? q._cat.color : "#0EA5E9", 14); }
    if (S.feedback === "incorrect" && isSel && !isCorrect) { border = "var(--bad)"; bg = "var(--badBg)"; }
    return `<button class="opt" data-act="pick" data-pos="${pos}" style="border-color:${border};background:${bg}">
      <span class="box ${q.type === "mc" ? "mc" : "multi"}" style="border-color:${isSel ? col : "var(--border2)"};background:${isSel ? col : "transparent"}">${isSel ? '<span class="dot"></span>' : ""}</span>
      <span>${esc(q.options[origIdx])}</span>
    </button>`;
  }).join("");

  let fb = "";
  if (S.feedback) {
    const ok = S.feedback === "correct";
    fb = `<div class="fb fbpop" style="background:${ok ? "var(--okBg)" : "var(--badBg)"};border:1px solid ${ok ? "var(--ok)" : "var(--bad)"};margin-bottom:18px">
      ${ok ? I.check("var(--ok)") : I.x("var(--bad)")}
      <div><div style="font-weight:bold;color:${ok ? "var(--ok)" : "var(--bad)"};margin-bottom:4px">${ok ? "Correct!  Streak " + S.streak : (S.idk ? "Logged as \"don't know\"" : "Streak ended") + (S.high ? " · best: " + S.high : "")}</div>
      ${S.lastCleared === q.id ? clearedNote() : ""}
      <div class="dim" style="font-size:14px;line-height:1.6">${esc(q.explanation || "")}</div></div>
    </div>`;
  }

  const btn = !S.feedback
    ? `<div style="display:flex;gap:10px"><button class="ghost idk" data-act="idk" title="Counts as a miss so your progress stays honest">I don't know</button><button class="primary" data-act="submitShuffle" style="background:${S.selected.length ? "var(--accent)" : "var(--border)"};color:${S.selected.length ? "#fff" : "var(--muted)"};flex:1" ${S.selected.length ? "" : "disabled"}>Submit Answer</button></div>`
    : `<button class="primary" data-act="nextShuffle" style="background:var(--accent)">Next →</button>`;

  return `<div class="wrap">
    <div class="shufhead">
      <div style="display:flex;align-items:center;gap:10px;min-width:0"><button class="backbtn" data-act="backToSet">${I.chevL}</button><span class="eyebrow" style="color:var(--accent)">Shuffle</span>${filterTags()}</div>
      <div class="streakpill${S.streak ? " on" : ""}" title="Streak${S.high ? " · best " + S.high : ""}">
        <span class="sp-l">Streak</span><span class="sp-n${bump ? " bump" : ""}">${S.streak}</span>${S.high ? `<span class="sp-sep"></span><span class="sp-l">Best</span><span class="sp-n best">${S.high}</span>` : ""}
      </div>
    </div>
    <div style="display:flex;justify-content:flex-end;align-items:center;gap:12px;margin-bottom:10px">
      ${typeof lessonBtn === "function" ? lessonBtn(q) : ""}
      <button class="star" data-act="star" data-id="${esc(q.id)}" style="color:${starred ? "var(--star)" : "var(--muted)"}">${I.star(starred, 20)}</button>
    </div>
    <div class="card" style="cursor:default;margin-bottom:18px">
      <div class="eyebrow qline" style="color:${col};margin-bottom:10px"><span>${q.type === "mc" ? "Multiple Choice" : "Select All That Apply"}</span>${q._cat ? `<span class="qt-cat">${esc(q._cat.category)}</span>` : ""}</div>
      <div style="font-size:18px;line-height:1.55">${esc(q.question)}</div>${typeof qFig === "function" ? qFig(q) : ""}
    </div>
    <div style="display:grid;gap:10px;margin-bottom:18px">${opts}</div>
    ${fb}
    <div>${btn}</div>
  </div>`;
}

/* ===================== ANSWER HANDLERS ===================== */
function resetQ() { S.selected = []; S.feedback = null; S.showAnswer = false; S.idk = false; }

function pick(pos) {
  if (S.feedback) return;
  let q;
  if (S.screen === "shuffle") q = S.shuffleQ[S.shuffleIdx];
  else if (S.screen === "battle") q = battleQuestion();
  else if (S.screen === "map") q = mapQuestion();
  else q = currentCat().questions[S.qi];
  if (!q) return;
  if (q.type === "mc") S.selected = [pos];
  else S.selected = S.selected.includes(pos) ? S.selected.filter(i => i !== pos) : S.selected.concat(pos);
  sfx.select();
  render();
}

function submitQuiz() {
  const q = currentCat().questions[S.qi];
  const ok = grade(q, S.selected);
  recordAnswer(q, ok);
  S.feedback = ok ? "correct" : "incorrect";
  render();
  celebrate(ok);
  checkCompletion();
}
function nextQuiz() {
  const c = currentCat();
  if (S.qi < c.questions.length - 1) {
    S.qi++; resetQ(); freshOrder(c.questions[S.qi]); sfx.tick(); render();
  } else {
    goto("grid");
  }
}
function submitShuffle() {
  const q = S.shuffleQ[S.shuffleIdx];
  const ok = grade(q, S.selected);
  S.streak = ok ? S.streak + 1 : 0;
  S.high = Math.max(S.high, S.streak);
  progress.high = S.high;
  recordAnswer(q, ok);
  S.feedback = ok ? "correct" : "incorrect";
  if (!ok) S.showAnswer = true;
  render();
  if (ok) { sfx.streak(S.streak); confettiBurst(); flashGlow("var(--ok)", 900); }
  else celebrate(false);
  checkCompletion();
}
function nextShuffle() {
  S.shuffleIdx++;
  const live = new Set(buildPool().map(q => q.id));
  while (S.shuffleIdx < S.shuffleQ.length && !live.has(S.shuffleQ[S.shuffleIdx].id)) S.shuffleIdx++;
  if (S.shuffleIdx >= S.shuffleQ.length) { S.shuffleQ = weightedOrder(buildPool()); S.shuffleIdx = 0; }
  resetQ();
  freshOrder(S.shuffleQ[S.shuffleIdx]);
  sfx.tick();
  render();
}

function clearedNote() {
  return `<div class="clearednote">${I.flag(false, 13)} 3 in a row. Cleared off your Misses for good.</div>`;
}

/* ===================== COMPLETION CELEBRATIONS ===================== */
function checkCompletion() {
  if (!S.set) return;
  let deckDone = true;
  let fire = null;
  S.set.categories.forEach(c => {
    const done = c.questions.every(q => progress.results[q.id] === "correct");
    if (!done) deckDone = false;
    const key = "cat:" + c.category;
    if (done && !progress.celebrated[key]) { progress.celebrated[key] = true; fire = { kind: "chapter", cat: c }; }
    if (!done && progress.celebrated[key]) { progress.celebrated[key] = false; }
  });
  if (deckDone && !progress.celebrated.deck) { progress.celebrated.deck = true; fire = { kind: "deck" }; }
  if (!deckDone && progress.celebrated.deck) { progress.celebrated.deck = false; }
  saveProgress();
  if (fire) setTimeout(() => showCompletion(fire), 950);
}
function showCompletion(f) {
  if (f.kind === "deck") {
    confettiBurst(true);
    sfx.deck();
    flashGlow("var(--ok)", 1600);
    showModal(`<div style="font-size:44px;line-height:1;margin-bottom:10px">🏆</div>
      <h2 style="color:var(--star)">Deck complete</h2>
      <p>Every question in <b>${esc(S.set.title)}</b> answered correctly. Nice work.</p>
      <div class="btns"><button class="primary" data-act="closeModal" style="background:var(--accent)">Onward</button></div>`);
  } else {
    confettiBurst(true);
    sfx.chapter();
    flashGlow("var(--ok)", 1100);
    showModal(`<div style="font-size:40px;line-height:1;margin-bottom:10px">✨</div>
      <h2 style="color:var(--ok)">Chapter complete</h2>
      <p><b>${esc(f.cat.category)}</b> is fully correct.</p>
      <div class="btns"><button class="primary" data-act="closeModal" style="background:${ck(f.cat.color)}">Keep going</button></div>`);
  }
}

/* ===================== RESET ===================== */
function askReset() {
  showModal(`<h2>Reset this deck?</h2>
    <p>This clears every answer, star and miss for <b>${esc(S.set.title)}</b> on this device. It cannot be undone.</p>
    <div class="btns">
      <button class="ghost" data-act="closeModal">Cancel</button>
      <button class="primary" data-act="doReset" style="background:var(--bad);flex:1">Yes, reset</button>
    </div>`);
}
function doReset() {
  progress = blankProgress();
  saveProgress();
  S.high = 0;
  closeModal();
  render();
}

/* ===================== EVENTS ===================== */
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-act]");

  // clicking outside the theme menu closes it
  if (S.menuOpen && (!t || (t.dataset.act !== "setTheme" && t.dataset.act !== "themeMenu"))) {
    S.menuOpen = false;
    if (!t) return render();
  }
  if (!t) return;
  const act = t.dataset.act;

  // ---- top bar / modals
  if (act === "fullscreen") { sfx.tick(); return toggleFullscreen(); }
  if (act === "toggleMap") {
    settings.mapMode = !mapOn(); saveSettings(); sfx.select();
    // switch the running adventure over right away when it's safe to
    if (S.screen === "map" && S.battle && !mapOn()) { S.battle.mapMode = false; return openSlot(S.battle.slot); }
    const bt = document.querySelector('.topbar [data-act="toggleMap"]');
    if (bt) { bt.classList.toggle("off", !mapOn()); bt.title = mapOn() ? "Exploration on (tap for quick battles)" : "Quick battles (tap to explore)"; }
    return;
  }
  if (act === "themeMenu") { S.menuOpen = !S.menuOpen; sfx.tick(); return render(); }
  if (act === "setTheme") {
    settings.theme = t.dataset.theme;
    chamCounter = 0;
    saveSettings(); applyTheme();
    S.menuOpen = false;
    _flushColorCache();
    sfx.select();
    return render();
  }
  if (act === "chamTone") { cycleChamTone(); _flushColorCache(); sfx.select(); return render(); }
  if (act === "chamLock") { toggleChamLock(); _flushColorCache(); sfx.select(); return render(); }
  if (act === "raiseFlag") { if (window.Kit) Kit.flag.menu(); return; }
  if (act === "toggleMute") {
    settings.muted = !settings.muted; saveSettings();
    if (!settings.muted) sfx.select();
    return render();
  }
  if (act === "closeModal" || act === "modalbg") {
    if (act === "modalbg" && ev.target !== t) return;
    return closeModal();
  }
  if (act === "askReset") return askReset();
  if (act === "doReset") return doReset();

  // ---- navigation
  if (act === "home") { sfx.tick(); return goto("home"); }
  if (act === "openClass") { S.classId = t.dataset.id; sfx.tick(); return goto("classView"); }
  if (act === "backToClass") { sfx.tick(); return goto("classView"); }
  if (act === "backToSet") { sfx.tick(); return goto("setHome"); }
  if (act === "openSet") {
    const c = S.manifest.classes.find(x => x.id === S.classId);
    sfx.tick();
    return openSet(c, c.sets.find(s => s.id === t.dataset.id));
  }
  if (act === "resume") {
    const c = S.manifest.classes.find(x => x.id === settings.lastSet.classId);
    S.classId = c.id;
    sfx.tick();
    return openSet(c, c.sets.find(s => s.id === settings.lastSet.setId));
  }

  // ---- filters
  if (act === "filter") {
    const want = t.dataset.f;
    progress.filters = progress.filters || {};
    progress.filters[want] = !progress.filters[want];          // any mix; together they combine
    saveProgress();
    sfx.select();
    return render();
  }

  // ---- quiz
  if (act === "openCat") { S.cat = t.dataset.cat; rollChameleon(); sfx.tick(); return goto("grid"); }
  if (act === "toCatGrid") { sfx.tick(); return goto("grid"); }
  if (act === "goQ") {
    S.qi = +t.dataset.idx; resetQ(); freshOrder(currentCat().questions[S.qi]);
    sfx.tick(); return goto("quiz");
  }
  if (act === "pick") return pick(+t.dataset.pos);
  if (act === "submitQuiz") return submitQuiz();
  if (act === "idk") {                     // honest miss: no guessing, show the answer
    if (S.feedback) return;
    S.selected = []; S.idk = true; S.showAnswer = true;
    if (S.screen === "quiz") return submitQuiz();
    if (S.screen === "shuffle") return submitShuffle();
    if (S.screen === "battle") return submitBattle();
    if (S.screen === "map") return mapSubmit();
    return;
  }
  if (act === "showAns") { S.showAnswer = true; return render(); }
  if (act === "retry") { resetQ(); sfx.tick(); return render(); }
  if (act === "nextQuiz") return nextQuiz();

  // ---- shuffle
  if (act === "startShuffle") return startShuffle();
  if (act === "submitShuffle") return submitShuffle();
  if (act === "nextShuffle") return nextShuffle();

  // ---- battle
  if (act === "startBattle" || act === "battleRestart" || act === "toAdvMenu") return openAdvMenu();
  if (act === "advNew") return advNew(+t.dataset.i);
  if (act === "advCont") return openSlot(+t.dataset.i);
  if (act === "advDel") return advAskDelete(+t.dataset.i);
  if (act === "advDelYes") return advDelete(+t.dataset.i);
  if (act === "advPickClass") { S.newCls = t.dataset.cls; S.newLook = 0; S.nameDraft = ""; sfx.select(); goto("advName"); return focusName(); }
  if (act === "advLook") { const el = document.getElementById("heroName"); if (el) S.nameDraft = el.value; S.newLook = +t.dataset.i || 0; sfx.select(); render(); return focusName(); }
  if (act === "advNewHero") { sfx.select(); return goto("advClass"); }
  if (act === "toAdvHero") { sfx.tick(); return goto("advHero"); }
  if (act === "toAdvClass") { sfx.tick(); return goto("advClass"); }
  if (act === "advPickHero") { const h = heroById(t.dataset.id); if (h) startAdventure(h); return; }
  if (act === "advNameDice") {
    const el = document.getElementById("heroName");
    if (el) { el.value = randomHeroName(); S.nameDraft = el.value; }
    sfx.select(); return;
  }
  if (act === "advCreateHero") {
    const el = document.getElementById("heroName");
    const name = (el && el.value.trim()) || randomHeroName();
    return startAdventure(createHero(name, S.newCls || "knight", { look: S.newLook | 0 }));
  }
  if (act === "advDiff") { const r = S.adv.slots[S.introSlot]; if (r) { r.diff = t.dataset.d; saveAdv(); } sfx.select(); return render(); }
  if (act === "advBegin") return openSlot(S.introSlot);
  if (act === "heroRetire") return askRetire(t.dataset.id);
  if (act === "heroRetireYes") { retireHero(t.dataset.id); closeModal(); sfx.select(); return render(); }
  if (act === "openHall") { sfx.tick(); return goto("hall"); }
  if (act === "openMake") { sfx.tick(); MK.msg = ""; return goto("make"); }
  if (act === "mkCopy") return mkCopy();
  if (act === "mkAdd") return mkAdd();
  if (act === "mkDel") return mkDel(t.dataset.id);
  if (act === "mkShare") return mkShare(t.dataset.id);
  if (act === "shAdd") return sharedAdd(true);
  if (act === "shNo") return sharedAdd(false);
  if (act === "acForm") { Acct.form = t.dataset.f; Acct.msg = ""; return render(); }
  if (act === "acGo") return acctSubmit(Acct.form);
  if (act === "acLogout") return acctLogout();
  if (act === "acRecDone") { Acct.recovery = ""; return render(); }
  if (act === "lvlPick") return lvlPick(t.dataset.k, t.dataset.id);
  if (act === "lvlLearn") return lvlPick("learn", t.dataset.id);
  if (act === "lvlBack") return lvlPick("back");
  if (act === "lvlDone") return lvlDone();
  if (act === "lvlLater") { const s = S.battle.s; s.picksSeen = s.picks || 0; S.battle.lvl = null; saveAdv(); sfx.tick(); return render(); }
  if (act === "mapSubmit") return mapSubmit();
  if (act === "mapQNext") return mapQNext();
  if (act === "mapQStart") return mapQStart(t.dataset.arg);
  if (act === "mapDlgClose") { sfx.tick(); return closeDlg(); }
  if (act === "mapHelpOk") return closeMapHelp();
  if (act === "mapHelp") { S.mapHelpOpen = true; sfx.tick(); return render(); }
  if (act === "mapLevel") { S.battle.lvl = { stage: "choose" }; sfx.bLevel(); return render(); }
  if (act === "mapFreeRoll") { if (S.battle.s.freeRolls > 0) { S.battle.lvl = { stage: "free", free: true, src: "saved" }; sfx.bLevel(); } return render(); }
  if (act === "advRetry") return openSlot(S.battle.slot);
  if (act === "advEndless") return advContinueEndless();
  if (act === "armSpecial") return armSpecial(t.dataset.id);
  if (act === "submitBattle") return submitBattle();
  if (act === "battleNext") return battleNextQuestion();

  // ---- star toggle (any screen)
  if (act === "star") {
    const id = t.dataset.id;
    progress.starred[id] = !progress.starred[id];
    if (!progress.starred[id]) delete progress.starred[id];
    saveProgress();
    sfx.select();
    return render();
  }
});

function _flushColorCache() { for (const k in _ckCache) delete _ckCache[k]; }

/* ===================== SHARED SETTINGS GEAR (Feirzen/flag-hub kit) =====================
   Study Decks keeps painting its own looks (Paper / Midnight / Sepia / Chameleon);
   the kit is just the controls. Keep the kit <script> tag at the bottom of index.html. */
const KIT_TO_SD = { light: "paper", dark: "midnight", sepia: "sepia", chameleon: "chameleon" };
const SD_TO_KIT = { paper: "light", midnight: "dark", sepia: "sepia", chameleon: "chameleon" };
function kitBtn(id) { return document.querySelector(`.fk-tray [data-id="${id}"]`); }
function kitSync() {
  const s = kitBtn("sound"); if (s) { s.innerHTML = I.sound(!settings.muted); s.title = s.ariaLabel = settings.muted ? "Sound off (tap for on)" : "Sound on (tap for off)"; }
  const f = kitBtn("fullscreen"); if (f) { f.innerHTML = FS_SVG(isFs()); f.title = f.ariaLabel = isFs() ? "Exit fullscreen" : "Fullscreen"; }
}
function lookChanged() { _flushColorCache(); render(); }
const SX_ICON = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3v14"/><path d="m3 7 4-4 4 4"/><path d="M17 21V7"/><path d="m21 17-4 4-4-4"/></svg>';
/* Shuffle header (night shift polish): streak and best share one small pill,
   and the chapter name gets its own line on the question card. */
(function () {
  const st = document.createElement("style");
  st.id = "shuffle-head-css";
  st.textContent = `
.shufhead { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin: 22px 0 16px; }
.streakpill { display: inline-flex; align-items: baseline; gap: 6px; padding: 5px 11px; border-radius: 999px;
  border: 1.5px solid var(--border); background: var(--surface); white-space: nowrap; transition: border-color .4s ease, background-color .4s ease; }
.streakpill.on { border-color: color-mix(in srgb, var(--star) 45%, var(--border)); background: color-mix(in srgb, var(--star) 8%, var(--surface)); }
.streakpill .sp-l { font-size: 9.5px; letter-spacing: 1.5px; text-transform: uppercase; color: var(--muted); }
.streakpill .sp-n { font-size: 15px; font-weight: bold; color: var(--muted); font-variant-numeric: tabular-nums; display: inline-block; }
.streakpill.on .sp-n { color: var(--star); }
.streakpill .sp-n.best { color: var(--accent); }
.streakpill .sp-sep { width: 1px; height: 12px; background: var(--border2); align-self: center; margin: 0 2px; }
.streakpill .sp-n.bump { animation: spBump .55s cubic-bezier(.22,.8,.3,1); }
@keyframes spBump { 0% { transform: scale(1); } 35% { transform: scale(1.28); } 100% { transform: scale(1); } }
.qline > span { display: block; }
.qline .qt-cat { margin-top: 3px; opacity: .75; letter-spacing: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@media (prefers-reduced-motion: reduce) { .streakpill .sp-n.bump { animation: none; } }
`;
  document.head.appendChild(st);
})();

window.KitConfig = {
  gear: "#sdGear",
  look: {
    labels: { light: "Paper", dark: "Midnight" },
    get: () => ({ theme: SD_TO_KIT[settings.theme] || "dark", tone: settings.chamTone === "light" || settings.chamTone === "dark" ? settings.chamTone : "any", locked: !!settings.chamLock }),
    set: t => { settings.theme = KIT_TO_SD[t] || "midnight"; settings.chamLock = null; chamCounter = 0; saveSettings(); applyTheme(); sfx.select(); lookChanged(); },
    tone: t => { settings.chamTone = t === "light" || t === "dark" ? t : "auto"; chamCounter = 0; paintChameleon(makeChameleon()); if (settings.chamLock) lockChameleon(); else saveSettings(); lookChanged(); },
    lock: on => { if (on) lockChameleon(); else { settings.chamLock = null; saveSettings(); } },
    reroll: () => { rollChameleon(true); lookChanged(); },
    extras: [{ icon: "🎃", label: "Halloween decorations", sub: "Bats, cobwebs, falling leaves, pumpkins",
      get: () => typeof hwOn === "function" && hwOn(),
      set: on => { settings.halloween = !!on; saveSettings(); if (typeof hwApply === "function") hwApply(); sfx.select(); } },
      { icon: "🎄", label: "Christmas decorations", sub: "Snow, twinkle lights, a jingly ornament",
      get: () => typeof xmOn === "function" && xmOn(),
      set: on => { settings.christmas = !!on; saveSettings(); if (typeof xmApply === "function") xmApply(); sfx.select(); } }],
  },
  tray: [
    { id: "sound", label: "Sound", icon: I.sound(!settings.muted), onClick: () => { settings.muted = !settings.muted; saveSettings(); if (!settings.muted) sfx.select(); kitSync(); } },
    { id: "transfer", label: "Transfer progress", icon: SX_ICON, onClick: () => openTransfer() },
    ...(fsSupported() ? [{ id: "fullscreen", label: "Fullscreen", icon: FS_SVG(isFs()), onClick: () => { sfx.tick(); toggleFullscreen(); } }] : []),
  ],
};
["fullscreenchange", "webkitfullscreenchange"].forEach(e => document.addEventListener(e, kitSync));
document.addEventListener("DOMContentLoaded", () => setTimeout(kitSync, 0));

boot();
