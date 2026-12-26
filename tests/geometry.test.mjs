import test from "node:test";
import assert from "node:assert/strict";
import * as g from "../custom_components/floormap/frontend/geometry.js";

test("touching edges do not overlap, shared area does", () => {
  assert.equal(g.overlaps({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 }), false);
  assert.equal(g.overlaps({ x: 0, y: 0, w: 10, h: 10 }, { x: 9, y: 9, w: 10, h: 10 }), true);
});

test("default touch square is square in pixels and stays inside the image", () => {
  const r = g.defaultSquare(2, 98, 1.5);
  assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 100 + 1e-9 && r.y + r.h <= 100 + 1e-9);
  assert.ok(Math.abs((r.h / r.w) - 1.5) < 1e-9);
});

test("corner resize keeps the opposite corner fixed and clamps", () => {
  const r = g.resizeCorner({ x: 10, y: 10, w: 20, h: 20 }, "se", 150, 50);
  assert.deepEqual([r.x, r.y, r.w, r.h], [10, 10, 90, 40]);
  const tiny = g.resizeCorner({ x: 10, y: 10, w: 20, h: 20 }, "nw", 29.9, 29.9);
  assert.ok(tiny.w >= g.MIN_SIZE && tiny.h >= g.MIN_SIZE);
  assert.equal(tiny.x + tiny.w, 30);
});

test("zoom transform centres the region", () => {
  const { s, tx, ty } = g.zoomTransform({ x: 25, y: 25, w: 50, h: 50 }, 800, 600, 1);
  assert.equal(s, Math.min(800 / 400, 600 / 300));
  assert.ok(Math.abs(s * 400 + tx - 400) < 1e-9);
  assert.ok(Math.abs(s * 300 + ty - 300) < 1e-9);
});

test("gesture actions per domain", () => {
  assert.equal(g.actionFor("light", "tap"), "toggle");
  assert.equal(g.actionFor("lock", "tap"), "toggle");
  assert.equal(g.actionFor("fan", "double"), "more-info");
  assert.equal(g.actionFor("light", "hold"), "more-info");
  assert.equal(g.actionFor("camera", "tap"), "snapshot");
  assert.equal(g.actionFor("camera", "double"), "live");
  assert.equal(g.actionFor("sensor", "tap"), "more-info");
  assert.equal(g.actionFor("climate", "tap"), "more-info");
});

test("lock toggles by state", () => {
  assert.deepEqual(g.toggleService("lock", "locked"), ["lock", "unlock"]);
  assert.deepEqual(g.toggleService("lock", "unlocked"), ["lock", "lock"]);
  assert.deepEqual(g.toggleService("light", "on"), ["homeassistant", "toggle"]);
});

