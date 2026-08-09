# Supabase sync core + Auth

SQL migrations for the Rider sync store (Account/Rider, Preferences, Connections, Routes + private `route-geometry` Storage), plus Auth wiring for the product web SPA.

## Apply

Against a linked Supabase project:

```bash
supabase db push
```

Hosted projects that already applied the sync-core migration also need later files in `migrations/` (e.g. `riders` UPDATE policy for PostgREST upsert). Re-run `supabase db push` after pulling.

Contract tests in `@odo-bike/api` apply `local-harness.sql` plus these migrations to a disposable local Postgres database and exercise RLS through `RiderSyncStore`. The harness stubs `auth.uid()` / `storage.objects` (including a local `content` column) so Storage object RLS can run without the full Supabase stack or S3; production applies the same migration against real Supabase Auth + Storage.

## Sync expectations

Documented in `@odo-bike/api` as `syncContractNotes`: pull-on-focus freshness, last-write-wins on Preferences and Route rows, hybrid geometry (Postgres metadata + Storage object).

## Auth (web Account)

v1 Account paths: **Apple**, **Google**, and **email OTP** (OTP is the primary passwordless path — templates expose `{{ .Token }}`, not magic-link-first copy).

### Local / project config

`config.toml` sets:

- `site_url` / redirect allow-list for the Vite SPA (`localhost:5173`) and `https://app.odo.bike`
- `enable_anonymous_sign_ins = false` (no anonymous cloud sync)
- `enable_manual_linking = false` (explicit link/unlink is post-v1)
- Email OTP length/expiry
- odo-branded email templates under `templates/`
- Apple + Google provider stubs (enable + secrets in the dashboard / env when dogfooding)

Web SPA env (see `apps/web/.env.example`):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_AUTH_REDIRECT_TO` (optional; defaults to the current origin)

When those are unset, the shell skips the auth gate so local UI work does not need a hosted project. When set, signed-out visitors cannot start Generate.

### Custom auth domain

Plan: serve Auth redirects from an odo host (target `auth.odo.bike`) so OAuth does not flash `*.supabase.co`. Dogfood may keep the interim Supabase host until DNS + custom domain are cut over in the Supabase dashboard (Authentication → URL configuration / custom domain). Keep `additional_redirect_urls` updated for preview and production SPA origins.

### Email branding

Local templates live in `supabase/templates/` and are referenced from `config.toml`. For hosted projects, paste the same HTML into Authentication → Email Templates (Magic Link / OTP and Confirm signup) so riders see **odo**, not stock Supabase copy. Prefer showing the OTP code; keep any confirmation link secondary.

### No silent provider merge

Product lock for v1: **one credential path per Account** — do not call `linkIdentity` / silent merge UX. Manual linking stays off in `config.toml`. Note: Supabase Auth may still auto-link identities that share the same verified email; treat that as a platform constraint to monitor (especially Apple Hide My Email vs Google). Explicit link/unlink UI is post-v1; until then, riders should stick to one sign-in path per Account.
