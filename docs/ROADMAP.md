# Development sequence and review workflow
PR labels are milestone IDs, not GitHub pull-request numbers. Open focused branches, inspect diff, run applicable tests, report exact commit and CI, merge only when requested and checks verified. For visual work provide actual browser screenshots at target sizes and keyboard/touch checks; distinguish unrun checks from passing checks. No feature creep or generic UI substitutions. Update docs when changing contract.
| Milestone | Scope | Acceptance |
|---|---|---|
| 00 | Specification | game, visuals, curriculum, roadmap committed; no gameplay |
| 01 | Shop environment | illustrated responsive scene, anchored objects, no scroll; screenshots |
| 02 | Object interactions | focus, hover/touch, inspect, notebook, single expansion |
| 03 | Customers | arrival/departure, expressions, short dialogue |
| 04 | Percentage engine | twelve types, exact arithmetic, fixtures/property tests |
| 05 | Transactions | working calculator/till, item inspection, correction, atomic settlement |
| 06 | Sprig | guided damaged-apple vertical slice, hints/feedback, animations |
| 07 | Shifts 1–4 | authored simple/harder changes, independent access |
| 08 | Shifts 5–7 | successive changes and mixed multipliers |
| 09 | Shifts 8–12 | missing amounts/reverse/mixed, no leakage |
| 10 | Inventory | shelves, lots, conditions, stock invariants |
| 11 | Economy | cash, rent, tax, returns, failure invariants |
| 12 | Generator | deterministic dynamic customers, valid/feasible templates |
| 13 | Community | trust, reaction, failure, retry semantics |
| 14 | Campaign | day transitions, independent difficulty, local saves |
| 15 | Home | storefront navigation, handbook, continue/new |
| 16 | Rewards | cosmetic unlocks and progress |
| 17 | Polish | motion/audio, responsive and accessibility audit |
| 18 | Final QA | math/economy/seed testing, browser evidence, deployment verification |
## Architecture proposal
Static browser game suitable for GitHub Pages; TypeScript modules, semantic DOM/CSS layered artwork with SVG/canvas only where useful. Choose tooling in PR01; no framework mandated in PR00. Separate pure percentage engine, scenario validator, transactions, inventory/economy, trust, seeded generator, dialogue/tutorial, scene renderer, persistence. Render from state; event reducer/transaction service owns mutations. Version saves; deterministic test harness; no backend required initially. Add CI at first executable milestone (unit/build and browser smoke/visual evidence), no misleading placeholder green checks.
## PR01 brief
Build only the shop scene, not maths or economy. Use original layered art with central window/customer placeholder, counter, physical calculator/register, robot, stock shelves, notice, clock, ledger, plant and open sign. No generic header/footer. Responsive composition with visible readable core objects; demonstrate default and compact views. Provide actual screenshot evidence and list asset provenance. Establish build/test workflow and document run commands. PR02 adds interactive behavior. Revisit provisional balance, portrait support, star thresholds and art production approach before respective milestones.
