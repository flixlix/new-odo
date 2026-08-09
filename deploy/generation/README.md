# Generation stack (ADR-0005)

Compose layout for the Hetzner EU VM:

- `graphhopper` — private on the Compose network (Portugal OSM + GLO-30 graph)
- `generation-service` — only public app process (`POST /v1/generate` with Supabase JWT)
- `caddy` — HTTPS for `generate.odo.bike`

Copy `.env.example` to `.env` on the host.

## Weekly rebuild / last-good

`scripts/rebuild-graph.sh` downloads the Geofabrik Portugal extract and retains
`data/graph-cache.last-good` when import fails. Wire it from host cron/systemd;
set `GRAPHHOPPER_IMPORT_CMD` to the GraphHopper import invocation for this box.
