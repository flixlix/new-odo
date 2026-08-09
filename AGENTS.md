# AGENTS

## Cursor Cloud specific instructions

odo is a pnpm + Turborepo monorepo. Standard commands live in `README.md` (`pnpm install/lint/typecheck/test/build`) and per-package `package.json` scripts; use those as the source of truth. Toolchain is Node 22 and pnpm 11.9.0 (pinned via root `packageManager`), both preinstalled in this environment.

### Services (JS/TS)

- `apps/web` (`@odo-bike/web`): Vite + React SPA. Dev server runs on `http://localhost:5173`.
- `apps/generation-service` (`@odo-bike/generation-service`): Node HTTP API on port `8787` (override with `PORT`). Currently only exposes `GET /health`.
- Run both together from the repo root with `pnpm dev` (Turbo persistent tasks). Run one with `pnpm --filter <name> dev`.

### Non-obvious notes

- Turbo `lint`/`typecheck`/`test`/`build` depend on `^build`, so shared packages (`domain`, `api`, `tokens`, `ui`) are built automatically first — no need to build them by hand before those tasks.
- `GET /health` on the generation service returns `{"status":"ok","graphhopper":"down"}` in dev. `graphhopper: "down"` is expected: GraphHopper is an external routing engine that is not part of this repo and is not run locally.
- The product UI is currently an early-stage shell: the `Generate` button on the web page renders and is clickable but has no wired action yet. That is expected, not a bug.
- `apps/ios` is a SwiftUI project excluded from the pnpm workspace (see `pnpm-workspace.yaml`) and the Turbo graph. It needs Xcode/macOS and cannot be built or run in this Linux environment.
- Sync-core SQL lives in `supabase/migrations`; `@odo-bike/api` contract tests exercise RLS against local Postgres (`ODO_SYNC_DATABASE_URL`, default `postgresql://postgres@localhost:5432/odo_sync_test`). No hosted Supabase project or secrets are required for those tests.
- Web Account auth (Apple / Google / email OTP) lives in `apps/web` behind `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` (optional `VITE_AUTH_REDIRECT_TO`). When unset, the Generate auth gate is skipped for local UI work. Auth templates and custom-domain notes are in `supabase/README.md`. GraphHopper routing and Stadia Maps tiles are still not wired.
