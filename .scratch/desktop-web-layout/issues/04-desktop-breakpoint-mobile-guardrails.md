# Desktop breakpoint & mobile guardrails

Part of: [Desktop web layout & flow](../map.md)

Type: grilling  
Status: resolved  
Blocked by: 01

## Question

From what viewport width does the desktop composition apply, and what mobile non-regressions must the spec call out?

This effort is desktop-led: today’s single-column phone layout may remain below the breakpoint. Given the composition from [Desktop ritual composition](./01-desktop-ritual-composition.md), lock the breakpoint (or a small set of layout bands) and the short list of mobile behaviors that must still work — without redesigning phone layout in this map.

## Answer

### Breakpoint

- **One cut at 860px** (and above): control deck applies. No tablet band.
- Matches the composition prototype collapse; not Tailwind `md`/`lg`.

### Below 860px

- Today’s **single-column** shell may remain — **no phone layout redesign** in this map.
- Desktop-only layout: control deck, ritual-rail ghosts, in-shell secondary plane replacement.
- **Product rules** still apply when implemented (including below the cut): Preferences as defaults via modal (or equivalent), ritual this-generate overrides, never stack Preferences with the ritual as duplicate blocks.

### Mobile must-work (non-regression)

- Sign-in → Mood → Generate → Preview → Save/Export.
- Preferences editable without a stacked Preferences+ritual duplicate.
- Library, Connections, and Account reachable.

### Resize across the cut

- Layout may reflow.
- Keep in-flight Preview and ritual knobs.
- An open secondary or Preferences modal stays if that surface exists in the new band; otherwise dismisses cleanly.
- No hard reload / ritual reset on crossing 860px.
