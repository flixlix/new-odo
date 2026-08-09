# Data platforms for shared sync (iOS + TypeScript web)

Research date: 2026-08-09  
Branch: `research/data-platforms`  
Scope: backends that can sync **Account / Rider**, **Preferences**, **Connections**, and saved **Routes** (with a favorite flag) across native SwiftUI iOS and a TypeScript web app in a Turborepo monorepo. **Previews are local-only** and must not be required to sync. There is no required Home entity.

Product constraints (locked):

- Native SwiftUI iOS + TypeScript web
- Turborepo preferred; share API / contracts / types, not cross-platform UI
- Auth: account enables sync; Apple + Google; local-only try-before-account; auth provider TBD
- Service Region (mainland Portugal) is product/routing scope — not a synced entity in this ticket

Primary sources are cited inline.

---

## Evaluation dimensions

For each platform:

| Dimension | What we need for odo |
| --- | --- |
| Sync model | How clients read/write Preferences, Connections, Routes; realtime vs REST; conflict story |
| iOS client | Official Swift / Apple SDK maturity |
| Auth fit | Apple + Google; anonymous / local-only then upgrade to Account |
| Offline / local Preview | Keep Previews device-local; optionally cache/sync saved Routes offline |
| Cost ballpark | Free tier → early production |
| Turborepo fit | Shared TypeScript contracts / backend package story |

---

## 1. Supabase (Postgres + Auth + Realtime + clients)

