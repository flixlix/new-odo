import SwiftUI
import UniformTypeIdentifiers

struct ContentView: View {
    @StateObject private var store = LocalRiderStore()
    @StateObject private var auth = AuthModel()

    @State private var mood: Mood = Preferences.default.defaultMood
    @State private var generating = false
    @State private var statusMessage: String?
    @State private var errorMessage: String?
    @State private var routeName = "Scenic loop"
    @State private var showAccount = false
    @State private var exportURL: URL?
    @State private var showExportShare = false
    @State private var exportTarget: ExportTarget?

    private enum ExportTarget: Identifiable {
        case preview
        case route(String)

        var id: String {
            switch self {
            case .preview: return "preview"
            case .route(let id): return id
            }
        }
    }

    private var generateClient: GenerateClient {
        GenerateClient(baseURL: AppConfig.generateBaseURL) {
            if auth.session == nil, !AppConfig.authConfigured {
                return "dev-local"
            }
            return await auth.accessToken()
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                header
                moodRail
                generateRow
                MapPreviewView(
                    geometry: store.localPreview?.preview.geometry,
                    start: store.localPreview?.start ?? AppConfig.dogfoodStart
                )
                .frame(height: 280)
                .clipShape(RoundedRectangle(cornerRadius: 4))

                if let preview = store.localPreview {
                    previewStats(preview.preview)
                    saveExportRow
                }

                librarySection
                accountSection
            }
            .padding(24)
        }
        .background(Color.Odo.paper.ignoresSafeArea())
        .task {
            await auth.refresh()
            mood = store.preferences.defaultMood
            routeName = "\(mood.rawValue) loop"
            if let session = auth.session {
                await migrate(session)
            }
        }
        .sheet(isPresented: $showAccount) {
            AccountSheet(auth: auth) {
                showAccount = false
                if let session = auth.session {
                    Task { await migrate(session) }
                }
            }
        }
        .sheet(item: $exportTarget) { target in
            ExportSheet(
                onExportGpx: {
                    switch target {
                    case .preview:
                        exportFromPreview()
                    case .route(let routeId):
                        exportFromLibrary(routeId: routeId)
                    }
                },
                onClose: { exportTarget = nil }
            )
        }
        .sheet(isPresented: $showExportShare) {
            if let exportURL {
                ShareSheet(items: [exportURL])
            }
        }
    }

    private var header: some View {
        HStack(alignment: .top) {
            VStack(alignment: .leading, spacing: 8) {
                Text("odo")
                    .font(.system(size: 34, weight: .bold))
                    .foregroundStyle(Color.Odo.ink)
                Text(
                    auth.session == nil
                        ? "Try generate and save locally before Account. Previews stay on device."
                        : "Signed in — library sync uses your Account."
                )
                .foregroundStyle(Color.Odo.muted)
            }
            Spacer()
            Button(auth.session == nil ? "Account" : "Signed in") {
                showAccount = true
            }
            .foregroundStyle(Color.Odo.ink)
        }
    }

    private var moodRail: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Mood").font(.subheadline).foregroundStyle(Color.Odo.muted)
            HStack(spacing: 8) {
                ForEach(Mood.allCases) { item in
                    Button(item.rawValue) {
                        mood = item
                        routeName = "\(item.rawValue) loop"
                        var prefs = store.preferences
                        prefs.defaultMood = item
                        store.updatePreferences(prefs)
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 8)
                    .background(mood == item ? Color.Odo.signal : Color.Odo.surface)
                    .foregroundStyle(Color.Odo.ink)
                    .clipShape(RoundedRectangle(cornerRadius: 4))
                }
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Mood")
    }

    private var generateRow: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button {
                Task { await generate() }
            } label: {
                Text(generating ? "Generating…" : "Generate")
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 12)
                    .background(Color.Odo.ink)
                    .foregroundStyle(Color.Odo.paper)
                    .clipShape(RoundedRectangle(cornerRadius: 4))
            }
            .disabled(generating)

            Text(
                "Start \(AppConfig.dogfoodStart.latitude), \(AppConfig.dogfoodStart.longitude) · \(store.preferences.distanceMode.rawValue) · \(store.preferences.bikeStyle.rawValue)"
            )
            .font(.system(.caption, design: .monospaced))
            .foregroundStyle(Color.Odo.muted)

            if let errorMessage {
                Text(errorMessage).foregroundStyle(.red).font(.footnote)
            }
            if let statusMessage {
                Text(statusMessage).foregroundStyle(Color.Odo.muted).font(.footnote)
            }
        }
    }

    private func previewStats(_ preview: LoopPreview) -> some View {
        HStack {
            stat("Distance", String(format: "%.1f km", preview.distanceMeters / 1000))
            stat("Climb", "\(Int(preview.climbMeters.rounded())) m")
            stat("Time", formatDuration(preview.durationSeconds))
        }
    }

    private func stat(_ label: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label).font(.caption).foregroundStyle(Color.Odo.muted)
            Text(value).font(.system(.body, design: .monospaced))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var saveExportRow: some View {
        VStack(alignment: .leading, spacing: 12) {
            TextField("Route name", text: $routeName)
                .textFieldStyle(.roundedBorder)
            HStack {
                Button("Save Route") {
                    do {
                        _ = try store.savePreviewAsRoute(name: routeName.trimmingCharacters(in: .whitespacesAndNewlines))
                        statusMessage = "Saved “\(routeName)” locally."
                        errorMessage = nil
                    } catch {
                        errorMessage = error.localizedDescription
                    }
                }
                Button("Export") {
                    exportTarget = .preview
                }
            }
            Text("Export opens the same sheet as the library. Persist-first GPX — no Connection, and no deep Strava/Garmin publish in this flow.")
                .font(.caption)
                .foregroundStyle(Color.Odo.muted)
        }
    }

    private var librarySection: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Library").font(.title3.weight(.semibold))
            Text(
                auth.session == nil
                    ? "Local-only saved Routes (migrate on signup)."
                    : "Synced library for this Account."
            )
            .font(.caption)
            .foregroundStyle(Color.Odo.muted)

            if store.routes.isEmpty {
                Text("No saved Routes yet.").foregroundStyle(Color.Odo.muted)
            } else {
                ForEach(store.routes) { route in
                    HStack {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(route.name).font(.headline)
                            Text(
                                "\(route.mood.rawValue) · \(route.creationKind)"
                                    + (route.lastExportKind.map { " · exported \($0)" } ?? "")
                            )
                            .font(.system(.caption, design: .monospaced))
                            .foregroundStyle(Color.Odo.muted)
                        }
                        Spacer()
                        Button("Export") {
                            exportTarget = .route(route.id)
                        }
                    }
                    .padding(.vertical, 6)
                }
            }
        }
    }

    private var accountSection: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("About map data")
                .font(.headline)
            Text("MapLibre Native + Kinetic daylight style. © OpenStreetMap © OpenFreeMap.")
                .font(.caption)
                .foregroundStyle(Color.Odo.muted)
        }
    }

    private func generate() async {
        generating = true
        errorMessage = nil
        defer { generating = false }
        do {
            let preview = try await generateClient.generate(
                start: AppConfig.dogfoodStart,
                mood: mood,
                distanceMode: store.preferences.distanceMode,
                bikeStyle: store.preferences.bikeStyle
            )
            store.setPreview(preview, mood: mood, start: AppConfig.dogfoodStart)
            routeName = "\(mood.rawValue) loop"
            statusMessage = preview.softDegradeReason
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func exportFromPreview() {
        do {
            let result = try store.exportGpxFromPreview(
                name: routeName.trimmingCharacters(in: .whitespacesAndNewlines)
            )
            presentShare(gpx: result.gpx, name: result.route.name, routeId: result.route.id)
            statusMessage = "Prepared “\(result.route.name)” for GPX share."
            errorMessage = nil
            exportTarget = nil
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func exportFromLibrary(routeId: String) {
        do {
            let result = try store.exportGpxFromRoute(routeId: routeId)
            presentShare(gpx: result.gpx, name: result.route.name, routeId: result.route.id)
            statusMessage = "Prepared “\(result.route.name)” for GPX share."
            errorMessage = nil
            exportTarget = nil
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func presentShare(gpx: String, name: String, routeId: String) {
        let filename = name
            .lowercased()
            .replacingOccurrences(of: "[^a-z0-9]+", with: "-", options: .regularExpression)
            + ".gpx"
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(filename)
        do {
            try gpx.write(to: url, atomically: true, encoding: .utf8)
            _ = store.recordGpxExport(routeId: routeId)
            exportURL = url
            showExportShare = true
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func migrate(_ session: AccountSession) async {
        do {
            let sync: CloudRouteSyncing
            if let url = AppConfig.supabaseURL, let key = AppConfig.supabaseAnonKey {
                sync = SupabaseCloudSync(
                    supabaseURL: url,
                    anonKey: key,
                    accessToken: { await auth.accessToken() }
                )
            } else {
                sync = MemoryCloudSync()
            }
            try await MigrateOnSignup.migrateIfNeeded(
                store: store,
                session: session,
                sync: sync
            )
            statusMessage = store.hasMigrated
                ? "Account ready — Preferences and Routes sync with this Account."
                : "Account ready."
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func formatDuration(_ seconds: Double) -> String {
        let total = Int(seconds.rounded())
        let hours = total / 3600
        let minutes = (total % 3600) / 60
        if hours > 0 {
            return "\(hours)h \(minutes)m"
        }
        return "\(minutes)m"
    }
}

private struct ShareSheet: UIViewControllerRepresentable {
    var items: [Any]

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }

    func updateUIViewController(_ uiViewController: UIActivityViewController, context: Context) {}
}

#Preview {
    ContentView()
}
