/* Dashboard kit: theme, CSV in/out, number formats, chart styling, tables, small UI helpers.
   Plain JavaScript, no build step. Works with Chart.js 4 (assets/vendor/chart.umd.min.js). */
(function (global) {
  "use strict";

  const Kit = {};

  // ---------------------------------------------------------------- theme
  function storedTheme() {
    try { return localStorage.getItem("theme"); } catch (e) { return null; }
  }
  Kit.theme = function () { return document.documentElement.dataset.theme === "dark" ? "dark" : "light"; };
  Kit.setTheme = function (mode) {
    document.documentElement.dataset.theme = mode;
    try { localStorage.setItem("theme", mode); } catch (e) { /* storage not available */ }
    document.dispatchEvent(new CustomEvent("themechange", { detail: mode }));
  };
  Kit.initTheme = function (button) {
    if (!document.documentElement.dataset.theme) {
      const saved = storedTheme();
      const prefersDark = global.matchMedia && global.matchMedia("(prefers-color-scheme: dark)").matches;
      document.documentElement.dataset.theme = saved || (prefersDark ? "dark" : "light");
    }
    if (button) {
      const paint = () => {
        button.innerHTML = Kit.theme() === "dark" ? ICONS.sun : ICONS.moon;
        button.setAttribute("aria-label", Kit.theme() === "dark" ? "Switch to light mode" : "Switch to dark mode");
      };
      paint();
      button.addEventListener("click", () => { Kit.setTheme(Kit.theme() === "dark" ? "light" : "dark"); paint(); });
    }
  };

  const ICONS = {
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v12M7 11l5 5 5-5M4 20h16"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="width:18px;height:18px;flex:none;color:var(--accent-ink)"><circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7.5v.5"/></svg>',
    reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
    github: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5a11.5 11.5 0 0 0-3.6 22.4c.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0c2.2-1.5 3.2-1.2 3.2-1.2.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.2c0 .3.2.7.8.6A11.5 11.5 0 0 0 12 .5z"/></svg>'
  };
  Kit.icon = (name) => ICONS[name] || "";

  // ---------------------------------------------------------------- colours
  Kit.colors = function () {
    const css = getComputedStyle(document.documentElement);
    const v = (name) => css.getPropertyValue(name).trim();
    return {
      ink: v("--ink"), ink2: v("--ink-2"), ink3: v("--ink-3"), line: v("--line"), axis: v("--axis"),
      surface: v("--surface"), surface2: v("--surface-2"), ring: v("--ring"), accent: v("--accent"),
      series: [1, 2, 3, 4, 5, 6, 7, 8].map((i) => v("--s" + i)),
      muted: v("--muted"), mid: v("--mid"), good: v("--good"), goodInk: v("--good-ink"), bad: v("--bad"),
      badInk: v("--bad-ink"), dark: Kit.theme() === "dark",
    };
  };
  Kit.alpha = function (hex, a) {
    const h = hex.replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  };
  /** Mix two hex colours: t = 0 gives a, t = 1 gives b. */
  Kit.mix = function (a, b, t) {
    const p = (h) => { const n = parseInt(h.replace("#", ""), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    const x = p(a), y = p(b);
    const c = x.map((xi, i) => Math.round(xi + (y[i] - xi) * t));
    return "#" + c.map((ci) => ci.toString(16).padStart(2, "0")).join("");
  };

  // ---------------------------------------------------------------- formats
  const SYMBOLS = { USD: "$", GBP: "£", EUR: "€" };
  Kit.fmt = {
    num(v, d = 0) {
      if (v === null || v === undefined || !isFinite(v)) return "–";
      return Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
    },
    compact(v, d = 1) {
      if (v === null || v === undefined || !isFinite(v)) return "–";
      const a = Math.abs(v), s = v < 0 ? "-" : "";
      if (a >= 1e12) return s + (a / 1e12).toFixed(d) + "T";
      if (a >= 1e9) return s + (a / 1e9).toFixed(d) + "B";
      if (a >= 1e6) return s + (a / 1e6).toFixed(d) + "M";
      if (a >= 1e4) return s + (a / 1e3).toFixed(d) + "K";
      return s + a.toLocaleString("en-US", { maximumFractionDigits: a < 10 ? 2 : 0 });
    },
    money(v, cur = "", opts = {}) {
      if (v === null || v === undefined || !isFinite(v)) return "–";
      const sym = SYMBOLS[(cur || "").toUpperCase()];
      const body = opts.compact === false ? Kit.fmt.num(Math.abs(v), opts.d ?? 0) : Kit.fmt.compact(Math.abs(v), opts.d ?? 1);
      const sign = v < 0 ? "-" : "";
      return sym ? `${sign}${sym}${body}` : `${sign}${cur ? cur + " " : ""}${body}`;
    },
    pct(v, d = 1) {
      if (v === null || v === undefined || !isFinite(v)) return "–";
      return (v * 100).toFixed(d) + "%";
    },
    signedPct(v, d = 1) {
      if (v === null || v === undefined || !isFinite(v)) return "–";
      return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v * 100).toFixed(d) + "%";
    },
    signed(v, f) { return (v > 0 ? "+" : v < 0 ? "−" : "") + f(Math.abs(v)); },
    month(ym, long = false) {
      const [y, m] = String(ym).split("-").map(Number);
      const d = new Date(Date.UTC(y, (m || 1) - 1, 1));
      return d.toLocaleString("en-US", { month: "short", year: long ? "numeric" : "2-digit", timeZone: "UTC" })
        .replace(" ", long ? " " : " ’");
    },
  };

  // ---------------------------------------------------------------- CSV
  /** Parse CSV text (quotes, commas or semicolons, BOM, CRLF). Returns {headers, rows}. */
  Kit.parseCSV = function (text) {
    text = String(text).replace(/^﻿/, "");
    const firstLine = text.split(/\r?\n/, 1)[0] || "";
    const delim = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ";" : ",";
    const out = [];
    let row = [], field = "", inQ = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQ) {
        if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
        else field += ch;
      } else if (ch === '"') inQ = true;
      else if (ch === delim) { row.push(field); field = ""; }
      else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(field); field = "";
        if (row.some((c) => c.trim() !== "")) out.push(row);
        row = [];
      } else field += ch;
    }
    row.push(field);
    if (row.some((c) => c.trim() !== "")) out.push(row);
    if (!out.length) return { headers: [], rows: [] };
    const headers = out[0].map((h) => h.trim());
    const rows = out.slice(1).map((r) => Object.fromEntries(headers.map((h, j) => [h, (r[j] ?? "").trim()])));
    return { headers, rows };
  };
  Kit.toCSV = function (rows, columns) {
    const cols = columns || Object.keys(rows[0] || {});
    const esc = (v) => {
      const s = v === null || v === undefined ? "" : String(v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n") + "\n";
  };
  /** "1,234.5" / "(120)" / "12%" / "EGP 3,000" -> number (NaN if not a number). */
  Kit.toNumber = function (v) {
    if (typeof v === "number") return v;
    let s = String(v ?? "").trim();
    if (!s) return NaN;
    const neg = /^\(.*\)$/.test(s);
    const pct = s.endsWith("%");
    s = s.replace(/[()%\s]/g, "").replace(/[A-Za-z$£€]/g, "").replace(/,/g, "");
    const n = parseFloat(s);
    if (!isFinite(n)) return NaN;
    return (neg ? -n : n) / (pct ? 100 : 1);
  };
  Kit.fetchText = async function (url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Could not load ${url} (${r.status})`);
    return r.text();
  };
  Kit.pickFiles = function ({ accept = ".csv", multiple = false } = {}) {
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = accept;
      input.multiple = multiple;
      input.addEventListener("change", () => resolve(Array.from(input.files || [])));
      input.click();
    });
  };
  Kit.readFile = (file) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
  Kit.download = function (name, text, mime = "text/csv;charset=utf-8") {
    const blob = new Blob([text], { type: mime });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  // ---------------------------------------------------------------- UI helpers
  let toastTimer;
  Kit.toast = function (msg, type = "") {
    let el = document.querySelector(".toast");
    if (!el) { el = document.createElement("div"); el.className = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.className = "toast " + type;
    el.textContent = msg;
    requestAnimationFrame(() => el.classList.add("show"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), type === "error" ? 6000 : 3000);
  };
  Kit.el = function (tag, attrs = {}, html = "") {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v);
    }
    if (html) e.innerHTML = html;
    return e;
  };
  Kit.escape = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /** Build a slider. Returns {input, set(value)}. */
  Kit.slider = function (container, { label, min, max, step, value, fmt, hint, onInput }) {
    const wrap = Kit.el("div", { class: "ctl" });
    const id = "s" + Math.random().toString(36).slice(2, 8);
    wrap.innerHTML = `<div class="row"><label for="${id}">${Kit.escape(label)}</label><span></span></div>`;
    const out = wrap.querySelector("span");
    const input = Kit.el("input", { type: "range", id, min, max, step });
    input.value = value;
    wrap.appendChild(input);
    if (hint) wrap.appendChild(Kit.el("div", { class: "hint" }, Kit.escape(hint)));
    const paint = () => { out.textContent = fmt(Number(input.value)); };
    input.addEventListener("input", () => { paint(); onInput(Number(input.value)); });
    paint();
    container.appendChild(wrap);
    return { input, set(v) { input.value = v; paint(); } };
  };
  /** Segmented buttons. options: [{value, label}] */
  Kit.segmented = function (container, options, value, onChange) {
    const seg = Kit.el("div", { class: "seg", role: "group" });
    const buttons = options.map((o) => {
      const b = Kit.el("button", { type: "button", "aria-pressed": String(o.value === value) }, Kit.escape(o.label));
      b.addEventListener("click", () => {
        buttons.forEach((x) => x.setAttribute("aria-pressed", "false"));
        b.setAttribute("aria-pressed", "true");
        onChange(o.value);
      });
      seg.appendChild(b);
      return b;
    });
    container.appendChild(seg);
    return {
      set(v) { options.forEach((o, i) => buttons[i].setAttribute("aria-pressed", String(o.value === v))); },
    };
  };
  /** Render a table. columns: [{key, label, fmt?, num?, cls?}] */
  Kit.table = function (el, columns, rows, { rowClass } = {}) {
    const head = "<thead><tr>" + columns.map((c) => `<th class="${c.num ? "num" : ""}">${Kit.escape(c.label)}</th>`).join("") + "</tr></thead>";
    const body = "<tbody>" + rows.map((r) => {
      const cls = rowClass ? rowClass(r) : "";
      return `<tr class="${cls}">` + columns.map((c) => {
        const raw = typeof c.key === "function" ? c.key(r) : r[c.key];
        const html = c.html ? c.html(r) : Kit.escape(c.fmt ? c.fmt(raw, r) : raw);
        return `<td class="${c.num ? "num" : ""} ${c.cls ? c.cls(r) : ""}">${html}</td>`;
      }).join("") + "</tr>";
    }).join("") + "</tbody>";
    el.innerHTML = `<div class="table-wrap"><table class="tbl">${head}${body}</table></div>`;
  };

  // ---------------------------------------------------------------- charts
  /** Vertical hover line for line charts (crosshair + tooltip). */
  const crosshair = {
    id: "kitCrosshair",
    afterDatasetsDraw(chart) {
      const active = chart.tooltip && chart.tooltip.getActiveElements();
      if (!active || !active.length || chart.config.type !== "line") return;
      const x = active[0].element.x;
      const { top, bottom } = chart.chartArea;
      const ctx = chart.ctx;
      ctx.save();
      ctx.strokeStyle = Kit.colors().axis;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
      ctx.restore();
    },
  };

  Kit.applyChartDefaults = function () {
    const C = global.Chart;
    if (!C) return;
    const c = Kit.colors();
    C.defaults.font.family = getComputedStyle(document.body).fontFamily;
    C.defaults.font.size = 12;
    C.defaults.color = c.ink2;
    C.defaults.borderColor = c.line;
    C.defaults.maintainAspectRatio = false;
    C.defaults.animation.duration = 350;
    const lg = C.defaults.plugins.legend;
    lg.position = "top"; lg.align = "start";
    lg.labels.usePointStyle = true; lg.labels.boxWidth = 10; lg.labels.boxHeight = 10;
    if (!Kit._baseLegend) Kit._baseLegend = C.defaults.plugins.legend.labels.generateLabels;
    // Lines get a line swatch (dashed if the line is dashed); bars get a rounded square in the series colour.
    lg.labels.generateLabels = function (chart) {
      return Kit._baseLegend(chart).map((item) => {
        const ds = chart.data.datasets[item.datasetIndex] || {};
        const type = ds.type || chart.config.type;
        if (type === "line" && !ds.legendBox) {
          item.pointStyle = "line";
          item.lineDash = ds.borderDash || [];
          item.strokeStyle = ds.borderColor;
          item.lineWidth = 2.5;
        } else {
          item.pointStyle = "rectRounded";
          item.fillStyle = ds.legendColor || (Array.isArray(ds.backgroundColor) ? ds.backgroundColor[0] : ds.backgroundColor);
          item.lineDash = [];
          item.strokeStyle = item.fillStyle;
          item.lineWidth = 0;
        }
        return item;
      });
    };
    lg.labels.padding = 14; lg.labels.color = c.ink2;
    lg.labels.sort = (a, b) => a.datasetIndex - b.datasetIndex;
    // datasets with hideLegend: true (e.g. the lower edge of a shaded range) stay out of the legend
    lg.labels.filter = (item, data) => !(data.datasets[item.datasetIndex] || {}).hideLegend;
    const tt = C.defaults.plugins.tooltip;
    tt.backgroundColor = c.surface; tt.titleColor = c.ink; tt.bodyColor = c.ink2; tt.footerColor = c.ink;
    tt.borderColor = c.ring; tt.borderWidth = 1; tt.padding = 10; tt.cornerRadius = 10; tt.boxPadding = 4;
    tt.usePointStyle = true; tt.titleFont = { weight: "600" }; tt.caretSize = 0;
    C.defaults.elements.bar.borderRadius = 4;
    C.defaults.elements.bar.borderSkipped = "start";
    C.defaults.elements.line.borderWidth = 2;
    C.defaults.elements.point.radius = 0;
    C.defaults.elements.point.hoverRadius = 5;
    C.defaults.elements.point.hitRadius = 8;
    if (!C.registry.plugins.get("kitCrosshair")) C.register(crosshair);
  };

  /** Standard axis styling: hairline grid on the value axis, quiet labels. */
  Kit.axes = function ({ x = {}, y = {}, yFmt, xFmt, stacked = false, beginAtZero = true, gridX = false } = {}) {
    const c = Kit.colors();
    const xt = { color: c.ink2, padding: 6, maxRotation: 0, autoSkipPadding: 14 };
    if (xFmt) xt.callback = function (v) { return xFmt(this.getLabelForValue(v), v); };
    const yt = { color: c.ink2, padding: 8 };
    if (yFmt) yt.callback = (v) => yFmt(v);
    return {
      x: Object.assign({ stacked, grid: { display: gridX, color: c.line, drawTicks: false }, border: { color: c.axis }, ticks: xt }, x),
      y: Object.assign({ stacked, beginAtZero, grid: { color: c.line, drawTicks: false }, border: { display: false }, ticks: yt }, y),
    };
  };

  /** Create (or re-create) a chart on a canvas. */
  Kit.chart = function (canvas, config) {
    const C = global.Chart;
    const old = C.getChart(canvas);
    if (old) old.destroy();
    return new C(canvas, config);
  };

  global.Kit = Kit;
})(window);
