/*
 * Centauri - tarjetas Lovelace para la ELEGOO Centauri Carbon 2 (integración "Elegoo Printer").
 *
 *   type: custom:centauri-estado-card      cámara en directo + datos principales
 *   type: custom:centauri-canvas-card      bandejas A1–A4 de la CANVAS
 *   type: custom:centauri-impresion-card   impresión en curso (mostrarla solo cuando haga falta
 *                                          con `visibility` en el dashboard)
 *
 * Opciones comunes:
 *   prefix: oficina_centauri_carbon_2   parte común de los entity_id (por defecto, esa)
 *   entities: { clave: entity_id }      para cambiar una entidad suelta (claves en ENT)
 *
 * Sin dependencias. Solo llama a servicios de HA: light.toggle y button.press (ver README).
 */

const CENTAURI_VERSION = "0.2.0";

const ENT = {
  status: "sensor.{p}_estado_de_impresion",
  machine: "sensor.{p}_estado_actual",
  progress: "sensor.{p}_percent_complete",
  remaining: "sensor.{p}_remaining_print_time",
  elapsed: "sensor.{p}_current_print_time",
  end: "sensor.{p}_end_time",
  layer: "sensor.{p}_current_layer",
  layers: "sensor.{p}_total_layers",
  file: "sensor.{p}_file_name",
  error: "sensor.{p}_error_de_impresion",
  reason: "sensor.{p}_razon_del_estado_de_error",
  nozzle: "sensor.{p}_nozzle_temperature",
  nozzleTarget: "number.{p}_target_nozzle_temp",
  bed: "sensor.{p}_bed_temperature",
  bedTarget: "number.{p}_target_bed_temp",
  box: "sensor.{p}_box_temp",
  online: "binary_sensor.{p}_sdcp_status",
  camera: "camera.{p}_chamber_camera",
  light: "light.{p}_chamber_light",
  cover: "image.{p}_cover_image",
  filament: "sensor.{p}_total_filament_used",
  canvas: "binary_sensor.{p}_canvas_connected",
  activeTray: "sensor.{p}_active_tray_id",
  pause: "button.{p}_pause_print",
  resume: "button.{p}_resume_print",
  stop: "button.{p}_stop_print",
  ip: "sensor.{p}_ip_address",
  usb: "binary_sensor.{p}_usb_disk_status",
};
for (let i = 1; i <= 4; i++) {
  ENT[`a${i}Color`] = `sensor.{p}_a${i}_color`;
  ENT[`a${i}Name`] = `sensor.{p}_a${i}_name`;
  ENT[`a${i}Type`] = `sensor.{p}_a${i}_attributes`;
}

const NO_VALUE = ["unknown", "unavailable", "none", "", null, undefined];
const ACTIVE = ["printing", "printing_recovery", "pausing", "paused", "resuming", "preheating", "leveling",
  "homing", "loading", "file_checking", "printers_checking", "print_started", "auto_feeding", "dropping", "lifting", "recovery",
  "filament_unload_paused"];
const PAUSED = ["paused", "pausing", "filament_unload_paused"];

