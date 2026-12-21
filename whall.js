/* ===================================================================
   whall.js: the Winding Hall gets harder (three in a row)
   - The hall now has a way out on every side: painted-stone arches fill
     any side that had no door.
   - The statue points one way at a time. Follow it and the hall loops you
     back in, and the statue turns to point somewhere new. Follow it three
     times in a row and the magic breaks for good (+20 XP).
   - Take any other way (not the door you came in by) and you end up in a
     cramped little room instead, one of three:
       The madman: a statue of an adventurer clutching their head.
       The pest: the door slams and an easy foe crawls out. Beat it to leave.
       The thorns: a tiny room choked with brambles that scratch you.
     Walk out its door and you're back at the start of the hall, count reset.
   - The door you came in by always works, so you can never get stuck.
   State on the floor visit (map): wh (this visit gets the new hall),
   whk {room: follows so far}, wt {kind, side, hall} (the wrong-turn room).
   Built from its own dice, so floors you're already on keep their layout.
   Loaded after tower.js, secret.js and gambler.js.
   =================================================================== */
const WH = { need: 3, kinds: ["mad", "pest", "thorns"] };
function whAllowed(run) { const ms = run.map; return !(ms && ms.floor === run.floor) || !!ms.wh; }
const _whEnsure = ensureMapState;
ensureMapState = function (run) {
  const fresh = !(run.map && run.map.floor === run.floor);
  const ms = _whEnsure(run);
  if (fresh && ms) ms.wh = true;
  return ms;
};

