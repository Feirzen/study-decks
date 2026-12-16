/* items.js - pixel art for the things you carry: Tome of Memory, mana crystals, keys and each
   story's quest items. itemIcon(id, px) gives a <canvas>; every render paints the new ones.
   Art is plain pixel rows (one letter = one colour, "." = clear), same style as the map props.
   Also: the trap ambush on the map gets a jump-scare animation. */

const ITEM_ART = {
  bag: { name: "Backpack", pal: { o: "#1c1209", b: "#8b5a2b", B: "#b7793f", h: "#e0a868", d: "#5c3a1a", s: "#3f2a14", y: "#facc15" }, rows: [
    "....oooo....",
    "...oo..oo...",
    "..oooooooo..",
    ".ohBBBBBBbo.",
    ".oBBBBBBBbo.",
    "sodddyydddos",
    "sobbbyybbbos",
    "sobooooooobs",
    "sobohBBBdobs",
    "sobobbbbdobs",
    "sobooooooobs",
    "sobbbbbbbbds",
    ".oooooooooo."] },
  tome: { name: "Tome of Memory", pal: { o: "#1c1917", p: "#5b21b6", P: "#8b5cf6", g: "#f59e0b", G: "#fde68a", w: "#f5f5f4", W: "#a8a29e", r: "#e11d48" }, rows: [
    ".oooooooooo.",
    "oPPPPPPPPPgo",
    "oPppppppppgo",
    "oPppgGGgppgo",
    "oPpgGrrGgpgo",
    "oPpgrGGrgpgo",
    "oPppgrrgppgo",
    "oPpppggpppgo",
    "oPppppppppgo",
    "oPPPPPPPPPgo",
    "owwwwwwwwwWo",
    ".oooooooooo."] },
  mana: { name: "Mana crystal", pal: { o: "#0b1530", c: "#3b82f6", C: "#93c5fd", w: "#ffffff", d: "#1e3a8a" }, rows: [
    ".....oo.....",
    "....oCwo....",
    "...oCwCco...",
    "..oCwCccco..",
    ".oCwCcccdco.",
    ".oCCcccdddo.",
    "oCCcccccddco",
    ".oCcccccddo.",
    "..oCcccddo..",
    "...oCcddo...",
    "....ocdo....",
    ".....oo....."] },
  key: { name: "Rusty key", pal: { o: "#292524", y: "#ca8a04", Y: "#fde047", d: "#854d0e" }, rows: [
    "............",
    ".oooo.......",
    "oYYyyo......",
    "oY..yoooooo.",
    "oy..yyyyyyyo",
    "oyyyydddddo.",
    ".oooo.oyoyo.",
    "......oyoyo.",
    ".......o.o..",
    "............"] },
  fang: { name: "Monster fang", pal: { o: "#292524", w: "#f5f5f4", W: "#d6d3d1", r: "#9f1239" }, rows: [
    "..oooooo..",
    ".orrrrrro.",
    ".owwwwWWo.",
    "..owwwWo..",
    "..owwWWo..",
    "...owWo...",
    "...owWo...",
    "....oo...."] },
  membrane: { name: "Membrane scrap", pal: { o: "#14532d", g: "#4ade80", G: "#bbf7d0", d: "#16a34a" }, rows: [
    "..oooo....",
    ".oGGggoo..",
    "oGggggggo.",
    "ogggdgggo.",
    ".oggggdggo",
    ".ogdggggo.",
    "..ogggoo..",
    "...ooo...."] },
  ember: { name: "Ember shard", pal: { o: "#431407", r: "#ea580c", y: "#fde047", Y: "#fef9c3", d: "#9a3412" }, rows: [
    "....o.....",
    "...oyo....",
    "...oYyo...",
    "..oyYyro..",
    "..oyyrro..",
    ".oyyrrdo..",
    ".oyrrrdo..",
    "..ordddo..",
    "...oooo..."] },
  trinket: { name: "Goblin trinket", pal: { o: "#292524", y: "#ca8a04", Y: "#fde68a", g: "#16a34a", G: "#86efac" }, rows: [
    "...oooo...",
    "..oyYYyo..",
    "...oyyo...",
    "..ooooo...",
    ".ogGGggo..",
    ".oGGgggo..",
    ".oggggdo..",
    "..ogggo...",
    "...ooo...."] },
  pearl: { name: "Black pearl", pal: { o: "#030712", b: "#374151", d: "#111827", W: "#f3f4f6", w: "#9ca3af" }, rows: [
    "..oooo..",
    ".obbbbo.",
    "obWwbbbo",
    "obwbbbbo",
    "obbbbbdo",
    "obbbbddo",
    ".obddddo",
    "..oooo.."] },
  cog: { name: "Loose cog", pal: { o: "#1c1917", g: "#a16207", G: "#facc15", d: "#713f12" }, rows: [
    "...oo.oo...",
    "..oGGoGGo..",
    ".oGGggggdo.",
    "oGGgoooggdo",
    ".oggo..ogdo",
    ".oggo..ogo.",
    "oggdoooggdo",
    ".ogdddddgo.",
    "..odoodo...",
    "...oo.oo..."] },
  frost: { name: "Frost crystal", pal: { o: "#0c4a6e", c: "#7dd3fc", C: "#e0f2fe", w: "#ffffff" }, rows: [
    "....o....",
    "..o.oCo.o",
    "...oCwo..",
    ".ooCwCoo.",
    "oCwwwwwCo",
    ".ooCwCoo.",
    "...oCco..",
    "..o.oco.o",
    "....o...."] },
  scarab: { name: "Scarab shell", pal: { o: "#042f2e", t: "#0d9488", T: "#5eead4", g: "#eab308" }, rows: [
    "..o....o..",
    "...oooo...",
    "..ogggo...",
    ".oTTotto..",
    "oTTtottto.",
    "oTttottdo.",
    "otttottto.",
    ".ottottdo.",
    "..oooooo..",
    ".o..oo..o."] },
  ticket: { name: "Lost ticket", pal: { o: "#431407", r: "#f97316", R: "#fdba74", y: "#fef08a" }, rows: [
    "oooooooooooo",
    "oRRRRRRRRRRo",
    ".rryyrrrrrr.",
    "orryyrrr.r.o",
    "orrrrrrrrrro",
    ".rrrrrryyrr.",
    "oRRRRRRRRRRo",
    "oooooooooooo"] },
};
const QUEST_ITEM_ID = { classic: "fang", shrunk: "membrane", volcano: "ember", princess: "trinket",
  sunken: "pearl", clockwork: "cog", frost: "frost", desert: "scarab", carnival: "ticket" };

