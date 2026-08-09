# Basemap / map tiles for Preview (iOS + web)

**Status:** research summary for later grilling — not a lock  
**Branch:** `research/basemap-preview`  
**Date:** 2026-08-09  
**Scope:** Which map tiles / basemap stack Preview should use on native SwiftUI iOS and TypeScript web (Vite + TanStack Router), given mainland Portugal as Service Region, Kinetic daylight UI, and no in-app turn-by-turn navigation.

Related: routing/map-data research in [`loop-routing-and-map-data.md`](./loop-routing-and-map-data.md) (engines + OSM/DEM — not Preview basemap UX).

## Product constraints (locked)

| Constraint | Implication for basemap |
| --- | --- |
| Preview = local review before save; no in-app navigation | Need interactive map + overlays (route polyline, Start pick, fit-to-geometry). Do **not** buy Navigation SDKs / turn-by-turn SKUs |
| Clients: SwiftUI iOS + TS web SPA | Prefer one style document + one vector/raster source consumed by both, **or** consciously accept Apple/Google look on one side |
| Service Region = mainland Portugal (server-side) | Tile coverage must include PT; UI must **not** default-center on Portugal for users — camera follows Start / Preview geometry |
| Online-required library in v1; Previews local-only | Offline tile packs are **out of v1**; normal HTTP/CDN cache + brief on-device tile retention is enough |
| Kinetic daylight (`paper` `#f7f5f0`, `ink` `#141413`, `signal` `#d8f000`) | Prefer fully styleable vector basemap (MapLibre Style Spec / Mapbox Studio). Hard-coded Apple/Google chrome fights brand |
| Desktop Preview: map + stats + elevation + regenerate; map-pick Start | Need tap/drag-to-set Start, polyline draw, camera animate to loop bounds |

Primary sources cited inline.

---

## Evaluation dimensions

| Dimension | What odo needs |
| --- | --- |
| Dual-stack | Same (or intentionally different) look on SwiftUI + web; shared style JSON preferred |
| Styling | Light Kinetic-adjacent basemap; muted labels; route polyline + Start pin own the visual hierarchy |
| Licensing / commercial | Commercial consumer app OK; clear attribution obligations |
| Cost at dogfood → early prod | Free / low fixed for Lisbon dogfood; predictable as Preview opens often |
| Offline / cache (v1) | Online OK; no bulk offline region download required |
| Fit | Polyline + annotations + hit-testing Start; Vite-friendly web SDK |

---

## 1. Option catalog

### 1.1 MapLibre Native (iOS) + MapLibre GL JS (web) + hosted vector tiles

**What it is:** Open-source Metal/WebGL vector map engines that render a MapLibre Style Spec JSON against any compatible tile URL (Stadia, OpenFreeMap, Protomaps/PMTiles, self-host). Renderer is free; you pay (or donate/self-host) for tiles.

**Primary sources**

- MapLibre GL JS (Vite worker notes, style-driven maps): <https://maplibre.org/maplibre-gl-js/docs/>
- MapLibre Native for iOS (Metal, SPM/CocoaPods distribution): <https://github.com/maplibre/maplibre-native/blob/main/platform/ios/README.md>, docs entry: <https://maplibre.org/maplibre-native/ios/latest/documentation/maplibre-native-for-ios/gettingstarted>
- OpenStreetMap ODbL + attribution: <https://www.openstreetmap.org/copyright>

**Fit signals**

- Strongest **dual-stack parity**: one style JSON + same tile endpoint on iOS and web.
- Kinetic: restyle land/water/roads/labels in Maputnik / hand-edited style; keep basemap quiet so path draw-on and `signal` selection stay loud.
- No navigation product lock-in (matches “no in-app navigation”).
- Web path is first-class for Vite (official worker URL guidance).
- iOS is UIView/Metal-backed via MapLibre Native (SwiftUI via `UIViewRepresentable`) — not as “native SwiftUI `Map`” as Apple MapKit, but industry-standard for custom vector maps.

**Cost / ops:** depends on tile provider (see §1.2–1.4). Engines themselves are BSD-licensed open source.

---

### 1.2 Stadia Maps (vector tiles + styles for MapLibre)

**What it is:** Commercial tile/API host with MapLibre-oriented vector basemaps, credit-based plans, GDPR-oriented positioning.

**Primary sources**

