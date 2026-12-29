import OdoKit
import SwiftUI

/// A ride in all its details, or as a preview of the way.
struct RouteView: View {
    @Environment(OdoModel.self) private var odo
    let id: String
    @Binding var path: [Screen]
    @State private var problem: String?

    var body: some View {
        Group {
            if let route = odo.routes[id] {
                LoadedRouteView(route: route, path: $path)
            } else if let problem {
                VStack(spacing: 16) {
                    Problem(message: problem)
                    WideButton("Try again", tone: .quiet, action: load)
                }
                .padding(32)
            } else {
                ProgressView()
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Palette.background)
        .task(load)
    }

    private func load() async {
        do {
            try await odo.open(route: id)
        } catch is CancellationError {
            return
        } catch {
            problem = error.localizedDescription
        }
    }
}

private struct LoadedRouteView: View {
    enum Tab { case details, preview }

    private enum Sheet: Identifiable {
        case time, edit, ready
        var id: Self { self }
    }

    @Environment(OdoModel.self) private var odo
    let route: Route
    @Binding var path: [Screen]
    @State private var focus: RouteFocus
    @State private var ride: RideThrough
    @State private var topics: [Lens: Topic]
    @State private var size = CGSize.zero
    @State private var tab = Tab.details
    @Namespace private var tabs
    @State private var conditions: Loadable<Conditions> = .loading
    /// `nil` inside when odo cannot tell.
    @State private var light: Loadable<RideLight?> = .loading
    @State private var sheet: Sheet?
    @State private var shared: SharedItem?
    @State private var riding = false
    @State private var problem: String?
    private let samples: [ElevationSample]

    init(route: Route, path: Binding<[Screen]>) {
        self.route = route
        _path = path
        let focus = RouteFocus(route: route)
        _focus = State(initialValue: focus)
        _ride = State(initialValue: RideThrough(route: route, focus: focus))
        _topics = State(initialValue: Topic.all(of: route, wind: [], light: nil))
        samples = route.track.elevations(step: max(50, route.distance / 600))
    }

