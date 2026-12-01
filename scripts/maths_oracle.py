"""PR18 independent maths oracle.

Written from docs/CURRICULUM.md, not from the JavaScript engine: exact
fractions.Fraction arithmetic and half-up rounding to the cent. For every
exported problem it
  1. derives the givens from the raw visit facts (prices, ordered conditions,
     documents) and compares them with the engine's player-facing givens;
  2. recomputes every value a worked solution shows (multipliers, each
     successive amount, roundings, D/r, F/(1±r), tax) and the answer, and
     compares them step by step with the engine;
  3. reconciles taxed sales with the economy's separately rounded tax;
  4. checks no player-visible text reveals the hidden amount before confirmation.
Usage: python3 -I scripts/maths_oracle.py artifacts/qa
"""
import json
import re
import sys
from fractions import Fraction
from pathlib import Path

HUNDRED = Fraction(100)


def half_up(x: Fraction) -> int:
    """Nearest whole cent; exactly half a cent rounds up (CURRICULUM: Arithmetic)."""
    if x < 0:
        raise ValueError("negative money")
    return (2 * x.numerator + x.denominator) // (2 * x.denominator)


def money(c: int) -> str:
    return f"${c // 100}.{c % 100:02d}"


def rate(p: str) -> Fraction:
    return Fraction(p) / HUNDRED  # decimal string, exact


def derive_given(raw):
    """Curriculum reading of the visit: forward skills use base + ordered rules;
    shifts 8-9 store only the change, shifts 10-11 only the final price."""
    skill = raw["underlyingSkill"]
    rules = [{"direction": r["direction"], "percent": r["percent"]} for r in raw["policies"]]
    if skill <= 7:
        return {"baseCents": raw["baseCents"], "adjustments": rules}, "final"
    doc, rule = raw["document"], rules[0]
    if skill in (8, 9):
        return {"changeCents": doc["changeCents"], "percent": rule["percent"], "direction": rule["direction"]}, "final"
    return {"finalCents": doc["finalCents"], "percent": rule["percent"], "direction": rule["direction"]}, "base"


def solve(given):
    """Return (answer_cents, [(kind, value)]) with every displayed quantity."""
    steps = []
    if "adjustments" in given:
        running = Fraction(given["baseCents"])
        q = given.get("quantity", 1)
        if q != 1:
            running *= q
            steps.append(("quantity", running))
        for a in given["adjustments"]:
            r = rate(a["percent"])
            m = 1 + r if a["direction"] == "increase" else 1 - r
            steps.append(("multiplier", m))
            running *= m
            steps.append(("apply", running))
        answer = half_up(running)
        if running.denominator != 1:
            steps.append(("round", Fraction(answer)))
        if "taxPercent" in given:
            tax = Fraction(answer) * rate(given["taxPercent"])
            steps.append(("tax", tax))
            t = half_up(tax)
            if tax.denominator != 1:
                steps.append(("round-tax", Fraction(t)))
            answer += t
            steps.append(("total", Fraction(answer)))
    elif "changeCents" in given:
        r = rate(given["percent"])
        base = Fraction(given["changeCents"]) / r  # D / r
        steps.append(("recover-base", base))
        final = base + given["changeCents"] if given["direction"] == "increase" else base - given["changeCents"]
        if base.denominator != 1 or final.denominator != 1:
            raise ValueError("inexact inverse fixture")
        steps.append(("apply-change", final))
        answer = int(final)
    else:
        r = rate(given["percent"])
        m = 1 + r if given["direction"] == "increase" else 1 - r
        steps.append(("multiplier", m))
        base = Fraction(given["finalCents"]) / m  # F / (1 ± r)
        if base.denominator != 1:
            raise ValueError("inexact inverse fixture")
        steps.append(("recover-base", base))
        answer = int(base)
    steps.append(("answer", Fraction(answer)))
    return answer, steps


MONEY_RE = re.compile(r"\$?(\d+)\.(\d{2})(?!\d)")


