import {
  actionFor, anyOverlap, anyOverlapPoly, bbox, centroid, clamp, clampRect, darkFilter, defaultSquare, domainOf,
  gridPlacePoly, hiddenEdges, roomFt, fmtFt, snapWallMove, snapDragRect, squareFt, unitsPerFt, doorShapes, placeDoor, translateDoors, pruneWalls, setWallHidden, snapOpen, translateWalls, isOn, layoutRooms, isSimple, mergeStraight, moveWall, pointInPoly, rectFromPoints, rectPoints, regionPoints,
  slidable, slideCorner, snapInside, splitWall, tidyWalls, wallAxis,
  toggleService, zoomTransform,
} from "./geometry.js";
import { FIXTURES, TEMPLATES, fixtureBox, fixtureSvg, instantiateTemplate } from "./furniture.js";

const UPLOAD = "/api/floormap/upload";
const IMAGE = "/api/floormap/image/";
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const CSS = `
:host{display:block;height:100%;background:var(--primary-background-color);color:var(--primary-text-color);font-family:var(--paper-font-body1_-_font-family,Roboto,sans-serif)}
*{box-sizing:border-box}
.bar{display:flex;align-items:center;gap:8px;padding:8px 16px;background:var(--app-header-background-color,var(--primary-color));color:var(--app-header-text-color,#fff);min-height:56px;flex-wrap:wrap}
.bar h1{font-size:20px;font-weight:400;margin:0;flex:1}
.bar button.icon{background:none;border:none;color:inherit;cursor:pointer;font-size:22px}
button.btn{background:var(--primary-color);color:var(--text-primary-color,#fff);border:none;border-radius:8px;padding:8px 14px;cursor:pointer;font-size:14px}
button.btn.secondary{background:var(--secondary-background-color);color:var(--primary-text-color)}
button.btn.danger{background:var(--error-color,#db4437)}
button.btn:disabled{opacity:.5;cursor:default}
.page{padding:16px;max-width:1400px;margin:0 auto}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px}
.card{background:var(--card-background-color);border-radius:12px;padding:16px;box-shadow:var(--ha-card-box-shadow,0 1px 3px rgba(0,0,0,.2));display:flex;flex-direction:column;gap:8px}
.card h3{margin:0}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.muted{color:var(--secondary-text-color);font-size:13px}
.stage{position:relative;width:min(100%,calc((100vh - 170px)*var(--asp,1)));margin:0 auto;overflow:hidden;background:var(--card-background-color);border-radius:12px;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.plane{position:absolute;left:0;top:0;width:100%;height:100%;transform-origin:0 0;transition:transform .45s ease}
.outlines{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.outlines polygon{fill:var(--card-background-color,#fff);stroke:none}
.outlines path{fill:none;stroke:var(--primary-text-color,#333);stroke-opacity:.8;stroke-width:3;vector-effect:non-scaling-stroke;stroke-linecap:square;stroke-linejoin:round}
.plane img{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;-webkit-user-drag:none}
.region{position:absolute;cursor:pointer;transition:background .2s}
.region:hover{background:rgba(3,169,244,.08)}
.region.active{pointer-events:none;background:transparent}
.region .lbl{display:none;position:absolute;left:var(--lx,50%);top:var(--ly,50%);transform:translate(-50%,-50%);font-size:10px;font-weight:500;letter-spacing:.08em;text-transform:uppercase;color:var(--secondary-text-color);opacity:.8;pointer-events:none;white-space:normal;text-align:center;width:max-content;max-width:90%;overflow-wrap:anywhere;line-height:1.2}
.stage.rooms .region .lbl{display:block}
.dev{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;display:flex;align-items:center;justify-content:center;background:none;color:var(--state-icon-color,#44739e);filter:drop-shadow(0 0 2px rgba(255,255,255,.9)) drop-shadow(0 1px 1px rgba(0,0,0,.35));cursor:pointer;touch-action:manipulation;transform:scale(var(--k,1));transition:transform .45s ease;--mdc-icon-size:26px}
.dev.on{color:var(--state-light-on-color,var(--amber-color,#ffc107))}
.dev.off{opacity:1}
.dev.alert{color:var(--error-color,#db4437)}
.dev.locked{color:var(--disabled-text-color,#9e9e9e)}
.dev.unavailable{opacity:.4}
.dev.passive{pointer-events:none}
.dev .nm{position:absolute;top:100%;left:50%;transform:translateX(-50%);font-size:11px;white-space:nowrap;background:var(--card-background-color);padding:0 5px;border-radius:6px;margin-top:2px;pointer-events:none}
.hint{position:absolute;left:12px;bottom:12px}
.back{position:absolute;left:12px;top:12px;z-index:5}
.overlay{position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:50;padding:16px}
.dialog{background:var(--card-background-color);border-radius:12px;padding:12px;max-width:min(900px,95vw);max-height:90vh;display:flex;flex-direction:column;gap:8px}
.dialog img,.dialog ha-camera-stream{max-width:100%;max-height:75vh;display:block;border-radius:8px}
.editor{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:16px}
@media(max-width:900px){.editor{grid-template-columns:1fr}}
.side{display:flex;flex-direction:column;gap:12px}
.side .card{padding:12px}
.side label{font-size:13px;color:var(--secondary-text-color);display:flex;flex-direction:column;gap:4px}
.side input[type=text],.side select,.bar input[type=text]{padding:8px;border-radius:6px;border:1px solid var(--divider-color);background:var(--primary-background-color);color:var(--primary-text-color);font-size:14px}
.canvas{touch-action:none;cursor:crosshair}
.rect{position:absolute;pointer-events:none}
.rect svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.rect polygon{fill:rgba(3,169,244,.18);stroke:var(--primary-color);stroke-width:2;vector-effect:non-scaling-stroke;stroke-linejoin:round;pointer-events:all;cursor:pointer}
.rect.sel polygon{fill:rgba(255,152,0,.2);stroke:var(--accent-color,#ff9800)}
.rect.bad polygon{fill:rgba(219,68,55,.25);stroke:var(--error-color,#db4437)}
.rect.ghostbox{border:2px solid var(--primary-color);background:rgba(3,169,244,.18);border-radius:3px}
.rect.ghostbox.bad{border-color:var(--error-color,#db4437);background:rgba(219,68,55,.25)}
.dragging .handle{display:none}
.handle.grip::after{border-radius:4px;border:2px solid #fff;background:var(--accent-color,#ff9800);box-shadow:0 0 3px rgba(0,0,0,.5)}
.handle.gh{cursor:ns-resize}.handle.gh::after{width:30px;height:9px}
.handle.gv{cursor:ew-resize}.handle.gv::after{width:9px;height:30px}
.handle.plus{width:30px;height:30px;margin:-15px 0 0 -15px;cursor:copy}
.handle.plus::after{content:"+";width:16px;height:16px;line-height:14px;text-align:center;font-weight:700;font-size:14px;color:#fff;background:var(--primary-color);border:2px solid #fff;box-sizing:border-box}
.handle.slide{width:30px;height:30px;margin:-15px 0 0 -15px;cursor:move}
.handle.slide::after{width:10px;height:10px;background:var(--primary-color)}
.rect .lbl{position:absolute;left:var(--lx,50%);top:var(--ly,50%);transform:translate(-50%,-50%);font-size:11px;font-weight:600;background:var(--card-background-color);padding:0 4px;border-radius:6px;pointer-events:none;white-space:nowrap}
.handle{position:absolute;width:44px;height:44px;margin:-22px 0 0 -22px;touch-action:none;display:flex;align-items:center;justify-content:center;z-index:3}
.handle::after{content:"";width:14px;height:14px;border-radius:50%;background:var(--accent-color,#ff9800);border:2px solid #fff;box-shadow:0 0 3px rgba(0,0,0,.5)}
.tray{display:flex;flex-wrap:wrap;gap:6px}
.chip{padding:6px 10px;border-radius:16px;background:var(--secondary-background-color);font-size:13px;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}
.ghost{position:fixed;z-index:100;pointer-events:none;transform:translate(-50%,-50%);padding:6px 10px;border-radius:16px;background:var(--primary-color);color:#fff;font-size:13px}
.toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:var(--error-color,#db4437);color:#fff;padding:10px 16px;border-radius:8px;z-index:200}
.dleaf,.darc{fill:none;stroke:var(--primary-text-color,#333);stroke-opacity:.85;stroke-width:1.5;vector-effect:non-scaling-stroke;stroke-linecap:round}
.dgap{stroke:var(--card-background-color,#fff);stroke-width:7;vector-effect:non-scaling-stroke;stroke-linecap:butt}
.doorsvg{z-index:2}
.doorsvg .dleaf,.doorsvg .darc{stroke:var(--primary-color);stroke-opacity:1}
.handle.dooradd{width:30px;height:30px;margin:-15px 0 0 -15px;cursor:copy}
.handle.dooradd::after{content:"";width:16px;height:16px;border-radius:3px;background:#fff;border:2px solid var(--primary-color);box-sizing:border-box;background-image:linear-gradient(var(--primary-color),var(--primary-color)),linear-gradient(var(--primary-color),var(--primary-color));background-size:2px 8px,8px 2px;background-position:center;background-repeat:no-repeat;border-radius:50% 50% 3px 3px}
.handle.doorh{width:36px;height:36px;margin:-18px 0 0 -18px;cursor:grab}
.handle.doorh::after{width:12px;height:12px;border-radius:3px;background:var(--primary-color)}
.handle.doorh.picked::after{background:var(--accent-color,#ff9800)}
.fx rect,.fx ellipse,.fx circle,.fx line{fill:var(--card-background-color,#fff);stroke:var(--primary-text-color,#333);stroke-opacity:.75;stroke-width:1.2;vector-effect:non-scaling-stroke}
.fx .nf{fill:none}
.fx line{fill:none}
.fxhit{position:absolute;transform:translate(-50%,-50%);z-index:3;cursor:move;touch-action:none}
.fxhit.picked{outline:2px dashed var(--accent-color,#ff9800);outline-offset:2px}
.dimhud{position:absolute;z-index:30;transform:translate(-50%,-150%);background:rgba(30,30,30,.92);color:#fff;padding:3px 9px;border-radius:8px;font-size:12px;font-weight:600;pointer-events:none;white-space:nowrap}
.rect .lbl small{font-weight:400;opacity:.8}
.dev.picked{outline:3px solid var(--accent-color,#ff9800);outline-offset:-2px;border-radius:50%;background:rgba(255,152,0,.18)}
.dev.other{pointer-events:none;opacity:.55}
.rect line.hit{stroke:transparent;stroke-width:14;vector-effect:non-scaling-stroke;pointer-events:stroke;cursor:context-menu}
.rect line.vis{stroke:var(--primary-text-color,#333);stroke-opacity:.55;stroke-width:2;stroke-dasharray:5 5;vector-effect:non-scaling-stroke;pointer-events:none}
.wallmenu{position:absolute;z-index:25;background:var(--card-background-color);border-radius:10px;padding:6px;box-shadow:0 4px 20px rgba(0,0,0,.45);display:flex;flex-direction:column;gap:4px;transform:translate(-50%,8px)}

.stepper{display:flex;align-items:center;gap:6px;margin-bottom:12px;flex-wrap:wrap}
.step{display:flex;align-items:center;gap:8px;border:none;background:none;color:var(--secondary-text-color);font-size:14px;padding:6px 10px;border-radius:20px;cursor:pointer}
.step .num{width:24px;height:24px;border-radius:50%;background:var(--secondary-background-color);display:flex;align-items:center;justify-content:center;font-size:13px}
.step.active{color:var(--primary-text-color);font-weight:600}.step.active .num{background:var(--primary-color);color:#fff}
.step.done .num{background:var(--success-color,#4caf50);color:#fff}.step:disabled{opacity:.4;cursor:default}
.sep{width:24px;height:1px;background:var(--divider-color)}
.editor.one{grid-template-columns:1fr}
.navrow{display:flex;gap:8px;margin-top:16px}
.banner{background:var(--secondary-background-color);padding:10px 14px;border-radius:10px;margin-bottom:10px;font-size:14px}
.drop{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:320px;border:3px dashed var(--divider-color);border-radius:16px;cursor:pointer;text-align:center;padding:24px;background:var(--card-background-color)}
.drop.over,.drop:hover{border-color:var(--primary-color)}.drop .big{font-size:22px;font-weight:500}
.seg{display:flex;border:1px solid var(--divider-color);border-radius:8px;overflow:hidden}
.seg button{flex:1;padding:8px;border:none;background:none;color:var(--primary-text-color);cursor:pointer}
.seg button.on{background:var(--primary-color);color:#fff}
.chip.armed{background:var(--primary-color);color:#fff}
.tray.tall{max-height:42vh;overflow:auto}
.roomrow{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;cursor:pointer;font-size:14px}
.roomrow.sel,.roomrow:hover{background:var(--secondary-background-color)}
.dot{width:10px;height:10px;border-radius:50%}.dot.ok{background:var(--success-color,#4caf50)}.dot.warn{background:var(--warning-color,#ff9800)}
button.icon.sm{background:none;border:none;color:var(--secondary-text-color);cursor:pointer}
button.link,label.link{background:none;border:none;color:var(--primary-color);cursor:pointer;font-size:13px;padding:0}
.pop{position:absolute;z-index:20;width:250px;background:var(--card-background-color);border-radius:12px;padding:12px;box-shadow:0 4px 20px rgba(0,0,0,.45);display:flex;flex-direction:column;gap:8px;font-size:13px;cursor:default}
.pop select,.pop input,.side input[type=text],.side input[type=file]{width:100%}
.rect.dim{opacity:.55}
details summary{cursor:pointer;font-size:13px;color:var(--primary-color)}
.mainCol{min-width:0}
.side{position:sticky;top:12px;align-self:start;max-height:calc(100vh - 130px);overflow:auto}
@media(max-width:900px){.side{position:fixed;left:0;right:0;bottom:0;top:auto;max-height:40vh;background:var(--primary-background-color);padding:8px 12px;box-shadow:0 -2px 12px rgba(0,0,0,.4);z-index:30}.page{padding-bottom:42vh}}
`;

class FloormapPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._mapId = null;
    this._map = null;
    this._mode = "loading"; // manager | view | edit | loading
    this._maps = [];
    this._zoom = null; // region id
    this._urls = new Map();
    this._areas = [];
    this._areaDevices = {};
    this._sel = null;
    this._dialog = null;
    this._toast = null;
    this._hass = null;
    this._booted = false;
  }

  set panel(p) {
    this._panel = p;
    const id = p?.config?.map_id ?? null;
    if (!this._booted || id !== this._mapId) {
      this._mapId = id;
      this._booted = false;
      if (this._hass) this._boot();
    }
  }
  set narrow(v) { this._narrow = v; }
  set hass(h) {
    const first = !this._hass;
    const darkChanged = this._hass && this._hass.themes?.darkMode !== h.themes?.darkMode;
    this._hass = h;
    if (first) this._boot();
    else if (darkChanged && this._mode === "view") this._render();
    else this._refreshStates();
  }

  get _admin() { return !!this._hass?.user?.is_admin; }
  get _dark() { return !!this._hass?.themes?.darkMode; }

  async _boot() {
    if (this._booted) return;
    this._booted = true;
    try {
      if (this._mapId) {
        this._map = await this._hass.callWS({ type: "floormap/get_map", map_id: this._mapId });
        this._mode = "view";
        this._zoom = null;
      } else {
        this._maps = await this._hass.callWS({ type: "floormap/list_maps" });
        this._mode = "manager";
      }
    } catch (e) {
      this._error = e.message || "Could not load Floormap";
      this._mode = "error";
    }
    this._render();
  }

  // ---------- helpers ----------
  async _imageUrl(name) {
    if (!name) return "";
    if (this._urls.has(name)) return this._urls.get(name);
    const res = await this._hass.fetchWithAuth(IMAGE + name);
    const url = URL.createObjectURL(await res.blob());
    this._urls.set(name, url);
    return url;
  }
  _say(msg) {
    this._toast = msg;
    this._render();
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => { this._toast = null; this._render(); }, 2800);
  }
  _stateOf(eid) { return this._hass.states[eid]; }
  _name(eid) {
    const s = this._stateOf(eid);
    return s?.attributes?.friendly_name || eid;
  }
  _moreInfo(eid) {
    this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: eid } }));
  }
  _menu() { this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true })); }

  _frame(title, actions, body) {
    return `<div class="bar">
      ${this._narrow ? `<button class="icon" data-act="menu" aria-label="Menu">☰</button>` : ""}
      <h1>${esc(title)}</h1>${actions}</div>${body}
      ${this._toast ? `<div class="toast">${esc(this._toast)}</div>` : ""}`;
  }

  async _render() {
    const root = this.shadowRoot;
    let html;
    if (this._mode === "loading") html = `<div class="page muted">Loading…</div>`;
    else if (this._mode === "error") html = this._frame("Floormap", "", `<div class="page">${esc(this._error)}</div>`);
    else if (this._mode === "manager") html = this._managerHtml();
    else if (this._mode === "view") html = await this._viewHtml();
    else html = await this._editHtml();
    root.innerHTML = `<style>${CSS}</style>${html}`;
    this._bind();
    if (this._mode === "view") this._applyZoom(false);
    if (this._mode === "edit") this._decorateEditor();
  }

  // ---------- manager ----------
  _managerHtml() {
    const cards = this._maps.map((m) => `
      <div class="card"><h3>${esc(m.name)}</h3>
        <div class="muted">${m.sidebar?.show ? "In sidebar" : "Not in sidebar"}</div>
        <div class="row">
          <button class="btn" data-act="open" data-id="${esc(m.id)}">Open</button>
          <button class="btn secondary" data-act="edit" data-id="${esc(m.id)}">Edit</button>
          <button class="btn danger" data-act="delete" data-id="${esc(m.id)}">Delete</button>
        </div></div>`).join("");
    return this._frame("Floormap", `<button class="btn secondary" data-act="new">+ New map</button>`,
      `<div class="page">${cards ? `<div class="cards">${cards}</div>` :
        `<div class="card"><h3>Let's make your first map</h3><ol class="muted" style="margin:8px 0 0 18px;padding:0;line-height:1.7"><li><strong>Upload</strong> a picture of your floor plan.</li><li><strong>Outline</strong> each room: drag a box, then pick its Home Assistant area (or create one).</li><li><strong>Place devices</strong>: drag them from the list, or let Floormap spread them out for you.</li><li><strong>Save</strong>: the map appears in your sidebar.</li></ol><div class="muted" style="margin-top:8px">Press “New map” to begin. It takes a couple of minutes.</div></div>`}</div>`);
  }

  // ---------- viewer ----------
  async _viewHtml() {
    const m = this._map;
    const theme = m.image_theme || "light";
    const alt = m.alt_image || m.dark_image;
    const matches = theme === (this._dark ? "dark" : "light");
    const url = await this._imageUrl(matches || !alt ? m.image : alt);
    const filter = !matches && !alt ? `filter:${darkFilter(m.dark_tune)};` : "";
    const regions = m.regions.map((r) => `
      <div class="region" data-region="${esc(r.id)}" style="${this._polyStyle(r)}">
        <span class="lbl">${esc(r.label)}</span></div>`).join("");
    const devs = m.devices.map((d) => `
      <div class="dev passive" data-eid="${esc(d.entity_id)}" data-region="${esc(d.region_id)}" style="left:${d.x}%;top:${d.y}%" title="${esc(this._name(d.entity_id))}">
        <ha-state-icon></ha-state-icon><span class="nm" hidden>${esc(this._name(d.entity_id))}</span></div>`).join("");
    const actions = this._admin
      ? `<button class="btn secondary" data-act="edit" data-id="${esc(m.id)}">Edit</button>` : "";
    const back = this._mapId ? "" : `<button class="btn secondary" data-act="manager">All maps</button>`;
    return this._frame(m.name, back + actions, `<div class="page">
      <div class="stage ${m.show_rooms ? "rooms" : ""}" style="aspect-ratio:${m.aspect};--asp:${m.aspect}">
        <div class="plane"><img alt="Floor plan" src="${url}" style="${filter}">${this._outlinesSvg(m)}${regions}${devs}</div>
        ${this._zoom ? `<button class="btn back" data-act="zoomout">← Whole map</button>` : ""}
      </div></div>
      ${this._dialogHtml()}`);
  }

  // Visible room outlines for floor plans that have no picture of their own.
  _outlinesSvg(m) {
    const a = m.aspect || 1, X = (p) => `${(p[0] * a).toFixed(3)} ${p[1]}`;
    const hasDoors = m.regions.some((r) => (r.doors || []).length || (r.fixtures || []).length);
    if (!m.show_rooms && !hasDoors) return "";
    let inner = "";
    if (m.show_rooms) {
      inner += m.regions.map((r) => `<polygon points="${regionPoints(r).map((p) => X(p).replace(" ", ",")).join(" ")}"></polygon>`).join("");
      inner += m.regions.map((r) => {
        const pts = regionPoints(r), hid = hiddenEdges(pts, r.hidden_walls || []);
        const d = pts.map((p, i) => (hid.has(i) ? "" : `M${X(p)}L${X(pts[(i + 1) % pts.length])}`)).join("");
        return d ? `<path d="${d}"></path>` : "";
      }).join("");
    }
    return `<svg class="outlines" viewBox="0 0 ${(100 * a).toFixed(3)} 100" preserveAspectRatio="none">${inner}${this._fixturesInner(m.regions, a, unitsPerFt(a, m.plan_width_ft))}${this._doorsInner(m.regions, a, m.show_rooms)}</svg>`;
  }

  _fixturesInner(regions, a, upf) { return regions.map((r) => (r.fixtures || []).map((f) => fixtureSvg(f, a, upf)).join("")).join(""); }
  _overlayInner() { const d = this._draft; return this._fixturesInner(d.regions, d.aspect, this._upf()) + this._doorsInner(d.regions, d.aspect, false); }

  // Doors the way floor plans draw them: a gap in the wall, the leaf open at 90°, and the swing arc.
  _doorsInner(regions, a, paintGap) {
    let h = "";
    for (const r of regions) for (const dr of r.doors || []) {
      const sh = doorShapes(regionPoints(r), dr, a);
      if (!sh) continue;
      const f = (p) => `${p[0].toFixed(3)}`, g = (p) => `${p[1].toFixed(3)}`;
      if (paintGap) h += `<line class="dgap" x1="${f(sh.gap[0])}" y1="${g(sh.gap[0])}" x2="${f(sh.gap[1])}" y2="${g(sh.gap[1])}"></line>`;
      h += `<line class="dleaf" x1="${f(sh.hinge)}" y1="${g(sh.hinge)}" x2="${f(sh.tip)}" y2="${g(sh.tip)}"></line>`
        + `<path class="darc" d="M${f(sh.tip)} ${g(sh.tip)}A${sh.r.toFixed(3)} ${sh.r.toFixed(3)} 0 0 ${sh.sweep} ${f(sh.jamb)} ${g(sh.jamb)}"></path>`;
    }
    return h;
  }

  // Position/shape of a room: its bounding box, clipped to the room's outline.
  _polyStyle(r) {
    const pts = regionPoints(r), b = bbox(pts);
    const rel = (p) => `${(((p[0] - b.x) / b.w) * 100).toFixed(3)}% ${(((p[1] - b.y) / b.h) * 100).toFixed(3)}%`;
    const c = centroid(pts);
    return `left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%;clip-path:polygon(${pts.map(rel).join(",")});--lx:${(((c[0] - b.x) / b.w) * 100).toFixed(2)}%;--ly:${(((c[1] - b.y) / b.h) * 100).toFixed(2)}%`;
  }

  _dialogHtml() {
    if (!this._dialog) return "";
    const d = this._dialog;
    return `<div class="overlay" data-act="closedialog"><div class="dialog" data-stop="1">
      <div class="row"><strong>${esc(this._name(d.eid))}</strong><span style="flex:1"></span>
      <button class="btn secondary" data-act="closedialog">Close</button></div>
      ${d.kind === "snapshot" ? `<img alt="Camera snapshot" src="${d.url || ""}">` : `<div id="live"></div>`}
    </div></div>`;
  }

  _applyZoom(animate = true) {
    const stage = this.shadowRoot.querySelector(".stage");
    const plane = this.shadowRoot.querySelector(".plane");
    if (!stage || !plane) return;
    if (!animate) plane.style.transition = "none";
    const W = stage.clientWidth, H = stage.clientHeight;
    let s = 1, tx = 0, ty = 0;
    const region = this._map.regions.find((r) => r.id === this._zoom);
    if (region) ({ s, tx, ty } = zoomTransform(bbox(regionPoints(region)), W, H));
    plane.style.transform = `translate(${tx}px,${ty}px) scale(${s})`;
    plane.querySelectorAll(".region").forEach((el) => el.classList.toggle("active", el.dataset.region === this._zoom));
    plane.querySelectorAll(".dev").forEach((el) => {
      const mine = region && el.dataset.region === this._zoom;
      el.classList.toggle("passive", !mine);
      el.style.display = !region || mine ? "" : "none";
      el.style.setProperty("--k", region ? String(1 / s) : "0.8");
      el.querySelector(".nm").hidden = !mine;
    });
    plane.querySelectorAll(".region .lbl").forEach((el) => {
      el.style.transform = region ? `scale(${1 / s}) translate(-50%,-50%)` : "";
      el.style.transformOrigin = "0 0";
    });
    if (!animate) requestAnimationFrame(() => (plane.style.transition = ""));
    this._refreshStates();
  }

  _refreshStates() {
    if (!this._hass || !this._map) return;
    const root = this.shadowRoot;
    root.querySelectorAll(".dev").forEach((el) => {
      const s = this._stateOf(el.dataset.eid);
      const icon = el.querySelector("ha-state-icon");
      if (icon) { icon.hass = this._hass; icon.stateObj = s; }
      const on = s && isOn(s.state);
      el.classList.toggle("on", !!on);
      el.classList.toggle("off", !on);
      el.classList.toggle("unavailable", !s || s.state === "unavailable");
      const dom = domainOf(el.dataset.eid);
      el.classList.toggle("alert", !!s && dom === "lock" && s.state === "unlocked");
      el.classList.toggle("locked", !!s && dom === "lock" && s.state === "locked");
    });
  }

  // ---------- gestures ----------
  _bindGestures(el) {
    const eid = el.dataset.eid;
    let holdT = null, tapT = null, held = false, taps = 0;
    const domain = domainOf(eid);
    const run = (kind) => this._act(actionFor(domain, kind), eid);
    el.addEventListener("pointerdown", (ev) => {
      if (ev.button === 2) return;
      held = false;
      clearTimeout(holdT);
      holdT = setTimeout(() => { held = true; taps = 0; clearTimeout(tapT); run("hold"); }, 550);
    });
    const cancel = () => clearTimeout(holdT);
    el.addEventListener("pointerleave", cancel);
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("pointerup", (ev) => {
      clearTimeout(holdT);
      if (held || ev.button === 2) return;
      taps += 1;
      if (taps === 2) { taps = 0; clearTimeout(tapT); run("double"); return; }
      tapT = setTimeout(() => { taps = 0; run("tap"); }, 280);
    });
    el.addEventListener("contextmenu", (ev) => { ev.preventDefault(); clearTimeout(holdT); run("hold"); });
  }

  async _act(action, eid) {
    const s = this._stateOf(eid);
    if (action === "toggle") {
      const [svc, name] = toggleService(domainOf(eid), s?.state);
      this._hass.callService(svc, name, { entity_id: eid });
    } else if (action === "more-info") this._moreInfo(eid);
    else if (action === "snapshot") {
      this._dialog = { kind: "snapshot", eid, url: "" };
      await this._render();
      try {
        const res = await this._hass.fetchWithAuth(`/api/camera_proxy/${eid}`);
        const url = URL.createObjectURL(await res.blob());
        if (this._dialog?.eid === eid) { this._dialog.url = url; this._render(); }
      } catch { this._say("Could not load camera snapshot"); this._dialog = null; this._render(); }
    } else if (action === "live") {
      if (!customElements.get("ha-camera-stream")) { this._moreInfo(eid); return; }
      this._dialog = { kind: "live", eid };
      await this._render();
      const host = this.shadowRoot.getElementById("live");
      const cs = document.createElement("ha-camera-stream");
      cs.hass = this._hass; cs.stateObj = s; cs.controls = true; cs.muted = true;
      host?.appendChild(cs);
    }
  }

  // ---------- shared event binding ----------
  _bind() {
    const root = this.shadowRoot;
    root.querySelectorAll("[data-act]").forEach((el) =>
      el.addEventListener("click", (ev) => {
        if (el.classList.contains("overlay") && ev.target !== el) return;
        this._onAct(el.dataset.act, el.dataset);
      }));
    if (this._mode === "view") {
      root.querySelectorAll(".region").forEach((el) =>
        el.addEventListener("click", () => {
          if (this._zoom) return;
          this._zoom = el.dataset.region;
          this._applyZoom(true);
          this._syncBack();
        }));
      root.querySelectorAll(".dev").forEach((el) => this._bindGestures(el));
      this._resizeObs?.disconnect();
      const stage = root.querySelector(".stage");
      if (stage) { this._resizeObs = new ResizeObserver(() => this._applyZoom(false)); this._resizeObs.observe(stage); }
    }
    if (this._mode === "edit") this._bindEditor();
  }

  _syncBack() {
    const stage = this.shadowRoot.querySelector(".stage");
    if (!stage) return;
    stage.querySelector(".back")?.remove();
    if (this._zoom) {
      const b = document.createElement("button");
      b.className = "btn back"; b.textContent = "← Whole map"; b.dataset.act = "zoomout";
      b.addEventListener("click", () => this._onAct("zoomout"));
      stage.appendChild(b);
    }
  }

  async _onAct(act, data = {}) {
    switch (act) {
      case "menu": this._menu(); break;
      case "zoomout": this._zoom = null; this._applyZoom(true); this._syncBack(); break;
      case "closedialog": this._dialog = null; this._render(); break;
      case "manager": this._mapId = null; this._booted = false; this._boot(); break;
      case "open": this._map = await this._hass.callWS({ type: "floormap/get_map", map_id: data.id }); this._zoom = null; this._mode = "view"; this._render(); break;
      case "edit": {
        this._map = await this._hass.callWS({ type: "floormap/get_map", map_id: data.id });
        this._startEdit(structuredClone(this._map));
        break;
      }
      case "new": this._startEdit(null); break;
      case "delete":
        if (confirm("Delete this map?")) {
          await this._hass.callWS({ type: "floormap/delete_map", map_id: data.id });
          this._maps = await this._hass.callWS({ type: "floormap/list_maps" });
          this._render();
        }
        break;
      case "cancel": this._cancelEdit(); break;
      case "save": this._save(); break;
      default: this._onEditAct?.(act, data);
    }
  }

  // ---------- editor (guided wizard) ----------
  async _startEdit(map) {
    this._areas = await this._hass.callWS({ type: "floormap/list_areas" });
    this._areaDevices = {};
    this._draft = map || {
      name: "My home", show_rooms: false, plan_width_ft: 80, image: null, image_theme: "light", alt_image: null, dark_tune: 50, aspect: 1,
      sidebar: { show: true, title: "", icon: "mdi:floor-plan" }, regions: [], devices: [],
    };
    if (this._draft.dark_image && !this._draft.alt_image) this._draft.alt_image = this._draft.dark_image;
    this._draft.image_theme = this._draft.image_theme || "light";
    this._draft.plan_width_ft = this._draft.plan_width_ft || 80;
    for (const r of this._draft.regions) { r.points = regionPoints(r).map((p) => [p[0], p[1]]); r.hidden_walls = r.hidden_walls || []; r.doors = (r.doors || []).map((x) => ({ ...x })); r.fixtures = (r.fixtures || []).map((x) => ({ ...x })); }
    this._isNew = !map;
    this._sel = null; this._pop = null; this._armedArea = null; this._armedDev = null;
    this._group = new Set(); this._multi = false; this._selDev = null; this._wallMenu = null; this._selDoor = null; this._armedTpl = null; this._selFx = null;
    this._prev = "light";
    this._step = map ? (map.devices?.length ? 3 : 2) : 1;
    this._mode = "edit";
    await this._enterStep();
  }

  _cancelEdit() {
    this._draft = null;
    if (this._mapId) { this._mode = "view"; this._boot_view(); }
    else { this._booted = false; this._boot(); }
  }
  async _boot_view() {
    this._map = await this._hass.callWS({ type: "floormap/get_map", map_id: this._mapId });
    this._mode = "view"; this._render();
  }

  _areaName(id) { return this._areas.find((a) => a.area_id === id)?.name || ""; }
  _freeAreas(exceptRegion) {
    const used = new Set(this._draft.regions.filter((r) => r.id !== exceptRegion).map((r) => r.area_id).filter(Boolean));
    return this._areas.filter((a) => !used.has(a.area_id));
  }
  _canGo(n) {
    const d = this._draft;
    if (n === 1) return true;
    if (!d.image) return false;
    if (n === 2) return true;
    return d.regions.length > 0;
  }

  _stepperHtml() {
    const names = ["Floor plan", "Rooms", "Devices", "Finish"];
    return `<div class="stepper">${names.map((t, i) => {
      const n = i + 1;
      const cls = n === this._step ? "active" : n < this._step ? "done" : "";
      return `<button class="step ${cls}" data-act="goto" data-n="${n}" ${this._canGo(n) ? "" : "disabled"}><span class="num">${n < this._step ? "✓" : n}</span>${t}</button>`;
    }).join('<span class="sep"></span>')}</div>`;
  }

  // The picture shown in the editor. In step 1 the user can flip between light/dark preview.
  _editorImage() {
    const d = this._draft;
    const theme = this._step === 1 ? this._prev : d.image_theme;
    if (theme === d.image_theme) return { name: d.image, filter: "" };
    if (d.alt_image) return { name: d.alt_image, filter: "" };
    return { name: d.image, filter: `filter:${darkFilter(d.dark_tune)};` };
  }

  async _editHtml() {
    const d = this._draft;
    const shown = this._editorImage();
    const url = d.image ? await this._imageUrl(shown.name) : "";
    const canvas = d.image ? `<div class="stage canvas" id="canvas" style="aspect-ratio:${d.aspect};--asp:${d.aspect}">
        <img alt="Floor plan" src="${url}" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;${shown.filter}">
        <div id="layer"></div></div>` : "";
    let main = "", side = "";
    if (this._step === 1) ({ main, side } = this._step1(canvas));
    else if (this._step === 2) ({ main, side } = this._step2(canvas));
    else if (this._step === 3) ({ main, side } = this._step3(canvas));
    else ({ main, side } = this._step4());
    const last = this._step === 4;
    const next = last ? `<button class="btn" data-act="save">Save map</button>`
      : `<button class="btn" data-act="next" ${this._canGo(this._step + 1) ? "" : "disabled"}>Next →</button>`;
    const back = this._step > 1 ? `<button class="btn secondary" data-act="prev">← Back</button>` : "";
    return this._frame(this._isNew ? "New floor map" : "Edit floor map",
      `<button class="btn secondary" data-act="cancel">Cancel</button>`,
      `<div class="page">${this._stepperHtml()}
        <div class="editor ${side ? "" : "one"}"><div class="mainCol">${main}</div>${side ? `<div class="side">${side}</div>` : ""}</div>
        <div class="navrow">${back}<span style="flex:1"></span>${next}</div></div>`);
  }

  _step1(canvas) {
    const d = this._draft;
    if (!d.image) {
      return { main: `<label class="drop" id="drop"><input type="file" id="fileMain" hidden accept="image/png,image/jpeg,image/webp,image/gif">
        <div class="big">Upload your floor plan</div>
        <div class="muted">Drag an image here, or click to choose a file (PNG, JPG, WebP)</div></label>
        <div class="muted" style="margin-top:12px">Any picture of your layout works: a builder's plan, a sketch, a screenshot.</div>
        <div class="card" style="margin-top:16px"><strong>No floor plan? Build one.</strong>
          <div class="muted">Floormap lays out your Home Assistant areas as rooms. Then drag and reshape them into your floor plan.</div>
          <div class="row"><select id="bShape"><option value="wide">Wide canvas</option><option value="square">Square canvas</option><option value="tall">Tall canvas</option></select>
          <button class="btn" data-act="buildfp">Build from my areas</button></div></div>`, side: "" };
    }
    const genTheme = d.image_theme === "light" ? "dark" : "light";
    const prevGenerated = this._prev !== d.image_theme && !d.alt_image;
    return {
      main: canvas,
      side: `<div class="card"><strong>Does it look right?</strong>
        <div class="muted">Home Assistant switches between light and dark themes. Check how your plan looks in each.</div>
        <div class="seg"><button data-act="prev-theme" data-t="light" class="${this._prev === "light" ? "on" : ""}">☀ Light theme</button><button data-act="prev-theme" data-t="dark" class="${this._prev === "dark" ? "on" : ""}">☾ Dark theme</button></div>
        ${prevGenerated ? `<label>Adjust brightness of the ${genTheme} version<input type="range" id="tune" min="0" max="100" value="${d.dark_tune}"></label>` : ""}
        <div class="muted">Your image is a:</div>
        <div class="seg"><button data-act="imgtheme" data-t="light" class="${d.image_theme === "light" ? "on" : ""}">Light plan</button><button data-act="imgtheme" data-t="dark" class="${d.image_theme === "dark" ? "on" : ""}">Dark plan</button></div>
        <details ${d.alt_image ? "open" : ""}><summary>Not happy with the ${genTheme} version? Use your own</summary>
          <div class="muted" style="margin:6px 0">Upload a separate ${genTheme}-theme image (optional).</div>
          <input type="file" id="fileAlt" accept="image/png,image/jpeg,image/webp,image/gif">
          ${d.alt_image ? `<button class="btn secondary" data-act="clearalt">Remove my ${genTheme} image</button>` : ""}
        </details></div>
        <div class="card"><label>Name<input type="text" id="mapName" value="${esc(d.name)}"></label>
          <label class="link">Replace floor plan image<input type="file" id="fileMain" accept="image/png,image/jpeg,image/webp,image/gif"></label></div>`,
    };
  }

  _step2(canvas) {
    const d = this._draft;
    const free = this._freeAreas();
    const armed = this._armedArea ? this._areaName(this._armedArea) : "";
    const selReg = d.regions.find((x) => x.id === this._sel);
    const tpl = TEMPLATES.find((t) => t.id === this._armedTpl);
    const tplBanner = tpl ? `<div class="banner">Click the plan to drop a <strong>${esc(tpl.name)}</strong> (${tpl.w} × ${tpl.h} ft). <button class="link" data-act="disarm">Cancel</button></div>` : "";
    const tplChips = TEMPLATES.map((t) => `<span class="chip ${this._armedTpl === t.id ? "armed" : ""}" data-act="tpl" data-id="${t.id}" style="cursor:pointer">${esc(t.name)} <span class="muted">${t.w}×${t.h}</span></span>`).join("");
    const fxChips = selReg ? Object.entries(FIXTURES).map(([k, v]) => `<span class="chip" data-act="fxadd" data-type="${k}" style="cursor:pointer">+ ${esc(v.label)}</span>`).join("") : "";
    const fxSel = this._selFx ? d.regions.find((x) => x.id === this._selFx.rid)?.fixtures?.[this._selFx.i] : null;
    const fxCard = fxSel ? `<div class="card"><strong>${esc(FIXTURES[fxSel.type].label)}</strong>
        <div class="row"><button class="btn secondary" data-act="fxrot">Rotate 90°</button><button class="btn secondary" data-act="fxdel">Delete</button></div>
        <div class="row"><label>Width (ft)<input type="number" id="fxW" step="0.5" min="0.5" value="${fxSel.w}"></label><label>Depth (ft)<input type="number" id="fxH" step="0.5" min="0.5" value="${fxSel.h}"></label></div></div>` : "";
    const selFt = selReg ? roomFt(selReg.points, d.aspect, d.plan_width_ft) : null;
    const chips = free.length
      ? free.map((a) => `<span class="chip ${a.area_id === this._armedArea ? "armed" : ""}" data-act="armarea" data-id="${esc(a.area_id)}" style="cursor:pointer">${esc(a.name)}</span>`).join("")
      : `<span class="muted">Every Home Assistant area is on the map.</span>`;
    const rooms = d.regions.map((r) => `<div class="roomrow ${this._isSel(r.id) ? "sel" : ""}" data-act="selroom" data-id="${esc(r.id)}">
        <span class="dot ${r.area_id ? "ok" : "warn"}"></span><span style="flex:1">${esc(r.label || "Unnamed room")}<span class="muted"> ${r.area_id ? "· " + esc(this._areaName(r.area_id)) : "· no area yet"}</span></span>
        <button class="icon sm" title="Delete this room" data-act="delroom" data-id="${esc(r.id)}">✕</button></div>`).join("");
    return {
      main: `${tplBanner ? tplBanner : armed ? `<div class="banner">Draw <strong>${esc(armed)}</strong> on the plan. <button class="link" data-act="disarm">Cancel</button></div>` : `<div class="banner">${d.show_rooms && d.regions.length ? "Drag a room to move it, drag the bars on its edges to resize it. Press Next when the layout looks right." : d.regions.length ? "Keep drawing rooms, or press Next when done." : "Click and drag on the plan to outline a room."} <span class="muted">On a touch screen, tap to drop a square. Select a room to reshape it: drag a wall's bar to move the wall, tap a + to add a corner (then pull part of the wall out), double-click a corner dot to remove it. Drop a room on another and it snaps to the nearest free spot. Shift-click (or use “Select several”) to move rooms together. Right-click (or long-press) a wall to hide its line; the room's boundary stays. Tap the little door marker on a wall to add a door, then drag it along the walls; tap it to flip the swing or hinge.</span></div>`}${canvas}`,
      side: `<div class="card"><strong>1. Outline each room</strong>
          <div class="muted">Drag a box around a room. Rooms can't overlap. Pick which Home Assistant area it is right after you draw it.</div></div>
        <div class="card"><strong>Or start from an area</strong><div class="muted">Tap one, then draw its room:</div><div class="tray">${chips}</div>
          <div class="row"><input type="text" id="newAreaTop" placeholder="Create a new area…"><button class="btn secondary" data-act="newareatop">Create</button></div></div>
        <div class="card"><strong>Room templates</strong><div class="muted">Pick one, then click the plan. It arrives sized, with its fixtures and a door.</div><div class="tray">${tplChips}</div></div>
        ${fxCard}
        ${selReg ? `<div class="card"><strong>Add to “${esc(selReg.label || "this room")}”</strong><div class="tray">${fxChips}</div></div>` : ""}
        <div class="card"><strong>Scale</strong><div class="muted">A new room is 10 × 10 ft, and walls lock to half-foot steps as you drag. Each room shows its size.</div>
          ${selFt ? `<label>Selected room's real width (ft)<input type="number" id="roomFt" min="3" step="0.5" value="${Math.round(selFt.w * 2) / 2}"></label>` : ""}
          <label>Whole plan is about (ft wide)<input type="number" id="planFt" min="10" step="1" value="${Math.round(d.plan_width_ft)}"></label></div>
        <div class="card"><strong>Rooms (${d.regions.length})</strong>
          ${d.regions.length > 1 ? `<div class="row"><button class="btn secondary ${this._multi ? "armed" : ""}" data-act="multi">${this._multi ? "✓ Selecting several: tap rooms" : "Select several rooms"}</button></div>${this._group.size > 1 ? `<div class="muted">${this._group.size} rooms selected. Drag any of them to move the group.</div>` : ""}` : ""}${rooms || `<div class="muted">None yet.</div>`}</div>`,
    };
  }

  _step3(canvas) {
    const d = this._draft;
    const reg = d.regions.find((r) => r.id === this._sel);
    const tabs = d.regions.map((r) => `<span class="chip tab ${r.id === this._sel ? "armed" : ""}" data-act="selroom" data-id="${esc(r.id)}" style="cursor:pointer">${esc(r.label || "Unnamed")}</span>`).join("");
    let body = `<div class="muted">Pick a room above (or click one on the plan).</div>`;
    let banner = `<div class="banner">Choose a room, then put its devices where they really are.</div>`;
    if (reg) {
      const all = this._areaDevices[reg.area_id] || [];
      const placed = new Set(d.devices.map((x) => x.entity_id));
      const avail = all.filter((x) => !placed.has(x.entity_id));
      const done = all.length - avail.length;
      banner = `<div class="banner"><strong>${esc(reg.label || "Room")}</strong>: ${this._armedDev ? `now tap inside the room on the plan to place <strong>${esc(this._name(this._armedDev))}</strong>.` : "drag a device from the list onto the room, or tap a device and then tap the plan."}</div>`;
      body = !reg.area_id ? `<div class="muted">This room has no area yet, so it has no devices. Go back to “Rooms” and pick one.</div>`
        : `<div class="muted">${done} of ${all.length} placed</div>
          ${avail.length ? `<div class="tray tall">${avail.map((x) => `<span class="chip ${x.entity_id === this._armedDev ? "armed" : ""}" data-eid="${esc(x.entity_id)}">${esc(x.name)}</span>`).join("")}</div>
            <div class="row"><button class="btn secondary" data-act="autoplace">Spread these out for me</button></div>` : `<div class="muted">${all.length ? "All devices in this room are placed. 🎉" : "This area has no devices assigned in Home Assistant."}</div>`}`;
    }
    const anyAuto = d.regions.some((r) => r.area_id);
    const pd = d.devices.find((v) => v.entity_id === this._selDev);
    const selCard = pd ? `<div class="card"><strong>${esc(this._name(pd.entity_id))}</strong>
        <div class="muted">Drag it to move it within its room. Removing it only takes it off this map; it stays in the “${esc(this._areaName(reg?.area_id) || "")}” area in Home Assistant.</div>
        <div class="row"><button class="btn secondary" data-act="rmdev">Remove from map</button></div></div>` : "";
    return {
      main: banner + canvas,
      side: `<div class="card"><strong>Rooms</strong><div class="tray">${tabs}</div></div>
        ${selCard}
        <div class="card"><strong>Devices</strong>${body}</div>
        ${anyAuto ? `<div class="card"><button class="btn secondary" data-act="autoplaceall">Spread out every room's devices</button><div class="muted" style="margin-top:6px">A quick starting point: nudge the odd ones into place afterwards.</div></div>` : ""}`,
    };
  }

  _step4() {
    const d = this._draft;
    const unassigned = d.regions.filter((r) => !r.area_id).length;
    return {
      main: `<div class="card" style="max-width:640px;margin:0 auto">
        <h3 style="margin:0">Almost done</h3>
        <div class="muted">${d.regions.length} room${d.regions.length === 1 ? "" : "s"}, ${d.devices.length} device${d.devices.length === 1 ? "" : "s"} placed.${unassigned ? ` <strong>${unassigned} room${unassigned === 1 ? " has" : "s have"} no area.</strong>` : ""}</div>
        <label>Map name<input type="text" id="mapName" value="${esc(d.name)}"></label>
        <label class="row" style="flex-direction:row"><input type="checkbox" id="showRooms" ${d.show_rooms ? "checked" : ""}> Draw room outlines and names on the map</label>
        <label class="row" style="flex-direction:row"><input type="checkbox" id="sbShow" ${d.sidebar.show ? "checked" : ""}> Show in the sidebar</label>
        <label>Sidebar title<input type="text" id="sbTitle" value="${esc(d.sidebar.title)}" placeholder="${esc(d.name)}"></label>
        <label>Sidebar icon<input type="text" id="sbIcon" value="${esc(d.sidebar.icon)}" placeholder="mdi:floor-plan"></label>
      </div>`, side: "",
    };
  }

  _popoverHtml() {
    const r = this._draft.regions.find((x) => x.id === this._pop);
    if (!r || this._step !== 2) return "";
    const rc = r.rect;
    const below = rc.y + rc.h < 70;
    const rightAlign = rc.x > 55;
    const pos = `${rightAlign ? `right:${100 - rc.x - rc.w}%` : `left:${rc.x}%`};${below ? `top:calc(${rc.y + rc.h}% + 8px)` : `bottom:calc(${100 - rc.y}% + 8px)`}`;
    const opts = this._freeAreas(r.id).map((a) => `<option value="${esc(a.area_id)}" ${r.area_id === a.area_id ? "selected" : ""}>${esc(a.name)}</option>`).join("");
    return `<div class="pop" id="pop" style="${pos}"><strong>Which room is this?</strong>
      <select id="popArea"><option value="">Choose an existing area…</option>${opts}</select>
      <div class="muted">or</div>
      <div class="row"><input type="text" id="popNew" placeholder="Create a new area"><button class="btn secondary" data-act="popnew">Create</button></div>
      <div class="row"><button class="btn" data-act="popdone">Done</button><button class="btn danger" data-act="popdel">Delete room</button></div></div>`;
  }

  _decorateEditor() {
    const layer = this.shadowRoot.getElementById("layer");
    if (!layer) return;
    const d = this._draft, step = this._step;
    let h = "";
    if (step >= 2) for (const r of d.regions) {
      const sel = step === 3 ? r.id === this._sel : this._isSel(r.id);
      h += `<div class="rect ${sel ? "sel" : ""} ${step === 3 && !sel ? "dim" : ""}" data-rid="${esc(r.id)}" style="${this._boxStyle(r)}"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="${this._polyAttr(r)}"></polygon>${step === 2 && d.show_rooms ? this._wallLines(r) : ""}</svg><span class="lbl">${esc(r.label || "Unassigned")}${step === 2 ? `<br><small>${this._dimText(r.points)}</small>` : ""}</span></div>`;
    }
    if (step === 2 && this._sel && this._group.size < 2) {
      const r = d.regions.find((x) => x.id === this._sel);
      if (r) {
        const pts = r.points, n = pts.length;
        pts.forEach((p, i) => {
          const q = pts[(i + 1) % n], axis = wallAxis(pts, i);
          if (axis < 0) return;
          const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
          h += `<div class="handle grip ${axis === 1 ? "gh" : "gv"}" data-w="${i}" title="Drag to move this wall" style="left:${mx}%;top:${my}%"></div>`;
          {
            const dp = placeDoor(pts, p[0] + (q[0] - p[0]) * 0.62, p[1] + (q[1] - p[1]) * 0.62, d.aspect, 3 * this._upf());
            h += `<div class="handle dooradd" data-d="${i}" title="Add a door here" style="left:${dp.x}%;top:${dp.y}%"></div>`;
          }
          h += `<div class="handle plus" data-p="${i}" title="Add a corner here" style="left:${p[0] + (q[0] - p[0]) * 0.2}%;top:${p[1] + (q[1] - p[1]) * 0.2}%"></div>`;
        });
        pts.forEach((p, i) => { if (slidable(pts, i)) h += `<div class="handle slide" data-v="${i}" title="Drag along the wall (double-click to remove)" style="left:${p[0]}%;top:${p[1]}%"></div>`; });
      }
    }
    if (step >= 2) {
      h += `<svg class="outlines doorsvg" id="doorsvg" viewBox="0 0 ${(100 * d.aspect).toFixed(3)} 100" preserveAspectRatio="none">${this._overlayInner()}</svg>`;
      if (step === 2) h += this._fixtureHits() + this._doorHandles();
    }
    if (step >= 3) for (const dv of d.devices) {
      const s = this._hass.states[dv.entity_id];
      const mine = dv.region_id === this._sel;
      h += `<div class="dev ${s && isOn(s.state) ? "on" : ""} ${step === 3 && !mine ? "other" : ""} ${dv.entity_id === this._selDev ? "picked" : ""}" data-placed="${esc(dv.entity_id)}" style="left:${dv.x}%;top:${dv.y}%;--k:.8;z-index:4" title="${esc(this._name(dv.entity_id))}"><ha-state-icon></ha-state-icon></div>`;
    }
    h += this._popoverHtml() + this._wallMenuHtml();
    layer.innerHTML = h;
    layer.querySelectorAll("ha-state-icon").forEach((ic) => {
      const eid = ic.parentElement.dataset.placed;
      ic.hass = this._hass; ic.stateObj = this._hass.states[eid];
    });
    this._bindLayer();
    this._bindPopover();
    this._bindWallMenu();
  }

  _dimText(pts) { const f = roomFt(pts, this._draft.aspect, this._draft.plan_width_ft); return `${fmtFt(f.w)} × ${fmtFt(f.h)}`; }
  _upf() { return unitsPerFt(this._draft.aspect, this._draft.plan_width_ft); }
  _hud(p, text) {
    const layer = this.shadowRoot.getElementById("layer");
    let el = layer.querySelector("#dimhud");
    if (!el) { el = document.createElement("div"); el.id = "dimhud"; el.className = "dimhud"; layer.appendChild(el); }
    el.style.left = p.x + "%"; el.style.top = p.y + "%"; el.textContent = text;
  }
  _isSel(id) { return id === this._sel || this._group.has(id); }

  _fixtureHits() {
    const d = this._draft, upf = this._upf();
    let h = "";
    for (const r of d.regions) (r.fixtures || []).forEach((f, i) => {
      const b = fixtureBox(f, d.aspect, upf), on = this._selFx && this._selFx.rid === r.id && this._selFx.i === i;
      h += `<div class="fxhit ${on ? "picked" : ""}" data-fx="${i}" data-rid="${esc(r.id)}" title="${esc(FIXTURES[f.type]?.label || "")}: drag to move" style="left:${f.x}%;top:${f.y}%;width:${b.w}%;height:${b.h}%"></div>`;
    });
    return h;
  }

  _doorHandles() {
    let h = "";
    for (const r of this._draft.regions) (r.doors || []).forEach((dr, i) => {
      const sh = doorShapes(r.points, dr, this._draft.aspect);
      if (!sh) return;
      h += `<div class="handle doorh ${this._selDoor && this._selDoor.rid === r.id && this._selDoor.i === i ? "picked" : ""}" data-door="${i}" data-rid="${esc(r.id)}" title="Drag along the walls; tap for options" style="left:${sh.center[0] / this._draft.aspect}%;top:${sh.center[1]}%"></div>`;
    });
    return h;
  }
  // Refresh the door drawings and grips without rebuilding the whole layer (used while dragging).
  _syncDoors() {
    const layer = this.shadowRoot.getElementById("layer"), d = this._draft;
    const svg = layer.querySelector("#doorsvg");
    if (svg) svg.innerHTML = this._overlayInner();
    layer.querySelectorAll(".fxhit").forEach((el) => {
      const f = d.regions.find((x) => x.id === el.dataset.rid)?.fixtures?.[Number(el.dataset.fx)];
      if (f) { el.style.left = f.x + "%"; el.style.top = f.y + "%"; }
    });
    layer.querySelectorAll(".handle.doorh").forEach((el) => {
      const r = d.regions.find((x) => x.id === el.dataset.rid), dr = r?.doors[Number(el.dataset.door)];
      const sh = dr && doorShapes(r.points, dr, d.aspect);
      if (sh) { el.style.left = sh.center[0] / d.aspect + "%"; el.style.top = sh.center[1] + "%"; }
    });
  }

  // Clickable wall segments (right-click / long-press) plus a dashed hint where a wall is hidden.
  _wallLines(r) {
    const b = bbox(r.points), pts = r.points, hid = hiddenEdges(pts, r.hidden_walls || []);
    const rel = (p) => [(((p[0] - b.x) / (b.w || 1)) * 100).toFixed(3), (((p[1] - b.y) / (b.h || 1)) * 100).toFixed(3)];
    return pts.map((p, i) => {
      const [x1, y1] = rel(p), [x2, y2] = rel(pts[(i + 1) % pts.length]);
      return `${hid.has(i) ? `<line class="vis" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"></line>` : ""}<line class="hit" data-wall="${i}" data-rid="${esc(r.id)}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"></line>`;
    }).join("");
  }
  _wallMenuHtml() {
    const m = this._wallMenu;
    if (!m || this._step !== 2) return "";
    if (m.kind === "door") return `<div class="wallmenu" id="wallmenu" style="left:${m.x}%;top:${m.y}%"><button class="btn secondary" data-door-act="swing">Flip swing (in/out)</button><button class="btn secondary" data-door-act="hinge">Flip hinge side</button><button class="btn danger" data-door-act="remove">Remove door</button></div>`;
    const reg = this._draft.regions.find((x) => x.id === m.rid);
    if (!reg) return "";
    const hid = hiddenEdges(reg.points, reg.hidden_walls || []).has(m.edge);
    return `<div class="wallmenu" id="wallmenu" style="left:${m.x}%;top:${m.y}%"><button class="btn secondary" data-wall-act="${hid ? "show" : "hide"}">${hid ? "Show this wall" : "Remove this wall"}</button><div class="muted" style="max-width:200px">${hid ? "" : "Only the line goes away; the room's boundary stays."}</div></div>`;
  }
  _bindWallMenu() {
    const root = this.shadowRoot, menu = root.getElementById("wallmenu");
    if (!menu) return;
    menu.addEventListener("pointerdown", (e) => e.stopPropagation());
    menu.querySelectorAll("[data-door-act]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      const m = this._wallMenu, reg = this._draft.regions.find((x) => x.id === m.rid), dr = reg?.doors[m.i], act = b.dataset.doorAct;
      if (dr) {
        if (act === "swing") dr.swing = dr.swing === "out" ? "in" : "out";
        else if (act === "hinge") dr.hinge = dr.hinge ? 0 : 1;
        else reg.doors.splice(m.i, 1);
      }
      this._wallMenu = null; this._selDoor = null; this._decorateEditor();
    }));
    menu.querySelector("[data-wall-act]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const m = this._wallMenu, hide = e.currentTarget.dataset.wallAct === "hide";
      setWallHidden(this._draft.regions, m.rid, m.edge, hide);
      this._wallMenu = null; this._decorateEditor();
    });
  }
  _openWallMenu(ev, line) {
    const p = this._pct(ev);
    this._wallMenu = { rid: line.dataset.rid, edge: Number(line.dataset.wall), x: p.x, y: p.y };
    this._decorateEditor();
  }

  _boxStyle(r) {
    const b = bbox(r.points), c = centroid(r.points);
    return `left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%;--lx:${(((c[0] - b.x) / b.w) * 100).toFixed(2)}%;--ly:${(((c[1] - b.y) / b.h) * 100).toFixed(2)}%`;
  }
  _polyAttr(r) {
    const b = bbox(r.points);
    return r.points.map((p) => `${(((p[0] - b.x) / b.w) * 100).toFixed(3)},${(((p[1] - b.y) / b.h) * 100).toFixed(3)}`).join(" ");
  }
  // Refresh one room's on-screen shape while dragging (no full re-render).
  _syncPoly(reg) {
    const layer = this.shadowRoot.getElementById("layer");
    reg.rect = bbox(reg.points);
    const box = layer.querySelector(`.rect[data-rid="${reg.id}"]`);
    if (box) {
      box.setAttribute("style", this._boxStyle(reg)); box.querySelector("polygon").setAttribute("points", this._polyAttr(reg));
      const sm = box.querySelector(".lbl small"); if (sm) sm.textContent = this._dimText(reg.points);
    }
  }
  _pointsOk(reg, pts) {
    return isSimple(pts) && !anyOverlapPoly(pts, this._draft.regions, reg.id);
  }
  _keepDevicesInside(reg) {
    for (const v of this._draft.devices) {
      if (v.region_id !== reg.id || pointInPoly(v.x, v.y, reg.points)) continue;
      [v.x, v.y] = snapInside(v.x, v.y, reg.points);
    }
  }

  _pct(ev) {
    const rect = this.shadowRoot.getElementById("canvas").getBoundingClientRect();
    return { x: clamp(((ev.clientX - rect.left) / rect.width) * 100, 0, 100), y: clamp(((ev.clientY - rect.top) / rect.height) * 100, 0, 100) };
  }

  _bindEditor() {
    const root = this.shadowRoot, d = this._draft;
    const $ = (id) => root.getElementById(id);
    $("mapName")?.addEventListener("input", (e) => (d.name = e.target.value));
    $("sbTitle")?.addEventListener("input", (e) => (d.sidebar.title = e.target.value));
    $("sbIcon")?.addEventListener("input", (e) => (d.sidebar.icon = e.target.value));
    $("sbShow")?.addEventListener("change", (e) => (d.sidebar.show = e.target.checked));
    $("showRooms")?.addEventListener("change", (e) => (d.show_rooms = e.target.checked));
    for (const [id, key] of [["fxW", "w"], ["fxH", "h"]]) $(id)?.addEventListener("change", (e) => {
      const f = this._selFx && d.regions.find((x) => x.id === this._selFx.rid)?.fixtures?.[this._selFx.i], v = Number(e.target.value);
      if (f && v >= 0.5 && v <= 60) { f[key] = Math.round(v * 2) / 2; this._render(); }
    });
    $("planFt")?.addEventListener("change", (e) => { const v = Number(e.target.value); if (v >= 10 && v <= 2000) { d.plan_width_ft = v; this._render(); } });
    $("roomFt")?.addEventListener("change", (e) => {
      const v = Number(e.target.value), reg = d.regions.find((x) => x.id === this._sel);
      if (reg && v >= 3) { const w = bbox(reg.points).w; d.plan_width_ft = Math.min(2000, Math.max(10, (100 * v) / w)); this._render(); }
    });
    $("tune")?.addEventListener("input", (e) => { d.dark_tune = Number(e.target.value); this._retune(); });
    $("fileMain")?.addEventListener("change", (e) => this._upload(e.target.files[0], false));
    $("fileAlt")?.addEventListener("change", (e) => this._upload(e.target.files[0], true));
    const drop = $("drop");
    if (drop) {
      ["dragover", "dragenter"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }));
      drop.addEventListener("dragleave", () => drop.classList.remove("over"));
      drop.addEventListener("drop", (e) => { e.preventDefault(); this._upload(e.dataTransfer.files[0], false); });
    }
    root.querySelectorAll(".chip[data-eid]").forEach((chip) => chip.addEventListener("pointerdown", (ev) => this._dragChip(ev, chip)));
    this._onEditAct = async (act, data) => {
      const go = (n) => { if (this._canGo(n)) { this._step = n; this._pop = null; this._armedDev = null; this._enterStep(); } };
      switch (act) {
        case "next": go(this._step + 1); break;
        case "prev": go(this._step - 1); break;
        case "goto": go(Number(data.n)); break;
        case "prev-theme": this._prev = data.t; this._render(); break;
        case "imgtheme": d.image_theme = data.t; this._prev = data.t === "light" ? "dark" : "light"; this._render(); break;
        case "clearalt": d.alt_image = null; this._render(); break;
        case "armarea": this._armedArea = this._armedArea === data.id ? null : data.id; this._render(); break;
        case "disarm": this._armedArea = null; this._armedTpl = null; this._render(); break;
        case "selroom": this._sel = data.id; this._group = new Set(); this._selDev = null; this._armedDev = null; if (this._step === 3) await this._loadDevices(); this._render(); break;
        case "delroom": if (confirm("Delete this room from the map? Its placed devices come off the map too (they stay in the HA area).")) this._removeRegion(data.id); break;
        case "tpl": this._armedTpl = this._armedTpl === data.id ? null : data.id; this._render(); break;
        case "fxadd": {
          const reg = d.regions.find((x) => x.id === this._sel), def = FIXTURES[data.type];
          if (!reg) break;
          const c = centroid(reg.points), [x, y] = pointInPoly(c[0], c[1], reg.points) ? c : snapInside(c[0], c[1], reg.points);
          (reg.fixtures = reg.fixtures || []).push({ type: data.type, x, y, w: def.w, h: def.h, rot: 0 });
          this._selFx = { rid: reg.id, i: reg.fixtures.length - 1 }; this._render(); break;
        }
        case "fxrot": { const f = this._selFx && d.regions.find((x) => x.id === this._selFx.rid)?.fixtures?.[this._selFx.i]; if (f) { f.rot = ((f.rot || 0) + 90) % 360; this._render(); } break; }
        case "fxdel": { const rg = this._selFx && d.regions.find((x) => x.id === this._selFx.rid); if (rg) { rg.fixtures.splice(this._selFx.i, 1); this._selFx = null; this._render(); } break; }
        case "multi": this._multi = !this._multi; if (!this._multi && this._group.size < 2) this._group = new Set(); this._render(); break;
        case "rmdev": d.devices = d.devices.filter((v) => v.entity_id !== this._selDev); this._selDev = null; this._render(); break;
        case "newareatop": {
          const name = $("newAreaTop").value.trim();
          if (!name) return;
          const a = await this._createArea(name);
          if (a) { this._armedArea = a.area_id; this._render(); }
          break;
        }
        case "popnew": {
          const name = $("popNew").value.trim();
          if (!name) return;
          const a = await this._createArea(name);
          if (a) await this._assignArea(this._pop, a.area_id);
          break;
        }
        case "buildfp": await this._buildFromAreas($("bShape")?.value || "wide"); break;
        case "popdone": this._pop = null; this._render(); break;
        case "popdel": this._removeRegion(this._pop); break;
        case "autoplace": this._autoPlace([this._sel]); break;
        case "autoplaceall": this._autoPlace(d.regions.map((r) => r.id)); break;
      }
    };
  }

  // Make a blank canvas and lay every area that has devices out as a room.
  async _buildFromAreas(shape) {
    const [w, h] = shape === "square" ? [1200, 1200] : shape === "tall" ? [1000, 1600] : [1600, 1000];
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h);
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    await this._upload(new File([blob], "canvas.png", { type: "image/png" }), false);
    const d = this._draft;
    if (!d.image) return;
    d.image_theme = "light"; d.show_rooms = true; this._prev = "dark";
    await Promise.all(this._areas.map((a) => this._ensureDevices(a.area_id)));
    const withDev = this._areas.filter((a) => (this._areaDevices[a.area_id] || []).length);
    const rects = layoutRooms(withDev.map((a) => 1 + Math.sqrt(this._areaDevices[a.area_id].length)), d.aspect);
    d.regions = withDev.map((a, i) => ({ id: `r${i.toString(36)}${Date.now().toString(36)}`, area_id: a.area_id, label: a.name, rect: rects[i], points: rectPoints(rects[i]) }));
    d.devices = [];
    const left = this._areas.length - withDev.length;
    this._step = 2; this._sel = null;
    this._say(withDev.length ? `Laid out ${withDev.length} room${withDev.length === 1 ? "" : "s"}${left ? `; ${left} area${left === 1 ? " has" : "s have"} no devices (add them below if you like)` : ""}. Drag to move, use the bars to resize.` : "None of your areas have devices yet. Draw rooms yourself, or assign devices to areas first.");
    await this._enterStep();
  }

  async _enterStep() {
    if (this._step === 3) {
      await Promise.all(this._draft.regions.filter((r) => r.area_id).map((r) => this._ensureDevices(r.area_id)));
      if (!this._sel || !this._draft.regions.some((r) => r.id === this._sel)) this._sel = this._draft.regions[0]?.id || null;
    }
    this._render();
  }
  async _ensureDevices(areaId) {
    if (areaId && !this._areaDevices[areaId]) {
      this._areaDevices[areaId] = await this._hass.callWS({ type: "floormap/area_devices", area_id: areaId });
    }
  }
  async _loadDevices() { await this._ensureDevices(this._draft.regions.find((r) => r.id === this._sel)?.area_id); }

  async _createArea(name) {
    try {
      const a = await this._hass.callWS({ type: "floormap/create_area", name });
      this._areas.push(a);
      return a;
    } catch (e) { this._say(e.message || "Could not create area"); return null; }
  }

  _removeRegion(id) {
    const d = this._draft;
    d.devices = d.devices.filter((x) => x.region_id !== id);
    d.regions = d.regions.filter((r) => r.id !== id);
    if (this._sel === id) this._sel = null;
    if (this._pop === id) this._pop = null;
    this._render();
  }

  async _assignArea(regionId, areaId) {
    const r = this._draft.regions.find((x) => x.id === regionId);
    if (!r) return;
    if (areaId && this._draft.regions.some((x) => x.id !== r.id && x.area_id === areaId)) {
      this._say("That area is already on this map"); return;
    }
    if (r.area_id !== areaId) this._draft.devices = this._draft.devices.filter((x) => x.region_id !== r.id);
    r.area_id = areaId || null;
    r.label = areaId ? this._areaName(areaId) : "";
    this._pop = null;
    this._armedArea = null;
    await this._ensureDevices(areaId);
    this._render();
  }

  _autoPlace(regionIds) {
    const d = this._draft;
    for (const id of regionIds) {
      const reg = d.regions.find((r) => r.id === id);
      if (!reg?.area_id) continue;
      const placed = new Set(d.devices.map((x) => x.entity_id));
      const avail = (this._areaDevices[reg.area_id] || []).filter((x) => !placed.has(x.entity_id) && !/^(sensor|binary_sensor)\./.test(x.entity_id));
      const pts = gridPlacePoly(reg.points, avail.length, d.aspect);
      avail.forEach((dev, i) => d.devices.push({ entity_id: dev.entity_id, region_id: reg.id, x: pts[i].x, y: pts[i].y }));
    }
    this._render();
  }

  _retune() {
    const img = this.shadowRoot.querySelector("#canvas img");
    if (img && this._editorImage().filter) img.style.filter = darkFilter(this._draft.dark_tune);
  }

  async _upload(file, alt) {
    if (!file) return;
    try {
      const res = await this._hass.fetchWithAuth(UPLOAD, { method: "POST", headers: { "Content-Type": file.type }, body: file });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
      const { image } = await res.json();
      this._urls.set(image, URL.createObjectURL(file));
      if (alt) this._draft.alt_image = image;
      else {
        this._draft.image = image;
        const bmp = await createImageBitmap(file);
        this._draft.aspect = bmp.width / bmp.height;
        // Guess whether the plan is light or dark from its average brightness.
        this._draft.image_theme = (await this._isDark(bmp)) ? "dark" : "light";
        this._prev = this._draft.image_theme === "light" ? "dark" : "light";
      }
      this._render();
    } catch (e) { this._say(`Upload failed: ${e.message}`); }
  }

  async _isDark(bmp) {
    try {
      const c = document.createElement("canvas"); c.width = 32; c.height = 32;
      const ctx = c.getContext("2d"); ctx.drawImage(bmp, 0, 0, 32, 32);
      const px = ctx.getImageData(0, 0, 32, 32).data;
      let sum = 0; for (let i = 0; i < px.length; i += 4) sum += (px[i] + px[i + 1] + px[i + 2]) / 3;
      return sum / (px.length / 4) < 110;
    } catch { return false; }
  }

  _bindPopover() {
    const root = this.shadowRoot, pop = root.getElementById("pop");
    if (!pop) return;
    pop.addEventListener("pointerdown", (e) => e.stopPropagation());
    root.getElementById("popArea")?.addEventListener("change", (e) => this._assignArea(this._pop, e.target.value));
    pop.querySelectorAll("[data-act]").forEach((el) => el.addEventListener("click", (e) => { e.stopPropagation(); this._onAct(el.dataset.act, el.dataset); }));
    root.getElementById("popArea")?.focus();
  }

  _bindLayer() {
    const canvas = this.shadowRoot.getElementById("canvas");
    const layer = this.shadowRoot.getElementById("layer");
    const step = this._step;
    if (!canvas || !this._draft.image || step < 2 || step > 3) return;
    const d = this._draft;
    layer.querySelectorAll("[data-placed]").forEach((el) => el.addEventListener("pointerdown", (ev) => {
      if (step !== 3 || ev.button) return;
      const dv = d.devices.find((v) => v.entity_id === el.dataset.placed);
      const region = d.regions.find((r) => r.id === dv.region_id);
      if (region.id !== this._sel) return; // only the selected room's devices can be moved
      ev.stopPropagation(); ev.preventDefault();
      const x0 = dv.x, y0 = dv.y;
      this._track(ev, (p) => {
        [dv.x, dv.y] = snapInside(p.x, p.y, region.points); // a device can never leave its own room
        el.style.left = dv.x + "%"; el.style.top = dv.y + "%";
      }, () => {
        if (Math.hypot(dv.x - x0, dv.y - y0) < 0.3) { dv.x = x0; dv.y = y0; this._selDev = this._selDev === dv.entity_id ? null : dv.entity_id; }
        this._render();
      });
    }));
    if (step === 3) {
      layer.querySelectorAll(".rect").forEach((box) => box.addEventListener("pointerdown", (ev) => {
        if (ev.target.closest("[data-placed]")) return;
        ev.stopPropagation();
        const reg = d.regions.find((r) => r.id === box.dataset.rid);
        if (this._armedDev && reg.id === this._sel) {
          const p = this._pct(ev);
          d.devices.push({ entity_id: this._armedDev, region_id: reg.id, x: p.x, y: p.y });
          this._armedDev = null; this._render(); return;
        }
        this._sel = reg.id; this._armedDev = null; this._selDev = null; this._group = new Set();
        this._loadDevices().then(() => this._render());
      }));
      return;
    }
    const apply = (reg, pts) => {
      if (!this._pointsOk(reg, pts)) { layer.querySelector(`.rect[data-rid="${reg.id}"]`)?.classList.add("bad"); return false; }
      reg.points = pts; reg.rect = bbox(pts); this._decorateEditor(); return true;
    };
    const cur = () => d.regions.find((r) => r.id === this._sel);
    // Add a corner: one wall becomes two walls on the same line.
    layer.querySelectorAll(".handle[data-p]").forEach((hd) => hd.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation(); ev.preventDefault();
      const reg = cur(); reg.points = splitWall(reg.points, Number(hd.dataset.p), 0.2); this._render();
    }));
    // Move a wall sideways; if it shares a line with a neighbour it breaks off with a new perpendicular wall.
    layer.querySelectorAll(".handle[data-w]").forEach((hd) => hd.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation(); ev.preventDefault();
      const reg = cur(), i = Number(hd.dataset.w), orig = reg.points.map((q) => [q[0], q[1]]);
      const k = wallAxis(orig, i), start = this._pct(ev);
      const touched = [orig[i], orig[(i + 1) % orig.length]];
      layer.classList.add("dragging");
      let lastD = 0;
      this._track(ev, (p) => {
        const raw = p[k === 1 ? "y" : "x"] - start[k === 1 ? "y" : "x"];
        const dd = snapWallMove(orig, i, raw, k, d.aspect, d.plan_width_ft); // smooth pointer, half-foot steps
        const moved = moveWall(orig, i, dd);
        this._hud(p, this._dimText(moved));
        const box = layer.querySelector(`.rect[data-rid="${reg.id}"]`);
        if (!this._pointsOk(reg, moved)) { box?.classList.add("bad"); return; }
        box?.classList.remove("bad");
        lastD = dd; reg.points = moved; this._syncPoly(reg);
      }, () => {
        if (Math.abs(lastD) < 0.3) reg.points = orig;                    // just a tap: leave the room alone
        else {
          const shifted = touched.map((q) => { const c = [q[0], q[1]]; c[k] += lastD; return c; });
          const merged = mergeStraight(tidyWalls(reg.points), [...touched, ...shifted]);
          if (this._pointsOk(reg, merged)) reg.points = merged;
        }
        reg.rect = bbox(reg.points); this._keepDevicesInside(reg); this._render();
      });
    }));
    // Slide a straight-through corner along its wall; double-click removes it.
    this._lastTap = this._lastTap || { t: 0, i: -1 };
    layer.querySelectorAll(".handle[data-v]").forEach((hd) => hd.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation(); ev.preventDefault();
      const reg = cur(), idx = Number(hd.dataset.v), now = Date.now();
      if (now - this._lastTap.t < 400 && this._lastTap.i === idx) {
        this._lastTap = { t: 0, i: -1 };
        reg.points = reg.points.filter((_, q) => q !== idx); reg.rect = bbox(reg.points); this._render(); return;
      }
      this._lastTap = { t: now, i: idx };
      const horizontal = reg.points[idx][1] === reg.points[(idx + 1) % reg.points.length][1];
      this._track(ev, (p) => {
        const next = slideCorner(reg.points, idx, horizontal ? p.x : p.y);
        if (this._pointsOk(reg, next)) { reg.points = next; this._syncPoly(reg); }
      }, () => this._render());
    }));
    layer.querySelectorAll(".rect").forEach((box) => box.addEventListener("pointerdown", (ev) => {
      if (ev.target.closest(".handle") || ev.target.closest("#wallmenu")) return;
      if (ev.button) return; // right-click is for the wall menu
      ev.stopPropagation();
      const hadMenu = !!this._wallMenu; this._wallMenu = null;
      const reg = d.regions.find((r) => r.id === box.dataset.rid);
      const wall = ev.target.closest?.("line.hit");
      if (wall && ev.pointerType === "touch") { // long-press a wall on a touch screen
        const lp = setTimeout(() => this._openWallMenu(ev, wall), 550);
        const stop = () => { clearTimeout(lp); window.removeEventListener("pointerup", stop); window.removeEventListener("pointermove", mv); };
        const x0 = ev.clientX, y0 = ev.clientY, mv = (e) => { if (Math.hypot(e.clientX - x0, e.clientY - y0) > 8) stop(); };
        window.addEventListener("pointerup", stop); window.addEventListener("pointermove", mv);
      }
      if (ev.shiftKey || ev.ctrlKey || ev.metaKey || this._multi) {
        ev.preventDefault();
        const g = new Set(this._group); if (this._sel) g.add(this._sel);
        if (g.has(reg.id)) g.delete(reg.id); else g.add(reg.id);
        this._group = g;
        if (!g.has(this._sel)) this._sel = [...g][0] || null;
        this._pop = null; this._render(); return;
      }
      const inGroup = this._group.size > 1 && this._group.has(reg.id);
      if (!inGroup && this._sel !== reg.id) { this._group = new Set(); this._sel = reg.id; this._pop = reg.area_id ? null : reg.id; this._decorateEditor(); }  // select, and let the same gesture drag it
      else if (hadMenu) this._decorateEditor();
      ev.preventDefault();
      const movers = inGroup ? d.regions.filter((r) => this._group.has(r.id)) : [reg];
      const ids = new Set(movers.map((m) => m.id));
      const origPts = movers.map((m) => m.points.map((q) => [q[0], q[1]]));
      const origWalls = movers.map((m) => (m.hidden_walls || []).map((sg) => sg.map((q) => [q[0], q[1]])));
      const origDoors = movers.map((m) => (m.doors || []).map((x) => ({ ...x })));
      const origFx = movers.map((m) => (m.fixtures || []).map((x) => ({ ...x })));
      const origDev = d.devices.filter((v) => ids.has(v.region_id)).map((v) => [v, v.x, v.y]);
      const others = d.regions.filter((r) => !ids.has(r.id));
      const obstacles = others.map((r) => regionPoints(r));
      const gb = bbox(origPts.flat()), start = this._pct(ev);
      let off = [0, 0];
      const apply = (ox, oy) => {
        movers.forEach((m, i) => {
          m.points = origPts[i].map((q) => [q[0] + ox, q[1] + oy]);
          m.hidden_walls = translateWalls(origWalls[i], ox, oy);
          m.doors = translateDoors(origDoors[i], ox, oy);
          m.fixtures = translateDoors(origFx[i], ox, oy);
          this._syncPoly(m);
        });
        origDev.forEach(([v, x, y]) => { v.x = x + ox; v.y = y + oy; });
      };
      this._track(ev, (p) => {
        const ox = clamp(p.x - start.x, -gb.x, 100 - gb.x - gb.w), oy = clamp(p.y - start.y, -gb.y, 100 - gb.y - gb.h);
        off = [ox, oy]; apply(ox, oy);
        // Overlapping while dragging is allowed; the red tint says it will snap to the nearest free spot on drop.
        const hit = movers.some((m) => anyOverlapPoly(m.points, others, null));
        movers.forEach((m) => layer.querySelector(`.rect[data-rid="${m.id}"]`)?.classList.toggle("bad", hit));
      }, () => {
        if (Math.hypot(off[0], off[1]) > 0) {
          const snap = snapOpen(origPts, obstacles, off[0], off[1], d.aspect);
          if (snap) apply(snap.dx, snap.dy);
          else { apply(0, 0); this._say("There's no free space for that"); }
        }
        movers.forEach((m) => { m.rect = bbox(m.points); });
        this._render();
      });
    }));
    // Fixtures: drag inside their room; tap to select (rotate / resize / delete in the sidebar).
    layer.querySelectorAll(".fxhit").forEach((el) => el.addEventListener("pointerdown", (ev) => {
      if (ev.button) return;
      ev.stopPropagation(); ev.preventDefault();
      const reg = d.regions.find((x) => x.id === el.dataset.rid), i = Number(el.dataset.fx), f = reg.fixtures[i];
      this._wallMenu = null; this._sel = reg.id; this._selFx = { rid: reg.id, i }; this._group = new Set();
      const ox = f.x, oy = f.y, start = this._pct(ev); let moved = false;
      this._track(ev, (p) => {
        const nx = ox + p.x - start.x, ny = oy + p.y - start.y;
        if (Math.hypot((nx - ox) * d.aspect, ny - oy) > 0.6) moved = true;
        if (!moved) return;
        [f.x, f.y] = pointInPoly(nx, ny, reg.points) ? [nx, ny] : snapInside(nx, ny, reg.points);
        this._syncDoors();
      }, () => this._render());
    }));
    // Add a door: tap the door handle on a wall (like adding a corner).
    layer.querySelectorAll(".handle.dooradd").forEach((hd) => hd.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation(); ev.preventDefault();
      const reg = cur(), i = Number(hd.dataset.d), p = reg.points[i], q = reg.points[(i + 1) % reg.points.length];
      const pl = placeDoor(reg.points, p[0] + (q[0] - p[0]) * 0.62, p[1] + (q[1] - p[1]) * 0.62, d.aspect, 3 * this._upf());
      reg.doors = [...(reg.doors || []), { x: pl.x, y: pl.y, w: pl.w, swing: "in", hinge: 0 }];
      this._selDoor = { rid: reg.id, i: reg.doors.length - 1 }; this._render();
    }));
    // Drag a door along any wall of its room; a plain tap opens its options.
    layer.querySelectorAll(".handle.doorh").forEach((hd) => hd.addEventListener("pointerdown", (ev) => {
      if (ev.button) return;
      ev.stopPropagation(); ev.preventDefault();
      this._wallMenu = null;
      const reg = d.regions.find((x) => x.id === hd.dataset.rid), i = Number(hd.dataset.door), dr = reg.doors[i];
      const ox = dr.x, oy = dr.y; let moved = false;
      this._track(ev, (p) => {
        const pl = placeDoor(reg.points, p.x, p.y, d.aspect, dr.w);
        if (Math.hypot((p.x - ox) * d.aspect, p.y - oy) > 1) moved = true;
        if (moved) { dr.x = pl.x; dr.y = pl.y; dr.w = pl.w; this._syncDoors(); }
      }, (p) => {
        if (!moved) { this._selDoor = { rid: reg.id, i }; this._wallMenu = { kind: "door", rid: reg.id, i, x: p.x, y: p.y }; }
        this._decorateEditor();
      });
    }));
    layer.querySelectorAll("line.hit").forEach((ln) => ln.addEventListener("contextmenu", (ev) => { ev.preventDefault(); ev.stopPropagation(); this._openWallMenu(ev, ln); }));
    // Draw a new room on empty space (mouse drag, or touch tap / drag).
    canvas.onpointerdown = (ev) => {
      if (ev.target.closest(".rect") || ev.target.closest("#pop") || ev.target.closest("#wallmenu")) return;
      if (this._wallMenu) { this._wallMenu = null; this._decorateEditor(); }
      ev.preventDefault();
      const p0 = this._pct(ev), touch = ev.pointerType === "touch";
      const ghost = document.createElement("div");
      ghost.className = "rect ghostbox"; layer.appendChild(ghost);
      let cur = null;
      this._track(ev, (p) => {
        cur = snapDragRect(p0, p, d.aspect, d.plan_width_ft);
        this._hud(p, this._dimText(rectPoints(cur)));
        ghost.classList.toggle("bad", anyOverlap(cur, d.regions));
        this._placeBox(ghost, cur);
      }, async () => {
        ghost.remove();
        let rect = cur && cur.w >= 2 && cur.h >= 2 ? cur : null;
        if (!rect && this._armedTpl) {
          const tp = TEMPLATES.find((t) => t.id === this._armedTpl), u = this._upf();
          const bw = (tp.w * u) / d.aspect, bh = tp.h * u;
          if (bw > 100 || bh > 100) { this._say("That room is bigger than the plan. Raise the plan's width in Scale."); this._render(); return; }
          const r0 = clampRect({ x: p0.x - bw / 2, y: p0.y - bh / 2, w: bw, h: bh });
          const sn = snapOpen([rectPoints(r0)], d.regions.map((x) => regionPoints(x)), 0, 0, d.aspect);
          if (!sn) { this._say("No free space for that room here"); this._render(); return; }
          const inst = instantiateTemplate(tp, r0.x + sn.dx, r0.y + sn.dy, d.aspect, d.plan_width_ft);
          const id = `r${Date.now().toString(36)}`;
          d.regions.push({ id, area_id: null, label: "", rect: inst.rect, points: inst.points, hidden_walls: [], doors: inst.doors, fixtures: inst.fixtures });
          this._sel = id; this._armedTpl = null; this._selFx = null;
          if (this._armedArea) await this._assignArea(id, this._armedArea); else { this._pop = id; this._render(); }
          return;
        }
        if (!rect && !touch && this._sel) { this._sel = null; this._group = new Set(); this._pop = null; this._selDev = null; this._render(); return; }
        if (!rect) { // a plain click/tap drops a 10 x 10 ft room, moved to the nearest free spot
          rect = squareFt(p0.x, p0.y, d.aspect, d.plan_width_ft);
          const sn = snapOpen([rectPoints(rect)], d.regions.map((x) => regionPoints(x)), 0, 0, d.aspect);
          if (!sn) { this._say("No free space for a room here"); this._render(); return; }
          rect = { ...rect, x: rect.x + sn.dx, y: rect.y + sn.dy };
        }
        if (!rect) { this._sel = null; this._group = new Set(); this._pop = null; this._selDev = null; this._render(); return; }
        if (anyOverlap(rect, d.regions)) { this._say("Rooms can't overlap"); this._render(); return; }
        const id = `r${Date.now().toString(36)}`;
        d.regions.push({ id, area_id: null, label: "", rect, points: rectPoints(rect) });
        this._sel = id;
        if (this._armedArea) await this._assignArea(id, this._armedArea);
        else { this._pop = id; this._render(); }
      });
    };
  }

  _placeBox(box, r) {
    box.style.left = r.x + "%"; box.style.top = r.y + "%"; box.style.width = r.w + "%"; box.style.height = r.h + "%";
  }
  _clampDevices(reg) {
    this._draft.devices.filter((v) => v.region_id === reg.id).forEach((v) => {
      if (!pointInPoly(v.x, v.y, reg.points)) [v.x, v.y] = snapInside(v.x, v.y, reg.points);
    });
  }

  // Track a pointer drag with window listeners.
  _track(ev, onMove, onEnd) {
    const move = (e) => onMove(this._pct(e));
    const up = (e) => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      onEnd(this._pct(e));
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  }

  // Drag a device chip onto the plan; a plain tap arms it for tap-to-place instead.
  _dragChip(ev, chip) {
    ev.preventDefault();
    const sx = ev.clientX, sy = ev.clientY;
    let moved = false;
    const ghost = document.createElement("div");
    ghost.className = "ghost"; ghost.textContent = chip.textContent; ghost.style.display = "none";
    this.shadowRoot.appendChild(ghost);
    const place = (e) => { ghost.style.left = e.clientX + "px"; ghost.style.top = e.clientY + "px"; };
    const move = (e) => {
      if (!moved && Math.hypot(e.clientX - sx, e.clientY - sy) > 6) { moved = true; ghost.style.display = ""; }
      place(e);
    };
    const up = (e) => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      ghost.remove();
      if (!moved) { this._armedDev = this._armedDev === chip.dataset.eid ? null : chip.dataset.eid; this._render(); return; }
      const cv = this.shadowRoot.getElementById("canvas").getBoundingClientRect();
      if (e.clientX < cv.left || e.clientX > cv.right || e.clientY < cv.top || e.clientY > cv.bottom) return;
      const p = this._pct(e), reg = this._draft.regions.find((r) => r.id === this._sel);
      if (!reg || !pointInPoly(p.x, p.y, reg.points)) { this._say("Drop the device inside its room"); return; }
      this._draft.devices.push({ entity_id: chip.dataset.eid, region_id: reg.id, x: p.x, y: p.y });
      this._armedDev = null;
      this._render();
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  }

  async _save() {
    const d = this._draft;
    if (!d.name.trim()) { this._say("Give the map a name"); return; }
    if (!d.image) { this._say("Upload a floor plan image"); return; }
    const payload = {
      ...(d.id ? { id: d.id } : {}),
      name: d.name.trim(), image: d.image, image_theme: d.image_theme, alt_image: d.alt_image, dark_tune: d.dark_tune, show_rooms: !!d.show_rooms, plan_width_ft: d.plan_width_ft || 80, aspect: d.aspect,
      sidebar: { show: d.sidebar.show, title: d.sidebar.title || d.name.trim(), icon: d.sidebar.icon || "mdi:floor-plan" },
      regions: d.regions.map((r) => ({ id: r.id, area_id: r.area_id, label: r.label || "", rect: bbox(r.points), points: r.points, hidden_walls: pruneWalls(r.points, r.hidden_walls || []), fixtures: (r.fixtures || []).map((x) => ({ type: x.type, x: x.x, y: x.y, w: x.w, h: x.h, rot: x.rot || 0 })), doors: (r.doors || []).filter((x) => doorShapes(r.points, x, d.aspect)).map((x) => ({ x: x.x, y: x.y, w: x.w, swing: x.swing, hinge: x.hinge })) })),
      devices: d.devices,
    };
    try {
      const saved = await this._hass.callWS({ type: "floormap/save_map", map: payload });
      this._map = saved; this._draft = null; this._zoom = null; this._mode = "view";
      this._render();
    } catch (e) { this._say(e.message || "Save failed"); }
  }
}

customElements.define("floormap-panel", FloormapPanel);
