/* items.js - pixel art for the things you carry: Tome of Memory, mana crystals, keys and each
   story's quest items. itemIcon(id, px) gives a <canvas>; every render paints the new ones.
   Art is plain pixel rows (one letter = one colour, "." = clear), same style as the map props.
   Also: the trap ambush on the map gets a jump-scare animation. */

const ITEM_ART = {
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

/* a small carried-items strip: mana crystals (this run) and Tomes of Memory (the hero) */
function bagHtml(s, h) {
  const out = [];
  if (s && s.mana) out.push(`<span class="bagchip" title="Mana crystals: +${s.mana} max charge this run">${itemIcon("mana", 1.5)}×${s.mana}</span>`);
  if (h && h.tomes) out.push(`<span class="bagchip" title="Tomes of Memory: spend one at a level-up to bring back a lost boon">${itemIcon("tome", 1.5)}×${h.tomes}</span>`);
  return out.join("");
}

(function () {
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
@media (prefers-reduced-motion: reduce) { canvas.itemic.bob, canvas.itemic.pop, .ambush-foe, .ambush-bang, #mapbox.ambush-shake { animation: none; } }
`;
  document.head.appendChild(st);
})();
