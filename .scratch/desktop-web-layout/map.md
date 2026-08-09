# Desktop web layout & flow

Label: `wayfinder:map`

## Destination

A locked **spec** for product web (`apps/web`) desktop layout and generate-ritual flow, staying inside **Kinetic daylight**: Mood → Generate → Preview co-composed on desktop width, Preferences vs per-generate controls untangled, and secondary surfaces (Library, Connections, Account) only *framed* in the shell — desktop-led, mobile non-regression only — ready for implementation.

## Notes

- Domain: product web UX — **layout and direct flow**, not a new visual direction. Keep Kinetic daylight (tokens, type, signal-for-selection). Use product language from `CONTEXT.md` (Mood, Preview, Preferences, Start, Route, Connection).
- Skills every session should consult: `/grilling`, `/domain-modeling`, `/prototype` when a ticket is `prototype`.
- Standing preferences from charting:
  - Preferences are **defaults only**; the ritual shows **this-generate** overrides.
  - Defaults are edited via a Preferences dialog/panel from quiet chrome (in scope for the spec; light — not a full settings IA).
  - Desktop composition is **open**; Kinetic prototype B “control deck” is a strong reference, not law — settle via prototype.
  - First viewport (signed-in, no Preview yet) settles in that same prototype.
  - iOS parity: **shared ritual semantics only** (Mood → Generate → Preview); web desktop layout may diverge.
- Terminal deliverable: this map includes drafting the written spec (see the draft-spec task). Plan-by-default otherwise — no implementation of `apps/web` in this effort.
- Tracker: local markdown under `.scratch/desktop-web-layout/` (GitHub issue creates unavailable in the charting environment; wayfinder labels exist on the remote for a later migrate if desired).

## Decisions so far

<!-- empty at chart — one line per closed ticket -->

## Not yet specified

- Empty / waiting Preview state: what the dominant plane shows before the first successful generate, and how that reads in the chosen composition.
- Whether Generate (and ritual controls) stay docked/sticky once the desktop shape exists.
- How **Start** (current location) is presented on desktop before and during generate — without adding Places or a custom Start picker (those are out of scope).
- Motion that supports *layout presence* (beyond foundations already locked: path draw-on, Mood fill, short screen enter) — only if composition makes a gap obvious.

## Out of scope

- Reopening Kinetic visual direction (palette, type, “personality” via look-and-feel rather than layout/flow).
- Redesigning Library, Connections, or Account *surface internals* — framing in chrome only.
- Auth redesign.
- Map style / basemap changes.
- New product capabilities (Places, custom Start picker, new Moods, etc.).
