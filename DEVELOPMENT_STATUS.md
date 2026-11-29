# Sunpatch — development status

**Checkpoint:** 2026-11-29 (Asia/Brunei). Recorded observations, not a guarantee of current repository state. Verify live refs and the latest PR checkpoint on resumption. Follow [AGENTS.md](AGENTS.md), [acceptance gates](docs/ACCEPTANCE.md) and [handover procedure](docs/HANDOVER.md).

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

## Next gameplay milestone: PR12 — Dynamic customer generation

**Not started.** No generator code, tests or feature branch created in the acceptance session.

Start a fresh implementation session. Verify main and any open PRs. Read [ROADMAP.md](docs/ROADMAP.md), [GAME_DESIGN.md](docs/GAME_DESIGN.md), [CURRICULUM.md](docs/CURRICULUM.md), [PR11.md](docs/PR11.md) and the relevant current engine/inventory/economy contracts; follow the agreed generator specification (seeded reproducibility, mathematical validation, stock-aware and financially feasible generation). Do not alter the original practice, all 12 authored training shifts or deterministic economy demonstrations. Require bounded generation, graceful exhaustion and targeted tests for invalid/unavailable candidates, reproducible seeds and transaction feasibility. Preserve and extend all existing regression/visual gates. Open a focused PR and checkpoint its exact head and verification state before ending the implementation session; leave final acceptance for a bounded follow-up.

**Next action:** implement PR12 from the accepted baseline in a new conversation. Do not rerun PR11's unchanged acceptance just to resume. New PR12 changes must pass their own exact-head CI and graphical acceptance.

This file is a docs-only post-merge status update; the linked gameplay merge commit is the verified runtime baseline. No post-merge deployment verification was requested or performed.
