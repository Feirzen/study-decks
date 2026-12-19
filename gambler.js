/* ===================================================================
   gambler.js: the Bone Gambler, a skeleton in a top hat who'll roll you
   - On some floors (about 1 in 3, newer floor visits only) a skeleton sits
     in one of the rooms with a cup of bone dice.
   - Talk to him and you can roll the bones once per floor: 2 dice each.
       You roll higher: he loads your luck to the max and hands you a free
         boon roll, so it's a sure rare or legendary.
       He rolls higher: he takes 30% of your max HP (never your last 1 HP).
       A tie: roll again.
   - He won't play if you're already under a third of your HP.
   State on the floor visit (map): gw (this visit can have him), gb (played).
   Built from its own dice, so floors you're already on keep their layout.
   Loaded after tower.js.
   =================================================================== */
const GB = { chance: 0.35, rolling: false };
const GB_DIE = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
function gamblerAllowed(run) { const ms = run.map; return !(ms && ms.floor === run.floor) || !!ms.gw; }
const _gbEnsure = ensureMapState;
ensureMapState = function (run) {
  const fresh = !(run.map && run.map.floor === run.floor);
  const ms = _gbEnsure(run);
  if (fresh && ms) ms.gw = true;
  return ms;
};
const _gbGenFloor = genFloor;
genFloor = function (run, seed) {
  const F = _gbGenFloor(run, seed);
  if (F && F.graph && !F.throne && gamblerAllowed(run)) {
    try {
      const R = rng32((seed ^ 0x7f4a7c15) >>> 0);
      if (R() < GB.chance) {
        const rooms = shuffled(F.rooms.filter(r => r.idx !== 0 && r.idx !== F.bossRoom && !r.trial && !r.loop && !r.pit && !r.stones && !r.secret), R);
        for (const rm of rooms) if (placeObj(R, rm, { id: "gb0", type: "sgamb" }, {})) break;
      }
    } catch (e) { }
  }
  return F;
};

/* ---------- playing ---------- */
const _gbInteract = interact;
interact = function (o) {
  if (!o || o.type !== "sgamb") return _gbInteract(o);
  const b = S.battle, s = b.s, ms = s.map, mx = maxHpOf(s, b.h);
  if (ms.gb) return say(`"Come back next floor, friend. The bones need their rest." He tips his hat.`, null, "Bone Gambler");
  if (s.hp < mx / 3) return say(`"You look half dead already. Come back when you've got something to lose." His jaw clacks. Was that a laugh?`, null, "Bone Gambler");
  return say(`A grinning skeleton in a battered top hat rattles a cup of bone dice. "Fancy a wager? Two dice each. Roll higher than me and I'll load your luck for a rare boon or better. Roll lower, and I keep ${Math.ceil(mx * 0.3)} of your HP."`,
    [{ label: "Roll the bones", act: "gbRoll" }], "Bone Gambler");
};
function gbRoll() {
  const b = S.battle; if (!b || !b.s.map || b.s.map.gb || GB.rolling) return;
  GB.rolling = true;
  say("The dice clatter across the stone...", null, "Bone Gambler");
  sfx.tick && sfx.tick();
  setTimeout(() => { sfx.tick && sfx.tick(); }, 220);
  setTimeout(() => {
    GB.rolling = false;
    if (S.screen !== "map" || !S.battle || !S.battle.s.map) return;
    const s = S.battle.s, h = S.battle.h, ms = s.map, mx = maxHpOf(s, h);
    const d = () => 1 + Math.floor(Math.random() * 6), you = [d(), d()], him = [d(), d()];
    const a = you[0] + you[1], z = him[0] + him[1];
    const line = `You roll ${GB_DIE[you[0]]} ${GB_DIE[you[1]]} (${a}). He rolls ${GB_DIE[him[0]]} ${GB_DIE[him[1]]} (${z}).`;
    if (a === z) {
      return say(`${line} A tie! "Well, that won't do. Again!"`, [{ label: "Roll again", act: "gbRoll" }], "Bone Gambler");
    }
    ms.gb = 1;
    if (a > z) {
      h.luck = LUCK_MAX;
      if (typeof saveHeroes === "function") saveHeroes();
      sfx.bVictory && sfx.bVictory();
      persistMap();
      return say(`${line} "Bah! Beginner's luck." He blows on your hands for luck and they glow green. (a free boon roll, sure to be rare or better)`, null, "Bone Gambler", "gbPrize");
    }
    const loss = Math.min(Math.ceil(mx * 0.3), Math.max(0, s.hp - 1));
    s.hp = Math.max(1, s.hp - loss);
    sfx.bHurt && sfx.bHurt();
    persistMap();
    say(`${line} He cackles and pockets a little of your life. (-${loss} HP)`, null, "Bone Gambler");
  }, 700);
}
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-act]"); if (!t) return;
  if (t.dataset.act === "gbRoll") return gbRoll();
});
// closing the winning dialog hands over the roll
const _gbCloseDlg = closeDlg;
closeDlg = function () {
  const d = S.mapDlg;
  if (d && d.then === "gbPrize") { S.mapDlg = null; grantFreeRoll("gambler"); return render(); }
  return _gbCloseDlg();
};
// the level-up card says where the roll came from
const _gbViewLevelUp = viewLevelUp;
viewLevelUp = function () {
  const html = _gbViewLevelUp(), L = S.battle && S.battle.lvl;
  return L && L.src === "gambler" ? html.replace("A gift from the shrine", "The Bone Gambler's prize") : html;
};

