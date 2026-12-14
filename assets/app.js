/* Page logic for the budget vs actual template. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const F = Kit.fmt;

  const state = { recs: [], dept: "All departments", month: null, mode: "ytd", metric: "profit", demo: true, showAll: false, unit: "EGP thousands" };
  const DEMO = { file: "data/budget_vs_actual.csv", unit: "EGP thousands", name: "Nile Home Goods" };

  const amt = (v, d = 1) => F.compact(v, d);
  const amtFull = (v) => F.num(v, 0);

  // ------------------------------------------------------------------ data
  async function loadDemo() {
    const text = await Kit.fetchText(DEMO.file);
    setData(BVA.read(Kit.parseCSV(text).rows), true);
  }
  function setData(recs, demo) {
    state.recs = recs;
    state.demo = demo;
    state.dept = "All departments";
    const am = BVA.actualMonths(recs);
    state.month = am[am.length - 1] || BVA.months(recs)[0];
    buildFilters();
    render();
  }
  async function upload() {
    const [file] = await Kit.pickFiles({ accept: ".csv,text/csv" });
    if (!file) return;
    try {
      const recs = BVA.read(Kit.parseCSV(await Kit.readFile(file)).rows);
      if (!BVA.actualMonths(recs).length) throw new Error("No actuals found: fill the actual column for at least one month.");
      setData(recs, false);
      Kit.toast(`Loaded ${file.name}: ${recs.length} rows`);
    } catch (e) { Kit.toast(e.message, "error"); }
  }

  // ------------------------------------------------------------------ filters
  function buildFilters() {
    const depts = BVA.departments(state.recs);
    $("dept").innerHTML = ["All departments", ...depts].map((d) => `<option>${Kit.escape(d)}</option>`).join("");
    $("dept").value = state.dept;
    const am = BVA.actualMonths(state.recs);
    $("month").innerHTML = am.map((m) => `<option value="${m}">${F.month(m, true)}</option>`).join("");
    $("month").value = state.month;
  }

  function deptRecs() {
    return state.dept === "All departments" ? state.recs : state.recs.filter((r) => r.department === state.dept);
  }
  function periodRecs() {
    return deptRecs().filter((r) => (state.mode === "ytd" ? r.month <= state.month : r.month === state.month));
  }
  const periodLabel = () => (state.mode === "ytd" ? `Year to date, ${F.month(state.month, true)}` : F.month(state.month, true));

  // ------------------------------------------------------------------ render
  function render() {
    Kit.applyChartDefaults();
    renderNotice();
    renderKpis();
    renderMonthly();
    renderImpact();
    renderOutlook();
    renderHeat();
    renderLines();
  }

  function renderNotice() {
    const ms = BVA.months(state.recs), am = BVA.actualMonths(state.recs);
    const span = `${F.month(ms[0], true)} – ${F.month(ms[ms.length - 1], true)}`;
    $("notice").innerHTML = state.demo
      ? `${Kit.icon("info")}<span><strong>Sample data: ${DEMO.name}, a fictional retailer.</strong> Budget for ${span}, actuals to ${F.month(am[am.length - 1], true)}, in ${DEMO.unit}.
         Want to use your own numbers? Download the <a href="data/template.csv" download>template</a>, fill it in Excel, and upload it.</span>`
      : `${Kit.icon("info")}<span><strong>Showing your file</strong>: ${state.recs.length} rows, ${span}. It stays in your browser. <a href="#" id="back">Back to the sample</a></span>`;
    const back = $("back");
    if (back) back.addEventListener("click", (e) => { e.preventDefault(); loadDemo(); });
    $("source").textContent = state.demo ? "Sample data is invented for illustration (see scripts/make_sample_data.py)." : "";
  }

  function deltaHtml(t, k) {
    const x = t[k];
    if (!isFinite(x.pct)) return "";
    const cls = x.favourable ? "up" : "down";
    const arrow = x.variance >= 0 ? "▲" : "▼";
    return `<span class="delta ${cls}">${arrow} ${F.pct(Math.abs(x.pct), 1)} ${x.favourable ? "favourable" : "unfavourable"}</span>`;
  }

  function renderKpis() {
    const t = BVA.totals(periodRecs());
    const o = BVA.outlook(deptRecs());
    const card = (label, val, sub, extra = "") => `<div class="kpi ${extra}"><div class="label">${label}</div><div class="value">${val}</div><div class="sub">${sub}</div></div>`;
    const kpis = [
      card("Revenue", amt(t.revenue.actual), `${deltaHtml(t, "revenue")}<br>Budget ${amt(t.revenue.budget)}`),
      card("Expenses", amt(t.expense.actual), `${deltaHtml(t, "expense")}<br>Budget ${amt(t.expense.budget)}`),
      card("Operating profit", amt(t.profit.actual), `${deltaHtml(t, "profit")}<br>Budget ${amt(t.profit.budget)}`, "hero"),
    ];
    const gap = o.profit.gap;
    kpis.push(card("Full-year profit outlook", amt(o.profit.outlook),
      `<span class="delta ${gap >= 0 ? "up" : "down"}">${gap >= 0 ? "▲" : "▼"} ${amt(Math.abs(gap))} ${gap >= 0 ? "above" : "below"} budget</span><br>Budget ${amt(o.profit.budget)} · actuals + remaining budget`));
    $("kpis").innerHTML = kpis.join("");
    if (!state.recs.some((r) => r.type === "Revenue")) {
      // expense-only files: profit is just minus expenses, so lead with expenses
      $("kpis").firstElementChild.remove();
    }
  }

  function renderMonthly() {
    const c = Kit.colors();
    const rows = BVA.byMonth(deptRecs());
    const k = state.metric;
    const names = { profit: "Operating profit", revenue: "Revenue", expense: "Expenses" };
    $("monthly-title").textContent = `${names[k]}: budget vs actual by month`;
    const actual = rows.map((r) => r[k].actual);
    const budget = rows.map((r) => r[k].budget);
    const colors = rows.map((r) => {
      if (r[k].actual === null) return c.muted;
      const good = k === "expense" ? r[k].actual <= r[k].budget : r[k].actual >= r[k].budget;
      const inPeriod = state.mode === "ytd" ? r.month <= state.month : r.month === state.month;
      return Kit.alpha(good ? c.series[0] : c.bad, inPeriod ? 1 : 0.35);
    });
    Kit.chart($("c-month"), {
      type: "bar",
      data: {
        labels: rows.map((r) => F.month(r.month)),
        datasets: [
          { type: "bar", label: "Actual: better than budget", data: actual, backgroundColor: colors, legendColor: c.series[0], maxBarThickness: 34, order: 2 },
          { type: "bar", label: "Actual: worse than budget", data: actual.map(() => null), backgroundColor: c.bad, order: 3 },
          { type: "line", label: "Budget", data: budget, borderColor: c.ink2, borderDash: [6, 4], borderWidth: 2, pointRadius: 0, order: 1, pointStyle: "line" },
        ],
      },
      options: {
        interaction: { mode: "index", intersect: false },
        scales: Kit.axes({ yFmt: (v) => amt(v, 0), beginAtZero: k !== "profit" ? true : false }),
        plugins: {
          tooltip: {
            callbacks: {
              label: (ctx) => {
                if (ctx.datasetIndex === 1) return null;
                if (ctx.datasetIndex === 0) return ctx.raw === null ? " Actual: not yet" : ` Actual: ${amtFull(ctx.raw)}`;
                return ` Budget: ${amtFull(ctx.raw)}`;
              },
              footer: (items) => {
                const i = items[0].dataIndex, r = rows[i][k];
                if (r.actual === null) return "";
                const v = r.actual - r.budget;
                const good = k === "expense" ? v <= 0 : v >= 0;
                return `Variance ${v >= 0 ? "+" : "−"}${amtFull(Math.abs(v))} (${good ? "favourable" : "unfavourable"})`;
              },
            },
          },
        },
      },
    });
  }

  function renderImpact() {
    const c = Kit.colors();
    const byDept = state.dept === "All departments";
    const rows = byDept ? BVA.byDepartment(periodRecs()) : BVA.byDepartment(periodRecs(), "line");
    $("impact-title").textContent = byDept ? "Effect on profit by department" : `Effect on profit by line: ${state.dept}`;
    $("impact-note").textContent = `${periodLabel()}. Right of zero helps profit, left of zero hurts it.`;
    Kit.chart($("c-impact"), {
      type: "bar",
      data: {
        labels: rows.map((r) => r.name),
        datasets: [{ data: rows.map((r) => r.impact), backgroundColor: rows.map((r) => (r.impact >= 0 ? c.series[0] : c.bad)), maxBarThickness: 22 }],
      },
      options: {
        indexAxis: "y",
        scales: {
          // horizontal bars: the value axis is x
          x: { grid: { color: c.line, drawTicks: false }, border: { display: false }, ticks: { color: c.ink2, callback: (v) => amt(v, 0) } },
          y: { grid: { display: false }, border: { color: c.axis }, ticks: { color: c.ink } },
        },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (ctx) => ` ${ctx.raw >= 0 ? "+" : "−"}${amtFull(Math.abs(ctx.raw))} ${ctx.raw >= 0 ? "favourable" : "unfavourable"}` } },
        },
      },
    });
  }

  function renderOutlook() {
    const c = Kit.colors();
    const rows = BVA.cumulative(deptRecs());
    const o = BVA.outlook(deptRecs());
    const last = rows[rows.length - 1];
    $("outlook-note").textContent = `Cumulative operating profit. The dotted line adds the budget for the months still to come: ${amt(o.profit.outlook)} for the year against a budget of ${amt(o.profit.budget)}.`;
    Kit.chart($("c-outlook"), {
      type: "line",
      data: {
        labels: rows.map((r) => F.month(r.month)),
        datasets: [
          { label: "Actual so far", data: rows.map((r) => r.actual), borderColor: c.series[0], backgroundColor: c.series[0], pointStyle: "line" },
          { label: "Outlook", data: rows.map((r) => r.outlook), borderColor: c.series[0], borderDash: [2, 4], pointStyle: "line" },
          { label: "Budget", data: rows.map((r) => r.budget), borderColor: c.ink2, borderDash: [6, 4], pointStyle: "line" },
        ],
      },
      options: {
        interaction: { mode: "index", intersect: false },
        scales: Kit.axes({ yFmt: (v) => amt(v, 0) }),
        plugins: { tooltip: { callbacks: { label: (ctx) => ctx.raw === null ? null : ` ${ctx.dataset.label}: ${amtFull(ctx.raw)}` } } },
      },
    });
    void last;
  }

  function renderHeat() {
    const c = Kit.colors();
    const byDept = state.dept === "All departments";
    const h = BVA.heat(deptRecs().filter((r) => r.month <= state.month), byDept ? "department" : "line");
    $("heat-title").textContent = byDept ? "Month by month, by department" : `Month by month: ${state.dept}`;
    const cell = (v) => {
      if (v === null) return `<td class="cell" style="color:var(--ink-3)">–</td>`;
      const d = Math.max(-1, Math.min(1, v / 0.15));
      const bg = Kit.mix(c.mid, d >= 0 ? c.series[0] : c.bad, Math.abs(d) * 0.8);
      const fg = Math.abs(d) > 0.55 ? "#fff" : c.ink;
      return `<td class="cell" style="background:${bg};color:${fg}" title="${F.signedPct(v, 1)}">${F.signedPct(v, 0)}</td>`;
    };
    let html = `<table class="tbl heat"><thead><tr><th></th>${h.months.map((m) => `<th class="num">${F.month(m).split(" ")[0]}</th>`).join("")}</tr></thead><tbody>`;
    h.rows.forEach((name, i) => { html += `<tr><th style="font-weight:500;color:var(--ink)">${Kit.escape(name)}</th>${h.grid[i].map(cell).join("")}</tr>`; });
    $("heat").innerHTML = html + "</tbody></table>";
    $("heat-legend").innerHTML = `<span><span class="swatch" style="background:${Kit.mix(c.mid, c.bad, 0.8)}"></span>15%+ worse</span>
      <span><span class="swatch" style="background:${c.mid}"></span>on budget</span>
      <span><span class="swatch" style="background:${Kit.mix(c.mid, c.series[0], 0.8)}"></span>15%+ better</span>`;
  }

  function renderLines() {
    const lines = BVA.byLine(periodRecs()).sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));
    const shown = state.showAll ? lines : lines.slice(0, 10);
    $("lines-note").textContent = `${periodLabel()} · ${state.dept} · sorted by effect on profit`;
    Kit.table($("lines"), [
      { key: "line", label: "Line" },
      { key: "department", label: "Department" },
      { key: "budget", label: "Budget", num: true, fmt: amtFull },
      { key: "actual", label: "Actual", num: true, fmt: amtFull },
      { key: "variance", label: "Variance", num: true, fmt: (v) => (v >= 0 ? "+" : "−") + amtFull(Math.abs(v)) },
      { key: "pct", label: "%", num: true, fmt: (v) => F.signedPct(v, 1) },
      { label: "Effect on profit", html: (r) => `<span class="pill ${r.impact >= 0 ? "good" : "bad"}">${r.impact >= 0 ? "▲" : "▼"} ${amt(Math.abs(r.impact))}</span>` },
      { key: "note", label: "Pattern", cls: () => "muted" },
    ], shown);
    $("more").style.display = lines.length > 10 ? "" : "none";
    $("more").textContent = state.showAll ? "Show top 10" : `Show all ${lines.length} lines`;
  }

  // ------------------------------------------------------------------ start
  function init() {
    Kit.initTheme($("theme"));
    $("upload").innerHTML = Kit.icon("upload") + "Use your own data";
    $("template").innerHTML = Kit.icon("download") + "Template";
    $("repo").innerHTML = Kit.icon("github");
    $("upload").addEventListener("click", upload);
    $("dept").addEventListener("change", (e) => { state.dept = e.target.value; render(); });
    $("month").addEventListener("change", (e) => { state.month = e.target.value; render(); });
    $("more").addEventListener("click", () => { state.showAll = !state.showAll; renderLines(); });
    Kit.segmented($("mode"), [{ value: "ytd", label: "Year to date" }, { value: "month", label: "Single month" }], state.mode, (v) => { state.mode = v; render(); });
    Kit.segmented($("metric"), [{ value: "profit", label: "Profit" }, { value: "revenue", label: "Revenue" }, { value: "expense", label: "Expenses" }], state.metric, (v) => { state.metric = v; renderMonthly(); });
    document.addEventListener("themechange", () => render());
    loadDemo().catch((e) => Kit.toast(e.message + " (open the page through a web server, e.g. GitHub Pages)", "error"));
  }
  init();
})();
