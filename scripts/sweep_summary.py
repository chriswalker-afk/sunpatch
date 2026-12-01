"""Markdown job summary for the QA export, oracle and sweep (PR18)."""
import json
import sys
from pathlib import Path

folder = Path(sys.argv[1] if len(sys.argv) > 1 else "artifacts/qa")
s = json.loads((folder / "sweep-summary.json").read_text())
o = json.loads((folder / "oracle-report.json").read_text())
money = lambda c: f"${c // 100:,}.{c % 100:02d}"  # noqa: E731
rows = [
    ("Authored encounters (practice, 12 shifts, demos)", s["authoredEncounters"]),
    (f"Standalone generated days ({s['seeds']} seeds × 4 settings)", s["standaloneDays"]),
    ("Days the generator could not build", s["failedGeneration"]),
    ("Profitable standalone days with accurate play", f"{s['profitableDays']} / {s['standaloneDays']}"),
    (f"Campaign days ({s['campaignSeeds']} seeds × 4 settings × {s['days']} days)", s["campaignDays"]),
    ("Campaign rollovers that failed", s["campaignRolloverFailures"]),
    ("Visits played", s["visitsSeen"]),
    ("Unique problems checked by the oracle", o["uniqueProblems"]),
    ("Worked-solution steps matched", o["stepsChecked"]),
    ("Taxed sales reconciled", o["taxedSales"]),
    ("Engine/invariant failures", len(s["failures"])),
    ("Oracle failures", o["failureCount"]),
]
out = ["## Sunpatch QA sweep", "", "| Check | Result |", "|---|---|"] + [f"| {a} | {b} |" for a, b in rows]
if s["closingAvailable"]:
    c = s["closingAvailable"]
    out += ["", f"Closing available cash (standalone): min {money(c['min'])}, median {money(c['median'])}, max {money(c['max'])}."]
out += ["", "Skills: " + ", ".join(f"{k}: {v}" for k, v in sorted(s["skills"].items(), key=lambda kv: int(kv[0]))),
        "Directions: " + ", ".join(f"{k}: {v}" for k, v in sorted(s["directions"].items()))]
if s["failures"] or o["failures"]:
    out += ["", "### Failures", ""] + [f"- {f}" for f in (s["failures"] + o["failures"])[:40]]
print("\n".join(out))
