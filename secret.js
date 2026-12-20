/* ===================================================================
   secret.js: the mysterious lever and the room that isn't on the map
   - On some floors (about 3 in 10, newer floor visits only) one ordinary
     room has a rusty lever by the wall. No sign, no hint. Pull it and a
     chunk of wall crumbles open into a hidden room that never shows up on
     the map.
   - The hidden room is one of three:
       Hermit's hideout: an old hermit sitting between two campfires gives
         you a free boon roll.
       Hidden vault: a golden chest that opens without a riddle (+25 XP and a
         mana crystal if you have room for one), plus a couple of sparkles.
       Glitter room: every floor tile glints. Walk over them for +1 XP each,
         with a little "+1 XP" that floats up. No pop-ups.
   - No foes ever show up in there, and the door back always works.
   State on the floor visit (map): sr (this visit can have one), sl (lever
   pulled), sh (hermit's gift taken), sv (vault opened), sg (glints taken).
   The room is built from its own dice, so floors you're already on keep
   their layout. Loaded after tower.js and scout.js.
   =================================================================== */
const SR = { chance: 0.3, kind: null, dust: [], fx: [], saveT: 0 };
const SR_KINDS = ["hermit", "vault", "glitter"];
function secretAllowed(run) { const ms = run.map; return !(ms && ms.floor === run.floor) || !!ms.sr; }
const _srEnsure = ensureMapState;
ensureMapState = function (run) {
  const fresh = !(run.map && run.map.floor === run.floor);
  const ms = _srEnsure(run);
  if (fresh && ms) ms.sr = true;
  return ms;
};

