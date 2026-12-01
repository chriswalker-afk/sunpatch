"""PR18 answer key for the owner's independent review (decision 1).

Builds artifacts/qa/answer-key.html from the exported authored encounters,
using the independent oracle's working (not the game's). Never published.
Usage: python3 -I scripts/answer_key.py artifacts/qa
"""
import html
import json
import sys
from fractions import Fraction
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from maths_oracle import solve, money  # noqa: E402


def dollars(c: Fraction) -> str:
    """Exact dollars from cents, up to 4 decimal places (shown before rounding)."""
    v = c / 100
    whole, rest = divmod(v.numerator, v.denominator)
    digits = ""
    while rest and len(digits) < 4:
        rest *= 10
        d, rest = divmod(rest, v.denominator)
        digits += str(d)
    digits = digits.ljust(2, "0")
    return f"${whole}.{digits}" + ("…" if rest else "")


def pct(r: Fraction) -> str:
    v = r * 100
    return (str(v.numerator) if v.denominator == 1 else f"{float(v):g}") + "%"


def given_text(g, target):
    if "adjustments" in g:
        rules = ", then ".join(("+" if a["direction"] == "increase" else "−") + a["percent"] + "%" for a in g["adjustments"])
        return f"Base {money(g['baseCents'])}; {rules}"
    sign = "+" if g["direction"] == "increase" else "−"
    if "changeCents" in g:
        word = "Premium" if g["direction"] == "increase" else "Discount"
        return f"{word} {money(g['changeCents'])} at {sign}{g['percent']}% (base hidden)"
    return f"Paid {money(g['finalCents'])} after {sign}{g['percent']}% (original hidden)"


def working(g):
    answer, steps = solve(g)
    lines = []
    if "adjustments" in g:
        running = Fraction(g["baseCents"])
        mult = iter(a for a in g["adjustments"])
        for kind, value in steps:
            if kind == "multiplier":
                a = next(mult)
                sign = "+" if a["direction"] == "increase" else "−"
                lines.append(f"100% {sign} {a['percent']}% = {pct(value)} → × {float(value):g}")
                m = value
            elif kind == "apply":
                lines.append(f"{dollars(running)} × {float(m):g} = {dollars(value)}")
                running = value
            elif kind == "round":
                lines.append(f"Round half-up to the cent: {money(int(value))}")
    elif "changeCents" in g:
        r = Fraction(g["percent"]) / 100
        base = Fraction(g["changeCents"]) / r
        lines.append(f"Base = D ÷ r = {money(g['changeCents'])} ÷ {float(r):g} = {dollars(base)}")
        op = "+" if g["direction"] == "increase" else "−"
        lines.append(f"Final = {dollars(base)} {op} {money(g['changeCents'])} = {money(answer)}")
    else:
        r = Fraction(g["percent"]) / 100
        m = 1 + r if g["direction"] == "increase" else 1 - r
        lines.append(f"Multiplier = 100% {'+' if g['direction'] == 'increase' else '−'} {g['percent']}% = {pct(m)} → {float(m):g}")
        lines.append(f"Original = F ÷ multiplier = {money(g['finalCents'])} ÷ {float(m):g} = {money(answer)}")
    return answer, lines


def main(folder):
    folder = Path(folder)
    rows = json.loads((folder / "authored.json").read_text())
    sections = {}
    for r in rows:
        sections.setdefault((r["shift"], r["title"], r["training"]), []).append(r)
    order = sorted(sections, key=lambda k: (not k[2], int(k[0]) if k[0].isdigit() else 99, k[0]))
    count = sum(len(v) for k, v in sections.items() if k[2])
    out = [f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Sunpatch answer key</title>
<style>body{{font:12px/1.35 system-ui,sans-serif;color:#222;margin:18px}}h1{{font:bold 22px Georgia,serif;margin:0 0 4px}}h2{{font:bold 16px Georgia,serif;margin:18px 0 6px;break-after:avoid}}
table{{border-collapse:collapse;width:100%;margin-bottom:6px}}th,td{{border:1px solid #bbb;padding:4px 6px;vertical-align:top;text-align:left}}th{{background:#eee}}tr{{break-inside:avoid}}
td.ans{{font-weight:700;white-space:nowrap}}.sig{{margin-top:24px;border-top:1px solid #888;padding-top:8px}}small{{color:#555}}</style></head><body>
<h1>Sunpatch — answer key for owner review</h1>
<p><small>{count} authored training encounters (12 shifts × 6) plus the original practice and economy demonstrations as appendix.
Working is computed by the independent oracle (<code>scripts/maths_oracle.py</code>, exact fractions, half-up to the cent), not by the game.
For each row, check: the givens match what the player is shown; the working follows CURRICULUM.md; the answer is correct. Not published to the site.</small></p>"""]
    for key in order:
        shift, title, training = key
        label = f"Shift {shift} — {title}" if training else f"Appendix — {title}"
        out.append(f"<h2>{html.escape(label)}</h2><table><tr><th>#</th><th>Customer and request</th><th>What the player is given</th><th>Find</th><th>Working (oracle)</th><th>Answer</th></tr>")
        for i, r in enumerate(sections[key], 1):
            answer, lines = working(r["given"])
            if answer != r["answerCents"]:
                raise SystemExit(f"answer key mismatch {r['visitId']}")
            find = "Original price" if r["target"] == "base" else ("Refund" if r["direction"] == "return" else "Final amount")
            request = html.escape(f"{r['customer']}: " + " / ".join(r["lines"]))
            item = html.escape(f"{r['item']} · {r['direction']} · {r['condition']}")
            out.append(f"<tr><td>{i}</td><td>{request}<br><small>{item}</small></td><td>{html.escape(given_text(r['given'], r['target']))}</td>"
                       f"<td>{find}</td><td>{'<br>'.join(html.escape(x) for x in lines)}</td><td class=ans>{money(answer)}</td></tr>")
        out.append("</table>")
    out.append('<div class="sig">Reviewed by: ____________________ &nbsp; Date: __________ &nbsp; Findings (encounter IDs): ______________________________</div></body></html>')
    (folder / "answer-key.html").write_text("\n".join(out))
    print(f"ANSWER_KEY {count} training encounters + {sum(len(v) for k, v in sections.items() if not k[2])} appendix rows -> {folder / 'answer-key.html'}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "artifacts/qa")
