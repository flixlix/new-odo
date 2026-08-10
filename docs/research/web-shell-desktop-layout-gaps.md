# Web shell vs locked desktop surface (layout gaps)

**Status:** research summary for map #78 — not a lock  
**Branch:** `research/web-shell-desktop-layout-gaps`  
**Date:** 2026-08-10  
**Scope:** Inventory today's `apps/web` AppShell stack against the locked desktop v1 surface ([#16](https://github.com/flixlix/new-odo/issues/16)) and Kinetic foundations, calling out layout/flow gaps that matter for the desktop layout redesign ([#78](https://github.com/flixlix/new-odo/issues/78)).

Related build ticket (feature work, not this inventory): [#46](https://github.com/flixlix/new-odo/issues/46) Desktop Start map-pick, elevation, shuffle, and tweak-regen.

---

## Product constraints (locked — prototype must not reopen)

| Constraint | Source | Implication for layout/flow redesign |
| --- | --- | --- |
| Desktop job = deeper **Loop** generation hub (Mood / distance bands+Auto / bike style + map-pick Start); **no custom A→B** | [#16](https://github.com/flixlix/new-odo/issues/16) closed answer | Prototype IA stays Generate / Library / Account; do not invent A→B, vias, Places, pro drawing, multi-candidate compare, folders |
| Start is **device-local last-used**, not a synced Preference | [#16](https://github.com/flixlix/new-odo/issues/16); `CONTEXT.md` Preferences / Start | Empty Start chrome and pin restore are Generate-local; Preferences form must not absorb Start |
| Cold Start: Generate **disabled** until Use my location / Drop pin; empty = **neutral wide map**; **do not** default-center on Service Region | [#16](https://github.com/flixlix/new-odo/issues/16) | Map plane owns empty state; no Portugal / region marketing chrome on the map |
| Out-of-region / soft degrade = **server-authored**; client may still call | [#16](https://github.com/flixlix/new-odo/issues/16); `CONTEXT.md` Service Region | Layout hooks for messages near Generate/Preview only — no region boundary overlay |
| Preview = local review before save; map + stats + **elevation** + **shuffle** + **tweak-and-regen** | [#16](https://github.com/flixlix/new-odo/issues/16); `CONTEXT.md` Preview | Start→Preview is one map plane; chrome attaches to that plane — not a separate “history” destination |
| Web: **Account required to generate** (auth gate; no local try-before on product SPA) | [#16](https://github.com/flixlix/new-odo/issues/16) | Signed-out surface is full-page gate → land on Generate ([#78](https://github.com/flixlix/new-odo/issues/78) standing lock) |
| Export UI = modal/sheet; Save + Export triggers live in Preview chrome; after Save stay on Generate | [#78](https://github.com/flixlix/new-odo/issues/78); ADR-0002 export flow in product language via `CONTEXT.md` Export | Keep Export as overlay; do not route Export as a peer destination |
| Kinetic daylight owns tokens / type / motion; quiet brand in product chrome | `prototypes/design-system/FOUNDATIONS.md` | Layout prototype may rearrange chrome; visual polish stays Kinetic (Syne / Outfit / Plex Mono; paper/ink/signal; path draw-on) |
| Desktop-width web is canonical; narrow web out of scope | [#78](https://github.com/flixlix/new-odo/issues/78) | Prototype for wide viewport only |
| Preview basemap = MapLibre + shared Kinetic style; long-lived map across regenerate | ADR-0003; `apps/web/src/components/preview-map.tsx` | Morphing Start→Preview plane should keep one map instance, not remount-as-navigation |

Primary sources cited inline.

---

## 1. Current structure (`apps/web` AppShell stack)

### 1.1 Routing / IA

| Fact | Evidence |
| --- | --- |
| Single product route: `/` → `AppShell` | `apps/web/src/router.tsx` — root + one `indexRoute`; no `/generate`, `/library`, `/account` |
| No peer top nav | `AppShell` renders one stacked `<main>` (`apps/web/src/app-shell.tsx`) |
| Standing redesign lock (not implemented): **Generate \| Library \| Account** as real routes, default **top** app nav | [#78](https://github.com/flixlix/new-odo/issues/78) Notes |

**Gap (layout-critical):** today's shell is a **single-page vertical stack**, not peer destinations.

### 1.2 Signed-out / auth gate

| Fact | Evidence |
| --- | --- |
| Gate when Supabase auth configured and session null | `shouldShowAuthGate` in `apps/web/src/lib/auth-gate.ts`; wired in `AppShell` |
| Dogfood without `VITE_SUPABASE_*` skips gate (`Bearer dev-local`) | `apps/web/README.md`; `canStartGenerate` returns true when `authRequired` false |
| Gate UI is an **inline section** under the brand header (“Sign in to generate”); Generate button remains visible but disabled | `apps/web/src/components/auth-gate.tsx`; `AppShell` branch when `showGate` |
| Signed-in chrome still shows brand + Sign out in the same header strip | `AppShell` header |

**Gap (layout-critical):** [#78](https://github.com/flixlix/new-odo/issues/78) locks a **full-page** auth gate that then lands on Generate. Current gate shares the page with brand copy and a disabled Generate control — not a dedicated signed-out composition.

### 1.3 Generate (knobs → map)

| Fact | Evidence |
| --- | --- |
| Order when signed in: **Preferences** section → **Generate** knobs (Mood / Distance / Bike) → fixed dogfood Start text → Generate CTA → **PreviewMap** → stats → Save/Export | `AppShell` JSX order |
| Start is hardcoded `DOGFOOD_START` (Carnaxide `38.72, -9.24`); no map-pick, no last-used persistence, Generate always enabled when auth allows | `const DOGFOOD_START`; `const start = DOGFOOD_START` |
| PreviewMap is a fixed `h-[420px]` bordered block; cold camera centers Lisbon-area zoom, then flies to Start when no geometry | `apps/web/src/components/preview-map.tsx` |
| Path draw-on ~1.2s on Preview geometry (Kinetic motion #1) | `paintPath` timing in `preview-map.tsx`; `FOUNDATIONS.md` Motion |
| Stats shown: distance / climb / time — **no elevation profile chart** (elevation array only used for Export session) | `AppShell` `<dl aria-label="Preview stats">`; export path carries `elevation` |
| No shuffle / tweak-and-regen controls | No handlers or UI in `AppShell` (feature owned by [#46](https://github.com/flixlix/new-odo/issues/46)) |
| Soft-degrade copy renders under the map when present | `preview.softDegradeReason` |

**Gap (layout-critical):** shell is **knobs-first / map-second**, not [#78](https://github.com/flixlix/new-odo/issues/78) **map-first** with Start→Preview as **one morphing map plane**. Map-pick empty Start and Preview edge chrome (elevation / shuffle / tweak) are locked by [#16](https://github.com/flixlix/new-odo/issues/16) but absent — layout must reserve for them without inventing out-of-scope tools.

### 1.4 Library

| Fact | Evidence |
| --- | --- |
| Library is a **list section** on the same page (filters: favorites / Mood / date window; favorite, rename, delete, Export) | `apps/web/src/components/route-library.tsx` |
| No selected-route **detail** pane / MapLibre detail | No detail route or split layout in `AppShell` / `RouteLibrary` |
| Empty copy: “No saved Routes yet…” | `RouteLibrary` |

**Gap (layout-critical):** [#78](https://github.com/flixlix/new-odo/issues/78) locks **list + detail split**; detail uses MapLibre/Kinetic and must **not** offer shuffle/tweak. Today's list-only stack has nowhere for that detail plane. Filter chrome placement (rail vs toolbar) remains [#78](https://github.com/flixlix/new-odo/issues/78) “Not yet specified”.

### 1.5 Account

| Fact | Evidence |
| --- | --- |
| Preferences form + Save live as the **first** signed-in section (above Generate) | `AppShell` `aria-label="Preferences"` |
| Connections (Garmin) live **below** Preview / above Library | `ConnectionSettings` |
| Sign out is a header ghost button, not an Account section | `AppShell` header |
| No Account route / sectional page | `router.tsx` |

**Gap (layout-critical):** [#78](https://github.com/flixlix/new-odo/issues/78) locks **one sectional Account surface** (Preferences, Connections, Sign out). Today Preferences compete with Generate in the primary scroll, and Connections sit between Preview and Library.

### 1.6 Save / Export / stay-on-Generate

| Fact | Evidence |
| --- | --- |
| Save Route + Export on Preview when library usable; editable name | `AppShell` “Save Preview as Route” |
| Export opens `ExportSheet` modal/dialog | `apps/web/src/components/export-sheet.tsx` (`role="dialog"`) |
| After save: same page + status message; no navigation away | `setSaveMessage(...)` |
| Unsaved Preview is React state only — leaving via nav is N/A today (no peer routes); no explicit in-session restore design | `localPreview` state in `AppShell` |

**Mostly aligned** with [#78](https://github.com/flixlix/new-odo/issues/78) Save/Export locks. **Gap:** once peer routes exist, in-session Preview restore on return to Generate must be designed (called out in #78 standing locks; not implemented).

### 1.7 Kinetic / chrome density

| Fact | Evidence |
| --- | --- |
| Foundations: quiet brand; Mood rail → Preview panel → Generate CTA; light-first; 4px edges; path draw-on / Mood instant signal / short enter | `prototypes/design-system/FOUNDATIONS.md` |
| Shell uses `@odo-bike/ui` MoodRail / DistanceModeControl / BikeStyleControl / PreferencesForm + token CSS vars | `AppShell` imports; `index.css` |
| Brand “odo” is a large page `<h1>` with supporting paragraph — louder than “quiet brand in product chrome” | `AppShell` header vs `FOUNDATIONS.md` Principles |
| Map About attribution card at page bottom | `MapAbout`; ADR-0003 attribution corner + About |

**Gap (secondary for layout map):** composition and brand weight differ from Kinetic product-chrome intent; polish stays with Kinetic, but the redesign should not keep Preferences + Library + Connections in the Generate viewport.

---

## 2. Locked surface checklist vs today

Legend: **Have** = present in shell · **Partial** = behavior exists but wrong layout/IA · **Missing** = locked by #16 / #78 standing notes, not in shell.

| Locked piece | Status | Notes |
| --- | --- | --- |
| Mood / distance / bike Generate knobs | **Have** | Order is knobs-before-map |
| Loops only | **Have** | `creationKind: "loop"` on save |
| Map-pick Start + device-local last-used | **Missing** | Dogfood fixed Start; owned feature-wise by #46 |
| Cold-start neutral wide map + CTAs; Generate disabled until Start | **Missing** | Map always present; Generate not Start-gated |
| Preview map + distance/climb/time | **Have** | Map not map-first |
| Elevation profile | **Missing** | Data on Preview; no chrome |
| Shuffle / tweak-and-regen in Preview | **Missing** | #46 |
| Save Preview with editable name | **Have** | Triggers not yet “Preview chrome” on a map-first plane |
| Export modal/sheet (Preview + Library) | **Have** | Matches #78 Export lock |
| Library list + favorite / Mood / date filters | **Have** | List-only |
| Library detail (MapLibre, no shuffle/tweak) | **Missing** | #78 layout lock |
| Preferences + Connections + Sign out as Account | **Partial** | Features exist; not one Account destination |
| Web auth gate before generate | **Partial** | Gate exists; not full-page; dogfood skip when unconfigured |
| Peer routes Generate \| Library \| Account + top nav | **Missing** | #78 standing lock |
| Map-first morphing Start→Preview plane | **Missing** | #78 standing lock |
| After Save stay on Generate + light confirmation | **Have** | Same-page message |
| Unsaved Preview restore in-session after nav | **Missing** | Needs peer routes first |
| No Service Region boundary chrome | **Have** | Soft-degrade text only |
| Explicitly later (A→B, Places, folders, …) | **Absent (correct)** | Do not add in prototype |

---

## 3. Gaps that matter for the layout/flow redesign

Ordered for map #78 (layout/IA), not for feature completion of #46.

1. **Routes / top nav** — Split the monolith stack into peer destinations **Generate | Library | Account** with default top nav ([#78](https://github.com/flixlix/new-odo/issues/78)). Today's single `/` cannot express empty Start, Library detail, or Account sections without scroll soup.
2. **Map-first Generate plane** — Promote MapLibre to the primary viewport; Start empty state and Preview share one morphing plane ([#78](https://github.com/flixlix/new-odo/issues/78); [#16](https://github.com/flixlix/new-odo/issues/16) Start/Preview). Knob chrome placement is explicitly **not** pre-locked — settle via prototype variants.
3. **Full-page auth gate** — Replace inline AuthGate+disabled Generate with a signed-out full-page composition that lands on Generate ([#16](https://github.com/flixlix/new-odo/issues/16) web Account required; [#78](https://github.com/flixlix/new-odo/issues/78)).
4. **Library list + detail** — Add a detail pane/route with MapLibre/Kinetic read-only Preview of a saved Route; keep shuffle/tweak off that surface ([#78](https://github.com/flixlix/new-odo/issues/78)). List filters already exist functionally.
5. **Account sectional surface** — Move Preferences, Connections, and Sign out off the Generate scroll into one Account destination ([#16](https://github.com/flixlix/new-odo/issues/16) Account surfaces; [#78](https://github.com/flixlix/new-odo/issues/78)).
6. **Reserve Preview edge chrome** — Layout must host elevation / shuffle / tweak / Save / Export without deciding exact attachment until composition variants land ([#78](https://github.com/flixlix/new-odo/issues/78) Not yet specified; feature fill-in [#46](https://github.com/flixlix/new-odo/issues/46)).
7. **In-session Preview restore** — Once nav exists, define restore of unsaved Preview when returning to Generate ([#78](https://github.com/flixlix/new-odo/issues/78)).

---

## 4. Constraints the layout prototype must not violate

Do not treat these as open bake-offs:

- **Surface scope stays #16** — Loops only; no A→B, vias/avoid, pro drawing, free distance entry, Saved Places, multi-candidate compare, folders/collections/full-text search, Ride rating ([#16](https://github.com/flixlix/new-odo/issues/16) Explicitly later; [#78](https://github.com/flixlix/new-odo/issues/78) Out of scope).
- **Start is not a Preference** — device-local; cold start disables Generate until location or pin ([#16](https://github.com/flixlix/new-odo/issues/16); `CONTEXT.md`).
- **No Service Region map chrome** — server outcomes only ([#16](https://github.com/flixlix/new-odo/issues/16); [#78](https://github.com/flixlix/new-odo/issues/78)).
- **Web requires Account** — no product try-before-generate on web ([#16](https://github.com/flixlix/new-odo/issues/16)).
- **Export stays a modal/sheet**; Save/Export triggers belong with Preview chrome; after Save remain on Generate ([#78](https://github.com/flixlix/new-odo/issues/78)).
- **Library detail is not a second Generate hub** — no shuffle/tweak there ([#78](https://github.com/flixlix/new-odo/issues/78)).
- **Kinetic foundations** — cite tokens/type/motion; do not invent a parallel visual system (`FOUNDATIONS.md`); MapLibre long-lived instance + Kinetic style (ADR-0003).
- **Desktop-width only** — narrow web / iOS parity out of scope for this map ([#78](https://github.com/flixlix/new-odo/issues/78)).
- **Domain language** — Rider, Account, Start, Mood, Preview, Route, Export, Preferences, Connection, Service Region as in `CONTEXT.md`.

---

## 5. One-line gist (for map index)

Today's web shell is a single-route stacked AppShell (auth-inline → Preferences → knobs → inset MapLibre → Library list); locked desktop needs peer Generate/Library/Account routes, map-first Start→Preview, Library detail, Account sections, and a full-page auth gate — without reopening #16 surface scope.

---

## Sources index (primary)

- [#16](https://github.com/flixlix/new-odo/issues/16) Detail desktop customization surface for v1 (closed answer: desktop v1 surface)
- [#46](https://github.com/flixlix/new-odo/issues/46) Desktop Start map-pick, elevation, shuffle, and tweak-regen (build acceptance; layout must reserve)
- [#78](https://github.com/flixlix/new-odo/issues/78) Desktop layout & flow spec (map standing locks)
- [#79](https://github.com/flixlix/new-odo/issues/79) This research ticket
- `CONTEXT.md` — domain language (Start, Preview, Route, Preferences, Service Region, Export, Connection)
- `prototypes/design-system/FOUNDATIONS.md` — Kinetic daylight principles, tokens, motion
- `docs/adr/0003-preview-basemap-stack.md` — MapLibre + Kinetic style; long-lived web map
- `apps/web/src/router.tsx` — single `/` route
- `apps/web/src/app-shell.tsx` — stacked shell composition and flows
- `apps/web/src/components/{auth-gate,preview-map,route-library,connection-settings,export-sheet,map-about}.tsx`
- `apps/web/src/lib/auth-gate.ts` — gate predicates
- `apps/web/README.md` — dogfood auth skip / hosting notes
