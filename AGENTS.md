# Sunpatch development instructions

Read [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md), then [the acceptance gates](docs/ACCEPTANCE.md) and [handover procedure](docs/HANDOVER.md) before changing code. Read the latest relevant PR checkpoint and verify the live PR head against it. The status file is a dated checkpoint, not a substitute for live GitHub state.

- Respect the [roadmap](docs/ROADMAP.md), [visual contract](docs/VISUAL_CONTRACT.md), [curriculum](docs/CURRICULUM.md) and relevant milestone brief. Milestone IDs (PR11, PR12, etc.) are not GitHub PR numbers.
- Work on focused branches; keep implementation, acceptance and the next feature in separate bounded sessions when practical.
- Preserve all existing modes, authored encounters, mathematical correctness, economy/inventory invariants, and graphical acceptance standards. Never lower a gate merely to obtain green CI.
- Start with PR metadata, exact head/base SHA, latest run/attempt and job summaries. Read targeted source ranges, changed filenames and individual patches. Filter logs to failure excerpts and concise test totals before returning them; do not paste full logs or image base64 into chat.
- A successful check is reusable only for its recorded revision and relevant inputs. Recheck live head/base, changed files and run attempt; invalidate affected evidence when implementation, tests, workflow, assets, build inputs or base integration changes. Never relabel old evidence as testing a new SHA.
- Inspect actual browser screenshots at all five sizes for every gameplay PR. CI success, artifact listings, pixel bounds and generated image descriptions are not visual approval. Record per-viewport results and unresolved problems.
- Save a compact checkpoint after significant progress, especially before moving on to another phase. After an acceptance run, record evidence in the PR conversation rather than adding a docs-only commit that changes the tested head. Follow the resume procedure in HANDOVER.md.
- Merge only when the user has authorized it and every applicable gate is verified for the final revision. If blocked, preserve the branch, report the blocker and give the exact next action. Do not merge PR11 or start PR12 just because this workflow documentation exists.

At the end of a session, provide the PR link, exact head SHA, gate summary, outstanding actions and a ready-to-send continuation prompt.