**Primary docs:** [Swift client](https://supabase.com/docs/reference/swift/introduction), [supabase-swift](https://github.com/supabase/supabase-swift), [Realtime](https://supabase.com/docs/guides/realtime), [Apple login](https://supabase.com/docs/guides/auth/social-login/auth-apple), [Google login](https://supabase.com/docs/guides/auth/social-login/auth-google), [Anonymous sign-ins](https://supabase.com/docs/guides/auth/auth-anonymous), [Pricing](https://supabase.com/pricing)

### Sync model

- Postgres is the source of truth. Clients use PostgREST (HTTP) for CRUD and optional **Realtime Postgres Changes** over WebSocket for live updates ([Realtime](https://supabase.com/docs/guides/realtime)).
- Authz is typically **RLS** in Postgres (rider-scoped rows for Preferences, Connections, Routes).
- Not a local-first sync engine: offline writes/cache are DIY. Official Swift issue thread points to custom sync or PowerSync rather than built-in offline sync ([supabase-swift#113](https://github.com/supabase/supabase-swift/issues/113)).

### iOS client

- Official **supabase-swift** covers Auth, PostgREST, Realtime, Storage, Functions ([repo](https://github.com/supabase/supabase-swift), [docs](https://supabase.com/docs/reference/swift/introduction)). Platforms include iOS 16+.
- Good fit for native SwiftUI calling the same tables/RPC as the web JS client.

### Auth fit

- Social login includes **Apple** and **Google** ([Apple](https://supabase.com/docs/guides/auth/social-login/auth-apple), [Google](https://supabase.com/docs/guides/auth/social-login/auth-google)).
- **Anonymous sign-ins** with later identity linking (including OAuth via `linkIdentity`) match try-before-account → Account upgrade ([Anonymous](https://supabase.com/docs/guides/auth/auth-anonymous)). Swift: `signInAnonymously()`, `linkIdentity(provider:)`.
- Important product nuance: anonymous users are still server users (`authenticated` role + `is_anonymous` JWT claim). For **strictly local-only** try-before-account (no server rows until Account), keep Previews + local draft state on-device and only call Supabase after sign-in — or use anonymous carefully with RLS that blocks sync tables until permanent.

### Offline / local Preview

- Previews: keep in SwiftData / SQLite / in-memory on device; do not insert into synced `routes` until save/export.
- Saved Routes offline: **not built-in**. Options: (a) online-required sync for v1, (b) custom local DB + queue, (c) add **PowerSync** in front of Postgres (see §5).

### Cost ballpark

From [supabase.com/pricing](https://supabase.com/pricing):

- **Free:** $0; 50k MAU; 500 MB DB; 5 GB egress; Realtime 200 peak connections / 2M messages; projects pause after 1 week inactivity.
- **Pro:** from **$25/org/month** + compute (Micro ~$10 with $10 credits covering one project); 100k MAU then ~$0.00325/MAU; 8 GB disk then $0.125/GB; Realtime 500 connections / 5M messages included.
- Early odo sync payload (Preferences + Connections + route metadata) should stay cheap; large GPX/geometry blobs and heavy Realtime fan-out are the cost levers.

### Turborepo fit

- Strong: `packages/db` (SQL migrations / generated types), `packages/api-types` (shared Zod/OpenAPI or generated types from PostgREST), web uses `@supabase/supabase-js`, iOS uses Swift SDK against the same schema.
- Edge Functions (Deno/TS) can live in a package; routing/generation services stay separate from sync.

### Fit for odo

**Strong default BaaS** when you want Postgres, first-party Apple/Google/anonymous auth, and shared schema across web + iOS — accepting that offline sync of the library is not free.

---

## 2. Convex (reactive TS backend + clients)

**Primary docs:** [Swift client](https://docs.convex.dev/client/swift/overview), [Swift quickstart](https://docs.convex.dev/quickstart/swift), [Auth overview](https://docs.convex.dev/auth/overview), [Convex Auth](https://docs.convex.dev/auth/convex-auth), [Optimistic updates](https://docs.convex.dev/client/react/optimistic-updates), [Pricing](https://www.convex.dev/pricing), [Pricing FAQ](https://www.convex.dev/pricing/faq)

### Sync model

- Backend is TypeScript functions (queries / mutations / actions) against Convex’s document DB. Clients subscribe to queries; results update reactively over a persistent WebSocket ([Swift overview](https://docs.convex.dev/client/swift/overview)).
- Mutations are deterministic and replayed after network failure; optimistic updates are first-class on the React client ([optimistic updates](https://docs.convex.dev/client/react/optimistic-updates)).
- Authorization is code in functions (not Postgres RLS). End-to-end types from TS schema to clients are a core pitch.

### iOS client

- Official **ConvexMobile** Swift package: subscribe to queries, call mutations/actions, Auth0/Clerk wrappers via `ConvexClientWithAuth` ([docs](https://docs.convex.dev/client/swift/overview), [GitHub](https://github.com/get-convex/convex-swift)).
- Built on Convex’s Rust protocol client; maintains/reconnects WebSocket.
- Less “local SQLite mirror” than Firebase/PowerSync; more “live subscription + optimistic UI”.

### Auth fit

- JWT / OpenID Connect: Clerk, Auth0, WorkOS, custom OIDC ([auth overview](https://docs.convex.dev/auth/overview)).
- **Convex Auth** (beta) supports OAuth including Apple/Google for React / React Native ([Convex Auth](https://docs.convex.dev/auth/convex-auth)); native Swift path is documented primarily via **Auth0** or **Clerk** packages ([Swift auth](https://docs.convex.dev/client/swift/overview)).
- Try-before-account: no first-party “anonymous user” product identical to Firebase/Supabase; typical pattern is local-only until OIDC sign-in, or a custom guest user model in Convex. Plan auth grilling with Clerk/Auth0 Apple+Google on both web and iOS.

### Offline / local Preview

- Previews: stay local; never call mutations for Preview entities.
- Offline library edits: Convex is **online-reactive** with reconnect + mutation replay and optimistic updates — **not** a durable offline-first SQLite sync layer. Long offline with local writes needs a custom local store or an external local-first tool (Convex has discussed Replicache-style integrations in engineering posts; treat as non-core).

### Cost ballpark

From [convex.dev/pricing](https://www.convex.dev/pricing):

- **Free / Starter:** $0; generous included resources for prototypes; Free can error if limits exceeded for extended periods ([FAQ](https://www.convex.dev/pricing/faq)).
- **Professional:** **$25 per developer/month** + higher included quotas; metered overages e.g. function calls ~$2/M after included, DB storage ~$0.20/GB after 50 GB on Pro (see resource table on pricing page).
- Early team cost is often seat-driven ($25 × developers) more than MAU.

### Turborepo fit

- Excellent for TS web: `packages/backend` (or `convex/`) as the shared backend; generated API types consumed by web.
- iOS consumes the same function names/args via Swift client (Decodable models), not shared Swift UI.
- Convex CLI + preview deployments align with monorepo CI.

### Fit for odo

**Strong if the team wants TypeScript as the sync brain** and realtime subscriptions on both clients, and is OK pairing a separate auth vendor for Apple/Google on native iOS. Weaker if durable offline writes for Routes are a v1 must.

---

## 3. Firebase (Auth + Cloud Firestore)

**Primary docs:** [Firestore offline](https://firebase.google.com/docs/firestore/manage-data/enable-offline), [Apple Sign-In](https://firebase.google.com/docs/auth/ios/apple), [Anonymous auth (Apple)](https://firebase.google.com/docs/auth/ios/anonymous-auth), [Firebase pricing](https://firebase.google.com/pricing/), [Firestore pricing](https://cloud.google.com/firestore/pricing)

### Sync model

- Firestore documents/collections with realtime listeners; Security Rules for rider isolation.
- **Offline persistence on by default for Apple platforms**; queued writes sync on reconnect; last-write-wins on conflicts ([offline docs](https://firebase.google.com/docs/firestore/manage-data/enable-offline)).
- Web persistence is opt-in (`persistentLocalCache`).

### iOS client

- Mature official Firebase Apple SDK (Swift Package Manager). First-class SwiftUI + Auth + Firestore.
- Strongest out-of-box mobile offline story among the big BaaS options.

### Auth fit

- Documented **Sign in with Apple** and Google; **anonymous auth** with `link(with:)` to upgrade to permanent credentials ([anonymous](https://firebase.google.com/docs/auth/ios/anonymous-auth), [Apple](https://firebase.google.com/docs/auth/ios/apple)).
- Closest match to “try then create Account” *if* you accept server anonymous users (or keep Previews fully local and only use anonymous when you want cloud draft sync).

### Offline / local Preview

- Previews: still best as non-Firestore local state so they never sync/leak across devices.
- Saved Routes / Preferences: Firestore offline cache can cover short offline rides; not a full SQL local model. Listener reconnects after 30+ minutes offline can re-bill as fresh reads ([Firestore pricing notes](https://cloud.google.com/firestore/pricing)).

### Cost ballpark

From [Firebase pricing](https://firebase.google.com/pricing/) / [Firestore pricing](https://cloud.google.com/firestore/pricing):

- Spark / free daily quotas (approx.): 50k reads, 20k writes, 20k deletes, 1 GiB storage, 10 GiB egress/month.
- Blaze: Auth ~50k MAU free then Identity Platform pricing; Firestore beyond free ~$0.06/100k reads, $0.18/100k writes (region-dependent; confirm current regional table).
- Cost risk: chatty listeners + large route documents + multi-device sync read amplification.

### Turborepo fit

- Web: Firebase JS SDK. Shared TypeScript types are hand-maintained or via converters; no single SQL schema as source of truth.
- Cloud Functions for TypeScript can live in the monorepo, but iOS still talks Firestore SDK directly — contract sharing is weaker than OpenAPI/Postgres/Convex functions.

### Fit for odo

**Strong mobile offline + auth**, weaker “Postgres + shared TS contracts” story and weaker SQL/analytics path. Worth grilling if offline sync of the Route library is a hard v1 requirement and the team accepts document modeling.

---

## 4. Custom Node/TypeScript API + Postgres (Neon or similar)

**Primary docs:** [Neon docs](https://neon.tech/docs/introduction), [Neon pricing](https://neon.tech/pricing), [Neon Auth](https://neon.com/docs/auth/overview), [Neon Data API](https://neon.com/docs/data-api/overview)

### Sync model

- You own the API (e.g. Hono/Fastify/tRPC/OpenAPI on Node) + Postgres schema for Rider, Preferences, Connections, Routes.
- Sync patterns: REST/JSON or tRPC; optional SSE/WebSocket for push; or Postgres CDC → sync engine (PowerSync/Electric).
- Full control over conflict rules, soft deletes, favorite flags, Connection secrets storage.

### iOS client

- No vendor sync SDK — use URLSession / OpenAPI-generated Swift client against shared OpenAPI or protobuf contracts from the monorepo.
- Mature and flexible; more client glue than Supabase/Firebase/Convex.

### Auth fit

- Compose with Clerk, Auth0, Supabase Auth, Firebase Auth, Better Auth, or Neon’s **Managed Better Auth** ([Neon Auth](https://neon.com/docs/auth/overview)) for Apple/Google.
- Local-only try-before-account is natural: no row until Account creation; optional “merge local → cloud” endpoint on first sign-in.

### Offline / local Preview

- Previews: local by design.
- Offline synced library: you implement (SQLite + outbox) or attach PowerSync/Electric to Postgres.

### Cost ballpark

Neon ([pricing](https://neon.tech/pricing)):

- **Free:** 100 CU-hours/project, 0.5 GB storage, 5 GB egress, Auth up to 60k MAU.
- **Launch/Scale:** pay-as-you-go compute (~$0.106–$0.222/CU-hour), storage ~$0.35/GB-month, scale-to-zero when idle.

Plus API hosting (Vercel/Fly/Railway/Cloud Run): often **$0–$20/mo** early, then traffic-driven.

Total early production often **~$0–$40/mo** before a sync add-on; more eng time than BaaS.

### Turborepo fit

- **Best conceptual fit** for “share contracts, not UI”: `packages/api`, `packages/db` (Drizzle/Prisma), `packages/contracts` (Zod → OpenAPI → Swift generate), `apps/web`, `apps/ios`.
- Neon branching pairs well with PR previews.

### Fit for odo

**Strong long-term control**, especially if Connection OAuth tokens, Export webhooks, and routing services already imply a custom API. Higher build cost for realtime/offline unless you add a sync layer.

---

## 5. PowerSync + Postgres (Supabase or Neon) — offline sync add-on

**Primary docs:** [PowerSync overview](https://docs.powersync.com/intro/powersync-overview), [Swift SDK](https://docs.powersync.com/client-sdk-references/swift), [Pricing](https://www.powersync.com/pricing)

### Sync model

- Sync engine: replicates from Postgres (also MongoDB/MySQL/SQL Server) into **on-device SQLite**; clients read/write locally; uploads go through your backend connector ([overview](https://docs.powersync.com/intro/powersync-overview)).
- Partial sync via Sync Streams/Rules (per-rider buckets for Preferences/Routes/Connections).
- Complements Supabase/Neon/custom API rather than replacing Auth.

### iOS client

- Official Swift SDK with local SQLite, watch queries, upload queue ([Swift SDK](https://docs.powersync.com/client-sdk-references/swift)); demo connectors include Supabase.

### Auth fit

- Uses your existing auth to mint PowerSync JWTs (`fetchCredentials`). Apple/Google remain with Supabase/Clerk/etc.

### Offline / local Preview

- Excellent for **offline synced** Rider data.
- Previews: keep outside PowerSync schema (local-only tables / SwiftData) so they never enter sync buckets.

### Cost ballpark

From [powersync.com/pricing](https://www.powersync.com/pricing):

- **Free:** 2 GB data synced/month, 500 MB hosted, 50 peak connections; deactivate after inactivity.
- **Pro:** from **$49/month**; 30 GB synced + 10 GB hosted + 1,000 connections included; then ~$1/GB synced, ~$1/GB hosted, ~$30/1k connections.

### Turborepo fit

- Backend packages define Postgres schema + sync rules; web JS SDK + iOS Swift SDK share the same bucket design; still share Zod/SQL types in-repo.

### Fit for odo

**Strong accelerator** if/when offline Route library matters. Probably not the first purchase if v1 sync is online-only and Previews stay local.

---

## 6. Other options (shorter)

### AWS Amplify Gen 2 (AppSync + Cognito)

- Amplify Gen 2 Data is GraphQL/AppSync **without DataStore**; Amplify docs/FAQ and Swift issues state DataStore is Gen 1 and not on the Gen 2 roadmap ([Amplify Swift FAQ discussion](https://github.com/aws-amplify/amplify-swift/issues/3764), [issue #3974](https://github.com/aws-amplify/amplify-swift/issues/3974)).
- Pricing stacks Cognito + AppSync + DynamoDB ([Amplify pricing](https://aws.amazon.com/amplify/pricing/), [AppSync pricing](https://aws.amazon.com/appsync/pricing/)).
- **Weak fit for odo v1** given offline gap on Gen 2 and heavier AWS surface for a small sync domain.

### ElectricSQL (Postgres → local shapes)

- Postgres-centric sync competing with PowerSync; evaluate later if choosing custom Postgres and wanting open-source sync. Not deep-dived here; grill only if shortlist includes custom Postgres + offline.

---

## Comparison matrix (sync domain only)

| Platform | Sync model | iOS story | Auth (Apple/Google + try-before) | Local Preview | Offline saved Routes | Turborepo / shared TS | Early cost vibe |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Supabase** | REST + optional Realtime on Postgres | Official Swift SDK | Built-in Apple/Google + anonymous→link | Keep local | DIY or +PowerSync | Schema + generated types | Free → ~$25+/mo |
| **Convex** | Reactive queries/mutations | Official Swift SDK | OIDC (Clerk/Auth0) or Convex Auth (beta); guest DIY | Keep local | Optimistic/reconnect ≠ full offline DB | Backend is TS package | Free → ~$25/dev/mo |
| **Firebase** | Firestore listeners + cache | Mature Apple SDK | Apple/Google + anonymous→link | Keep local | Built-in mobile persistence | Weaker shared schema | Free quotas → usage |
| **Custom API + Neon** | Your REST/RPC (+ optional CDC sync) | Generated OpenAPI client | Bring-your-own auth | Natural | DIY or +PowerSync | Best contract packages | Neon free + host |
| **PowerSync (+ PG)** | SQLite sync engine | Official Swift SDK | Uses upstream auth | Keep out of buckets | First-class | Rules + clients in repo | +$0–$49+/mo |

---

## Implications for odo’s sync entities

| Entity | Sync? | Platform note |
| --- | --- | --- |
| Account / Rider | Yes | Auth user ↔ Rider row/doc (1:1 in v1) |
| Preferences | Yes | Small document/row; good for any platform |
| Connections | Yes | Store provider ids + secret refs carefully (server-only fields / vault); never to Preview storage |
| Routes (+ favorite) | Yes after save/export | Prefer metadata + geometry strategy that won’t explode Firestore reads or Realtime payloads |
| Preview | **No** | Device-local only on all shortlisted stacks |
| Home / history | Out of scope | No required Home; history not a sync core entity |

---

## Shortlist for grilling (2–3)

### 1. Supabase (default BaaS shortlist)

Grill: RLS model for Rider-scoped Preferences/Connections/Routes; anonymous vs pure local try-before-account; Apple/Google on Swift + web; whether v1 can be online-sync-only; when/whether to add PowerSync.

### 2. Convex (+ Clerk or Auth0)

Grill: Swift + web auth parity for Apple/Google; modeling Connections secrets in Convex; offline expectations for Route library; Professional seat cost vs usage; keeping Previews strictly client-local.

### 3. Custom TS API + Neon (+ PowerSync only if offline is required)

Grill: OpenAPI contract package → Swift generate; Auth vendor choice; merge-local-on-signup flow; ops burden vs Supabase; PowerSync Pro economics if offline sync is in scope.

**Defer for now:** Firebase (unless offline-first library becomes a hard gate and document DB is acceptable); Amplify Gen 2 (DataStore gap); bare PowerSync without a chosen Postgres/auth home.

---

## Sources index

- Supabase: https://supabase.com/docs/reference/swift/introduction · https://supabase.com/docs/guides/realtime · https://supabase.com/docs/guides/auth/social-login/auth-apple · https://supabase.com/docs/guides/auth/social-login/auth-google · https://supabase.com/docs/guides/auth/auth-anonymous · https://supabase.com/pricing · https://github.com/supabase/supabase-swift · https://github.com/supabase/supabase-swift/issues/113
- Convex: https://docs.convex.dev/client/swift/overview · https://docs.convex.dev/quickstart/swift · https://docs.convex.dev/auth/overview · https://docs.convex.dev/auth/convex-auth · https://docs.convex.dev/client/react/optimistic-updates · https://www.convex.dev/pricing · https://www.convex.dev/pricing/faq
- Firebase: https://firebase.google.com/docs/firestore/manage-data/enable-offline · https://firebase.google.com/docs/auth/ios/apple · https://firebase.google.com/docs/auth/ios/anonymous-auth · https://firebase.google.com/pricing/ · https://cloud.google.com/firestore/pricing
- Neon: https://neon.tech/docs/introduction · https://neon.tech/pricing · https://neon.com/docs/auth/overview · https://neon.com/docs/data-api/overview
- PowerSync: https://docs.powersync.com/intro/powersync-overview · https://docs.powersync.com/client-sdk-references/swift · https://www.powersync.com/pricing
- Amplify (context): https://aws.amazon.com/amplify/pricing/ · https://aws.amazon.com/appsync/pricing/ · https://github.com/aws-amplify/amplify-swift/issues/3764
