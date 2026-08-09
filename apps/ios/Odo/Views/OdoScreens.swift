import SwiftUI

struct MoodRailView: View {
    @Binding var mood: OdoMood

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Mood")
                .font(.subheadline)
                .foregroundStyle(Color.Odo.muted)
            HStack(spacing: 8) {
                ForEach(OdoMood.allCases) { item in
                    Button {
                        mood = item
                    } label: {
                        Text(item.rawValue)
                            .font(.subheadline.weight(.semibold))
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .background(mood == item ? Color.Odo.signal : Color.Odo.surface)
                            .foregroundStyle(mood == item ? Color.Odo.ink : Color.Odo.ink)
                            .overlay(
                                RoundedRectangle(cornerRadius: 8)
                                    .stroke(Color.Odo.line, lineWidth: 1)
                            )
                            .clipShape(RoundedRectangle(cornerRadius: 8))
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Mood")
    }
}

struct PreviewMapCanvas: View {
    var geometry: OdoGeoJsonLineString?
    var start: OdoStart

    var body: some View {
        ZStack(alignment: .bottomLeading) {
            RoundedRectangle(cornerRadius: 0)
                .fill(
                    LinearGradient(
                        colors: [Color.Odo.surface, Color.Odo.paper],
                        startPoint: .topLeading,
                        endPoint: .bottomTrailing
                    )
                )
            if let geometry {
                Path { path in
                    let points = geometry.coordinates
                    guard let first = points.first else { return }
                    path.move(to: project(first, in: points))
                    for point in points.dropFirst() {
                        path.addLine(to: project(point, in: points))
                    }
                }
                .stroke(Color.Odo.ink, style: StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
                .padding(24)
                .accessibilityLabel("Preview path")
            } else {
                Text("Generate to draw a Kinetic Preview path.")
                    .foregroundStyle(Color.Odo.muted)
                    .padding(24)
            }
            Text("Preview path · Start \(String(format: "%.2f", start.latitude)), \(String(format: "%.2f", start.longitude)) · MapLibre Native + Kinetic style next in Xcode")
                .font(.caption2.monospaced())
                .foregroundStyle(Color.Odo.muted)
                .padding(12)
        }
        .frame(maxWidth: .infinity)
        .frame(height: 280)
        .accessibilityLabel("Preview map")
    }

    private func project(_ coordinate: [Double], in all: [[Double]]) -> CGPoint {
        let lons = all.map { $0[0] }
        let lats = all.map { $0[1] }
        let minLon = lons.min() ?? coordinate[0]
        let maxLon = lons.max() ?? coordinate[0]
        let minLat = lats.min() ?? coordinate[1]
        let maxLat = lats.max() ?? coordinate[1]
        let width = max(maxLon - minLon, 0.0001)
        let height = max(maxLat - minLat, 0.0001)
        let x = (coordinate[0] - minLon) / width
        let y = 1 - ((coordinate[1] - minLat) / height)
        return CGPoint(x: x * 280 + 20, y: y * 200 + 20)
    }
}

struct ExportSheetView: View {
    @ObservedObject var model: OdoAppModel
    @State private var shareURL: URL?

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 16) {
                Text("Export already saved an odo Route. Download/share GPX next. No Connection required. Cancel keeps the Route.")
                    .foregroundStyle(Color.Odo.muted)
                Text("GPX is the reliability floor. Deep Strava or Garmin publish is not part of this Export.")
                    .font(.caption)
                    .foregroundStyle(Color.Odo.muted)
                Button("Prepare GPX") {
                    shareURL = model.confirmExportGpx()
                }
                .buttonStyle(.borderedProminent)
                .tint(Color.Odo.ink)
                if let shareURL {
                    ShareLink(item: shareURL) {
                        Text("Share GPX file")
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.bordered)
                }
                Spacer()
            }
            .padding(24)
            .background(Color.Odo.paper)
            .navigationTitle("Export")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { model.showExportSheet = false }
                }
            }
        }
    }
}

struct GenerateRitualView: View {
    @ObservedObject var model: OdoAppModel

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                Text("odo")
                    .font(.system(size: 34, weight: .bold))
                Text(model.isSignedIn
                      ? "Signed in — generate syncs after migrate."
                      : "Try before Account — Preferences and Routes stay on this device.")
                    .foregroundStyle(Color.Odo.muted)

                MoodRailView(mood: $model.mood)

