# AGENTS

## Cursor Cloud specific instructions

odo is a pnpm + Turborepo monorepo. Standard commands live in `README.md` (`pnpm install/lint/typecheck/test/build`) and per-package `package.json` scripts; use those as the source of truth. Toolchain is Node 22 and pnpm 11.9.0 (pinned via root `packageManager`), both preinstalled in this environment.

### Services (JS/TS)

- `apps/web` (`@odo-bike/web`): Vite + React SPA. Dev server runs on `http://localhost:5173`.
- `apps/generation-service` (`@odo-bike/generation-service`): Node HTTP API on port `8787` (override with `PORT`). Exposes `GET /health` and `POST /v1/generate` (Supabase JWT). Generate prefers live GraphHopper when `GRAPHHOPPER_URL` is set; otherwise non-production dogfood uses the fixture router (`ALLOW_FIXTURE_ROUTER=1` / unset URL). `GRAPHHOPPER_FIXTURE_UP=0` forces fixture dependency-down.
- Run both together from the repo root with `pnpm dev` (Turbo persistent tasks). Run one with `pnpm --filter <name> dev`.

### Non-obvious notes

- Turbo `lint`/`typecheck`/`test`/`build` depend on `^build`, so shared packages (`domain`, `api`, `tokens`, `ui`) are built automatically first — no need to build them by hand before those tasks.
- `GET /health` reports liveness plus `graphhopper` up/down from the active router. Compose keeps GraphHopper private on the generation host (`deploy/generation`); clients never call it.
- Without `SUPABASE_JWT_SECRET` / `SUPABASE_JWKS_URL` / `SUPABASE_URL` in non-production, `Authorization: Bearer dev-local` is accepted for dogfood generates. When web uses real Supabase Auth (`VITE_SUPABASE_*`), set `SUPABASE_URL` (or `SUPABASE_JWKS_URL`) on the generation-service so it can verify access tokens — real JWTs are rejected if only `dev-local` mode is active. Per-Account rate limit defaults to 30 / 60s (`GENERATE_RATE_LIMIT`, `GENERATE_RATE_WINDOW_MS`).
- The product UI runs the authenticated generate ritual (Mood → Generate → MapLibre Preview). Without `VITE_SUPABASE_*`, the auth gate is skipped for local dogfood and generate uses `Bearer dev-local` against the fixture service.
- Web map style defaults to the shared Kinetic JSON at `/map-style/kinetic.json` (OpenFreeMap tiles for dogfood); override with `VITE_MAP_STYLE_URL`. Generate API base defaults to `http://localhost:8787` (`VITE_GENERATE_BASE_URL`).
- `apps/ios` is a SwiftUI project excluded from the pnpm workspace (see `pnpm-workspace.yaml`) and the Turbo graph. It needs Xcode/macOS and cannot be built or run in this Linux environment. Try-before generate/save, Account, migrate-on-signup, and GPX Export live under `apps/ios` (see `apps/ios/README.md`).
- Sync-core SQL lives in `supabase/migrations`; `@odo-bike/api` contract tests exercise RLS against local Postgres (`ODO_SYNC_DATABASE_URL`, default `postgresql://postgres@localhost:5432/odo_sync_test`). No hosted Supabase project or secrets are required for those tests.
- Web Account auth (Apple / Google / email OTP) lives in `apps/web` behind `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` (optional `VITE_AUTH_REDIRECT_TO`). When unset, the Generate auth gate is skipped for local UI work. Auth templates and custom-domain notes are in `supabase/README.md`. Live GraphHopper Portugal graph and Stadia commercial tiles may still be unset locally.
- Product web deploys via dedicated Vercel project `odo-web` (`apps/web/vercel.json`); GHA is checks-only. Host `app.odo.bike`; generation stays on `generate.odo.bike` (not Vercel). iOS TestFlight is manual archive for `com.odo.bike` — see `apps/web/README.md` and `apps/ios/README.md`.
