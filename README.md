# odo

odo plans a bike ride that fits the moment, shows you the way, and learns from how the ride went. It
runs as a native iOS app and as a web app, on one API.

| Folder               | What it is                                                                   |
| -------------------- | ---------------------------------------------------------------------------- |
| `apps/ios`           | The iPhone app: Swift 6, SwiftUI, MapLibre Native. `OdoKit` holds its logic. |
| `apps/web`           | The web app: React, TanStack Router and Query, Tailwind, MapLibre GL.        |
| `apps/landing`       | The landing page for odo.bike: static, without a framework.                  |
| `apps/api`           | The API: Hono, Better Auth, Drizzle.                                         |
| `packages/engine`    | Finds loops, matches weather and wind to them, and turns them into sections. |
| `packages/contract`  | The Zod schemas every client and the API agree on.                           |
| `packages/db`        | The Postgres schema and migrations. Neon in production, PGlite on a laptop.  |
| `packages/map-style` | Colours and the map style, shared by both apps.                              |

## Run it

You need Node 22.18 or newer and pnpm.

```sh
pnpm install
pnpm dev
```

Open http://localhost:5173. Nothing has to be configured: without `DATABASE_URL` the API keeps its own
Postgres in `apps/api/.data`.

| Command            | What it does                                                                      |
| ------------------ | --------------------------------------------------------------------------------- |
| `pnpm check`       | Formatting, lint and types, all with Vite+                                        |
| `pnpm test`        | Unit and API tests                                                                |
| `pnpm build`       | Builds the web app and the API                                                    |
| `pnpm e2e`         | Rides through the built web app in a browser, with stand-ins for the map services |
| `pnpm e2e --live`  | The same with the public services                                                 |
| `pnpm db:generate` | Writes a migration after a change to the schema                                   |
| `pnpm db:migrate`  | Applies migrations to `DATABASE_URL`                                              |
| `pnpm stops:load`  | Fills `DATABASE_URL` with cafés, water and other stops, see below                 |

The browser for `pnpm e2e` comes from `pnpm exec playwright install chromium`.

## The iPhone app

