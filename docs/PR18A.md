# PR18A — Campaign onboarding

Owner request on 2026-11-30, after PR18 CI. Baseline `b9f94fee763da2469f92c77232a9f9bc6eb37a4a`. Copied verbatim from the [specification and owner decisions](https://github.com/chriswalker-afk/sunpatch/pull/22#issuecomment-7293925817). Implementation notes follow.

## Specification: PR18A — Campaign onboarding (owner request, specification and decisions)
Requested by the owner on 2026-11-30, after PR18 CI. Gameplay work, so it gets a focused PR off `main` (`b9f94fe`). PR18 (#22) stays draft, is rebased afterwards, and its final-QA evidence is regenerated on the combined head. Save formats `sunpatch.campaign.v1`, `.progress.v1`, `.completions.v1`, `.sound.v1` and `.motion.v1` are unchanged. "Twig" in the request is read as **Sprig**.

**Owner decisions (answered):**
1. **Seed:** hidden and random for players; a teacher **class code** in storefront Settings reproduces days for a class.
2. **Empty window and flipping the sign:** **campaign only**. Every campaign day, including after rollover, starts CLOSED with nobody at the window.
3. **Tutorial:** runs automatically on the **first campaign on this device**; skippable at any beat; replayable.
4. **Tutorial content:** all four areas (opening and the day; money; stock and prices; trust and saving).

### 1. Seeds and class code
- **Planning slips:** both "Plan a campaign" and "Plan a shop day" lose the Seed field and the New seed key. Each start draws a fresh random seed with `crypto.getRandomValues`. Maths (Simple/Mixed) and Starting cash ($100/$40) stay.
- **Class code:** storefront Settings gains a "Class code (teachers)" field: digits only, 0–4294967295, validated exactly like today's seed, with Save and Clear.
  - It's stored as `sunpatch.classcode.v1`: a separate strict key that fails safe to "no code".
  - While a code is set, both planning slips show "Class code 1234 · same days as your class", and that code is the seed. The same code plus the same Maths/Cash settings gives the same days on every device.
- **Never shown to players as a seed:** the ledger, the album and save errors never display the seed. The campaign save still stores it internally, as now.

### 2. Closed start (campaign only)
- **Fresh campaign day** (new campaign, or Next day after rollover): the sign shows **CLOSED**; the window and tray are empty, with no customer, speech bubble, item or ticket; the till and inspect controls are disabled. Sprig's tag reads "Flip the sign".
- **Opening:** activating the sign (click, tap, Enter or Space) flips it to OPEN, with a card-flip animation (instant under reduced motion) and the bell cue if sound is on. The first customer then walks up.
- **Derived, not saved:** a day is "not yet opened" when it has no submitted trade. So reloading before opening shows CLOSED again, and resuming mid-day opens directly. The campaign save is unchanged.
- **After opening:** the sign keeps its existing role (status and Return to storefront).

### 3. Sprig's campaign tour (diegetic)
Sprig points at each real object; the object is highlighted; one short line at a time appears in Sprig's panel (1–2 lines) with **Next**, **Back** and **Skip tour**. A polite live region announces each line. Focus stays where the player is; Escape closes the panel and pauses the tour. Beats:
1. **Sprig** — "Welcome to your own shop! I'll show you around before we open."
2. **Clock** — "This is day 1. Each day you pay the rent, the shop survives another day."
3. **Shelves** — "Our stock. Tags show how many we have. We can only sell what's on the shelf."
4. **Price guide** — "Today's price rules: conditions, discounts and shop tax."
5. **Calculator** — "Work prices out here, or in your head. Your choice."
6. **Till** — "Type the amount, then press the tick. The till says buy, sell, refund or record."
7. **Cash drawer** — "Cash in the till. Tax we collect is set aside. It isn't ours to spend."
8. **Rent notice** — "Rent is due when we close. If we can't pay it, the campaign ends."
9. **Community plant** — "Trust. Fair prices help it grow; mistakes make it droop."
10. **Ledger** — "Every receipt goes here. The shop saves itself after each trade and day."
11. **Sign** — "Ready? Flip the sign to OPEN!" (The tour waits for the flip.)
12. **Window** — "Here's our first customer. Read the request, work out the price, then ring the bell."

The tour then ends, and Sprig's ordinary per-trade help remains.
- **Persistence:** `sunpatch.tutorial.v1` is a strict key: `campaign-tour:done` or `campaign-tour:skipped`. When it's unavailable, the tour runs at most once per page.
- **Replay:** "Shop tour" in Sprig's panel while the shop is closed, and "Replay shop tour" in the storefront's How to play.
- Training shifts and practice are unchanged.

### 4. Acceptance
- **Inherited suites unchanged in their assertions.** Only setup changes:
  - Tests that typed a seed set the class code instead. Campaign seeds 41/42 and generated fixtures stay deterministic.
  - Campaign journeys flip the sign before the first trade of each fresh day.
  - The invalid and over-long seed tests move to the class-code field, with the same validation rules and messages.
- **New unit tests:**
  - class-code parsing and storage;
  - the tour state machine (order, back, skip, pause, done flag, sign gating);
  - the derived "not yet opened" rule.
- **New browser journeys (`onboarding_check.py`) at all five sizes**, with sound on and off:
  - planning slips without a seed; two campaigns differ without a class code and match with one;
  - fresh day closed with an empty window and disabled till; flip by click, keyboard and touch;
  - customer arrives after the flip; reload before opening is CLOSED; reload mid-day is open; rollover Next day is CLOSED again;
  - full tour with every beat's target highlighted and announced; Back, Skip and Escape pause; second campaign has no automatic tour; replay from Sprig and the storefront;
  - reduced motion; no scroll or overlap; axe clean.
- **Graphical review:** view every tour beat, the closed day, the flip and the first arrival at all five sizes, plus the affected inherited captures (planning slips, campaign states, Settings with the class code).
- **Process:** a focused PR with persistent checkpoints; merge only with owner authorization after every gate passes on the exact head. Then rebase PR18 and regenerate its evidence.


---
_Generated by [Claude Code](https://claude.ai/code)_

## Implementation notes (branch `pr18a-campaign-onboarding`)
- **`onboarding.js`** (pure, with 5 unit tests):
  - class code: `parseClassCode` uses the old seed rule, digits 0–4294967295; key `sunpatch.classcode.v1`;
  - `startSeed`: the class code, or a fresh random seed;
  - `dayNotOpened`: true when a campaign day is trading at index 0 with no submit/advance event for that day, so it's derived from the existing replay events and the save format is unchanged;
  - the 12-beat `TOUR` and `tourEvent`/`tourView`;
  - `sunpatch.tutorial.v1` (`campaign-tour:done|skipped`).
- **Planning slips:** the Seed field and New seed key are removed. Without a class code, an unviable random seed is silently replaced (up to 12 tries); with a class code, failure shows "No campaign/shop day for this class code". A note shows when a code is set.
- **Storefront Settings:** class code field with Save/Clear; the invalid message is "Class code: 0–4294967295", as for the old seed. **How to play:** "Replay shop tour" clears the tour flag.
- **Shop, before the sign is flipped:**
  - `data-shop-closed` hides the customer, speech, tray item, ticket and till receipt;
  - those controls are `inert` and the till is disabled;
  - the sign reads CLOSED with the name "Shop closed sign, flip to open the shop";
  - Sprig's tag says "Flip the sign" and points at it.
  
  The flag is also set at load for `?entry=new|resume`, so no practice customer shows behind the plan.
- **Flipping the sign:** click, tap, Enter or Space. A card-flip animation plays (none under reduced motion), plus the bell cue when sound is on. Then the first customer arrives.
- **Tour:** rendered in Sprig's panel, with Back, Next (or "Let's trade" on the last beat) and Skip. Each beat highlights one real object with the existing coach highlight and is announced in the polite `#coach-live` region. Escape closes the panel; opening Sprig shows the current beat. Flipping early jumps to the window beat.
- **Tests:**
  - inherited journeys use `scripts/onboarding_setup.py`: class code instead of typing a seed, tour marked done unless under test, `ready()` flips a closed day first. Assertions are unchanged; the old seed-validation checks now target the class-code field with the same limits.
  - New: `scripts/onboarding_check.py` in every shard, with captures `<size>-onboarding-*`, and review sheet `onboarding-tour`.
