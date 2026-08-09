# Generation stack (ADR-0005)

Compose layout for the Hetzner EU VM:

- `graphhopper` — private on the Compose network
- `generation-service` — public app process (JWT on `/v1/generate`)
- `caddy` — HTTPS for `generate.odo.bike`

Copy `.env.example` to `.env` on the host. Weekly OSM refresh and last-good graph retention stay as host cron/systemd jobs outside this file.
