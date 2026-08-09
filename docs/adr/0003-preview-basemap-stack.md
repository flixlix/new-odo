# ADR-0003: Preview basemap stack (MapLibre + Stadia)

Preview on native iOS and TypeScript web uses a **MapLibre dual-stack** (MapLibre Native + MapLibre GL JS) with one shared Kinetic-tuned style JSON. **Stadia Maps (Starter+)** is the commercial vector tile host. Dogfood may use OpenFreeMap or Stadia free; **Starter is a gate before App Store / public commercial web**. Web Preview keeps a **long-lived** map instance across regenerate. Attribution is **on-map corner + About**. Chosen over Protomaps self-host (ops), Mapbox (metering/lock-in), and Apple MapKit (weak Kinetic fit). v1 stays online-required — no offline tile packs; Protomaps deferred unless cost or offline reopens.

## Considered Options

- **MapLibre + Stadia** (accepted) — shared style, commercial clarity, SaaS ops
- **MapLibre + Protomaps Portugal extract** — strong Service Region cost control; more CDN/PMTiles ownership than needed while online-only
- **Mapbox Studio dual-stack** — polished; MAU/map-load metering and harder tile-host exit
- **Apple MapKit + MapKit JS** — fastest/cheapest; fails Kinetic brand test for Preview
