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
  return regions.some((r) => r.id !== ignoreId && overlaps(rect, r.rect));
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
