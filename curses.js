/* ===================================================================
   curses.js: a couple of bad-luck setbacks, so a strong hero still has
   to show some mettle
   - The witch's trinket: on some floors (about 1 in 4, floor 2 and up,
     newer floor visits only) a glittering amulet sits on a little stone
     pedestal. Take it and you get a free boon roll that's sure to be
     rare or better... and a witch steps out of the dark and hexes you:
     half your max charge for the rest of the floor. A pale moonpetal
     grows in another room of the same floor: pick it to break the hex.
     Leave the trinket alone and nothing happens.
   - Vampire bites: from floor 3 on, about 1 in 5 regular foes is a
     vampire. Every hit it lands also drains 5 of your max HP for the rest
     of the adventure (never more than 30 in all). Garlic is the lesser
     remedy: while you're drained, a chest you open has a good chance of
     holding a clove that gives 10 of it back.
   State on the floor visit (map): cw (this visit can have a trinket),
   hex (0 none, 1 hexed, 2 broken), ct (trinket taken).
   On the run: drain (max HP the vampires took).
   Built from its own dice, so floors you're already on keep their layout.
   Loaded after tower.js, gambler.js and whall.js.
   =================================================================== */
const CU = { chance: 0.25, vamp: 0.2, bite: 5, cap: 30, garlic: 0.45, garlicBack: 10, biter: null };

/* ---------- the witch's trinket: building it ---------- */
function cuAllowed(run) { const ms = run.map; return !(ms && ms.floor === run.floor) || !!ms.cw; }
const _cuEnsure = ensureMapState;
ensureMapState = function (run) {
  const fresh = !(run.map && run.map.floor === run.floor);
  const ms = _cuEnsure(run);
  if (fresh && ms) ms.cw = true;
  return ms;
};
const _cuGenFloor = genFloor;
genFloor = function (run, seed) {
  const F = _cuGenFloor(run, seed);
  if (F && F.graph && !F.throne && run.floor >= 2 && cuAllowed(run)) {
    try {
      const R = rng32((seed ^ 0x3c6ef372) >>> 0);
      if (R() < CU.chance) {
        const ok = r => !r.trial && !r.loop && !r.pit && !r.stones && !r.secret && r.idx !== F.bossRoom && (F.wrong == null || r.idx !== F.wrong.idx);
        const rooms = shuffled(F.rooms.filter(r => r.idx !== 0 && ok(r)), R);
        let at = null;
        for (const rm of rooms) if (placeObj(R, rm, { id: "cu0", type: "chex" }, {})) { at = rm; break; }
        if (at) {
          const others = shuffled(F.rooms.filter(r => r !== at && ok(r)), R);
          let grown = false;
          for (const rm of others) if (placeObj(R, rm, { id: "cu1", type: "cpetal" }, { wallHug: true })) { grown = true; break; }
          if (!grown) at.objs = at.objs.filter(o => o.id !== "cu0");   // no cure, no curse
        }
      }
    } catch (e) { }
  }
  return F;
};

/* ---------- the hex: half max charge this floor ---------- */
function cuHexed(run) { const ms = run && run.map; return !!(ms && ms.floor === run.floor && ms.hex === 1); }
const _cuMaxCharge = maxChargeOf;
maxChargeOf = function (run, hero) {
  const v = _cuMaxCharge(run, hero);
  return cuHexed(run) ? Math.max(1, Math.ceil(v / 2)) : v;
};

