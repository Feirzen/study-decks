/* ===================================================================
   braziers.js: the cold brazier room goes dark
   - While the brazier trial is on, the room is pitch black except a small
     light around you (it doesn't reach through walls, like the Labyrinth).
   - Each brazier you light throws its own warm circle of light.
   - Now and then a pair of eyes blinks at you from the dark, sometimes with
     a soft low rumble (only if sound is on).
   - Light all three and the wall torches flicker on one by one while the
     dark fades away. On a dark floor the room then looks like the rest of
     the floor, just with more torches.
   Nothing is saved by this file: it reads the trial state tower.js keeps.
   Loaded after tower.js.
   =================================================================== */
const BZ = { at: "", t: 9, vis: null, eye: null, nextEye: 3, doneAt: -1, wasDone: null, spots: {} };

function bzRoomDone(ms, rm) { return !!(ms && ms.trials && ms.trials[rm.idx] === "done"); }
function bzOn(s, rm) { return !!(rm && rm.graph && rm.trial === "torch" && s && s.map); }
function bzDarkNow() {
  const b = S.battle;
  if (S.screen !== "map" || !b || !b.s || !b.s.map) return false;
  const rm = curRoom();
  return bzOn(b.s, rm) && !bzRoomDone(b.s.map, rm) && !BZ.fading;
}
/* extra wall torches for when the room lights up (picked without touching the floor's dice) */
function bzTorches(s, rm) {
  const key = mapSeed(s) + ":" + rm.idx;
  if (BZ.spots[key]) return BZ.spots[key];
  const R = rng32((mapSeed(s) ^ 0x2545f491 ^ (rm.idx * 7919)) >>> 0);
  const tmp = { g: rm.g, torches: rm.torches.slice() };
  placeTorches(R, tmp, Math.max(6, rm.torches.length));
  return (BZ.spots[key] = tmp.torches);
}
/* stepped light pool, same chunky rings the dark floors use */
function bzHole(d, cx, cy, r, k) {
  [[r, 0.3], [r * 0.78, 0.55], [r * 0.56, 0.85], [r * 0.36, 1]].forEach(([rr, a]) => {
    d.globalAlpha = a * k; d.beginPath(); d.arc(Math.round(cx), Math.round(cy), Math.round(rr), 0, Math.PI * 2); d.fill();
  });
}
function bzShade(g, s, rm, L, dt) {
  const ms = s.map, F = floorData(s), at = ms.floor + ":" + ms.room, done = bzRoomDone(ms, rm);
  if (BZ.at !== at) { BZ.at = at; BZ.t = 0; BZ.eye = null; BZ.nextEye = 2.5; BZ.wasDone = done; BZ.doneAt = -1; }
  BZ.t += dt;
  if (done && BZ.wasDone === false) { BZ.doneAt = BZ.t; sfx.bzWhoosh && sfx.bzWhoosh(); }
  BZ.wasDone = done;
  const torches = bzTorches(s, rm), base = F.dark ? 0.86 : 0;
  // how far the lights-on fade has gone (0 = still pitch black, 1 = finished)
  const k = !done ? 0 : BZ.doneAt < 0 ? 1 : Math.min(1, (BZ.t - BZ.doneAt) / 1.6);
  const ease = k * k * (3 - 2 * k);
  BZ.fading = done && k < 1;
  const torchOn = i => done && (BZ.doneAt < 0 || BZ.t - BZ.doneAt > 0.15 + i * 0.14);
  const px = Math.round(MS.x), py = Math.round(MS.y);
  BZ.vis = !done ? mazeSight(rm, px, py, 4) : null;
  MZ.vis = BZ.vis;
  const lit = rm.objs.filter(o => o.type === "brazier" && (ms.lit || []).includes(o.id));
  const fl = Math.floor(MS.time * 6) % 2;
  const alpha = done ? 1 + (base - 1) * ease : Math.min(1, Math.max(0, (BZ.t - 0.1) / 0.7));
  if (alpha > 0.01) {
    const dc = MS.cache.bz || (MS.cache.bz = document.createElement("canvas"));
    dc.width = RW * T; dc.height = RH * T;
    const d = dc.getContext("2d");
    d.fillStyle = L.fog || "#000"; d.globalAlpha = alpha; d.fillRect(0, 0, dc.width, dc.height); d.globalAlpha = 1;
    d.globalCompositeOperation = "destination-out";
    if (BZ.vis) {
      const hx = MS.x, hy = MS.y, f2 = Math.floor(MS.time * 4) % 2 ? 0.15 : 0;
      BZ.vis.forEach(key => {
        const [x, y] = key.split(",").map(Number), dd = Math.hypot(x - hx, y - hy) - f2;
        d.globalAlpha = dd < 1.6 ? 1 : dd < 2.6 ? 0.82 : dd < 3.6 ? 0.5 : 0.22;
        d.fillRect(x * T, y * T, T, T);
      });
    } else bzHole(d, MS.x * T + 8, MS.y * T + 4, 52 + (Math.floor(MS.time * 4) % 2), 1);
    lit.forEach(o => bzHole(d, o.x * T + 8, o.y * T + 8, 46 + fl * 2, 1));
    torches.forEach((t, i) => { if (torchOn(i)) bzHole(d, t.x * T + 8, t.y * T + 12, 30 + (Math.floor(MS.time * 6 + t.x) % 2) * 2, 1); });
    d.globalAlpha = 1; d.globalCompositeOperation = "source-over";
    g.drawImage(dc, 0, 0);
  }
  // warm glow over the lit braziers and torches
  // (on a bright floor the glow fades out with the dark, so it doesn't leave orange blotches)
  const gk = done && !F.dark ? 1 - ease : 1;
  g.fillStyle = "#f97316";
  if (gk > 0.01) lit.forEach(o => { g.globalAlpha = 0.14 * gk; g.beginPath(); g.arc(o.x * T + 8, o.y * T + 8, 22 + fl, 0, Math.PI * 2); g.fill(); });
  if (gk > 0.01) torches.forEach((t, i) => { if (torchOn(i)) { g.globalAlpha = 0.12 * gk; g.beginPath(); g.arc(t.x * T + 8, t.y * T + 12, 18, 0, Math.PI * 2); g.fill(); } });
  g.globalAlpha = 1;
  torches.forEach((t, i) => { if (torchOn(i)) _bzDrawTorch(g, t.x, t.y, MS.time); });
  // lit brazier flames stay bright on top of the dark
  if (!done) lit.forEach(o => {
    const X = o.x * T, Y = o.y * T, f = Math.floor(MS.time * 10 + o.x) % 3;
    g.fillStyle = "#f97316"; g.fillRect(X + 5, Y + 3 - (f === 1 ? 1 : 0), 6, 5);
    g.fillStyle = "#fde047"; g.fillRect(X + 7, Y + 4 - (f === 2 ? 1 : 0), 2, 3);
  });
  // now and then, something blinks at you from the dark
  if (!done) {
    BZ.nextEye -= dt;
    const seen = (x, y) => (BZ.vis && BZ.vis.has(x + "," + y)) || lit.some(o => Math.abs(o.x - x) + Math.abs(o.y - y) < 4);
    if (!BZ.eye && BZ.nextEye <= 0) {
      const spots = [];
      for (let y = 1; y < RH - 1; y++) for (let x = 1; x < RW - 1; x++)
        if (!rm.g[y][x] && !seen(x, y) && Math.abs(x - px) + Math.abs(y - py) > 5) spots.push({ x, y });
      if (spots.length) {
        BZ.eye = Object.assign({ t: 0, c: Math.random() < 0.5 ? "#ef4444" : "#facc15" }, spots[Math.floor(Math.random() * spots.length)]);
        if (Math.random() < 0.4) sfx.bzRumble && sfx.bzRumble();
      }
      BZ.nextEye = 4 + Math.random() * 5;
    }
    if (BZ.eye) {
      const e = BZ.eye; e.t += dt;
      if (e.t > 1.8 || seen(e.x, e.y)) BZ.eye = null;
      else if (!(e.t > 0.7 && e.t < 0.82)) {
        g.globalAlpha = Math.min(1, e.t * 3, (1.8 - e.t) * 3); g.fillStyle = e.c;
        g.fillRect(e.x * T + 4, e.y * T + 7, 2, 2); g.fillRect(e.x * T + 10, e.y * T + 7, 2, 2); g.globalAlpha = 1;
      }
    }
  }
}