/* Texto sobre un fondo tintado: el color del estado mezclado con el del texto, para que se lea en claro y en oscuro */
const BASE_CSS = `
  :host { --acc: var(--primary-color, #03a9f4); --txt: var(--primary-text-color, #212121); --mut: var(--secondary-text-color, #727272);
          --line: var(--divider-color, rgba(127,127,127,.25)); --soft: color-mix(in srgb, var(--txt) 4%, transparent); --r: 12px;
          --ok: var(--success-color, #43a047); --warn: var(--warning-color, #ffa000); --bad: var(--error-color, #db4437);
          --ink-acc: color-mix(in srgb, var(--acc) 50%, var(--txt)); --mut2: color-mix(in srgb, var(--mut) 80%, var(--txt)); --ink-ok: color-mix(in srgb, var(--ok) 62%, var(--txt));
          --ink-warn: color-mix(in srgb, var(--warn) 50%, var(--txt)); --ink-bad: color-mix(in srgb, var(--bad) 70%, var(--txt)); }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  ha-card { padding: 16px; display: grid; gap: 14px; color: var(--txt); container-type: inline-size; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
  .title { font-size: 1.1rem; font-weight: 500; display: flex; align-items: center; gap: 8px; min-width: 0; }
  .title span { overflow-wrap: anywhere; }
  .chip { flex-shrink: 0; font-size: .8125rem; font-weight: 500; padding: 4px 10px; border-radius: 999px; background: var(--soft); color: var(--mut); white-space: nowrap; }
  .chip.ok { background: color-mix(in srgb, var(--ok) 16%, transparent); color: var(--ink-ok); }
  .chip.run { background: color-mix(in srgb, var(--acc) 16%, transparent); color: var(--ink-acc); }
  .chip.warn { background: color-mix(in srgb, var(--warn) 22%, transparent); color: var(--ink-warn); }
  .chip.bad { background: color-mix(in srgb, var(--bad) 16%, transparent); color: var(--ink-bad); }
  .alert, .note { border-radius: var(--r); padding: 10px 12px; display: flex; gap: 8px; align-items: flex-start; font-size: .875rem; }
  .alert { background: color-mix(in srgb, var(--bad) 12%, transparent); color: var(--ink-bad); }
  .note { background: var(--soft); color: var(--mut2); }
  .alert ha-icon, .note ha-icon { flex: none; }
  .alertwrap:empty, .notewrap:empty { display: none; }
  code { font-size: .8125rem; overflow-wrap: anywhere; }
  .kpis { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .kpi { border-radius: var(--r); background: var(--soft); padding: 10px 12px; min-width: 0; }
  .kpi .l { font-size: .8125rem; color: var(--mut2); display: flex; align-items: center; gap: 4px; }
  .kpi .v { font-size: 1.15rem; font-variant-numeric: tabular-nums; margin-top: 2px; overflow-wrap: anywhere; }
  .kpi .v small { font-size: .8125rem; color: var(--mut2); }
  ha-icon { --mdc-icon-size: 18px; }
  .bar { height: 8px; border-radius: 4px; background: color-mix(in srgb, var(--txt) 10%, transparent); overflow: hidden; }
  .bar > div { height: 100%; background: var(--acc); border-radius: 4px; transition: width .6s; }
  .btns { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .btn { min-height: 44px; border-radius: var(--r); padding: 10px 14px; border: 1px solid var(--line); background: none; color: var(--txt);
         font: inherit; font-size: .9375rem; display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; white-space: nowrap; }
  .btn:hover:not(:disabled) { background: var(--soft); }
  .btn:disabled { opacity: .45; cursor: default; }
  .btn.danger { color: var(--ink-bad); border-color: color-mix(in srgb, var(--bad) 45%, transparent); }
  .btn.danger.armed { --armed: color-mix(in srgb, var(--bad) 80%, #000); background: var(--armed); color: #fff; border-color: var(--armed); }
  button:focus-visible { outline: 2px solid var(--acc); outline-offset: 2px; }
  .muted { color: var(--mut); font-size: .875rem; }
  @container (max-width: 400px) { .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (prefers-reduced-motion: reduce) { .bar > div { transition: none; } }
`;

