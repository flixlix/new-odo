import Foundation
import SwiftUI

@MainActor
final class OdoAppModel: ObservableObject {
    static let dogfoodStart = OdoStart(latitude: 38.72, longitude: -9.24)

    @Published var preferences: OdoPreferences
    @Published var routes: [OdoLocalRoute]
    @Published var preview: OdoLoopPreview?
    @Published var previewMood: OdoMood?
    @Published var mood: OdoMood
    @Published var routeName: String = "Scenic loop"
    @Published var session: OdoAccountSession?
    @Published var statusMessage: String?
    @Published var errorMessage: String?
    @Published var generating = false
    @Published var exportRouteId: String?
    @Published var showExportSheet = false
    @Published var email = ""
    @Published var otpCode = ""
    @Published var otpSent = false

    private let localStore: OdoLocalStore
    private let sessionStore: OdoSessionStore
    private let generateClient: OdoGenerateClienting
    private let accountAuth: OdoAccountAuth
    private let accountSync: OdoAccountSyncing?
    private let generateBaseURL: URL

    init(
        localStore: OdoLocalStore = UserDefaultsLocalStore(),
        sessionStore: OdoSessionStore = KeychainSessionStore(),
        generateClient: OdoGenerateClienting? = nil,
        accountAuth: OdoAccountAuth = DogfoodAccountAuth(),
        accountSync: OdoAccountSyncing? = nil,
        generateBaseURL: URL = URL(string: ProcessInfo.processInfo.environment["ODO_GENERATE_BASE_URL"] ?? "http://localhost:8787")!
    ) {
        self.localStore = localStore
        self.sessionStore = sessionStore
        self.generateBaseURL = generateBaseURL
        self.generateClient = generateClient ?? OdoGenerateClient(baseURL: generateBaseURL)
        self.accountAuth = accountAuth
        self.accountSync = accountSync
        self.preferences = localStore.preferences
        self.routes = localStore.routes
        self.preview = localStore.preview
        self.previewMood = localStore.previewMood
        self.mood = localStore.preferences.defaultMood
        self.session = sessionStore.session
        self.routeName = "\(localStore.preferences.defaultMood.rawValue) loop"
    }

    var isSignedIn: Bool { session != nil }

    var accessTokenForGenerate: String {
        session?.accessToken ?? "dev-local"
    }

    func refreshFromLocal() {
        preferences = localStore.preferences
        routes = localStore.routes
        preview = localStore.preview
        previewMood = localStore.previewMood
    }

    func savePreferences() {
        localStore.preferences = preferences
        mood = preferences.defaultMood
        statusMessage = "Preferences saved on this device."
    }

