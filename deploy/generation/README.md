# Generation stack (ADR-0005)

Compose layout for the Hetzner EU VM:

- `graphhopper` — private on the Compose network (Portugal OSM + GLO-30 graph under `./data`)
- `generation-service` — only app process (`POST /v1/generate` with Supabase JWT); not published on the host
- `caddy` — sole public HTTPS edge for `generate.odo.bike`

Copy `.env.example` to `.env` on the host. Place the built mainland Portugal graph (OSM extract + GLO-30 elevation when enabled) in `data/graph-cache` before first start.

## Weekly rebuild / last-good

`scripts/rebuild-graph.sh` downloads the Geofabrik Portugal extract and retains
`data/graph-cache.last-good` when import fails. Wire it from host cron/systemd;
set `GRAPHHOPPER_IMPORT_CMD` to the GraphHopper import invocation for this box
(including GLO-30 elevation flags when rebuilding DEM).