function itemIcon(id, px, cls, delay) {
  const a = ITEM_ART[id]; if (!a) return "";
  const w = a.rows[0].length, h = a.rows.length, k = px || 2;
  return `<canvas class="itemic ${cls || ""}" data-item="${id}" width="${w}" height="${h}" style="width:${w * k}px;height:${h * k}px${delay ? `;animation-delay:${delay}s, ${delay + 0.55}s` : ""}" title="${esc(a.name)}" aria-label="${esc(a.name)}"></canvas>`;
}
function paintItems(root) {
  (root || document).querySelectorAll("canvas[data-item]:not([data-done])").forEach(cv => {
    const a = ITEM_ART[cv.dataset.item]; if (!a) return;
    const g = cv.getContext("2d"); g.clearRect(0, 0, cv.width, cv.height);
    a.rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const c = a.pal[r[x]]; if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); } } });
    cv.dataset.done = "1";
  });
}
function questItemId(s) { return QUEST_ITEM_ID[s && s.story] || "fang"; }

/* ---------- the bag: everything you carry, always one tap away ---------- */
const ITEM_INFO = {
  tome: "Brings back a boon this hero has had before. Using it is free: it doesn't cost a level-up pick.",
  mana: "Each one adds +1 to your max technique charge for the rest of this adventure.",
  key: "Opens a locked door on this floor.",
};
function bagItems(s, h) {
  const out = [], ms = s && s.map;
  if (h && h.tomes) out.push({ id: "tome", n: h.tomes });
  if (s && s.mana) out.push({ id: "mana", n: s.mana });
  if (ms && ms.keys) out.push({ id: "key", n: ms.keys });
  if (ms && ms.quest === 1 && ms.items) out.push({ id: questItemId(s), n: ms.items, need: ms.need });
  return out;
}
function bagHtml(s, h) {
  const its = bagItems(s, h);
  return `<button class="bagbtn" data-bag="open" data-nonav="1" title="Your bag">${itemIcon("bag", 1.75)}${its.length ? its.map(x => `<span class="bagchip">${itemIcon(x.id, 1.5)}${x.n > 1 ? "×" + x.n : ""}</span>`).join("") : `<span class="bagempty">Bag</span>`}</button>`;
}
function bagModalHtml() {
  const b = S.battle; if (!b) return "";
  const s = b.s, h = b.h, its = bagItems(s, h), tomeOk = h.tomes > 0 && typeof tomeChoices === "function" && tomeChoices(h).length;
  return `<div class="bagwrap"><div class="rd-head"><div><div class="eyebrow" style="color:var(--accent)">${esc(h.name)}'s</div>
      <div style="font-size:20px;font-weight:bold;margin-top:4px">Bag</div></div><button class="rd-x" data-act="closeModal" aria-label="Close">✕</button></div>
    ${its.length ? its.map(x => `<div class="bagrow">${itemIcon(x.id, 4, "bob")}
      <div style="flex:1"><div style="font-weight:bold">${esc(ITEM_ART[x.id].name)} <span class="muted">×${x.n}${x.need ? " of " + x.need : ""}</span></div>
      <div class="muted" style="font-size:13px;line-height:1.45">${esc(ITEM_INFO[x.id] || "For the stranger's quest on this floor. Bring them all back.")}</div>
      ${x.id === "tome" ? (tomeOk ? `<button class="baguse" data-bag="tome">${itemIcon("tome", 1.5)} Use a Tome</button>` : `<div class="muted" style="font-size:12px;margin-top:6px">Nothing to bring back yet. Every boon this hero holds from now on is remembered.</div>`) : ""}</div></div>`).join("")
      : `<div class="muted">Nothing yet. Chests, guardians and bosses drop things.</div>`}</div>`;
}
function bagTomeHtml(boon) {
  const h = S.battle.h, slots = heroBoons(h);
  const head = `<div class="rd-head"><div><div class="eyebrow" style="color:var(--accent);display:flex;align-items:center;gap:6px">${itemIcon("tome", 1.5)} Tome of Memory · ${h.tomes} left</div>
    <div style="font-size:18px;font-weight:bold;margin-top:4px">${boon ? "Which boon makes room for " + esc(boonById(boon).name) + "?" : "Bring back which boon?"}</div></div><button class="rd-x" data-act="closeModal" aria-label="Close">✕</button></div>`;
  const tile = (bn, attrs, label) => { const R = RARITY[bn.r]; return `<button class="tomeopt" ${attrs} style="--rc:${R.color}">
      <span class="tomeopt-top"><b>${label || esc(bn.name)}</b><span class="tomeopt-r">${R.label}</span></span><span class="tomeopt-t">${esc(bn.text)}</span></button>`; };
  const opts = boon
    ? slots.map((id, i) => tile(boonById(id), `data-bag="slot" data-i="${i}" data-boon="${boon}"`, "Replace " + esc(boonById(id).name))).join("")
    : tomeChoices(h).map(id => tile(boonById(id), `data-bag="pick" data-boon="${id}"`)).join("");
  return `<div class="bagwrap">${head}<div class="tomegrid">${opts}</div><button class="bagback" data-bag="open">← Back to bag</button></div>`;
}
function bagTomeApply(i, id) {
  const b = S.battle, h = b.h, slots = heroBoons(h);
  if (!(h.tomes > 0) || !boonById(id) || !(i >= 0 && i < slots.length)) return;
  const old = slots[i];
  if (old) tomeRemember(h, old);
  h.boonPast = (h.boonPast || []).filter(x => x !== id);
  slots[i] = id; h.boons = slots; h.boonsAt = Date.now(); h.tomes--;
  saveAdv(); saveHeroes();
  closeModal(); render();
  sfx.bLevel && sfx.bLevel();
  itemToast("tome", boonById(id).name + " is back!" + (old ? " " + boonById(old).name + " went into the tome." : ""));
}