/* the room's own wall torches stay cold until the seal breaks */
const _bzDrawTorch = drawTorch;
drawTorch = function (g, tx, ty, t) {
  if (!bzDarkNow()) return _bzDrawTorch(g, tx, ty, t);
  const X = tx * T + 6, Y = ty * T + 6;
  g.fillStyle = "#3f2a16"; g.fillRect(X + 1, Y + 4, 2, 6);
  g.fillStyle = "#292524"; g.fillRect(X, Y + 3, 4, 2);
};
/* hook into the Labyrinth's darkness pass in map.js */
const _bzMazeDark = mazeDark, _bzMazeShade = mazeShade, _bzKeyLit = mazeKeyLit;
mazeDark = function (s, rm) { return bzOn(s, rm) || _bzMazeDark(s, rm); };
mazeShade = function (g, s, rm, L, dt) { return bzOn(s, rm) ? bzShade(g, s, rm, L, dt) : _bzMazeShade(g, s, rm, L, dt); };
// in the dark you can only tap where you can see; once it's lit, tap anywhere again
mazeKeyLit = function (ms, rm) { return rm && rm.trial === "torch" ? bzRoomDone(ms, rm) : _bzKeyLit(ms, rm); };

/* soft sounds, used sparingly */
sfx.bzRumble = function () { hush(0, 0.9, { type: "lowpass", f1: 160, f2: 70, q: 0.7, vol: 0.035, atk: 0.35, wet: 0.25 }); };
sfx.bzWhoosh = function () { hush(0, 0.7, { f1: 260, f2: 1400, q: 0.9, vol: 0.05, atk: 0.2, wet: 0.2 }); };