/* ---------- vampire bites: max HP the run has lost ---------- */
const _cuMaxHp = maxHpOf;
maxHpOf = function (run, hero) {
  const v = _cuMaxHp(run, hero);
  return Math.max(40, v - Math.min(CU.cap, (run && run.drain) || 0));
};
const _cuMakeEnemy = makeEnemy;
makeEnemy = function (run) {
  const e = _cuMakeEnemy(run);
  try {
    if (e && !e.boss && run.floor >= 3 && run.floor <= SL(run) + 50) {
      const roll = hashStr(mapSeed(run) + ":vamp:" + run.idx) % 1000 / 1000;   // same foe, same answer, every time
      if (roll < CU.vamp) { e.vamp = true; e.name = "Vampire " + e.name; }
    }
  } catch (err) { }
  return e;
};
// a hit from a vampire also drains max HP (worked out right before the screen redraws)
const _cuSubmit = submitBattle;
submitBattle = function () {
  const b = S.battle;
  CU.biter = b && b.enemy && b.enemy.vamp ? b.enemy : null;
  try { return _cuSubmit.apply(this, arguments); } finally { CU.biter = null; }
};
function cuBite() {
  const b = S.battle; CU.biter = null;
  if (!b || S.feedback !== "incorrect" || b.dying) return;
  const lh = b.lastHit, s = b.s;
  if (!lh || !(lh.dmg > 0)) return;
  const before = s.drain || 0;
  s.drain = Math.min(CU.cap, before + CU.bite);
  lh.bite = s.drain - before;
  s.hp = Math.min(s.hp, maxHpOf(s, b.h));
  if (lh.bite) saveAdv();
}
const _cuRender = render;
render = function () {
  if (CU.biter) { try { cuBite(); } catch (e) { CU.biter = null; } }
  return _cuRender.apply(this, arguments);
};
const _cuViewBattle = viewBattle;
viewBattle = function () {
  let html = _cuViewBattle();
  const b = S.battle; if (!b || !b.enemy) return html;
  if (b.enemy.vamp) html = html.replace('<div class="foesub">Foe', '<div class="foesub">Foe · <b style="color:var(--bad)">Its bites drain max HP</b>');
  const lh = b.lastHit;
  if (lh && lh.bite && S.feedback === "incorrect") html = html.replace("You took " + lh.dmg + " damage", "You took " + lh.dmg + " damage. Its bite drains " + lh.bite + " max HP");
  return html;
};
// garlic in chests: the lesser remedy
const _cuMapSubmit = mapSubmit;
mapSubmit = function () {
  const b = S.battle, Q = S.mapQ;
  const chest = Q && Q.kind === "chest" && b && b.s.map ? b.s.map.opened.length : -1;
  const r = _cuMapSubmit.apply(this, arguments);
  try {
    const s = b && b.s;
    if (chest >= 0 && s && s.map.opened.length > chest && (s.drain || 0) > 0 && Math.random() < CU.garlic) {
      const back = Math.min(CU.garlicBack, s.drain);
      s.drain -= back; s.hp = Math.min(maxHpOf(s, b.h), s.hp + back);
      if (Q.result) Q.result.text += ` Tucked in the corner: a clove of garlic! The vampire's chill fades a little (+${back} max HP back).`;
      sfx.bHeal && sfx.bHeal();
      persistMap(); render();
    }
  } catch (e) { }
  return r;
};

