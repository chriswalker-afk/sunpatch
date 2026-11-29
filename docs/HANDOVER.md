# Context-efficient development and handover

Goal: resume a partially completed milestone from GitHub without repeating verified work or consuming a conversation with full diffs, logs, and images.

## Source of truth

1. On session start, read root [DEVELOPMENT_STATUS.md](../DEVELOPMENT_STATUS.md) and [AGENTS.md](../AGENTS.md) from main (or the workflow documentation PR until merged).
2. Check live open PRs and the active PR's latest structured **Sunpatch checkpoint** comment. A newer verified PR checkpoint takes precedence over an older status-file snapshot; GitHub refs, run metadata and actual evidence take precedence over both. Resolve disagreement before writing. Do not assume an old PR head is still current.
3. Read only the milestone brief, related contracts and targeted files. Separate the milestone ID from the GitHub PR number.

## Bounded sessions

- **Implementation:** identify scope, inspect targeted source/patches, implement and test, commit on focused branch, open/update PR, write a checkpoint. Group related changes in atomic commits. If unfinished, record what actually landed and where to resume.
- **Acceptance:** check exact head and base against the checkpoint, inspect run/job summaries, isolate failures, fix only what's needed, verify the new revision and inspect actual screenshots. Keep a per-viewport review ledger. Merge only after all gates and user authorization. Do not automatically take on the next substantial milestone in this same session.
- **Next milestone:** start a fresh session with the merged result and the relevant brief. Record any change to scope or unresolved decision.

Use full logs only when a specific failure needs them. Filter within the tool or locally to test totals, first failing assertion plus nearby context, and concise diagnostic excerpts. Read individual file ranges/patches instead of repeatedly loading the codebase. Avoid returning large binary/base64 payloads into chat; decode selected image sheets in a suitable environment and inspect the rendered images. Do not trade away tests or visual inspection to reduce context.

## Write checkpoints, not transcripts

Update the root status file at planned implementation/merge milestones when doing so is compatible with the branch workflow. The file is a compact repository entry point, not a live database. Before/after CI and during visual review use a new or updated PR checkpoint comment (no code SHA change); do not commit a status-only change to an already-tested gameplay branch just to record passing tests. After merge, carry the durable status forward in a separate focused documentation change or the next appropriate implementation commit. Keep current checkpoint short; use links to older comments/runs rather than copying logs. An interrupted session should leave the last completed step recorded, including any uncommitted or unverified work.

Copy this template into a PR conversation comment at each significant milestone (especially before ending a session or switching phases). For in-progress visual review, update the checkpoint as each viewport is inspected.

```markdown
## Sunpatch checkpoint — YYYY-MM-DD HH:MM TZ
- Milestone / GitHub PR / branch / phase:
- Exact head SHA / base SHA:
- Last confirmed commit / work landed:
- CI run URL, run attempt, job IDs and conclusion:
- Gate outcomes (PASS / FAIL / PENDING / BLOCKED / N/A + evidence):
  - Unit tests: passed/total; authored encounters:
  - Static build:
  - Training journeys: passed/60; practice/interaction/other regressions:
  - Economy journeys: passed/10; new feature gates:
- Graphical evidence (record each: viewport, artifact/job, exact PNG/sheet,
  actual inspection result, findings):
  - 1920x1080:
  - 1366x768:
  - 1280x720:
  - 1024x768:
  - 844x390:
- Known defects, blockers, open decisions:
- Changes since last verified revision / evidence invalidated:
- Exact next action (single bounded task):
- Merge authorization / merged SHA / deployment verification, if applicable:
```

Do not include credentials, entire logs, raw base64, private local paths or speculative test passes. Use explicit PENDING/BLOCKED when a result is not available. A checkpoint is not an approval; never fabricate a verified result.

## Reuse and invalidation

Same exact candidate, same relevant base/integration and test inputs, matching run attempt and artifacts: reuse confirmed results without rerunning. If only some viewport inspections are complete, resume the pending ones. If changed, inspect the diff and identify affected evidence; run the full required exact-head automated suite and re-review affected graphical evidence on the final candidate, preserving the mandatory five-size graphical gate for gameplay changes. Do not transfer a visual PASS across revisions without establishing that its relevant scene, assets, test inputs and rendering are unchanged; record the justification and source revision, and inspect new evidence whenever uncertain. A rerun, expired artifact, changed test suite or new failure may require fresh evidence.

## Resume prompt

> Resume Sunpatch from DEVELOPMENT_STATUS.md and the latest Sunpatch checkpoint on the active GitHub PR. Verify live head/base and CI identity, reuse only valid recorded evidence, complete the exact next action, and update the checkpoint. Preserve all acceptance gates. Report blockers rather than merging prematurely. End with the next bounded prompt.

The user should be able to issue this in a new conversation without reconstructing the old transcript.
