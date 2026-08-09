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
| `packages/domain` | `@odo/domain` entities/types |
| `packages/api` | `@odo/api` request/response contracts |
| `packages/tokens` | `@odo/tokens` Kinetic foundations |
| `packages/ui` | `@odo/ui` web Kinetic foundations (Base UI) |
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
```

GitHub Actions runs Turbo affected lint/typecheck/test on PRs (and web build when touched). Actions does not deploy — Vercel owns web deploys (ADR-0004).
