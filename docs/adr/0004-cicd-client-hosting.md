# ADR-0004: CI/CD and client hosting (web + iOS)

Product web (`apps/web`, Vite SPA) ships on **Vercel** in a **dedicated** project **`odo-web`** (not shared with future marketing). **Vercel Git** deploys: **`main` → Production**, PRs → Previews; **GitHub Actions** only gates PRs (Turbo affected lint/typecheck/test + web build when touched) and does not deploy. Production hostname is **`app.odo.bike`**; apex **`odo.bike`** (± `www`) is reserved for the later Next.js marketing app. Dogfood may use `*.vercel.app` until DNS is attached. Prod and preview each get their own Vercel env vars (Supabase + generation-service URL); whether preview shares the prod Supabase project is deferred until dogfood. Turborepo panel wiring lives in `apps/web/vercel.json` + `apps/web/README.md` (root `apps/web`, filtered pnpm install, turbo build/ignore, SPA rewrites). iOS uses **App Store Connect + TestFlight** with **manual** archive/upload (no CI→TestFlight in this plan); bundle ID **`com.odo.bike`**. Generation-service / GraphHopper hosting is out of scope here.

## Considered Options

- **Web host:** Vercel (accepted) vs Cloudflare Pages / Netlify — Vercel matches existing workflow and future marketing Next.js
- **Web envs:** prod + PR previews only (accepted) vs named staging
- **Deploy ownership:** Vercel deploys + Actions checks (accepted) vs Actions→Vercel deploy
- **iOS delivery:** TestFlight-first, manual upload (accepted) vs automated Fastlane/Xcode Cloud in the plan
- **Hostname:** `app.odo.bike` product / apex for marketing (accepted) vs product on apex until marketing launches
