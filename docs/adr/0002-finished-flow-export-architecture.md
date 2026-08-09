# ADR-0002: Finished-flow Export architecture (Garmin-first deep)

## Status

Accepted — 2026-08-09

## Context

Charting assumed Strava-first deep Export, then Garmin. Research ([Research Strava and Garmin route-save APIs](https://github.com/flixlix/new-odo/issues/8)) showed the public Strava API cannot create Routes; `POST /uploads` creates an **Activity**, the wrong object for a planned ride. Garmin **Courses API** matches planned-route semantics but is partner-gated.

## Decision

- **GPX-always** is the Export reliability floor (download/share). Connection never required for GPX.
- Every Export **persists an odo Route first**; cancel/fail does not remove the library item. Entry from Preview and library.
- **First deep integration is Garmin**: Connection + publish Course to Garmin Connect; copy distinguishes Connect vs on-device sync. Prefer update-on-re-export when the API allows; else new Course. Re-export anytime; record minimal `lastExportedAt` / `lastExportKind`.
- **Strava is not deep in v1**: no OAuth Connection; secondary “Import to Strava…” = GPX share + Routebuilder guide. No Activity upload in this plan. Optional future Strava Connection (link+readiness) only.
- **Ship without deep if needed**: v1 can ship GPX + Strava guide before Courses approval; deep lights up when approved. Apply early to the Garmin Connect Developer Program (Courses API).
- Export sheet priority: GPX guaranteed → Garmin Connect/Send when relevant → Strava guide secondary.

## Consequences

- Product copy must not promise “saved as Strava Route” via API.
- Garmin partner lead time is on the critical path for deep Export, not for shipping the GPX floor.
- Standing “Strava first, then Garmin” preference from early charting is superseded.
