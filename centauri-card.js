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
 *   helpers_prefix: printer3d            parte común de los helpers y scripts de HA (peticiones, trabajo, precios)
 *   entities: { clave: entity_id }      para cambiar una entidad suelta (claves en ENT)
 *   approvers: [user_id, …]             quién ve Aprobar/Rechazar y «Pieza retirada» (por defecto, todos)
 *
 * Sin dependencias. Solo llama a los servicios de HA de la tabla del README: light.toggle, button.press,
 * script.printer3d_decide, script.printer3d_part_removed, input_boolean.turn_on/turn_off,
 * input_select.select_option e input_number.set_value. No inicia impresiones: solo aprueba o
 * rechaza peticiones ya validadas por HA.
 */

const CENTAURI_VERSION = "0.3.2";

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
  // Helpers y scripts de HA ({h} = helpers_prefix): petición pendiente, ajustes, trabajo aprobado y retirada
  approval: "script.{h}_approval",
  decide: "script.{h}_decide",
  pending: "input_text.{h}_pending",
  pendingFile: "input_text.{h}_pending_file",
  pendingTrays: "input_text.{h}_pending_trays",
  pendingSummary: "input_text.{h}_pending_summary",
  pendingThumb: "image.{h}_pending_thumbnail",   // opcional: vista previa que aporta el agente (PNG)
  jobLeveling: "input_boolean.{h}_job_leveling",
  jobSpeed: "input_select.{h}_job_speed",
  jobLight: "input_boolean.{h}_job_light",
  jobTrays: "input_text.{h}_job_trays",
  jobSummary: "input_text.{h}_job_summary",
  jobPhase: "input_select.{h}_job_phase",
  jobRemovalBed: "input_number.{h}_job_removal_bed",
  jobResult: "input_text.{h}_job_result",
  partRemoved: "script.{h}_part_removed",
};
for (let i = 1; i <= 4; i++) {
  ENT[`a${i}Color`] = `sensor.{p}_a${i}_color`;
  ENT[`a${i}Name`] = `sensor.{p}_a${i}_name`;
  ENT[`a${i}Type`] = `sensor.{p}_a${i}_attributes`;
  ENT[`a${i}Price`] = `input_number.{h}_a${i}_price_kg`;
}

const NO_VALUE = ["unknown", "unavailable", "none", "", null, undefined];
const ACTIVE = ["printing", "printing_recovery", "pausing", "paused", "resuming", "preheating", "leveling",
  "homing", "loading", "file_checking", "printers_checking", "print_started", "auto_feeding", "dropping", "lifting", "recovery",
  "filament_unload_paused"];
const PAUSED = ["paused", "pausing", "filament_unload_paused"];
/* Fases del trabajo tras imprimir (input_select del trabajo): la tarjeta sigue visible hasta retirar la pieza */
const REMOVAL = ["cooling", "ready_to_remove"];
const SPEED = { Silent: "Silenciosa", Balanced: "Normal", Sport: "Rápida", Ludicrous: "Máxima" };