/* ---------- building it (runs once per floor, after everything else is placed) ---------- */
const _srGenFloor = genFloor;
genFloor = function (run, seed) {
  const F = _srGenFloor(run, seed);
  if (F && F.graph && !F.throne && secretAllowed(run)) {
    try { srAdd(run, F, seed); } catch (e) { F.secret = null; }
  }
  return F;
};
function srAdd(run, F, seed) {
  const R = rng32((seed ^ 0x3c6ef372) >>> 0);
  if (R() >= SR.chance) return;
  const at = {}; F.rooms.forEach(r => { at[r.gx + "," + r.gy] = r.idx; });
  const hosts = shuffled(F.rooms.filter(r => r.idx !== 0 && r.idx !== F.bossRoom && !r.trial && !r.loop && !r.pit && !r.stones), R);
  for (const h of hosts) {
    const spot = srSpot(R, h, at); if (!spot) continue;
    const lever = { id: "slv", type: "slever" };
    if (!placeObj(R, h, lever, { wallHug: true })) continue;
    // the lever must not block the way to the hole
    const reach = flood(h.g, h.start.x, h.start.y, roomBlocked(h));
    if ((lever.x === spot.land.x && lever.y === spot.land.y) || !reach[spot.land.y][spot.land.x]) { h.objs.pop(); continue; }
    const kind = SR.kind || SR_KINDS[Math.floor(R() * SR_KINDS.length)];
    const room = srRoom(R, F, h, spot, kind);
    const door = { id: "sd", side: spot.side, to: room.idx, secret: true, x: spot.x, y: spot.y, dig: spot.dig };
    F.rooms.push(room);
    F.secret = { idx: room.idx, host: h.idx, door, kind, tiles: room.glints || [] };
    const ms = run.map;
    if (ms && ms.floor === run.floor && ms.sl) srOpen(F);
    return;
  }
}
// a spot on an outside wall (no room next door). Behind it, a few tiles of solid wall that
// crumble away when the lever is pulled, ending on open floor you can already walk to.
function srSpot(R, h, at) {
  const reach = flood(h.g, h.start.x, h.start.y, roomBlocked(h)), all = [];
  ["n", "e", "s", "w"].filter(sd => at[(h.gx + GDIR[sd][0]) + "," + (h.gy + GDIR[sd][1])] == null).forEach(side => {
    const ew = side === "e" || side === "w", lo = ew ? 3 : 4, hi = ew ? RH - 4 : RW - 5, ix = -GDIR[side][0], iy = -GDIR[side][1];
    for (let p = lo; p <= hi; p++) {
      const t = doorTile(side, p), inner = doorInner({ side, x: t.x, y: t.y });
      if (h.doors.some(d => Math.abs(d.x - t.x) + Math.abs(d.y - t.y) < 4)) continue;
      const dig = []; let x = inner.x, y = inner.y, land = null;
      for (let k = 0; k < 5 && x > 0 && y > 0 && x < RW - 1 && y < RH - 1; k++, x += ix, y += iy) {
        if (!h.g[y][x]) { if (reach[y][x]) land = { x, y }; break; }
        dig.push([x, y]);
      }
      if (!land) continue;
      if (h.torches.some(tt => (tt.x === t.x && tt.y === t.y) || dig.some(([dx2, dy2]) => tt.x === dx2 && tt.y === dy2))) continue;
      if (h.objs.some(o => Math.abs(o.x - land.x) + Math.abs(o.y - land.y) < 2) || h.props.some(o => o.x === land.x && o.y === land.y)) continue;
      all.push({ side, x: t.x, y: t.y, inner, land, dig, pos: p });
    }
  });
  if (!all.length) return null;
  const best = Math.min(...all.map(a => a.dig.length)), pick = all.filter(a => a.dig.length <= best + 1);
  return pick[Math.floor(R() * pick.length)];
}
function srRoom(R, F, h, spot, kind) {
  const g = [];
  for (let y = 0; y < RH; y++) { g.push([]); for (let x = 0; x < RW; x++) g[y].push(1); }
  const cx = Math.floor(RW / 2), cy = Math.floor(RH / 2), hw = kind === "glitter" ? 4 : 6, hh = kind === "glitter" ? 2 : 3;
  for (let y = cy - hh; y <= cy + hh; y++) for (let x = cx - hw; x <= cx + hw; x++) g[y][x] = 0;
  // the way back sits right across from the hole you came through, with a short tunnel to the chamber
  const side = GOPP[spot.side], bt = doorTile(side, spot.pos), back = { id: "sd", side, to: h.idx, x: bt.x, y: bt.y };
  g[bt.y][bt.x] = 0;
  let { x, y } = doorInner(back); g[y][x] = 0;
  const inRoom = (px, py) => px >= cx - hw && px <= cx + hw && py >= cy - hh && py <= cy + hh;
  if (side === "e" || side === "w") { while (!inRoom(x, y) && x !== cx) { x += Math.sign(cx - x); g[y][x] = 0; } while (!inRoom(x, y)) { y += Math.sign(cy - y); g[y][x] = 0; } }
  else { while (!inRoom(x, y) && y !== cy) { y += Math.sign(cy - y); g[y][x] = 0; } while (!inRoom(x, y)) { x += Math.sign(cx - x); g[y][x] = 0; } }
  const [dx, dy] = GDIR[spot.side];
  const rm = { idx: F.rooms.length, g, doors: [back], objs: [], props: [], torches: [], graph: true, west: { y: -9 }, east: { y: -9 }, first: false, last: false, lock: false,
               start: { x: cx, y: cy }, shape: "secret", gx: h.gx + dx, gy: h.gy + dy, secret: kind };
  if (kind === "hermit") {
    rm.objs.push({ id: "sh0", type: "shermit", x: cx, y: cy - 1 }, { id: "sf0", type: "sfire", x: cx - 2, y: cy - 1 }, { id: "sf1", type: "sfire", x: cx + 2, y: cy - 1 });
  } else if (kind === "vault") {
    rm.objs.push({ id: "sv0", type: "svault", x: cx, y: cy - 1 });
    rm.objs.push({ id: "e7", type: "egg", x: cx - 4, y: cy + 1, line: Math.floor(R() * EGG_LINES.length) }, { id: "e8", type: "egg", x: cx + 4, y: cy + 1, line: Math.floor(R() * EGG_LINES.length) });
  } else {
    rm.glints = [];
    for (let yy = cy - hh; yy <= cy + hh; yy++) for (let xx = cx - hw; xx <= cx + hw; xx++) rm.glints.push(xx + "," + yy);
  }
  placeTorches(R, rm, 4);
  return rm;
}
// knock the hole through: the wall tile becomes a doorway in the host room
function srOpen(F) {
  const sr = F.secret; if (!sr) return;
  const h = F.rooms[sr.host];
  if (!h.doors.includes(sr.door)) h.doors.push(sr.door);
  h.g[sr.door.y][sr.door.x] = 0;
  (sr.door.dig || []).forEach(([x, y]) => { h.g[y][x] = 0; });
  if (S.battle && S.battle.s && typeof MS !== "undefined") delete MS.cache[mapSeed(S.battle.s) + ":" + sr.host];
}
function srHere() { const b = S.battle, s = b && b.s; if (!s || !s.map) return null; const F = floorData(s); return F.secret || null; }