def check(problems):
    """Return (failures, steps_checked, taxed) for a list of exported problems."""
    failures = []
    checked_steps = 0
    taxed = 0
    for p in problems:
        where = ", ".join(p["sources"])
        try:
            given, target = derive_given(p["raw"])
            engine_given = {k: v for k, v in p["given"].items()}
            if target != p["target"]:
                failures.append(f"{where}: target {p['target']} != curriculum {target}")
            if given != engine_given:
                failures.append(f"{where}: givens {engine_given} != derived {given}")
            answer, steps = solve(given)
        except Exception as error:  # noqa: BLE001 - report, never crash
            failures.append(f"{where}: oracle error {error}")
            continue
        if answer != p["answerCents"]:
            failures.append(f"{where}: answer {money(p['answerCents'])} != oracle {money(answer)}")
        engine_steps = [(s["kind"], Fraction(int(s["n"]), int(s["d"]))) for s in p["steps"]]
        if [k for k, _ in engine_steps] != [k for k, _ in steps]:
            failures.append(f"{where}: step kinds {[k for k, _ in engine_steps]} != {[k for k, _ in steps]}")
        else:
            for (kind, a), (_, b) in zip(engine_steps, steps):
                checked_steps += 1
                if a != b:
                    failures.append(f"{where}: step {kind} {a} != oracle {b}")
        raw = p["raw"]
        if raw["direction"] == "sell" and raw.get("taxBps"):
            taxed += 1
            tax_rule = [r for r in raw["policies"] if r["label"] == "Shop tax"]
            if not tax_rule or Fraction(tax_rule[0]["percent"]) * 100 != raw["taxBps"]:
                failures.append(f"{where}: shop tax rule does not match taxBps {raw['taxBps']}")
            booked = raw["baseCents"] + half_up(Fraction(raw["baseCents"] * raw["taxBps"], 10000))
            if booked != answer:
                failures.append(f"{where}: learner total {money(answer)} != base + booked tax {money(booked)}")
        hidden = {answer}
        if target == "base" or "changeCents" in given:
            hidden.add(answer)
        for text in p["surfaces"]:
            for m in MONEY_RE.finditer(text):
                if int(m.group(1)) * 100 + int(m.group(2)) in hidden:
                    failures.append(f"{where}: hidden amount {money(answer)} visible before confirmation in {text!r}")
    return failures, checked_steps, taxed


def self_test(problems):
    """Mutation test: the oracle must reject a corrupted answer, worked step,
    given, tax booking and a leaked hidden amount. Proves it can fail."""
    import copy
    forward = next(p for p in problems if "adjustments" in p["given"] and len(p["steps"]) > 2)
    taxed = next((p for p in problems if p["raw"].get("taxBps")), None)
    cases = []
    a = copy.deepcopy(forward); a["answerCents"] += 1; cases.append(("answer", a))
    b = copy.deepcopy(forward); b["steps"][1]["n"] = str(int(b["steps"][1]["n"]) + 1); cases.append(("step", b))
    c = copy.deepcopy(forward); c["given"]["adjustments"][0]["percent"] = "1" + c["given"]["adjustments"][0]["percent"]; cases.append(("given", c))
    d = copy.deepcopy(forward); d["surfaces"] = d["surfaces"] + ["Total " + money(d["answerCents"])]; cases.append(("leak", d))
    if taxed:
        e = copy.deepcopy(taxed); e["raw"]["taxBps"] += 100; cases.append(("tax", e))
    missed = [name for name, case in cases if not check([case])[0]]
    return len(cases), missed


def main(folder):
    folder = Path(folder)
    data = json.loads((folder / "problems.json").read_text())
    problems = data["problems"]
    failures, checked_steps, taxed = check(problems)
    total, missed = self_test(problems)
    if missed:
        failures.append(f"oracle self-test did not detect mutations: {missed}")
    print(f"ORACLE_SELFTEST {total - len(missed)}/{total} mutations detected")
    report = {
        "uniqueProblems": len(problems),
        "visits": data["meta"]["visitsSeen"],
        "stepsChecked": checked_steps,
        "taxedSales": taxed,
        "failures": failures[:200],
        "failureCount": len(failures),
    }
    (folder / "oracle-report.json").write_text(json.dumps(report, indent=1))
    print(f"ORACLE {len(problems)} unique problems from {data['meta']['visitsSeen']} visits; "
          f"{checked_steps} worked-solution steps and {taxed} taxed sales checked; {len(failures)} failures")
    for f in failures[:30]:
        print("ORACLE_FAIL", f)
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "artifacts/qa"))