/* ---------- "you found..." pop-up ---------- */
let toastQ = [], toastBusy = false;
function itemToast(id, text, delay) {
  if (!ITEM_ART[id]) return;
  setTimeout(() => { toastQ.push({ id, text }); if (!toastBusy) nextToast(); }, (delay || 0) * 1000);
}
function nextToast() {
  const t = toastQ.shift(); if (!t) { toastBusy = false; return; }
  toastBusy = true;
  const el = document.createElement("div"); el.className = "itemtoast";
  el.innerHTML = `<div class="itemtoast-glow"></div>${itemIcon(t.id, 4, "pop")}<div><div class="itemtoast-k">You found</div><div class="itemtoast-n">${esc(ITEM_ART[t.id].name)}</div>${t.text ? `<div class="itemtoast-t">${esc(t.text)}</div>` : ""}</div>`;
  document.body.appendChild(el); paintItems(el);
  sfx.tick && sfx.tick();
  el.addEventListener("click", () => el.classList.add("out"));
  setTimeout(() => el.classList.add("out"), 2900);
  setTimeout(() => { el.remove(); nextToast(); }, 3300);
}

document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-bag]"); if (!t || !S.battle) return;
  ev.preventDefault(); ev.stopPropagation();
  const k = t.dataset.bag;
  if (k === "open") showModal(bagModalHtml());
  else if (k === "tome") showModal(bagTomeHtml(null));
  else if (k === "pick") { const slots = heroBoons(S.battle.h), e = slots.indexOf(null); if (e >= 0) bagTomeApply(e, t.dataset.boon); else showModal(bagTomeHtml(t.dataset.boon)); }
  else if (k === "slot") bagTomeApply(+t.dataset.i, t.dataset.boon);
  paintItems();
}, true);