/* ---------- drawing ---------- */
function gbDraw(g, o, played) {
  const X = o.x * T, Y = o.y * T, t = MS.time, shake = played ? 0 : Math.round(Math.sin(t * 9) * (Math.floor(t * 0.8) % 3 === 0 ? 1 : 0));
  g.fillStyle = "rgba(0,0,0,.28)"; g.fillRect(X + 2, Y + T - 3, T - 4, 3);
  g.fillStyle = "#6b4423"; g.fillRect(X + 4, Y + 11, 8, 2); g.fillStyle = "#4a2f18"; g.fillRect(X + 5, Y + 13, 1, 2); g.fillRect(X + 10, Y + 13, 1, 2);   // stool
  const bone = "#e7e5e4", dim = "#a8a29e";
  g.fillStyle = bone; g.fillRect(X + 7, Y + 3, 2, 8);                                        // spine
  g.fillRect(X + 5, Y + 4, 6, 1); g.fillRect(X + 5, Y + 6, 6, 1); g.fillRect(X + 6, Y + 8, 4, 1);   // ribs
  g.fillStyle = dim; g.fillRect(X + 5, Y + 10, 6, 1);                                         // pelvis
  g.fillStyle = bone; g.fillRect(X + 5, Y + 11, 2, 1); g.fillRect(X + 9, Y + 11, 2, 1); g.fillRect(X + 4, Y + 12, 1, 3); g.fillRect(X + 11, Y + 12, 1, 3);   // legs
  g.fillRect(X + 4, Y + 4, 1, 4);                                                             // left arm
  g.fillRect(X + 11, Y + 4, 1, 3 + shake);                                                    // right arm, shaking the cup
  g.fillStyle = "#7c2d12"; g.fillRect(X + 11, Y + 6 + shake, 3, 3); g.fillStyle = "#9a3412"; g.fillRect(X + 11, Y + 6 + shake, 3, 1);
  g.fillStyle = "#f5f5f4"; g.fillRect(X + 4, Y - 4, 8, 6);                                    // skull
  g.fillStyle = bone; g.fillRect(X + 5, Y + 2, 6, 1);
  g.fillStyle = "#1c1917"; g.fillRect(X + 5, Y - 2, 2, 2); g.fillRect(X + 9, Y - 2, 2, 2); g.fillRect(X + 8, Y, 1, 1);
  g.fillRect(X + 6, Y + 2, 1, 1); g.fillRect(X + 8, Y + 2, 1, 1);                             // teeth gaps
  if (Math.floor(t * 1.2) % 4) { g.fillStyle = "#a3e635"; g.fillRect(X + 6, Y - 1, 1, 1); g.fillRect(X + 9, Y - 1, 1, 1); }   // a little glow in the eyes
  g.fillStyle = "#18181b"; g.fillRect(X + 3, Y - 5, 10, 1); g.fillRect(X + 5, Y - 10, 6, 5);  // top hat
  g.fillStyle = "#7f1d1d"; g.fillRect(X + 5, Y - 6, 6, 1);
  // two dice on the floor
  const die = (x, y) => { g.fillStyle = "#fafaf9"; g.fillRect(x, y, 3, 3); g.fillStyle = "#1c1917"; g.fillRect(x + 1, y + 1, 1, 1); };
  die(X, Y + 13); die(X + 13, Y + 12);
}
const _gbThings = mapThings;
mapThings = function (g, things, dt) {
  const r = _gbThings(g, things, dt);
  const b = S.battle, ms = b && b.s && b.s.map; if (!ms) return r;
  const rm = curRoom(), o = rm && rm.objs.find(x => x.type === "sgamb");
  if (o) things.push({ y: o.y, draw: () => gbDraw(g, o, !!ms.gb) });
  return r;
};
