# Desktop ritual composition

Part of: [Desktop web layout & flow](../map.md)

Type: prototype  
Status: resolved

## Question

What desktop composition should the product web generate ritual use — and what is the first viewport when signed-in with no Preview yet?

Settle with cheap, rough layout artifacts (not production UI). Treat Kinetic prototype B’s “Desktop = control deck” (`prototypes/design-system/index.html`) as a strong reference, not a requirement. Candidates include control deck (rail + dominant Preview plane), split ritual (controls column + Preview column), or another shape that uses desktop width and makes Mood → Generate → Preview direct.

The answer should name the chosen composition, sketch how Mood / distance·bike / Generate / Preview sit together, and state the first-viewport job when Preview is empty — enough for later tickets to frame chrome and for the spec to lock structure.

## Answer

**Control deck** — ritual rail + dominant Preview plane (Kinetic prototype B as strong reference, not law). Rejected split-equal columns and full-bleed atlas-with-dock for the product web desktop ritual.

**Rail (top → bottom):** brand + Start cue → Mood → this-generate distance·bike → Generate. The rail is the ritual; it does not duplicate Preferences as a stacked block.

**Preview plane:** owns desktop width. After Generate, path draw-on, mono stats, and Save/Export sit as quiet overlays on that plane — the rail stays Mood → knobs → Generate.

**First viewport (signed-in, no Preview):** Place waiting — map centered on Start plus one short quiet cue (e.g. “Generate a loop back to Start”). Not an instructional checklist and not a bare void.

**Deferred from this ticket:** Library / Connections / Account chrome placement → [Secondary surfaces framing](./03-secondary-surfaces-framing.md). Preferences surface/entry rules → [Preferences vs ritual controls](./02-preferences-vs-ritual-controls.md). Sticky/docked ritual behavior remains map fog until the draft spec.

### Asset

Throwaway prototype (variants A/B/C; empty vs after Generate): [`prototypes/desktop-ritual-composition/`](../../../prototypes/desktop-ritual-composition/) — winning shape is **A — Control deck** with Place-waiting empty state (`?variant=A&preview=0`).
