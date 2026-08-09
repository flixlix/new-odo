# odo

odo is a bike route product that generates adaptive individual rides — especially surprise loops from the rider's current location — across native iOS and a TypeScript web app that share one account and data.

## Language

**odo**:
The product. Working name and brand for this effort.
_Avoid_: Bike Router, the app (when referring to the product as a whole)

**Rider**:
The person who owns synced odo data — Routes, Preferences, Connections. One Rider per Account in v1.
_Avoid_: User, Customer (in this domain); multi-Rider Accounts

**Account**:
The login/auth vehicle tied to a single Rider.
_Avoid_: using Account when we mean Rider's Routes or Preferences

**Start**:
The geographic point a Route is generated from. Defaults to the rider's **current location** at generate time; may later be overridden with a custom map point for that generation.
_Avoid_: Home (as the default), origin, base

**Place**:
A saved point the rider can pick later (e.g. home, workplace) so they need not search every time. Out of the first sync core — convenience on top of Start, not required to generate.
_Avoid_: Home as a required account field; favorite location (unless we later mean favorited Places)

**Service Region**:
The geography where odo commits to Loop-generation quality. Outside it, generation may be unavailable or best-effort. Which country/area ships first is a product decision, not a synced entity.
_Avoid_: treating the whole world as in-scope by default; conflating Service Region with Start or Place

**Loop**:
A product concept: a Route that starts and ends at the same place (the Start used for that generation). Not a synced entity of its own — a Route records whether it was generated as a loop or as a custom plan.
_Avoid_: circuit, round trip (unless distinguishing a non-Home return); Loop as a separate stored type; assuming Start is always home

**Mood**:
A named adventure preference used to generate a route — not an engineer-style settings panel. v1 product-defined Moods: **Scenic**, **Quiet**, **Hills**, **Easy**. Riders may create custom Moods later. A saved Route records which Mood produced it; riders may sync a preferred/default Mood. Bike style (road/gravel) is not a Mood — it lives in Preferences.
_Avoid_: filter, setting, knob (in product language; "filter" may appear in technical notes); using Mood for road vs gravel

**Preview**:
A freshly generated ride path shown for review before the rider commits. Not synced across devices; may be discarded or regenerated freely.
_Avoid_: draft Route (unless we later mean an explicitly saved incomplete Route); temporary Route

**Route**:
A ride path the rider has saved (or saved via Export) — the rider's library, sync, and further export all act on this. odo does not navigate it during the ride. It carries how it was created (loop generation vs custom) and the Start used. **Favorite** is a flag on a Route, not a separate entity.
_Avoid_: trip, activity (until imported into Strava/Garmin); Loop (as the stored type); treating every generation as a synced Route; Favorites as a separate synced collection; Ride rating (until personalization or community has a job)

**Export**:
An action that persists the odo **Route** (if needed) then hands it outward — **GPX** always; deep push is **Garmin Course** to Connect (device sync separate); **Strava** is guided GPX → Routebuilder only. Optional `lastExportedAt` / `lastExportKind` (`gpx` | `garmin_course` | `strava_guided`) may hang off the Route. Not a browsable entity.
_Avoid_: share (unless meaning social sharing); Export as a library item; “saved as Strava Route” via API; treating a Strava **Activity** upload as saving a route; equating Connect publish with on-device

**Preferences**:
Rider-level defaults that sync across devices — preferred/default Mood, distance mode (discrete bands or **Auto**, where Auto lets generation pick a mood-biased distance inside a clamp), and bike style (road/gravel). Per-generate overrides live on the generation request / Preview and only persist on a saved Route.
_Avoid_: syncing current location; stuffing one-off generation knobs into Preferences; treating Auto as unbounded distance

**Connection**:
A link from the Rider's Account to an external Export provider. v1 deep Connection is **Garmin**; Strava Connection is out of v1 (optional later). Never required for GPX Export. Credential storage is infrastructure.
_Avoid_: treating Connection as a Route; calling it an integration in product language; requiring Connection to Export GPX
