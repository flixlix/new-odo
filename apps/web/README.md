# Product web (`@odo-bike/web`)

Vite SPA for the odo product surface. Hosted on a **dedicated** Vercel project (`odo-web`), not shared with future marketing (ADR-0004).

## Local

```bash
pnpm --filter @odo-bike/web dev
```

Copy `.env.example` → `.env` for Account auth + generate URL. Without `VITE_SUPABASE_*`, the auth gate is skipped for dogfood.

## Vercel (product only)

Dashboard project: **`odo-web`** (Git-connected to this repo).

| Setting | Value |
| --- | --- |
| Root Directory | `apps/web` |
| Framework | Vite (see `vercel.json`) |
| Install | `pnpm install --filter @odo-bike/web...` |
| Build | `pnpm turbo run build --filter=@odo-bike/web` |
| Output | `dist` |
| Ignored Build Step | `npx turbo-ignore @odo-bike/web` |
| Production branch | `main` → Production |
| Pull requests | Preview deployments |

Production hostname: **`app.odo.bike`** (dogfood `*.vercel.app` until DNS). Apex `odo.bike` / `www` stays reserved for marketing’s separate Vercel project.

### Environment variables

Set for **Production** and **Preview** (values may differ; sharing prod Supabase with preview is deferred):

| Key | Role |
| --- | --- |
| `VITE_SUPABASE_URL` | Account auth + sync |
| `VITE_SUPABASE_ANON_KEY` | Account auth + sync |
| `VITE_GENERATE_BASE_URL` | Generation service (`https://generate.odo.bike` in prod/preview) |
| `VITE_AUTH_REDIRECT_TO` | Optional; Production often `https://app.odo.bike`; Preview may omit |
| `VITE_MAP_STYLE_URL` | Optional Kinetic/style override |

GitHub Actions only gates PRs (lint/typecheck/test/web build). It does **not** deploy this app — Vercel Git owns deploys.

Generation-service / GraphHopper stay on the Hetzner Compose stack (`deploy/generation`, ADR-0005), not on Vercel.
