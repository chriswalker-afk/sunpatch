# Percentage curriculum and validation contract
Twelve independently selectable shifts in this exact order. All values in dollars; examples are fixtures, not entire levels.
| Shift | Skill | Given | Expected |
|---|---|---|---|
| 1 | Simple increase | 20 +10% | 22 |
| 2 | Simple decrease | 40 -25% | 30 |
| 3 | Harder increase | 24 +17.5% | 28.20 |
| 4 | Harder decrease | 36 -12% | 31.68 |
| 5 | Successive increases | 50 +10%, +20% | 66 |
| 6 | Successive decreases | 50 -10%, -20% | 36 |
| 7 | Mixed successive | 50 +20%, -10% | 54 |
| 8 | Final from increase amount and rate only | increase 6, 20% | 36 |
| 9 | Final from decrease amount and rate only | decrease 8, 20% | 32 |
| 10 | Base from final after increase | final 36, +20% | 30 |
| 11 | Base from final after decrease | final 32, -20% | 40 |
| 12 | Mixed, unlabelled | all prior forms | fixture-dependent |
Let B=base, F=final, r=positive rate as a fraction, D=absolute change. Forward increase F=B(1+r); decrease F=B(1-r). Successive F=B*product of signed multipliers, never sum percentages. Shift 8 F=D/r+D; shift 9 F=D/r-D. Shift 10 B=F/(1+r); shift 11 B=F/(1-r). Do not expose base in shifts 8–9 or 10–11; show only given facts and requested field. Use receipts/invoices to convey missing values. Avoid ambiguous rounding in generated reverse problems by choosing exact-cent forward fixtures and representable results. Rates must be nonzero for D/r, less than 100% for reverse decreases, and valid for domain; reject impossible negatives and division by zero.
## Arithmetic
Use integer cents for settled money and exact rational intermediate arithmetic (or equivalent decimal implementation), not binary floating-point equality. Round final amount half-up to cent, unless an explicitly documented task requires another rule. For tax-bearing sales, define and test separately rounded subtotal/tax and displayed total, specify policy on receipt; avoid ambiguous compound rounding. No hidden adjustments. Accept equivalent decimal input (2.5=2.50), reject blank/nonfinite/negative/malformed/over-precision amounts without trust penalty. Basic calculator supports + - × ÷, decimal, clear, backspace, equals, keyboard; no automatic solution. Calculator and till values separate, explicit transfer optional. Worked explanations use same authoritative computation as validator; include base/remaining percentage or multiplier and final result, with correct direction and unit. 
## Scenario schema intent
Stable scenario ID, skill ID, customer/personality, transaction direction, item/lot, quantity, condition tags, policy IDs, ordered adjustments, known monetary fields, requested field, dialogue beats, document type, expected value derived by engine, explanation steps, optional hints. Generated content must be deterministic per seed and validate known vs hidden fields, inventory feasibility, exact answer and policy availability. Conditions discoverable via inspection text, not only colour/art. Provisional policies: insect damage -50%, organic +20%, damaged equipment -15%, heritage seeds +25%, reduced freshness -30%, refurbished -10%; label fictional policies consistently; tax order explicit.
## QA
Unit fixtures for all twelve skills, zero/invalid inputs, decimal rates, successive vs additive error, reverse and difference distinction, rounding boundaries, tax, quantity, returns, record-only, idempotent settlement, no mutation on error. Property tests across seeds for validity and deterministic replay; scenario tests verify no answer leakage, coherent dialogue, no missing clue. Independent review of worked solutions. Classroom training has no prerequisites, time limits or speed stars. First-attempt accuracy distinct from corrected completion; hints never harm trust.
