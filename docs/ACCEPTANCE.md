# Sunpatch acceptance gates

Applies to every gameplay PR; [VISUAL_CONTRACT.md](VISUAL_CONTRACT.md), [CURRICULUM.md](CURRICULUM.md), and the milestone brief remain mandatory. This consolidates rather than replaces existing requirements. Counts are minimum baselines from PR11; extend them for new functionality, never remove existing coverage. For earlier revisions apply the corresponding established baseline and explicitly identify missing future features.

## 1. Revision and CI identity

Record milestone, GitHub PR number, branch, full head and base SHA, run ID/attempt, job IDs and date. Confirm the run's head SHA matches the candidate. Check mergeability, required checks, cancellations/skips and changes to base. Use the latest applicable successful run, not an unrelated green branch. A base advance requires checking integration impact and rerunning as needed before merge. A failing or inaccessible gate is not a pass.

Current workflow: `.github/workflows/scene.yml` (Scene QA), Node 22, Python 3.12, Playwright 1.51.0 Chromium and Pillow. Seven jobs: mathematics, build, and five separate browser viewport shards.

Local reproduction (on an exact checkout, with dependencies installed):

```sh
npm test
python -m py_compile scripts/scene_check.py
python scripts/build.py
python -m pip install playwright==1.51.0 pillow
python -m playwright install --with-deps chromium
SCENE_VIEWPORT=844x390 python scripts/scene_check.py
```

For the full matrix run the last command with every size below. CI remains the final exact-revision automated gate. Do not change assertions, viewport dimensions, or timeouts to conceal failures.

## 2. Automated regression

| Gate | PR11 baseline and required continuation |
|---|---|
| Unit/property tests | 67 passing tests, zero unexpected failures/skips/cancellations; all new focused tests included |
| Authored curriculum | 12 independent shifts × 6 encounters = 72; exact-cent and mathematically valid answers |
| Complete browser training | All 12 shifts at all five sizes = 60 complete playthroughs; preserve independently selectable shifts and replay |
| Original practice | Original four real trades, calculator, wrong-answer correction, customer cast, ledger/receipts, replay and trust behaviour |
| Scaffolding | Sprig walkthrough, gradually fading guidance, independent mixed problems; no till autofill or technique/answer leakage |
| Documents | Missing amounts remain unknown in every relevant surface (ticket, document, policy, calculator, dialogue, hints, ledger and inventory); receipt/invoice semantics and record-only actions correct |
| Inventory | Stable lot IDs, exact condition, sale eligibility, FIFO/explicit selection, live quantities, integer-cent costs, proportional allocation/final remainder, compost-only segregation, atomicity, invalid/duplicate/insufficient attempts unchanged |
| Economy | Available cash, tax reserve, inventory valuation, COGS, profit, original receipt/customer and quantity validation, partial returns and rounding, restored lots, no negative balances, rent once, financial failure, record-only no mutation, replay reset |
| Economy demonstrations | Both independent deterministic days at every viewport = 10 complete journeys; preserve PR11 totals below |
| Interactions | Keyboard navigation/focus, Enter/Space/Escape, switching/dismissal, input retention, resize, calculator, touch targets and emulated touch; animated arrival/departure, handoff, record-only animation with no coins, reduced motion |
| Build | Static build, deployable output and no new runtime errors; confirm live deployment if the milestone requires it |

PR11 happy-path closing totals: cash $153.50, available $144.50, tax $9.00, inventory $151.30, net sales $90.00, COGS $50.00, profit $15.00, rent paid $25.00. Cash-short path: $10.00 left, rent unpaid, failed state. Tests must preserve both, unless an explicitly authorized specification change updates the baseline and its reasoning.

Add milestone-specific unit/property, integration and browser tests (for PR12: deterministic seed replay, mathematical validation, eligibility/stock, feasible finances, bounded generation and graceful exhaustion). Do not treat a new focused test as a replacement for the full inherited regression.

## 3. Actual graphical evidence — separate mandatory gate

Inspect actual browser captures at **1920×1080, 1366×768, 1280×720, 1024×768 and 844×390**. Keep all five checks; emulated touch and passing layout assertions alone are not visual approval. Capture changed surfaces, relevant states and inherited regressions on the final candidate. Record a per-viewport outcome with exact filenames/sheet labels, issues and disposition.

- Preserve the illustrated solarpunk shop, first-person window/counter hierarchy, physical controls, customer face and readable item/price clues; no generic toolbars, dashboard cards, permanent formula walls or text-heavy overlays.
- Inspect default scene and relevant opened/closed states: original practice, selectors and guide/Sprig stages, document unknowns, correction and completion, stock/compost and lot detail, till, ledger, receipts and returns, rent/closing and failure, plus new feature states. Use the full inherited evidence and targeted close views where required to confirm legibility and absence of leakage.
- Check no page scroll, clipping, essential overlap, truncated labels or obscured task controls. Pay particular attention to 844×390. Check keyboard focus, touch discoverability, readable live text/contrast, non-colour-only feedback, safe areas, zoom and reduced motion per the visual contract. Report limitations, do not claim portrait support or untested accessibility.
- First choice: download the five `sunpatch-scene-screenshots-<viewport>` artifacts from the exact run, extract the original PNGs and view them (full resolution or appropriate crop when needed). Verify the source run, dimensions and filenames. Use contact sheets for navigation, not as a substitute for legibility checks.
- Established fallback: the CI step **Read-only graphical evidence from the captured PNGs** runs `scripts/review_screenshots.py` after upload. It constructs labelled JPEG sheets from actual captured PNGs without changing the originals. Retrieve only the selected browser job's relevant log evidence. Parse `QA_START <label> <base64-length> <sha256>`, ordered `QA_B64 <label> <index> <chunk>` and `QA_END <label>`; strip timestamps/prefixes, validate complete indices and encoded length, decode and verify the SHA-256 of the resulting JPEG bytes. Open/view the decoded image; do not expose the payload in conversation. Check for `QA_MISSING`, missing labels, or incomplete chunks. Existing sheets include overview, shift-8 through shift-11, mixed, inventory and economy. If a crop/sheet is too small to judge a detail, inspect the original or obtain a targeted read-only crop from those same captures.
- Never substitute a green job, artifact inventory, a synthetic rendering, textual image description, or assumed appearance for actual image inspection. If neither route supplies readable images, mark visual acceptance BLOCKED and retain the PR. Do not weaken the evidence standard.

## 4. Final gate and merge

Record each gate as PASS, FAIL, PENDING, BLOCKED or N/A with reason. A screenshot record includes run/attempt, viewport, filename/label, what was actually inspected, and findings. Only reuse previously verified evidence if the relevant revision and inputs still match; document any justified scope of invalidation after a fix. Do not mark an entire gate green from a subset of tests. Required exact-head CI must be green. Verify current PR/base, review the focused diff, resolve known defects and check merge authorization immediately before merging. Record merge SHA and deployment identity if applicable. Follow [HANDOVER.md](HANDOVER.md) to keep the evidence durable without changing the tested head.

## 5. Final QA tools (PR18)

The independent maths oracle (`scripts/maths_oracle.py`, fed by `scripts/qa_export.mjs`) checks every answer and worked step from raw visit facts, reconciles taxed sales and audits leakage. It runs on every PR with a 64-seed sweep; the full sweep is `.github/workflows/qa-sweep.yml`. `scripts/capture_checklist.py` enforces `docs/qa/captures.txt` and writes the per-capture review ledger. Use these alongside, not instead of, the gates above.
