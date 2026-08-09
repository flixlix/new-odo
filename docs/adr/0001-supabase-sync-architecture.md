# Supabase for shared sync (iOS + web)

odo syncs Account/Rider, Preferences, Connections, and saved Routes across native iOS and TypeScript web on **Supabase** (Postgres + Storage). Clients use PostgREST **direct + RLS**; loop generation stays a separate service. Saved-library sync is **online-required** with **pull-on-focus** freshness and **last-write-wins** conflicts. Route geometry is **hybrid**: metadata in Postgres, full path in private Supabase Storage. Previews stay local-only. Chosen over Convex and custom API + Neon because v1 does not need durable offline writes, and Postgres/Storage/RLS fit the thin sync store without a second BaaS or bespoke API for CRUD.

## Considered Options

- **Supabase** (accepted)
- **Convex** (+ Clerk/Auth0) — strong TS reactive backend; weaker fit once sync is thin + online-only and auth already pairs with Supabase
- **Custom TS API + Neon** (± PowerSync) — more engineering for the same online sync shape
