# Product web — desktop layout & flow (plan lock)

Locked for `apps/web` from [Desktop web layout & flow](./map.md).  
Visual direction stays **Kinetic daylight** ([FOUNDATIONS](../../prototypes/design-system/FOUNDATIONS.md)); this document locks **layout and direct flow** only.

Composition reference (throwaway): [`prototypes/desktop-ritual-composition/`](../../prototypes/desktop-ritual-composition/) — control deck, Place waiting (`?variant=A&preview=0`).

Product language: `CONTEXT.md` (Mood, Preview, Preferences, Start, Route, Connection, Account).

---

## Scope

**In**

- Desktop (≥860px) control-deck composition for Mood → Generate → Preview
- Preferences vs this-generate ritual controls
- Framing of Library, Connections, Account in the shell
- Desktop ritual dock / scroll
- Mobile non-regression below the cut (no phone redesign)

**Out**

- Reopening Kinetic palette, type, or look-and-feel personality
- Redesigning Library / Connections / Account surface internals
- Auth redesign
- Map style / basemap changes
- New product capabilities (Places, custom Start picker, new Moods, …)
- iOS layout parity (shared ritual **semantics** only: Mood → Generate → Preview)

---

## Breakpoint

| Band | Width | Shell |
| --- | --- | --- |
| Desktop | ≥ **860px** | Control deck |
| Narrow | < 860px | Today’s single-column may remain |

- One cut. No tablet band. Not Tailwind `md` / `lg`.
- Crossing 860px may reflow layout; keep in-flight Preview and ritual knobs. An open secondary or Preferences modal stays if that surface exists in the new band; otherwise dismisses cleanly. No hard reload / ritual reset on the cut.

---

## Desktop composition — control deck

Two regions:

1. **Ritual rail** (fixed column) — the generate ritual and quiet chrome
2. **Preview plane** (dominant width) — map / path, or an in-shell secondary that replaces it

Rejected for product web desktop: equal split columns; full-bleed atlas with a floating dock.

### Ritual rail (top → bottom)

1. Brand + Start cue  
2. Mood  
3. This-generate **distance** · **bike**  
4. **Generate**  
5. Ghost cluster: **Preferences · Library · Connections · Account**

The rail is the ritual. Preferences never appear as an inline block stacked with the ritual on the same surface. No second Preferences control beside the knobs. No separate deck-header Sign out — Account owns session identity + Sign out. Connections is a first-class chrome peer (not nested under Account or Export-only).

### Preview plane

- Owns desktop width beside the rail.
- After Generate: path draw-on, mono stats, and Save / Export as **quiet overlays on the plane**. The rail stays Mood → knobs → Generate (does not grow post-generate action chrome).

### First viewport (signed-in, no Preview)

**Place waiting** — map centered on Start plus one short quiet cue (e.g. “Generate a loop back to Start”). Not an instructional checklist and not a bare void.

---

## Desktop dock / scroll (≥860px)

- The **whole ritual rail** is a fixed column. The page/body does not scroll the rail away.
- **Only the Preview plane** (or the in-shell secondary that replaces it) scrolls.
- Same dock when Library / Connections / Account replace the plane.

### Tall rail

- If rail content exceeds the viewport, the rail **scrolls internally as one unit**.
- Generate may leave the viewport inside that unit — no second sticky pin and no compact Generate affordance when it does.

### Post-generate overlays

- Mono stats / Save / Export stay **pinned on the plane** so they remain reachable while map/path content underneath may pan or scroll.

Phone column below 860px: out of this lock (no phone redesign in this effort).

---

## Preferences vs ritual controls

### Ritual (this-generate)

| Rule | Lock |
| --- | --- |
| Controls | Mood, distance, bike |
| Seed | From Preferences when Preferences first become available on signed-in load |
| Writes | Changing ritual knobs **never** writes Preferences |
| Stickiness | Overrides stick until the rider changes them again, or until Preferences **Save** reseeds them |
| Reset | No ritual “reset to defaults” control |
| Generate request | Mood, distance, and `bikeStyle` **all from ritual state** |

### Preferences (synced defaults)

| Rule | Lock |
| --- | --- |
| Surface | **Modal dialog** (not inline block, side panel, or settings route) |
| Contents | Only the three defaults — default Mood, distance mode, bike style. No Connections, Account, or Library inside |
| Entry | Sole chrome entry: **Preferences** ghost in the rail cluster (quiet chrome **and** ritual-adjacent affordance). Same modal |
| Prefill | From **saved Preferences**, not current ritual overrides |
| Save | Write Preferences + reseed ritual Mood, distance, and bike from the new defaults |
| Cancel / Esc / backdrop | Discard dialog edits; Preferences and ritual unchanged |
| While open | Modal blocks Generate |
| Background reload (focus/sync) | Ritual overrides are **not** overwritten — only explicit Save reseeds |

---

## Secondary surfaces (framing only)

Library, Connections, and Account share one **in-shell** presentation:

- Content **replaces** the Preview plane (map/path not visible underneath).
- Ritual rail stays visible; Mood / distance / bike / Generate are **inert** until return.
- One secondary at a time — choosing another ghost **replaces** the plane (no stack).
- Preferences modal may open on top of a secondary.
- Return via explicit **Back** / “Generate” on the surface **and** by toggling the active ghost closed.

Internals of list rows, Connection management, and Account stay as they are — placement and reachability only.

---

## Flow (signed-in desktop)

1. Land on control deck — Place waiting on the plane; ritual seeded from Preferences.  
2. Set Mood / distance / bike on the rail (this-generate only).  
3. Generate → Preview on the plane (path draw-on; pinned mono stats + Save / Export).  
4. Optional: Save / Export from plane overlays; regenerate from the rail.  
5. Optional: open Preferences modal from the rail ghost; Save reseeds ritual.  
6. Optional: open Library / Connections / Account — plane replacement; ritual inert; return as above.

---

## Narrow band (<860px) — non-regression

No phone layout redesign in this lock. When implemented, product rules still apply (including below the cut): Preferences as defaults via modal (or equivalent), ritual this-generate overrides, never stack Preferences with the ritual as duplicate blocks.

Must still work:

- Sign-in → Mood → Generate → Preview → Save / Export  
- Preferences editable without Preferences+ritual duplicate stack  
- Library, Connections, and Account reachable  

Desktop-only layout chrome (control deck, ritual-rail ghosts, in-shell secondary plane replacement) applies at/above 860px.

---

## Motion (layout presence)

Reuse Kinetic foundations — no extra layout-presence motion required by this lock:

1. Loop path draw-on when Preview appears (~1.2s)  
2. Mood selection: instant fill to signal  
3. Screen enter: short rise/fade (~400ms)  

Dock behavior is pin/scroll as above — not animated entrance choreography.

---

## Source decisions

- [Desktop ritual composition](./issues/01-desktop-ritual-composition.md)  
- [Preferences vs ritual controls](./issues/02-preferences-vs-ritual-controls.md)  
- [Secondary surfaces framing](./issues/03-secondary-surfaces-framing.md)  
- [Desktop breakpoint & mobile guardrails](./issues/04-desktop-breakpoint-mobile-guardrails.md)  
- [Desktop ritual dock / sticky](./issues/06-desktop-ritual-dock-sticky.md)  