/* ---------- building it ---------- */
const _whGenFloor = genFloor;
genFloor = function (run, seed) {
  const F = _whGenFloor(run, seed);
  if (F && F.graph && !F.throne && whAllowed(run)) {
    try {
      const hall = F.rooms.find(r => r.loop);
      if (hall) {
        whArches(hall);
        const wt = whRoom(F, hall);
        F.wrong = { idx: wt.idx, hall: hall.idx };
        const ms = run.map;
        if (ms && ms.floor === run.floor && ms.wt) whDress(F, ms, run);
      }
    } catch (e) { F.wrong = null; }
  }
  return F;
};
// an arch on every side that has no way out yet, each with a path carved to the middle
function whArches(rm) {
  const cx = Math.floor(RW / 2), cy = Math.floor(RH / 2), g = rm.g, dug = [];
  ["n", "e", "s", "w"].forEach(sd => {
    if (rm.doors.some(d => d.side === sd)) return;
    const ew = sd === "e" || sd === "w", mid = ew ? cy : cx;
    for (const off of [0, -3, 3, -5, 5]) {
      const t = doorTile(sd, mid + off);
      if (rm.doors.some(d => Math.abs(d.x - t.x) + Math.abs(d.y - t.y) < 4)) continue;
      const arch = { id: "lp" + sd, side: sd, fake: true, x: t.x, y: t.y };
      let { x, y } = doorInner(arch);
      g[arch.y][arch.x] = 0; g[y][x] = 0; dug.push([x, y]);
      const stepX = () => { while (x !== cx) { x += Math.sign(cx - x); if (g[y][x]) { g[y][x] = 0; dug.push([x, y]); } } };
      const stepY = () => { while (y !== cy) { y += Math.sign(cy - y); if (g[y][x]) { g[y][x] = 0; dug.push([x, y]); } } };
      if (ew) { stepX(); stepY(); } else { stepY(); stepX(); }
      rm.doors.push(arch);
      break;
    }
  });
  // no torches left hanging where a wall was dug out
  rm.torches = rm.torches.filter(t => !dug.some(([x, y]) => x === t.x && y === t.y) && g[t.y][t.x]);
}
// the wrong-turn room: a small chamber with one door back. Its shape is set each time you're sent in.
function whRoom(F, hall) {
  const g = [];
  for (let y = 0; y < RH; y++) { g.push([]); for (let x = 0; x < RW; x++) g[y].push(1); }
  const rm = { idx: F.rooms.length, g, doors: [], objs: [], props: [], torches: [], graph: true, west: { y: -9 }, east: { y: -9 }, first: false, last: false, lock: false,
               start: { x: Math.floor(RW / 2), y: Math.floor(RH / 2) }, shape: "secret", gx: hall.gx, gy: hall.gy, wrong: true };
  F.rooms.push(rm);
  whShape(rm, "s");
  return rm;
}
function whShape(rm, side) {
  const g = rm.g, cx = Math.floor(RW / 2), cy = Math.floor(RH / 2), hw = 3, hh = 2;
  for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) g[y][x] = 1;
  for (let y = cy - hh; y <= cy + hh; y++) for (let x = cx - hw; x <= cx + hw; x++) g[y][x] = 0;
  const ew = side === "e" || side === "w", t = doorTile(side, ew ? cy : cx), back = { id: "wtb", side, wrong: true, x: t.x, y: t.y };
  g[t.y][t.x] = 0;
  let { x, y } = doorInner(back); g[y][x] = 0;
  const inRoom = (px, py) => px >= cx - hw && px <= cx + hw && py >= cy - hh && py <= cy + hh;
  while (!inRoom(x, y)) { if (ew) x += Math.sign(cx - x); else y += Math.sign(cy - y); g[y][x] = 0; }
  rm.doors = [back];
  rm.torches = [];
  placeTorches(rng32(hashStr("wt:" + side) >>> 0), rm, 2);
}
// fill the room for this visit
function whDress(F, ms, run) {
  const w = ms.wt, rm = F.rooms[F.wrong.idx];
  whShape(rm, w.side || "s");
  const cx = Math.floor(RW / 2), cy = Math.floor(RH / 2);
  rm.objs = []; rm.thorns = null;
  if (w.kind === "mad") rm.objs.push({ id: "wtm", type: "wmad", x: cx, y: cy - 1 });
  else if (w.kind === "pest") {
    const fi = floorInfo(run, run.floor), i = whEasyFoe(fi);
    if (i >= 0 && !(ms.cleared || []).includes("wtp")) rm.objs.push({ id: "wtp", type: "foe", foe: i, key: fi.foes[i].key, name: fi.foes[i].name, x: cx + 1, y: cy - 1 });
  } else if (w.kind === "thorns") {
    const R = rng32(hashStr("thorns:" + ms.floor) >>> 0); rm.thorns = [];
    for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 3; x <= cx + 3; x++) if (R() < 0.45) rm.thorns.push([x, y]);
  }
  if (typeof MS !== "undefined" && S.battle && S.battle.s) delete MS.cache[mapSeed(S.battle.s) + ":" + rm.idx];
}
function whEasyFoe(fi) {
  let best = -1, bh = 1e9;
  (fi.foes || []).forEach((f, i) => { if (f.gold || f.boss) return; const h = f.hits || f.maxHits || 99; if (h < bh) { bh = h; best = i; } });
  return best;
}
function whHere() { const b = S.battle, s = b && b.s; if (!s || !s.map) return null; return floorData(s).wrong || null; }
function whOn(s, rm) { const F = floorData(s); return !!(F.wrong && rm && rm.idx === F.wrong.hall && !loopDone(s, rm)); }

/* ---------- which way the statue points ---------- */
function whExits(s, rm, L) {
  const ul = s.map.ul || [];
  return rm.doors.filter(d => !d.fake && !d.boss && !d.wrong && d.id !== L.in && (!d.lock || ul.includes(d.id)));
}
function whPick(s, rm, L, k) {
  const real = whExits(s, rm, L);
  if (!real.length) return null;
  let pool = k < WH.need - 1 ? real.concat(rm.doors.filter(d => d.fake)) : real;
  if (pool.length > 1) pool = pool.filter(d => d.id !== L.to);
  return pool[Math.floor(Math.random() * pool.length)].id;
}
function whK(s, rm) { const ms = s.map; ms.whk = ms.whk || {}; return ms.whk[rm.idx] || 0; }
function whSetK(s, rm, k) { const ms = s.map; ms.whk = ms.whk || {}; ms.whk[rm.idx] = k; }
// a fresh start in the hall: count back to zero, statue points somewhere new
function whRestart(s, rm) {
  const L = loopState(s, rm);
  whSetK(s, rm, 0);
  const to = whPick(s, rm, L, 0);
  if (to) L.to = to;
  return L;
}

