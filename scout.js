/* ===================================================================
   scout.js: the rescued friend helps out while they follow you
   - Walk into a room with a hidden sparkle and, after a moment, your friend
     runs over and waits beside it with a "!" over their head. The sparkle
     shows up even from far away. Step on it to collect it like normal.
   - Once per floor (about 1 in 4 floors) they find a real item on the
     ground instead: a mana crystal or a free boon scroll. Step on the spot
     to take it. Leave the room and it's gone, so it pays to look.
   - Since they help along the way now, the thank-you at the end is smaller:
     +20 XP and half your missing HP back (it used to be +30 XP, full HP and
     a free boon roll).
   State: the floor's find roll lives in map.scF (unset, 1 = coming, 2 = used,
   -1 = not this floor). Everything else is just for the current room.
   Loaded after tower.js and items.js.
   =================================================================== */
const SC_FIND = 0.25, SC_WAIT = 1.1, SC_SPEED = 6;
const SC = { room: -1, seen: 0, mode: "", target: null, path: [], done: {} };
function scReset(room) { SC.room = room; SC.seen = 0; SC.mode = ""; SC.target = null; SC.path = []; }
function scTile() { return [Math.round(CAP.x), Math.round(CAP.y)]; }

/* pick something worth pointing at in this room */
function scPick(s, ms, rm) {
  const egg = rm.objs.find(o => o.type === "egg" && !ms.eggs.includes(o.id) && o.ret == null);
  if (egg) return { kind: "egg", x: egg.x, y: egg.y, id: egg.id };
  if (ms.scF === undefined) { ms.scF = Math.random() < SC_FIND ? 1 : -1; persistMap(); }
  if (ms.scF !== 1 || ms.room === 0 || Math.random() < 0.5) return null;      // not every room: it's a nice surprise
  const spots = [];
  for (let y = 1; y < RH - 1; y++) for (let x = 2; x < RW - 2; x++) {
    if (tileBlocked(rm, x, y) || objAt(rm, x, y)) continue;
    if (Math.abs(x - MS.tx) + Math.abs(y - MS.ty) < 4) continue;
    spots.push([x, y]);
  }
  if (!spots.length) return null;
  const [x, y] = spots[Math.floor(Math.random() * spots.length)];
  return { kind: "find", x, y };
}

