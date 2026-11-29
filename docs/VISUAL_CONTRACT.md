# Visual design contract (mandatory for every gameplay PR)
## Art direction
Warm hand-painted 2D solarpunk: reclaimed timber, cream enamel, moss, brass, terracotta, muted sage, warm sun, hand-lettered signage, repurposed solar gadgets. Original artwork, not copied game assets. First-person counter viewpoint; player never visible. Central window frames expressive customer and living green neighbourhood (rooftop gardens, turbines, solar panels). Use restrained idle motion and day lighting; no distracting effects. Reference is the approved conversation concept; no binary reference included in this PR.
## Spatial hierarchy
Landscape composition, reference 1600x900, flexible zones rather than bitmap-scaled HUD. Upper/middle centre: window and customer, unobstructed face. Lower centre: physical item inspection tray and calculator. Lower right: till with price input and confirm key; lower left: Sprig and ledger. Right: shelves with quantities on tags; left: pinned policy book/notice. Rent notice, clock and open/closed sign attached to shop; cash displayed on till/drawer; community plant visible. Decorative edges crop/reflow before functional objects shrink. No persistent header/footer toolbar, generic dashboard cards, scrolling page, floating status labels or formula wall. Keep central task visually dominant.
## Object interaction map
| Object | Action | Default state |
|---|---|---|
| Sprig | contextual hint/tutorial | idle sprite |
| Calculator | arithmetic keypad / keyboard | physical device, readable display |
| Register | enter/confirm amount, cash direction | physical keys/display |
| Item tray | inspect details, accessible condition text | item on counter |
| Noticeboard | relevant pricing policies | short pinned labels, expand in place |
| Ledger | transaction history, day summary | closed book |
| Stock shelves | inspect/select available goods | illustrated stock and short tags |
| Community plant | exact trust | growth state |
| Clock | day progress | physical clock |
| Rent notice | obligation | concise pinned note |
| Open/closed sign | close/open at valid boundary | sign |
| Radio | sound/settings | radio |
Only one secondary expanded object at once; Escape/outside dismiss where safe, restore focus to trigger. Never close or lose entered price unintentionally. Essential confirmation and calculator remain accessible. Dialogue one short beat at a time (target 1–3 lines); expand/read history on demand. Help anchored to Sprig, not permanent text panels. Physical metaphor must remain discoverable: cursor, subtle outline, accessible name, brief hover/focus/tap hint; do not rely on hover alone.
## Accessibility and responsive gates
Semantic DOM controls styled as scene objects; keyboard Tab order follows task, visible focus, Enter only activates focused/appropriate control, Escape dismisses, no shortcut capture while typing. Screen reader announces customer request, item condition, relevant prices and feedback; do not rely on colour, sound or visual clue alone. Text remains live, not baked into art. Aim WCAG AA contrast, 16px normal instructional text, 44px touch targets where feasible; test zoom and reduced motion. At minimum inspect 1920x1080, 1366x768, 1280x720, 1024x768 and 844x390 landscape; no page scroll, clipped task controls or overlap. Compact scene rearranges objects/uses bounded in-scene expansion rather than shrinking text; portrait may offer a friendly rotate prompt or accessible compact alternative, never claim portrait support until tested. Preserve input, focus and transaction on resize. Respect safe areas. No forced animations; reduced motion skips transitions. 
## Home
Illustrated storefront, door Continue, key New game, handbook Training shifts, photo album Progress, radio Settings, Sprig How to play. Short embedded labels for discoverability; no giant menu overlay.
## Review checklist
- [ ] Screenshot each supported size and inspect actual composition, not only automated assertions.
- [ ] Core task can be completed without page scrolling, overlays covering essentials or generic nav bars.
- [ ] Every new action has an intentional physical home; no permanent text panel without explicit design exception.
- [ ] Mouse, keyboard and touch work; focus restored, accessible names and feedback.
- [ ] Customer face, item, price clues, input and confirmation remain clear.
- [ ] Motion, contrast and text readable; reduced-motion check.
- [ ] Record screenshot evidence and any deviations in PR; do not claim visual pass without actual inspection.