test("gridPlace keeps every device inside the room and apart", () => {
  const rect = { x: 10, y: 20, w: 30, h: 20 };
  for (const n of [1, 2, 5, 9, 14]) {
    const pts = g.gridPlace(rect, n, 0.8);
    assert.equal(pts.length, n);
    for (const p of pts) assert.ok(g.pointInRect(p.x, p.y, rect));
    const keys = new Set(pts.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`));
    assert.equal(keys.size, n);
  }
  assert.deepEqual(g.gridPlace(rect, 0), []);
});

test("polygon rooms: L-shape does not overlap the room in its notch, but does if pushed in", () => {
  const L = [[0, 0], [60, 0], [60, 30], [40, 30], [40, 60], [0, 60]]; // notch at x40-60,y30-60
  const notch = g.rectPoints({ x: 40, y: 30, w: 20, h: 30 });
  assert.equal(g.polysOverlap(L, notch), false);
  assert.equal(g.polysOverlap(L, g.rectPoints({ x: 35, y: 35, w: 20, h: 20 })), true);
  assert.equal(g.polysOverlap(g.rectPoints({ x: 0, y: 0, w: 10, h: 10 }), g.rectPoints({ x: 10, y: 0, w: 10, h: 10 })), false);
  assert.equal(g.polysOverlap(g.rectPoints({ x: 0, y: 0, w: 10, h: 10 }), g.rectPoints({ x: 0, y: 0, w: 10, h: 10 })), true);
});

test("pointInPoly, isSimple, snapInside, gridPlacePoly", () => {
  const L = [[0, 0], [60, 0], [60, 30], [40, 30], [40, 60], [0, 60]];
  assert.equal(g.pointInPoly(50, 45, L), false);
  assert.equal(g.pointInPoly(20, 45, L), true);
  assert.equal(g.isSimple(L), true);
  assert.equal(g.isSimple([[0, 0], [10, 10], [10, 0], [0, 10]]), false);
  const s = g.snapInside(50, 45, L);
  assert.ok(g.pointInPoly(s[0], s[1], L));
  const pts = g.gridPlacePoly(L, 9, 1);
  assert.equal(pts.length, 9);
  assert.ok(pts.every((p) => g.pointInPoly(p.x, p.y, L)));
  const c = g.centroid(L);
  assert.ok(g.pointInPoly(c[0], c[1], L));
});

test("wall editing: split a wall, then pull one half out to make a perpendicular step", () => {
  const rect = g.rectPoints({ x: 10, y: 10, w: 40, h: 30 });          // top wall is edge 0
  const split = g.splitWall(rect, 0, 0.5);                             // top wall -> two walls
  assert.equal(split.length, 5);
  assert.ok(g.slidable(split, 1));
  const moved = g.moveWall(split, 1, -5);                              // edge 1 = right half of the top wall
  assert.equal(moved.length, 6);                                      // gained a perpendicular step
  assert.ok(g.isSimple(moved));
  assert.equal(g.moveWall(rect, 1, 5)[1][0], 55);                      // plain rectangle: wall just moves
  assert.equal(g.moveWall(rect, 1, 5).length, 4);
  const back = g.tidyWalls(g.moveWall(split, 1, 0));
  assert.equal(back.length, 5);
});

test("wall editing: slide a corner along a straight wall", () => {
  const split = g.splitWall(g.rectPoints({ x: 10, y: 10, w: 40, h: 30 }), 0, 0.5);
  const s = g.slideCorner(split, 1, 40);
  assert.equal(s[1][0], 40);
  assert.equal(s[1][1], 10);
});

test("layoutRooms packs rooms without overlap inside the canvas", () => {
  for (const n of [1, 2, 5, 13, 30]) {
    const weights = Array.from({ length: n }, (_, i) => 1 + (i % 4));
    const rects = g.layoutRooms(weights, 1.6);
    assert.equal(rects.length, n);
    rects.forEach((r, i) => {
      assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 100.01 && r.y + r.h <= 100.01 && r.w > 2 && r.h > 2, `rect ${i}`);
      rects.slice(i + 1).forEach((o) => assert.equal(g.overlaps(r, o), false));
    });
  }
});

import { snapOpen, hiddenEdges, setWallHidden, pruneWalls, polysOverlap as _po } from "../custom_components/floormap/frontend/geometry.js";
const sq = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
test("snapOpen leaves a free drop alone and pushes an overlapping one to the nearest gap", () => {
  const obs = [sq(40, 40, 20, 20)];
  const free = snapOpen([sq(0, 0, 10, 10)], obs, 5, 5, 1);
  assert.equal(free.dx, 5);
  const s = snapOpen([sq(0, 0, 10, 10)], obs, 38, 41, 1); // lands overlapping from the left
  assert.ok(s && !_po(sq(s.dx, s.dy, 10, 10), obs[0]));
  assert.ok(Math.abs(s.dx - 30) < 0.2, `x ${s.dx}`); // flush against the left wall of the obstacle
});
test("snapOpen keeps a group on the plan", () => {
  const s = snapOpen([sq(0, 0, 10, 10), sq(10, 0, 10, 10)], [sq(40, 0, 10, 10)], 85, 0, 1);
  assert.ok(s.dx <= 80 + 1e-6);
});
test("hidden walls survive splitting a wall, and shared walls hide on both rooms", () => {
  const regs = [{ id: "a", points: sq(0, 0, 10, 10) }, { id: "b", points: sq(10, 0, 10, 10) }];
  setWallHidden(regs, "a", 1, true); // a's right wall = b's left wall
  assert.deepEqual([...hiddenEdges(regs[0].points, regs[0].hidden_walls)], [1]);
  assert.deepEqual([...hiddenEdges(regs[1].points, regs[1].hidden_walls)], [3]);
  const split = [[0, 0], [10, 0], [10, 3], [10, 10], [0, 10]];
  assert.deepEqual([...hiddenEdges(split, regs[0].hidden_walls)].sort(), [1, 2]);
  assert.equal(pruneWalls(sq(50, 50, 5, 5), regs[0].hidden_walls).length, 0);
  setWallHidden(regs, "b", 3, false);
  assert.equal(hiddenEdges(regs[0].points, regs[0].hidden_walls).size, 0);
});

import { placeDoor, doorShapes, nearestWall, DOOR_W } from "../custom_components/floormap/frontend/geometry.js";
test("doors snap to a wall, stay fully on it, and swing into the room", () => {
  const room = sq(10, 10, 40, 40);
  const d = placeDoor(room, 30, 8, 1); // above the top wall
  assert.ok(Math.abs(d.y - 10) < 1e-9 && Math.abs(d.x - 30) < 1e-9 && d.w === DOOR_W);
  const edge = placeDoor(room, 10.5, 8, 1); // near the corner: pushed along so the door fits
  assert.ok(edge.x >= 10 + DOOR_W / 2 - 1e-9);
  const sh = doorShapes(room, { ...d, swing: "in", hinge: 0 }, 1);
  assert.ok(sh.tip[1] > 10, "inward swing goes down into the room");
  const out = doorShapes(room, { ...d, swing: "out", hinge: 0 }, 1);
  assert.ok(out.tip[1] < 10, "outward swing goes up");
  const h1 = doorShapes(room, { ...d, swing: "in", hinge: 1 }, 1);
  assert.ok(h1.hinge[0] > sh.hinge[0]);
  assert.equal(nearestWall(room, 30, 49, 1).edge, 2);
  const asp = doorShapes(room, { ...d, swing: "in", hinge: 0 }, 2); // wide plan: still a true quarter circle
  assert.ok(Math.abs(Math.hypot(asp.tip[0] - asp.hinge[0], asp.tip[1] - asp.hinge[1]) - asp.r) < 1e-9);
});

import { rectPoints, unitsPerFt, roomFt, snapWallMove, snapDragRect, squareFt } from "../custom_components/floormap/frontend/geometry.js";
test("scale: a default room is 10 x 10 ft and walls lock to half feet", () => {
  const asp = 1.2, plan = 80;
  const sqr = squareFt(50, 50, asp, plan);
  const ft = roomFt(rectPoints(sqr), asp, plan);
  assert.ok(Math.abs(ft.w - 10) < 1e-9 && Math.abs(ft.h - 10) < 1e-9);
  const room = rectPoints(sqr), u = unitsPerFt(asp, plan);
  // bottom wall (edge 2) is horizontal; drag it down by about 1.3 ft -> room becomes 11.5 or 11 ft tall? 11.3 -> 11.5
  const dd = snapWallMove(room, 2, 1.3 * u, 1, asp, plan);
  assert.ok(Math.abs(roomFt(room.map((p, i) => (i === 2 || i === 3 ? [p[0], p[1] + dd] : p)), asp, plan).h - 11.5) < 1e-9);
  // right wall (edge 1) is vertical; drag left 0.6 ft -> 9.4 -> 9.5 wide
  const dx = snapWallMove(room, 1, -0.6 * u / asp, 0, asp, plan);
  assert.ok(Math.abs(roomFt(room.map((p, i) => (i === 1 || i === 2 ? [p[0] + dx, p[1]] : p)), asp, plan).w - 9.5) < 1e-9);
  const r = snapDragRect({ x: 10, y: 10 }, { x: 10 + 12.3 * u / asp, y: 10 + 14.8 * u }, asp, plan);
  const f2 = roomFt(rectPoints(r), asp, plan);
  assert.ok(Math.abs(f2.w - 12.5) < 1e-9 && Math.abs(f2.h - 15) < 1e-9);
});

import { pointInPoly } from "../custom_components/floormap/frontend/geometry.js";
import { FIXTURES, TEMPLATES, instantiateTemplate, fixtureSvg } from "../custom_components/floormap/frontend/furniture.js";
test("templates: sizes are right and every fixture sits inside its room", () => {
  const asp = 1.2, plan = 80;
  for (const t of TEMPLATES) {
    const inst = instantiateTemplate(t, 10, 10, asp, plan);
    const ft = roomFt(inst.points, asp, plan);
    assert.ok(Math.abs(ft.w - t.w) < 1e-9 && Math.abs(ft.h - t.h) < 1e-9, t.id);
    for (const f of inst.fixtures) {
      assert.ok(FIXTURES[f.type], f.type);
      assert.ok(pointInPoly(f.x, f.y, inst.points), `${t.id} ${f.type} inside`);
      assert.ok(fixtureSvg(f, asp, unitsPerFt(asp, plan)).includes("<g"));
    }
    for (const d of inst.doors) assert.ok(doorShapes(inst.points, d, asp), `${t.id} door sits on a wall`);
  }
  const bath = TEMPLATES.find((t) => t.id === "halfbath");
  assert.deepEqual([bath.w, bath.h], [5, 6]);
  assert.deepEqual(bath.fixtures.map((f) => f.type), ["toilet", "sink"]);
});
