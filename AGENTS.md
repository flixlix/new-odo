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
- Without `SUPABASE_JWT_SECRET` / `SUPABASE_JWKS_URL` in non-production, `Authorization: Bearer dev-local` is accepted for dogfood generates. Per-Account rate limit defaults to 30 / 60s (`GENERATE_RATE_LIMIT`, `GENERATE_RATE_WINDOW_MS`).
- The product UI is currently an early-stage shell: the `Generate` button on the web page renders and is clickable but has no wired action yet. That is expected, not a bug.
- `apps/ios` is a SwiftUI project excluded from the pnpm workspace (see `pnpm-workspace.yaml`) and the Turbo graph. It needs Xcode/macOS and cannot be built or run in this Linux environment.
- External integrations (Supabase Auth UI, live GraphHopper Portugal graph, Stadia Maps tiles) may be unset locally. Sync-core SQL lives in `supabase/migrations`; `@odo-bike/api` contract tests exercise RLS against local Postgres (`ODO_SYNC_DATABASE_URL`, default `postgresql://postgres@localhost:5432/odo_sync_test`). No hosted Supabase project or secrets are required for those tests.
