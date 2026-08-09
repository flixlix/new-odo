# Auth options for odo (SwiftUI iOS + TypeScript web)

**Status:** research summary for later grilling — not a lock  
**Branch:** `research/auth-options`  
**Date:** 2026-08-09  
**Scope:** Account-required sync; local-only try-before-account OK; Apple + Google (and/or magic link); same Account across native iOS and web.

## Product constraints (locked)

| Constraint | Implication for auth |
| --- | --- |
| Account required for sync; no anonymous cloud sync | Do not use cloud anonymous / guest cloud identities for synced Rider data |
| Local-only try-before-account OK | Persist Previews/Preferences/local Routes on-device until signup; upload/migrate after Account exists |
| Providers: Apple + Google, and/or magic link | Need one identity plane that can federate Apple + Google and optionally passwordless email |
| Clients: true native Swift/SwiftUI + TypeScript web | Prefer providers with official iOS + JS/TS SDKs (or clear OIDC + native Apple/Google SDKs) |
| Turborepo; share contracts not UI | Auth user id / JWT claims / session shape belong in shared contracts; UI stays per-platform |
| Data platform TBD (Supabase, Convex, custom API+Postgres) | Auth choice should either bundle with data or emit verifiable JWTs for the chosen backend |

---

## 1. Option catalog

### 1.1 Supabase Auth

**What it is:** Built-in auth for Supabase projects; JWTs; users stored in Postgres `auth` schema; integrates with RLS.

**Primary sources**

- Auth overview (password, magic link/OTP, social, SSO; JWT + RLS): <https://supabase.com/docs/guides/auth>
- Apple social login: <https://supabase.com/docs/guides/auth/social-login/auth-apple>
- Google social login: <https://supabase.com/docs/guides/auth/social-login/auth-google>
- Passwordless email (magic link + OTP), including Swift examples: <https://supabase.com/docs/guides/auth/auth-email-passwordless>
- Swift client library: <https://supabase.com/docs/reference/swift/introduction>
- Third-party JWT trust (Clerk, Auth0, Firebase, Cognito, WorkOS): <https://supabase.com/docs/guides/auth/third-party/overview>
- Pricing (MAU tiers for Auth): <https://supabase.com/pricing>

**Fit signals**

- Same Account across Swift + JS via one Supabase project and shared JWT subject.
- Apple, Google, and magic link/OTP are first-class.
- Best when data platform is Supabase (Auth → RLS is the default path).
- Can also sit *behind* another IdP if you later use third-party JWT mode (see third-party overview above).

### 1.2 Clerk

**What it is:** Hosted user management + auth; prebuilt UIs optional; native iOS SDK and many web SDKs.

**Primary sources**

- Docs hub: <https://clerk.com/docs>
- Native iOS / SwiftUI quickstart (`ClerkKit`, hosted auth, native components, custom flows): <https://clerk.com/docs/ios/getting-started/quickstart>
- Sign-up/sign-in options (email OTP, email verification link / magic link, social SSO): <https://clerk.com/docs/guides/configure/auth-strategies/sign-up-sign-in-options>
- Pricing (Hobby free tier, Pro, MRU model; email links listed on all plans): <https://clerk.com/pricing>
- Convex + Clerk integration: <https://docs.convex.dev/auth/clerk>

**Fit signals**

- Strongest official **native SwiftUI** story among “auth product” options reviewed here.
- Email verification links (magic links) and social connections are documented product features.
- Pairs cleanly with **Convex** (official guide) and with **Supabase** via third-party JWT trust.

### 1.3 Auth0 (Okta Customer Identity)

**What it is:** Mature OIDC/OAuth authorization server; Universal Login; social + passwordless; SDKs for iOS and web.

**Primary sources**

- Universal Login: <https://auth0.com/docs/authenticate/login/auth0-universal-login>
- iOS / SwiftUI quickstart (`Auth0.swift`, Web Auth, Keychain `CredentialsManager`): <https://auth0.com/docs/quickstart/native/ios-swift>
- Passwordless magic links (Classic Login; **not** supported for Universal Login; same-browser caveat for iOS): <https://auth0.com/docs/authenticate/passwordless/authentication-methods/email-magic-link>

