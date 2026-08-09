# Local GraphHopper (MVP dogfood)

Private mainland-Portugal GraphHopper on a developer machine — **€0 cloud**. See ADR-0006.

Clients still talk to `@odo-bike/generation-service` (fixture until live GH is wired). This stack is for routing spikes and for the future gen-service → GH client.

## Requirements

- Docker Desktop (or Docker Engine + Compose)
- ~4 GB RAM free for the JVM (raise `JAVA_OPTS` if import OOMs)
- ~2–4 GB disk for the Geofabrik Portugal PBF + graph cache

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
curl -sG 'http://127.0.0.1:8989/route' \
  --data-urlencode 'point=38.7223,-9.245' \
  --data-urlencode 'profile=bike' \
  --data-urlencode 'algorithm=round_trip' \
  --data-urlencode 'round_trip.distance=30000' \
  --data-urlencode 'round_trip.seed=1' \
  | head -c 400
echo
```

You should get JSON with a path (not an error). Distance is approximate — gen-service will multi-seed + score later.

## Optional: phone / another device via Tailscale

1. Install Tailscale on the laptop and the phone.
2. Keep Compose bound to `127.0.0.1` and use a Tailscale **subnet router / serve**, **or** temporarily change the compose port publish to `8989:8989` while on Tailscale only (never expose raw GH on a public IP).
3. Point experiments at `http://<laptop-tailscale-ip>:8989` — still never from the product clients in production topology (clients → generation-service only).

## Config notes

- `config.yml` enables **bike / racingbike / mtb** CH profiles and ignores motorway/trunk on import (bike-oriented).
- Elevation is **noop** for a cheap first import. Add SRTM/GLO-30 later (ADR-0005 production path uses Copernicus GLO-30).
- After changing profiles or encoded values, delete `data/portugal-gh` and re-import.

## Out of scope here

- Wiring generation-service to this GH instance (fixture stays until that lands)
- Caddy, `generate.odo.bike`, weekly OSM cron, Hetzner (ADR-0005 — deferred by ADR-0006)