- Pricing (Free = 200k credits/mo, **commercial use not allowed**; Starter $20/mo / 1M credits, commercial OK; Standard $80; Professional $250): <https://stadiamaps.com/pricing/>
- Attribution requirements (typical: © Stadia Maps © OpenMapTiles © OpenStreetMap contributors): <https://stadiamaps.com/attribution/>

**Fit signals**

- Drop-in for MapLibre dual-stack; paid plans allow commercial odo.
- Credits: standard vector basemap billed **1 credit/tile** (pricing page credit schedule).
- Free plan is for non-commercial evaluation only — dogfood prototypes OK; shipping App Store / web product needs **Starter+**.
- Style customization: start from Alidade / similar light styles, then push toward Kinetic paper/ink (confirm style edit rights on chosen plan/style).

**Offline / cache:** normal CDN/browser caching; no v1 offline pack story required. Paid plans document cacheable static maps as a separate product — not needed for interactive Preview.

---

### 1.3 OpenFreeMap (public instance or self-host)

**What it is:** Free OSM vector tiles + ready MapLibre styles (Positron, Bright, Liberty, Dark, Fiord, 3D). Public instance: no API keys, no registration, commercial use allowed; MIT project license; OSM data attribution required. No SLA.

**Primary sources**

- Product / commercial / attribution / MIT: <https://openfreemap.org/>
- Quick start (style URLs e.g. `https://tiles.openfreemap.org/styles/liberty`; mobile = MapLibre Native): <https://openfreemap.org/quick_start/>

**Fit signals**

- Excellent for **spikes and dogfood** with MapLibre dual-stack at $0 tile cost.
- Production risk: donation-funded public instance, explicitly **no SLA** — fine as fallback or early soft launch, weak as sole long-term dependency for a commercial bike product.
- Self-host path exists (weekly planet downloads) if Portugal-only footprint is preferred later.
- Kinetic: fork style JSON (host yourself) and retune colors — public styles are starting points, not brand locks.

---

### 1.4 Protomaps (PMTiles basemap + MapLibre)

**What it is:** Open basemap as a single PMTiles archive (OSM-derived), served via HTTP range requests from your CDN/object storage; MapLibre clients add a PMTiles protocol. Basemap is an ODbL Produced Work (OSM attribution required). Planet ~120 GB; regional extract via `pmtiles extract`.

**Primary sources**

- Basemap downloads (ODbL Produced Work, planet size, extract for regions, no hotlink — copy to own storage): <https://docs.protomaps.com/basemaps/downloads>
- PMTiles concepts / ecosystem: <https://protomaps.com/docs/pmtiles>
- Footer on docs: BSD + ODbL for the open mapping system

**Fit signals**

- Best **cost control for Service Region**: extract mainland Portugal (or Iberia buffer), host on Cloudflare R2 / S3 / etc., pay bandwidth not per-MAU.
- Dual-stack: MapLibre GL JS has first-party PMTiles integration docs; MapLibre Native can consume tiles from a gateway or compatible source (plan grill: native PMTiles protocol maturity vs small tile server in front of the archive).
- Aligns with loop-routing research (Portugal extract is small relative to world) — same geographic ops mental model.
- Kinetic: use Protomaps basemap flavors/layers + custom style JSON.

**Offline / cache:** v1 still online; PMTiles on CDN is inherently cache-friendly. Future offline packs could ship a Portugal extract — not required now.

---

### 1.5 Mapbox Maps SDK (iOS) + Mapbox GL JS (web)

**What it is:** Commercial maps platform with Studio styling, Maps SDK for iOS, Mapbox GL JS for web. Billed separately: mobile **MAUs**, web **map loads**.

**Primary sources**

- Maps SDK for iOS overview (iOS 14+, Studio styles, attribution + telemetry opt-out): <https://docs.mapbox.com/ios/maps/guides/>
- Mobile MAU metering: <https://docs.mapbox.com/ios/maps/guides/pricing/>
- Pricing page (Maps SDKs for Mobile: free up to **25,000 MAUs**, then from **$4.00 / 1k MAUs**; Mapbox GL JS map loads: free up to **50,000**, then from **$5.00 / 1k loads**): <https://www.mapbox.com/pricing/>
- Attribution guidelines: <https://docs.mapbox.com/help/getting-started/attribution/>
- Terms of Service: <https://www.mapbox.com/legal/tos>

**Fit signals**