(function () {
  const _itSaveHeroes = saveHeroes;
  saveHeroes = function () {
    try { loadHeroes().heroes.forEach(h => { const now = heroBoons(h).filter(Boolean); if (now.length) h.boonEver = [...new Set([...(h.boonEver || []), ...now])].slice(-80); }); } catch (e) {}
    return _itSaveHeroes.apply(this, arguments);
  };
  const _itBaseRender = render;
  render = function () {
    _itBaseRender.apply(this, arguments);
    try { ambushDecorate(); } catch (e) {}
    paintItems();
  };

  /* ---------- the ambush jump-scare ---------- */
  window.__ambushFx = null;
  function ambushDecorate() {
    const fx = window.__ambushFx;
    if (!fx || S.screen !== "map") return;
    if (Date.now() - fx.at > 2600) { window.__ambushFx = null; return; }
    const box = document.getElementById("mapbox"); if (!box || box.querySelector(".ambushfx")) return;
    box.classList.remove("ambush-shake"); void box.offsetWidth; box.classList.add("ambush-shake");
    const el = document.createElement("div"); el.className = "ambushfx";
    el.innerHTML = `<div class="ambush-flash"></div><div class="ambush-foe">${spriteCanvas(fx.key, 5, true)}</div><div class="ambush-bang">!</div>`;
    box.appendChild(el);
    const cv = el.querySelector("canvas[data-sprite]");
    if (cv && typeof drawSprite === "function") drawSprite(cv, cv.dataset.sprite, +(cv.dataset.scale || 5), true);
    setTimeout(() => { el.remove(); box.classList.remove("ambush-shake"); }, 1900);
  }

  const st = document.createElement("style");
  st.textContent = `
canvas.itemic { image-rendering: pixelated; image-rendering: crisp-edges; vertical-align: middle; display: inline-block; }
canvas.itemic.bob { animation: itemBob 2.2s ease-in-out infinite; }
canvas.itemic.pop { animation: itemPop .55s cubic-bezier(.2,1.6,.4,1) both, itemBob 2.2s ease-in-out .55s infinite; filter: drop-shadow(0 0 6px color-mix(in srgb, var(--star) 60%, transparent)); }
@keyframes itemBob { 50% { translate: 0 -3px; } }
@keyframes itemPop { from { scale: .2; opacity: 0; rotate: -20deg; } }
.lootrow { display: flex; gap: 14px; align-items: flex-end; flex-wrap: wrap; margin: 4px 0 8px; }
.lootrow .loot { display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 11px; color: var(--muted); }
.bagchip { display: inline-flex; align-items: center; gap: 3px; font: 700 11px ui-monospace, 'SF Mono', Menlo, Consolas, monospace; color: var(--text);
  background: var(--surface2); border: 1px solid var(--border2); border-radius: 999px; padding: 1px 7px 1px 4px; margin-left: 4px; vertical-align: middle; }
.maplist .itemic { margin-right: 4px; }
.bagbtn { display: inline-flex; align-items: center; gap: 3px; font-size: 13px; line-height: 1; padding: 3px 8px 3px 6px; margin-left: 4px; vertical-align: middle;
  border-radius: 999px; border: 1px solid var(--border2); background: var(--surface2); color: var(--text); cursor: pointer; transition: transform .15s ease, border-color .2s ease; }
.bagbtn:hover { transform: translateY(-1px); border-color: var(--accent); }
.bagbtn .bagchip { margin-left: 2px; padding: 1px 5px 1px 3px; border: 0; background: transparent; }
.bagempty { font: 700 11px ui-monospace, 'SF Mono', Menlo, Consolas, monospace; color: var(--muted); margin-left: 3px; }
.modal:has(.bagwrap) { width: min(560px, calc(100vw - 24px)); max-height: calc(100vh - 32px); max-height: calc(100dvh - 32px); display: flex; flex-direction: column; overflow: hidden; }
.bagwrap { display: flex; flex-direction: column; min-height: 0; max-height: calc(100vh - 80px); max-height: calc(100dvh - 80px); }
.bagwrap .rd-head { flex: none; }
.baguse { display: inline-flex; align-items: center; gap: 6px; margin-top: 8px; padding: 8px 14px; border-radius: 10px; cursor: pointer;
  font: 700 13px ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif; color: #fff; border: 1px solid #7c3aed;
  background: linear-gradient(180deg, #8b5cf6, #6d28d9); box-shadow: 0 4px 14px rgba(109,40,217,.35); transition: transform .15s ease, filter .15s ease; }
.baguse:hover { transform: translateY(-1px); filter: brightness(1.08); }
.tomegrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 8px; overflow-y: auto; min-height: 0; padding: 2px 2px 4px; margin-top: 4px; }
.tomeopt { display: flex; flex-direction: column; gap: 4px; text-align: left; padding: 9px 11px; border-radius: 11px; cursor: pointer; color: var(--text);
  background: color-mix(in srgb, var(--rc) 9%, var(--surface2)); border: 1px solid color-mix(in srgb, var(--rc) 45%, var(--border)); border-left: 4px solid var(--rc);
  transition: transform .15s ease, border-color .15s ease, background .15s ease; font: inherit; }
.tomeopt:hover { transform: translateY(-1px); background: color-mix(in srgb, var(--rc) 16%, var(--surface2)); }
.tomeopt-top { display: flex; align-items: baseline; gap: 6px; }
.tomeopt-top b { flex: 1; font-size: 14px; }
.tomeopt-r { font: 700 9.5px ui-monospace, 'SF Mono', Menlo, Consolas, monospace; letter-spacing: 1px; text-transform: uppercase; color: var(--rc); }
.tomeopt-t { font-size: 12px; line-height: 1.4; color: var(--muted); }
.bagback { flex: none; align-self: flex-start; margin-top: 10px; border: 1px solid var(--border2); background: var(--surface2); color: var(--text); border-radius: 10px; padding: 7px 12px; cursor: pointer; font: 600 13px ui-sans-serif, system-ui, sans-serif; }
.bagrow { display: flex; gap: 14px; align-items: flex-start; text-align: left; padding: 12px 0; border-top: 1px solid var(--border); }
.bagrow:first-of-type { border-top: 0; }
.itemtoast { position: fixed; z-index: 80; left: 50%; top: 18px; translate: -50% 0; display: flex; align-items: center; gap: 14px; padding: 12px 18px 12px 14px;
  border-radius: 14px; border: 2px solid var(--star); background: color-mix(in srgb, var(--surface) 88%, transparent); color: var(--text);
  -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); box-shadow: 0 14px 40px rgba(0,0,0,.4); cursor: pointer; overflow: hidden;
  animation: toastIn .45s cubic-bezier(.2,1.4,.4,1) both; max-width: min(420px, calc(100vw - 24px)); }
.itemtoast.out { animation: toastOut .35s ease both; }
@keyframes toastIn { from { opacity: 0; translate: -50% -30px; scale: .9; } }
@keyframes toastOut { to { opacity: 0; translate: -50% -20px; } }
.itemtoast-glow { position: absolute; inset: -40% auto -40% -30%; width: 60%; background: radial-gradient(circle, color-mix(in srgb, var(--star) 35%, transparent), transparent 70%); pointer-events: none; }
.itemtoast-k { font: 700 10px ui-monospace, 'SF Mono', Menlo, Consolas, monospace; letter-spacing: 2px; text-transform: uppercase; color: var(--star); }
.itemtoast-n { font-weight: bold; font-size: 17px; margin-top: 2px; }
.itemtoast-t { font-size: 12.5px; color: var(--muted); margin-top: 3px; line-height: 1.4; }
#mapbox.ambush-shake { animation: ambushShake .45s steps(6) 1; }
@keyframes ambushShake { 20% { translate: -6px 2px; } 40% { translate: 5px -3px; } 60% { translate: -4px 1px; } 80% { translate: 3px 0; } }
.ambushfx { position: absolute; inset: 0; z-index: 30; pointer-events: none; overflow: hidden; }
.ambush-flash { position: absolute; inset: 0; background: radial-gradient(circle at 50% 55%, rgba(239,68,68,.0) 20%, rgba(127,29,29,.55) 100%); animation: ambushFlash 1.8s ease both; }
@keyframes ambushFlash { 0% { opacity: 0; } 12% { opacity: 1; } 60% { opacity: .8; } 100% { opacity: 0; } }
.ambush-foe { position: absolute; left: 50%; bottom: 36%; translate: -50% 0; animation: ambushLeap 1.8s cubic-bezier(.2,.9,.3,1) both; filter: drop-shadow(0 6px 0 rgba(0,0,0,.45)); }
.ambush-foe canvas { image-rendering: pixelated; display: block; }
@keyframes ambushLeap { 0% { transform: translateY(70%) scale(.4); opacity: 0; } 22% { transform: translateY(-18%) scale(1.15); opacity: 1; } 34% { transform: translateY(0) scale(1); } 80% { opacity: 1; } 100% { transform: translateY(0) scale(1); opacity: 0; } }
.ambush-bang { position: absolute; left: 50%; top: 14%; translate: -50% 0; font: 900 46px ui-monospace, Menlo, monospace; color: #fde047;
  text-shadow: 3px 3px 0 #7f1d1d, -2px -2px 0 #000; animation: ambushBang 1.6s steps(8) both; }
@keyframes ambushBang { 0% { transform: scale(0); } 15% { transform: scale(1.4); } 25%, 75% { transform: scale(1); opacity: 1; } 100% { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .itemtoast, .itemtoast.out { animation: none; } canvas.itemic.bob, canvas.itemic.pop, .ambush-foe, .ambush-bang, #mapbox.ambush-shake { animation: none; } }
`;
  document.head.appendChild(st);
})();
