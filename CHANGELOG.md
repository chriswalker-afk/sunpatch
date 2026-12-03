# Changelog

Sunpatch is a static, single-screen solarpunk community shop for practising percentages. Milestone IDs (PR00–PR18) are not GitHub pull-request numbers; each milestone's brief is in `docs/`.

## Unreleased — fixes after 1.0.0

- **Object hints always on top:** hints are drawn in one layer above the whole scene and placed to stay on screen beside their object, so the shelf, price guide, sign, speech bubble and other objects can no longer paint over or clip them. When one object has keyboard focus and the pointer is over another, the pointed-at hint shows.
- **Restored styles lost in 1.0.0:** leftover merge-conflict lines in `styles.css` made browsers drop the class-code note style on planning slips and the radio version-line style. Removed, with a test that fails if conflict markers reach any tracked file.

## 1.0.0 — release candidate (PR18 Final QA)

First complete release.

- **Training:** twelve independently selectable percentage shifts (72 authored encounters) with Sprig's fading guidance, worked corrections and no answer leakage; original four-trade practice.
- **Shop economy:** cash, separately held tax, inventory lots with conditions, cost of sales, receipts and partial refunds, record-only documents and daily rent; two deterministic demonstrations.
- **Generated days:** seeded, reproducible, mathematically valid, inventory-aware and solvable.
- **Community trust:** the community plant, customer reactions and the trust-failure path.
- **Campaign:** multi-day cash, stock and trust carry-over with tax remittance; one validated local save with safe resume, conflict, quota and corruption handling.
- **Home storefront:** Continue/New campaign, handbook, album, settings and Sprig's guide.
- **Rewards:** training stars and eight cosmetic keepsakes (no advantages, no purchases); handbook ticks for exploratory modes.
- **Polish:** optional sound effects (off by default), reduced motion, a responsive layout down to 844×390 and at 150%/200% zoom, an accessibility audit (axe, contrast, keyboard-only play, text spacing, forced colours), and scaling for very large screens.
- **Final QA:** an independent maths oracle that checks every worked step; an 8,192-day standalone sweep and a 20,480-day campaign sweep; an answer key for owner review; a per-capture screenshot checklist; and production checksum verification.

No accounts, backend, analytics, adverts or personal data. Progress is stored only in the browser.