You need Xcode 26 and [XcodeGen](https://github.com/yonaskolb/XcodeGen).

```sh
pnpm ios:fonts            # Satoshi; without it the app uses the system font
cd apps/ios && xcodegen
open Odo.xcodeproj
```

Debug builds talk to `http://localhost:8787`, so keep `pnpm dev` running. Release builds use
`ODO_API_URL` from `apps/ios/project.yml`. After changing `packages/map-style`, run `pnpm ios:sync`.

## Deploy

`apps/web` is the root directory of the Vercel project. `pnpm build:vercel` puts the web app and the API,
as one function, into the same deployment. It needs two environment variables:

| Variable             | Value                                                  |
| -------------------- | ------------------------------------------------------ |
| `DATABASE_URL`       | The pooled connection string of the Neon project       |
| `BETTER_AUTH_SECRET` | A random secret, for example `openssl rand -base64 32` |

`pnpm setup:vercel` copies the first from Neon and makes up the second. Run it yourself, as it uses your
own sign-ins.

`apps/landing` is a Vercel project of its own, for odo.bike, so the app and its landing page deploy and fail
separately. An address the landing page does not know leads to the same one on app.odo.bike. Work on it with
`pnpm --filter @odo/landing dev`. Its ride and map (`src/ride.json`, `src/loops.json`, `src/images`) were made once from a real
odo ride and OpenStreetMap data.

Two more turn on sending rides to bike computers. Create an API client at
https://ridewithgps.com/api/api_clients with the redirect address `https://app.odo.bike/computer`, then run
`pnpm setup:garmin` for `RIDE_WITH_GPS_CLIENT_ID` and `RIDE_WITH_GPS_CLIENT_SECRET`. Without them odo hands over
a GPX file instead.

Titles of rides are written by a small model through [Vercel AI Gateway](https://vercel.com/docs/ai-gateway). On Vercel
that needs no key, and the default model is covered by the free monthly credit. `TITLE_MODEL` picks another one,
such as `anthropic/claude-haiku-5.5`, which needs bought credit. Anywhere else, set `AI_GATEWAY_API_KEY`. Without a
key, or when the model does not answer within three seconds, rides get a title put together from fixed words.

Migrations are not applied by a deployment. Run `pnpm db:migrate` first.

These have defaults and can point to your own instances: `AI_GATEWAY_URL`, `BROUTER_URL`, `HOUSES_URL`, `OPEN_METEO_URL`, `OVERPASS_URL`,
`PHOTON_URL`, `RIDE_WITH_GPS_URL`, `TERRAIN_URL`, `TREES_URL`, `WIKIMEDIA_URL`. `BETTER_AUTH_URL` pins the address of the API; without it the API
trusts the address it was asked at.

### Stops

Cafés, drinking water, swimming spots and viewpoints are in odo's own database, so a ride with a stop does not
wait for a public service. A database without any, as on a laptop, asks Overpass instead. To load them, or to
bring them up to date, take the [planet file](https://planet.openstreetmap.org) (97 GB)
and [osmium](https://osmcode.org/osmium-tool/):

```sh
osmium tags-filter planet-latest.osm.pbf -o stops.osm.pbf \
  nwr/amenity=cafe,biergarten,ice_cream,drinking_water nwr/natural=beach nwr/tourism=viewpoint \
  nwr/leisure=swimming_area,bathing_place,beach_resort nwr/man_made=tower
osmium export stops.osm.pbf -f geojsonseq | DATABASE_URL=... pnpm stops:load
```

This replaces all stops with those in the file, and writes only what changed. The whole world is 1.6 million
stops and 135 MB, of the 1 GB that Neon's free plan has. An extract from [Geofabrik](https://download.geofabrik.de)
is quicker, but leaves odo without stops everywhere else.

## Where the data comes from

- **Routes, surfaces and elevation**: [BRouter](https://brouter.de) on OpenStreetMap
- **The lie of the land**, to aim loops at hills or away from them, and to shade the hills on the map: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles) ([sources](https://github.com/tilezen/joerd/blob/master/docs/attribution.md))
- **Sun and shade**: [tree heights](https://registry.opendata.aws/dataforgood-fb-forestsv2) by Meta and the World Resources Institute (CC BY 4.0), houses from OpenFreeMap, hills from Terrain Tiles
- **Routes in the editor**: [Valhalla](https://valhalla.github.io/valhalla/), hosted by [FOSSGIS](https://www.fossgis.de/), asked by the browser at about one request a second. It is meant for light use, not for a service with many users
- **Weather and wind**: [Open-Meteo](https://open-meteo.com)
- **Cafés, drinking water and other stops**: [OpenStreetMap](https://www.openstreetmap.org/copyright), loaded into odo's own database
- **Construction sites**: Overpass, run by [dresel.systems](https://ovp.dresel.systems), Europe only
- **Places**: [Photon](https://photon.komoot.io), asked by the apps themselves because it does not always answer cloud servers. While it is away, the web app finds towns and villages with [Open-Meteo](https://open-meteo.com/en/docs/geocoding-api), on [GeoNames](https://www.geonames.org) data
- **Photos**: riders, and [Wikimedia Commons](https://commons.wikimedia.org) where there are none
- **Map**: [OpenFreeMap](https://openfreemap.org)

These are free public services with fair-use limits. Host BRouter, Photon and Overpass yourself before many people use odo.

## Known limits

- Traffic is an estimate from the kind of road and the time of day, not a measurement.
- Garmin opens its Courses API to approved businesses only. So rides reach a Garmin through Ride with GPS, or as a GPX file.
- No mail provider is connected, so a forgotten password cannot be reset yet.