/* ---------- talking to the trinket, the witch and the moonpetal ---------- */
const _cuInteract = interact;
interact = function (o) {
  if (!o || (o.type !== "chex" && o.type !== "cpetal")) return _cuInteract(o);
  const b = S.battle, s = b.s, ms = s.map;
  if (o.type === "chex") {
    if (ms.hex === 1) return say(`The witch leans on her broom and cackles. "Missing something, dearie? They say a moonpetal grows somewhere on this floor. Good luck finding it."`, null, "The Witch");
    if (ms.ct) return say("An empty stone pedestal. A faint smell of burnt sugar hangs in the air.", null, "Pedestal");
    return say("A jewel-bright amulet sits on a little stone pedestal, glittering like it wants to be picked up. Something about this feels too easy.",
      [{ label: "Take it", act: "cuTake" }], "A glittering trinket");
  }
  if (ms.hex === 1) {
    ms.hex = 2; persistMap();
    sfx.bHeal && sfx.bHeal();
    return say("You pick the pale moonpetal. It glows silver in your hand and the witch's hex melts away. Your full charge is back.", null, "Moonpetal");
  }
  return say("A pale flower glowing faintly silver. Old stories say a moonpetal can break a witch's hex.", null, "Moonpetal");
};
function cuTake() {
  const b = S.battle; if (!b || !b.s.map) return;
  const s = b.s, h = b.h, ms = s.map;
  if (ms.ct) return;
  ms.ct = 1; ms.hex = 1;
  s.charge = Math.min(s.charge || 0, maxChargeOf(s, h));
  h.luck = LUCK_MAX;
  if (typeof saveHeroes === "function") saveHeroes();
  persistMap();
  sfx.bFizzle && sfx.bFizzle();
  say(`The moment you lift it, a cackle rings out. A witch steps out of the shadows, broom in hand. "Finders keepers, dearie... but everything has a price!" Purple sparks wrap around you. Hexed: half your max charge for this floor. (You keep the amulet: a free boon roll, sure to be rare or better.)`,
    null, "The Witch", "cuPrize");
}
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-act]"); if (!t) return;
  if (t.dataset.act === "cuTake") return cuTake();
});
const _cuCloseDlg = closeDlg;
closeDlg = function () {
  const d = S.mapDlg;
  if (d && d.then === "cuPrize") { S.mapDlg = null; grantFreeRoll("witch"); return render(); }
  return _cuCloseDlg();
};
const _cuViewLevelUp = viewLevelUp;
viewLevelUp = function () {
  const html = _cuViewLevelUp(), L = S.battle && S.battle.lvl;
  return L && L.src === "witch" ? html.replace("A gift from the shrine", "The witch's amulet") : html;
};
// the map HUD shows the hex and the bites
const _cuViewMap = viewMap;
viewMap = function () {
  let html = _cuViewMap();
  const b = S.battle, s = b && b.s; if (!s) return html;
  const tags = [];
  if (cuHexed(s)) tags.push('<small style="color:#c084fc;margin-left:6px" title="Half your max charge this floor. Find the moonpetal to break it.">Hexed</small>');
  if ((s.drain || 0) > 0) tags.push(`<small style="color:var(--bad);margin-left:6px" title="Vampire bites took this much max HP. Garlic from chests gives some back.">Bitten -${s.drain}</small>`);
  return tags.length ? html.replace("<span>HP</span>", "<span>HP" + tags.join("") + "</span>") : html;
};

