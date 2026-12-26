// Fixtures (toilets, sinks, islands...) and room templates. Pure data + SVG strings, shared by the
// panel and the unit tests. Sizes are in feet. A fixture's "back" is its top edge; rot 0 faces down.
const r2 = (n) => Math.round(n * 1000) / 1000;
const rect = (x, y, w, h, rx = 0, extra = "") => `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" rx="${rx}" ${extra}/>`;
const ell = (cx, cy, rx, ry) => `<ellipse cx="${r2(cx)}" cy="${r2(cy)}" rx="${r2(rx)}" ry="${r2(ry)}"/>`;
const circ = (cx, cy, r) => `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(r)}"/>`;
const line = (x1, y1, x2, y2) => `<line x1="${r2(x1)}" y1="${r2(y1)}" x2="${r2(x2)}" y2="${r2(y2)}"/>`;

export const FIXTURES = {
  toilet: { label: "Toilet", w: 1.5, h: 2.3, draw: (w, h) => rect(-w / 2, -h / 2, w, 0.7, 0.1) + ell(0, -h / 2 + 0.7 + (h - 0.7) / 2, w * 0.42, (h - 0.7) / 2) },
  sink: { label: "Sink", w: 2, h: 1.6, draw: (w, h) => rect(-w / 2, -h / 2, w, h, 0.15) + ell(0, 0.1, w * 0.32, h * 0.3) + circ(0, -h / 2 + 0.25, 0.1) },
  ksink: { label: "Kitchen sink", w: 3, h: 2, draw: (w, h) => rect(-w / 2, -h / 2, w, h, 0.1) + rect(-w / 2 + 0.2, -h / 2 + 0.45, (w - 0.6) / 2, h - 0.7, 0.2) + rect(0.1, -h / 2 + 0.45, (w - 0.6) / 2, h - 0.7, 0.2) + circ(0, -h / 2 + 0.22, 0.1) },
  tub: { label: "Bathtub", w: 5, h: 2.5, draw: (w, h) => rect(-w / 2, -h / 2, w, h, 0.25) + rect(-w / 2 + 0.25, -h / 2 + 0.25, w - 0.5, h - 0.5, 0.6) + circ(-w / 2 + 0.6, 0, 0.1) },
  shower: { label: "Shower", w: 3, h: 3, draw: (w, h) => rect(-w / 2, -h / 2, w, h) + line(-w / 2, -h / 2, w / 2, h / 2) + line(w / 2, -h / 2, -w / 2, h / 2) + circ(0, 0, 0.15) },
  range: { label: "Range", w: 2.5, h: 2.2, draw: (w, h) => rect(-w / 2, -h / 2, w, h, 0.1) + [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => circ((a * w) / 5, (b * h) / 5 - 0.1, 0.3)).join("") },
  fridge: { label: "Refrigerator", w: 3, h: 2.5, draw: (w, h) => rect(-w / 2, -h / 2, w, h, 0.1) + line(-w / 2, h / 2 - 0.7, w / 2, h / 2 - 0.7) },
  cabinet: { label: "Cabinets / counter", w: 6, h: 2, draw: (w, h) => rect(-w / 2, -h / 2, w, h) + line(-w / 2, h / 2 - 0.25, w / 2, h / 2 - 0.25) },
  island: { label: "Island", w: 6, h: 3, draw: (w, h) => rect(-w / 2, -h / 2, w, h, 0.05) + rect(-w / 2 + 0.2, -h / 2 + 0.2, w - 0.4, h - 0.7, 0, 'class="nf"') },
  bed: { label: "Bed", w: 5, h: 6.7, draw: (w, h) => rect(-w / 2, -h / 2, w, h, 0.15) + rect(-w / 2 + 0.3, -h / 2 + 0.3, w / 2 - 0.45, 1.3, 0.3) + rect(0.15, -h / 2 + 0.3, w / 2 - 0.45, 1.3, 0.3) + line(-w / 2, -h / 2 + 2.6, w / 2, -h / 2 + 2.6) },
  nightstand: { label: "Nightstand", w: 1.5, h: 1.5, draw: (w, h) => rect(-w / 2, -h / 2, w, h, 0.05) },
  table: { label: "Dining table", w: 6, h: 3.5, draw: (w, h) => rect(-w / 2, -h / 2, w, h, 0.1) + [-1.8, 0, 1.8].map((x) => rect(x - 0.7, -h / 2 - 0.9, 1.4, 0.8, 0.2) + rect(x - 0.7, h / 2 + 0.1, 1.4, 0.8, 0.2)).join("") },
  sofa: { label: "Sofa", w: 7, h: 3, draw: (w, h) => rect(-w / 2, -h / 2, w, h, 0.3) + rect(-w / 2 + 0.2, -h / 2 + 0.2, w - 0.4, 0.8, 0.2, 'class="nf"') + rect(-w / 2, -h / 2, 0.8, h, 0.3, 'class="nf"') + rect(w / 2 - 0.8, -h / 2, 0.8, h, 0.3, 'class="nf"') },
  washer: { label: "Washer / dryer", w: 2.3, h: 2.3, draw: (w, h) => rect(-w / 2, -h / 2, w, h, 0.1) + circ(0, 0.15, Math.min(w, h) * 0.32) + line(-w / 2, -h / 2 + 0.4, w / 2, -h / 2 + 0.4) },
};

