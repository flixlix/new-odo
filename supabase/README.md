# Supabase sync core

SQL migrations for the Rider sync store (Account/Rider, Preferences, Connections, Routes + private `route-geometry` Storage).

## Apply

Against a linked Supabase project:

```bash
supabase db push
```

Contract tests in `@odo-bike/api` apply `local-harness.sql` plus these migrations to a disposable local Postgres database and exercise RLS through `RiderSyncStore`. The harness stubs `auth.uid()` / `storage.objects` (including a local `content` column) so Storage object RLS can run without the full Supabase stack or S3; production applies the same migration against real Supabase Auth + Storage.

## Sync expectations

Documented in `@odo-bike/api` as `syncContractNotes`: pull-on-focus freshness, last-write-wins on Preferences and Route rows, hybrid geometry (Postgres metadata + Storage object).
