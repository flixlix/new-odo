import OdoKit
import SwiftUI

/// What the reader is looking at, so that the map can show the same thing.
@Observable
final class RouteFocus {
    var cursor: Double?
    var stretch: Stretch?
}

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
                Problem(message: problem).padding(32)
            } else {
                ProgressView()
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Palette.background)
        .task {
            do {
                try await odo.open(route: id)
            } catch {
                problem = error.localizedDescription
            }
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
    @State private var focus = RouteFocus()
    @State private var tab = Tab.details
    @State private var conditions: Loadable<Conditions> = .loading
    @State private var sheet: Sheet?
    @State private var shared: SharedItem?
    @State private var riding = false
    @State private var problem: String?

    var body: some View {
        VStack(spacing: 0) {
            map
            ZStack {
                switch tab {
                case .details: DetailsView(route: route, conditions: conditions)
                case .preview: PreviewView(route: route, conditions: conditions.value)
                }
            }
            .environment(focus)
        }
        .overlay(alignment: .bottom) { bar }
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { header }
        .task(id: route.startTime) { await loadConditions() }
        .onChange(of: tab) { focus.stretch = nil }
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

    // MARK: Map

    private var map: some View {
        let part = focus.stretch.map { route.track.slice($0) }
        return RouteMap(
            lines: [MapLine(track: route.track, ghost: part != nil)] + (part.map { [MapLine(track: $0)] } ?? []),
            markers: markers,
            frame: tab == .preview ? part ?? route.track : route.track,
            center: route.start
        )
        .containerRelativeFrame(.vertical) { height, _ in height * 0.32 }
        .clipShape(.rect(cornerRadius: 24))
        .padding(.horizontal, 12)
        .accessibilityLabel("Map of \(route.name)")
    }

    private var markers: [MapMarker] {
        var markers = [MapMarker(id: "start", kind: .start, position: route.start, label: "Start")]
        markers += route.stops.map(MapMarker.init(stop:))
        if let cursor = focus.cursor {
            markers.append(MapMarker(id: "cursor", kind: .cursor, position: route.track.point(at: cursor).position))
        }
        return markers
    }

    // MARK: Header

    @ToolbarContentBuilder private var header: some ToolbarContent {
        ToolbarItem(placement: .principal) {
            Button {
                sheet = .time
            } label: {
                VStack(spacing: 1) {
                    Text(route.name).font(.odo(17, bold: true)).lineLimit(1)
                    HStack(spacing: 4) {
                        Text(Format.start(route.startTime)).font(.numbers(12, style: .caption))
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
            .padding(6)
            .background(.white, in: .capsule)
            .floating()
            Spacer()
            saveButton
        }
        .padding(.horizontal, 20)
        .padding(.bottom, 10)
    }

    private func tabButton(_ title: String, _ value: Tab) -> some View {
        let on = tab == value
        return Button {
            withAnimation(.smooth(duration: 0.2)) { tab = value }
        } label: {
            Text(title)
                .font(.odo(16, bold: on))
                .foregroundStyle(on ? Palette.primary : Palette.text)
                .padding(.horizontal, 20)
                .frame(minHeight: 48)
                .background(on ? Palette.primaryTint : .clear, in: .capsule)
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
                Button("Remove from saved", systemImage: "bookmark.slash", action: onRemove)
                    .foregroundStyle(Palette.textMuted)
                    .frame(minHeight: 44)
            }
        }
    }
}
