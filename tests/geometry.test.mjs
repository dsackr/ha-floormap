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