- Strong Studio path to a Kinetic-tuned light style; polished SDKs; dual-stack from one vendor.
- Preview-only (no Navigation SDK) keeps you on Maps pricing — do **not** attach Navigation SDK (separate MAU/trip SKUs on the same pricing page).
- Cost is fine at dogfood; web Preview re-mounts can burn **map loads** faster than mobile MAUs if not careful (initialize once per Preview session).
- Closed ecosystem vs MapLibre (harder to swap tile hosts later).

---

### 1.6 Apple MapKit (SwiftUI) + MapKit JS (web)

**What it is:** System map on iOS via SwiftUI `Map`; web via MapKit JS under Apple Developer Program.

**Primary sources**

- SwiftUI `Map`: <https://developers.apple.com/documentation/mapkit/map>
- MapKit JS (embeds, annotations; **250,000 map views/day** and **25,000 service calls/day** free per membership; Snapshots 25,000 unique requests/day): <https://developer.apple.com/maps/mapkitjs/>

**Fit signals**

- Fastest native SwiftUI path (polylines, markers, Start pick) with zero tile invoice on iOS.
- Web is same cartography via MapKit JS — dual-stack **vendor** parity, but **not** Kinetic style parity (limited restyling vs MapLibre/Mapbox vector styles).
- Cost: extremely generous free caps for early odo traffic.
- Brand risk: first viewport of Preview looks like “Apple Maps with a line,” not odo Kinetic daylight — fights foundations in `prototypes/design-system/FOUNDATIONS.md`.

---

### 1.7 Google Maps SDK (iOS) + Maps JavaScript API (web)

**What it is:** Google basemap SDKs; pay-as-you-go SKUs; attribution + ToS compliance required.

**Primary sources**

- Maps SDK for iOS (iOS 16+, attribution via `GMSServices openSourceLicenseInfo`): <https://developers.google.com/maps/documentation/ios-sdk/overview>
- Maps JavaScript API overview: <https://developers.google.com/maps/documentation/javascript/overview>
- Pricing (Dynamic Maps: 10k free then **$7.00 / 1k**; Maps SDK mobile SKU listed **Unlimited** free; Embed unlimited): <https://developers.google.com/maps/billing-and-pricing/pricing>

**Fit signals**

- Dual-stack possible, but **asymmetric billing** (mobile Maps SDK unlimited vs web Dynamic Maps metered) and Google visual language.
- Cloud-based map styling exists, still reads as Google Maps — weak Kinetic fit.
- Heavier ToS/product constraints than needed for a non-navigation Preview.
- Deprioritize unless somehow tied to a future Google-only requirement (none locked today).

---

### 1.8 Thunderforest (raster-oriented tiles)

**What it is:** OSM-based tile host with outdoor/cycle-oriented raster styles; commercial OK; attribution required; on-device tile cache permitted.

**Primary sources**

- Pricing (Hobby free 150k tile req/mo; Solo Developer **$125/mo** / 1.5M; Small Business $255; Large $525 — USD listed; EU/UK variants on page): <https://www.thunderforest.com/pricing/>
- Terms (attribution to Thunderforest + OSM; commercial encouraged; tiles CC-BY-SA 4.0 images; **no bulk pre-cache** below Small Business; in-browser/on-device cache OK): <https://www.thunderforest.com/terms/>

**Fit signals**

- Cycle-flavored look can feel “bike,” but raster + price floor is heavy for dual interactive Preview.
- Vector MapLibre path (Stadia/Protomaps/OpenFreeMap/Mapbox) is a better Kinetic canvas.
- Keep as niche if a specific Thunderforest style is loved later — not v1 default.

---

## 2. Dual-stack constraints (read this before grilling)

| Stack pattern | iOS | Web | Visual parity | Main risk |
| --- | --- | --- | --- | --- |
| **A. MapLibre + shared style + shared tiles** | MapLibre Native | MapLibre GL JS | High | iOS SwiftUI wrapping; pick a commercial-or-self-host tile story before launch |
| **B. Mapbox both sides** | Maps SDK iOS | Mapbox GL JS | High | MAU + map-load metering; vendor lock |
| **C. Apple both sides** | SwiftUI MapKit | MapKit JS | High (Apple look) | Weak Kinetic branding |
| **D. Split** (e.g. MapKit iOS + MapLibre web) | System Map | Custom vector | Low | Two implementations of Start pick / polyline / camera; riders see different maps per platform |
| **E. Google both sides** | Maps SDK | Maps JS | High (Google look) | Cost on web + brand mismatch |