export function fixtureSvg(f, aspect, upf) {
  const def = FIXTURES[f.type];
  if (!def) return "";
  const w = f.w || def.w, h = f.h || def.h;
  return `<g class="fx" transform="translate(${r2(f.x * aspect)} ${r2(f.y)}) rotate(${f.rot || 0}) scale(${r2(upf)})">${def.draw(w, h)}</g>`;
}
// Size of a fixture's footprint on the plan, in percent of the plan width/height.
export function fixtureBox(f, aspect, upf) {
  const def = FIXTURES[f.type] || { w: 1, h: 1 };
  let w = f.w || def.w, h = f.h || def.h;
  if (((f.rot || 0) / 90) % 2 === 1) [w, h] = [h, w];
  return { w: (w * upf) / aspect, h: h * upf };
}

// Room templates. Positions are the fixture's centre, in feet from the room's top-left corner.
export const TEMPLATES = [
  { id: "halfbath", name: "Half bath", w: 5, h: 6,
    fixtures: [{ type: "toilet", x: 1.4, y: 1.2, rot: 0 }, { type: "sink", x: 3.8, y: 0.8, rot: 0 }],
    doors: [{ x: 3.4, y: 6, w: 2.5, swing: "in", hinge: 0 }] },
  { id: "bath", name: "Full bath", w: 5, h: 8,
    fixtures: [{ type: "tub", x: 2.5, y: 1.25, rot: 0 }, { type: "toilet", x: 1.4, y: 6.8, rot: 180 }, { type: "sink", x: 3.7, y: 7.2, rot: 180 }],
    doors: [{ x: 5, y: 4.6, w: 2.5, swing: "in", hinge: 1 }] },
  { id: "kitchen", name: "Kitchen", w: 12, h: 14,
    fixtures: [
      { type: "cabinet", x: 4.5, y: 1, w: 9, h: 2, rot: 0 }, { type: "ksink", x: 3, y: 1, rot: 0 }, { type: "range", x: 6.7, y: 1.1, rot: 0 },
      { type: "fridge", x: 10.5, y: 1.25, rot: 0 }, { type: "cabinet", x: 1, y: 6, w: 7, h: 2, rot: 90 }, { type: "island", x: 7, y: 8.5, rot: 0 },
    ],
    doors: [{ x: 9.5, y: 14, w: 3, swing: "in", hinge: 0 }] },
  { id: "bedroom", name: "Bedroom", w: 12, h: 12,
    fixtures: [{ type: "bed", x: 6, y: 3.35, rot: 0 }, { type: "nightstand", x: 2.5, y: 0.75, rot: 0 }, { type: "nightstand", x: 9.5, y: 0.75, rot: 0 }],
    doors: [{ x: 2.5, y: 12, w: 3, swing: "in", hinge: 0 }] },
  { id: "laundry", name: "Laundry", w: 6, h: 8,
    fixtures: [{ type: "washer", x: 1.25, y: 1.25, rot: 0 }, { type: "washer", x: 3.75, y: 1.25, rot: 0 }, { type: "sink", x: 3, y: 7.2, rot: 180 }],
    doors: [{ x: 6, y: 4.2, w: 2.5, swing: "in", hinge: 1 }] },
  { id: "closet", name: "Closet", w: 6, h: 4, fixtures: [], doors: [{ x: 3, y: 4, w: 2.5, swing: "out", hinge: 0 }] },
  { id: "living", name: "Living room", w: 15, h: 18,
    fixtures: [{ type: "sofa", x: 7.5, y: 16.2, rot: 180 }], doors: [{ x: 0, y: 4, w: 3, swing: "in", hinge: 0 }] },
  { id: "dining", name: "Dining room", w: 12, h: 12,
    fixtures: [{ type: "table", x: 6, y: 6, rot: 0 }], doors: [{ x: 12, y: 3, w: 3, swing: "in", hinge: 1 }] },
  { id: "garage", name: "Garage (2-car)", w: 20, h: 20, fixtures: [], doors: [{ x: 0, y: 3, w: 3, swing: "in", hinge: 0 }] },
];

// Turn a template into a room at (x0, y0) (top-left, percent). aspect = plan width / height.
export function instantiateTemplate(tpl, x0, y0, aspect, planFt = 80) {
  const u = (100 * aspect) / planFt, fx = (ft) => (ft * u) / aspect, fy = (ft) => ft * u;
  const rectPct = { x: x0, y: y0, w: fx(tpl.w), h: fy(tpl.h) };
  return {
    rect: rectPct,
    points: [[x0, y0], [x0 + rectPct.w, y0], [x0 + rectPct.w, y0 + rectPct.h], [x0, y0 + rectPct.h]],
    fixtures: tpl.fixtures.map((f) => ({ type: f.type, x: x0 + fx(f.x), y: y0 + fy(f.y), w: f.w || FIXTURES[f.type].w, h: f.h || FIXTURES[f.type].h, rot: f.rot || 0 })),
    doors: tpl.doors.map((d) => ({ x: x0 + fx(d.x), y: y0 + fy(d.y), w: d.w * u, swing: d.swing, hinge: d.hinge })),
  };
}
