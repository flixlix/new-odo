# Loop routing and map data — Mood-based Loops from Start (mainland Portugal)

Plan-only research for odo. Generate from **Start** (current location), not Home. Service Region v1 = mainland Portugal (dogfood Lisbon/Carnaxide), with a soft stay-in-Portugal border bias. GPX export always; no in-app navigation.

**Distance bands (product):** Short ~30 km · Standard ~50 km · Long ~80 km · Auto (mood-biased, ~25–90 km clamp). Soft degrade if Mood can’t be met; never hard-fail generate. Bike style Road/Gravel is a hard network filter; Moods (Scenic, Quiet, Hills, Easy) are soft scoring.

---

## 1. Routing engines

### 1.1 GraphHopper (open source + Directions API SaaS)

| Aspect | Fact | Source |
| --- | --- | --- |
| License (engine) | Apache License 2.0 | [LICENSE.txt](https://raw.githubusercontent.com/graphhopper/graphhopper/master/LICENSE.txt) |
| Bike | Profiles include bike; elevation optional on `/route` (`elevation=true`); ascend/descend in path summary | [Open-source API docs](https://raw.githubusercontent.com/graphhopper/graphhopper/master/docs/web/api-doc.md) |
| Custom costing | `custom_model` (speed/priority/areas) merges with server profile; requires flexible mode (`ch.disable=true` on hosted API) | [Directions API POST /route](https://docs.graphhopper.com/openapi/routing/postroute); [Custom Model](https://docs.graphhopper.com/openapi/custom-models) |
| Round-trip | `algorithm=round_trip` with `round_trip.distance` (approximate length) and `round_trip.seed`; heading can bias initial direction. Docs frame it as fun/bike-oriented with randomness | [Open-source API docs](https://raw.githubusercontent.com/graphhopper/graphhopper/master/docs/web/api-doc.md); [POST /route](https://docs.graphhopper.com/openapi/routing/postroute) |
| Distance caveat | Maintainers note `round_trip.distance` is beeline between corner points, not guaranteed path length — generate multiple seeds and filter by real distance | [GraphHopper forum](https://discuss.graphhopper.com/t/roundtrip-distance-bigger-than-requested/6415) |
| SaaS pricing | Free plan non-commercial only (500 credits/day). Commercial: Basic 69€ / 5k credits/day, Standard 199€ / 15k, Premium 479€ / 50k (excl. VAT). Round trips cost **×2** routing credits | [Pricing](https://www.graphhopper.com/pricing/); [Credit costs](https://docs.graphhopper.com/openapi/section/credit-costs) |
| Self-host vs SaaS | OSS: Routing + OSM; SaaS adds managed updates, Custom Profiles API, SLA, white-label | [Open Source comparison](https://www.graphhopper.com/open-source/) |

**Mood fit:** Strong. Prefer quiet roads / cycle networks / avoid high `road_class` via `priority` rules; hill preference via elevation-aware models (e.g. built-in elevation custom models referenced in [profiles.md](https://github.com/graphhopper/graphhopper/blob/master/docs/core/profiles.md)); Road vs Gravel via surface / track / path accessibility in the custom model. Scenic is not a first-class OSM tag — needs overlays (landcover, `leisure=nature_reserve`, scenic relations) as area priorities or post-score.

---

### 1.2 Valhalla

| Aspect | Fact | Source |
| --- | --- | --- |
| License | MIT | [COPYING](https://raw.githubusercontent.com/valhalla/valhalla/master/COPYING) |
| Bike costing | `costing=bicycle` with `bicycle_type` (`road`, `hybrid`/`city`, `cross`, `mountain`), `use_roads`, `use_hills`, `avoid_bad_surfaces`, `use_living_streets`, `cycling_speed` | [API reference — bicycle options](https://valhalla.github.io/valhalla/api/turn-by-turn/api-reference/) |
| Hills | Elevation baked into tiles; `use_hills` 0–1 avoids or accepts grades; grade also modulates bike speed | [Elevation-influenced bicycle routing](https://valhalla.github.io/valhalla/concepts/costing/elevation-costing/) |
| Portugal border bias | `country_crossing_cost` / `country_crossing_penalty` on costing (documented for auto; bicycle inherits listed shared options including country crossing) | [API reference](https://valhalla.github.io/valhalla/api/turn-by-turn/api-reference/) |
| Elevation API | `/height` for DEM samples along a shape; route can return elevation with `elevation_interval` when tiles built with elevation | [Elevation API](https://valhalla.github.io/valhalla/api/elevation/api-reference/); [Route elevation_interval](https://valhalla.github.io/valhalla/api/turn-by-turn/api-reference/) |
| Round-trip | No first-class “random loop from distance” like GraphHopper. Loops require your own intermediate locations + `/route`, or `/optimized_route` (TSP-style, start/end locations you supply) | [Optimized route](https://valhalla.github.io/valhalla/api/optimized/api-reference/) |
| Cost | Self-host compute/storage; no vendor per-request fee | Project docs / MIT license above |

**Mood fit:** Excellent for Hills / Easy (`use_hills`) and Road/Gravel (`bicycle_type` + `avoid_bad_surfaces`). Quiet ≈ low `use_roads` + living streets. Scenic still needs external soft layers. Loop generation is an application problem on top of Valhalla.

---

### 1.3 BRouter

| Aspect | Fact | Source |
| --- | --- | --- |
| Positioning | OSM offline router with elevation awareness; emphasis on bicycle and configurable profiles | [brouter.de](https://brouter.de/brouter/); [GitHub README](https://github.com/abrensch/brouter) |
| License | MIT | [LICENSE](https://raw.githubusercontent.com/abrensch/brouter/master/LICENSE) |
| Profiles | Freely configurable `.brf` profiles; community profile collections; profile developer guide in repo | [GitHub](https://github.com/abrensch/brouter) |
| Round-trip | `engineMode=4`; params include `roundTripDistance`, `roundTripPoints`, `direction` (random if −1) | [IBRouterService.aidl](https://github.com/abrensch/brouter/blob/master/brouter-routing-app/src/main/aidl/btools/routingapp/IBRouterService.aidl); [PR #759](https://github.com/abrensch/brouter/pull/759) |
| Ops | HTTP server mode for self-host; worldwide segment data with weekly updates (project-hosted data for clients) | [brouter.de](https://brouter.de/brouter/); [GitHub](https://github.com/abrensch/brouter) |

**Mood fit:** Very strong for bike-specific Moods if you invest in profile engineering (Quiet/Hills/Easy/Scenic via OSM tags + elevation). Round-trip is native. Server/product packaging is more DIY than GraphHopper/Valhalla.

---

### 1.4 openrouteservice (ORS; HeiGIT)

| Aspect | Fact | Source |
| --- | --- | --- |
| Stack | GraphHopper-based backend with directions options including round-trip | [Routing options](https://giscience.github.io/openrouteservice/api-reference/endpoints/directions/routing-options) |
| Round-trip | `options.round_trip`: `length` (meters, preferred), `points`, optional `seed` | [Routing options](https://giscience.github.io/openrouteservice/api-reference/endpoints/directions/routing-options) |
| Bike hills | `profile_params.weightings.steepness_difficulty` 0–3 (novice→pro) for `cycling-*` | Same |
| Quiet / green | Documented for **`foot-*`** profiles (`quiet`, `green`), not cycling | Same |
| Custom models | Experimental; **not on public API**; self-host with encoder option | [Custom models](https://giscience.github.io/openrouteservice/api-reference/endpoints/directions/custom-models) |
| Public API distance | Round trip / alternative routes: **max 100 km**; avoid-areas 150 km; cycling directions max listed as 6,000 km for plain directions | [API Restrictions](https://openrouteservice.org/restrictions/) |
| Default service limits (self-host defaults) | `maximum_distance_round_trip_routes` default `100000` m (100 km) | [Profile service config](https://giscience.github.io/openrouteservice/run-instance/configuration/engine/profiles/service) |
| Hosted plans | Free Standard (e.g. Directions 2,000/day); Collaborative for non-profit (higher quotas, commercial not allowed); On-Premise for unlimited (infra-bound) | [Plans (staging mirror of product page)](https://staging.openrouteservice.org/plans/); [forum confirmation](https://ask.openrouteservice.org/t/pricing-plan-from-the-api/5806) |

**Mood fit:** Good for Hills (`steepness_difficulty`) and built-in loops. Quiet/Scenic for bikes need custom models (self-host) or post-scoring. Public round-trip **100 km cap** fits Auto (~90) and Long (~80) with little headroom for future “free distance” above library max.

---

### 1.5 OSRM

| Aspect | Fact | Source |
| --- | --- | --- |
| License | BSD-style (Project OSRM contributors) | [LICENSE.TXT](https://raw.githubusercontent.com/Project-OSRM/osrm-backend/master/LICENSE.TXT) |
| API | Route/trip/table/match/nearest; profiles are build-time Lua (e.g. bicycle), not rich runtime mood knobs | [OSRM HTTP API](https://project-osrm.org/docs/v5.24.0/api/) |
| Elevation / hills | Not a first-class runtime costing feature in the HTTP API | Same |
| Round-trip | No dedicated round-trip-from-distance algorithm; `/trip` is TSP for given waypoints | Same |

**Mood fit:** Weak for Mood soft scoring and hills. Viable only as a fast geometry engine behind a custom waypoint sampler — usually inferior to GraphHopper/Valhalla/BRouter for this product.

---

### 1.6 Commercial map APIs (Mapbox, Google)

| Engine | Bike | Loop | Custom mood costing | Cost / terms | Sources |
| --- | --- | --- | --- | --- | --- |
| **Mapbox Directions** | `mapbox/cycling` — short/safer preference, bike lanes; up to 25 coordinates | No round-trip primitive; close the loop yourself with waypoints | Limited; no GraphHopper-style custom model | Directions: published tiers from **$2.00 / 1k requests** (first 100k) downward; ToS apply | [Directions API](https://docs.mapbox.com/api/navigation/directions/); [Pricing](https://www.mapbox.com/pricing); [ToS](https://www.mapbox.com/legal/tos) |
| **Google Routes API** | `travelMode: BICYCLE` | No round-trip-from-distance; intermediates up to 25 | Avoid tolls/highways/ferries-style modifiers; not scenic/quiet/hills soft models | Pay-as-you-go SKUs (Essentials / Pro / Enterprise); 3,000 QPM; field mask affects SKU | [computeRoutes](https://developers.google.com/maps/documentation/routes/reference/rest/v2/TopLevel/computeRoutes); [Usage & billing](https://developers.google.com/maps/documentation/routes/usage-and-billing) |

**Mood fit:** Poor for Scenic/Quiet/Hills soft scoring and Road vs Gravel hard filters. Fine for generic A→B bike geometry; bad strategic fit for odo’s Mood loops unless used only as a last-resort geometry backend.

---

## 2. Map and elevation datasets (Portugal)

### 2.1 OpenStreetMap (network + attributes)

| Item | Detail | Source |
| --- | --- | --- |
| License | ODbL 1.0 (OSMF). Commercial use allowed; attribution required; share-alike for Derivative Databases; Produced Works (e.g. GPX shown in-app) have attribution + on-request data obligations | [openstreetmap.org/copyright](https://www.openstreetmap.org/copyright); [OSMF Licence FAQ](https://wiki.osmfoundation.org/wiki/Licence/Licence_and_Legal_FAQ); [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| Portugal extract | Geofabrik `portugal-latest.osm.pbf` (~400 MB; regularly updated). Covers PT including islands in the national extract — clip to mainland for Service Region v1 if desired | [Geofabrik Portugal](https://download.geofabrik.de/europe/portugal.html) |
| Attribution | Display © OpenStreetMap contributors / link to copyright; tiles from osm.org are **not** a free commercial tile CDN | Copyright page + FAQ above |
| Mood tags (practical) | Quiet: highway class, maxspeed, living_street, cycleway. Hills: needs DEM. Scenic: incomplete — landuse/natural/leisure, tourism=viewpoint, route relations; expect soft scoring + degrade | OSM tagging practice (wiki); product implication |

### 2.2 Digital elevation (DEM)

| Dataset | Coverage / resolution | Licensing | Notes for odo | Source |
| --- | --- | --- | --- | --- |
| **SRTM 1 arc-second Global** | ~30 m; covers mainland Portugal (lat band in mission) | USGS: **Public Domain** | Common input for Valhalla/GraphHopper/BRouter elevation; older (2000 mission), voids filled in global product | [USGS SRTM 1 Arc-Second](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-digital-elevation-shuttle-radar-topography-mission-srtm-1) |
| **Copernicus DEM GLO-30 / GLO-90** | Global ~30 m / ~90 m; Portugal included | GLO-30/90 free & open for general public download; **required notices** when distributing/communicating; EEA-10 (10 m Europe) is **restricted** to eligible user groups | Prefer GLO-30 over SRTM for quality when building tiles; keep attribution string in legal copy | [CDSE COP-DEM](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM); [GLO-30 licence PDF](https://docs.sentinel-hub.com/api/latest/static/files/data/dem/resources/license/License-COPDEM-30.pdf) |

**Portugal ops note:** A mainland-Portugal OSM extract + GLO-30 tiles over the bounding box is a small self-host footprint relative to EU/world graphs — favorable for dogfood in Lisbon/Carnaxide and Service Region v1.

---

## 3. Loop-generation approaches

| Approach | How it works | Engines | Pros | Cons |
| --- | --- | --- | --- | --- |
| **A. Native round-trip** | One request: start + target distance + seed/points | GraphHopper, ORS, BRouter | Least glue code; seed for variety | Distance is approximate; mood = profile/custom_model only; ORS public cap 100 km |
| **B. Intermediate targets** | Sample N via points on a circle/ellipse (radius ≈ distance/2π or calibrated), optionally bias direction/quadrants by mood layers, route Start→vias→Start | Any point-to-point engine (Valhalla especially) | Full control of shape, border bias, scenic magnets; retry/soft degrade | More latency (retries); need snap-to-network and dead-end handling |
| **C. TSP / optimized return** | Choose POIs/vias, optimize order, end = start | Valhalla `/optimized_route` | Good if vias are meaningful places | Needs curated or scored vias; not “surprise loop from distance” alone |
| **D. Candidate generate + soft score** | Produce K loops (seeds / directions), score Scenic/Quiet/Hills/Easy + distance error + Portugal stay; pick best; if all weak, still return best (soft degrade) | Complements A–C | Matches product “never hard-fail”; Auto distance clamp | Needs scoring features and K× cost |

**Border bias (soft stay in Portugal):** Prefer Valhalla `country_crossing_penalty`, GraphHopper/ORS avoid polygons / country rules where available, or clip via sampling so vias stay inside a mainland polygon (from Geofabrik `.poly` or admin boundary). Soft — allow rare crossings rather than failing generate.

**Road vs Gravel (hard):** Encode as profile / `bicycle_type` / custom_model surface rules before Mood soft score. Failover: widen surface slightly rather than refuse (aligns with soft degrade).

---

## 4. Trade-offs (cost · Mood quality · self-host vs SaaS · licensing)

| Stack | Cost at dogfood | Mood quality | Self-host vs SaaS | Licensing for commercial odo |
| --- | --- | --- | --- | --- |
| **GH OSS + OSM + DEM** | Infra only | High (custom_model + round_trip) | Self-host | Apache-2.0 engine + ODbL map + DEM notices |
| **GH Directions API** | 69€+ / mo; round_trip ×2 credits | High | SaaS | Vendor ToS + OSM attribution in map UI |
| **Valhalla + custom loop sampler** | Infra only | High (bike costing); sampler owns loops | Self-host | MIT + ODbL + DEM |
| **BRouter + profiles** | Infra only | Very high if profiles tuned | Self-host | MIT + ODbL + DEM |
| **ORS public API** | Free tier quotas | Medium (hills yes; quiet/scenic weak on bike) | SaaS | Check commercial eligibility; round-trip 100 km |
| **ORS self-host** | Infra | High if custom models enabled | Self-host | Engine terms + ODbL + DEM |
| **Mapbox / Google** | Per-request $ | Low for Moods | SaaS | Strict product ToS; weak fit |

**Quality vs Moods (summary):**

- **Hills / Easy:** Valhalla `use_hills` and ORS/GH elevation models are first-class; OSRM/Mapbox/Google are weak.
- **Quiet:** Custom models / BRouter profiles / Valhalla `use_roads` — not Mapbox/Google.
- **Scenic:** No engine owns this; soft layers + candidate scoring required everywhere.
- **Road / Gravel:** Valhalla `bicycle_type` + surface penalties; GH/ORS/BRouter custom profiles — treat as hard filter upstream of Mood.

---

## 5. Distance / practical limits (Auto + future free distance)

| Constraint | Value | Relevance | Source |
| --- | --- | --- | --- |
| Product Auto clamp | ~25–90 km | Must work with soft degrade | Product context (this ticket) |
| Product discrete bands | ~30 / ~50 / ~80 km | Core generate targets | Same |
| ORS public round-trip max | **100 km** | Covers Auto/Long today; **blocks** future free distance ≫ 100 km on hosted ORS | [Restrictions](https://openrouteservice.org/restrictions/) |
| ORS default self-host round-trip | 100 km (configurable) | Raise `maximum_distance_round_trip_routes` for longer free distance | [Service config](https://giscience.github.io/openrouteservice/run-instance/configuration/engine/profiles/service) |
| GraphHopper round_trip | Approximate distance; multi-seed filter recommended | Budget K candidates for Auto | [Forum](https://discuss.graphhopper.com/t/roundtrip-distance-bigger-than-requested/6415) |
| Mapbox / Google | Max 25 coordinates per directions/computeRoutes request | Enough for via-based loops; not a km cap in the same sense | Mapbox Directions; Google Routes usage limits |
| Portugal graph size | ~400 MB OSM PBF national extract | Self-hosting Service Region v1 is cheap vs continent-scale | [Geofabrik](https://download.geofabrik.de/europe/portugal.html) |

For **future free distance up to library max**, prefer self-hosted GraphHopper/Valhalla/BRouter/ORS with raised limits over ORS/Mapbox public caps.

---

## 6. Recommendation shortlist (for grilling — not a lock)

### Stack A — GraphHopper self-host (primary candidate)

- **Why:** Native `round_trip` + `custom_model` for Quiet/Road-Gravel/Hills; elevation; Apache-2.0; Portugal extract is small; SaaS available later for overflow.
- **Loop:** `algorithm=round_trip` + multi-seed + soft Mood score; optional via bias for Scenic.
- **Data:** Geofabrik Portugal (mainland clip) + Copernicus GLO-30 (or SRTM) for elevation.
- **Grill:** Round-trip distance error at 30/50/80 km around Carnaxide; custom_model for Quiet vs Hills; credit math if using SaaS for dogfood.

### Stack B — Valhalla self-host + intermediate-target loop service

- **Why:** Best documented bike soft knobs (`use_hills`, `bicycle_type`, `use_roads`, `avoid_bad_surfaces`) and country-crossing penalty for Portugal bias; MIT.
- **Loop:** App-owned sampler (approach B + D); Valhalla `/route` (and `/height` for profiles/GPX enrich).
- **Grill:** Sampler stability (dead-ends, out-and-back, seed variety); latency for K candidates; Hills/Easy separation in Sintra vs riverside flats.

### Stack C — BRouter self-host (bike-specialist alternative)

- **Why:** Purpose-built bike profiles + native round-trip (`engineMode=4`) + elevation; MIT.
- **Loop:** Round-trip params + Mood-specific `.brf` profiles.
- **Grill:** Operational maturity for always-on TypeScript backend + iOS clients; profile parity Road/Gravel; GPX quality vs GH/Valhalla.

**Deprioritize for v1 core generate:** OSRM (weak Mood/hills), Mapbox/Google Directions as primary (cost + weak Mood controls). ORS public API is useful for spikes/prototypes but 100 km round-trip cap and weak bike Quiet/Scenic make it a poor long-term sole dependency.

---

## 7. Grilling questions (next)

1. At Lisbon/Carnaxide, which of A/B/C hits Short/Standard/Long within ±10–15% distance most often?
2. Can Quiet and Scenic be separated with OSM-only features, or do we need a landcover/scenic overlay?
3. Soft Portugal stay: penalty vs hard polygon — which feels better near the Spanish border (not dogfood, but Service Region edge)?
4. Infra cost: single small VM for Portugal GH vs Valhalla tile build+serve.
5. Legal pass: ODbL Produced Work + Copernicus notice in iOS/web credits; confirm no forbidden tile reuse.

---

## Sources index (primary)

- GraphHopper: [pricing](https://www.graphhopper.com/pricing/), [credit costs](https://docs.graphhopper.com/openapi/section/credit-costs), [POST route](https://docs.graphhopper.com/openapi/routing/postroute), [OSS API](https://raw.githubusercontent.com/graphhopper/graphhopper/master/docs/web/api-doc.md), [LICENSE](https://raw.githubusercontent.com/graphhopper/graphhopper/master/LICENSE.txt), [open-source page](https://www.graphhopper.com/open-source/)
- Valhalla: [route API](https://valhalla.github.io/valhalla/api/turn-by-turn/api-reference/), [elevation costing](https://valhalla.github.io/valhalla/concepts/costing/elevation-costing/), [elevation API](https://valhalla.github.io/valhalla/api/elevation/api-reference/), [optimized route](https://valhalla.github.io/valhalla/api/optimized/api-reference/), [MIT COPYING](https://raw.githubusercontent.com/valhalla/valhalla/master/COPYING)
- BRouter: [site](https://brouter.de/brouter/), [GitHub](https://github.com/abrensch/brouter), [LICENSE](https://raw.githubusercontent.com/abrensch/brouter/master/LICENSE), [round-trip AIDL](https://github.com/abrensch/brouter/blob/master/brouter-routing-app/src/main/aidl/btools/routingapp/IBRouterService.aidl)
- openrouteservice: [routing options](https://giscience.github.io/openrouteservice/api-reference/endpoints/directions/routing-options), [restrictions](https://openrouteservice.org/restrictions/), [custom models](https://giscience.github.io/openrouteservice/api-reference/endpoints/directions/custom-models), [service limits](https://giscience.github.io/openrouteservice/run-instance/configuration/engine/profiles/service)
- OSRM: [API](https://project-osrm.org/docs/v5.24.0/api/), [LICENSE](https://raw.githubusercontent.com/Project-OSRM/osrm-backend/master/LICENSE.TXT)
- Mapbox: [Directions](https://docs.mapbox.com/api/navigation/directions/), [pricing](https://www.mapbox.com/pricing)
- Google: [Routes billing](https://developers.google.com/maps/documentation/routes/usage-and-billing), [computeRoutes](https://developers.google.com/maps/documentation/routes/reference/rest/v2/TopLevel/computeRoutes)
- OSM / Geofabrik: [copyright](https://www.openstreetmap.org/copyright), [OSMF FAQ](https://wiki.osmfoundation.org/wiki/Licence/Licence_and_Legal_FAQ), [ODbL](https://opendatacommons.org/licenses/odbl/1-0/), [Portugal extract](https://download.geofabrik.de/europe/portugal.html)
- DEM: [USGS SRTM](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-digital-elevation-shuttle-radar-topography-mission-srtm-1), [Copernicus DEM](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM), [GLO-30 licence](https://docs.sentinel-hub.com/api/latest/static/files/data/dem/resources/license/License-COPDEM-30.pdf)
