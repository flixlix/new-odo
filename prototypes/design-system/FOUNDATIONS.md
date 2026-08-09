# odo visual foundations (v1 plan lock)

Throwaway prototype: [`index.html`](./index.html) on branch `prototype/design-system`.  
Direction: **Kinetic daylight** (variant B).

## Principles

- Quiet brand in product chrome — **odo** present, not a hero billboard on generate.
- Structure: Mood rail → Preview panel → Generate (ink CTA) + distance mode.
- Components feel **premium, brand-loyal, and unique**, without stealing attention from Start → Mood → Generate → Preview.
- Light-first. Sharp product edges (4px), not soft-pill UI.

## Color

| Token | Hex | Use |
| --- | --- | --- |
| paper | `#f7f5f0` | App canvas |
| surface | `#fffdf8` | Raised surfaces |
| ink | `#141413` | Text, primary CTA |
| signal | `#d8f000` | Selection only (Moods, nav active) |
| muted | `#5c5952` | Secondary text |
| line | `#d5d0c6` | Borders / hairlines |

## Type

- **Syne** — wordmark marks, primary CTA labels
- **Outfit** — UI body and lists
- **IBM Plex Mono** — telemetry (distance, Auto, road/gravel)

## Spacing

Scale: `4 / 8 / 12 / 16 / 24 / 32` — tight product density.

## Radius

Product controls: **4px**. Device chrome may stay round.

## Motion

1. Loop path draw-on when Preview appears (~1.2s)
2. Mood selection: instant fill to signal (no bounce)
3. Screen enter: short rise/fade (~400ms)

## Core controls (plan slice)

Primary button (ink), secondary/mono control (Auto/distance), ghost nav, Mood chips (signal when on). Full library later in implementation.
