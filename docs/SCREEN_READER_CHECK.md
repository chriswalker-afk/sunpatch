# Optional screen-reader spot check (PR18 decision 3: not a merge gate)

About 15 minutes. Use NVDA (free) with Chrome or Edge on Windows. VoiceOver with Safari on macOS also works. Use the live site or a local build. Record "pass" or notes per step in a comment on the release PR.

| # | Do | Expect to hear |
|---|---|---|
| 1 | Open the site; press Tab | "Continue", then "New campaign", "Training shifts", "Progress", "Settings", "How to play" (in a sensible order) |
| 2 | Training shifts → Enter → Tab to "Shift 1" → Enter | Each shift's title and its stars ("0 of 3 stars"); the shop opens on Shift 1 |
| 3 | Tab to the item tray | The item, its direction (buy/sell) and its condition |
| 4 | Open the price guide | The guide's page names and each rule with its percentage |
| 5 | Tab to the till price; type a wrong amount; Enter | "Check the price"; the customer's reaction; the trust change ("Community trust … percent") |
| 6 | Type the right amount; Enter | "Paid" or "Received"; the settled state |
| 7 | Ring the bell (Next) | The next customer's first line |
| 8 | Open the ledger | First-try count, trades and the last receipt |
| 9 | Escape | Focus returns to the object you opened |
| 10 | Storefront → Progress → Keepsakes → Equip an unlocked keepsake | "Equip … , pressed" or "Equipped"; locked items read their earn rule |
| 11 | Settings → Sound On | "Sound: On, pressed"; cues are heard but never carry information that isn't also shown |

Not expected to work: portrait orientation (a rotate prompt shows) and windows smaller than 844×390 (an "enlarge or zoom out" prompt shows).