/* ---------- walking into the hall ---------- */
const _whEnterRoomG = enterRoomG;
enterRoomG = function (d) {
  const s = S.battle.s, F = floorData(s), tg = F.rooms[d.to];
  const r = _whEnterRoomG(d);
  if (tg && whOn(s, tg)) whRestart(s, tg);
  return r;
};

/* ---------- stepping through a way out ---------- */
function whFade(fn) {
  MS.fadeTo = { r: S.battle.s.map.room }; MS.fade = 0; MS.path = []; MS.goal = null;
  sfx.tick();
  setTimeout(() => { fn(); MS.parts = []; MS.fadeTo = null; persistMap(); render(); }, 220);
}
// followed it: back into the hall from the other side, the statue turns
function whFollow(s, rm, d, k) {
  const L = loopState(s, rm);
  whSetK(s, rm, k);
  const to = whPick(s, rm, L, k);
  whFade(() => {
    const t = loopSpot(rm, d);
    MS.tx = MS.x = t.x; MS.ty = MS.y = t.y; MS.t = 1;
    if (d.side === "e" || d.side === "w") MS.dir = d.side === "e" ? 1 : -1;
    if (to) L.to = to;
    sfx.bArm && sfx.bArm();
    say(k === 1
      ? "You're back in the same hall... but with a low grind of stone, the statue turns to point a new way. (1 of 3)"
      : "The hall again. The statue grinds around once more, and the air feels thinner, like something is about to give. (2 of 3)", null, "The Winding Hall");
  });
}
// wrong way: off to a cramped little room
function whWrong(s, rm, d) {
  const ms = s.map, F = floorData(s), w = F.wrong, run = s;
  const kinds = WH.kinds.filter(k => k !== "pest" || (!(ms.cleared || []).includes("wtp") && whEasyFoe(floorInfo(run, run.floor)) >= 0));
  const prev = ms.wt && ms.wt.kind;
  const pool = kinds.length > 1 ? kinds.filter(k => k !== prev) : kinds;
  ms.wt = { kind: pool[Math.floor(Math.random() * pool.length)], side: GOPP[d.side] || "s", hall: rm.idx };
  whSetK(s, rm, 0);
  whDress(F, ms, run);
  const wt = F.rooms[w.idx];
  whFade(() => {
    ms.room = w.idx;
    const i = doorInner(wt.doors[0]);
    MS.tx = MS.x = i.x; MS.ty = MS.y = i.y; MS.t = 1;
    const k = ms.wt.kind;
    if (k === "thorns") {
      const mx = maxHpOf(s, S.battle.h), loss = Math.min(Math.ceil(mx * 0.1), Math.max(0, s.hp - 1));
      s.hp = Math.max(1, s.hp - loss);
      sfx.bHurt && sfx.bHurt();
      say(`Wrong way! You stumble into a tiny room choked with thorns, and they scratch you all over.${loss ? " (-" + loss + " HP)" : ""} Better head back.`, null, "Wrong turn");
    } else if (k === "pest") {
      sfx.bBlock && sfx.bBlock();
      say("Wrong way! The door slams shut behind you, and something small and cranky crawls out of the corner. Beat it to get out.", null, "Wrong turn");
    } else {
      say("Wrong way! You end up in a cramped little room. A statue of a wild-eyed adventurer stands here, clutching their head.", null, "Wrong turn");
    }
  });
}
// leaving the wrong-turn room: back at the start of the hall, count reset
function whLeave(s) {
  const ms = s.map, F = floorData(s), hall = F.rooms[F.wrong.hall];
  whFade(() => {
    ms.room = hall.idx;
    const L = whRestart(s, hall), din = hall.doors.find(x => x.id === L.in) || hall.doors.find(x => !x.fake) || hall.doors[0];
    const i = doorInner(din);
    MS.tx = MS.x = i.x; MS.ty = MS.y = i.y; MS.t = 1;
    ms.x = i.x; ms.y = i.y;
    twToast("Back in the Winding Hall. Follow the statue three times in a row to break the spell.");
  });
}
function whPestAlive(s) { const F = floorData(s), w = F.wrong; return !!(w && F.rooms[w.idx].objs.some(o => o.id === "wtp" && !(s.map.cleared || []).includes("wtp"))); }
const _whArrive = arrive;
arrive = function () {
  const b = S.battle, s = b && b.s, ms = s && s.map;
  if (!ms) return _whArrive();
  const F = floorData(s), w = F.wrong, rm = F.rooms[ms.room];
  if (w && rm) {
    const d = doorAt(rm, MS.tx, MS.ty);
    if (d && ms.room === w.idx && d.wrong) { ms.x = MS.tx; ms.y = MS.ty; return whLeave(s); }
    if (d && whOn(s, rm) && !d.boss) {
      const L = loopState(s, rm);
      if (whExits(s, rm, L).length) {
        ms.x = MS.tx; ms.y = MS.ty;
        if (d.id === L.in) return _whArrive();                     // the way you came always works
        const k = whK(s, rm);
        if (d.id === L.to) {
          if (k + 1 < WH.need) return whFollow(s, rm, d, k + 1);
          ms.trials = ms.trials || {}; ms.trials[rm.idx] = "done"; whSetK(s, rm, WH.need);
          grantXp(20); sfx.bVictory && sfx.bVictory();
          twToast("You followed the statue three times and the spell breaks! (+20 XP)");
          return _whArrive();
        }
        return whWrong(s, rm, d);
      }
    }
  }
  return _whArrive();
};
// the pest keeps the door shut until it's beaten
const _whDoorPass = doorPass;
doorPass = function (s, rm, d) { if (d && d.wrong) return !whPestAlive(s); return _whDoorPass(s, rm, d); };
const _whBumpG = bumpG;
bumpG = function (d) {
  if (d && d.wrong) { sfx.bBlock && sfx.bBlock(); return say("The door won't budge while that little pest is still around."); }
  return _whBumpG(d);
};
// no surprise foes in there, and the pest doesn't count toward the boss door
const _whSpawn = spawnCheck;
spawnCheck = function (ri, entering) { const w = whHere(); if (w && ri === w.idx) return; return _whSpawn(ri, entering); };
function whFoes(s, live) {
  const F = floorData(s), w = F.wrong; if (!w || !F.rooms[w.idx]) return 0;
  return F.rooms[w.idx].objs.filter(o => o.type === "foe" && (!live || !(s.map && (s.map.cleared || []).includes(o.id)))).length;
}
const _whFoesLeft = foesLeft, _whTotalFoes = totalFoes;
foesLeft = function (run) { return _whFoesLeft(run) - whFoes(run, true); };
totalFoes = function (run) { return _whTotalFoes(run) - whFoes(run, false); };

