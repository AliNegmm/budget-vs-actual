/* Budget vs actual calculations. Pure functions (no page code) so they can be tested in Node.

   Sign rules used everywhere:
     variance       = actual - budget
     profit impact  = variance for revenue lines, -variance for expense lines
                      (positive = good for profit = "favourable")
   Budgets are only compared with actuals for months that have an actual.
*/
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BVA = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const ALIASES = {
    month: ["month", "period", "date"],
    department: ["department", "dept", "cost_center", "cost centre", "cost center", "team", "unit"],
    line: ["line", "account", "category", "item", "line_item", "gl account"],
    type: ["type", "kind", "class"],
    budget: ["budget", "plan", "target"],
    actual: ["actual", "actuals", "real"],
  };

  function num(v) {
    let s = String(v ?? "").trim();
    if (!s) return null;
    const neg = /^\(.*\)$/.test(s);
    s = s.replace(/[()\s,]/g, "").replace(/[A-Za-z$£€]/g, "");
    const n = parseFloat(s);
    return isFinite(n) ? (neg ? -n : n) : NaN;
  }

  function normMonth(v) {
    const s = String(v ?? "").trim();
    let m = s.match(/^(\d{4})[-/.](\d{1,2})/);
    if (m) return `${m[1]}-${m[2].padStart(2, "0")}`;
    m = s.match(/^(\d{1,2})[-/.](\d{4})$/);
    if (m) return `${m[2]}-${m[1].padStart(2, "0")}`;
    const d = new Date(s);
    if (!isNaN(d)) return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return null;
  }

  function normType(v) {
    const s = String(v ?? "").trim().toLowerCase();
    if (/^(rev|income|sales|turnover)/.test(s)) return "Revenue";
    if (/^(exp|cost|opex|capex|spend)/.test(s)) return "Expense";
    return null;
  }

  /** CSV rows -> clean records. Throws a readable error for anything it can't use. */
  function read(rows) {
    if (!rows || !rows.length) throw new Error("The file has no rows.");
    const headers = Object.keys(rows[0]);
    const find = (key) => headers.find((h) => ALIASES[key].includes(h.trim().toLowerCase()));
    const col = {};
    for (const key of Object.keys(ALIASES)) col[key] = find(key);
    const missing = ["month", "line", "type", "budget"].filter((k) => !col[k]);
    if (missing.length) {
      throw new Error(`Missing column(s): ${missing.join(", ")}. Expected: month, department, line, type, budget, actual.`);
    }
    return rows.map((r, i) => {
      const month = normMonth(r[col.month]);
      if (!month) throw new Error(`Row ${i + 2}: '${r[col.month]}' is not a month (use YYYY-MM).`);
      const type = normType(r[col.type]);
      if (!type) throw new Error(`Row ${i + 2}: type '${r[col.type]}' should be Revenue or Expense.`);
      const budget = num(r[col.budget]);
      const actual = col.actual ? num(r[col.actual]) : null;
      if (budget === null || isNaN(budget)) throw new Error(`Row ${i + 2}: budget '${r[col.budget]}' is not a number.`);
      if (Number.isNaN(actual)) throw new Error(`Row ${i + 2}: actual '${r[col.actual]}' is not a number.`);
      return {
        month, type, budget, actual,
        department: (col.department && String(r[col.department]).trim()) || "All",
        line: String(r[col.line]).trim(),
      };
    });
  }

  const impact = (type, variance) => (type === "Revenue" ? variance : -variance);

  function months(recs) { return [...new Set(recs.map((r) => r.month))].sort(); }
  function actualMonths(recs) { return [...new Set(recs.filter((r) => r.actual !== null).map((r) => r.month))].sort(); }
  function departments(recs) { return [...new Set(recs.map((r) => r.department))].sort(); }

  /** Totals for a set of records, comparing budget with actual only where actuals exist. */
  function totals(recs) {
    const t = { revenue: { budget: 0, actual: 0 }, expense: { budget: 0, actual: 0 } };
    for (const r of recs) {
      if (r.actual === null) continue;
      const k = r.type === "Revenue" ? "revenue" : "expense";
      t[k].budget += r.budget;
      t[k].actual += r.actual;
    }
    t.profit = { budget: t.revenue.budget - t.expense.budget, actual: t.revenue.actual - t.expense.actual };
    for (const k of ["revenue", "expense", "profit"]) {
      t[k].variance = t[k].actual - t[k].budget;
      t[k].pct = t[k].budget ? t[k].variance / Math.abs(t[k].budget) : NaN;
      t[k].favourable = k === "expense" ? t[k].variance <= 0 : t[k].variance >= 0;
    }
    return t;
  }

  /** Budget and actual by month for revenue, expenses and profit (actual is null for future months). */
  function byMonth(recs) {
    return months(recs).map((m) => {
      const rs = recs.filter((r) => r.month === m);
      const has = rs.some((r) => r.actual !== null);
      const sum = (type, field) => rs.filter((r) => r.type === type).reduce((s, r) => s + (r[field] ?? 0), 0);
      const rb = sum("Revenue", "budget"), eb = sum("Expense", "budget");
      const ra = has ? sum("Revenue", "actual") : null, ea = has ? sum("Expense", "actual") : null;
      return {
        month: m, hasActual: has,
        revenue: { budget: rb, actual: ra }, expense: { budget: eb, actual: ea },
        profit: { budget: rb - eb, actual: has ? ra - ea : null },
      };
    });
  }

  /** Profit impact by department (positive = favourable). */
  function byDepartment(recs, key = "department") {
    const out = {};
    for (const r of recs) {
      if (r.actual === null) continue;
      const d = (out[r[key]] ||= { name: r[key], budget: 0, actual: 0, impact: 0 });
      d.impact += impact(r.type, r.actual - r.budget);
      d.budget += r.type === "Expense" ? r.budget : 0;
      d.actual += r.type === "Expense" ? r.actual : 0;
    }
    return Object.values(out).sort((a, b) => a.impact - b.impact);
  }

  /** Every line with its variance and a short note on the pattern behind it. */
  function byLine(recs) {
    const map = new Map();
    for (const r of recs) {
      if (r.actual === null) continue;
      const key = r.department + "\u0000" + r.line + "\u0000" + r.type;
      const l = map.get(key) || { department: r.department, line: r.line, type: r.type, budget: 0, actual: 0, monthly: [] };
      l.budget += r.budget;
      l.actual += r.actual;
      l.monthly.push({ month: r.month, impact: impact(r.type, r.actual - r.budget) });
      map.set(key, l);
    }
    return [...map.values()].map((l) => {
      l.variance = l.actual - l.budget;
      l.impact = impact(l.type, l.variance);
      l.pct = l.budget ? l.variance / Math.abs(l.budget) : NaN;
      l.note = pattern(l);
      return l;
    });
  }

  function monthName(ym) {
    const [y, m] = ym.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  }

  /** "Over budget in 8 of 11 months" / "Mostly Feb" / "Mixed". */
  function pattern(l) {
    const n = l.monthly.length;
    if (!n || Math.abs(l.impact) < 1e-9) return "On budget";
    const bad = l.monthly.filter((m) => m.impact < 0).length;
    const good = n - bad;
    const total = l.monthly.reduce((s, m) => s + Math.abs(m.impact), 0);
    const biggest = l.monthly.reduce((a, b) => (Math.abs(b.impact) > Math.abs(a.impact) ? b : a));
    const word = l.type === "Revenue" ? ["below", "above"] : ["over", "under"];
    if (n >= 3 && total > 0 && Math.abs(biggest.impact) / total > 0.5) return `Mostly ${monthName(biggest.month)}`;
    if (n >= 3 && bad / n >= 0.75) return `${cap(word[0])} budget in ${bad} of ${n} months`;
    if (n >= 3 && good / n >= 0.75) return `${cap(word[1])} budget in ${good} of ${n} months`;
    const worst = l.monthly.reduce((a, b) => (b.impact < a.impact ? b : a));
    return worst.impact < 0 ? `Mixed; worst in ${monthName(worst.month)}` : "Mixed months";
  }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  /** Full-year outlook: actuals so far plus budget for the months still to come. */
  function outlook(recs) {
    const year = { revenue: { budget: 0, outlook: 0 }, expense: { budget: 0, outlook: 0 } };
    for (const r of recs) {
      const k = r.type === "Revenue" ? "revenue" : "expense";
      year[k].budget += r.budget;
      year[k].outlook += r.actual !== null ? r.actual : r.budget;
    }
    year.profit = { budget: year.revenue.budget - year.expense.budget, outlook: year.revenue.outlook - year.expense.outlook };
    for (const k of ["revenue", "expense", "profit"]) year[k].gap = year[k].outlook - year[k].budget;
    return year;
  }

  /** Cumulative profit: budget for every month, actual so far, and the outlook (actual + remaining budget). */
  function cumulative(recs) {
    const rows = byMonth(recs);
    let b = 0, a = 0, o = 0;
    const lastActual = rows.reduce((idx, r, i) => (r.hasActual ? i : idx), -1);
    return rows.map((r, i) => {
      b += r.profit.budget;
      if (r.hasActual) a += r.profit.actual;
      o += r.hasActual ? r.profit.actual : r.profit.budget;
      return { month: r.month, budget: b, actual: i <= lastActual ? a : null, outlook: i >= lastActual ? o : null };
    });
  }

  /** Department x month grid of profit impact as a share of that department's budget. */
  function heat(recs, key = "department") {
    const ms = actualMonths(recs);
    const ds = [...new Set(recs.map((r) => r[key]))].sort();
    const grid = ds.map((d) => ms.map((m) => {
      const rs = recs.filter((r) => r[key] === d && r.month === m && r.actual !== null);
      const imp = rs.reduce((s, r) => s + impact(r.type, r.actual - r.budget), 0);
      const base = rs.reduce((s, r) => s + Math.abs(r.budget), 0);
      return base ? imp / base : null;
    }));
    return { rows: ds, months: ms, grid };
  }

  return { cumulative, read, months, actualMonths, departments, totals, byMonth, byDepartment, byLine, outlook, heat, impact, monthName };
});