                Button {
                    Task { await model.generate() }
                } label: {
                    Text(model.generating ? "Generating…" : "Generate")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .tint(Color.Odo.ink)
                .disabled(model.generating)

                PreviewMapCanvas(geometry: model.preview?.geometry, start: OdoAppModel.dogfoodStart)

                if let preview = model.preview {
                    HStack {
                        stat("Distance", String(format: "%.1f km", preview.distanceMeters / 1000))
                        stat("Climb", String(format: "%.0f m", preview.climbMeters))
                        stat("Time", formatDuration(preview.durationSeconds))
                    }
                    TextField("Route name", text: $model.routeName)
                        .textFieldStyle(.roundedBorder)
                    HStack {
                        Button("Save Route") { model.savePreview() }
                            .buttonStyle(.bordered)
                        Button("Export") { model.openExportFromPreview() }
                            .buttonStyle(.borderedProminent)
                            .tint(Color.Odo.ink)
                    }
                }

                if let statusMessage = model.statusMessage {
                    Text(statusMessage).foregroundStyle(Color.Odo.ink)
                }
                if let errorMessage = model.errorMessage {
                    Text(errorMessage).foregroundStyle(.red)
                }
            }
            .padding(24)
        }
        .background(Color.Odo.paper.ignoresSafeArea())
        .sheet(isPresented: $model.showExportSheet) {
            ExportSheetView(model: model)
        }
    }

    private func stat(_ title: String, _ value: String) -> some View {
        VStack(alignment: .leading) {
            Text(title).font(.caption).foregroundStyle(Color.Odo.muted)
            Text(value).font(.body.monospaced())
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func formatDuration(_ seconds: Double) -> String {
        let total = Int(seconds.rounded())
        let hours = total / 3600
        let minutes = (total % 3600) / 60
        if hours > 0 { return "\(hours)h \(minutes)m" }
        return "\(minutes)m"
    }
}

struct LibraryView: View {
    @ObservedObject var model: OdoAppModel

    var body: some View {
        List {
            Section {
                Text(model.isSignedIn
                      ? "Synced library after Account migrate (pull-on-focus)."
                      : "Local-only library until you create an Account.")
                    .font(.footnote)
                    .foregroundStyle(Color.Odo.muted)
            }
            ForEach(model.routes) { route in
                VStack(alignment: .leading, spacing: 8) {
                    Text(route.name).font(.headline)
                    Text("\(route.mood.rawValue) · \(route.creationKind.rawValue)")
                        .font(.caption.monospaced())
                        .foregroundStyle(Color.Odo.muted)
                    HStack {
                        Button(route.favorite ? "Favorited" : "Favorite") {
                            model.toggleFavorite(route)
                        }
                        Button("Export") { model.openExportFromLibrary(route) }
                        Button("Delete", role: .destructive) { model.deleteRoute(route) }
                    }
                    .buttonStyle(.bordered)
                }
                .listRowBackground(Color.Odo.surface)
            }
        }
        .scrollContentBackground(.hidden)
        .background(Color.Odo.paper)
        .navigationTitle("Library")
        .sheet(isPresented: $model.showExportSheet) {
            ExportSheetView(model: model)
        }
    }
}

struct AccountView: View {
    @ObservedObject var model: OdoAppModel

    var body: some View {
        Form {
            if let session = model.session {
                Section("Account") {
                    Text(session.email ?? session.accountId)
                    Button("Sign out") {
                        Task { await model.signOut() }
                    }
                }
            } else {
                Section("Sign in") {
                    Button("Sign in with Apple") {
                        Task { await model.signInWithApple() }
                    }
                    Button("Continue with Google") {
                        Task { await model.signInWithGoogle() }
                    }
                }
                Section("Email OTP") {
                    TextField("Email", text: $model.email)
                        .textInputAutocapitalization(.never)
                        .keyboardType(.emailAddress)
                    if model.otpSent {
                        TextField("6-digit code", text: $model.otpCode)
                            .keyboardType(.numberPad)
                        Button("Verify code") {
                            Task { await model.verifyOTP() }
                        }
                    } else {
                        Button("Send code") {
                            Task { await model.sendOTP() }
                        }
                    }
                }
            }

            Section("Preferences (local until Account)") {
                Picker("Mood", selection: $model.preferences.defaultMood) {
                    ForEach(OdoMood.allCases) { mood in
                        Text(mood.rawValue).tag(mood)
                    }
                }
                Picker("Distance", selection: $model.preferences.distanceMode) {
                    ForEach(OdoDistanceMode.allCases, id: \.self) { mode in
                        Text(mode.rawValue).tag(mode)
                    }
                }
                Picker("Bike", selection: $model.preferences.bikeStyle) {
                    ForEach(OdoBikeStyle.allCases, id: \.self) { style in
                        Text(style.rawValue).tag(style)
                    }
                }
                Button("Save Preferences") { model.savePreferences() }
            }

            if let statusMessage = model.statusMessage {
                Section {
                    Text(statusMessage)
                }
            }
            if let errorMessage = model.errorMessage {
                Section {
                    Text(errorMessage).foregroundStyle(.red)
                }
            }
        }
        .scrollContentBackground(.hidden)
        .background(Color.Odo.paper)
        .navigationTitle("Account")
    }
}
