# Desktop web layout & flow

Label: `wayfinder:map`

## Destination

A locked **spec** for product web (`apps/web`) desktop layout and generate-ritual flow, staying inside **Kinetic daylight**: Mood → Generate → Preview co-composed on desktop width, Preferences vs per-generate controls untangled, and secondary surfaces (Library, Connections, Account) only *framed* in the shell — desktop-led, mobile non-regression only — ready for implementation.

**Delivered:** [Product web — desktop layout & flow (plan lock)](./spec.md)

## Notes

- Domain: product web UX — **layout and direct flow**, not a new visual direction. Keep Kinetic daylight (tokens, type, signal-for-selection). Use product language from `CONTEXT.md` (Mood, Preview, Preferences, Start, Route, Connection).
- Skills every session should consult: `/grilling`, `/domain-modeling`, `/prototype` when a ticket is `prototype`.
- Standing preferences from charting / resolved tickets:
  - Preferences are **defaults only**; ritual this-generate overrides are **Mood + distance + bike** (see [Preferences vs ritual controls](./issues/02-preferences-vs-ritual-controls.md)).
  - Defaults are edited via a **Preferences modal**; chrome entry is the Preferences ghost in the ritual-rail cluster (also the ritual-adjacent affordance) — see [Preferences vs ritual controls](./issues/02-preferences-vs-ritual-controls.md) and [Secondary surfaces framing](./issues/03-secondary-surfaces-framing.md).
  - Desktop composition is **control deck** (ritual rail + dominant Preview plane); see [Desktop ritual composition](./issues/01-desktop-ritual-composition.md).
  - Secondary chrome: rail ghosts **Preferences · Library · Connections · Account**; Library / Connections / Account open as one in-shell plane replacement (not stacked on the deck).
  - First viewport (signed-in, no Preview): Place waiting — map at Start + one short quiet cue.
  - Breakpoint: **860px** one cut — control deck at/above; single-column may remain below (no phone redesign); see [Desktop breakpoint & mobile guardrails](./issues/04-desktop-breakpoint-mobile-guardrails.md).
  - Desktop dock: fixed ritual rail + scrolling Preview/secondary plane; tall rail scrolls as one unit; post-generate overlays pinned on the plane — see [Desktop ritual dock / sticky](./issues/06-desktop-ritual-dock-sticky.md).
  - iOS parity: **shared ritual semantics only** (Mood → Generate → Preview); web desktop layout may diverge.
- Terminal deliverable: this map includes drafting the written spec (see the draft-spec task). Plan-by-default otherwise — no implementation of `apps/web` in this effort.
- Tracker: local markdown under `.scratch/desktop-web-layout/` (GitHub issue creates unavailable in the charting environment; wayfinder labels exist on the remote for a later migrate if desired).

## Decisions so far

- [Desktop ritual composition](./issues/01-desktop-ritual-composition.md) — Control deck (rail + Preview plane); Place waiting empty state; post-generate actions on the plane.
- [Preferences vs ritual controls](./issues/02-preferences-vs-ritual-controls.md) — Ritual: Mood + distance + bike overrides; Preferences modal (three defaults) from chrome + ritual-adjacent entry; Save reseeds; never stack Preferences with the ritual.
- [Secondary surfaces framing](./issues/03-secondary-surfaces-framing.md) — Rail ghosts Preferences · Library · Connections · Account; secondaries replace Preview plane in-shell; Account owns Sign out.
- [Desktop breakpoint & mobile guardrails](./issues/04-desktop-breakpoint-mobile-guardrails.md) — One cut at 860px; desktop layout above; phone column may remain below; ritual spine + Preferences/Library/Connections/Account reachable.
- [Desktop ritual dock / sticky](./issues/06-desktop-ritual-dock-sticky.md) — Fixed ritual rail; plane scrolls; tall rail scrolls as one unit; post-generate overlays pinned on the plane.
- [Draft desktop layout & flow spec](./issues/05-draft-desktop-layout-flow-spec.md) — Locked plan-lock at [spec.md](./spec.md); foundation motion only, no extra layout-presence gap.

## Not yet specified

_(empty — way clear; destination delivered)_

## Out of scope

- Reopening Kinetic visual direction (palette, type, “personality” via look-and-feel rather than layout/flow).
- Redesigning Library, Connections, or Account *surface internals* — framing in chrome only.
- Auth redesign.
- Map style / basemap changes.
- New product capabilities (Places, custom Start picker, new Moods, etc.).