/* ---------- the statue and the madman ---------- */
const _whInteract = interact;
interact = function (o) {
  const s = S.battle.s, rm = curRoom();
  if (o && o.type === "statue" && whOn(s, rm)) {
    const L = loopState(s, rm), to = rm.doors.find(d => d.id === L.to), k = whK(s, rm);
    if (to && whExits(s, rm, L).length)
      return say(`An old stone statue. Its finger points ${SIDE_WORD[to.side]}, and faint footprints lead the same way. Words are carved into the plinth: "Follow me thrice." ${k ? "(" + k + " of 3 so far)" : ""}`, null, "Statue");
  }
  if (o && o.type === "wmad")
    return say(`A statue of an adventurer, eyes wide, both hands tearing at their hair. The plaque reads: "Didn't follow the statue either."`, null, "Statue");
  return _whInteract(o);
};

/* ---------- it stays off the map ---------- */
const _whMini = drawMini;
drawMini = function (cv, P) {
  const b = S.battle, s = b && b.s, ms = s && s.map;
  if (!ms) return _whMini(cv, P);
  const F = floorData(s), w = F.wrong;
  if (!w || F.rooms[w.idx] == null || w.idx !== F.rooms.length - 1) return _whMini(cv, P);
  if (ms.room === w.idx) return typeof srMiniHere === "function" ? srMiniHere(cv, P, F.rooms[w.idx]) : undefined;
  const room = F.rooms.pop(), seen = ms.seen;
  if (seen) ms.seen = seen.filter(i => i !== w.idx);
  try { return _whMini(cv, P); }
  finally { F.rooms.push(room); if (seen) ms.seen = seen; }
};
const _whViewMap = viewMap;
viewMap = function () {
  let html = _whViewMap();
  const b = S.battle, s = b && b.s, ms = s && s.map;
  if (!ms) return html;
  const F = floorData(s), w = F.wrong;
  if (w && ms.room === w.idx) html = html.replace(" · Room " + (w.idx + 1) + "/" + F.nRooms, " · Wrong turn");
  return html;
};

