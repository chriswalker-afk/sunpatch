# Sunpatch — The Community Shop

A single-screen solarpunk shopkeeping game for learning percentages. Serve a living community, inspect goods, calculate fair prices and keep the shop thriving.

## Design baseline
- [Game specification](docs/GAME_DESIGN.md)
- [Visual design contract](docs/VISUAL_CONTRACT.md)
- [Percentage curriculum](docs/CURRICULUM.md)
- [Development roadmap](docs/ROADMAP.md)

## Customer scene preview (PR04)

Run `python scripts/build.py` and `python -m http.server 8000 --directory dist`. Open http://localhost:8000 in a landscape browser. Open physical shop objects, turn price guide pages and inspect stock. Meet four community members, advance or revisit dialogue, and preview the next visitor using the bell on the final line. The exact percentage engine is implemented independently; calculator arithmetic and trading UI remain future milestones. Run its unit/property tests with Node 22+ and `npm test` (no dependencies).

[PR01 implementation and QA](docs/PR01.md) · [PR02 interaction design and QA](docs/PR02.md) · [PR03 customers and dialogue](docs/PR03.md) · [PR04 percentage engine](docs/PR04.md).
