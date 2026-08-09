# Desktop web layout & flow

Label: `wayfinder:map`

## Destination

A locked **spec** for product web (`apps/web`) desktop layout and generate-ritual flow, staying inside **Kinetic daylight**: Mood → Generate → Preview co-composed on desktop width, Preferences vs per-generate controls untangled, and secondary surfaces (Library, Connections, Account) only *framed* in the shell — desktop-led, mobile non-regression only — ready for implementation.

## Notes

- Domain: product web UX — **layout and direct flow**, not a new visual direction. Keep Kinetic daylight (tokens, type, signal-for-selection). Use product language from `CONTEXT.md` (Mood, Preview, Preferences, Start, Route, Connection).
- Skills every session should consult: `/grilling`, `/domain-modeling`, `/prototype` when a ticket is `prototype`.
- Standing preferences from charting / resolved tickets:
  - Preferences are **defaults only**; ritual this-generate overrides are **Mood + distance + bike** (see [Preferences vs ritual controls](./issues/02-preferences-vs-ritual-controls.md)).
  - Defaults are edited via a **Preferences modal** from quiet chrome and a ritual-adjacent affordance (light — not a full settings IA). Exact chrome placement: [Secondary surfaces framing](./issues/03-secondary-surfaces-framing.md).
  - Desktop composition is **control deck** (ritual rail + dominant Preview plane); see [Desktop ritual composition](./issues/01-desktop-ritual-composition.md).
  - First viewport (signed-in, no Preview): Place waiting — map at Start + one short quiet cue.
  - iOS parity: **shared ritual semantics only** (Mood → Generate → Preview); web desktop layout may diverge.
- Terminal deliverable: this map includes drafting the written spec (see the draft-spec task). Plan-by-default otherwise — no implementation of `apps/web` in this effort.
- Tracker: local markdown under `.scratch/desktop-web-layout/` (GitHub issue creates unavailable in the charting environment; wayfinder labels exist on the remote for a later migrate if desired).

## Decisions so far

- [Desktop ritual composition](./issues/01-desktop-ritual-composition.md) — Control deck (rail + Preview plane); Place waiting empty state; post-generate actions on the plane.
- [Preferences vs ritual controls](./issues/02-preferences-vs-ritual-controls.md) — Ritual: Mood + distance + bike overrides; Preferences modal (three defaults) from chrome + ritual-adjacent entry; Save reseeds; never stack Preferences with the ritual.

## Not yet specified

- Whether Generate (and ritual controls) stay docked/sticky once the desktop shape exists.
- Motion that supports *layout presence* (beyond foundations already locked: path draw-on, Mood fill, short screen enter) — only if the control deck makes a gap obvious.

## Out of scope

- Reopening Kinetic visual direction (palette, type, “personality” via look-and-feel rather than layout/flow).
- Redesigning Library, Connections, or Account *surface internals* — framing in chrome only.
- Auth redesign.
- Map style / basemap changes.
- New product capabilities (Places, custom Start picker, new Moods, etc.).
