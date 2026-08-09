# ADR-0005: GraphHopper + generation-service hosting

Loop generation runs on one **Hetzner Cloud EU** VM as a **Docker Compose** stack: **GraphHopper** (mainland-clipped Portugal OSM + Copernicus GLO-30) stays **localhost/private**; the odo **generation service** is the only public HTTPS surface on a dedicated **`generate.odo.bike`** host (Caddy/Traefik or equivalent). Clients (iOS + web) call generate with a **Supabase JWT** — Account required (iOS try-before does not get anonymous generate) — and never call GraphHopper. Start size band ~**8 GB RAM** / ~**80–160 GB** disk; resize if import or concurrent K needs it. OSM (+ DEM when rebuilding elevation) refreshes **monthly** on a cron plus **manual on-demand**, with **brief downtime** on rebuild acceptable for v1. Secrets are **not in git** (on-box or CI-injected env; manager TBD). Deploy is **scripted Compose** to the box (CI-to-VM optional later). Ops floor: Compose healthchecks, docker/journal logs, uptime ping on generation `/health`, JWT verify + rate limit per Account. Chosen over split hosts, app-platform/serverless GraphHopper, and weekly/blue-green refresh for a small Portugal footprint and solo-ops simplicity. Client web/iOS hosting stays in ADR-0004.

## Considered Options

- **Provider:** Hetzner EU VM (accepted) vs DigitalOcean/Lightsail vs Fly/Railway — always-on JVM + graph-cache favored a cheap EU VPS
- **Topology:** Colocate GH + gen on one Compose stack (accepted) vs split hosts or managed K8s from day one
- **Edge / auth:** Public gen API + Supabase JWT (accepted) vs anonymous device quota vs Supabase Edge BFF
- **Extract:** Mainland clip of Geofabrik Portugal (accepted) vs full national extract including islands
- **Data refresh:** Monthly + manual on-demand with brief downtime (accepted) vs weekly or blue/green from day one
- **Secrets:** Not-in-git on-box/CI-injected env (accepted) vs secret SaaS from day one
- **Deploy:** Scripted Compose on the box (accepted) vs CI-to-VM in the build-ready plan
