# odo

Bike route product monorepo — native iOS + TypeScript web, shared domain/API/tokens.

## Workspace

| Path | Role |
| --- | --- |
| `apps/web` | Product SPA (Vite + TanStack Router) |
| `apps/generation-service` | Public Loop generation HTTP service |
| `apps/ios` | SwiftUI shell (outside JS Turbo graph) |
| `apps/marketing` | Reserved placeholder (not on critical path) |
| `apps/docs` | Reserved placeholder (not on critical path) |
| `packages/domain` | `@odo-bike/domain` entities/types |
| `packages/api` | `@odo-bike/api` request/response + sync contracts |
| `supabase/` | Sync-core SQL migrations (RLS + Storage) + Auth config/templates |
| `packages/tokens` | `@odo-bike/tokens` Kinetic foundations |
| `packages/ui` | `@odo-bike/ui` web Kinetic foundations (Base UI) |
| `packages/typescript-config` | Shared TS configs |
| `packages/eslint-config` | Shared ESLint configs |

`prototypes/` stays throwaway outside the app graph.

## Commands

```bash
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm changeset          # record a version bump for changed packages
pnpm version-packages   # apply pending changesets → package.json + CHANGELOG
pnpm release            # publish (CI only for stable releases)
```

Shared packages (`@odo-bike/domain`, `@odo-bike/api`, `@odo-bike/tokens`, `@odo-bike/ui`) are versioned with [Changesets](https://github.com/changesets/changesets) and published from `main`. Apps and shared configs are ignored. See `.cursor/rules/changesets.mdc` for when to add a changeset and which bump to pick.

### Releases

1. Merge a PR that includes a `.changeset/*` file.
2. The **Release** workflow opens or updates a **Version Packages** PR.
3. Merge that PR to publish a **stable** npm release and create GitHub Releases.

Setup once:

- Install [changeset-bot](https://github.com/apps/changeset-bot) on this repo (complements the **Changesets PR** workflow comment).
- Repo **Settings → Actions → General**: enable *Allow GitHub Actions to create and approve pull requests* (already enabled if Actions can open the Version Packages PR).
- GitHub Environment `release` gates the publish job (add required reviewers if you want a human approve step).
- Add repo secret `NPM_TOKEN` with publish rights for `@odo-bike/*` (and/or configure [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers) for this workflow).

GitHub Actions also runs Turbo affected lint/typecheck/test on PRs (and web build when touched). CI does not deploy the web app — Vercel owns web deploys (ADR-0004).

### Client hosting

- **Product web:** dedicated Vercel project `odo-web` (`apps/web`, `main` → Production, PRs → Previews). Hostname `app.odo.bike` (dogfood `*.vercel.app` until DNS). Panel wiring + env keys: `apps/web/README.md` and `apps/web/vercel.json`.
- **Marketing (later):** separate Vercel project on apex `odo.bike` — see `apps/marketing/README.md`.
- **iOS:** bundle ID `com.odo.bike`; manual Archive → TestFlight (no CI upload) — see `apps/ios/README.md`.
- **Generation / GraphHopper:** not on Vercel — `deploy/generation` on `generate.odo.bike` (ADR-0005).

### Web auth (optional locally)

Copy `apps/web/.env.example` to `apps/web/.env` and set `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` to exercise the Account gate. On Vercel, set those plus `VITE_GENERATE_BASE_URL` for Production and Preview. See `supabase/README.md` for OTP email templates, provider stubs, and the custom auth domain plan.

Built-in Supabase email is capped at 2 emails/hour. To unblock dogfood (Google Sign-In or Resend custom SMTP):

```bash
./scripts/supabase-auth-dogfood-wizard.sh
```

### Generation hosting (MVP)

Always-on Hetzner (`generate.odo.bike`) is **deferred** for MVP cost (ADR-0006). Use the fixture generation-service locally; for real Portugal routing spikes run private GraphHopper on your machine:

```bash
cd deploy/local-graphhopper
./fetch-osm.sh
docker compose up
```

See `deploy/local-graphhopper/README.md`. Production target remains ADR-0005 when budget justifies it.