**Fit signals**

- Excellent as a pure IdP issuing OIDC tokens to any API (custom Postgres, Cognito-style backends, Supabase third-party mode).
- Magic-link story is weaker for modern Universal Login (official docs: magic links not supported for Universal Login; Classic Login + same-browser limitation hurts iOS mail clients).
- Cost and enterprise surface area are usually heavier than Clerk/Supabase for a consumer bike app at early stage (confirm current plan on Auth0 pricing pages when grilling).

### 1.4 Firebase Authentication

**What it is:** Google’s auth backend with iOS/Android/Web SDKs; email/password, federated IdPs (incl. Apple/Google), phone, custom tokens; optional anonymous auth.

**Primary sources**

- Auth overview: <https://firebase.google.com/docs/auth>
- Sign in with Apple on Apple platforms: <https://firebase.google.com/docs/auth/ios/apple>
- Anonymous auth + link-to-permanent (cloud guest pattern): <https://firebase.google.com/docs/auth/ios/anonymous-auth>

**Fit signals**

- Solid iOS + web SDKs; Apple and Google well documented.
- Anonymous auth is a **cloud** guest identity — useful generally, but **conflicts with odo’s “no anonymous cloud sync”** lock if used to sync Rider data. Prefer local-only try-before-account instead (see §3).
- Best when the data plane is Firebase; otherwise you become responsible for verifying Firebase JWTs on a custom/Convex/Supabase API.

### 1.5 Better Auth

**What it is:** TypeScript auth framework you host yourself; social providers + plugin ecosystem (magic link); framework-agnostic web clients.

**Primary sources**

- Introduction: <https://www.better-auth.com/docs/introduction>
- Apple provider (Service ID + native bundle ID / ID token notes): <https://www.better-auth.com/docs/authentication/apple>
- Magic link plugin: <https://www.better-auth.com/docs/plugins/magic-link>
- Client (React/Vue/Svelte/etc.; mentions React Native/Expo fetch-plugin caveats): <https://www.better-auth.com/docs/concepts/client>

**Fit signals**

- Excellent if data platform is **custom API + Postgres** inside the Turborepo (auth lives in your TS codebase).
- Apple/Google via OAuth + native ID-token exchange is documented for Apple.
- **No first-party SwiftUI SDK** in the docs reviewed — iOS would call your Better Auth HTTP endpoints and use Apple’s / Google’s native SDKs for the IdP step. More glue than Clerk/Supabase Swift.

### 1.6 Amazon Cognito

**What it is:** AWS user pools (directory + OIDC tokens) and optional identity pools (AWS credentials). Social IdPs include Apple and Google via managed login.

**Primary sources**

- What is Amazon Cognito: <https://docs.aws.amazon.com/cognito/latest/developerguide/what-is-amazon-cognito.html>
- Social IdPs (Facebook, Google, Amazon, Apple) with managed login: <https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-social-idp.html>
- Pricing (Lite / Essentials / Plus; free tier MAUs for Lite/Essentials): <https://aws.amazon.com/cognito/pricing/>

**Fit signals**

- Good if the stack is already AWS-heavy.
- Issues standard JWTs consumable by custom APIs; Amplify can speed clients, but true SwiftUI + TS web still needs careful app-client and callback configuration.
- DX and hosted UI polish typically lag Clerk/Supabase for a small product team.

### 1.7 Custom OIDC / “roll your own IdP”

**What it is:** Self-hosted or commercial OIDC server (Keycloak, OreId-style, Cloud entity IdP, etc.) or a thin custom token issuer.

**Primary sources (standards / patterns)**

- OpenID Connect Core 1.0: <https://openid.net/specs/openid-connect-core-1_0.html>
- Convex custom auth (any OIDC-compatible IdP via JWTs): <https://docs.convex.dev/auth>
- Supabase custom OAuth/OIDC providers note on Auth overview: <https://supabase.com/docs/guides/auth>

