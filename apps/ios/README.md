# ios

Native SwiftUI app for odo. Outside the JS Turbo graph — open `Odo.xcodeproj` in Xcode on macOS.

- Bundle ID: `com.odo.bike`
- Delivery: manual archive → TestFlight (see ADR-0004)
- Generate API: `ODO_GENERATE_BASE_URL` (default `http://localhost:8787`); dogfood JWT `dev-local` when unsigned-in
- MapLibre Native via SPM (`maplibre-gl-native-distribution`); Kinetic style bundled at `Odo/Resources/kinetic.json` (ADR-0003)
- Optional Supabase: set `ODOSupabaseURL` + `ODOSupabaseAnonKey` in `Odo/Info.plist` for Account sync / migrate-on-signup against RLS

## Try-before Account

1. Generate with Mood against the generation service (JWT; local dogfood uses `Bearer dev-local`)
2. Save Routes and Preferences on-device (`UserDefaultsLocalStore`); Previews stay local
3. Export GPX persist-first from Preview or library (no Connection)
4. Sign in with Apple / Google / email OTP (custom odo UI; Keychain session)
5. On first signup, Preferences + local Routes migrate into the Account (`OdoMigrateOnSignup` + Supabase sync adapter)

## Critical-path smoke (Xcode)

- Mood → Generate → Preview path + stats
- Save Route locally → appears in Library
- Export from Preview → Route persists + share sheet GPX
- Sign in → migrate payload built from local state
- Seam 1 (`POST /v1/generate`) and seam 2 (`@odo-bike/api` export/migrate contracts) remain authoritative