**Recommendation bias for odo:** Pattern **A** (or **B** if Studio + support is worth cash). Avoid **D** unless shipping speed on iOS temporarily outranks brand (document as debt).

**Camera rule (all stacks):** initial region = rider Start / device location / Preview bounds — never hardcode mainland Portugal center in client defaults (Service Region is server generation scope).

**Overlay ownership:** route geometry, elevation cursor, Start pin, and regenerate affordances are **app layers** on top of the basemap — keep basemap visually quiet (paper/ink), not neon cycle maps.

---

## 3. Licensing, attribution, offline (v1)

| Source | Commercial | Attribution (summary) | Offline / cache for v1 |
| --- | --- | --- | --- |
| OSM data (via any OSM tiles) | Yes under ODbL rules | Credit OSM + make ODbL clear ([copyright](https://www.openstreetmap.org/copyright)) | N/A (data license); display credit on map / About |
| Stadia | Paid plans yes; Free no | Stadia + OpenMapTiles + OSM ([attribution](https://stadiamaps.com/attribution/)) | Online Preview; standard HTTP cache |
| OpenFreeMap | Yes | OSM (+ OpenFreeMap nice-to-have); MapLibre auto-attribution ([site](https://openfreemap.org/)) | Online; self-host optional |
| Protomaps basemap | Yes (ODbL Produced Work) | OSM attribution required ([downloads](https://docs.protomaps.com/basemaps/downloads)) | Host your extract; no offline pack in v1 |
| Mapbox | Yes under ToS | Mapbox wordmark + attribution; telemetry opt-out if control hidden ([iOS guides](https://docs.mapbox.com/ios/maps/guides/), [attribution](https://docs.mapbox.com/help/getting-started/attribution/)) | Offline maps are a separate paid capability — skip for v1 |
| Apple MapKit / MapKit JS | Via Apple Developer Program | Apple Maps terms / standard MapKit chrome | Online; no custom tile packs |
| Google Maps | Yes under GMP ToS | Required legal notices ([iOS overview](https://developers.google.com/maps/documentation/ios-sdk/overview)) | Online |
| Thunderforest | Yes | Thunderforest + OSM ([terms](https://www.thunderforest.com/terms/)) | On-device cache OK; bulk pre-download needs Small Business+ |

v1 posture: **online-required** Interactive Preview; rely on CDN/browser/OS HTTP caches; do not design bulk offline basemap downloads until library offline is a product goal.

---

## 4. Cost ballpark (Preview-shaped usage)

Assumptions: dogfood tens of riders; each Preview session pans/zooms a loop in Portugal; web may remount the map on regenerate.

| Option | Dogfood | Early production | Notes |
| --- | --- | --- | --- |
| OpenFreeMap public | $0 | $0 tiles + donation risk | No SLA |
| Protomaps self-host PT extract | Storage + bandwidth | Still low for PT | Ops ownership |
| Stadia Starter | $20/mo | $20–80/mo typical | Commercial OK; watch tile credits |
| Mapbox | $0 under free MAU/loads | Mobile free to 25k MAU; web free to 50k loads then ~$5/1k | Count web map **initializations** |
| Apple MapKit JS | $0 under daily caps | Likely $0 for a long time | 250k map views/day |
| Google web Dynamic Maps | Often $0 under 10k | $7/1k map loads after free cap | Mobile Maps SDK SKU unlimited free |
| Thunderforest Solo | $125/mo | $125+ | Expensive vs Stadia for vector Preview |

---

## 5. Kinetic daylight fit

From `prototypes/design-system/FOUNDATIONS.md`: paper canvas, ink type/CTA, signal only for selection, light-first, sharp 4px product chrome, path draw-on ~1.2s.

| Stack | Kinetic fit |
| --- | --- |
| MapLibre + custom style | **Best** — retune land to near-`paper`, mute POIs, keep roads low-contrast so ink polyline + signal Start win |
| Mapbox Studio | **Excellent** — same idea with vendor tooling |
| OpenFreeMap Positron / Liberty as base | Good starting points; host a forked style JSON for brand |
| Apple / Google default | **Weak** — recognizable third-party map chrome |
| Loud outdoor raster (some Thunderforest) | Competes with path animation and stats panel |

---

## 6. Recommendation shortlist (for grilling — not a lock)

### Stack A — MapLibre dual-stack + Stadia Maps (primary commercial tile host)

- **Why:** Shared style JSON; commercial clarity from Starter; predictable credits; privacy-friendly vendor posture; no Navigation SKU temptation.
- **iOS:** MapLibre Native + SwiftUI representable; web: `maplibre-gl` in Vite.
- **Grill:** Kinetic restyle of Alidade/light style; Start pick UX; credit burn for desktop Preview pan/zoom; attribution chrome vs Kinetic density.

### Stack B — MapLibre dual-stack + Protomaps Portugal extract (primary self-host)

- **Why:** Service Region–sized ops; ODbL-transparent; escapes per-MAU metering; pairs with Portugal extract mindset from loop-routing research.
- **Grill:** Native iOS PMTiles/gateway path; Cloudflare/R2 cost; style maintenance; update cadence for OSM freshness.

### Stack C — Mapbox Maps (iOS SDK + GL JS) with Studio Kinetic style

- **Why:** Fastest polished dual SDK + Studio if paying for convenience; free tiers cover dogfood.
- **Grill:** Web map-load hygiene; ToS/telemetry UX; lock-in vs MapLibre exit; whether Studio time beats Maputnik + Stadia.

### Stack D — Apple MapKit + MapKit JS (speed / cost escape hatch)

- **Why:** Native SwiftUI speed, generous free web quota, zero tile vendor.
- **Grill:** Accepting Apple cartography vs Kinetic brand test; feature parity for Preview overlays; migration cost if brand later forces MapLibre.

**Deprioritize for v1 Preview basemap:** Google Maps (web cost + brand), Thunderforest as sole host (price/raster), OpenFreeMap **alone** without a paid/self-host backup plan (use it for prototypes freely).

**Pragmatic dogfood path:** MapLibre + OpenFreeMap (or Stadia trial) to prove Preview UX → lock A or B before public commercial launch.

---

## 7. Grilling questions (next)

1. Does Kinetic require pixel-level basemap tinting on day one, or is a quiet generic light style acceptable until brand pass?
2. Is SwiftUI `Map` shipping speed worth a temporary Apple-only iOS basemap (pattern D debt)?
3. Stadia $20 Starter vs Protomaps extract ops — which ownership model fits the team?
4. Web: single long-lived map instance across regenerate, or remount (Mapbox load metering / Stadia tile churn)?
5. Attribution: corner control vs About screen — what density does Kinetic Preview tolerate?
6. Any future offline library basemap? If yes, prefer Protomaps/OpenFreeMap self-host early; if no, SaaS tiles are enough.

---

## Sources index (primary)

- MapLibre GL JS: <https://maplibre.org/maplibre-gl-js/docs/>
- MapLibre Native iOS README: <https://github.com/maplibre/maplibre-native/blob/main/platform/ios/README.md>
- Stadia pricing: <https://stadiamaps.com/pricing/>
- Stadia attribution: <https://stadiamaps.com/attribution/>
- OpenFreeMap: <https://openfreemap.org/>
- OpenFreeMap quick start: <https://openfreemap.org/quick_start/>
- Protomaps basemap downloads: <https://docs.protomaps.com/basemaps/downloads>
- Protomaps PMTiles: <https://protomaps.com/docs/pmtiles>
- Mapbox iOS Maps guides: <https://docs.mapbox.com/ios/maps/guides/>
- Mapbox iOS pricing guide: <https://docs.mapbox.com/ios/maps/guides/pricing/>
- Mapbox pricing: <https://www.mapbox.com/pricing/>
- Mapbox attribution: <https://docs.mapbox.com/help/getting-started/attribution/>
- Mapbox ToS: <https://www.mapbox.com/legal/tos>
- Apple SwiftUI Map: <https://developers.apple.com/documentation/mapkit/map>
- Apple MapKit JS: <https://developer.apple.com/maps/mapkitjs/>
- Google Maps SDK for iOS: <https://developers.google.com/maps/documentation/ios-sdk/overview>
- Google Maps JS overview: <https://developers.google.com/maps/documentation/javascript/overview>
- Google Maps Platform pricing: <https://developers.google.com/maps/billing-and-pricing/pricing>
- Thunderforest pricing: <https://www.thunderforest.com/pricing/>
- Thunderforest terms: <https://www.thunderforest.com/terms/>
- OpenStreetMap copyright / ODbL: <https://www.openstreetmap.org/copyright>
- odo Kinetic foundations: `prototypes/design-system/FOUNDATIONS.md`
