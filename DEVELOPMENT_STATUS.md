# Sunpatch — development status

**Checkpoint:** 2026-12-04 (Asia/Brunei), after the post-1.0.0 hint-stacking fix (#24) and the CI reliability follow-ups (#25, #26, #28). Recorded observations, not a guarantee of current repository state. Verify live refs and the latest PR checkpoint on resumption. Follow [AGENTS.md](AGENTS.md), [acceptance gates](docs/ACCEPTANCE.md) and [handover procedure](docs/HANDOVER.md).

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

## Accepted gameplay and production — PR14 — Campaign progression and local saves

[GitHub PR #17](https://github.com/chriswalker-afk/sunpatch/pull/17) merged at `3cf6bbd6ede2fba0d4b30f80f012f8b412ea8849` ([checkpoint](https://github.com/chriswalker-afk/sunpatch/pull/17#issuecomment-7267456100)). See [PR14 brief](docs/PR14.md).

## Accepted gameplay and production — PR15 — Home and storefront navigation

- [GitHub PR #18](https://github.com/chriswalker-afk/sunpatch/pull/18) merged at `8a7fed35334110fe5b39a9480e5585c81bdfd685` (merge of tested head `c152e6106d84acabaffbd4f924822e4adbfc5c8a` onto unchanged base `3cf6bbd…`).
- Exact-head [run 46348864307, attempt 2](https://github.com/chriswalker-afk/sunpatch/actions/runs/46348864307): 86/86 unit tests and all five browser shards passed (60 training, 10 economy, generated, community, campaign and PR15 storefront journeys). [Final acceptance checkpoint](https://github.com/chriswalker-afk/sunpatch/pull/18#issuecomment-7270317745): original PNGs from all five artifacts viewed directly — 19 storefront states plus default/radio scenes at every viewport, 13 campaign states at 844×390 — PASS at all five sizes.
- Main [run 46364269595](https://github.com/chriswalker-afk/sunpatch/actions/runs/46364269595): all seven QA jobs and Pages deploy succeeded. Live https://sunpatch.mrwalkermaths.com/ verified: 27/27 published files match the `scripts/build.py` output of the merge commit by SHA-256; storefront root and `shop.html?entry=3` load without page errors or page scroll at 844×390 and 1920×1080.
- Root is now the illustrated storefront; the original shop lives at `shop.html` with whitelisted `?entry=` intents. See [PR15 brief](docs/PR15.md).
- Non-blocking notes for PR17 polish/accessibility: transient rent-notice focus hint briefly covers the "Price guide" label after resume/reload (inherited from PR14); PR14 campaign setup/confirmation slips use 12–13px labels at 1920×1080.

## Accepted gameplay and production — PR16 — Rewards and cosmetics

- [GitHub PR #20](https://github.com/chriswalker-afk/sunpatch/pull/20) merged at `2a979fd578041cdae5bb27c29694e2c022c6caad` (merge of tested head `815d175b2cd6fc088bdf6eabc2193c85cd553d60` onto unchanged base `8a7fed3…`). [Specification](https://github.com/chriswalker-afk/sunpatch/pull/18#issuecomment-7270982378), [owner decisions](https://github.com/chriswalker-afk/sunpatch/pull/18#issuecomment-7271025238), [PR16 brief](docs/PR16.md).
- Exact-head [run 46371676451, attempt 1](https://github.com/chriswalker-afk/sunpatch/actions/runs/46371676451): 98/98 unit tests; all five browser shards passed every inherited journey plus the PR16 rewards journeys. [Final acceptance checkpoint](https://github.com/chriswalker-afk/sunpatch/pull/20#issuecomment-7272333070): original PNGs from all five artifacts viewed (23 rewards captures, 12 affected completion ledgers, default shop and storefront per size). PASS at all five sizes.
- Main [run 46381478506](https://github.com/chriswalker-afk/sunpatch/actions/runs/46381478506): all seven QA jobs and Pages deploy succeeded. Live https://sunpatch.mrwalkermaths.com/ verified: 30/30 published files match the merge commit's build by SHA-256; live smoke test of album equip, storefront/shop skin and handbook stars at 844×390 and 1920×1080 ([production checkpoint](https://github.com/chriswalker-afk/sunpatch/pull/20#issuecomment-7272979251)).
- Separate validated `sunpatch.progress.v1` record (stars, eight cosmetic keepsakes, equipped choices); the campaign save schema is unchanged.

## Accepted gameplay and production — PR17 — Polish (motion, audio, responsive and accessibility)

- [GitHub PR #21](https://github.com/chriswalker-afk/sunpatch/pull/21) merged at `b9f94fee763da2469f92c77232a9f9bc6eb37a4a` (merge of tested head `75c43328d438af1091b1d40791da7a3f3c16af64` onto unchanged base `2a979fd…`). [Specification](https://github.com/chriswalker-afk/sunpatch/pull/20#issuecomment-7273010062), [owner decisions](https://github.com/chriswalker-afk/sunpatch/pull/20#issuecomment-7273063110), [PR17 brief](docs/PR17.md).
- Exact-head [run 46418607820, attempt 1](https://github.com/chriswalker-afk/sunpatch/actions/runs/46418607820): 104/104 unit tests. All five browser shards and all five sound-on shards passed every inherited, PR16 and PR17 journey, with 0 axe findings and the text-size thresholds met. [Final acceptance checkpoint](https://github.com/chriswalker-afk/sunpatch/pull/21#issuecomment-7278656447): original PNGs viewed at all five sizes, plus audit/zoom, text-spacing and forced-colours captures. One defect (clipped compact selects) was fixed and re-verified.
- Main [run 46420355966](https://github.com/chriswalker-afk/sunpatch/actions/runs/46420355966): all 12 QA jobs and Pages deploy succeeded. Live https://sunpatch.mrwalkermaths.com/ verified: 32/32 published files match by SHA-256; live smoke test of the sound default/toggle/cues, compact selects and the below-minimum prompt ([production checkpoint](https://github.com/chriswalker-afk/sunpatch/pull/21#issuecomment-7278836731)).
- Sound is off by default (`sunpatch.sound.v1`). Handbook completion ticks use `sunpatch.completions.v1`. Campaign and progress save formats are unchanged. axe-core 4.14.0 is a pinned dev dependency only.

## Accepted gameplay and production — PR18A — Campaign onboarding (owner request)

- [GitHub PR #23](https://github.com/chriswalker-afk/sunpatch/pull/23) merged at `09d02605288d565b0c8ac63afe23f2cab9293e7a` (tested head `4258535…`). [Specification and decisions](https://github.com/chriswalker-afk/sunpatch/pull/22#issuecomment-7293925817), [PR18A brief](docs/PR18A.md).
- **What changed:** no seeds for players (a teacher class code in storefront Settings reproduces days); every campaign day starts CLOSED with an empty window until the sign is flipped; Sprig's 12-beat diegetic shop tour runs on the first campaign and can be replayed. Save formats are unchanged.
- **Evidence:**
  - exact-head [run 46533043925](https://github.com/chriswalker-afk/sunpatch/actions/runs/46533043925), 12/12 jobs;
  - [acceptance checkpoint](https://github.com/chriswalker-afk/sunpatch/pull/23#issuecomment-7300123334): PASS at all five sizes;
  - main [run 46577385456](https://github.com/chriswalker-afk/sunpatch/actions/runs/46577385456) plus deploy; 33/33 live checksums; [production checkpoint](https://github.com/chriswalker-afk/sunpatch/pull/23#issuecomment-7301111330).

## Released — v1.0.0 — PR18 Final QA

- [GitHub PR #22](https://github.com/chriswalker-afk/sunpatch/pull/22) merged at `00e6dfed0f052c6d5d4cee0fd8c1b648d0a30e2c` (tested head `dbd25f2…`, rebased onto PR18A). [Specification](https://github.com/chriswalker-afk/sunpatch/pull/21#issuecomment-7278862757), [owner decisions](https://github.com/chriswalker-afk/sunpatch/pull/21#issuecomment-7293532461), [PR18 brief](docs/PR18.md), [CHANGELOG](CHANGELOG.md).
- **Answer key** (72 authored encounters plus appendix, independent oracle working): **signed off by the owner** on 2026-12-01.
- **Exact-head CI:**
  - [Scene QA 46579497597](https://github.com/chriswalker-afk/sunpatch/actions/runs/46579497597): 112/112 unit tests; 10 browser shards (sound off and on), 0 axe findings; screenshot checklist complete.
  - [QA sweep 46579497574](https://github.com/chriswalker-afk/sunpatch/actions/runs/46579497574): 8,192 standalone and 20,480 campaign days; 229,459 visits; 1,515 worked steps matched by the oracle; 0 failures.
  - [Final acceptance checkpoint](https://github.com/chriswalker-afk/sunpatch/pull/22#issuecomment-7301427235): every capture at all five sizes (1,484), PASS; two defects found and fixed (checklist upload order, storefront tap highlight).
- **Main:** [run 46584649523](https://github.com/chriswalker-afk/sunpatch/actions/runs/46584649523), 12 QA jobs and the Pages deploy succeeded.
- **Production, https://sunpatch.mrwalkermaths.com/:**
  - 34/34 published files match the merge commit's build by SHA-256;
  - QA artifacts (answer key, oracle, axe, docs) are not published (404);
  - HTTP redirects to HTTPS (301). GitHub Pages sends no HSTS header for custom domains.
  - Live end-to-end at 1920×1080, 1366×768, 1280×720, 1024×768 and 844×390:
    - version line, seedless planning, closed start, sign flip, a real trade with sound cues;
    - reload and Continue, a 3-star training shift, the economy demo;
    - the below-minimum prompt.
    
    0 page errors and 0 HTTP errors.
- **Release tag:** none on GitHub. An annotated `v1.0.0` on `00e6dfe` was made locally but could not be pushed (the session proxy blocks tag pushes); the owner decided on 2026-12-04 not to pursue the tag.

## Post-1.0.0 fix — object hints drawn above the scene (#24)

- [GitHub PR #24](https://github.com/chriswalker-afk/sunpatch/pull/24) merged at `a00ece3657369d4b2d1997d994de337809abdb9c` (tested head `40ac9a2…` onto unchanged base `00e6dfe…`). Owner report: help panels (object hints) appeared behind scene elements.
- **What changed:**
  - One top-level `#scene-hint` layer shows the current object hint above the whole scene, placed beside its object and inside the viewport. Each `.prop-tip` still controls when the hint shows and remains its accessible text. The pointer wins over keyboard focus.
  - Removed git conflict markers that the PR18 rebase left in `styles.css`. They had made 1.0.0 drop the class-code note and radio version-line styles. A unit test now fails on conflict markers in any tracked file.
  - New browser journey `scripts/hint_check.py`: 33 hints per size, hover and focus.
- **Evidence:**
  - exact-head [run 47021783040](https://github.com/chriswalker-afk/sunpatch/actions/runs/47021783040), 12/12 jobs; 113 unit tests;
  - [acceptance checkpoint](https://github.com/chriswalker-afk/sunpatch/pull/24#issuecomment-7365905317): PASS at all five sizes;
  - main [run 47023944315](https://github.com/chriswalker-afk/sunpatch/actions/runs/47023944315), attempt 2 (attempt 1's 1280x720 job hung in browser install and was cancelled and re-run with owner approval), plus deploy;
  - 34/34 live checksums; hint check passed against the live site; [production checkpoint](https://github.com/chriswalker-afk/sunpatch/pull/24#issuecomment-7366766719).
- **Version:** still 1.0.0 (owner: no bump). CHANGELOG lists the fix under "Unreleased". If a 1.0.1 is wanted, the owner says so.

## CI reliability — browser installs (#25, #26, #28)

- **Problem:** the browser jobs install Chromium's system packages, mostly fonts the screenshots depend on, from the runner's Ubuntu mirror. That mirror sometimes slows to about 60–100 KB/s or stops answering. On 2026-12-03/04 this stalled jobs on main before any test ran and held up the Pages deploy.
- [PR #25](https://github.com/chriswalker-afk/sunpatch/pull/25) merged at `5160c8e…` (tested head `0e68e5f…`): `timeout-minutes: 20` on both browser jobs, so a stuck job fails instead of waiting up to 6 hours. Main [run 47029822061](https://github.com/chriswalker-afk/sunpatch/actions/runs/47029822061) passed 12/12.
- [PR #26](https://github.com/chriswalker-afk/sunpatch/pull/26) merged at `dc4e8ab…` (tested head `850635f…`): time-limited install tries with one retry. **This was a regression.** The killed try's `apt-get`, started through `sudo`, kept the package lock, so the retry failed at once. Main [run 47235972048](https://github.com/chriswalker-afk/sunpatch/actions/runs/47235972048) failed (`browser (1920x1080)`). It also could not help with a slow, rather than dead, mirror.
- [PR #28](https://github.com/chriswalker-afk/sunpatch/pull/28) merged at `a3805ac…` (tested head `2d6b55b…`):
  - **How it works now:** `scripts/ci_install_browser.sh` asks Playwright for its package list (`install-deps --dry-run`) and installs only the packages the runner lacks (7 font packages, 9 `.deb` files) from an Actions cache (`ci-apt-debs-ubuntu-24.04-playwright-1.51.0-v1`).
  - **Cache miss:** it uses the mirror with one try of up to 12 minutes, with short apt network timeouts and `timeout` run as root so apt stops with it, then saves the packages to the cache.
  - **Rendering:** the same fonts as before, so unchanged.
  - **Evidence:** [checkpoint](https://github.com/chriswalker-afk/sunpatch/pull/28#issuecomment-7397947862); a cache-hit job installed the packages in about 8 s. Main [run 47248517749](https://github.com/chriswalker-afk/sunpatch/actions/runs/47248517749) passed 13/13 including the deploy, and saved the main-scope cache.
- Unit tests in `tests/release.test.js` keep the job limit, the cache step and the guarded install in place. No game, asset or published-build changes.
- **If a browser job still fails in setup:** re-run only that job (`Re-run failed jobs`); the deploy follows when it passes. After upgrading Playwright, the first run on main fills a new cache.

## Maintenance

See the v1.0 maintenance section of [docs/HANDOVER.md](docs/HANDOVER.md): how to run the oracle, the sweep and the checklist, and how to add an encounter safely. Open ideas after 1.0: rewards for exploratory modes (owner decision: ticks only for now); scaling shop-scene type on very large screens; an optional screen-reader check ([docs/SCREEN_READER_CHECK.md](docs/SCREEN_READER_CHECK.md)).