**Fit signals**

- Maximum control; maximum ongoing security/ops burden (key rotation, breach response, email deliverability, bot abuse).
- Only worth grilling if compliance or multi-tenant IdP requirements force it — unlikely for odo v1.

### 1.8 Sign in with Apple / Google directly (no auth product)

**What it is:** Each client uses Apple AuthenticationServices / Google Sign-In (iOS) and Google Identity Services / Apple JS (web), then your API verifies ID tokens and creates sessions.

**Primary sources**

- About Sign in with Apple (App ID capability; primary vs grouped): <https://developer.apple.com/help/account/capabilities/about-sign-in-with-apple>
- Configure Sign in with Apple for the web (Services ID, domains, return URLs): <https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web/>
- Create Sign in with Apple private key: <https://developer.apple.com/help/account/configure-app-capabilities/create-a-sign-in-with-apple-private-key/>
- Google Sign-In for iOS/macOS (OAuth client IDs, server client ID for backend): <https://developers.google.com/identity/sign-in/ios/start-integrating>
- Sign in with Google for Web (Google Identity Services overview): <https://developers.google.com/identity/gsi/web/guides/overview>

**Fit signals**

- You still need: session issuance, refresh, account linking (same email across Apple/Google), magic link (if desired), revocation, account deletion, abuse controls.
- Direct IdP integration is **required underneath every option above** for Apple/Google credentials; doing *only* this without an auth layer recreates Clerk/Supabase/Auth0 work.

### 1.9 Magic link patterns (cross-cutting)

| Provider | Magic link / email-link stance (primary docs) |
| --- | --- |
| Supabase | Magic link + email OTP via `signInWithOtp` / Swift `signInWithOTP` — <https://supabase.com/docs/guides/auth/auth-email-passwordless> |
| Clerk | Email verification link; optional same-device/browser requirement; 10-minute expiry — <https://clerk.com/docs/guides/configure/auth-strategies/sign-up-sign-in-options> |
| Better Auth | `magicLink` plugin + `signIn.magicLink` — <https://www.better-auth.com/docs/plugins/magic-link> |
| Auth0 | Magic links for Classic Login only; not Universal Login; same-browser limitation impacts iOS — <https://auth0.com/docs/authenticate/passwordless/authentication-methods/email-magic-link> |
| Firebase | Email link sign-in exists in the Auth product family (see Auth overview capabilities) — <https://firebase.google.com/docs/auth> |
| Cognito | Passwordless email/SMS called out under Essentials tier features — <https://aws.amazon.com/cognito/pricing/> |

**Mobile UX note:** Magic links that must open in the *same* browser/session as the request (Auth0 Classic caveat) are fragile on iOS when Mail opens Safari. Prefer providers that support **email OTP** as a peer to links (Supabase documents both; Clerk documents email verification codes) for native apps.

---

## 2. Fit for SwiftUI iOS + TypeScript web (same Account)

Goal: one Account / one subject (`sub` / user id) usable on both clients so synced Rider data is not duplicated.

| Approach | Native SwiftUI | TypeScript web | Same Account mechanism |
| --- | --- | --- | --- |
| **Supabase Auth** | Official `supabase-swift` | `@supabase/supabase-js` / SSR packages | One project; JWT `sub` is Account id |
| **Clerk** | Official `ClerkKit` / `ClerkKitUI` | Next/React/etc. SDKs | One Clerk application; user id stable across SDKs |
| **Auth0** | Official `Auth0.swift` Web Auth | Auth0 SPA/SSR SDKs | One Auth0 Application (or org) + shared connection |
| **Firebase Auth** | Firebase Apple SDK | Firebase JS SDK | One Firebase project; UID shared |
| **Better Auth** | DIY HTTP + native Apple/Google SDKs | First-party TS clients | Your session cookie/JWT issued by Better Auth |
| **Cognito** | Amplify Auth or raw Hosted UI / ASWebAuthenticationSession | Amplify or OIDC client | User pool subject |
| **Custom OIDC** | ASWebAuthenticationSession / AppAuth | `openid-client` / framework adapters | IdP `sub` |
| **Apple/Google only** | AuthenticationServices + GoogleSignIn-iOS | GIS + Apple JS | Your backend account table after ID-token verify |

