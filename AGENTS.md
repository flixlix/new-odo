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
- When recording GUI demos in the cloud desktop, an OS idle screensaver (black screen with a rotating cube logo) kicks in after a few idle seconds. It is unrelated to the app — do not mistake it for a `Generate` button action. Prefer screenshots or keep the mouse moving to avoid it appearing in recordings.
- `apps/ios` is a SwiftUI project excluded from the pnpm workspace (see `pnpm-workspace.yaml`) and the Turbo graph. It needs Xcode/macOS and cannot be built or run in this Linux environment.
- External integrations (Supabase auth/sync, GraphHopper routing, Stadia Maps tiles) are chosen in ADRs but not yet wired in code, so no `.env` or secrets are required for current local dev/testing.
- Reading GitHub issues: the default `gh` token (a `ghs_` Cursor App installation token) is not scoped for Issues and returns `403 Resource not accessible by integration`. A full-access PAT is available as the `GH_AUTH_TOKEN` secret, but `gh` does not auto-read that name (it only auto-reads `GH_TOKEN`/`GITHUB_TOKEN`). To read issues, prefix commands: `GH_TOKEN="$GH_AUTH_TOKEN" gh issue view <n>` (or `gh api repos/<owner>/<repo>/issues/<n>`). PRs and repo contents work with the default token.
