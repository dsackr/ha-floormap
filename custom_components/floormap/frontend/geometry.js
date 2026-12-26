// Pure helpers shared by the panel and the unit tests. All coordinates are
// percentages of the floor plan image unless noted.
export const EPS = 1e-6;
export const MIN_SIZE = 3; // smallest room edge, in %

export const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

export function overlaps(a, b) {
  return (
    a.x < b.x + b.w - EPS &&
    b.x < a.x + a.w - EPS &&
    a.y < b.y + b.h - EPS &&
    b.y < a.y + a.h - EPS
  );
}

export function anyOverlap(rect, regions, ignoreId) {
  return anyOverlapPoly(rectPoints(rect), regions, ignoreId);
}

export function rectFromPoints(x1, y1, x2, y2) {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    w: Math.abs(x2 - x1),
    h: Math.abs(y2 - y1),
  };
}

export function clampRect(r) {
  const w = clamp(r.w, 0, 100);
  const h = clamp(r.h, 0, 100);
  return { x: clamp(r.x, 0, 100 - w), y: clamp(r.y, 0, 100 - h), w, h };
}

// A square (in screen pixels) centred on a point. aspect = image width / height.
export function defaultSquare(cx, cy, aspect, size = 15) {
  let w = size;
  let h = size * aspect;
  if (h > 100) {
    h = 100;
    w = 100 / aspect;
  }
  return clampRect({ x: cx - w / 2, y: cy - h / 2, w, h });
}

// Resize by dragging one corner; the opposite corner stays put.
// corner: "nw" | "ne" | "sw" | "se"
export function resizeCorner(rect, corner, px, py) {
  const left = corner.includes("w");
  const top = corner.includes("n");
  const fixedX = left ? rect.x + rect.w : rect.x;
  const fixedY = top ? rect.y + rect.h : rect.y;
  const x = clamp(px, 0, 100);
  const y = clamp(py, 0, 100);
  const r = rectFromPoints(fixedX, fixedY, x, y);
  if (r.w < MIN_SIZE) {
    r.w = MIN_SIZE;
    r.x = left ? fixedX - MIN_SIZE : fixedX;
  }
  if (r.h < MIN_SIZE) {
    r.h = MIN_SIZE;
    r.y = top ? fixedY - MIN_SIZE : fixedY;
  }
  return clampRect(r);
}

export function pointInRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

// Transform that fits a region into a W x H stage (pixels).
export function zoomTransform(rect, W, H, pad = 0.92) {
  const rw = (rect.w / 100) * W;
  const rh = (rect.h / 100) * H;
  const s = Math.min(W / rw, H / rh) * pad;
  const cx = ((rect.x + rect.w / 2) / 100) * W;
  const cy = ((rect.y + rect.h / 2) / 100) * H;
  return { s, tx: W / 2 - s * cx, ty: H / 2 - s * cy };
}

export const TOGGLE_DOMAINS = new Set(["light", "switch", "lock", "fan", "input_boolean"]);

export const domainOf = (entityId) => entityId.split(".")[0];

// Fixed behaviour per domain (no per-device overrides).
// kind: "tap" | "double" | "hold"
export function actionFor(domain, kind) {
  if (kind === "hold") return "more-info";
  if (domain === "camera") return kind === "double" ? "live" : "snapshot";
  if (kind === "double") return "more-info";
  return TOGGLE_DOMAINS.has(domain) ? "toggle" : "more-info";
}

// Which service to call for a "toggle" action.
export function toggleService(domain, state) {
  if (domain === "lock") {
    return state === "locked"
      ? ["lock", "unlock"]
      : ["lock", "lock"];
  }
  return [domain === "input_boolean" ? "input_boolean" : "homeassistant", "toggle"];
}

export function darkFilter(tune) {
  const b = 0.6 + (clamp(tune, 0, 100) / 100) * 0.8;
  return `invert(1) hue-rotate(180deg) brightness(${b.toFixed(2)}) contrast(0.92)`;
}

