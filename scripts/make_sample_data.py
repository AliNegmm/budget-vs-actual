"""Make the SAMPLE budget-vs-actual file for a fictional company (Nile Home Goods).

Numbers are invented, in EGP thousands, for January-December 2026. Actuals are filled
for January-November; December has a budget only. A few stories are built in so the
dashboard has something to find:
  - Online sales beat budget more every month.
  - Store sales dip below budget over the summer.
  - The Ramadan campaign was spent in February although it was budgeted for March (timing).
  - Logistics costs run over budget from April, after fuel prices rose.
  - Software & cloud is consistently over budget (new tools).
  - Recruitment is under budget from July (hiring freeze).

Run:  python scripts/make_sample_data.py
"""
import csv
import math
import random
from pathlib import Path

random.seed(2026)
MONTHS = [f"2026-{m:02d}" for m in range(1, 13)]
LAST_ACTUAL = 11  # November

# seasonal index for a home-goods retailer in Egypt (Ramadan/Eid in Feb-Mar, back-to-school Sep, year-end Dec)
SEASON = [0.92, 1.08, 1.15, 0.95, 0.93, 0.90, 0.92, 0.94, 1.02, 0.98, 1.05, 1.16]

def rnd(x, noise=0.02):
    return round(x * (1 + random.gauss(0, noise)), 1)

rows = []
def add(month_i, dept, line, typ, budget, actual):
    rows.append({
        "month": MONTHS[month_i], "department": dept, "line": line, "type": typ,
        "budget": round(budget, 1), "actual": "" if month_i + 1 > LAST_ACTUAL else round(actual, 1),
    })

for i, m in enumerate(MONTHS):
    s = SEASON[i]
    growth = 1 + 0.012 * i  # the budget assumes steady growth through the year
    # ---- revenue
    stores_b = 21000 * s * growth
    summer_dip = 0.90 if 5 <= i <= 7 else 0.985
    add(i, "Sales", "Store sales", "Revenue", stores_b, rnd(stores_b * summer_dip))
    online_b = 6200 * s * growth
    add(i, "Sales", "Online sales", "Revenue", online_b, rnd(online_b * (1.03 + 0.012 * i)))
    whole_b = 4300 * growth
    add(i, "Sales", "Wholesale", "Revenue", whole_b, rnd(whole_b, 0.05))
    revenue_actual = sum(r["actual"] for r in rows[-3:] if r["actual"] != "") if i + 1 <= LAST_ACTUAL else 0
    revenue_budget = stores_b + online_b + whole_b
    # ---- operations
    cogs_b = 0.56 * revenue_budget
    add(i, "Operations", "Cost of goods sold", "Expense", cogs_b, rnd(0.565 * (revenue_actual or revenue_budget), 0.01))
    logi_b = 1450 * s * growth
    fuel = 1.14 if i >= 3 else 1.0
    add(i, "Operations", "Logistics", "Expense", logi_b, rnd(logi_b * fuel))
    add(i, "Operations", "Rent & utilities", "Expense", 2100, rnd(2100 * (1.0 if i < 6 else 1.04), 0.01))
    add(i, "Operations", "Salaries", "Expense", 2600, rnd(2600, 0.01))
    # ---- marketing
    camp_b = {2: 2400, 10: 1800, 11: 2600}.get(i, 900)        # Ramadan budgeted in March
    camp_a = {1: 2300, 2: 600, 10: 1900, 11: 2600}.get(i, 950)  # ...but spent in February
    add(i, "Marketing", "Campaigns", "Expense", camp_b, rnd(camp_a, 0.03))
    add(i, "Marketing", "Agency fees", "Expense", 380, rnd(380, 0.03))
    add(i, "Marketing", "Salaries", "Expense", 640, rnd(640, 0.01))
    # ---- technology
    add(i, "Technology", "Software & cloud", "Expense", 520, rnd(520 * 1.16, 0.03))
    add(i, "Technology", "Equipment", "Expense", 260 if i % 3 else 900, rnd(260 if i % 3 else 820, 0.05))
    add(i, "Technology", "Salaries", "Expense", 980, rnd(990, 0.01))
    # ---- people
    add(i, "People", "Recruitment", "Expense", 210, rnd(210 * (1.05 if i < 6 else 0.35), 0.05))
    add(i, "People", "Training", "Expense", 150, rnd(150 * 0.9, 0.08))
    add(i, "People", "Salaries", "Expense", 420, rnd(420, 0.01))
    # ---- finance & admin
    add(i, "Finance & Admin", "Professional fees", "Expense", 300 if i not in (2, 11) else 950, rnd(300 if i not in (2, 11) else 1010, 0.04))
    add(i, "Finance & Admin", "Office & admin", "Expense", 340, rnd(340, 0.04))
    add(i, "Finance & Admin", "Salaries", "Expense", 560, rnd(560, 0.01))

out = Path(__file__).resolve().parents[1] / "data" / "budget_vs_actual.csv"
with out.open("w", newline="", encoding="utf-8") as fh:
    w = csv.DictWriter(fh, fieldnames=["month", "department", "line", "type", "budget", "actual"])
    w.writeheader()
    w.writerows(rows)
print(f"Wrote {len(rows)} rows to {out}")