/* ---------- no surprise foes in the hidden room ---------- */
const _srSpawn = spawnCheck;
spawnCheck = function (ri, entering) { const sr = srHere(); if (sr && ri === sr.idx) return; return _srSpawn(ri, entering); };

/* ---------- the lever, the hermit, the vault ---------- */
const _srInteract = interact;
interact = function (o) {
  const s = S.battle.s, ms = s.map;
  if (o && o.type === "slever") {
    if (ms.sl) return say("The lever is stuck down now. The hole in the wall stays open.", null, "Rusty lever");
    return say("A rusty lever sticks out by the wall. No sign. No hint. Just a lever.", [{ label: "Pull it", act: "srPull" }], "Mysterious lever");
  }
  if (o && o.type === "shermit") {
    if (ms.sh) return say(`"Go on now. And watch your step out there."`, null, "Old hermit");
    ms.sh = 1; persistMap();
    sfx.bArm && sfx.bArm();
    return say(`"Well, well. Not many find this place. It's dangerous out there on your own, so here, take this." (a free boon roll)`, null, "Old hermit", "gift");
  }
  if (o && o.type === "sfire") return say("A small campfire crackles away. It's warm in here.", null, "Campfire");
  if (o && o.type === "svault") {
    if (ms.sv) return say("The golden chest is empty now.", null, "Hidden vault");
    ms.sv = 1;
    grantXp(25);
    let extra = "";
    if ((s.mana || 0) < MANA_CAP) { s.mana = (s.mana || 0) + 1; extra = " and a glowing mana crystal (+1 max charge)"; }
    MS.burst = { x: o.x, y: o.y, t: 0 };
    sfx.bVictory && sfx.bVictory();
    persistMap();
    return say(`The golden chest swings open. No lock, no riddle. Whoever hid it here wanted it found. (+25 XP${extra})`, null, "Hidden vault");
  }
  return _srInteract(o);
};
function srPull() {
  const s = S.battle.s, ms = s.map, F = floorData(s), sr = F.secret;
  S.mapDlg = null;
  if (!sr || ms.sl) return render();
  ms.sl = 1;
  srOpen(F);
  const d = sr.door, bits = [[d.x, d.y]].concat(d.dig || []);
  for (let i = 0; i < 16; i++) { const [bx, by] = bits[i % bits.length]; SR.dust.push({ x: bx * T + 3 + Math.random() * 10, y: by * T + 2 + Math.random() * 10, vx: (Math.random() - 0.5) * 30, vy: -10 - Math.random() * 25, t: 0, c: i % 3 ? "#a8a29e" : "#57534e" }); }
  sfx.bBlock && sfx.bBlock();
  setTimeout(() => { sfx.bArm && sfx.bArm(); }, 260);
  persistMap();
  twToast("Clunk. Somewhere close, stone grinds open...");
}
document.addEventListener("click", ev => {
  const t = ev.target.closest("[data-act]"); if (!t) return;
  if (t.dataset.act === "srPull") return srPull();
});

/* ---------- the glitter room: +1 XP for every tile you walk over ---------- */
const _srArrive = arrive;
arrive = function () {
  const r = _srArrive();
  const b = S.battle, s = b && b.s, ms = s && s.map, sr = ms && srHere();
  if (sr && sr.kind === "glitter" && ms.room === sr.idx && MS.fadeTo == null) {
    const k = MS.tx + "," + MS.ty;
    ms.sg = ms.sg || [];
    if (sr.tiles.includes(k) && !ms.sg.includes(k)) {
      ms.sg.push(k);
      grantXp(1);
      SR.fx.push({ x: MS.tx, y: MS.ty, t: 0 });
      sfx.nav && sfx.nav();
      if (ms.sg.length >= sr.tiles.length) { persistMap(); twToast(`You picked up every glint in the room. (+${sr.tiles.length} XP)`); }
      else { clearTimeout(SR.saveT); SR.saveT = setTimeout(() => { if (S.screen === "map") persistMap(); }, 700); }
    }
  }
  return r;
};