export const isOn = (state) =>
  ["on", "unlocked", "open", "playing", "home", "heat", "cool"].includes(state);

// Spread n devices evenly inside a room, away from its edges.
export function gridPlace(rect, n, aspect = 1) {
  if (n <= 0) return [];
  const rw = rect.w * aspect; // compare in screen-proportional units
  const rh = rect.h;
  const cols = Math.max(1, Math.min(n, Math.round(Math.sqrt((n * rw) / rh))));
  const rows = Math.ceil(n / cols);
  const pts = [];
  for (let i = 0; i < n; i += 1) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const inRow = r === rows - 1 ? n - r * cols : cols;
    pts.push({
      x: rect.x + (rect.w * (c + 0.5 + (cols - inRow) / 2)) / cols,
      y: rect.y + (rect.h * (r + 0.5)) / rows,
    });
  }
  return pts;
}

// ---------- polygon rooms ----------
// A room is a simple polygon: [[x, y], ...] in percent. Rectangles are 4-point polygons.
export const rectPoints = (r) => [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
export const regionPoints = (reg) => (reg.points && reg.points.length >= 3 ? reg.points : rectPoints(reg.rect));

export function bbox(pts) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

// Boundary counts as inside.
export function pointInPoly(px, py, pts) {
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    if (Math.abs(cross(pts[j], pts[i], [px, py])) < 1e-9
      && px >= Math.min(pts[i][0], pts[j][0]) - EPS && px <= Math.max(pts[i][0], pts[j][0]) + EPS
      && py >= Math.min(pts[i][1], pts[j][1]) - EPS && py <= Math.max(pts[i][1], pts[j][1]) + EPS) return true;
  }
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function strictlyInside(px, py, pts) {
  if (!pointInPoly(px, py, pts)) return false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    if (Math.abs(cross(pts[j], pts[i], [px, py])) < 1e-7
      && px >= Math.min(pts[i][0], pts[j][0]) - EPS && px <= Math.max(pts[i][0], pts[j][0]) + EPS
      && py >= Math.min(pts[i][1], pts[j][1]) - EPS && py <= Math.max(pts[i][1], pts[j][1]) + EPS) return false;
  }
  return true;
}

// Segments cross at a point interior to both.
function properCross(a, b, c, d) {
  const d1 = cross(a, b, c);
  const d2 = cross(a, b, d);
  const d3 = cross(c, d, a);
  const d4 = cross(c, d, b);
  return ((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) && ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS));
}

const edges = (pts) => pts.map((p, i) => [p, pts[(i + 1) % pts.length]]);

// No two edges cross and no vertex repeats: a usable room outline.
export function isSimple(pts) {
  if (pts.length < 3) return false;
  const e = edges(pts);
  for (let i = 0; i < e.length; i += 1) {
    for (let j = i + 1; j < e.length; j += 1) {
      const adjacent = j === i + 1 || (i === 0 && j === e.length - 1);
      if (!adjacent && (properCross(...e[i], ...e[j]))) return false;
    }
  }
  const area = pts.reduce((s, p, i) => s + (p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1]), 0) / 2;
  return Math.abs(area) > 0.5;
}

// True when two polygons share area (touching edges/corners is fine).
export function polysOverlap(a, b) {
  const ba = bbox(a);
  const bb = bbox(b);
  if (!overlaps(ba, bb)) return false;
  for (const [p, q] of edges(a)) for (const [r, s] of edges(b)) if (properCross(p, q, r, s)) return true;
  const probes = (pts) => [centroid(pts), ...pts, ...edges(pts).map(([p, q]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2])];
  return probes(a).some((p) => strictlyInside(p[0], p[1], b)) || probes(b).some((p) => strictlyInside(p[0], p[1], a));
}

