# Local GraphHopper (MVP dogfood)

Private mainland-Portugal GraphHopper on a developer machine — **€0 cloud**. See ADR-0006.

Clients still talk to `@odo-bike/generation-service` (fixture until live GH is wired). This stack is for routing spikes and for the future gen-service → GH client.

## Requirements

- Docker Desktop (or Docker Engine + Compose)
- ~6 GB RAM free for the JVM when importing with SRTM elevation (raise `JAVA_OPTS` if import OOMs)
- ~3–6 GB disk for the Geofabrik Portugal PBF + graph cache + SRTM tiles

## Bring-up

```bash
cd deploy/local-graphhopper
./fetch-osm.sh
docker compose up
```

First import builds `/data/portugal-gh` and can take a while. Later starts reuse the cache.

Maps UI: [http://127.0.0.1:8989/](http://127.0.0.1:8989/)  
API: `POST/GET` [http://127.0.0.1:8989/route](http://127.0.0.1:8989/route)

Bound to **localhost only** so GraphHopper is not on the LAN/public internet.

### Round-trip smoke (Carnaxide-ish)

```bash
curl -sS -X POST 'http://127.0.0.1:8989/route' \
  -H 'content-type: application/json' \
  -d '{"profile":"bike","algorithm":"round_trip","points":[[-9.245,38.7223]],"round_trip.distance":30000,"round_trip.seed":1,"elevation":true,"points_encoded":false,"ch.disable":true}' \
  | python3 -c 'import json,sys; p=json.load(sys.stdin)["paths"][0]; print("distance_m", round(p["distance"]), "ascend_m", round(p.get("ascend") or 0))'
```

You should see a non-zero `ascend_m`. Distance is approximate — gen-service will multi-seed + score later.

### Rebuild after config changes (elevation, profiles, encoded values)

```bash
cd deploy/local-graphhopper
docker compose down
rm -rf data/portugal-gh
docker compose up
```

First elevated import downloads SRTM tiles into `data/ele_cache` and can take several minutes.

## Optional: phone / another device via Tailscale

1. Install Tailscale on the laptop and the phone.
2. Keep Compose bound to `127.0.0.1` and use a Tailscale **subnet router / serve**, **or** temporarily change the compose port publish to `8989:8989` while on Tailscale only (never expose raw GH on a public IP).
3. Point experiments at `http://<laptop-tailscale-ip>:8989` — still never from the product clients in production topology (clients → generation-service only).

## Config notes

- `config.yml` enables **bike / racingbike / mtb** CH profiles (with `bike_elevation.json`) and ignores motorway/trunk on import.
- Elevation uses GraphHopper’s **SRTM** provider for local dogfood (`average_slope` / `max_slope` encoded), with **ramer** edge smoothing so DEM noise doesn’t inflate climb. Production ADR-0005 still targets Copernicus GLO-30 on the always-on host.
- Generation-service climb uses ~8 m hysteresis on the elevation profile (Strava-like for DEM / non-barometric sources) instead of raw GraphHopper `ascend`.
- Point generation-service at this box with `GRAPHHOPPER_URL=http://127.0.0.1:8989`.

## Out of scope here

- Caddy, `generate.odo.bike`, weekly OSM cron, Hetzner (ADR-0005 — deferred by ADR-0006)
