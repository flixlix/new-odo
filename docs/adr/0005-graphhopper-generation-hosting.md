---
status: accepted
note: MVP timing deferred by ADR-0006 — production target unchanged
---

# ADR-0005: GraphHopper + generation-service hosting

Loop generation runs on a **Hetzner Cloud EU VM** as one **Docker Compose** stack: **GraphHopper** (mainland Portugal OSM + Copernicus GLO-30) stays **private/localhost**; a **TypeScript** odo **generation service** (Turborepo) is the only public process — HTTPS on **`generate.odo.bike`** (Caddy) with **Supabase JWT** on every generate. Clients (iOS + web) never call GraphHopper; online-required generate **hard-fails** with retry UI (no offline fake Preview, no generate queue). OSM (+ DEM when rebuilding elevation) refreshes **weekly** via **cron/systemd on the box**, keeping the **last-good graph** if rebuild fails. Secrets live in a Compose **`env_file`** on the host. Ops bar: structured logs, generation-service `/health` (including GH dependency), disk alert for rebuilds; **per-Account rate limit** (exact numbers later). Chosen over app-platform/serverless hosts and split GH/gen boxes for a small Portugal footprint and boring always-on JVM ops; client hosting stays on Vercel/TestFlight (ADR-0004).

**MVP:** do not provision this host yet — see ADR-0006 (local GraphHopper dogfood + fixture generation-service).

## Considered Options

- **Provider:** Hetzner EU VM (accepted) vs Fly/Railway vs AWS/GCP — always-on JVM + cheap Portugal graph favored a simple EU VPS
- **Topology:** Colocate GH + gen on one Compose stack (accepted) vs split hosts from day one
- **Edge:** Public gen API + Supabase JWT (accepted) vs Supabase Edge BFF proxy vs Tailscale-only dogfood
- **Data refresh:** Weekly on-box cron, last-good on failure (accepted) vs daily vs manual-only
- **Secrets:** Host `env_file` (accepted) vs secret SaaS from day one
- **Failure:** Hard fail + retry (accepted) vs last-Preview soft degrade vs async queue