export function anyOverlapPoly(pts, regions, ignoreId) {
  return regions.some((r) => r.id !== ignoreId && polysOverlap(pts, regionPoints(r)));
}

export function centroid(pts) {
  let a = 0; let cx = 0; let cy = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    const f = x0 * y1 - x1 * y0;
    a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
  }
  if (Math.abs(a) < 1e-9) { const b = bbox(pts); return [b.x + b.w / 2, b.y + b.h / 2]; }
  const c = [cx / (3 * a), cy / (3 * a)];
  if (pointInPoly(c[0], c[1], pts)) return c;
  // Concave: fall back to the widest horizontal span through the middle.
  const b = bbox(pts);
  let best = null;
  for (let k = 1; k < 20; k += 1) {
    const y = b.y + (b.h * k) / 20;
    const xs = [];
    for (const [p, q] of edges(pts)) {
      if ((p[1] > y) !== (q[1] > y)) xs.push(p[0] + ((y - p[1]) * (q[0] - p[0])) / (q[1] - p[1]));
    }
    xs.sort((m, n) => m - n);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      if (!best || xs[i + 1] - xs[i] > best.w) best = { w: xs[i + 1] - xs[i], x: (xs[i] + xs[i + 1]) / 2, y };
    }
  }
  return best ? [best.x, best.y] : c;
}

