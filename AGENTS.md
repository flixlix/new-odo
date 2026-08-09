# AGENTS

## Cursor Cloud specific instructions

odo is a pnpm + Turborepo monorepo. Standard commands live in `README.md` (`pnpm install/lint/typecheck/test/build`) and per-package `package.json` scripts; use those as the source of truth. Toolchain is Node 22 and pnpm 11.9.0 (pinned via root `packageManager`), both preinstalled in this environment.

### Services (JS/TS)

- `apps/web` (`@odo-bike/web`): Vite + React SPA. Dev server runs on `http://localhost:5173`.
- `apps/generation-service` (`@odo-bike/generation-service`): Node HTTP API on port `8787` (override with `PORT`). Exposes `GET /health` and `POST /v1/generate`.
- Run both together from the repo root with `pnpm dev` (Turbo persistent tasks). Run one with `pnpm --filter <name> dev`.

### Non-obvious notes

- Turbo `lint`/`typecheck`/`test`/`build` depend on `^build`, so shared packages (`domain`, `api`, `tokens`, `ui`) are built automatically first — no need to build them by hand before those tasks.
- Without `GRAPHHOPPER_URL`, non-production generation-service uses an in-process fake router so local generate works (`ALLOW_FAKE_ROUTER=1` forces it). Production without GraphHopper reports dependency down (no fake Preview). `/health` reflects the active router.
- Without `SUPABASE_JWT_SECRET` / `SUPABASE_JWKS_URL` and outside `NODE_ENV=production`, generate accepts `Authorization: Bearer dev-local` for dogfood. Production must configure real Supabase JWT verification.
- Web auth/sync needs `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`. Without them, the SPA still allows local Start → Mood → Generate against the fake router and keeps Routes in `localStorage` (not a substitute for Account sync).
- Map dogfood defaults to OpenFreeMap (`VITE_MAP_STYLE_URL`). Commercial ship uses Stadia Starter+ per ADR-0003.
- Supabase schema/RLS lives in `supabase/migrations/`. Apply with the Supabase CLI against a project; contract mappers live in `@odo-bike/api`.
- Compose skeleton for Hetzner hosting is under `deploy/generation/` (ADR-0005).
- `apps/ios` is a SwiftUI project excluded from the pnpm workspace (see `pnpm-workspace.yaml`) and the Turbo graph. It needs Xcode/macOS and cannot be built or run in this Linux environment.
