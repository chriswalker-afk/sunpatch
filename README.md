# Sunpatch — The Community Shop

A single-screen solarpunk shopkeeping game for learning percentages. Serve a living community, inspect goods, calculate fair prices and keep the shop thriving.

## Design baseline
- [Game specification](docs/GAME_DESIGN.md)
- [Visual design contract](docs/VISUAL_CONTRACT.md)
- [Percentage curriculum](docs/CURRICULUM.md)
- [Development roadmap](docs/ROADMAP.md)

## Playable practice shift (PR05)

Run `python scripts/build.py` and `python -m http.server 8000 --directory dist`. Open http://localhost:8000 in a landscape browser. Open physical shop objects, turn price guide pages and inspect stock. Meet four community members, advance or revisit dialogue, and complete four real transactions using the physical calculator and till, and ring the bell after each correct price. Inspect receipts in the ledger. The practice shift has no rent and can be replayed after completion or loss of trust. Full campaign economy and curriculum levels remain future milestones. Run its unit/property tests with Node 22+ and `npm test` (no dependencies).

[PR01 implementation and QA](docs/PR01.md) · [PR02 interaction design and QA](docs/PR02.md) · [PR03 customers and dialogue](docs/PR03.md) · [PR04 percentage engine](docs/PR04.md) · [PR05 transactions](docs/PR05.md).

### PR06: Sprig's guided tutorials
Click Sprig for an optional walkthrough. The first trade is fully guided; later visits fade towards independent work. Guidance never blocks trading or fills the till. See [PR06 design and QA](docs/PR06.md).

### PR07: training shifts 1–4
Click the wall practice notice to choose any of four independently accessible, six-customer percentage shifts, or return to the original practice. Training trades are simulated (no rent, cash or stock constraints), with first-attempt accuracy and completion in the ledger. A selection starts a fresh shift. See [PR07](docs/PR07.md).

### PR08: training shifts 5–7
Three more independent six-customer shifts teach successive increases, successive decreases and mixed changes. The item ticket lists both conditions in application order; the same local guide rules drive the engine and Sprig. The first visit demonstrates two multipliers without filling the till, later visits fade, and a mistaken total opens two-step feedback. See [PR08](docs/PR08.md).