/* ---------- drawing ---------- */
const SR_FONT = { "+": ["000", "010", "111", "010", "000"], "1": ["010", "110", "010", "010", "111"], "X": ["101", "101", "010", "101", "101"], "P": ["110", "101", "110", "100", "100"], " ": ["0", "0", "0", "0", "0"] };
function srText(g, str, x, y, col) {
  let cx = x;
  for (const ch of str) {
    const gl = SR_FONT[ch]; if (!gl) continue;
    gl.forEach((row, ry) => [...row].forEach((v, rx) => { if (v === "1") { g.fillStyle = "rgba(0,0,0,.55)"; g.fillRect(cx + rx + 1, y + ry + 1, 1, 1); g.fillStyle = col; g.fillRect(cx + rx, y + ry, 1, 1); } }));
    cx += gl[0].length + 1;
  }
}
function srLever(g, o, down) {
  const X = o.x * T, Y = o.y * T;
  g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(X + 3, Y + T - 3, T - 6, 3);
  g.fillStyle = "#3f3a36"; g.fillRect(X + 4, Y + 10, 8, 4); g.fillStyle = "#6b625b"; g.fillRect(X + 4, Y + 10, 8, 1);
  g.fillStyle = "#1c1917"; g.fillRect(X + 7, Y + 11, 2, 1);
  if (down) { g.fillStyle = "#92400e"; g.fillRect(X + 8, Y + 8, 5, 2); g.fillStyle = "#7c2d12"; g.fillRect(X + 12, Y + 7, 3, 3); return; }
  g.fillStyle = "#92400e"; g.fillRect(X + 7, Y + 3, 2, 8); g.fillStyle = "#b45309"; g.fillRect(X + 7, Y + 3, 1, 8);
  g.fillStyle = "#7c2d12"; g.fillRect(X + 6, Y + 1, 4, 3);
  if (Math.floor(MS.time * 1.3) % 5 === 0) { g.fillStyle = "#fef3c7"; g.fillRect(X + 9, Y + 2, 1, 1); }   // a tiny glint now and then
}
function srFire(g, o) {
  const X = o.x * T, Y = o.y * T, f = Math.floor(MS.time * 8 + o.x) % 3;
  g.globalAlpha = 0.1 + 0.04 * Math.sin(MS.time * 6 + o.x); g.fillStyle = "#fb923c";
  g.beginPath(); g.arc(X + 8, Y + 9, 16, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
  g.fillStyle = "#57534e"; g.fillRect(X + 2, Y + 13, 12, 2);
  g.fillStyle = "#78350f"; g.fillRect(X + 3, Y + 12, 10, 2); g.fillStyle = "#92400e"; g.fillRect(X + 5, Y + 11, 6, 1);
  g.fillStyle = "#ea580c"; g.fillRect(X + 4, Y + 6 - (f === 0 ? 1 : 0), 8, 6);
  g.fillStyle = "#f97316"; g.fillRect(X + 5, Y + 4 - (f === 1 ? 1 : 0), 6, 7);
  g.fillStyle = "#fde047"; g.fillRect(X + 7, Y + 6 - (f === 2 ? 1 : 0), 2, 5);
}
function srHermit(g, o, given) {
  const X = o.x * T, Y = o.y * T, bob = Math.round(Math.sin(MS.time * 1.6) * 0.6);
  g.fillStyle = "rgba(0,0,0,.28)"; g.fillRect(X + 2, Y + T - 3, T - 4, 3);
  g.fillStyle = "#6b4f2a"; g.fillRect(X + 13, Y - 4, 1, 19); g.fillStyle = "#a16207"; g.fillRect(X + 12, Y - 5, 3, 2);   // walking stick
  g.fillStyle = "#4b4238"; g.fillRect(X + 3, Y + 4 + bob, 10, 11); g.fillRect(X + 2, Y + 12, 12, 3);                  // cloak
  g.fillStyle = "#5c5147"; g.fillRect(X + 4, Y + 5 + bob, 1, 9); g.fillRect(X + 11, Y + 5 + bob, 1, 9);
  g.fillStyle = "#3a332c"; g.fillRect(X + 4, Y - 3 + bob, 8, 8);                                                     // hood
  g.fillStyle = "#e8c4a0"; g.fillRect(X + 6, Y - 1 + bob, 4, 3);                                                     // face
  g.fillStyle = "#1c1917"; g.fillRect(X + 6, Y + bob, 1, 1); g.fillRect(X + 9, Y + bob, 1, 1);
  g.fillStyle = "#f5f5f4"; g.fillRect(X + 5, Y + 2 + bob, 6, 3); g.fillRect(X + 6, Y + 5 + bob, 4, 3); g.fillRect(X + 7, Y + 8 + bob, 2, 2);   // long beard
  g.fillStyle = "#d6d3d1"; g.fillRect(X + 6, Y + 2 + bob, 1, 1); g.fillRect(X + 9, Y + 2 + bob, 1, 1);
  g.fillStyle = "#e8c4a0"; g.fillRect(X + 12, Y + 7 + bob, 2, 2);                                                    // hand on the stick
  if (!given) { const ph = Math.floor(MS.time * 2) % 2; g.fillStyle = "#facc15"; g.fillRect(X + 7, Y - 10 - ph, 2, 3); g.fillRect(X + 7, Y - 6 - ph, 2, 1); }
}
function srVault(g, o, open) {
  const X = o.x * T, Y = o.y * T;
  if (!open) { g.globalAlpha = 0.16 + 0.07 * Math.sin(MS.time * 2.4); g.fillStyle = "#fde047"; g.beginPath(); g.arc(X + 8, Y + 9, 16, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; }
  g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(X + 1, Y + T - 3, T - 2, 3);
  g.fillStyle = "#92400e"; g.fillRect(X + 1, Y + 7, 14, 8); g.fillStyle = "#b45309"; g.fillRect(X + 1, Y + 7, 14, 1);
  g.fillStyle = "#facc15"; g.fillRect(X + 1, Y + 10, 14, 1); g.fillRect(X + 1, Y + 7, 1, 8); g.fillRect(X + 14, Y + 7, 1, 8);
  if (open) {
    g.fillStyle = "#451a03"; g.fillRect(X + 2, Y + 4, 12, 3);
    g.fillStyle = "#b45309"; g.fillRect(X + 1, Y + 1, 14, 3); g.fillStyle = "#facc15"; g.fillRect(X + 1, Y + 1, 14, 1);
  } else {
    g.fillStyle = "#b45309"; g.fillRect(X + 1, Y + 3, 14, 4); g.fillStyle = "#d97706"; g.fillRect(X + 1, Y + 3, 14, 1);
    g.fillStyle = "#facc15"; g.fillRect(X + 1, Y + 6, 14, 1); g.fillRect(X + 7, Y + 6, 2, 4);
    if (Math.floor(MS.time * 2) % 3 === 0) { g.fillStyle = "#fffbe6"; g.fillRect(X + 3 + Math.floor(MS.time * 7) % 10, Y + 3, 1, 1); }
  }
}
const _srThings = mapThings;
mapThings = function (g, things, dt) {
  const r = _srThings(g, things, dt);
  const b = S.battle, s = b && b.s, ms = s && s.map; if (!ms) return r;
  const sr = srHere(); if (!sr) return r;
  if (ms.room === sr.host) {
    const rm = curRoom(), lv = rm.objs.find(o => o.type === "slever");
    if (lv) things.push({ y: lv.y, draw: () => srLever(g, lv, !!ms.sl) });
    if (ms.sl) {                         // a little rubble where the wall gave way
      const d = sr.door, i = (d.dig && d.dig.length) ? { x: d.dig[d.dig.length - 1][0] - GDIR[d.side][0], y: d.dig[d.dig.length - 1][1] - GDIR[d.side][1] } : doorInner(d);
      things.push({ y: i.y - 0.6, draw: () => {
        const X = i.x * T, Y = i.y * T;
        g.fillStyle = "#57534e"; g.fillRect(X + 2, Y + 11, 2, 2); g.fillRect(X + 11, Y + 3, 2, 1); g.fillRect(X + 12, Y + 12, 1, 1);
        g.fillStyle = "#a8a29e"; g.fillRect(X + 3, Y + 11, 1, 1); g.fillRect(X + 5, Y + 13, 2, 1); g.fillRect(X + 9, Y + 2, 1, 1);
      } });
    }
  }
  if (ms.room === sr.idx) {
    const rm = curRoom();
    if (sr.kind === "glitter") {
      const got = new Set(ms.sg || []);
      things.push({ y: -1, draw: () => sr.tiles.forEach((k, n) => {
        if (got.has(k)) return;
        const [x, y] = k.split(",").map(Number), ph = (MS.time * 1.4 + n * 0.37) % 3;
        const X = x * T + 7 + (n * 5) % 4 - 2, Y = y * T + 7 + (n * 3) % 4 - 2;
        g.globalAlpha = 0.55 + 0.35 * Math.max(0, Math.sin(ph * 2.1));
        g.fillStyle = "rgba(120,53,15,.55)"; g.fillRect(X + 1, Y + 1, 2, 2);         // a soft shadow so it still reads on snow
        g.fillStyle = "#eab308"; g.fillRect(X, Y, 2, 2);
        if (ph < 0.5) { g.fillStyle = "#fffbe6"; g.fillRect(X - 1, Y, 1, 1); g.fillRect(X + 2, Y + 1, 1, 1); g.fillRect(X + 1, Y - 1, 1, 1); g.fillRect(X, Y + 2, 1, 1); }
        g.globalAlpha = 1;
      }) });
    }
    rm.objs.forEach(o => {
      if (o.type === "sfire") things.push({ y: o.y, draw: () => srFire(g, o) });
      if (o.type === "shermit") things.push({ y: o.y, draw: () => srHermit(g, o, !!ms.sh) });
      if (o.type === "svault") things.push({ y: o.y, draw: () => srVault(g, o, !!ms.sv) });
    });
  }
  // floating "+1 XP" and falling dust sit on top of everything
  if (SR.fx.length || SR.dust.length) things.push({ y: 999, draw: () => {
    SR.fx.forEach(f => { f.t += dt; g.globalAlpha = Math.max(0, 1 - f.t / 0.9); srText(g, "+1 XP", f.x * T - 2, Math.round(f.y * T - 4 - f.t * 14), "#fde047"); });
    SR.dust.forEach(p => { p.t += dt; p.vy += 90 * dt; p.x += p.vx * dt; p.y += p.vy * dt; g.globalAlpha = Math.max(0, 1 - p.t / 1.1); g.fillStyle = p.c; g.fillRect(p.x | 0, p.y | 0, 2, 2); });
    g.globalAlpha = 1;
    SR.fx = SR.fx.filter(f => f.t < 0.9); SR.dust = SR.dust.filter(p => p.t < 1.1);
  } });
  return r;
};

/* ---------- it stays off the map ---------- */
const _srMini = drawMini;
drawMini = function (cv, P) {
  const b = S.battle, s = b && b.s, ms = s && s.map;
  if (!ms) return _srMini(cv, P);
  const F = floorData(s), sr = F.secret;
  if (!sr || F.rooms[sr.idx] == null) return _srMini(cv, P);
  if (ms.room === sr.idx) return srMiniHere(cv, P, F.rooms[sr.idx]);
  const h = F.rooms[sr.host], di = h.doors.indexOf(sr.door), room = F.rooms[sr.idx], seen = ms.seen;
  F.rooms.splice(sr.idx, 1);
  if (di >= 0) h.doors.splice(di, 1);
  if (seen) ms.seen = seen.filter(i => i !== sr.idx);
  try { return _srMini(cv, P); }
  finally { F.rooms.splice(sr.idx, 0, room); if (di >= 0) h.doors.splice(di, 0, sr.door); if (seen) ms.seen = seen; }
};
// inside the hidden room the map only knows this one room, with a "?" where the floor should be
function srMiniHere(cv, P, rm) {
  cv = cv || document.getElementById("twMini"); P = P || 1.5;
  if (!cv) return;
  const k = P / 1.5, pad = Math.round(4 * k), rw = RW * P, rh = RH * P;
  cv.width = Math.ceil(rw + pad * 2); cv.height = Math.ceil(rh + pad * 2);
  const g = cv.getContext("2d"); g.clearRect(0, 0, cv.width, cv.height);
  g.fillStyle = "rgba(20,16,30,.95)"; g.fillRect(pad, pad, rw, rh);
  for (let y = 0; y < RH; y++) for (let x = 0; x < RW; x++) if (!rm.g[y][x]) { g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(pad + x * P, pad + y * P, P, P); }
  g.strokeStyle = Math.floor(Date.now() / 600) % 2 ? "rgba(250,204,21,.7)" : "rgba(250,204,21,.35)"; g.lineWidth = 1.5 * k; g.strokeRect(pad + .5, pad + .5, rw - 1, rh - 1);
  g.fillStyle = "rgba(255,255,255,.55)"; g.font = "bold " + Math.round(12 * k) + "px sans-serif"; g.textAlign = "center"; g.fillText("?", pad + rw - 8 * k, pad + 13 * k);
  const w = Math.round(4 * k); g.fillStyle = "#ffffff"; g.fillRect(Math.round(pad + (MS.x + .5) * P - w / 2), Math.round(pad + (MS.y + .5) * P - w / 2), w, w);
}
// the room counter says where you really are
const _srViewMap = viewMap;
viewMap = function () {
  let html = _srViewMap();
  const b = S.battle, s = b && b.s, ms = s && s.map;
  if (!ms) return html;
  const F = floorData(s), sr = F.secret;
  if (sr && ms.room === sr.idx) html = html.replace(" · Room " + (sr.idx + 1) + "/" + F.nRooms, " · Secret room");
  return html;
};