const _scThings = mapThings;
mapThings = function (g, things, dt) {
  const b = S.battle, s = b && b.s, ms = s && s.map;
  if (!ms || ms.cap !== "follow") return _scThings(g, things, dt);
  if (SC.room !== ms.room) { scReset(ms.room); return _scThings(g, things, dt); }
  if (!SC.mode) {
    _scThings(g, things, dt);
    if (CAP.room !== ms.room || SC.done[ms.floor + ":" + ms.room] || mapBusy() || S.mapDlg) return;
    SC.seen += dt;
    if (SC.seen < SC_WAIT) return;
    SC.done[ms.floor + ":" + ms.room] = true;
    const rm = curRoom(), t = scPick(s, ms, rm);
    if (!t) return;
    const [fx, fy] = scTile();
    const p = bfs(rm, fx, fy, (x, y) => adjacent(x, y, t.x, t.y) && !(x === MS.tx && y === MS.ty));
    if (!p) return;
    if (t.kind === "find") { ms.scF = 2; persistMap(); }
    SC.mode = "go"; SC.target = t; SC.path = p;
    if (sfx.tick) sfx.tick();
    return;
  }
  // running to the spot, then waiting there
  let moving = false;
  if (SC.mode === "go" && SC.path.length) {
    const [nx, ny] = SC.path[0], dx = nx - CAP.x, dy = ny - CAP.y, d = Math.hypot(dx, dy), sp = SC_SPEED * dt;
    if (d <= sp) { CAP.x = nx; CAP.y = ny; SC.path.shift(); } else { CAP.x += dx / d * sp; CAP.y += dy / d * sp; }
    if (Math.abs(dx) > 0.01) CAP.dir = dx > 0 ? 1 : -1;
    moving = true;
  } else if (SC.mode === "go") { SC.mode = "wait"; CAP.dir = SC.target.x >= CAP.x ? 1 : -1; }
  const t = SC.target;
  if (t.kind === "egg" && ms.eggs.includes(t.id)) return scBack();       // you found it
  CAP.walk = moving ? CAP.walk + dt : 0;
  // the spot sparkles no matter how far away you are
  things.push({ y: t.y, draw: () => {
    const ph = Math.floor(MS.time * 5) % 4, X = t.x * T + 8, Y = t.y * T + 8;
    if (t.kind === "find") { g.globalAlpha = 0.35 + 0.2 * Math.sin(MS.time * 4); g.fillStyle = "#3b82f6"; g.fillRect(X - 3, Y + 4, 7, 2); g.globalAlpha = 1; }
    const star = (c, o) => { g.fillStyle = c; g.fillRect(X - 1, Y + o, 3, 1); g.fillRect(X, Y - 1 + o, 1, 3);
      if (ph < 2) { g.fillRect(X - 3, Y + o, 1, 1); g.fillRect(X + 3, Y + o, 1, 1); g.fillRect(X, Y - 3 + o, 1, 1); g.fillRect(X, Y + 3 + o, 1, 1); } };
    star("rgba(0,0,0,.35)", 1);   // a soft shadow so it still reads on snow
    star(ph === 0 ? "#ffffff" : t.kind === "find" ? "#3b82f6" : "#facc15", 0);
  } });
  things.push({ y: CAP.y, draw: () => {
    const im = spriteImg("m_rescued", CAP.dir < 0); if (!im) return;
    const X = Math.round(CAP.x * T + (T - im.width) / 2), Y = Math.round(CAP.y * T + T - im.height) - (moving && Math.floor(CAP.walk * 8) % 2 ? 1 : 0);
    g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(Math.round(CAP.x * T) + 3, Math.round(CAP.y * T) + T - 3, T - 6, 3);
    g.drawImage(im, X, Y);
    if (SC.mode === "wait") {   // a little "!" bobbing over their head
      const bx = Math.round(CAP.x * T) + 6, by = Y - 9 + Math.round(Math.sin(MS.time * 5) * 1.2);
      g.fillStyle = "#111827"; g.fillRect(bx - 1, by - 1, 6, 9);
      g.fillStyle = "#fde047"; g.fillRect(bx + 1, by, 2, 4); g.fillRect(bx + 1, by + 5, 2, 2);
    }
  } });
};
/* back to following: walk the shortest way to you and pick up your trail */
function scBack() {
  const rm = curRoom(), [fx, fy] = scTile();
  const p = bfs(rm, fx, fy, (x, y) => x === MS.tx && y === MS.ty) || [];
  CAP.path = [[fx, fy]].concat(p.length ? p : [[MS.tx, MS.ty]]);
  CAP.room = SC.room;
  SC.mode = ""; SC.target = null; SC.path = [];
}
// stepping on the spot they found hands you the item
const _scArrive = arrive;
arrive = function () {
  const t = SC.target, s = S.battle && S.battle.s;
  if (t && t.kind === "find" && s && s.map && s.map.room === SC.room && MS.tx === t.x && MS.ty === t.y) {
    MS.path = []; MS.goal = null;
    const r = _scArrive();
    scGive(s, t);
    return r;
  }
  return _scArrive();
};
function scGive(s, t) {
  const who = capName(s);
  MS.burst = { x: t.x, y: t.y, t: 0 };
  scBack();
  if ((s.mana || 0) < MANA_CAP && Math.random() < 0.5) {
    s.mana = (s.mana || 0) + 1;
    sfx.bArm && sfx.bArm(); persistMap();
    return say(`"Over here! Look what was just lying on the floor." A glowing mana crystal. (+1 max charge)`, null, who);
  }
  sfx.bArm && sfx.bArm(); persistMap();
  say(`"Over here! Somebody dropped a boon scroll." (a free boon roll)`, null, who, "gift");
}
// the thank-you at the end is smaller now that they help along the way
capThanks = function () {
  const b = S.battle, s = b.s, g = s.capGift;
  s.capGift = null;
  grantXp(20);
  const mx = maxHpOf(s, b.h);
  s.hp = Math.min(mx, s.hp + Math.ceil((mx - s.hp) / 2));
  sfx.bVictory && sfx.bVictory();
  persistMap();
  say(`"We made it out! Thanks for getting me through that. Here, it's not much." (+20 XP and half your missing HP back)`, null, g.who || "Rescued friend");
};
