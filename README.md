# Sunpatch — The Community Shop

A single-screen solarpunk shopkeeping game for learning percentages. Serve a living community, inspect goods, calculate fair prices and keep the shop thriving.

## Development workflow
Start with [current development status](DEVELOPMENT_STATUS.md), [acceptance gates](docs/ACCEPTANCE.md) and [handover procedure](docs/HANDOVER.md). The latest checkpoint on the active PR records exact-revision evidence and the next bounded action. See [agent instructions](AGENTS.md) for the repository workflow.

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

### PR09: training shifts 8–12
Five new independent six-visit shifts complete the percentage curriculum. Missing-amount invoices and reverse-percentage receipts show only the known amount and rate; record-only requests have their own till and ledger labels. The existing notice turns between two pages. Mixed orders do not announce their technique. See [PR09](docs/PR09.md).

### PR11: shop economy
Open the wall notice, turn to page two and choose Shop economy. Play a deterministic shop day or a cash-short day. The till shows spendable cash, the ledger separates tax, inventory, cost of sales and profit, and rent is settled once on closing. Returns use the original receipt. Training and practice retain their existing rules. See [PR11](docs/PR11.md).

### PR12: generated shop days
Open the wall notice, turn to page two, select Shop economy → Generated day. Choose a decimal seed (0–4294967295), simple or mixed mathematics, and starting cash ($100 or $40). Open the shop for eight validated visits. The closing bell replays the same day; the notice lets you choose a new seed. Campaign progression and saves are not included yet. See [PR12](docs/PR12.md).
