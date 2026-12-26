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