/* Texto sobre un fondo tintado: el color del estado mezclado con el del texto, para que se lea en claro y en oscuro */
const BASE_CSS = `
  :host { --acc: var(--primary-color, #03a9f4); --txt: var(--primary-text-color, #212121); --mut: var(--secondary-text-color, #727272);
          --line: var(--divider-color, rgba(127,127,127,.25)); --soft: color-mix(in srgb, var(--txt) 4%, transparent); --r: 12px;
          --ok: var(--success-color, #43a047); --warn: var(--warning-color, #ffa000); --bad: var(--error-color, #db4437);
          --ink-acc: color-mix(in srgb, var(--acc) 50%, var(--txt)); --mut2: color-mix(in srgb, var(--mut) 80%, var(--txt)); --ink-ok: color-mix(in srgb, var(--ok) 62%, var(--txt));
          --ink-warn: color-mix(in srgb, var(--warn) 38%, var(--txt)); --ink-bad: color-mix(in srgb, var(--bad) 55%, var(--txt)); }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  ha-card { padding: 16px; display: grid; gap: 14px; color: var(--txt); container-type: inline-size; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
  .title { font-size: 1.1rem; font-weight: 500; display: flex; align-items: center; gap: 8px; min-width: 0; }
  .title span { overflow-wrap: anywhere; }
  .chip { flex-shrink: 0; font-size: .8125rem; font-weight: 500; padding: 4px 10px; border-radius: 999px; background: var(--soft); color: color-mix(in srgb, var(--mut) 60%, var(--txt)); white-space: nowrap; }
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
  /* Filas de bandeja (CANVAS y bandejas de una petición o del trabajo aprobado) */
  .trays { display: grid; gap: 8px; list-style: none; margin: 0; padding: 0; }
  .tray { display: grid; grid-template-columns: auto 40px minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 10px 12px;
          border-radius: var(--r); background: var(--soft); border: 2px solid transparent; }
  .slotid { font-weight: 500; color: var(--mut2); font-variant-numeric: tabular-nums; }
  .sw { width: 40px; height: 40px; border-radius: 50%; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--txt) 25%, transparent); }
  .sw.empty { background: none; box-shadow: none; border: 2px dashed color-mix(in srgb, var(--txt) 30%, transparent); }
  .mat { font-weight: 500; display: flex; align-items: center; gap: 8px; min-width: 0; }
  .mat > span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  .det { font-size: .8125rem; color: var(--mut2); overflow-wrap: anywhere; }
  .nw { white-space: nowrap; }
  .trays.ro { gap: 6px; }
  .trays.ro .tray { padding: 6px 10px; gap: 10px; grid-template-columns: auto 28px minmax(0, 1fr) auto; }
  .trays.ro .sw { width: 28px; height: 28px; }
  .tool { font-size: .8125rem; color: var(--mut2); font-variant-numeric: tabular-nums; }
  .sec { font-size: .8125rem; font-weight: 500; color: var(--mut2); margin: 0 0 6px; }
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
    return over || ENT[key].replace("{p}", this._config.prefix).replace("{h}", this._config.helpers_prefix || "printer3d");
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
  /* Nombre de fichero con cortes posibles tras _ . - (para no partirlo a mitad de palabra) */
  fileHtml(v) { return this.esc(v).replace(/([_.\-])/g, "$1<wbr>"); }
  esc(v) { return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  press(key) { return this._hass.callService("button", "press", { entity_id: this.id(key) }); }
  missing() { return !this.st("status"); }
  offline() { return this.raw("online") !== "on"; }
  missingNote() {
    return `<div class="note"><ha-icon icon="mdi:help-circle-outline"></ha-icon><span>No encuentro <code>${this.esc(this.id("status"))}</code>.
      Revisa la opción <code>prefix</code> de la tarjeta.</span></div>`;
  }
  /* Estado de impresión «efectivo». Con la CC2, durante el precalentado y el nivelado
     sensor.*_estado_de_impresion parpadea a idle cada pocos segundos mientras sensor.*_estado_actual sigue
     en printing. Un idle (o sin valor) mientras la máquina imprime, o con el trabajo de HA en fase printing,
     no cuenta: se usa el último estado activo visto (o «printing» si todavía no se ha visto ninguno). */
  status() {
    const s = this.raw("status");
    // estado_actual: printing y recovery (recuperación de una impresión) cuentan; calibraciones sueltas, no
    const busy = ["printing", "recovery"].includes(this.raw("machine")) || this.raw("jobPhase") === "printing";
    if (ACTIVE.includes(s)) { this._lastActive = s; return s; }
    if (busy && (s === "idle" || NO_VALUE.includes(s))) return this._lastActive || "printing";
    if (!busy) this._lastActive = null;
    return s;
  }
  /* Texto del estado; «idle» se lee mejor como «Lista» que como el «Inactivo» de HA */
  statusText(fallback = "—") {
    const eff = this.status(), st = this.st("status");
    if (eff === "idle") return "Lista";
    if (!st || eff === st.state) return this.fmt("status", fallback);
    try { if (this._hass.formatEntityState) return this._hass.formatEntityState({ ...st, state: eff }); } catch (e) { /* versión antigua de HA */ }
    return eff;
  }
  statusChip() {
    const s = this.status();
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
  lang() { return (this._hass && this._hass.locale && this._hass.locale.language) || "es"; }
  /* Número con el formato del idioma de HA ("44.5" → "44,5") */
  loc(v, max = 1, min = 0) {
    const n = typeof v === "number" ? v : parseFloat(String(v).replace(",", "."));
    return Number.isFinite(n) ? n.toLocaleString(this.lang(), { maximumFractionDigits: max, minimumFractionDigits: min }) : String(v);
  }
  minutes(v) {
    v = Math.max(0, Math.round(v));
    if (v < 60) return `${v} min`;
    const h = Math.floor(v / 60), m = v % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  /* Texto de un input_text ("" si no hay) */
  text(key) { return this.has(key) ? String(this.raw(key)).trim() : ""; }
  /* Bandejas en el formato de HA: "T0 → A1: PLA PLA Basic #000000 | T1 → A2: …" */
  parseTrays(str) {
    return String(str || "").split("|").map((x) => x.trim()).filter(Boolean).map((line) => {
      const m = line.match(/^T(\d+)\s*(?:→|->)\s*A(\d+)\s*:\s*(.*?)\s*(#[0-9a-f]{6}(?:[0-9a-f]{2})?)?$/i);
      if (!m) return { raw: line };
      const words = m[3].split(/\s+/).filter(Boolean);
      return { tool: m[1], slot: m[2], material: words[0] || "", name: words.slice(1).join(" "), color: m[4] ? m[4].slice(0, 7) : null };
    });
  }
  trayList(list) {
    return list.map((t) => {
      if (t.raw) return `<li class="tray"><span></span><span></span><span class="tinfo"><div class="mat"><span>${this.esc(t.raw)}</span></div></span><span></span></li>`;
      const main = t.name || t.material || "Sin datos";
      const det = t.name && t.material && !t.name.toLowerCase().includes(t.material.toLowerCase()) ? t.material : "";
      return `<li class="tray"><span class="slotid">A${this.esc(t.slot)}</span>
        <span class="sw${t.color ? "" : " empty"}" style="${t.color ? `background:${t.color}` : ""}" title="${this.esc(t.color || "Sin color")}"></span>
        <span class="tinfo"><div class="mat"><span>${this.esc(main)}</span></div>${det ? `<div class="det">${this.esc(det)}</div>` : ""}</span>
        <span class="tool" title="Herramienta T${this.esc(t.tool)} del fichero">T${this.esc(t.tool)}</span></li>`;
    }).join("");
  }
  /* Resumen de HA: "<fichero> · 114 min · 44.5 g · T0 PLA #000000 · ≈ 1.11 € · Retirar con cama < 30 °C ·
     Nivelado: sí · Velocidad: Balanced · Luz: no". Cada pieza se reconoce por su forma, no por su posición:
     tiempo, gramos, coste y límite de retirada aparte; las bandejas se omiten (van en su lista); "Clave: valor"
     como par; lo demás, tal cual. HA lo recorta a 255 caracteres: entonces la última pieza puede venir cortada
     y, si no tiene una forma completa conocida, se descarta. */
  parseSummary(str) {
    const out = { time: null, grams: null, cost: null, file: null, removal: null, pairs: [], rest: [] };
    const N = "(≈\\s*)?(\\d+(?:[.,]\\d+)?)\\s*";
    str = String(str || "");
    const toks = str.split(" · ").map((t) => t.trim()).filter(Boolean);
    if (str.length >= 255 && toks.length && !/^(Nivelado|Luz):\s*(sí|no)$|^Velocidad:\s*(Silent|Balanced|Sport|Ludicrous)$/i.test(toks[toks.length - 1])) toks.pop();
    for (const tok of toks) {
      let m;
      if ((m = tok.match(new RegExp(`^${N}min$`, "i")))) out.time = { approx: !!m[1], v: parseFloat(m[2].replace(",", ".")) };
      else if ((m = tok.match(new RegExp(`^${N}g$`, "i")))) out.grams = { approx: !!m[1], v: m[2] };
      else if ((m = tok.match(new RegExp(`^${N}€$`)))) out.cost = { approx: !!m[1], v: m[2] };
      else if (/^T\d+\b/.test(tok)) continue;
      else if ((m = tok.match(/^Retirar con cama\s*<\s*(\d+(?:[.,]\d+)?)\s*°C\s*(\(por defecto\))?$/i))) out.removal = { v: m[1], def: !!m[2] };
      else if (!out.file && /\.(gcode|bgcode|3mf)$/i.test(tok)) out.file = tok;
      else if ((m = tok.match(/^([^:]{1,24}):\s*(.+)$/))) out.pairs.push([m[1].trim(), m[2].trim()]);
      else out.rest.push(tok);
    }
    return out;
  }
  approxTxt(o, txt) { return o ? `${o.approx ? "≈ " : ""}${txt}` : ""; }
  /* Opción approvers: sin ella, todos ven los botones de decidir (HA rechaza a quien no corresponda) */
  canDecide() {
    const ap = this._config.approvers;
    if (!Array.isArray(ap) || !ap.length) return true;
    const u = this._hass && this._hass.user;
    return !!(u && ap.includes(u.id));
  }
  call(domain, service, data) { return Promise.resolve().then(() => this._hass.callService(domain, service, data)); }
  errMsg(e) { return String((e && e.message) || e || "error desconocido").replace(/\.$/, ""); }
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
    if (!ACTIVE.includes(this.status())) { this.$.kpis.innerHTML = this.kpis(temps); return; }
    const pct = this.num("progress");
    this.$.kpis.innerHTML = this.kpis([
      ["mdi:percent", "Progreso", pct !== null ? `${Math.round(pct)}<small> %</small>` : "—"],
      ["mdi:progress-clock", "Queda", this.esc(this.dur("remaining"))],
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
        .tray.active { border-color: var(--acc); background: color-mix(in srgb, var(--acc) 7%, transparent); }
        .tag { flex: none; font-size: .8125rem; font-weight: 500; padding: 2px 8px; border-radius: 999px; white-space: nowrap;
               background: color-mix(in srgb, var(--acc) 18%, transparent); color: var(--ink-acc); }
        /* Precio de la bobina: campo pequeño con su unidad, a la derecha de la bandeja */
        .price { display: inline-flex; align-items: center; gap: 4px; font-size: .8125rem; color: var(--mut2); white-space: nowrap; }
        .price input { width: 4.5em; min-height: 36px; padding: 4px 6px; border-radius: 8px; border: 1px solid color-mix(in srgb, var(--txt) 55%, transparent);
                       background: var(--card-background-color, transparent); color: var(--txt); font: inherit; font-size: 1rem;
                       font-variant-numeric: tabular-nums; text-align: right; }
        .price input:hover { border-color: color-mix(in srgb, var(--txt) 75%, transparent); }
        .price input:focus-visible { outline: 2px solid var(--acc); outline-offset: 1px; border-color: var(--acc); }
        .price input[aria-invalid="true"] { border-color: var(--bad); outline: 2px solid var(--bad); }
        .pmsg { grid-column: 3 / -1; font-size: .8125rem; color: var(--ink-ok); }
        .pmsg.bad { color: var(--ink-bad); }
        .pmsg:empty { display: none; }
        @container (max-width: 360px) {
          .tray { grid-template-columns: auto 40px minmax(0, 1fr); }
          .tray .price { grid-column: 3; justify-self: start; }
        }
      </style>
      <ha-card>
        <div class="head"><div class="title"><ha-icon icon="mdi:palette"></ha-icon><span>Bandejas CANVAS</span></div><span class="chipwrap"></span></div>
        <div class="notewrap"></div>
        <ul class="trays"></ul>
      </ha-card>`;
      this.$ = { chip: root.querySelector(".chipwrap"), note: root.querySelector(".notewrap"), trays: root.querySelector(".trays") };
      this.$.trays.addEventListener("change", (e) => { if (e.target.matches("input[data-tray]")) this._setPrice(e.target); });
      this.$.trays.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches("input[data-tray]")) this._setPrice(e.target); });
      // Al volver a escribir, el aviso de valor no válido se quita
      this.$.trays.addEventListener("input", (e) => {
        const i = e.target.dataset && e.target.dataset.tray;
        if (i) e.target._done = null;
        if (i && this._pmsg && this._pmsg[i] && this._pmsg[i].bad) { delete this._pmsg[i]; e.target.removeAttribute("aria-invalid"); this._render(); }
      });
      this._built = true;
    }
    if (!this.st("canvas") && !this.st("a1Type")) {
      this.$.chip.innerHTML = `<span class="chip">Sin datos</span>`;
      this.$.note.innerHTML = `<div class="note"><ha-icon icon="mdi:help-circle-outline"></ha-icon><span>No encuentro las bandejas
        (<code>${this.esc(this.id("a1Type"))}</code>). Revisa la opción <code>prefix</code> de la tarjeta.</span></div>`;
      this.$.trays.innerHTML = "";
      this._html = "";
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
      // Precio €/kg (helper de HA), solo en las bandejas cargadas y si el helper existe
      const pSt = loaded ? this.st(`a${i}Price`) : null;
      const price = pSt ? `<label class="price"><input type="text" inputmode="decimal" autocomplete="off" data-tray="${i}" aria-describedby="pm${i}"
          aria-label="Precio de la bobina de A${i}, en euros por kilo"><span aria-hidden="true">€/kg</span></label>` : "<span></span>";
      const msg = pSt ? `<span class="pmsg" id="pm${i}" aria-live="polite"></span>` : "";
      html += `<li class="tray${isActive ? " active" : ""}"${isActive ? ' aria-current="true"' : ""}>
        <span class="slotid">A${i}</span>
        <span class="sw${col ? "" : " empty"}" style="${col ? `background:${col}` : ""}" title="${this.esc(col || "Sin color")}"></span>
        <span class="tinfo"><div class="mat">${loaded ? `<span>${this.esc(main)}</span>` : '<span class="muted">Vacía</span>'}${isActive ? '<span class="tag">En uso</span>' : ""}</div>
          ${det ? `<div class="det">${det}</div>` : ""}</span>
        ${price}${msg}
      </li>`;
    }
    // Se repinta solo si cambia algo distinto del precio, para no quitar el foco del campo mientras se escribe
    if (html !== this._html) { this.$.trays.innerHTML = html; this._html = html; }
    this._pmsg = this._pmsg || {};
    const now = Date.now();
    this.$.trays.querySelectorAll("input[data-tray]").forEach((inp) => {
      const i = inp.dataset.tray, m = this._pmsg[i];
      const live = m && (m.bad || now < m.until);
      const out = this.shadowRoot.getElementById(`pm${i}`);
      if (out) { out.textContent = live ? m.text : ""; out.classList.toggle("bad", !!(live && m.bad)); }
      // Lo que se está escribiendo o un valor rechazado se quedan en el campo para poder corregirlo
      if (this.shadowRoot.activeElement === inp || (live && m.bad)) return;
      const v = this.num(`a${i}Price`);
      inp.value = v === null ? "" : this.loc(v, 2);
      inp.removeAttribute("aria-invalid");
    });
  }
  _priceMsg(i, text, bad = false) {
    this._pmsg = this._pmsg || {};
    this._pmsg[i] = { text, bad, until: Date.now() + 5000 };
    if (!bad) setTimeout(() => this._render(), 5100);
    this._render();
  }
  _setPrice(inp) {
    if (inp._done === inp.value) return;   // Intro y luego salir del campo: una sola vez
    inp._done = inp.value;
    const i = inp.dataset.tray, key = `a${i}Price`;
    const a = (this.st(key) || {}).attributes || {};
    const min = Number(a.min ?? 0), max = Number(a.max ?? 200), step = Number(a.step ?? 0.5) || 0.5;
    const txt = String(inp.value).trim().replace(",", ".");
    const typed = /^\d+(\.\d+)?$/.test(txt) ? parseFloat(txt) : NaN;
    const unit = "€/kg";
    if (!Number.isFinite(typed)) { inp.setAttribute("aria-invalid", "true"); this._priceMsg(i, "Escribe un número, por ejemplo 24,5. No se ha guardado.", true); return; }
    if (typed < min || typed > max) {
      inp.setAttribute("aria-invalid", "true");
      this._priceMsg(i, `Tiene que estar entre ${this.loc(min, 2)} y ${this.loc(max, 2)} ${unit}. No se ha guardado.`, true);
      return;
    }
    const v = Math.round(typed / step) * step;
    inp.removeAttribute("aria-invalid");
    inp.value = this.loc(v, 2);
    inp._done = inp.value;
    if (v === this.num(key)) { if (this._pmsg && this._pmsg[i]) { delete this._pmsg[i]; this._render(); } return; }
    this.call("input_number", "set_value", { entity_id: this.id(key), value: v })
      .then(() => this._priceMsg(i, v !== typed ? `Guardado: ${this.loc(v, 2)} ${unit} (redondeado al paso de ${this.loc(step, 2)}).` : `Guardado: ${this.loc(v, 2)} ${unit}.`))
      .catch((e) => this._priceMsg(i, `No se pudo guardar: ${this.errMsg(e)}. Inténtalo de nuevo.`, true));
  }
}