// Closest point to (px, py) that lies inside the polygon.
export function snapInside(px, py, pts) {
  if (pointInPoly(px, py, pts)) return [px, py];
  let best = null;
  for (const [p, q] of edges(pts)) {
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    const t = clamp(((px - p[0]) * dx + (py - p[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const c = [p[0] + t * dx, p[1] + t * dy];
    const d = (c[0] - px) ** 2 + (c[1] - py) ** 2;
    if (!best || d < best.d) best = { c, d };
  }
  const [cx, cy] = centroid(pts);
  // Nudge a hair toward the middle so it is not exactly on the border.
  return [best.c[0] + (cx - best.c[0]) * 0.02, best.c[1] + (cy - best.c[1]) * 0.02];
}

// Spread n devices inside a polygon room.
export function gridPlacePoly(pts, n, aspect = 1) {
  if (n <= 0) return [];
  const b = bbox(pts);
  for (let m = n; m < n * 40 + 40; m = Math.ceil(m * 1.4) + 1) {
    const cand = gridPlace(b, m, aspect).filter((p) => pointInPoly(p.x, p.y, pts));
    if (cand.length >= n) {
      return Array.from({ length: n }, (_, i) => cand[Math.floor((i * cand.length) / n)]);
    }
  }
  const [cx, cy] = centroid(pts);
  return Array.from({ length: n }, () => ({ x: cx, y: cy }));
}

// ---------- wall editing (rooms are made of straight, axis-aligned walls) ----------
const same = (a, b) => Math.abs(a - b) < 1e-6;

// Which coordinate a wall's position is measured on: a horizontal wall moves in y (1), a vertical one in x (0).
export function wallAxis(pts, i) {
  const a = pts[i];
  const b = pts[(i + 1) % pts.length];
  if (same(a[1], b[1])) return 1;
  if (same(a[0], b[0])) return 0;
  return -1; // slanted wall: not movable
}

// A point in the middle of a straight wall (both neighbours on the same line): it can slide along it.
export function slidable(pts, i) {
  const n = pts.length;
  const p = pts[(i + n - 1) % n];
  const q = pts[i];
  const r = pts[(i + 1) % n];
  return (same(p[0], q[0]) && same(q[0], r[0])) || (same(p[1], q[1]) && same(q[1], r[1]));
}

export function splitWall(pts, i, t = 0.25) {
  const a = pts[i];
  const b = pts[(i + 1) % pts.length];
  const next = pts.map((p) => [p[0], p[1]]);
  next.splice(i + 1, 0, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  return next;
}

// Move wall i sideways by d. A wall that shares a straight line with its neighbour
// splits off: the old corner stays and a new perpendicular wall appears.
export function moveWall(pts, i, d) {
  const n = pts.length;
  const k = wallAxis(pts, i);
  if (k < 0) return pts;
  const a = i;
  const b = (i + 1) % n;
  const prev = pts[(a + n - 1) % n];
  const next = pts[(b + 1) % n];
  const prevStraight = same(prev[k], pts[a][k]);
  const nextStraight = same(next[k], pts[b][k]);
  const lo = Math.min(...pts.map((p) => p[k]));
  const dd = clamp(d, -pts[a][k], 100 - pts[a][k]);
  void lo;
  const moved = (p) => { const q = [p[0], p[1]]; q[k] += dd; return q; };
  const out = [];
  pts.forEach((p, j) => {
    if (j === a) { if (prevStraight) out.push([p[0], p[1]]); out.push(moved(p)); }
    else if (j === b) { out.push(moved(p)); if (nextStraight) out.push([p[0], p[1]]); }
    else out.push([p[0], p[1]]);
  });
  return out;
}

// Drop zero-length walls, and merge corners that have become straight again.
export function tidyWalls(pts) {
  let out = pts.map((p) => [p[0], p[1]]);
  let changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length; i += 1) {
      const nxt = out[(i + 1) % out.length];
      if (same(out[i][0], nxt[0]) && same(out[i][1], nxt[1])) { out.splice(i, 1); changed = true; break; }
    }
  }
  // Remove "spike" corners that double back on themselves (zero-width jogs).
  changed = true;
  while (changed && out.length > 4) {
    changed = false;
    for (let i = 0; i < out.length; i += 1) {
      const p = out[(i + out.length - 1) % out.length];
      const q = out[i];
      const r = out[(i + 1) % out.length];
      const straight = (same(p[0], q[0]) && same(q[0], r[0])) || (same(p[1], q[1]) && same(q[1], r[1]));
      const back = straight && ((p[0] - q[0]) * (r[0] - q[0]) + (p[1] - q[1]) * (r[1] - q[1]) > 0);
      if (back) { out.splice(i, 1); changed = true; break; }
    }
  }
  return out;
}

// Merge straight-through corners that were only left over from a wall move (the touched coordinates).
export function mergeStraight(pts, touched) {
  const out = pts.map((p) => [p[0], p[1]]);
  for (let i = out.length - 1; i >= 0 && out.length > 4; i -= 1) {
    if (!touched.some((t) => same(t[0], out[i][0]) && same(t[1], out[i][1]))) continue;
    if (slidable(out, i)) out.splice(i, 1);
  }
  return out;
}

// Slide a straight-through corner along its wall, staying between its neighbours.
export function slideCorner(pts, i, v) {
  const n = pts.length;
  const p = pts[(i + n - 1) % n];
  const r = pts[(i + 1) % n];
  const k = same(p[0], pts[i][0]) && same(pts[i][0], r[0]) ? 1 : 0; // vertical line slides in y
  const lo = Math.min(p[k], r[k]) + 0.5;
  const hi = Math.max(p[k], r[k]) - 0.5;
  const next = pts.map((q) => [q[0], q[1]]);
  next[i][k] = clamp(v, lo, hi);
  return next;
}

// ---------- floor plan builder ----------
// Lay out rooms (weights = relative size) as tidy rows on a canvas of the given aspect (width / height).
export function layoutRooms(weights, aspect = 1.5, gap = 1.5) {
  const n = weights.length;
  if (!n) return [];
  const rows = Math.max(1, Math.round(Math.sqrt(n / aspect)));
  const per = Math.ceil(n / rows);
  const order = weights.map((w, i) => i).sort((a, b) => weights[b] - weights[a]);
  const out = new Array(n);
  const rowCount = Math.ceil(n / per);
  const h = (100 - gap * (rowCount + 1)) / rowCount;
  for (let r = 0; r < rowCount; r += 1) {
    const ids = order.slice(r * per, (r + 1) * per);
    const total = ids.reduce((s, i) => s + weights[i], 0);
    const avail = 100 - gap * (ids.length + 1);
    let x = gap;
    for (const i of ids) {
      const w = (avail * weights[i]) / total;
      out[i] = { x: +x.toFixed(2), y: +(gap + r * (h + gap)).toFixed(2), w: +w.toFixed(2), h: +h.toFixed(2) };
      x += w + gap;
    }
  }
  return out;
}

// ---------- walls that are drawn but can be hidden ----------
// A hidden wall is stored as a coordinate segment, not an edge index, so it
// survives adding/removing corners. The room boundary itself never changes.
const WALL_TOL = 0.08;
function distToSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 ? clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2, 0, 1) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
function parallel(a, b, c, d) {
  const u = [b[0] - a[0], b[1] - a[1]], v = [d[0] - c[0], d[1] - c[1]];
  return Math.abs(u[0] * v[1] - u[1] * v[0]) <= 1e-3 * Math.hypot(...u) * Math.hypot(...v) + 1e-9;
}
// Same wall: parallel, and one's midpoint lies on the other.
function sameWall(a, b, c, d) {
  return parallel(a, b, c, d) && (distToSeg(mid(a, b), c, d) < WALL_TOL || distToSeg(mid(c, d), a, b) < WALL_TOL);
}
export function hiddenEdges(pts, segs = []) {
  const out = new Set();
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    if (segs.some((s) => sameWall(p, q, s[0], s[1]))) out.add(i);
  });
  return out;
}
export const pruneWalls = (pts, segs = []) => segs.filter((s) => hiddenEdges(pts, [s]).size > 0);
export function translateWalls(segs = [], dx, dy) {
  return segs.map((s) => s.map((p) => [p[0] + dx, p[1] + dy]));
}
function setEdgeHidden(reg, j, hide) {
  const pts = regionPoints(reg), segs = reg.hidden_walls || [];
  const before = hiddenEdges(pts, segs), p = pts[j], q = pts[(j + 1) % pts.length];
  if (hide) { if (!before.has(j)) reg.hidden_walls = [...segs, [[p[0], p[1]], [q[0], q[1]]]]; return; }
  const keep = segs.filter((s) => !sameWall(p, q, s[0], s[1]));
  for (const k of before) {
    if (k === j || hiddenEdges(pts, keep).has(k)) continue;
    const a = pts[k], b = pts[(k + 1) % pts.length];
    keep.push([[a[0], a[1]], [b[0], b[1]]]);
  }
  reg.hidden_walls = keep;
}
// Hide/show one wall of a room, and the same wall of any neighbour that shares it.
export function setWallHidden(regions, regionId, edge, hide) {
  const reg = regions.find((r) => r.id === regionId);
  const pts = regionPoints(reg), p = pts[edge], q = pts[(edge + 1) % pts.length];
  setEdgeHidden(reg, edge, hide);
  for (const r of regions) {
    if (r === reg) continue;
    const rp = regionPoints(r);
    rp.forEach((a, j) => { if (sameWall(p, q, a, rp[(j + 1) % rp.length])) setEdgeHidden(r, j, hide); });
  }
}

