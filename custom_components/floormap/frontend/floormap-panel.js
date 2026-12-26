import {
  actionFor, anyOverlap, clamp, clampRect, darkFilter, defaultSquare, domainOf,
  isOn, pointInRect, rectFromPoints, resizeCorner, toggleService, zoomTransform,
} from "./geometry.js";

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
.stage{position:relative;width:100%;overflow:hidden;background:var(--card-background-color);border-radius:12px;touch-action:manipulation;user-select:none;-webkit-user-select:none}
.plane{position:absolute;left:0;top:0;width:100%;height:100%;transform-origin:0 0;transition:transform .45s ease}
.plane img{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;-webkit-user-drag:none}
.region{position:absolute;border:2px solid transparent;border-radius:4px;cursor:pointer;transition:background .2s,border-color .2s}
.region:hover{background:rgba(3,169,244,.15);border-color:var(--primary-color)}
.region.lit{background:rgba(255,193,7,.18)}
.region.active{pointer-events:none;border-color:transparent;background:transparent}
.region .lbl{position:absolute;left:4px;top:2px;font-size:11px;font-weight:600;background:var(--card-background-color);color:var(--primary-text-color);padding:1px 6px;border-radius:8px;opacity:.85;pointer-events:none;white-space:nowrap}
.dev{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--card-background-color);color:var(--state-icon-color,var(--secondary-text-color));box-shadow:0 1px 4px rgba(0,0,0,.4);cursor:pointer;touch-action:manipulation;transform:scale(var(--k,1));transition:transform .45s ease;--mdc-icon-size:22px}
.dev.on{color:var(--state-light-on-color,var(--amber-color,#ffc107))}
.dev.off{opacity:.9}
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
.rect{position:absolute;border:2px solid var(--primary-color);background:rgba(3,169,244,.18);border-radius:3px}
.rect.sel{border-color:var(--accent-color,#ff9800);background:rgba(255,152,0,.2)}
.rect.bad{border-color:var(--error-color,#db4437);background:rgba(219,68,55,.25)}
.rect .lbl{position:absolute;left:2px;top:0;font-size:11px;font-weight:600;background:var(--card-background-color);padding:0 4px;border-radius:6px;pointer-events:none;white-space:nowrap}
.handle{position:absolute;width:44px;height:44px;margin:-22px 0 0 -22px;touch-action:none;display:flex;align-items:center;justify-content:center;z-index:3}
.handle::after{content:"";width:14px;height:14px;border-radius:50%;background:var(--accent-color,#ff9800);border:2px solid #fff;box-shadow:0 0 3px rgba(0,0,0,.5)}
.tray{display:flex;flex-wrap:wrap;gap:6px}
.chip{padding:6px 10px;border-radius:16px;background:var(--secondary-background-color);font-size:13px;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}
.ghost{position:fixed;z-index:100;pointer-events:none;transform:translate(-50%,-50%);padding:6px 10px;border-radius:16px;background:var(--primary-color);color:#fff;font-size:13px}
.toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:var(--error-color,#db4437);color:#fff;padding:10px 16px;border-radius:8px;z-index:200}
.x{position:absolute;top:-8px;right:-8px;width:18px;height:18px;border-radius:50%;background:var(--error-color,#db4437);color:#fff;font-size:12px;line-height:18px;text-align:center;cursor:pointer}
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
        `<div class="card"><h3>No maps yet</h3><div class="muted">Create your first map: upload a floor plan, draw your rooms, and place your devices.</div></div>`}</div>`);
  }

  // ---------- viewer ----------
  async _viewHtml() {
    const m = this._map;
    const useDarkImg = this._dark && m.dark_image;
    const url = await this._imageUrl(useDarkImg ? m.dark_image : m.image);
    const filter = this._dark && !m.dark_image ? `filter:${darkFilter(m.dark_tune)};` : "";
    const regions = m.regions.map((r) => `
      <div class="region" data-region="${esc(r.id)}" style="left:${r.rect.x}%;top:${r.rect.y}%;width:${r.rect.w}%;height:${r.rect.h}%">
        <span class="lbl">${esc(r.label)}</span></div>`).join("");
    const devs = m.devices.map((d) => `
      <div class="dev passive" data-eid="${esc(d.entity_id)}" data-region="${esc(d.region_id)}" style="left:${d.x}%;top:${d.y}%" title="${esc(this._name(d.entity_id))}">
        <ha-state-icon></ha-state-icon><span class="nm" hidden>${esc(this._name(d.entity_id))}</span></div>`).join("");
    const actions = this._admin
      ? `<button class="btn secondary" data-act="edit" data-id="${esc(m.id)}">Edit</button>` : "";
    const back = this._mapId ? "" : `<button class="btn secondary" data-act="manager">All maps</button>`;
    return this._frame(m.name, back + actions, `<div class="page">
      <div class="stage" style="aspect-ratio:${m.aspect}">
        <div class="plane"><img alt="Floor plan" src="${url}" style="${filter}">${regions}${devs}</div>
        ${this._zoom ? `<button class="btn back" data-act="zoomout">← Whole map</button>` : ""}
      </div></div>
      ${this._dialogHtml()}`);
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
    if (region) ({ s, tx, ty } = zoomTransform(region.rect, W, H));
    plane.style.transform = `translate(${tx}px,${ty}px) scale(${s})`;
    plane.querySelectorAll(".region").forEach((el) => el.classList.toggle("active", el.dataset.region === this._zoom));
    plane.querySelectorAll(".dev").forEach((el) => {
      const mine = region && el.dataset.region === this._zoom;
      el.classList.toggle("passive", !mine);
      el.style.display = !region || mine ? "" : "none";
      el.style.setProperty("--k", region ? String(1 / s) : "0.6");
      el.querySelector(".nm").hidden = !mine;
    });
    plane.querySelectorAll(".region .lbl").forEach((el) => {
      el.style.transform = region ? `scale(${1 / s})` : "";
      el.style.transformOrigin = "0 0";
    });
    if (!animate) requestAnimationFrame(() => (plane.style.transition = ""));
    this._refreshStates();
  }

  _refreshStates() {
    if (!this._hass || !this._map) return;
    const root = this.shadowRoot;
    const litRegions = new Set();
    root.querySelectorAll(".dev").forEach((el) => {
      const s = this._stateOf(el.dataset.eid);
      const icon = el.querySelector("ha-state-icon");
      if (icon) { icon.hass = this._hass; icon.stateObj = s; }
      const on = s && isOn(s.state);
      el.classList.toggle("on", !!on);
      el.classList.toggle("off", !on);
      el.classList.toggle("unavailable", !s || s.state === "unavailable");
      if (on && ["light", "switch", "fan"].includes(domainOf(el.dataset.eid))) litRegions.add(el.dataset.region);
    });
    root.querySelectorAll(".region").forEach((el) => el.classList.toggle("lit", litRegions.has(el.dataset.region)));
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

  // ---------- editor ----------
  async _startEdit(map) {
    this._areas = await this._hass.callWS({ type: "floormap/list_areas" });
    this._areaDevices = {};
    this._draft = map || {
      name: "", image: null, dark_image: null, dark_tune: 50, aspect: 1,
      sidebar: { show: true, title: "", icon: "mdi:floor-plan" }, regions: [], devices: [],
    };
    this._isNew = !map;
    this._sel = null;
    this._mode = "edit";
    this._render();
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

  async _editHtml() {
    const d = this._draft;
    const url = await this._imageUrl(d.image);
    const filter = "";
    const sel = d.regions.find((r) => r.id === this._sel);
    const used = new Set(d.regions.filter((r) => r.id !== this._sel).map((r) => r.area_id).filter(Boolean));
    const areaOpts = this._areas.filter((a) => !used.has(a.area_id))
      .map((a) => `<option value="${esc(a.area_id)}" ${sel?.area_id === a.area_id ? "selected" : ""}>${esc(a.name)}</option>`).join("");
    let regionPanel = `<div class="card"><div class="muted">${d.image ? "Click and drag (or touch and drag) on the plan to draw a room. Tap a room to select it." : "Upload a floor plan image to begin."}</div></div>`;
    if (sel) {
      const placed = new Set(d.devices.map((x) => x.entity_id));
      const avail = (this._areaDevices[sel.area_id] || []).filter((x) => !placed.has(x.entity_id));
      regionPanel = `<div class="card">
        <strong>Room</strong>
        <label>Home Assistant area
          <select id="areaSel"><option value="">— choose an area —</option>${areaOpts}</select></label>
        <div class="row"><input type="text" id="newArea" placeholder="New area name"><button class="btn secondary" data-act="addarea">Add area</button></div>
        <label>Label<input type="text" id="regLabel" value="${esc(sel.label)}"></label>
        <div class="row"><button class="btn danger" data-act="delregion">Delete room</button></div></div>
        <div class="card"><strong>Devices in this room</strong>
          ${sel.area_id ? (avail.length ? `<div class="muted">Drag onto the plan inside the room:</div><div class="tray">${avail.map((x) => `<span class="chip" data-eid="${esc(x.entity_id)}">${esc(x.name)}</span>`).join("")}</div>` : `<div class="muted">All devices of this area are placed (or it has none).</div>`) : `<div class="muted">Choose an area to see its devices.</div>`}
        </div>`;
    }
    const actions = `<button class="btn secondary" data-act="cancel">Cancel</button>
      <button class="btn" data-act="save">Save</button>`;
    return this._frame(this._isNew ? "New floor map" : "Edit floor map", actions, `<div class="page"><div class="editor">
      <div><div class="stage canvas" id="canvas" style="aspect-ratio:${d.aspect}">
        ${url ? `<img alt="Floor plan" src="${url}" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;${filter}">` : ""}
        <div id="layer"></div></div></div>
      <div class="side">
        <div class="card">
          <label>Name<input type="text" id="mapName" value="${esc(d.name)}"></label>
          <div class="row"><label style="flex:1">Floor plan image<input type="file" id="fileLight" accept="image/png,image/jpeg,image/webp,image/gif"></label></div>
          <div class="row"><label style="flex:1">Custom dark image (optional)<input type="file" id="fileDark" accept="image/png,image/jpeg,image/webp,image/gif"></label></div>
          ${d.dark_image ? `<button class="btn secondary" data-act="cleardark">Use generated dark mode</button>` : `<label>Generated dark tuning<input type="range" id="tune" min="0" max="100" value="${d.dark_tune}"></label>`}
          <label class="row" style="flex-direction:row"><input type="checkbox" id="sbShow" ${d.sidebar.show ? "checked" : ""}> Show in sidebar</label>
          <label>Sidebar title<input type="text" id="sbTitle" value="${esc(d.sidebar.title)}" placeholder="${esc(d.name)}"></label>
        </div>${regionPanel}</div></div></div>`);
  }

  _decorateEditor() {
    const layer = this.shadowRoot.getElementById("layer");
    if (!layer) return;
    const d = this._draft;
    let h = "";
    for (const r of d.regions) {
      const s = r.id === this._sel;
      h += `<div class="rect ${s ? "sel" : ""}" data-rid="${esc(r.id)}" style="left:${r.rect.x}%;top:${r.rect.y}%;width:${r.rect.w}%;height:${r.rect.h}%"><span class="lbl">${esc(r.label || "Unassigned")}</span>`;
      if (s) for (const c of ["nw", "ne", "sw", "se"]) {
        h += `<div class="handle" data-corner="${c}" style="left:${c.includes("w") ? 0 : 100}%;top:${c.includes("n") ? 0 : 100}%"></div>`;
      }
      h += `</div>`;
    }
    for (const dv of d.devices) {
      const s = this._hass.states[dv.entity_id];
      const mine = dv.region_id === this._sel;
      h += `<div class="dev ${s && isOn(s.state) ? "on" : ""}" data-placed="${esc(dv.entity_id)}" style="left:${dv.x}%;top:${dv.y}%;--k:.8;z-index:4" title="${esc(this._name(dv.entity_id))}"><ha-state-icon></ha-state-icon>${mine ? `<span class="x" data-rm="${esc(dv.entity_id)}">×</span>` : ""}</div>`;
    }
    layer.innerHTML = h;
    layer.querySelectorAll("ha-state-icon").forEach((ic) => {
      const eid = ic.parentElement.dataset.placed;
      ic.hass = this._hass; ic.stateObj = this._hass.states[eid];
    });
    this._bindLayer();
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
    $("sbShow")?.addEventListener("change", (e) => (d.sidebar.show = e.target.checked));
    $("tune")?.addEventListener("input", (e) => (d.dark_tune = Number(e.target.value)));
    $("regLabel")?.addEventListener("input", (e) => { const r = this._selRegion(); if (r) { r.label = e.target.value; r._custom = true; } });
    $("areaSel")?.addEventListener("change", (e) => this._assignArea(e.target.value));
    $("fileLight")?.addEventListener("change", (e) => this._upload(e.target.files[0], false));
    $("fileDark")?.addEventListener("change", (e) => this._upload(e.target.files[0], true));
    root.querySelectorAll(".chip").forEach((chip) => chip.addEventListener("pointerdown", (ev) => this._dragChip(ev, chip)));
    this._onEditAct = async (act) => {
      if (act === "delregion") {
        d.devices = d.devices.filter((x) => x.region_id !== this._sel);
        d.regions = d.regions.filter((r) => r.id !== this._sel);
        this._sel = null; this._render();
      } else if (act === "cleardark") { d.dark_image = null; this._render(); }
      else if (act === "addarea") {
        const name = $("newArea").value.trim();
        if (!name) return;
        try {
          const a = await this._hass.callWS({ type: "floormap/create_area", name });
          this._areas.push(a);
          await this._assignArea(a.area_id);
        } catch (e) { this._say(e.message || "Could not create area"); }
      }
    };
  }

  _selRegion() { return this._draft.regions.find((r) => r.id === this._sel); }

  async _assignArea(areaId) {
    const r = this._selRegion();
    if (!r) return;
    if (areaId && this._draft.regions.some((x) => x.id !== r.id && x.area_id === areaId)) {
      this._say("That area is already on this map"); return;
    }
    if (r.area_id !== areaId) this._draft.devices = this._draft.devices.filter((x) => x.region_id !== r.id);
    r.area_id = areaId || null;
    const a = this._areas.find((x) => x.area_id === areaId);
    if (a && (!r.label || !r._custom)) r.label = a.name;
    if (areaId && !this._areaDevices[areaId]) {
      this._areaDevices[areaId] = await this._hass.callWS({ type: "floormap/area_devices", area_id: areaId });
    }
    this._render();
  }

  async _upload(file, dark) {
    if (!file) return;
    try {
      const res = await this._hass.fetchWithAuth(UPLOAD, { method: "POST", headers: { "Content-Type": file.type }, body: file });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
      const { image } = await res.json();
      this._urls.set(image, URL.createObjectURL(file));
      if (dark) this._draft.dark_image = image;
      else {
        this._draft.image = image;
        const bmp = await createImageBitmap(file);
        this._draft.aspect = bmp.width / bmp.height;
      }
      this._render();
    } catch (e) { this._say(`Upload failed: ${e.message}`); }
  }

  _bindLayer() {
    const canvas = this.shadowRoot.getElementById("canvas");
    const layer = this.shadowRoot.getElementById("layer");
    if (!canvas || !this._draft.image) return;
    const d = this._draft;
    layer.querySelectorAll("[data-rm]").forEach((x) => x.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation(); d.devices = d.devices.filter((v) => v.entity_id !== x.dataset.rm); this._render();
    }));
    layer.querySelectorAll("[data-placed]").forEach((el) => el.addEventListener("pointerdown", (ev) => {
      if (ev.target.dataset.rm) return;
      const dv = d.devices.find((v) => v.entity_id === el.dataset.placed);
      const region = d.regions.find((r) => r.id === dv.region_id);
      if (region.id !== this._sel) return;
      ev.stopPropagation(); ev.preventDefault();
      this._track(ev, (p) => {
        const r = region.rect;
        dv.x = clamp(p.x, r.x, r.x + r.w); dv.y = clamp(p.y, r.y, r.y + r.h);
        el.style.left = dv.x + "%"; el.style.top = dv.y + "%";
      }, () => {});
    }));
    layer.querySelectorAll(".handle").forEach((hd) => hd.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation(); ev.preventDefault();
      const reg = this._selRegion(), box = hd.parentElement;
      this._track(ev, (p) => {
        const next = resizeCorner(reg.rect, hd.dataset.corner, p.x, p.y);
        if (anyOverlap(next, d.regions, reg.id)) { box.classList.add("bad"); return; }
        box.classList.remove("bad");
        reg.rect = next;
        this._placeBox(box, next);
        this._clampDevices(reg);
      }, () => this._render());
    }));
    layer.querySelectorAll(".rect").forEach((box) => box.addEventListener("pointerdown", (ev) => {
      if (ev.target.closest(".handle") || ev.target.closest("[data-placed]")) return;
      ev.stopPropagation();
      const reg = d.regions.find((r) => r.id === box.dataset.rid);
      if (this._sel !== reg.id) { this._sel = reg.id; this._render(); return; }
      ev.preventDefault();
      const start = this._pct(ev), orig = { ...reg.rect };
      this._track(ev, (p) => {
        const next = clampRect({ ...orig, x: orig.x + p.x - start.x, y: orig.y + p.y - start.y });
        if (anyOverlap(next, d.regions, reg.id)) { box.classList.add("bad"); return; }
        box.classList.remove("bad");
        const dx = next.x - reg.rect.x, dy = next.y - reg.rect.y;
        reg.rect = next; this._placeBox(box, next);
        d.devices.filter((v) => v.region_id === reg.id).forEach((v) => { v.x += dx; v.y += dy; });
      }, () => this._render());
    }));
    // Draw a new room on empty space (mouse drag, or touch tap / drag).
    canvas.onpointerdown = (ev) => {
      if (ev.target.closest(".rect")) return;
      ev.preventDefault();
      const p0 = this._pct(ev), touch = ev.pointerType === "touch";
      const ghost = document.createElement("div");
      ghost.className = "rect"; layer.appendChild(ghost);
      let cur = null;
      this._track(ev, (p) => {
        cur = rectFromPoints(p0.x, p0.y, p.x, p.y);
        ghost.classList.toggle("bad", anyOverlap(cur, d.regions));
        this._placeBox(ghost, cur);
      }, (p) => {
        ghost.remove();
        let rect = cur && cur.w >= 2 && cur.h >= 2 ? cur : null;
        if (!rect && touch) rect = defaultSquare(p0.x, p0.y, d.aspect);
        if (!rect) { this._sel = null; this._render(); return; }
        if (anyOverlap(rect, d.regions)) { this._say("Rooms can't overlap"); this._render(); return; }
        const id = `r${Date.now().toString(36)}`;
        d.regions.push({ id, area_id: null, label: "", rect });
        this._sel = id; this._render();
      });
    };
  }

  _placeBox(box, r) {
    box.style.left = r.x + "%"; box.style.top = r.y + "%"; box.style.width = r.w + "%"; box.style.height = r.h + "%";
  }
  _clampDevices(reg) {
    this._draft.devices.filter((v) => v.region_id === reg.id).forEach((v) => {
      v.x = clamp(v.x, reg.rect.x, reg.rect.x + reg.rect.w); v.y = clamp(v.y, reg.rect.y, reg.rect.y + reg.rect.h);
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

  _dragChip(ev, chip) {
    ev.preventDefault();
    const ghost = document.createElement("div");
    ghost.className = "ghost"; ghost.textContent = chip.textContent;
    this.shadowRoot.appendChild(ghost);
    const place = (e) => { ghost.style.left = e.clientX + "px"; ghost.style.top = e.clientY + "px"; };
    place(ev);
    const move = (e) => place(e);
    const up = (e) => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      ghost.remove();
      const cv = this.shadowRoot.getElementById("canvas").getBoundingClientRect();
      if (e.clientX < cv.left || e.clientX > cv.right || e.clientY < cv.top || e.clientY > cv.bottom) return;
      const p = this._pct(e), reg = this._selRegion();
      if (!reg || !pointInRect(p.x, p.y, reg.rect)) { this._say("Drop the device inside its room"); return; }
      this._draft.devices.push({ entity_id: chip.dataset.eid, region_id: reg.id, x: p.x, y: p.y });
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
      name: d.name.trim(), image: d.image, dark_image: d.dark_image, dark_tune: d.dark_tune, aspect: d.aspect,
      sidebar: { show: d.sidebar.show, title: d.sidebar.title || d.name.trim(), icon: d.sidebar.icon || "mdi:floor-plan" },
      regions: d.regions.map((r) => ({ id: r.id, area_id: r.area_id, label: r.label || "", rect: r.rect })),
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