    func generate() async {
        generating = true
        errorMessage = nil
        statusMessage = nil
        defer { generating = false }
        do {
            let request = OdoGenerateRequest(
                start: Self.dogfoodStart,
                mood: mood,
                distanceMode: preferences.distanceMode,
                bikeStyle: preferences.bikeStyle
            )
            let next = try await generateClient.generate(request, accessToken: accessTokenForGenerate)
            preview = next
            previewMood = mood
            localStore.preview = next
            localStore.previewMood = mood
            localStore.previewStart = Self.dogfoodStart
            routeName = "\(mood.rawValue) loop"
            statusMessage = "Preview ready — stays on this device until you save or Export."
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func savePreview() {
        guard let preview, let previewMood else {
            errorMessage = "Generate a Preview before saving."
            return
        }
        let name = routeName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty else {
            errorMessage = "Name your Route before saving."
            return
        }
        let now = ISO8601DateFormatter().string(from: Date())
        let route = OdoLocalRoute(
            id: UUID().uuidString,
            name: name,
            favorite: false,
            creationKind: .loop,
            start: Self.dogfoodStart,
            mood: previewMood,
            lastExportedAt: nil,
            lastExportKind: nil,
            createdAt: now,
            updatedAt: now,
            geometry: preview.geometry,
            elevation: preview.elevation
        )
        var next = localStore.routes
        next.insert(route, at: 0)
        localStore.routes = next
        routes = next
        statusMessage = "Saved “\(name)” locally."
    }

    func openExportFromPreview() {
        guard let preview, let previewMood else {
            errorMessage = "Generate a Preview before Export."
            return
        }
        let name = routeName.trimmingCharacters(in: .whitespacesAndNewlines)
        let now = ISO8601DateFormatter().string(from: Date())
        let route = OdoLocalRoute(
            id: UUID().uuidString,
            name: name.isEmpty ? "\(previewMood.rawValue) loop" : name,
            favorite: false,
            creationKind: .loop,
            start: Self.dogfoodStart,
            mood: previewMood,
            lastExportedAt: nil,
            lastExportKind: nil,
            createdAt: now,
            updatedAt: now,
            geometry: preview.geometry,
            elevation: preview.elevation
        )
        var next = localStore.routes
        next.insert(route, at: 0)
        localStore.routes = next
        routes = next
        exportRouteId = route.id
        showExportSheet = true
        statusMessage = "Route saved. Cancel keeps it; Prepare GPX when ready."
    }

    func openExportFromLibrary(_ route: OdoLocalRoute) {
        exportRouteId = route.id
        showExportSheet = true
    }

    func confirmExportGpx() -> URL? {
        do {
            guard let exportRouteId else {
                errorMessage = "Export needs a saved Route first."
                return nil
            }
            let result = try OdoExportPersistFirst.exportExisting(
                store: localStore,
                routeId: exportRouteId
            )
            routes = localStore.routes
            statusMessage = "Exported “\(result.route.name)” as GPX. Route stays saved."
            let url = FileManager.default.temporaryDirectory
                .appendingPathComponent("\(result.route.name).gpx")
            try result.gpx.write(to: url, atomically: true, encoding: .utf8)
            return url
        } catch {
            errorMessage = error.localizedDescription
            return nil
        }
    }

    func toggleFavorite(_ route: OdoLocalRoute) {
        var next = localStore.routes
        guard let index = next.firstIndex(where: { $0.id == route.id }) else { return }
        next[index].favorite.toggle()
        localStore.routes = next
        routes = next
    }

    func deleteRoute(_ route: OdoLocalRoute) {
        localStore.routes = localStore.routes.filter { $0.id != route.id }
        routes = localStore.routes
    }

    func signInWithApple() async {
        await completeSignIn {
            try await accountAuth.signInWithApple()
        }
    }

    func signInWithGoogle() async {
        await completeSignIn {
            try await accountAuth.signInWithGoogle()
        }
    }

    func sendOTP() async {
        errorMessage = nil
        do {
            try await accountAuth.sendEmailOTP(email: email)
            otpSent = true
            statusMessage = "Enter the 6-digit code from your email."
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func verifyOTP() async {
        await completeSignIn {
            try await accountAuth.verifyEmailOTP(email: email, code: otpCode)
        }
    }

    func signOut() async {
        await accountAuth.signOut()
        sessionStore.clear()
        session = nil
        statusMessage = "Signed out. Local try-before Routes stay on this device."
    }

    private func completeSignIn(_ work: () async throws -> OdoAccountSession) async {
        errorMessage = nil
        do {
            let next = try await work()
            sessionStore.session = next
            session = next
            await migrateIfNeeded()
            if accountSync == nil {
                statusMessage = "Signed in. Local Preferences/Routes ready to migrate when Supabase sync is configured."
            } else {
                statusMessage = "Signed in. Local Preferences and Routes migrated when present."
            }
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func migrateIfNeeded() async {
        guard let session else { return }
        let payload = OdoMigrateOnSignup.payload(from: localStore)
        guard !payload.routes.isEmpty || payload.preferences != .default else { return }
        do {
            if let accountSync {
                try await accountSync.migrateLocalState(payload, accessToken: session.accessToken)
                OdoMigrateOnSignup.markLocalMigrated(localStore)
                let pulled = try await accountSync.pullLibrary(accessToken: session.accessToken)
                if !pulled.isEmpty {
                    localStore.routes = pulled
                }
                routes = localStore.routes
            }
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