// ---------- dropping a room (or group) on top of others ----------
// Nearest offset to (dx, dy) at which the moved rooms overlap nothing and stay on the plan.
export function snapOpen(movers, obstacles, dx, dy, aspect = 1) {
  const all = movers.flat(), b = bbox(all);
  const lo = [-b.x, -b.y], hi = [100 - b.x - b.w, 100 - b.y - b.h];
  const move = (pts, ox, oy) => pts.map((p) => [p[0] + ox, p[1] + oy]);
  const open = (ox, oy) => ox >= lo[0] - 1e-9 && ox <= hi[0] + 1e-9 && oy >= lo[1] - 1e-9 && oy <= hi[1] + 1e-9
    && !movers.some((m) => { const t = move(m, ox, oy); return obstacles.some((o) => polysOverlap(t, o)); });
  const tx = clamp(dx, lo[0], hi[0]), ty = clamp(dy, lo[1], hi[1]);
  if (open(tx, ty)) return { dx: tx, dy: ty, moved: tx !== dx || ty !== dy };
  const step = 0.25;
  let best = null, bestD = Infinity, limit = Infinity;
  for (let k = 1; k <= 400 && k <= limit; k += 1) {
    const r = k * step;
    for (let i = -k; i <= k; i += 1) {
      const cand = Math.abs(i) === k ? Array.from({ length: 2 * k + 1 }, (_, j) => [i, j - k]) : [[i, -k], [i, k]];
      for (const [a, c] of cand) {
        const ox = tx + a * step, oy = ty + c * step;
        if (!open(ox, oy)) continue;
        const dd = Math.hypot((ox - tx) * aspect, oy - ty);
        if (dd < bestD) { bestD = dd; best = [ox, oy]; if (limit === Infinity) limit = Math.ceil(k * 1.5) + 1; }
      }
    }
    void r;
  }
  if (!best) return null;
  // Slide back toward the drop point until just touching.
  for (let pass = 0; pass < 2; pass += 1) {
    for (const axis of [0, 1]) {
      const goal = axis === 0 ? tx : ty;
      for (let n = 0; n < 600 && Math.abs(best[axis] - goal) > 1e-9; n += 1) {
        const nx = best.slice(); nx[axis] += Math.sign(goal - best[axis]) * Math.min(0.05, Math.abs(goal - best[axis]));
        if (!open(nx[0], nx[1])) break;
        best = nx;
      }
    }
  }
  return { dx: best[0], dy: best[1], moved: true };
}

