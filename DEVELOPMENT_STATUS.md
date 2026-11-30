# Sunpatch — development status

**Checkpoint:** 2026-11-30 (Asia/Brunei). Recorded observations, not a guarantee of current repository state. Verify live refs and the latest PR checkpoint on resumption. Follow [AGENTS.md](AGENTS.md), [acceptance gates](docs/ACCEPTANCE.md) and [handover procedure](docs/HANDOVER.md).

## Last accepted gameplay milestone: PR11 — Shop economy

- [GitHub PR #12](https://github.com/chriswalker-afk/sunpatch/pull/12): accepted and merged.
- Exact tested head: `94a6ef160a657621a57ac0f7271f5bab78f242ac`.
- Verified gameplay merge commit on main: `79bb5f6e1e826fcab9315d09cd67b73392774aa4`.
- [Scene QA run 46249579814, attempt 1](https://github.com/chriswalker-afk/sunpatch/actions/runs/46249579814): success for the exact tested head.
- Documentation-only [PR #13](https://github.com/chriswalker-afk/sunpatch/pull/13) merged first at `ca5fe3df976255a9f26a963ab7c1c4697e025b45`; [run 46252880609](https://github.com/chriswalker-afk/sunpatch/actions/runs/46252880609) passed all seven jobs. Compared tested gameplay head to actual gameplay merge: only AGENTS.md, DEVELOPMENT_STATUS.md, README.md, docs/ACCEPTANCE.md, docs/HANDOVER.md differ. No runtime, asset, test, workflow or build inputs changed. Existing exact-head automated and graphical evidence therefore remains applicable.
- [PR11 brief](docs/PR11.md); [graphical review checkpoint](https://github.com/chriswalker-afk/sunpatch/pull/12#issuecomment-7254542913); [final acceptance record](https://github.com/chriswalker-afk/sunpatch/pull/12#issuecomment-7254558537).

| Gate | Verified result |
|---|---|
| Unit tests | PASS: 67/67; zero failures, skips or cancellations |
| Authored encounters | PASS: all 72 (12 × 6) covered |
| Static build | PASS |
| Practice and 12 independent training shifts | PASS: 60 automated training playthroughs (12 × 5) |
| Inventory, missing values, record-only transactions | PASS: automated regression |
| Economy | PASS: both deterministic demonstrations at every size (10 journeys), accounting and rent invariants |
| Keyboard, emulated touch, resize, animation | PASS: automated regression |
| Actual screenshot review | PASS: five viewports; 24 checksum-verified read-only sheets of actual browser captures |
| Final merge | PASS: confirmed merged and main at gameplay merge commit before this documentation update |

### Graphical evidence register

Source: run 46249579814, attempt 1. Read-only CI contact sheets decoded, checksum-verified and visually inspected. Original ZIPs were not separately extracted.

| Viewport | Browser job | Screenshot artifact | Reviewed sheets |
|---|---:|---:|---|
| 1920×1080 | 141304504406 | 15305119648 | economy, inventory, overview, mixed — PASS |
| 1366×768 | 141304504363 | 15305631198 | economy, inventory, overview, mixed — PASS |
| 1280×720 | 141304504392 | 15305685567 | economy, inventory, overview, mixed — PASS |
| 1024×768 | 141304504385 | 15305466839 | economy, inventory, overview, mixed — PASS |
| 844×390 | 141304504474 | 15305755858 | economy, inventory, overview, mixed, shift-8 through shift-11 — PASS |

All 11 economy, 10 inventory and 15 overview frames per viewport inspected; mixed detail crops checked at all five sizes and guided/correction detail crops additionally inspected at 844×390. No blocking composition defect found. Refund unknowns, cash/tax, rent states, independent mixed prompts, correction working, lot conditions and core controls remain clear. Other inherited guided panels remain covered by prior acceptance and current automated tests; redundant original images were not re-extracted. No gameplay fix was needed in the acceptance session.

PR11 happy-path closing totals: cash $153.50, available $144.50, tax $9.00, inventory $151.30, net sales $90.00, COGS $50.00, profit $15.00, rent paid $25.00. Cash-short demonstration: $10.00 remaining, rent unpaid and failed state.

## Accepted production baseline — deployment PR #14

- [PR #14](https://github.com/chriswalker-afk/sunpatch/pull/14) accepted and merged at `a7a166d2d37c1a57efd9a6e781997c5128998bb1`. Exact main run [46334307635](https://github.com/chriswalker-afk/sunpatch/actions/runs/46334307635) passed all seven QA jobs, deployment, public DNS, trusted HTTPS and all 17 published asset checksums. [Final deployment checkpoint](https://github.com/chriswalker-afk/sunpatch/pull/14#issuecomment-7266108521). Gameplay remains PR11. Live site https://sunpatch.mrwalkermaths.com/.

## Accepted gameplay and production — PR12

PR #15 merged at `13e6c28ade86e37e7416bbef7803502a51cb7c63`. [Final checkpoint](https://github.com/chriswalker-afk/sunpatch/pull/15#issuecomment-7266493766), [production run 46336957440](https://github.com/chriswalker-afk/sunpatch/actions/runs/46336957440): all 72 unit tests, 256 generated days, 60 training journeys, 10 economy journeys, 15 generated browser journeys, all five actual graphical layouts and exact HTTPS 18-file deployment verified. See [PR12 brief](docs/PR12.md).

## Accepted gameplay and production — PR13 — Community happiness and trust

PR #16 merged at 5dfcb90e47200219296a73621897bbcf5c3c86a2. Exact main run [46340285643](https://github.com/chriswalker-afk/sunpatch/actions/runs/46340285643) passed all seven QA jobs and deployed public HTTPS with 19/19 checksums. [Production acceptance checkpoint](https://github.com/chriswalker-afk/sunpatch/pull/16#issuecomment-7267095697). See [PR13 brief](docs/PR13.md).

## Active gameplay milestone: PR14 — Campaign progression and local saves

Candidate on `pr14-campaign-saves`, [GitHub PR #17](https://github.com/chriswalker-afk/sunpatch/pull/17). See [PR14 brief](docs/PR14.md) and the latest persistent PR checkpoint for exact head, run, results and blockers. Preserve all inherited gates and inspect actual captures across all five sizes before merging. PR15 home screen is deferred.

## PR15 — Home and storefront navigation
PR14 production accepted at 3cf6bbd6ede2fba0d4b30f80f012f8b412ea8849 ([checkpoint](https://github.com/chriswalker-afk/sunpatch/pull/17#issuecomment-7267456100)). PR15 implementation branch pr15-storefront; see docs/PR15.md and latest PR checkpoint. Acceptance pending.
