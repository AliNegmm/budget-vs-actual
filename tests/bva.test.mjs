// Run with:  node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const BVA = require("../assets/bva.js");

const parse = (text) => {
  const [h, ...lines] = text.trim().split(/\r?\n/);
  const cols = h.split(",");
  return lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v])));
};
const sample = BVA.read(parse(readFileSync(new URL("../data/budget_vs_actual.csv", import.meta.url), "utf8")));

const tiny = BVA.read([
  { month: "2026-01", department: "Sales", line: "Sales", type: "Revenue", budget: "100", actual: "110" },
  { month: "2026-01", department: "Ops", line: "Costs", type: "Expense", budget: "60", actual: "70" },
  { month: "2026-02", department: "Sales", line: "Sales", type: "Revenue", budget: "100", actual: "" },
  { month: "2026-02", department: "Ops", line: "Costs", type: "Expense", budget: "60", actual: "" },
]);

test("totals compare only months with actuals, with the right signs", () => {
  const t = BVA.totals(tiny);
  assert.equal(t.revenue.variance, 10);
  assert.equal(t.revenue.favourable, true);
  assert.equal(t.expense.variance, 10);
  assert.equal(t.expense.favourable, false);
  assert.equal(t.profit.budget, 40);
  assert.equal(t.profit.actual, 40);
});

test("outlook = actuals so far + remaining budget", () => {
  const o = BVA.outlook(tiny);
  assert.equal(o.profit.budget, 80);
  assert.equal(o.profit.outlook, 40 + 40);
  const cum = BVA.cumulative(tiny);
  assert.deepEqual(cum.map((r) => r.budget), [40, 80]);
  assert.equal(cum[1].actual, null);
  assert.equal(cum[1].outlook, 80);
});

test("effect on profit: revenue above budget helps, costs above budget hurt", () => {
  const d = Object.fromEntries(BVA.byDepartment(tiny).map((r) => [r.name, r.impact]));
  assert.equal(d.Sales, 10);
  assert.equal(d.Ops, -10);
});

test("patterns spot steady overspends and one-off months", () => {
  const lines = Object.fromEntries(BVA.byLine(sample).map((l) => [l.line + "|" + l.department, l]));
  assert.match(lines["Software & cloud|Technology"].note, /Over budget in 1[01] of 11 months/);
  assert.match(lines["Online sales|Sales"].note, /Above budget/);
  const camp = BVA.byLine(sample.filter((r) => r.month <= "2026-03")).find((l) => l.line === "Campaigns");
  assert.match(camp.note, /Mostly (Feb|Mar)/);
});

test("accepts other column names and month formats, rejects bad rows", () => {
  const r = BVA.read([{ Period: "03/2026", "Cost Center": "HR", Account: "Training", Type: "cost", Plan: "1,000", Actuals: "(50)" }]);
  assert.equal(r[0].month, "2026-03");
  assert.equal(r[0].type, "Expense");
  assert.equal(r[0].budget, 1000);
  assert.equal(r[0].actual, -50);
  assert.throws(() => BVA.read([{ month: "2026-01", line: "x", type: "other", budget: "1" }]), /Revenue or Expense/);
  assert.throws(() => BVA.read([{ month: "2026-01", line: "x" }]), /Missing column/);
});

test("sample file: 12 months, actuals to November", () => {
  assert.equal(BVA.months(sample).length, 12);
  assert.deepEqual(BVA.actualMonths(sample).at(-1), "2026-11");
});