/* ---------- drawing ---------- */
function whDrawMad(g, o) {
  const X = o.x * T, Y = o.y * T, t = MS.time, wob = Math.floor(t * 2) % 2;
  g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(X + 2, Y + T - 3, T - 4, 3);
  g.fillStyle = "#78716c"; g.fillRect(X + 2, Y + 11, 12, 4); g.fillStyle = "#a8a29e"; g.fillRect(X + 2, Y + 11, 12, 1);   // plinth
  g.fillStyle = "#44403c"; g.fillRect(X + 5, Y + 1, 6, 11); g.fillRect(X + 4, Y - 5, 8, 7);
  g.fillStyle = "#a8a29e"; g.fillRect(X + 6, Y + 2, 4, 9); g.fillRect(X + 5, Y - 4, 6, 5);                                 // body, head
  // both arms up, hands in the hair
  g.fillStyle = "#44403c"; g.fillRect(X + 2, Y - 6, 3, 9); g.fillRect(X + 11, Y - 6, 3, 9);
  g.fillStyle = "#a8a29e"; g.fillRect(X + 3, Y - 5, 1, 8); g.fillRect(X + 12, Y - 5, 1, 8);
  // wild hair sticking out
  g.fillStyle = "#d6d3d1"; g.fillRect(X + 4, Y - 7, 1, 2); g.fillRect(X + 7, Y - 8 + wob, 1, 3); g.fillRect(X + 10, Y - 7, 1, 2); g.fillRect(X + 5, Y - 6, 6, 1);
  // wide eyes and an open mouth
  g.fillStyle = "#f5f5f4"; g.fillRect(X + 6, Y - 3, 2, 2); g.fillRect(X + 9, Y - 3, 2, 2);
  g.fillStyle = "#1c1917"; g.fillRect(X + 6 + wob, Y - 2, 1, 1); g.fillRect(X + 10 - wob, Y - 3, 1, 1); g.fillRect(X + 7, Y, 3, 1);
}
function whDrawThorns(g, rm) {
  const t = MS.time;
  (rm.thorns || []).forEach(([x, y], i) => {
    const X = x * T, Y = y * T, sway = Math.round(Math.sin(t * 1.5 + i) * 0.6);
    g.fillStyle = "#3f2a16"; g.fillRect(X + 2, Y + 9, 12, 2); g.fillRect(X + 5 + sway, Y + 4, 2, 7); g.fillRect(X + 10 - sway, Y + 6, 2, 5);
    g.fillStyle = "#57534e"; g.fillRect(X + 3, Y + 8, 1, 1); g.fillRect(X + 8, Y + 8, 1, 1); g.fillRect(X + 4 + sway, Y + 5, 1, 1); g.fillRect(X + 12 - sway, Y + 7, 1, 1);
    g.fillStyle = "#4d7c0f"; g.fillRect(X + 7 + sway, Y + 3, 2, 1); g.fillRect(X + 12, Y + 5, 1, 1);
  });
}
const _whThings = mapThings;
mapThings = function (g, things, dt) {
  const r = _whThings(g, things, dt);
  const b = S.battle, ms = b && b.s && b.s.map; if (!ms) return r;
  const F = floorData(b.s), w = F.wrong;
  if (w && ms.room === w.idx) {
    const rm = F.rooms[w.idx], o = rm.objs.find(x => x.type === "wmad");
    if (o) things.push({ y: o.y, draw: () => whDrawMad(g, o) });
    if (rm.thorns) things.push({ y: -1, draw: () => whDrawThorns(g, rm) });
  }
  return r;
};
// the wrong-turn door is a plain dark doorway (shut tight while the pest is around)
const _whDrawDoor = drawDoor;
drawDoor = function (g, rm, side, open, kind) {
  if (!rm.wrong) return _whDrawDoor(g, rm, side, open, kind);
  if (side !== "west") return;
  const d = rm.doors[0], s = S.battle.s;
  if (d) drawDoorG(g, d, true, whPestAlive(s) ? "sealed" : "open", floorData(s).look);
};
