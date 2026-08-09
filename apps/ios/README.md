# ios

Native SwiftUI app for odo. Outside the JS Turbo graph — open `Odo.xcodeproj` in Xcode on macOS.

- Bundle ID: `com.odo.bike`
- Delivery: manual archive → TestFlight (see ADR-0004)
- MapLibre Native via SPM (`maplibre-gl-native-distribution`); Kinetic style bundled at `Odo/Resources/kinetic.json`
- Try-before Account: generate/save/Export GPX work locally; Preferences + Routes migrate on first signup
- Auth: Apple / Google / email OTP UI; session access token in Keychain
- Generate: `POST /v1/generate` against `ODOGenerateBaseURL` (default `http://127.0.0.1:8787`); dogfood uses `Bearer dev-local` when Supabase is unset
- Optional Supabase: set `ODOSupabaseURL` + `ODOSupabaseAnonKey` in `Odo/Info.plist` for Account sync / migrate-on-signup against RLS