/* ---------- Impresión ---------- */
/* Qué pide cada acción de una petición pendiente */
const ACTIONS = {
  request_print: { verb: "imprimir", yes: "Sí, imprimir", busy: "Aprobando…" },
  request_preheat: { verb: "precalentar la impresora", yes: "Sí, precalentar", busy: "Aprobando…" },
  request_resume: { verb: "reanudar la impresión", yes: "Sí, reanudar", busy: "Aprobando…" },
  request_stop: { verb: "parar la impresión", yes: "Sí, parar", busy: "Aprobando…", danger: true },
};

class CentauriImpresionCard extends CentauriBase {
  static getStubConfig() { return { prefix: "oficina_centauri_carbon_2" }; }
  getCardSize() { return 6; }
  _build() {
    const root = this.shadowRoot || this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${BASE_CSS}
      ha-card > * { min-width: 0; }
      /* Una columna: miniatura a la izquierda de los datos. Ancho (dos columnas del dashboard): miniatura grande a la izquierda. */
      /* Las áreas de la rejilla las pone _areas() con lo que se ve, para que lo oculto no deje huecos */
      .main { display: grid; gap: 14px; align-items: center; grid-template-columns: 120px minmax(0, 1fr); grid-template-areas: var(--an); }
      .main > .thumb { grid-area: thumb; } .info { grid-area: info; min-width: 0; } .main > .kpis { grid-area: kpis; } .main > .btns { grid-area: btns; }
      .main > .confirm { grid-area: confirm; } .rm { grid-area: rm; } .job { grid-area: job; min-width: 0; }
      .main > .kpis { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      @container (max-width: 560px) { .main > .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
      @container (max-width: 300px) { .main, .req { grid-template-columns: 80px minmax(0, 1fr); gap: 12px; } }
      @container (min-width: 620px) {
        .main { grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); column-gap: 20px; align-items: start;
                grid-template-areas: var(--aw); grid-template-rows: var(--rw); }
        .main > .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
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
      .file { font-weight: 500; overflow-wrap: break-word; }
      .pct { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: .875rem; color: var(--mut); margin: 8px 0 6px; }
      .pct b { color: var(--txt); font-size: 1.25rem; font-weight: 500; font-variant-numeric: tabular-nums; white-space: nowrap; }
      .pct span { text-align: right; }
      .confirm { font-size: .875rem; color: var(--ink-bad); margin: -4px 0 0; }
      .confirm:empty { display: none; }
      .confirm.neutral { color: var(--txt); }
      .btn.primary { --pri: color-mix(in srgb, var(--acc) 70%, #000); background: var(--pri); border-color: var(--pri); color: #fff; font-weight: 500; }
      .btn.primary:hover:not(:disabled) { background: color-mix(in srgb, var(--pri) 85%, #000); }

      /* Petición pendiente. Imprimir: vista completa (como la impresión, con hueco para la miniatura).
         Las demás acciones: un recuadro compacto, encima de la impresión si la hay. */
      .req { display: grid; gap: 14px; align-items: center; grid-template-columns: 120px minmax(0, 1fr); grid-template-areas: var(--an); }
      .req > .rfig { grid-area: thumb; margin: 0; display: grid; gap: 6px; align-content: start; }
      .rfig .sec { margin: 0; }
      .rfig .sec:empty { display: none; }
      /* Vista previa del agente: imagen entera, sin relleno; pixel art de 144 px, ampliado sin emborronar */
      .rthumb .pv { image-rendering: pixelated; } .rhead { grid-area: head; min-width: 0; } .rtrays { grid-area: trays; } .rsum { grid-area: sum; }
      .radj { grid-area: adj; } .rwarn { grid-area: warn; } .req > .btns { grid-area: btns; } .req > .confirm { grid-area: confirm; }
      @container (min-width: 620px) {
        .req { grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); column-gap: 20px; align-items: start;
               grid-template-areas: var(--aw); grid-template-rows: var(--rw); }
      }
      .req.compact { grid-template-columns: minmax(0, 1fr); grid-template-rows: none; grid-template-areas: var(--ac); gap: 12px;
                     padding: 12px; border-radius: var(--r); border: 1px solid color-mix(in srgb, var(--warn) 45%, transparent);
                     background: color-mix(in srgb, var(--warn) 8%, transparent); }
      .req.compact > .rfig, .req.compact .rtrays, .req.compact .radj { display: none; }
      .req.compact .rsum .sec { display: none; }
      .card.blocked .req { order: 3; }
      .who { display: flex; align-items: center; gap: 6px; font-size: .9375rem; color: var(--ink-warn); font-weight: 500; margin-bottom: 4px; }
      .who ha-icon { flex: none; }
      .rsum .kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .rsum .kpis.four { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .kpi .v small.def { display: block; margin-top: 1px; }
      @container (max-width: 400px) { .rsum .kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); } .rsum .kpi { padding: 8px 10px; } .rsum .kpi .v { font-size: 1rem; } }
      .phrase { margin: 0; font-size: .9375rem; overflow-wrap: anywhere; }
      .phrase:empty { display: none; }
      .rsum .kpis:empty { display: none; }
      .rsum .kpis:not(:empty) + .phrase { margin-top: 8px; color: var(--mut2); font-size: .875rem; }
      .rwarn { display: grid; gap: 8px; }
      .sec .hint { font-weight: 400; }
      /* Cómo acabó la última acción (rechazada, placa libre…), unos segundos */
      .outcome { border-radius: var(--r); padding: 10px 12px; display: flex; gap: 8px; align-items: center; font-size: .9375rem;
                 background: color-mix(in srgb, var(--ok) 14%, transparent); color: var(--ink-ok); outline: none; }
      .outcome:empty { display: none; }
      .rwarn:empty { display: none; }
      /* Ajustes: interruptores (fila entera pulsable) y velocidad como grupo de botones */
      .radj { display: grid; gap: 4px; }
      .opt { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; padding: 6px 12px; border-radius: var(--r);
             border: 0; background: var(--soft); color: var(--txt); font: inherit; font-size: .9375rem; text-align: left; cursor: pointer; width: 100%; }
      .opt:hover:not(:disabled) { background: color-mix(in srgb, var(--txt) 8%, transparent); }
      .opt:disabled { cursor: default; }
      .opt:disabled > span:first-child { color: var(--mut2); }
      .opt .tg { flex: none; position: relative; width: 40px; height: 24px; border-radius: 12px; background: color-mix(in srgb, var(--txt) 55%, transparent); transition: background-color .2s; }
      .opt .tg::after { content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff;
                        box-shadow: 0 1px 2px rgba(0,0,0,.3); transition: transform .2s; }
      .opt[aria-checked="true"] .tg { background: color-mix(in srgb, var(--acc) 70%, #000); }
      .opt[aria-checked="true"] .tg::after { transform: translateX(16px); }
      .opt:disabled .tg { opacity: .7; }
      .opt .st { font-size: .8125rem; color: var(--mut2); margin-left: auto; }
      .spd { padding: 6px 12px 10px; border-radius: var(--r); background: var(--soft); }
      .spd .lbl { display: block; font-size: .9375rem; margin: 4px 0 8px; }
      .seg { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; }
      @container (max-width: 440px) { .seg { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
      .seg button { min-height: 40px; border-radius: 8px; border: 1px solid color-mix(in srgb, var(--txt) 55%, transparent); background: var(--card-background-color, transparent); color: var(--txt);
                    font: inherit; font-size: .875rem; cursor: pointer; padding: 4px 6px; overflow-wrap: anywhere; }
      .seg button:hover:not(:disabled) { border-color: color-mix(in srgb, var(--txt) 75%, transparent); }
      .opt[aria-disabled="true"], .seg button[aria-disabled="true"], .btn[aria-disabled="true"] { cursor: progress; }
      .btn[aria-disabled="true"] { opacity: .7; }
      .seg button[aria-pressed="true"] { border: 2px solid var(--acc); background: color-mix(in srgb, var(--acc) 14%, transparent); color: var(--ink-acc); font-weight: 500; }
      .seg button:disabled { cursor: default; color: var(--mut2); }
      .seg button[aria-pressed="true"]:disabled { color: var(--ink-acc); }
      @media (prefers-reduced-motion: reduce) { .opt .tg, .opt .tg::after { transition: none; } }

      /* Trabajo aprobado (solo lectura) */
      .job { display: grid; gap: 8px; padding-top: 12px; border-top: 1px solid var(--line); }
      .job .sec { margin: 0; }
      .facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 8px 12px; margin: 0; }
      .facts div { min-width: 0; }
      .facts dt { font-size: .8125rem; color: var(--mut2); }
      .facts dd { margin: 0; font-size: .9375rem; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
      .facts:empty { display: none; }

      /* Retirada de la pieza */
      .rm { border-radius: var(--r); padding: 12px; display: grid; gap: 10px; background: color-mix(in srgb, var(--acc) 10%, transparent); }
      .rm.ready { background: color-mix(in srgb, var(--ok) 14%, transparent); }
      .rm.check { background: color-mix(in srgb, var(--warn) 14%, transparent); }
      .rm.check .rmt ha-icon { color: var(--ink-warn); }
      .rm .rmt { display: flex; gap: 8px; align-items: flex-start; font-weight: 500; font-size: 1rem; }
      .rm .rmt ha-icon { flex: none; --mdc-icon-size: 22px; color: var(--ink-acc); }
      .rm.ready .rmt ha-icon { color: var(--ink-ok); }
      .rm .rms { font-size: .875rem; color: var(--mut2); margin: -4px 0 0 30px; }
      .rm .rms:empty { display: none; }
      .rm .rmw { font-size: .875rem; color: var(--ink-warn); font-weight: 500; margin: 0 0 0 30px; }
      .rm .rmw:empty { display: none; }
      .rm .btns { grid-template-columns: 1fr 1fr; }
      .rm .btns.single { grid-template-columns: 1fr; }
    </style>
    <ha-card class="card">
      <div class="head"><div class="title"><ha-icon icon="mdi:printer-3d"></ha-icon><span>Impresión</span></div><span class="chipwrap"></span></div>
      <div class="notewrap"></div>
      <div class="outcome" role="status" tabindex="-1"></div>
      <section class="req" hidden aria-labelledby="rwho">
        <figure class="rfig"><div class="thumb nopic rthumb" role="img" aria-label="Sin vista previa de la pieza"><div class="ph"><ha-icon icon="mdi:image-off-outline"></ha-icon><span>Sin vista previa</span></div><div class="pv"></div></div>
          <figcaption class="sec rcap"></figcaption></figure>
        <div class="rhead"><div class="who" id="rwho"><ha-icon icon="mdi:account-clock-outline"></ha-icon><span class="whot"></span></div><div class="file rfile"></div></div>
        <div class="rtrays"><div class="sec">Bandejas cargadas que usará</div><ul class="trays ro"></ul></div>
        <div class="rsum"><div class="sec">Según el agente</div><div class="kpis"></div><p class="phrase"></p></div>
        <div class="radj"><div class="sec">Ajustes de la impresión <span class="hint">· se guardan al momento y la impresora los usa al aprobar</span></div>
          <button class="opt lev" type="button" role="switch"><span>Nivelar la cama antes de imprimir</span><span class="tg" aria-hidden="true"></span></button>
          <div class="spd" role="group" aria-labelledby="spdl"><span class="lbl" id="spdl">Velocidad</span><div class="seg"></div></div>
          <button class="opt lig" type="button" role="switch"><span>Luz de la cámara encendida al imprimir</span><span class="tg" aria-hidden="true"></span></button>
        </div>
        <div class="rwarn" aria-live="polite"></div>
        <div class="btns">
          <button class="btn reject" type="button"><ha-icon icon="mdi:close"></ha-icon><span>Rechazar</span></button>
          <button class="btn rcancel" type="button" hidden><ha-icon icon="mdi:arrow-u-left-top"></ha-icon><span>Cancelar</span></button>
          <button class="btn primary approve" type="button"><ha-icon icon="mdi:check"></ha-icon><span>Aprobar</span></button>
        </div>
        <p class="confirm rconfirm" aria-live="polite"></p>
      </section>
      <div class="main">
        <div class="thumb mthumb" role="img"><div class="ph"><ha-icon icon="mdi:cube-outline"></ha-icon><span>Sin miniatura</span></div>
          <div class="dim"></div><div class="on"></div><div class="edge"></div></div>
        <div class="info"><div class="file mfile"></div><div class="pctwrap"><div class="pct"><b class="p"></b><span class="lay"></span></div>
          <div class="bar" role="progressbar" aria-label="Progreso de la impresión" aria-valuemin="0" aria-valuemax="100"><div></div></div></div></div>
        <div class="rm" hidden>
          <div class="rmt"><ha-icon></ha-icon><span class="rmtt"></span></div>
          <p class="rms"></p>
          <p class="rmw"></p>
          <div class="btns single">
            <button class="btn mcancel" type="button" hidden><ha-icon icon="mdi:arrow-u-left-top"></ha-icon><span>Cancelar</span></button>
            <button class="btn primary removed" type="button"><ha-icon icon="mdi:hand-back-left-outline"></ha-icon><span>Pieza retirada</span></button>
          </div>
          <p class="confirm mconfirm" aria-live="polite"></p>
        </div>
        <div class="kpis mk"></div>
        <div class="btns pbtns">
          <button class="btn pause" type="button"><ha-icon icon="mdi:pause"></ha-icon><span>Pausar</span></button>
          <button class="btn resume" type="button"><ha-icon icon="mdi:play"></ha-icon><span>Reanudar</span></button>
          <button class="btn cancel" type="button" hidden><ha-icon icon="mdi:close"></ha-icon><span>No parar</span></button>
          <button class="btn danger stop" type="button"><ha-icon icon="mdi:stop"></ha-icon><span>Parar</span></button>
        </div>
        <p class="confirm pconfirm" aria-live="polite"></p>
        <div class="job" hidden><div class="sec">Trabajo aprobado</div><ul class="trays ro"></ul><dl class="facts"></dl></div>
      </div>
    </ha-card>`;
    const q = (s) => root.querySelector(s);
    this.$ = { rthumb: q(".rthumb"), rpv: q(".rthumb .pv"), rcap: q(".rcap"), card: q("ha-card"), outcome: q(".outcome"), chip: q(".chipwrap"), note: q(".notewrap"), body: q(".main"), thumb: q(".mthumb"), dim: q(".mthumb .dim"), on: q(".mthumb .on"),
               edge: q(".mthumb .edge"), file: q(".mfile"), pctwrap: q(".pctwrap"), p: q(".p"), lay: q(".lay"), barWrap: q(".bar"), bar: q(".bar > div"), kpis: q(".mk"),
               btns: q(".pbtns"), pause: q(".pause"), resume: q(".resume"), cancel: q(".cancel"), stop: q(".stop"), stopTxt: q(".stop span"), confirm: q(".pconfirm"),
               job: q(".job"), jobTrays: q(".job .trays"), facts: q(".facts"),
               req: q(".req"), whot: q(".whot"), rfile: q(".rfile"), rtrays: q(".rtrays .trays"), rkpis: q(".rsum .kpis"), phrase: q(".phrase"), radj: q(".radj"),
               lev: q(".lev"), lig: q(".lig"), seg: q(".seg"), rwarn: q(".rwarn"), rbtns: q(".req > .btns"), reject: q(".reject"), rcancel: q(".rcancel"), approve: q(".approve"),
               approveTxt: q(".approve span"), rconfirm: q(".rconfirm"),
               rm: q(".rm"), rmIcon: q(".rmt ha-icon"), rmt: q(".rmtt"), rms: q(".rms"), rmw: q(".rmw"), rmBtns: q(".rm .btns"), mcancel: q(".mcancel"), removed: q(".removed"),
               removedTxt: q(".removed span"), mconfirm: q(".mconfirm") };
    this.$.pause.addEventListener("click", () => this._send("pause"));
    this.$.resume.addEventListener("click", () => this._send("resume"));
    this.$.stop.addEventListener("click", () => this._confirmOr("stop", () => { this._disarm(); this._send("stop"); }));
    this.$.approve.addEventListener("click", () => { if (!this._deciding) this._confirmOr("approve", () => this._decide("approve")); });
    this.$.reject.addEventListener("click", () => { if (!this._deciding) this._decide("reject"); });
    this.$.removed.addEventListener("click", () => { if (!this._removing) this._confirmOr("removed", () => this._partRemoved()); });
    for (const b of [this.$.cancel, this.$.rcancel, this.$.mcancel]) b.addEventListener("click", () => this._disarm());
    this.$.lev.addEventListener("click", () => this._toggle("jobLeveling"));
    this.$.lig.addEventListener("click", () => this._toggle("jobLight"));
    this.$.seg.addEventListener("click", (e) => { const b = e.target.closest("button[data-opt]"); if (b) this._speed(b.dataset.opt); });
    this.shadowRoot.addEventListener("keydown", (e) => { if (e.key === "Escape" && this._armed) this._disarm(); });
    this._busy = {};
    this._built = true;
  }

  /* Rejilla con solo las áreas visibles: en estrecho, la miniatura junto a la primera y el resto debajo a todo
     el ancho; en ancho (≥ 620 px), la miniatura a la izquierda y todo lo demás en la columna derecha. */
  _areas(el, first, rest) {
    const vis = rest.filter(([, node]) => node && !node.hidden && !(node.matches(".confirm") && !node.textContent)).map(([a]) => a);
    el.style.setProperty("--an", [`"thumb ${first}"`, ...vis.map((a) => `"${a} ${a}"`)].join(" "));
    el.style.setProperty("--aw", [`"thumb ${first}"`, ...vis.map((a) => `"thumb ${a}"`)].join(" "));
    el.style.setProperty("--rw", vis.length ? `repeat(${vis.length}, auto) 1fr` : "auto 1fr");
    el.style.setProperty("--ac", [first, ...vis].map((a) => `"${a}"`).join(" "));
  }
  /* Petición pendiente de HA: script de aprobación en marcha e input_text "id|agente|acción" */
  _request() {
    if (this.raw("approval") !== "on") return null;
    const [rid, agent, action] = this.text("pending").split("|").map((x) => x.trim());
    if (!rid || !action) return null;
    return { rid, agent: agent || "", action, file: this.text("pendingFile"), trays: this.text("pendingTrays"), summary: this.text("pendingSummary") };
  }
  /* Trabajo aprobado (congelado). Si el fichero que imprime no es el del trabajo (p. ej., lanzado desde la
     pantalla de la impresora), no se enseña: sería el de una impresión anterior. */
  _job() {
    const trays = this.text("jobTrays"), summary = this.text("jobSummary");
    if (!trays && !summary) return null;
    const sum = this.parseSummary(summary);
    const cur = this.has("file") ? String(this.raw("file")).trim() : "";
    if (cur && sum.file && cur !== sum.file) return null;
    return { trays: this.parseTrays(trays), sum };
  }

  _render() {
    if (!this._hass || !this._config) return;
    if (!this._built) this._build();
    const s = this.status();
    const now = Date.now();
    if (this._pending && (s !== this._pending.from || now > this._pending.until)) this._pending = null;
    if (this._sendError && s !== this._sendError.from) this._sendError = null;
    for (const k of Object.keys(this._busy)) if (this.raw(k) !== this._busy[k].from || now > this._busy[k].until) delete this._busy[k];

    const req = this._request();
    // La petición que se estaba decidiendo ya no está: HA la ha resuelto. Se dice cómo acabó unos segundos.
    if (this._deciding && (!req || req.rid !== this._deciding.rid)) {
      this._setOutcome(this._deciding.decision === "approve" ? "Aprobación enviada: HA ha cerrado la petición." : "Petición rechazada.");
      this._deciding = null;
    }
    if (this._deciding && now > this._deciding.until) this._deciding = null;
    if (this._decideError && (!req || req.rid !== this._decideError.rid)) this._decideError = null;

    const connected = !this.missing() && !this.offline();
    const phase = this.raw("jobPhase");
    const running = ACTIVE.includes(s) || s === "error" || !!this._pending;
    // Fase de retirada (enfriando o lista para retirar): manda sobre «error» o «complete» de la impresora,
    // pero no sobre una impresión que esté en marcha.
    const removal = REMOVAL.includes(phase) && !ACTIVE.includes(s);
    const printView = connected && running && !removal;
    const showBody = printView || removal;
    if (!removal && this._removing) { this._setOutcome("Placa libre: ya se puede imprimir otra vez."); this._removing = null; }
    const outcome = this._outcome && now < this._outcome.until ? this._outcome.text : "";
    if (!removal && this._removeError) this._removeError = null;

    // Se oculta solo si no hay nada que enseñar: ni impresión, ni retirada pendiente, ni petición (salvo show_idle o el editor de HA)
    const idle = connected && !showBody && !req && !outcome;
    const hide = idle && !this._config.show_idle && !this.preview;
    this.hidden = hide;
    this.style.display = hide ? "none" : "";

    this.$.chip.innerHTML = removal ? this._resultChip()
      : req && !printView ? `<span class="chip warn">Pendiente de OK</span>` : this.statusChip();

    // Cómo acabó la última decisión o la retirada (región role="status")
    if (this.$.outcome.textContent !== outcome) {
      // Si el mensaje se va con la tarjeta aún visible (tras aprobar) y tenía el foco, pasa al primer control útil
      const hadFocus = !outcome && this.shadowRoot.activeElement === this.$.outcome;
      this.$.outcome.textContent = outcome;
      if (hadFocus) this._refocusAfterOutcome = true;
    }

    // Avisos generales (en la retirada también, para ver la causa de un error)
    const err = printView || removal ? this.errorText() : "";
    const VERB = { pause: "pausar", resume: "reanudar", stop: "parar" };
    const se = this._sendError;
    let note = "";
    if (this.missing() && !removal) note = this.missingNote();
    else if (this.offline() && !removal) note = `<div class="note"><ha-icon icon="mdi:lan-disconnect"></ha-icon><span>Sin conexión con la impresora.</span></div>`;
    else if (!showBody && !req && !outcome) note = `<div class="note"><ha-icon icon="mdi:printer-3d-off"></ha-icon><span>No hay ninguna impresión en marcha.</span></div>`;
    note += (err ? `<div class="alert" role="alert"><ha-icon icon="mdi:alert-circle"></ha-icon><span>${this.esc(err)}</span></div>` : "") +
      (se && printView ? `<div class="alert" role="alert"><ha-icon icon="mdi:alert-circle"></ha-icon>
        <span>No se pudo ${VERB[se.key]}: ${this.esc(se.msg)}. Inténtalo de nuevo.</span></div>` : "");
    this.$.note.innerHTML = note;

    this._renderRequest(req, { compact: !!req && (req.action !== "request_print" || printView || removal), blocked: removal });
    this.$.card.classList.toggle("blocked", removal);
    this.$.body.hidden = !showBody;
    if (showBody) this._renderBody(s, removal);

    // Una confirmación abierta se cierra si lo que confirmaba ya no está
    if (this._armed === "stop" && !(printView && (ACTIVE.includes(s) || s === "error"))) this._disarm();
    if (this._armed === "approve" && (!req || req.rid !== this._armedRid || !!this._deciding || removal)) this._disarm();
    if (this._armed === "removed" && !removal) this._disarm();
    if (this._refocusAfterOutcome) {
      this._refocusAfterOutcome = false;
      const first = [...this.shadowRoot.querySelectorAll("button")].find((b) => !b.disabled && b.getAttribute("aria-disabled") !== "true" && b.offsetParent !== null);
      if (first) first.focus();
    }
    if (outcome && this._outcome.focus) {
      // El botón pulsado ha desaparecido: el foco pasa al mensaje para no caer al principio de la página
      this._outcome.focus = false;
      const a = this.shadowRoot.activeElement;
      if (!a || a.closest("[hidden]") || a.disabled) this.$.outcome.focus();
    }
  }

  _setOutcome(text) {
    const inCard = !!this.shadowRoot.activeElement;
    this._outcome = { text, until: Date.now() + 5000, focus: inCard };
    clearTimeout(this._ot);
    this._ot = setTimeout(() => this._render(), 5100);
  }
  /* Error de HA al decidir, en castellano; «Inténtalo de nuevo» solo si puede ser pasajero */
  _decideErrorText(e) {
    const verb = { approve: "aprobar", reject: "rechazar" }[e.decision] || "cambiar el ajuste";
    if (/not_owner/i.test(e.msg)) return "Solo la persona autorizada puede decidir esta petición.";
    if (/plate_occupied/i.test(e.msg)) return "Hay una pieza en la placa: retírala primero.";
    return `No se pudo ${verb}: ${e.msg}. Inténtalo de nuevo.`;
  }
  _resultChip() {
    const r = this.text("jobResult");
    if (r === "stopped") return `<span class="chip warn">Parada</span>`;
    if (r === "error") return `<span class="chip bad">Acabó con error</span>`;
    if (r === "complete") return `<span class="chip ok">Terminada</span>`;
    return `<span class="chip">Acabó</span>`;   // resultado desconocido: sin calificar
  }

  /* ----- Petición pendiente ----- */
  _renderRequest(req, { compact, blocked }) {
    const $ = this.$;
    $.req.hidden = !req;
    if (!req) return;
    const A = ACTIONS[req.action] || { verb: `«${req.action}»`, yes: "Sí, aprobar", busy: "Aprobando…" };
    const isPrint = req.action === "request_print";
    $.req.classList.toggle("compact", compact);
    const agent = req.agent ? req.agent.charAt(0).toUpperCase() + req.agent.slice(1) : "Un agente";
    $.whot.textContent = `${agent} pide ${A.verb}`;
    $.rfile.innerHTML = this.fileHtml(req.file);
    // Vista previa que aporta el agente (opcional): solo en imprimir, si la entidad existe y la imagen carga
    // Solo con la petición de imprimir a la vista; una imagen de menos de 16 px (el 1×1 de «vacía») no cuenta
    const pv = !compact && isPrint ? this._probe("pendingThumb", req.rid, { min: 16, bust: true }) : null;
    $.rthumb.classList.toggle("nopic", !pv);
    $.rpv.style.backgroundImage = pv ? `url("${pv}")` : "none";
    $.rthumb.setAttribute("aria-label", pv ? "Vista previa de la pieza, según el agente" : "Sin vista previa de la pieza");
    $.rcap.textContent = pv ? "Según el agente" : "";
    $.rfile.hidden = !req.file;

    // Bandejas (las cargadas de verdad, según HA)
    const trays = this.parseTrays(req.trays);
    const th = trays.length ? this.trayList(trays) : `<li class="muted">HA no ha indicado bandejas.</li>`;
    if ($.rtrays._h !== th) { $.rtrays.innerHTML = th; $.rtrays._h = th; }

    // Resumen según el agente: en print, tiempo, filamento y coste; en las demás, una frase
    const sum = this.parseSummary(req.summary);
    const k = [];
    if (sum.time) k.push(["mdi:timer-outline", "Tiempo", this.approxTxt(sum.time, this.minutes(sum.time.v))]);
    if (sum.grams) k.push(["mdi:weight-gram", "Filamento", this.approxTxt(sum.grams, `${this.loc(sum.grams.v, 1)} g`)]);
    if (sum.cost) k.push(["mdi:currency-eur", "Coste", this.approxTxt(sum.cost, `${this.loc(sum.cost.v, 2, 2)} €`)]);
    const kh = k.map(([i, l, v]) => [i, l, this.esc(v)]);
    if (sum.removal) kh.push(["mdi:hand-back-left-outline", "Retirar con la cama", `bajo ${this.esc(this.loc(sum.removal.v, 1))} °C${sum.removal.def ? '<small class="def">por defecto</small>' : ""}`]);
    $.rkpis.innerHTML = this.kpis(kh);
    $.rkpis.classList.toggle("four", kh.length === 4);
    const adjKeys = /^(nivelado|velocidad|luz)$/i;
    const extra = [...sum.pairs.filter(([kk]) => !(isPrint && adjKeys.test(kk))).map(([kk, v]) => `${kk}: ${v}`), ...sum.rest];
    if (!isPrint && sum.file && sum.file !== req.file) extra.unshift(sum.file);
    $.phrase.textContent = extra.join(" · ");

    // Ajustes (solo en print; deshabilitados para quien no decide o mientras se decide)
    const can = this.canDecide();
    $.radj.hidden = !isPrint;
    if (isPrint) {
      // Con Aprobar pendiente de confirmar, los ajustes no se tocan: la confirmación nombra los que se aplicarán
      const lock = !can || !!this._deciding || this._armed === "approve";
      this._switch($.lev, "jobLeveling", lock);
      this._switch($.lig, "jobLight", lock);
      this._renderSpeed(lock);
    }

    // Avisos: placa ocupada, error al decidir, quién decide
    const w = [];
    if (blocked) w.push(`<div class="alert"><ha-icon icon="mdi:alert"></ha-icon><span>Hay una pieza en la placa: HA rechazará esta petición hasta que la retires.</span></div>`);
    if (this._decideError) w.push(`<div class="alert" role="alert"><ha-icon icon="mdi:alert-circle"></ha-icon>
      <span>${this.esc(this._decideErrorText(this._decideError))}</span></div>`);
    if (!can) w.push(`<div class="note"><ha-icon icon="mdi:account-lock-outline"></ha-icon><span>Esta petición la aprueba o rechaza otra persona.</span></div>`);
    const wh = w.join("");
    if ($.rwarn._h !== wh) { $.rwarn.innerHTML = wh; $.rwarn._h = wh; }

    // Botones
    $.rbtns.hidden = !can;
    const armed = this._armed === "approve";
    const d = this._deciding && this._deciding.decision;
    $.reject.hidden = armed;
    $.rcancel.hidden = !armed;
    // Mientras HA decide: aria-disabled (el foco se queda en el botón y luego pasa al mensaje de cómo acabó)
    $.reject.setAttribute("aria-disabled", String(!!d));
    $.approve.setAttribute("aria-disabled", String(!!d));
    $.approve.disabled = blocked;
    $.reject.lastElementChild.textContent = d === "reject" ? "Rechazando…" : "Rechazar";
    $.approveTxt.textContent = d === "approve" ? A.busy : armed ? A.yes : "Aprobar";
    $.approve.classList.toggle("primary", !A.danger);
    $.approve.classList.toggle("danger", !!A.danger);
    $.approve.classList.toggle("armed", armed && !!A.danger);
    $.rconfirm.textContent = armed ? this._approveText(req) : "";
    $.rconfirm.classList.toggle("neutral", !A.danger);
    const sumEmpty = !kh.length && !extra.length;
    $.req.querySelector(".rsum").hidden = sumEmpty;
    this._areas($.req, "head", [["trays", compact ? null : $.req.querySelector(".rtrays")], ["sum", $.req.querySelector(".rsum")], ["adj", compact ? null : $.radj],
      ["warn", $.rwarn.innerHTML ? $.rwarn : null], ["btns", $.rbtns], ["confirm", $.rconfirm]]);
  }
  _approveText(req) {
    const f = req.file ? `«${req.file}»` : "";
    switch (req.action) {
      case "request_print": {
        const lev = this.raw("jobLeveling") === "on" ? "con nivelado" : "sin nivelado";
        const sp = this.raw("jobSpeed"), spd = sp && !NO_VALUE.includes(sp) ? `velocidad ${SPEED[sp] || sp}` : "";
        const li = this.raw("jobLight") === "on" ? "luz encendida" : "luz apagada";
        return `¿Imprimir ${f || "el fichero"} (${[lev, spd, li].filter(Boolean).join(", ")})? Empieza en cuanto confirmes.`;
      }
      case "request_preheat": return "¿Precalentar la impresora?";
      case "request_resume": return `¿Reanudar ${f || "la impresión"}?`;
      case "request_stop": return `¿Parar ${f || "la impresión"}? No se puede reanudar después.`;
      default: return "¿Aprobar la petición?";
    }
  }
  _switch(btn, key, lock) {
    const v = this.raw(key);
    const exists = !!this.st(key) && v !== "unavailable";
    btn.hidden = !exists;
    btn.setAttribute("aria-checked", String(v === "on"));
    // Mientras HA confirma el cambio: aria-disabled (no disabled), para que el foco no se pierda
    const busy = !!this._busy[key];
    btn.disabled = lock;
    btn.setAttribute("aria-disabled", String(busy));
    btn.setAttribute("aria-busy", String(busy));
  }
  _renderSpeed(lock) {
    const st = this.st("jobSpeed");
    const wrap = this.$.seg.parentElement;
    wrap.hidden = !st || st.state === "unavailable";
    if (wrap.hidden) return;
    const opts = Array.isArray(st.attributes.options) && st.attributes.options.length ? st.attributes.options : Object.keys(SPEED);
    const sig = opts.join("|");
    if (this.$.seg._sig !== sig) {
      this.$.seg.innerHTML = opts.map((o) => `<button type="button" data-opt="${this.esc(o)}">${this.esc(SPEED[o] || o)}</button>`).join("");
      this.$.seg._sig = sig;
    }
    const busy = !!this._busy.jobSpeed;
    this.$.seg.querySelectorAll("button").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.opt === st.state));
      b.disabled = lock;
      b.setAttribute("aria-disabled", String(busy));
    });
  }
  _toggle(key) {
    if (this._busy[key] || this._armed === "approve") return;
    const from = this.raw(key);
    this._busy[key] = { from, until: Date.now() + 5000 };
    this._render();
    this.call("input_boolean", from === "on" ? "turn_off" : "turn_on", { entity_id: this.id(key) })
      .catch((e) => { delete this._busy[key]; this._decideError = { decision: "adjust", rid: (this._request() || {}).rid, msg: this.errMsg(e) }; this._render(); });
    setTimeout(() => this._render(), 5100);
  }
  _speed(option) {
    if (option === this.raw("jobSpeed") || this._busy.jobSpeed || this._armed === "approve") return;
    this._busy.jobSpeed = { from: this.raw("jobSpeed"), until: Date.now() + 5000 };
    this._render();
    this.call("input_select", "select_option", { entity_id: this.id("jobSpeed"), option })
      .catch((e) => { delete this._busy.jobSpeed; this._decideError = { decision: "adjust", rid: (this._request() || {}).rid, msg: this.errMsg(e) }; this._render(); });
    setTimeout(() => this._render(), 5100);
  }
  _decide(decision) {
    const req = this._request();
    if (!req || this._deciding) return;
    // Al aprobar se usa el id que se estaba confirmando: si la petición ha cambiado entre medias, no se aprueba otra
    const rid = decision === "approve" ? this._armedRid : req.rid;
    this._disarm();
    if (!rid || rid !== req.rid) return;
    this._decideError = null;
    this._deciding = { decision, rid, until: Date.now() + 15000 };
    this._render();
    const [domain, service] = this.id("decide").split(".");
    this.call(domain, service, { rid, decision }).catch((e) => {
      this._deciding = null;
      this._decideError = { decision, rid, msg: this.errMsg(e) };
      this._render();
    });
    setTimeout(() => this._render(), 15100);
  }

  /* ----- Confirmaciones (Parar, Aprobar, Pieza retirada): primer clic pide confirmación, el segundo la da ----- */
  _confirmOr(kind, run) {
    if (this._armed !== kind) {
      this._disarm();
      const req = this._request();
      if (kind === "approve" && !req) return;
      this._armed = kind;
      this._armedAt = Date.now();
      this._armedRid = req && req.rid;
      this._armText = kind === "approve" ? this._approveText(req)
        : kind === "removed" ? this._removedText()
        : this.has("file") ? `¿Parar «${this.raw("file")}»? No se puede reanudar después.` : "¿Parar la impresión? No se puede reanudar después.";
      this._t = setTimeout(() => this._disarm(), kind === "stop" ? 6000 : 10000);
      this._render();
      this._cancelOf(kind).focus();   // el foco, en la opción segura
      return;
    }
    if (Date.now() - this._armedAt < 600) return;   // un doble clic no confirma
    run();
  }
  _removedText() {
    const bed = this.num("bed"), lim = this.num("jobRemovalBed");
    const hot = this.raw("jobPhase") === "cooling";
    return hot && bed !== null && lim !== null
      ? `La cama aún está a ${Math.round(bed)} °C (se retira por debajo de ${Math.round(lim)} °C). ¿Has retirado ya la pieza y la placa está libre?`
      : "¿Has retirado la pieza y la placa está libre? Después HA ya deja imprimir otra vez.";
  }
  _cancelOf(kind) { return { stop: this.$.cancel, approve: this.$.rcancel, removed: this.$.mcancel }[kind]; }
  _mainOf(kind) { return { stop: this.$.stop, approve: this.$.approve, removed: this.$.removed }[kind]; }
  _disarm() {
    if (!this.$ || !this._armed) return;
    clearTimeout(this._t);
    const kind = this._armed;
    const refocus = this.shadowRoot.activeElement === this._cancelOf(kind);
    this._armed = null;
    this._render();
    if (refocus && !this._mainOf(kind).disabled) this._mainOf(kind).focus();
  }

  /* ----- Impresión en marcha o pieza por retirar ----- */
  _renderBody(s, removal) {
    const $ = this.$;
    this._fill(this._cover(), s, removal);
    $.file.innerHTML = this.fileHtml(this.has("file") ? this.raw("file") : (this._job() || { sum: {} }).sum.file || "Sin fichero");
    $.pctwrap.hidden = removal;
    const pct = this.num("progress");
    $.p.textContent = pct !== null ? `${Math.round(pct)} %` : "—";
    $.bar.style.width = `${Math.max(0, Math.min(100, pct || 0))}%`;
    $.barWrap.setAttribute("aria-valuenow", String(Math.round(pct || 0)));
    $.lay.textContent = this.has("layers") && this.num("layers") > 0 ? `Capa ${this.raw("layer")} de ${this.raw("layers")}` : "";
    $.kpis.innerHTML = this.kpis(removal ? [
      ["mdi:timer-outline", "Ha tardado", this.esc(this.dur("elapsed"))],
      ["mdi:layers-triple", "Capas", this.has("layers") && this.num("layers") > 0 ? `${this.esc(this.raw("layer"))}<small> / ${this.esc(this.raw("layers"))}</small>` : "—"],
      ["mdi:flag-checkered", "Terminó", this.esc(this._end())],
      ["mdi:weight-gram", "Filamento", this.esc(this._grams())],
    ] : [
      ["mdi:timer-outline", "Llevamos", this.esc(this.dur("elapsed"))],
      ["mdi:progress-clock", "Queda", this.esc(this.dur("remaining"))],
      ["mdi:flag-checkered", "Termina", this.esc(this._end())],
      ["mdi:weight-gram", "Filamento", this.esc(this._grams())],
    ]);
    this._renderJob();
    this._renderRemoval(removal);

    // Pausar / reanudar / parar (no en la retirada)
    $.btns.hidden = removal;
    if (removal) { $.confirm.textContent = ""; this._bodyAreas(); return; }
    const active = ACTIVE.includes(s);
    const paused = PAUSED.includes(s);
    const pend = this._pending && this._pending.key;
    const armed = this._armed === "stop";
    $.pause.hidden = paused || armed;
    $.resume.hidden = !paused || armed;
    $.cancel.hidden = !armed;
    $.pause.disabled = !!pend || !active || this.raw("pause") === "unavailable";
    $.resume.disabled = !!pend || s === "pausing" || this.raw("resume") === "unavailable";
    $.pause.lastElementChild.textContent = pend === "pause" ? "Pausando…" : "Pausar";
    $.resume.lastElementChild.textContent = pend === "resume" ? "Reanudando…" : "Reanudar";
    const canStop = active || s === "error";   // en error también se puede parar (con confirmación)
    $.stop.disabled = !canStop || this.raw("stop") === "unavailable" || pend === "stop";
    $.stop.classList.toggle("armed", armed);
    $.stopTxt.textContent = pend === "stop" ? "Parando…" : armed ? "Sí, parar" : "Parar";
    $.confirm.textContent = armed ? this._armText : "";
    this._bodyAreas();
  }
  _bodyAreas() {
    const $ = this.$;
    this._areas($.body, "info", [["rm", $.rm], ["kpis", $.kpis], ["btns", $.btns], ["confirm", $.confirm], ["job", $.job]]);
  }
  /* Gramos del sensor de filamento, con su unidad (la integración no siempre la trae) */
  _grams() {
    const v = this.num("filament");
    if (v === null) return "—";
    const u = (this.st("filament").attributes || {}).unit_of_measurement || "g";
    return `${this.loc(v, 1)} ${u}`;
  }
  _renderJob() {
    const job = this._job();
    this.$.job.hidden = !job;
    if (!job) return;
    const th = this.trayList(job.trays);
    this.$.jobTrays.hidden = !job.trays.length;
    if (this.$.jobTrays._h !== th) { this.$.jobTrays.innerHTML = th; this.$.jobTrays._h = th; }
    const { sum } = job;
    const f = [];
    if (sum.time) f.push(["Tiempo previsto", this.approxTxt(sum.time, this.minutes(sum.time.v))]);
    if (sum.grams) f.push(["Filamento previsto", this.approxTxt(sum.grams, `${this.loc(sum.grams.v, 1)} g`)]);
    if (sum.cost) f.push(["Coste previsto", this.approxTxt(sum.cost, `${this.loc(sum.cost.v, 2, 2)} €`)]);
    if (sum.removal) f.push(["Retirar con la cama", `bajo ${this.loc(sum.removal.v, 1)} °C${sum.removal.def ? " (por defecto)" : ""}`]);
    const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
    for (const [k, v] of sum.pairs) f.push([cap(k), /^velocidad$/i.test(k) ? SPEED[v] || v : cap(v)]);
    if (sum.rest.length) f.push(["Además", sum.rest.join(" · ")]);
    this.$.facts.innerHTML = f.map(([k, v]) => `<div><dt>${this.esc(k)}</dt><dd>${this.esc(v)}</dd></div>`).join("");
  }
  _renderRemoval(removal) {
    const $ = this.$;
    $.rm.hidden = !removal;
    if (!removal) return;
    const phase = this.raw("jobPhase"), ready = phase === "ready_to_remove";
    const bed = this.num("bed"), lim = this.num("jobRemovalBed");
    const t = (v) => `${Math.round(v)} °C`;
    const r = this.text("jobResult");
    $.rm.classList.toggle("ready", ready && r === "complete");
    $.rm.classList.toggle("check", ready && r !== "complete");
    $.removed.classList.toggle("primary", ready);
    $.rmIcon.setAttribute("icon", ready ? "mdi:check-circle-outline" : "mdi:thermometer-chevron-down");
    if (ready) {
      $.rmt.textContent = "Lista para retirar";
      $.rms.textContent = bed !== null ? `Cama a ${t(bed)}.` : "";
    } else {
      $.rmt.textContent = bed !== null && lim !== null ? `Enfriando: cama ${t(bed)} → sacar por debajo de ${t(lim)}`
        : lim !== null ? `Enfriando: sacar por debajo de ${t(lim)}` : "Enfriando la cama";
      $.rms.textContent = "Espera a que la cama se enfríe para despegar la pieza sin forzarla.";
    }
    $.rmw.textContent = r === "stopped" ? "Se paró antes de acabar: revisa y limpia la placa."
      : r === "error" ? "Acabó con un error: revisa y limpia la placa."
      : r === "complete" ? "" : "No consta cómo acabó: revisa y limpia la placa.";
    // «Pieza retirada»: mismas personas que Aprobar
    const can = this.canDecide();
    const armed = this._armed === "removed";
    $.rmBtns.hidden = !can || !this.st("partRemoved");
    $.rmBtns.classList.toggle("single", !armed);
    $.mcancel.hidden = !armed;
    $.removed.setAttribute("aria-disabled", String(!!this._removing));
    $.removedTxt.textContent = this._removing ? "Avisando a HA…" : armed ? "Sí, ya está retirada" : "Pieza retirada";
    $.mconfirm.classList.toggle("neutral", ready);
    $.mconfirm.textContent = armed ? this._removedText()
      : this._removeError ? `No se pudo avisar a HA: ${this._removeError}. Inténtalo de nuevo.` : "";
  }
  _partRemoved() {
    this._disarm();
    this._removeError = null;
    this._removing = { until: Date.now() + 15000 };
    this._render();
    const [domain, service] = this.id("partRemoved").split(".");
    this.call(domain, service, {}).catch((e) => { this._removing = null; this._removeError = this.errMsg(e); this._render(); });
    setTimeout(() => { if (this._removing && Date.now() > this._removing.until) { this._removing = null; this._render(); } }, 15100);
  }

  /* Relleno por capas: la miniatura se parte en total_layers franjas y se colorean, de abajo arriba,
     las ya impresas (hasta current_layer). Preparándose (activa y sin capa todavía) o terminada: completa. */
  _fill(pic, s, done) {
    const total = this.num("layers"), layer = this.num("layer");
    const known = !done && total > 0 && layer !== null && layer > 0;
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
  /* URL de la miniatura de la impresión. La integración solo rellena la imagen cuando alguien la pide, así
     que con el estado en «unknown» y entity_picture presente la tarjeta la pide igualmente (precarga).
     Solo se llama con la impresión o la retirada a la vista. */
  _cover() {
    const cover = this.st("cover");
    if (cover && !NO_VALUE.includes(cover.state) && cover.attributes && cover.attributes.entity_picture) return cover.attributes.entity_picture;
    return this._probe("cover", this.raw("layer"));
  }
  /* Precarga de la imagen de una entidad image.*: devuelve su URL si ya ha cargado y null mientras carga, si
     ha fallado o si es más pequeña que `min` px (HA «vacía» la vista previa con un PNG transparente de 1×1).
     Tras un fallo se vuelve a intentar como pronto a los 30 s o al cambiar `retry` (la capa o la petición) o la
     URL, siempre al repintar (sin temporizadores). Sin la entidad o sin entity_picture no pide nada.
     Con `bust`, la URL lleva además el estado de la entidad (su última actualización) y `retry`, para que una
     imagen nueva con la misma URL no salga de la caché del navegador. */
  _probe(key, retry, { min = 0, bust = false } = {}) {
    const e = this.st(key);
    let url = e && e.attributes && e.attributes.entity_picture;
    if (!url || e.state === "unavailable") return null;
    if (bust && !url.startsWith("data:")) url += `${url.includes("?") ? "&" : "?"}v=${encodeURIComponent(`${e.state}|${retry}`)}`;
    this._probes = this._probes || new Map();
    let p = this._probes.get(url);
    if (p && p.ok) return p.small ? null : url;
    if (p && (p.ok === null || (Date.now() - p.at < 30000 && p.retry === retry))) return null;   // cargando, o falló hace poco
    if (this._probes.size > 8) this._probes.clear();   // la URL cambia con el token de HA
    p = { ok: null, at: Date.now(), retry };
    this._probes.set(url, p);
    const img = new Image();
    img.onload = () => { p.ok = true; p.small = img.naturalWidth < min || img.naturalHeight < min; if (this._hass) this._render(); };
    img.onerror = () => { p.ok = false; p.at = Date.now(); };
    img.src = url;
    return null;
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
    const from = this.status();
    this._sendError = null;
    this._pending = { key, from, until: Date.now() + 15000 };
    this._render();
    // El error se guarda en el estado de la tarjeta para que lo pinte _render (y sobreviva a los siguientes)
    Promise.resolve().then(() => this.press(key)).catch((e) => {
      this._pending = null;
      this._sendError = { key, from, msg: this.errMsg(e) };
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
    const lang = this.lang();
    const time = d.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" });
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const days = Math.round((day(d) - day(new Date())) / 86400000);
    if (days === 0) return time;
    if (days === 1) return `mañana ${time}`;
    if (days === -1) return `ayer ${time}`;
    return `${d.toLocaleDateString(lang, { day: "numeric", month: "short" })} ${time}`;
  }
}

customElements.define("centauri-estado-card", CentauriEstadoCard);
customElements.define("centauri-canvas-card", CentauriCanvasCard);
customElements.define("centauri-impresion-card", CentauriImpresionCard);

window.customCards = window.customCards || [];
window.customCards.push(
  { type: "centauri-estado-card", name: "Centauri · Estado", description: "Cámara y datos principales de la Centauri Carbon 2" },
  { type: "centauri-canvas-card", name: "Centauri · CANVAS", description: "Bandejas A1–A4 con su color, material y precio" },
  { type: "centauri-impresion-card", name: "Centauri · Impresión", description: "Impresión en curso, peticiones pendientes de OK y retirada de la pieza" },
);
console.info(`%c CENTAURI-CARD %c ${CENTAURI_VERSION} `, "background:#3f51b5;color:#fff", "background:#ddd;color:#000");
