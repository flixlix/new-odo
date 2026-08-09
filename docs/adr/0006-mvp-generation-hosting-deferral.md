# ADR-0006: MVP defers always-on Hetzner generation hosting

For MVP dogfood we **do not** stand up the ADR-0005 Hetzner Cloud EU Compose host (`generate.odo.bike` + always-on GraphHopper). That box is roughly **€50+/month** at a RAM/disk size that fits Portugal GH comfortably, which is not justified while the product still ships **fixture** generate and client ritual work. **Until always-on public generate is needed:** keep `@odo-bike/generation-service` on the fixture router (local `pnpm dev` / cheap Node host); for real mainland-Portugal routing spikes, run **private GraphHopper on a developer machine** via `deploy/local-graphhopper` (optional Tailscale to phones). ADR-0005 remains the **production target** when budget and Mood-quality dogfood require an always-on EU JVM — revisit then (prefer a smaller shared CX before high-perf CPX). Rejected for MVP cost control: GraphHopper Directions API free tier as the Mood engine (no flexible `custom_model`), ORS public as sole stack, and paying for the Hetzner host early.

## Considered Options

- **Defer always-on Hetzner (accepted)** vs buy ADR-0005 now — cost without matching MVP need
- **Local private GH + fixture gen (accepted for dogfood)** vs GH SaaS free / ORS public — SaaS free lacks flexible custom models; ORS is a weak Quiet/Scenic bike fit
- **Tailscale to laptop GH (optional)** vs public `generate.odo.bike` now — avoids DNS/Caddy/VM until we need multi-rider always-on