// ---------- doors ----------
// A door is {x, y, w, swing: "in"|"out", hinge: 0|1}: x/y is its centre (percent), w its width in
// "height units" (1 = 1% of the plan's height, so it is the same on screen in both directions).
// Doors are always re-projected onto the nearest wall, so they follow when walls change.
export const DOOR_W = 3.4; // ~3 ft on a typical room; floor plans draw doors at a fixed width
export function nearestWall(pts, x, y, aspect = 1) {
  let best = null;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    const A = [p[0] * aspect, p[1]], B = [q[0] * aspect, q[1]], P = [x * aspect, y];
    const dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy;
    const t = l2 ? clamp(((P[0] - A[0]) * dx + (P[1] - A[1]) * dy) / l2, 0, 1) : 0;
    const dist = Math.hypot(P[0] - (A[0] + t * dx), P[1] - (A[1] + t * dy));
    if (!best || dist < best.dist) best = { edge: i, t, dist, len: Math.sqrt(l2), A, B };
  });
  return best;
}
// Snap a point to the nearest wall so the whole door fits on it.
export function placeDoor(pts, x, y, aspect = 1, w = DOOR_W) {
  const nw = nearestWall(pts, x, y, aspect);
  const wEff = Math.min(w, nw.len * 0.8), half = wEff / 2;
  const tt = nw.len ? clamp(nw.t * nw.len, half, nw.len - half) / nw.len : 0;
  const p = pts[nw.edge], q = pts[(nw.edge + 1) % pts.length];
  return { x: p[0] + (q[0] - p[0]) * tt, y: p[1] + (q[1] - p[1]) * tt, w: wEff };
}
// Drawing instructions (all in aspect-corrected units: X = x * aspect, Y = y).
export function doorShapes(pts, door, aspect = 1) {
  const nw = nearestWall(pts, door.x, door.y, aspect);
  if (!nw || nw.len < 1e-6 || nw.dist > 4) return null;
  const u = [(nw.B[0] - nw.A[0]) / nw.len, (nw.B[1] - nw.A[1]) / nw.len];
  const w = Math.min(door.w || DOOR_W, nw.len * 0.8), half = w / 2;
  const tt = clamp(nw.t * nw.len, half, nw.len - half);
  const c = [nw.A[0] + u[0] * tt, nw.A[1] + u[1] * tt];
  const P1 = [c[0] - u[0] * half, c[1] - u[1] * half], P2 = [c[0] + u[0] * half, c[1] + u[1] * half];
  let n = [-u[1], u[0]];
  if (!pointInPoly((c[0] + n[0] * 0.3) / aspect, c[1] + n[1] * 0.3, pts)) n = [-n[0], -n[1]]; // n now points into the room
  const s = door.swing === "out" ? -1 : 1;
  const H = door.hinge ? P2 : P1, J = door.hinge ? P1 : P2;
  const L = [H[0] + n[0] * s * w, H[1] + n[1] * s * w];
  const sweep = (L[0] - H[0]) * (J[1] - H[1]) - (L[1] - H[1]) * (J[0] - H[0]) > 0 ? 1 : 0;
  return { gap: [P1, P2], hinge: H, tip: L, jamb: J, r: w, sweep, center: c, edge: nw.edge };
}
export const translateDoors = (doors = [], dx, dy) => doors.map((d) => ({ ...d, x: d.x + dx, y: d.y + dy }));