    var body: some View {
        VStack(spacing: 0) {
            RideCard(
                route: route,
                wind: wind,
                light: light.value ?? nil,
                topics: topics,
                samples: samples,
                ride: ride,
                preview: tab == .preview,
                mapHeight: tab == .preview ? nil : size.height < 620 ? 170 : size.height < 700 ? 216 : 252
            )
            switch tab {
            case .details:
                DetailsView(route: route, topics: topics, conditions: conditions, light: light, onRetry: loadConditions)
            case .preview: PreviewView(route: route, conditions: conditions.value, ride: ride, width: size.width)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .environment(focus)
        .onGeometryChange(for: CGSize.self, of: \.size) { size = $0 }
        .overlay(alignment: .bottom) { bar }
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { header }
        .task(id: route.startTime) { await loadConditions() }
        .task(id: route.startTime) { await loadLight() }
        // Details and Preview ask different questions, so neither starts with the answers of the other.
        .onChange(of: tab) {
            ride.stop()
            focus.reset()
        }
        .onChange(of: wind) { topics = Topic.all(of: route, wind: wind, light: light.value ?? nil) }
        .onChange(of: light.value ?? nil) { topics = Topic.all(of: route, wind: wind, light: light.value ?? nil) }
        .onChange(of: riding) { ride.stop() }
        .onDisappear(perform: ride.stop)
        .sheet(item: $sheet) { sheet in
            switch sheet {
            case .time:
                StartTimeView(time: route.startTime) { time in change(RouteUpdate(startTime: time)) }
                    .presentationDetents([.height(380)])
            case .edit:
                if let rider = odo.rider {
                    CustomRideView(rider: rider, start: place, route: route) { next in
                        self.sheet = nil
                        path.append(.route(next.id))
                    }
                }
            case .ready:
                ReadyView(
                    onRide: {
                        self.sheet = nil
                        riding = true
                    },
                    onSend: sendTrack,
                    onRemove: {
                        self.sheet = nil
                        change(RouteUpdate(saved: false))
                    }
                )
                .presentationDetents([.height(340)])
            }
        }
        .sheet(item: $shared) { ShareSheet(item: $0.url).presentationDetents([.medium, .large]) }
        .fullScreenCover(isPresented: $riding) {
            RideView(route: route) { finished in
                riding = false
                if finished { path = [] }
            }
        }
        .alert("That did not work", isPresented: Binding(get: { problem != nil }, set: { _ in problem = nil })) {
            Button("OK") {}
        } message: {
            Text(problem ?? "")
        }
    }

    private var place: Place {
        let home = odo.rider?.home
        let atHome = home.map { $0.position.distance(to: route.start) < 200 } ?? false
        return Place(lat: route.start.lat, lon: route.start.lon, label: atHome ? home?.label ?? "Home" : "Start of this route")
    }

    private var wind: [WindEffect] { conditions.value?.forecast?.windEffect ?? [] }

    // MARK: Header

    @ToolbarContentBuilder private var header: some ToolbarContent {
        ToolbarItem(placement: .principal) {
            Button {
                sheet = .time
            } label: {
                VStack(spacing: 1) {
                    Text(route.name).font(.odo(17, bold: true)).lineLimit(1)
                    HStack(spacing: 4) {
                        Text(Format.start(route.startTime)).font(.numbers(13, style: .caption))
                        Image(systemName: "chevron.down").font(.system(size: 9, weight: .bold))
                    }
                    .foregroundStyle(Palette.textMuted)
                }
                .foregroundStyle(Palette.text)
            }
            .accessibilityHint("Changes when you start")
        }
        ToolbarItem(placement: .topBarTrailing) {
            Menu("More", systemImage: "ellipsis") {
                Button("Edit route", systemImage: "slider.horizontal.3") { sheet = .edit }
                Button("Download GPX", systemImage: "arrow.down.doc") { Task { await sendTrack() } }
                Button("Share this route", systemImage: "square.and.arrow.up") { Task { await share() } }
            }
        }
    }

    // MARK: Bar

    private var bar: some View {
        HStack {
            HStack(spacing: 0) {
                tabButton("Details", .details)
                tabButton("Preview", .preview)
            }
            .animation(.smooth(duration: 0.22), value: tab)
            .padding(6)
            .background(.white, in: .capsule)
            .floating()
            Spacer()
            saveButton
        }
        .padding(.horizontal, 20)
        // The cards of the preview end above the bar, so there is nothing to fade.
        .padding(.top, tab == .preview ? 4 : 36)
        .padding(.bottom, 10)
        .background {
            // The page fades out below the bar, so that its words do not run into the buttons.
            LinearGradient(
                stops: [.init(color: Palette.background.opacity(0), location: 0), .init(color: Palette.background, location: 0.3)],
                startPoint: .top, endPoint: .bottom
            )
            .ignoresSafeArea(edges: .bottom)
            .allowsHitTesting(false)
        }
    }

    private func tabButton(_ title: String, _ value: Tab) -> some View {
        let on = tab == value
        return Button {
            tab = value
        } label: {
            Text(title)
                .font(.odo(16, bold: on))
                .foregroundStyle(on ? Palette.primaryDeep : Palette.text)
                .padding(.horizontal, 20)
                .frame(minHeight: 48)
                .background {
                    if on {
                        Capsule().fill(Palette.primaryTint).matchedGeometryEffect(id: "tab", in: tabs)
                    }
                }
                .contentShape(.capsule)
        }
        .buttonStyle(.press)
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    /// Saving a ride turns the bookmark into a bike, and the bike takes you out.
    private var saveButton: some View {
        Button {
            if route.saved { sheet = .ready } else { change(RouteUpdate(saved: true)) }
        } label: {
            Image(systemName: route.saved ? "bicycle" : "bookmark")
                .font(.system(size: 24, weight: .semibold))
                .contentTransition(.symbolEffect(.replace))
                .foregroundStyle(.white)
                .frame(width: 60, height: 60)
                .background(Palette.primary, in: .circle)
        }
        .buttonStyle(.press)
        .floating()
        .sensoryFeedback(.success, trigger: route.saved) { _, saved in saved }
        .accessibilityLabel(route.saved ? "Ride this route" : "Save this route")
    }

    // MARK: Actions

    private func loadConditions() async {
        do {
            conditions = .loaded(try await odo.client.conditions(route: route.id, startTime: route.startTime))
        } catch is CancellationError {
            return
        } catch {
            conditions = .failed(error.localizedDescription)
        }
    }

    /// Nobody waits for the shade alone, so without an answer its part is simply left out.
    private func loadLight() async {
        do {
            light = .loaded(try await odo.client.light(route: route.id, startTime: route.startTime))
        } catch is CancellationError {
            return
        } catch {
            light = .loaded(nil)
        }
    }

    private func change(_ update: RouteUpdate) {
        Task {
            do {
                try await odo.update(route: route.id, update)
            } catch {
                problem = error.localizedDescription
            }
        }
    }

    private func share() async {
        do {
            shared = SharedItem(url: try await odo.client.share(route: route.id))
        } catch {
            problem = error.localizedDescription
        }
    }

    /// Hands the track to an app such as Garmin Connect or Wahoo.
    private func sendTrack() async {
        do {
            let name = route.name.replacing("/", with: "-")
            let file = URL.temporaryDirectory.appending(path: "\(name).gpx")
            try await odo.client.gpx(route: route.id).write(to: file, options: .atomic)
            sheet = nil
            shared = SharedItem(url: file)
        } catch {
            sheet = nil
            problem = error.localizedDescription
        }
    }
}

private struct StartTimeView: View {
    @Environment(\.dismiss) private var dismiss
    @State var time: Date
    let onPick: (Date) -> Void

    var body: some View {
        VStack(spacing: 12) {
            Text("When do you start?").font(.odo(20, bold: true)).padding(.top, 24)
            DatePicker("Start", selection: $time).datePickerStyle(.wheel).labelsHidden()
            WideButton("Set start time") {
                onPick(time)
                dismiss()
            }
        }
        .padding(.horizontal, 24)
        .padding(.bottom, 12)
        .presentationCornerRadius(32)
        .presentationBackground(Palette.background)
    }
}

private struct ReadyView: View {
    let onRide: () -> Void
    let onSend: () async -> Void
    let onRemove: () -> Void

    var body: some View {
        SheetPage(title: "Ready to ride?") {
            VStack(spacing: 12) {
                WideButton("Start navigation", icon: "location.north.fill") { onRide() }
                WideButton("Send to bike computer", icon: "square.and.arrow.up", tone: .quiet, action: onSend)
                Text("odo hands over a GPX file, which Garmin Connect, Wahoo and Hammerhead can open.")
                    .font(.odo(14))
                    .foregroundStyle(Palette.textMuted)
                    .multilineTextAlignment(.center)
                TextButton(title: "Remove from saved", icon: "bookmark.slash", action: onRemove)
            }
        }
    }
}