class CentauriBase extends HTMLElement {
  setConfig(config) {
    if (!config) throw new Error("Configuración no válida");
    this._config = { prefix: "oficina_centauri_carbon_2", ...config };
    this._built = false;
    if (this._hass) this._render();
  }
  set hass(hass) {
    this._hass = hass;
    this._render();
  }
  id(key) {
    const over = (this._config.entities || {})[key];
    return over || ENT[key].replace("{p}", this._config.prefix);
  }
  st(key) { return this._hass && this._hass.states[this.id(key)]; }
  raw(key) { const s = this.st(key); return s ? s.state : undefined; }
  has(key) { return !NO_VALUE.includes(this.raw(key)); }
  num(key) { const v = parseFloat(this.raw(key)); return Number.isFinite(v) ? v : null; }
  fmt(key, fallback = "—") {
    const s = this.st(key);
    if (!s || NO_VALUE.includes(s.state)) return fallback;
    try { if (this._hass.formatEntityState) return this._hass.formatEntityState(s); } catch (e) { /* versión antigua de HA */ }
    const u = s.attributes.unit_of_measurement;
    return u ? `${s.state} ${u}` : s.state;
  }
  /* Duración legible ("2 h 13 min") a partir de un sensor en min, s o h */
  dur(key) {
    const s = this.st(key);
    if (!s || NO_VALUE.includes(s.state)) return "—";
    let v = parseFloat(s.state);
    const u = s.attributes.unit_of_measurement || "min";
    if (!Number.isFinite(v)) return this.fmt(key);
    if (u === "s") v /= 60; else if (u === "h") v *= 60; else if (u !== "min") return this.fmt(key);
    v = Math.max(0, Math.round(v));
    if (v < 60) return `${v} min`;
    if (v >= 1440) { const d = Math.floor(v / 1440), hh = Math.floor((v % 1440) / 60); return hh ? `${d} d ${hh} h` : `${d} d`; }
    const h = Math.floor(v / 60), m = v % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  esc(v) { return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  press(key) { return this._hass.callService("button", "press", { entity_id: this.id(key) }); }
  missing() { return !this.st("status"); }
  offline() { return this.raw("online") !== "on"; }
  missingNote() {
    return `<div class="note"><ha-icon icon="mdi:help-circle-outline"></ha-icon><span>No encuentro <code>${this.esc(this.id("status"))}</code>.
      Revisa la opción <code>prefix</code> de la tarjeta.</span></div>`;
  }
  /* Texto del estado; «idle» se lee mejor como «Lista» que como el «Inactivo» de HA */
  statusText(fallback = "—") { return this.raw("status") === "idle" ? "Lista" : this.fmt("status", fallback); }
  statusChip() {
    const s = this.raw("status");
    if (this.missing()) return `<span class="chip">Sin datos</span>`;
    if (this.offline()) return `<span class="chip bad">Desconectada</span>`;
    if (s === "error") return `<span class="chip bad">${this.esc(this.statusText())}</span>`;
    if (PAUSED.includes(s)) return `<span class="chip warn">${this.esc(this.statusText())}</span>`;
    if (ACTIVE.includes(s)) return `<span class="chip run">${this.esc(this.statusText())}</span>`;
    if (s === "complete" || s === "idle") return `<span class="chip ok">${this.esc(this.statusText())}</span>`;
    return `<span class="chip">${this.esc(this.statusText("Sin datos"))}</span>`;
  }
  errorText() {
    const e = this.raw("error"), r = this.raw("reason");
    const parts = [];
    if (!NO_VALUE.includes(e)) parts.push(this.fmt("error"));
    if (!NO_VALUE.includes(r) && r !== "ok") parts.push(this.fmt("reason"));
    return parts.join(" · ");
  }
  temp(key, targetKey) {
    const v = this.num(key);
    if (v === null) return "—";
    const t = targetKey ? this.num(targetKey) : null;
    return `${Math.round(v)}<small>${t ? ` / ${Math.round(t)}` : ""} °C</small>`;
  }
  kpis(list) {
    return list.map(([i, l, v]) => `<div class="kpi"><div class="l"><ha-icon icon="${i}"></ha-icon>${l}</div><div class="v">${v}</div></div>`).join("");
  }
  getGridOptions() { return { columns: 12, min_columns: 6 }; }
}

/* ---------- Estado ---------- */
class CentauriEstadoCard extends CentauriBase {
  static getStubConfig() { return { prefix: "oficina_centauri_carbon_2" }; }
  getCardSize() { return 7; }
  _render() {
    if (!this._hass || !this._config) return;
    if (!this._built) {
      const root = this.shadowRoot || this.attachShadow({ mode: "open" });
      root.innerHTML = `<style>${BASE_CSS}
        .cam { position: relative; border-radius: var(--r); overflow: hidden; background: #000; min-height: 120px; }
        .cam > .slot > * { display: block; }
        .light { position: absolute; top: 8px; right: 8px; width: 44px; height: 44px; border-radius: 50%; border: 0; cursor: pointer;
                 background: rgba(0,0,0,.55); color: #fff; display: grid; place-items: center; }
        .light.on { background: #ffc107; color: #000; }
        .light:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
        .infoline { font-size: .8125rem; color: var(--mut2); display: flex; flex-wrap: wrap; gap: 2px 0; margin-top: -4px; }
        .infoline span + span::before { content: "·"; margin: 0 8px; }
        .infoline:empty { display: none; }
      </style>
      <ha-card>
        <div class="head"><div class="title"><ha-icon icon="mdi:printer-3d-nozzle"></ha-icon><span class="name"></span></div><span class="chipwrap"></span></div>
        <div class="cam"><div class="slot"></div><button class="light" type="button"><ha-icon icon="mdi:lightbulb"></ha-icon></button></div>
        <div class="alertwrap"></div>
        <div class="kpis"></div>
        <div class="infoline"></div>
      </ha-card>`;
      this.$ = { info: root.querySelector(".infoline"), name: root.querySelector(".name"), chip: root.querySelector(".chipwrap"), slot: root.querySelector(".slot"), cam: root.querySelector(".cam"),
                 light: root.querySelector(".light"), alert: root.querySelector(".alertwrap"), kpis: root.querySelector(".kpis") };
      this.$.light.addEventListener("click", () => this._hass.callService("light", "toggle", { entity_id: this.id("light") }));
      this._built = true;
      this._makeCamera();
    }
    if (this._cam) this._cam.hass = this._hass;
    this.$.name.textContent = this._config.title || "Centauri Carbon 2";
    this.$.chip.innerHTML = this.statusChip();
    const lightOn = this.raw("light") === "on";
    this.$.cam.hidden = !this.has("camera");
    this.$.light.hidden = !this.has("light");
    this.$.light.classList.toggle("on", lightOn);
    this.$.light.firstElementChild.setAttribute("icon", lightOn ? "mdi:lightbulb" : "mdi:lightbulb-off");
    this.$.light.setAttribute("aria-pressed", String(lightOn));
    this.$.light.setAttribute("aria-label", lightOn ? "Apagar la luz de la cámara" : "Encender la luz de la cámara");
    this.$.light.title = this.$.light.getAttribute("aria-label");
    this.$.info.innerHTML = this._config.show_info === false ? "" : this._info();

    if (this.missing()) {
      this.$.alert.innerHTML = this.missingNote();
      this.$.kpis.innerHTML = "";
      return;
    }
    if (this.offline()) {
      this.$.alert.innerHTML = `<div class="note"><ha-icon icon="mdi:lan-disconnect"></ha-icon>
        <span>Sin conexión con la impresora. Los datos se actualizan cuando vuelva.</span></div>`;
      this.$.kpis.innerHTML = "";
      return;
    }
    const err = this.errorText();
    this.$.alert.innerHTML = err ? `<div class="alert" role="alert"><ha-icon icon="mdi:alert-circle"></ha-icon><span>${this.esc(err)}</span></div>` : "";
    const temps = [
      ["mdi:printer-3d-nozzle-heat", "Boquilla", this.temp("nozzle", "nozzleTarget")],
      ["mdi:radiator", "Cama", this.temp("bed", "bedTarget")],
      ["mdi:home-thermometer", "Interior", this.temp("box")],
    ];
    if (!ACTIVE.includes(this.raw("status"))) { this.$.kpis.innerHTML = this.kpis(temps); return; }
    const pct = this.num("progress");
    this.$.kpis.innerHTML = this.kpis([
      ["mdi:percent", "Progreso", pct !== null ? `${Math.round(pct)}<small> %</small>` : "—"],
      ["mdi:timer-sand", "Queda", this.esc(this.dur("remaining"))],
      ["mdi:layers-triple", "Capa", this.has("layers") ? `${this.esc(this.raw("layer"))}<small> / ${this.esc(this.raw("layers"))}</small>` : "—"],
      ...temps,
    ]);
  }
  /* Firmware · IP · USB; lo que falte se omite */
  _info() {
    const parts = [];
    const fw = this._firmware();
    if (fw) parts.push(`Firmware ${fw}`);
    if (this.has("ip")) parts.push(`IP ${this.raw("ip")}`);
    const usb = this.raw("usb");
    if (usb === "on" || usb === "off") parts.push(usb === "on" ? "USB sí" : "USB no");
    return parts.map((t) => `<span>${this.esc(t)}</span>`).join("");
  }
  _firmware() {
    const reg = this._hass.entities || {}, devs = this._hass.devices || {};
    for (const key of ["status", "machine", "online"]) {
      const e = reg[this.id(key)];
      const d = e && e.device_id && devs[e.device_id];
      if (d && d.sw_version) return d.sw_version;
    }
    return null;
  }
  async _makeCamera() {
    try {
      const helpers = await window.loadCardHelpers();
      this._cam = await helpers.createCardElement({ type: "picture-entity", entity: this.id("camera"), camera_view: "live",
                                                     show_name: false, show_state: false, tap_action: { action: "more-info" } });
      this._cam.hass = this._hass;
      this.$.slot.replaceChildren(this._cam);
    } catch (e) {
      this.$.slot.innerHTML = `<div class="muted" style="padding:16px;color:#ccc">No se pudo cargar la cámara.</div>`;
    }
  }
}

/* ---------- CANVAS ---------- */
class CentauriCanvasCard extends CentauriBase {
  static getStubConfig() { return { prefix: "oficina_centauri_carbon_2" }; }
  getCardSize() { return 5; }
  color(v) {
    if (NO_VALUE.includes(v)) return null;
    const m = String(v).trim().match(/^#?([0-9a-f]{6})([0-9a-f]{2})?$/i);
    return m ? `#${m[1]}` : null;
  }
  _render() {
    if (!this._hass || !this._config) return;
    if (!this._built) {
      const root = this.shadowRoot || this.attachShadow({ mode: "open" });
      root.innerHTML = `<style>${BASE_CSS}
        .trays { display: grid; gap: 8px; list-style: none; margin: 0; padding: 0; }
        .tray { display: grid; grid-template-columns: auto 40px minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 10px 12px;
                border-radius: var(--r); background: var(--soft); border: 2px solid transparent; }
        .tray.active { border-color: var(--acc); background: color-mix(in srgb, var(--acc) 7%, transparent); }
        .slotid { font-weight: 500; color: var(--mut2); font-variant-numeric: tabular-nums; }
        .sw { width: 40px; height: 40px; border-radius: 50%; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--txt) 25%, transparent); }
        .sw.empty { background: none; box-shadow: none; border: 2px dashed color-mix(in srgb, var(--txt) 30%, transparent); }
        .mat { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .det { font-size: .8125rem; color: var(--mut2); overflow-wrap: anywhere; }
        .nw { white-space: nowrap; }
        .tag { font-size: .8125rem; font-weight: 500; padding: 3px 10px; border-radius: 999px; white-space: nowrap;
               background: color-mix(in srgb, var(--acc) 18%, transparent); color: var(--ink-acc); }
      </style>
      <ha-card>
        <div class="head"><div class="title"><ha-icon icon="mdi:palette"></ha-icon><span>Bandejas CANVAS</span></div><span class="chipwrap"></span></div>
        <div class="notewrap"></div>
        <ul class="trays"></ul>
      </ha-card>`;
      this.$ = { chip: root.querySelector(".chipwrap"), note: root.querySelector(".notewrap"), trays: root.querySelector(".trays") };
      this._built = true;
    }
    if (!this.st("canvas") && !this.st("a1Type")) {
      this.$.chip.innerHTML = `<span class="chip">Sin datos</span>`;
      this.$.note.innerHTML = `<div class="note"><ha-icon icon="mdi:help-circle-outline"></ha-icon><span>No encuentro las bandejas
        (<code>${this.esc(this.id("a1Type"))}</code>). Revisa la opción <code>prefix</code> de la tarjeta.</span></div>`;
      this.$.trays.innerHTML = "";
      return;
    }
    const on = this.raw("canvas") === "on";
    this.$.chip.innerHTML = on ? `<span class="chip ok">Conectada</span>` : `<span class="chip bad">No conectada</span>`;
    this.$.note.innerHTML = on ? "" : `<div class="note"><ha-icon icon="mdi:link-variant-off"></ha-icon>
      <span>La CANVAS no está conectada: lo que se ve puede no estar al día.</span></div>`;
    const activeRaw = this.raw("activeTray");
    // active_tray_id: "00"–"03" = A1–A4 (se supone 0-basado: pendiente de comprobar con filamento cargado).
    // Cualquier otro valor (unknown, -1, 255…) = ninguna bandeja en uso.
    const n = NO_VALUE.includes(activeRaw) ? NaN : Number(activeRaw);
    const active = on && Number.isInteger(n) && n >= 0 && n <= 3 ? n : null;
    let html = "";
    for (let i = 1; i <= 4; i++) {
      const typeSt = this.st(`a${i}Type`);
      const type = typeSt && !NO_VALUE.includes(typeSt.state) ? typeSt.state : null;
      const a = (typeSt && typeSt.attributes) || {};
      const loaded = !!type;
      const col = loaded ? this.color(this.raw(`a${i}Color`)) : null;
      const name = loaded && this.has(`a${i}Name`) ? this.raw(`a${i}Name`) : "";
      let range = a.nozzle_temp_range ? `${a.nozzle_temp_range}`.trim().replace(/(\d)\s*-\s*(\d)/, "$1–$2") : "";
      if (/^\d+(–\d+)?$/.test(range)) range += " °C";
      const main = name || type;
      const det = [name && name !== type ? type : "", a.brand, range].filter(Boolean).map((x) => `<span class="nw">${this.esc(x)}</span>`).join(" · ");
      const isActive = active === i - 1;
      html += `<li class="tray${isActive ? " active" : ""}"${isActive ? ' aria-current="true"' : ""}>
        <span class="slotid">A${i}</span>
        <span class="sw${col ? "" : " empty"}" style="${col ? `background:${col}` : ""}" title="${this.esc(col || "Sin color")}"></span>
        <span class="info"><div class="mat">${loaded ? this.esc(main) : '<span class="muted">Vacía</span>'}</div>
          ${det ? `<div class="det">${det}</div>` : ""}</span>
        ${isActive ? '<span class="tag">En uso</span>' : "<span></span>"}
      </li>`;
    }
    this.$.trays.innerHTML = html;
  }
}

/* ---------- Impresión ---------- */
class CentauriImpresionCard extends CentauriBase {
  static getStubConfig() { return { prefix: "oficina_centauri_carbon_2" }; }
  getCardSize() { return 6; }
  _render() {
    if (!this._hass || !this._config) return;
    if (!this._built) {
      const root = this.shadowRoot || this.attachShadow({ mode: "open" });
      root.innerHTML = `<style>${BASE_CSS}
        /* Una columna: miniatura a la izquierda de los datos. Ancho (dos columnas del dashboard): miniatura grande a la izquierda. */
        .main { display: grid; gap: 14px; align-items: center; grid-template-columns: 120px minmax(0, 1fr);
                grid-template-areas: "thumb info" "kpis kpis" "btns btns" "confirm confirm"; }
        .thumb { grid-area: thumb; } .info { grid-area: info; min-width: 0; } .kpis { grid-area: kpis; } .btns { grid-area: btns; } .confirm { grid-area: confirm; }
        .kpis { grid-template-columns: repeat(4, minmax(0, 1fr)); }
        @container (max-width: 560px) { .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @container (max-width: 300px) { .main { grid-template-columns: 80px minmax(0, 1fr); gap: 12px; } }
        @container (min-width: 620px) {
          .main { grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); column-gap: 20px; align-items: start;
                  grid-template-areas: "thumb info" "thumb kpis" "thumb btns" "thumb confirm"; grid-template-rows: auto auto auto 1fr; }
          .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .thumb { max-width: 420px; }
        }
        /* Miniatura con relleno por capas: debajo, la imagen apagada; encima, la misma imagen recortada desde abajo */
        .thumb { position: relative; width: 100%; aspect-ratio: 1; border-radius: var(--r); overflow: hidden; background: var(--soft); }
        .thumb > div { position: absolute; inset: 0; background: center/contain no-repeat; }
        .thumb .dim { filter: grayscale(1); opacity: .3; }
        .thumb .on { transition: clip-path .6s; }
        .thumb.nopic .on { background: color-mix(in srgb, var(--acc) 22%, transparent); }
        .thumb .edge { inset: auto 0 auto 0; height: 2px; background: var(--acc); opacity: .85; transition: top .6s; }
        .thumb .ph { display: none; place-items: center; align-content: center; gap: 4px; color: var(--mut2); font-size: .8125rem; text-align: center; padding: 6px; }
        .thumb.nopic .ph { display: grid; }
        .thumb .ph ha-icon { --mdc-icon-size: 32px; }
        @media (prefers-reduced-motion: reduce) { .thumb .on, .thumb .edge { transition: none; } }
        .file { font-weight: 500; overflow-wrap: anywhere; }
        .pct { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: .875rem; color: var(--mut); margin: 8px 0 6px; }
        .pct b { color: var(--txt); font-size: 1.25rem; font-weight: 500; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .pct span { text-align: right; }
        .confirm { font-size: .875rem; color: var(--ink-bad); margin: -4px 0 0; }
        .confirm:empty { display: none; }
      </style>
      <ha-card>
        <div class="head"><div class="title"><ha-icon icon="mdi:printer-3d"></ha-icon><span>Impresión</span></div><span class="chipwrap"></span></div>
        <div class="notewrap"></div>
        <div class="main">
          <div class="thumb" role="img"><div class="ph"><ha-icon icon="mdi:cube-outline"></ha-icon><span>Sin miniatura</span></div>
            <div class="dim"></div><div class="on"></div><div class="edge"></div></div>
          <div class="info"><div class="file"></div><div class="pct"><b class="p"></b><span class="lay"></span></div>
            <div class="bar" role="progressbar" aria-label="Progreso de la impresión" aria-valuemin="0" aria-valuemax="100"><div></div></div></div>
        <div class="kpis"></div>
        <div class="btns">
          <button class="btn pause" type="button"><ha-icon icon="mdi:pause"></ha-icon><span>Pausar</span></button>
          <button class="btn resume" type="button"><ha-icon icon="mdi:play"></ha-icon><span>Reanudar</span></button>
          <button class="btn cancel" type="button" hidden><ha-icon icon="mdi:close"></ha-icon><span>No parar</span></button>
          <button class="btn danger stop" type="button"><ha-icon icon="mdi:stop"></ha-icon><span>Parar</span></button>
        </div>
        <p class="confirm" aria-live="polite"></p>
        </div>
      </ha-card>`;
      const q = (s) => root.querySelector(s);
      this.$ = { chip: q(".chipwrap"), note: q(".notewrap"), body: q(".main"), thumb: q(".thumb"), dim: q(".thumb .dim"), on: q(".thumb .on"), edge: q(".thumb .edge"), file: q(".file"), p: q(".p"), lay: q(".lay"),
                 barWrap: q(".bar"), bar: q(".bar > div"), kpis: q(".kpis"), btns: q(".btns"), pause: q(".pause"), resume: q(".resume"),
                 cancel: q(".cancel"), stop: q(".stop"), stopTxt: q(".stop span"), confirm: q(".confirm") };
      this.$.pause.addEventListener("click", () => this._send("pause"));
      this.$.resume.addEventListener("click", () => this._send("resume"));
      this.$.stop.addEventListener("click", () => this._stop());
      this.$.cancel.addEventListener("click", () => this._disarm());
      root.addEventListener("keydown", (e) => { if (e.key === "Escape" && this._armed) this._disarm(); });
      this._built = true;
    }
    this.$.chip.innerHTML = this.statusChip();
    const s = this.raw("status");
    if (this._pending && (s !== this._pending.from || Date.now() > this._pending.until)) this._pending = null;

    if (this._sendError && s !== this._sendError.from) this._sendError = null;

    const connected = !this.missing() && !this.offline();
    const running = ACTIVE.includes(s) || s === "error" || !!this._pending;
    // Sin impresión en marcha la tarjeta se oculta (salvo show_idle o vista previa del editor de HA)
    const idle = connected && !running;
    const hide = idle && !this._config.show_idle && !this.preview;
    this.hidden = hide;
    this.style.display = hide ? "none" : "";
    const show = connected && !idle;
    this.$.body.hidden = !show;
    if (!show) {
      this.$.note.innerHTML = this.missing() ? this.missingNote()
        : this.offline() ? `<div class="note"><ha-icon icon="mdi:lan-disconnect"></ha-icon><span>Sin conexión con la impresora.</span></div>`
        : `<div class="note"><ha-icon icon="mdi:printer-3d-off"></ha-icon><span>No hay ninguna impresión en marcha.</span></div>`;
      this._disarm();
      return;
    }
    const err = this.errorText();
    const VERB = { pause: "pausar", resume: "reanudar", stop: "parar" };
    const se = this._sendError;
    this.$.note.innerHTML =
      (err ? `<div class="alert" role="alert"><ha-icon icon="mdi:alert-circle"></ha-icon><span>${this.esc(err)}</span></div>` : "") +
      (se ? `<div class="alert" role="alert"><ha-icon icon="mdi:alert-circle"></ha-icon>
        <span>No se pudo ${VERB[se.key]}: ${this.esc(se.msg)}. Inténtalo de nuevo.</span></div>` : "");

    const cover = this.st("cover");
    const pic = cover && !NO_VALUE.includes(cover.state) && cover.attributes.entity_picture;
    this._fill(pic, s);
    this.$.file.textContent = this.has("file") ? this.raw("file") : "Sin fichero";
    const pct = this.num("progress");
    this.$.p.textContent = pct !== null ? `${Math.round(pct)} %` : "—";
    this.$.bar.style.width = `${Math.max(0, Math.min(100, pct || 0))}%`;
    this.$.barWrap.setAttribute("aria-valuenow", String(Math.round(pct || 0)));
    this.$.lay.textContent = this.has("layers") && this.num("layers") > 0 ? `Capa ${this.raw("layer")} de ${this.raw("layers")}` : "";
    this.$.kpis.innerHTML = this.kpis([
      ["mdi:timer-outline", "Llevamos", this.esc(this.dur("elapsed"))],
      ["mdi:timer-sand", "Queda", this.esc(this.dur("remaining"))],
      ["mdi:flag-checkered", "Termina", this.esc(this._end())],
      ["mdi:weight-gram", "Filamento", this.esc(this.fmt("filament"))],
    ]);

    const active = ACTIVE.includes(s);
    const paused = PAUSED.includes(s);
    const pend = this._pending && this._pending.key;
    this.$.pause.hidden = paused || this._armed;
    this.$.resume.hidden = !paused || this._armed;
    this.$.cancel.hidden = !this._armed;
    this.$.pause.disabled = !!pend || !active || this.raw("pause") === "unavailable";
    this.$.resume.disabled = !!pend || s === "pausing" || this.raw("resume") === "unavailable";
    this.$.pause.lastElementChild.textContent = pend === "pause" ? "Pausando…" : "Pausar";
    this.$.resume.lastElementChild.textContent = pend === "resume" ? "Reanudando…" : "Reanudar";
    const canStop = active || s === "error";   // en error también se puede parar (con confirmación)
    this.$.stop.disabled = !canStop || this.raw("stop") === "unavailable" || pend === "stop";
    if (pend === "stop") this.$.stopTxt.textContent = "Parando…";
    else if (!this._armed) this.$.stopTxt.textContent = "Parar";
    if (!canStop && this._armed) this._disarm();
  }
  /* Relleno por capas: la miniatura se parte en total_layers franjas y se colorean, de abajo arriba,
     las ya impresas (hasta current_layer). Preparándose (activa y sin capa todavía): completa. */
  _fill(pic, s) {
    const total = this.num("layers"), layer = this.num("layer");
    const known = total > 0 && layer !== null && layer > 0;
    const preparing = ACTIVE.includes(s) && !known;
    const frac = known ? Math.max(0, Math.min(1, Math.round(layer) / Math.round(total))) : 1;
    // Las capas se reparten en la altura de la pieza dentro de la miniatura, no en la del cuadro entero
    const b = (pic && this._bounds(pic)) || { top: 0, bottom: 1 };
    const top = (b.bottom - frac * (b.bottom - b.top)) * 100;
    const url = pic ? `url("${pic}")` : "none";
    this.$.thumb.classList.toggle("nopic", !pic);
    this.$.dim.style.backgroundImage = this.$.on.style.backgroundImage = url;
    this.$.on.style.clipPath = `inset(${top}% 0 0 0)`;
    this.$.edge.style.top = `calc(${top}% - 1px)`;
    this.$.edge.hidden = !known || frac >= 1;
    this.$.thumb.setAttribute("aria-label", !pic ? "Sin miniatura"
      : preparing || !known ? "Miniatura de la pieza"
      : `Miniatura de la pieza: impresas ${Math.round(layer)} de ${Math.round(total)} capas`);
  }
  /* Dónde empieza y acaba la pieza en la miniatura (fracción de la altura del cuadro, con
     background-size: contain). Se mide una vez por imagen; mientras tanto, o si no se puede
     leer la imagen, se usa el cuadro entero. */
  _bounds(url) {
    this._bbox = this._bbox || new Map();
    if (this._bbox.has(url)) return this._bbox.get(url);
    if (this._bbox.size > 8) this._bbox.clear();   // la URL de la miniatura cambia con el token de HA
    this._bbox.set(url, null);
    const img = new Image();
    img.onload = () => {
      let r = { top: 0, bottom: 1 };
      try {
        const sc = Math.min(1, 160 / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * sc)), h = Math.max(1, Math.round(img.naturalHeight * sc));
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        const g = c.getContext("2d", { willReadFrequently: true });
        g.drawImage(img, 0, 0, w, h);
        const d = g.getImageData(0, 0, w, h).data;
        const bg = [d[0], d[1], d[2], d[3]];   // el color de la esquina se toma como fondo
        const differs = (i) => Math.abs(d[i + 3] - bg[3]) > 40 ||
          (d[i + 3] > 40 && Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 60);
        let first = -1, last = -1;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) if (differs((y * w + x) * 4)) { if (first < 0) first = y; last = y; break; }
        }
        if (first >= 0) {
          const a = w / h, drawn = a >= 1 ? 1 / a : 1, off = (1 - drawn) / 2;   // alto y margen con contain en un cuadro
          r = { top: off + (first / h) * drawn, bottom: off + ((last + 1) / h) * drawn };
        }
      } catch (e) { /* imagen no legible: cuadro entero */ }
      this._bbox.set(url, r);
      if (this._hass) this._render();
    };
    img.onerror = () => this._bbox.set(url, { top: 0, bottom: 1 });
    img.src = url;
    return null;
  }
  _send(key) {
    const from = this.raw("status");
    this._sendError = null;
    this._pending = { key, from, until: Date.now() + 15000 };
    this._render();
    // El error se guarda en el estado de la tarjeta para que lo pinte _render (y sobreviva a los siguientes)
    Promise.resolve().then(() => this.press(key)).catch((e) => {
      this._pending = null;
      this._sendError = { key, from, msg: String((e && e.message) || e || "error desconocido").replace(/\.$/, "") };
      this._render();
    });
    clearTimeout(this._pt);
    this._pt = setTimeout(() => { this._pending = null; this._render(); }, 15000);
  }
  _end() {
    const s = this.st("end");
    if (!s || NO_VALUE.includes(s.state)) return "—";
    const d = new Date(s.state);
    if (isNaN(d)) return this.fmt("end");
    const lang = this._hass.locale?.language || "es";
    const time = d.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" });
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const days = Math.round((day(d) - day(new Date())) / 86400000);
    if (days === 0) return time;
    if (days === 1) return `mañana ${time}`;
    return `${d.toLocaleDateString(lang, { day: "numeric", month: "short" })} ${time}`;
  }
  _stop() {
    if (!this._armed) {
      this._armed = true;
      this._armedAt = Date.now();
      this.$.stop.classList.add("armed");
      this.$.stopTxt.textContent = "Sí, parar";
      this.$.confirm.textContent = this.has("file")
        ? `¿Parar «${this.raw("file")}»? No se puede reanudar después.`
        : "¿Parar la impresión? No se puede reanudar después.";
      this._t = setTimeout(() => this._disarm(), 6000);
      this._render();
      this.$.cancel.focus();   // el foco, en la opción segura
      return;
    }
    if (Date.now() - this._armedAt < 600) return;   // un doble clic no confirma
    this._disarm();
    this._send("stop");
  }
  _disarm() {
    if (!this.$) return;
    clearTimeout(this._t);
    const was = this._armed;
    const refocus = was && this.shadowRoot.activeElement === this.$.cancel;
    this._armed = false;
    this.$.stop.classList.remove("armed");
    this.$.confirm.textContent = "";
    if (was) this._render();
    if (refocus) this.$.stop.focus();
  }
}

customElements.define("centauri-estado-card", CentauriEstadoCard);
customElements.define("centauri-canvas-card", CentauriCanvasCard);
customElements.define("centauri-impresion-card", CentauriImpresionCard);

window.customCards = window.customCards || [];
window.customCards.push(
  { type: "centauri-estado-card", name: "Centauri · Estado", description: "Cámara y datos principales de la Centauri Carbon 2" },
  { type: "centauri-canvas-card", name: "Centauri · CANVAS", description: "Bandejas A1–A4 con su color y material" },
  { type: "centauri-impresion-card", name: "Centauri · Impresión", description: "Impresión en curso: progreso, tiempos y controles" },
);
console.info(`%c CENTAURI-CARD %c ${CENTAURI_VERSION} `, "background:#3f51b5;color:#fff", "background:#ddd;color:#000");