**Monorepo implication:** Share **Account id**, JWT claim names, and “sync gated on authenticated session” rules in contracts — not SwiftUI/React components.

---

## 3. Local-only try-before-account (no cloud until signup)

Aligned with product lock: **no anonymous cloud sync**.

### Recommended pattern

1. **Unsigned mode:** App works with local persistence only (SwiftData/Core Data/files on iOS; IndexedDB/SQLite/local store on web).
2. **No cloud user row** until the rider completes Apple / Google / magic-link signup.
3. **On signup success:** create Account/Rider server-side; run a one-time **local → cloud migrate** (upload Preferences, saved Routes, etc.).
4. **Conflict policy (decide in grilling):** last-write-wins vs server-wins vs merge — only matters after Account exists.
5. **Sync APIs reject** missing/invalid auth; never invent a guest cloud id.

### Patterns to avoid for odo sync

- Firebase **anonymous auth** used as a sync identity (<https://firebase.google.com/docs/auth/ios/anonymous-auth>) — that *is* a cloud account, even if temporary.
- Cognito **unauthenticated identity pool** credentials for synced Rider data (<https://docs.aws.amazon.com/cognito/latest/developerguide/what-is-amazon-cognito.html> identity pools section).
- Supabase **anonymous sign-ins** (listed under Auth features on <https://supabase.com/pricing>) if used to write synced tables — same class of violation.

Anonymous/cloud-guest features remain fine for *non-sync* telemetry experiments only if product later allows; they are out of scope for Rider sync.

### Apple review note on “use without login”

Guideline **5.1.1(v)** says if the app doesn’t include significant account-based features, let people use it without a login; if you support account creation you must offer **account deletion** in-app (<https://developer.apple.com/app-store/review/guidelines/>). Local-only try-before-account supports the “use without login” path for generation/preview; sync remains the account-based feature.

---

## 4. Apple + Google requirements

### 4.1 Sign in with Apple (capability + web)

- Enable Sign in with Apple on a **primary App ID**; related apps/websites group to that primary — <https://developer.apple.com/help/account/capabilities/about-sign-in-with-apple>
- Web needs a **Services ID**, domains, and return URLs associated to the primary App ID — <https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web/>
- Server-side token exchange uses a **private key** (JWT client secret pattern) — <https://developer.apple.com/help/account/configure-app-capabilities/create-a-sign-in-with-apple-private-key/>
- Auth products document the same Apple Developer Portal steps (e.g. Supabase Apple guide, Cognito social IdP Apple section, Better Auth Apple guide, Firebase Apple guide).

### 4.2 Google Sign-In

- iOS: OAuth **iOS** client ID + custom URL scheme; **server (web) client ID** when sending ID tokens to a backend — <https://developers.google.com/identity/sign-in/ios/start-integrating>
- Web: Google Identity Services Sign in with Google — <https://developers.google.com/identity/gsi/web/guides/overview>

### 4.3 App Store Guideline 4.8 (Login Services)

Official rule: if the app uses a **third-party or social login** (explicit examples include **Google Sign-In**) to set up or authenticate the user’s **primary account**, it must also offer an **equivalent** alternate login service with Apple’s listed privacy features; several exceptions exist (e.g. company own account system only, education/enterprise, government ID, pure third-party client) — <https://developer.apple.com/app-store/review/guidelines/> (section **4.8 Login Services**).

**Practical reading for odo:** Offering **Google** as a primary Account path means you must also offer an equivalent option that meets 4.8’s privacy criteria. **Sign in with Apple** is the usual way to satisfy that on iOS; a carefully designed first-party email magic-link/OTP can also qualify if it meets the guideline’s feature list. Do **not** ship Google-only social login for the primary Account.

### 4.4 Account deletion

Guideline **5.1.1(v)** requires in-app account deletion if the app supports account creation — <https://developer.apple.com/app-store/review/guidelines/>. Firebase’s Apple guide additionally documents Apple token revocation as part of deletion flows — <https://firebase.google.com/docs/auth/ios/apple>.

---

## 5. Trade-offs (cost, DX, sessions, data platforms)

| Option | Cost (order of magnitude; verify at grill time) | DX (iOS + web) | Session / token model | Pairing with likely data platforms |
| --- | --- | --- | --- | --- |
| **Supabase Auth** | Free: 50k MAU; Pro: 100k MAU then ~$0.00325/MAU (<https://supabase.com/pricing>) | Strong: official Swift + JS; auth+DB colocated | JWT + refresh; RLS-friendly | **Best with Supabase**. OK with custom API verifying Supabase JWT. Convex would be an awkward dual-backend |
| **Clerk** | Hobby: free to 50k MRU/app; Pro from $25/mo + overage (<https://clerk.com/pricing>) | **Best** native SwiftUI + web components | Session + JWTs; custom JWT templates | **Best with Convex** (<https://docs.convex.dev/auth/clerk>). Also Supabase third-party JWTs (<https://supabase.com/docs/guides/auth/third-party/overview>). Fine with custom API |
| **Auth0** | Free/paid tiers (check current); enterprise-leaning | Strong SDKs; Universal Login is web-centric; iOS uses browser auth session | OIDC access/ID/refresh via CredentialsManager | Custom API, Supabase third-party, Convex custom JWT — all viable. Magic link caveats |
| **Firebase Auth** | Spark/Blaze; Identity Platform upgrade changes MAU pricing (<https://firebase.google.com/docs/auth>) | Strong mobile+web if staying in Firebase | Firebase ID tokens | **Best with Firebase data**. Elsewhere: verify tokens yourself |
| **Better Auth** | Infra + email costs only (self-hosted) | Great for TS web; **iOS is DIY** | Cookies/JWT you configure | **Best with custom API + Postgres**. Possible in front of Supabase/Convex only with extra JWT wiring |
| **Cognito** | Free tier 10k MAU (Lite/Essentials social/direct); tiered Essentials/Plus (<https://aws.amazon.com/cognito/pricing/>) | Adequate; more AWS ceremony | User pool JWTs | Custom API on AWS; Supabase third-party Cognito support exists |
| **Custom OIDC / direct social** | Infra + engineering time | Lowest DX | Whatever you build | Any backend that verifies your tokens |

**Session model notes for grilling**

- Prefer **refreshable sessions** with secure storage (iOS Keychain; httpOnly cookies or secure web storage patterns).
- Align **clock skew / JWT expiry** with sync clients that may background for long rides.
- Plan **account linking** rules early (Apple private relay emails vs Google email) so “same Rider” is deterministic.

---

## 6. Recommendation shortlist (for grilling — not a lock)

Pick **two or three** of these to grill against the soon-to-be-chosen data platform:

### A. Supabase Auth (if Supabase is a serious data contender)

- One vendor for Auth + Postgres + RLS.
- Official Swift + JS; Apple, Google, magic link/OTP documented.
- Local-only try-before-account stays outside Auth until signup.
- Grill: email deliverability, Apple native vs web Services ID setup, MAU pricing vs Clerk MRU, monorepo SSR package choice.

### B. Clerk (if Convex is a serious data contender, or you want best native DX regardless)

- First-class SwiftUI SDK + web; email link + social.
- Official Convex guide; Supabase can trust Clerk JWTs if Postgres wins later.
- Grill: MRU economics for a consumer app, Native API / bot-protection trade-offs, how much prebuilt UI vs custom brand UI, session lifetime on Hobby vs Pro.

### C. Better Auth on custom API + Postgres (if “own the stack” wins)

- Auth code lives in the Turborepo; Apple/Google/magic link plugins exist.
- Grill: Swift client effort, session security review burden, email provider ops, whether you will regret not having a hosted IdP when abuse/support hits.

### Explicitly defer (unless constraints change)

- **Auth0** — keep as enterprise/OIDC escape hatch; magic-link + Universal Login mismatch hurts the desired UX.
- **Firebase Auth** — grill only if Firebase is the data platform; avoid anonymous cloud sync.
- **Cognito** — grill only if AWS is already the deployment center of gravity.
- **Custom OIDC / social-only** — too much undifferentiated security work for v1.

---

## 7. Open questions for the grilling session

1. Which data platform is the leading candidate (Supabase vs Convex vs custom API+Postgres)? Auth shortlist should follow that.
2. Is magic link required at launch, or is Apple + Google enough with email OTP as backup?
3. Exact local→cloud migrate rules for Preferences and Routes after signup.
4. Account linking policy when Apple Hide My Email differs from Google email.
5. Whether web framework choice (Next.js vs other) constrains Clerk/Supabase SSR helpers.

---

## Source index (primary)

| Topic | URL |
| --- | --- |
| Supabase Auth | https://supabase.com/docs/guides/auth |
| Supabase Apple | https://supabase.com/docs/guides/auth/social-login/auth-apple |
| Supabase Google | https://supabase.com/docs/guides/auth/social-login/auth-google |
| Supabase magic link / OTP | https://supabase.com/docs/guides/auth/auth-email-passwordless |
| Supabase Swift | https://supabase.com/docs/reference/swift/introduction |
| Supabase third-party auth | https://supabase.com/docs/guides/auth/third-party/overview |
| Supabase pricing | https://supabase.com/pricing |
| Clerk docs | https://clerk.com/docs |
| Clerk iOS | https://clerk.com/docs/ios/getting-started/quickstart |
| Clerk sign-in options | https://clerk.com/docs/guides/configure/auth-strategies/sign-up-sign-in-options |
| Clerk pricing | https://clerk.com/pricing |
| Auth0 Universal Login | https://auth0.com/docs/authenticate/login/auth0-universal-login |
| Auth0 iOS Swift | https://auth0.com/docs/quickstart/native/ios-swift |
| Auth0 magic link | https://auth0.com/docs/authenticate/passwordless/authentication-methods/email-magic-link |
| Firebase Auth | https://firebase.google.com/docs/auth |
| Firebase Apple | https://firebase.google.com/docs/auth/ios/apple |
| Firebase anonymous | https://firebase.google.com/docs/auth/ios/anonymous-auth |
| Better Auth intro | https://www.better-auth.com/docs/introduction |
| Better Auth Apple | https://www.better-auth.com/docs/authentication/apple |
| Better Auth magic link | https://www.better-auth.com/docs/plugins/magic-link |
| Better Auth client | https://www.better-auth.com/docs/concepts/client |
| Cognito overview | https://docs.aws.amazon.com/cognito/latest/developerguide/what-is-amazon-cognito.html |
| Cognito social IdPs | https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-social-idp.html |
| Cognito pricing | https://aws.amazon.com/cognito/pricing/ |
| Convex auth | https://docs.convex.dev/auth |
| Convex + Clerk | https://docs.convex.dev/auth/clerk |
| Apple Sign in with Apple (about) | https://developer.apple.com/help/account/capabilities/about-sign-in-with-apple |
| Apple Sign in with Apple (web) | https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web/ |
| Apple private key | https://developer.apple.com/help/account/configure-app-capabilities/create-a-sign-in-with-apple-private-key/ |
| App Store Review Guidelines | https://developer.apple.com/app-store/review/guidelines/ |
| Google Sign-In iOS | https://developers.google.com/identity/sign-in/ios/start-integrating |
| Google Identity Services web | https://developers.google.com/identity/gsi/web/guides/overview |
| OpenID Connect Core | https://openid.net/specs/openid-connect-core-1_0.html |