// ---------- scale (feet) ----------
// The plan is `planFt` feet wide. Distances are measured in "height units" (1% of the plan's height),
// so one foot is `unitsPerFt` of them in either direction.
export const DEFAULT_PLAN_FT = 80;
export const unitsPerFt = (aspect, planFt = DEFAULT_PLAN_FT) => (100 * aspect) / (planFt || DEFAULT_PLAN_FT);
export const snapHalf = (ft) => Math.round(ft * 2) / 2;
export const fmtFt = (ft) => `${snapHalf(ft)}'`;
// Room size in feet (bounding box).
export function roomFt(pts, aspect, planFt) {
  const b = bbox(pts), u = unitsPerFt(aspect, planFt);
  return { w: (b.w * aspect) / u, h: b.h / u };
}
// While dragging a wall: lock the room's length along the wall's axis to half-foot steps.
// `k` is the axis the wall moves along (1 = y, 0 = x). Returns the adjusted displacement.
export function snapWallMove(orig, i, dd, k, aspect, planFt) {
  const u = unitsPerFt(aspect, planFt), f = k === 1 ? 1 : aspect;
  const vals = orig.map((p) => p[k]), lo = Math.min(...vals), hi = Math.max(...vals), c0 = orig[i][k];
  const nc = c0 + dd, ft = (a) => (a * f) / u, back = (e) => (e * u) / f;
  let c;
  if (Math.abs(c0 - lo) < 1e-6) c = hi - back(snapHalf(ft(hi - nc)));
  else if (Math.abs(c0 - hi) < 1e-6) c = lo + back(snapHalf(ft(nc - lo)));
  else c = lo + back(snapHalf(ft(nc - lo)));
  return c - c0;
}
// Rubber-band rectangle with each side locked to half feet.
export function snapDragRect(p0, p, aspect, planFt) {
  const u = unitsPerFt(aspect, planFt);
  const sx = p.x >= p0.x ? 1 : -1, sy = p.y >= p0.y ? 1 : -1;
  const w = (snapHalf((Math.abs(p.x - p0.x) * aspect) / u) * u) / aspect, h = snapHalf(Math.abs(p.y - p0.y) / u) * u;
  return rectFromPoints(p0.x, p0.y, p0.x + sx * w, p0.y + sy * h);
}
// A 10 ft square (or any size) centred on a point.
export function squareFt(cx, cy, aspect, planFt, ft = 10) {
  const u = unitsPerFt(aspect, planFt);
  return clampRect({ x: cx - (ft * u) / aspect / 2, y: cy - (ft * u) / 2, w: (ft * u) / aspect, h: ft * u });
}
