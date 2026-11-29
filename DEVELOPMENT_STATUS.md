# Sunpatch — development status

**Checkpoint:** 2026-11-29. This is a recorded observation, not a guarantee of current repository state. Read the latest active PR checkpoint and verify live refs before resuming. See [acceptance gates](docs/ACCEPTANCE.md) and [handover](docs/HANDOVER.md).

## Active gameplay milestone: PR11 — Shop economy

- [GitHub PR #12](https://github.com/chriswalker-afk/sunpatch/pull/12): open, not merged.
- Branch: `pr11-shop-economy`.
- Verified head: `94a6ef160a657621a57ac0f7271f5bab78f242ac`.
- Observed main: `535fb03186750e15db70ebdfa1ff840cb65af906`.
- [Scene QA run 46249579814, attempt 1](https://github.com/chriswalker-afk/sunpatch/actions/runs/46249579814): completed, success, exact recorded head.
- Milestone brief: [PR11.md on the tested revision](https://github.com/chriswalker-afk/sunpatch/blob/94a6ef160a657621a57ac0f7271f5bab78f242ac/docs/PR11.md).

| Gate | State at checkpoint | Evidence |
|---|---|---|
| Unit tests | PASS: 67/67, 0 failed, skipped or cancelled | [Mathematics job](https://github.com/chriswalker-afk/sunpatch/actions/runs/46249579814/job/141304504234), TAP totals checked |
| Authored encounters | PASS: automated coverage of all 72 (12 × 6) | Mathematics job, including all 72 simulated encounters preserving inventory identity, cost and cash; browser regression |
| Static build | PASS | [Build job](https://github.com/chriswalker-afk/sunpatch/actions/runs/46249579814/job/141304504445) |
| Original practice, 12 training shifts and replay | PASS: 60 automated training playthroughs (12 × 5) | Five successful browser jobs; exact-head scene_check.py loops reviewed |
| Inventory, missing-value protection, record-only paths | PASS (automated regression) | Mathematics and browser jobs |
| Both deterministic economy days | PASS: 10 automated journeys (2 × 5) | Five successful browser jobs; exact-head economy assertions reviewed |
| Keyboard, emulated touch, resize, animation | PASS (automated regression) | Five successful browser jobs; source checks reviewed |
| Actual screenshot inspection | PENDING, all five sizes | Artifacts and read-only evidence steps available; no images inspected in this workflow-documentation session |
| Final merge | BLOCKED on manual graphical acceptance and final live-ref verification | Do not merge merely because CI passed |

## Viewport evidence register

All browser jobs, screenshot uploads and read-only evidence steps reported success. Artifact IDs below were listed as unexpired at the checkpoint. A successful upload is not a visual pass.

| Viewport | Browser job ID | Screenshot artifact ID | Automated | Actual inspection |
|---|---:|---:|---|---|
| 1920×1080 | 141304504406 | 15305119648 | PASS | PENDING |
| 1366×768 | 141304504363 | 15305631198 | PASS | PENDING |
| 1280×720 | 141304504392 | 15305685567 | PASS | PENDING |
| 1024×768 | 141304504385 | 15305466839 | PASS | PENDING |
| 844×390 | 141304504474 | 15305755858 | PASS | PENDING |

## Exact next action

1. Recheck PR #12 head/base and run/attempt metadata. If unchanged, reuse the recorded automated results; do not run them again just because a new chat started.
2. Inspect actual PR11 screenshot evidence at each pending viewport, particularly 844×390: selector/menu, till, tax and accounts, inventory, receipts/returns, closing ledger, rent due/paid/failed; preserve inherited training and practice appearance. Use the read-only evidence fallback in [ACCEPTANCE.md](docs/ACCEPTANCE.md) if ZIP extraction is unavailable. Record exact filenames or sheet labels, findings and any required fixes in PR #12.
3. If a flaw requires a code change, commit the fix, verify new exact-head CI and affected graphical evidence. If evidence cannot be inspected, mark blocked and do not merge.
4. Merge PR11 only once all acceptance gates pass and the user's merge instruction applies. Confirm the actual merge result and update the handover.
5. Next gameplay milestone: PR12 — Dynamic customer generation. Follow the agreed specification (seeded reproducibility, mathematical validation, stock awareness, financial feasibility); preserve original practice, authored training and deterministic economy demonstrations. Consult the roadmap and relevant existing engine/inventory/economy contracts before implementation; this checkpoint is not a full generator specification.

Workflow documentation is intentionally separate from the active gameplay branch. A documentation change must not silently change or replace the tested PR11 head.