/* ---------- drawing ---------- */
function cuPedestal(g, X, Y) {
  g.fillStyle = "rgba(0,0,0,.28)"; g.fillRect(X + 2, Y + T - 3, T - 4, 3);
  g.fillStyle = "#78716c"; g.fillRect(X + 4, Y + 8, 8, 6);
  g.fillStyle = "#a8a29e"; g.fillRect(X + 3, Y + 7, 10, 2); g.fillRect(X + 3, Y + 13, 10, 2);
  g.fillStyle = "#57534e"; g.fillRect(X + 6, Y + 9, 1, 4); g.fillRect(X + 9, Y + 9, 1, 4);
}
function cuDrawTrinket(g, o, ms) {
  const X = o.x * T, Y = o.y * T, t = MS.time;
  cuPedestal(g, X, Y);
  if (ms.ct) {
    if (ms.hex !== 1) return;
    // the witch, leaning on her broom beside the pedestal
    const W = X + 9, bob = Math.floor(t * 2) % 2;
    g.fillStyle = "#78350f"; g.fillRect(W + 6, Y - 6, 1, 20);                                    // broom handle
    g.fillStyle = "#ca8a04"; g.fillRect(W + 4, Y + 12, 5, 3);                                     // bristles
    g.fillStyle = "#3b0764"; g.fillRect(W - 1, Y + 1 + bob, 7, 13 - bob);                         // robe
    g.fillStyle = "#581c87"; g.fillRect(W - 1, Y + 1 + bob, 7, 2);
    g.fillStyle = "#86efac"; g.fillRect(W, Y - 3 + bob, 5, 4);                                    // face
    g.fillStyle = "#14532d"; g.fillRect(W + 1, Y - 2 + bob, 1, 1); g.fillRect(W + 3, Y - 2 + bob, 1, 1); g.fillRect(W + 4, Y - 1 + bob, 2, 1);   // eyes, nose
    g.fillStyle = "#18181b"; g.fillRect(W - 2, Y - 4 + bob, 9, 1); g.fillRect(W, Y - 7 + bob, 5, 3); g.fillRect(W + 1, Y - 9 + bob, 3, 2); g.fillRect(W + 3, Y - 10 + bob, 2, 1);   // hat
    g.fillStyle = "#a855f7"; g.fillRect(W, Y - 5 + bob, 5, 1);
    if (Math.floor(t * 3) % 3 === 0) { g.fillStyle = "#e9d5ff"; g.fillRect(W - 3, Y - 8 + bob, 1, 1); g.fillRect(W + 8, Y - 2, 1, 1); }
    return;
  }
  const lift = Math.round(Math.sin(t * 2.2));
  g.fillStyle = "#eab308"; g.fillRect(X + 6, Y + 1 + lift, 4, 1); g.fillRect(X + 5, Y + 2 + lift, 1, 2); g.fillRect(X + 10, Y + 2 + lift, 1, 2);   // gold chain
  g.fillStyle = "#facc15"; g.fillRect(X + 6, Y + 4 + lift, 4, 3);
  g.fillStyle = "#a21caf"; g.fillRect(X + 7, Y + 5 + lift, 2, 1);                               // gem
  g.fillStyle = "#f0abfc"; g.fillRect(X + 7, Y + 4 + lift, 1, 1);
  const ph = Math.floor(t * 3) % 4;                                                              // a slow twinkle
  if (ph === 0) { g.fillStyle = "#ffffff"; g.fillRect(X + 3, Y + 1, 1, 1); g.fillRect(X + 2, Y + 2, 3, 1); g.fillRect(X + 3, Y + 3, 1, 1); }
  if (ph === 2) { g.fillStyle = "#fef9c3"; g.fillRect(X + 12, Y + 3, 1, 1); }
}
function cuDrawPetal(g, o, ms) {
  const X = o.x * T, Y = o.y * T, t = MS.time, picked = ms.hex === 2;
  g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(X + 4, Y + T - 3, T - 8, 2);
  g.fillStyle = "#15803d"; g.fillRect(X + 7, Y + 7, 1, 7); g.fillRect(X + 5, Y + 11, 2, 1); g.fillRect(X + 8, Y + 9, 2, 1);   // stem and leaves
  if (picked) return;
  const glow = ms.hex === 1 ? (Math.floor(t * 2) % 2 ? "#ffffff" : "#e0e7ff") : "#c7d2fe";
  g.fillStyle = glow; g.fillRect(X + 6, Y + 4, 3, 3); g.fillRect(X + 5, Y + 5, 5, 1); g.fillRect(X + 7, Y + 3, 1, 5);
  g.fillStyle = "#fde68a"; g.fillRect(X + 7, Y + 5, 1, 1);
  if (ms.hex === 1 && Math.floor(t * 3) % 3 === 0) { g.fillStyle = "#e0e7ff"; g.fillRect(X + 3, Y + 2, 1, 1); g.fillRect(X + 11, Y + 4, 1, 1); }
}
const _cuThings = mapThings;
mapThings = function (g, things, dt) {
  const r = _cuThings(g, things, dt);
  const b = S.battle, ms = b && b.s && b.s.map; if (!ms) return r;
  const rm = curRoom(); if (!rm) return r;
  rm.objs.forEach(o => {
    if (o.type === "chex") things.push({ y: o.y, draw: () => cuDrawTrinket(g, o, ms) });
    else if (o.type === "cpetal") things.push({ y: o.y, draw: () => cuDrawPetal(g, o, ms) });
  });
  return r;
};
