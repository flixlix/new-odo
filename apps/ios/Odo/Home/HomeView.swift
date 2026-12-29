import OdoKit
import SwiftUI

enum Screen: Hashable {
    case route(String)
    case you
    case profile(RouteProfile?)
}

/// odo opens on the ride that fits the moment, and every swipe is another idea.
struct HomeView: View {
    private enum Sheet: Identifiable {
        case start, custom
        var id: Self { self }
    }

    @Environment(OdoModel.self) private var odo
    @State private var path: [Screen] = []
    @State private var visible: String?
    @State private var sheet: Sheet?
    @State private var tilesHeight: CGFloat = 190

    var body: some View {
        NavigationStack(path: $path) {
            ZStack(alignment: .bottom) {
                map
                VStack(spacing: 14) {
                    buttons
                    tiles.onGeometryChange(for: CGFloat.self, of: \.size.height) { tilesHeight = $0 }
                }
                .padding(.bottom, 12)
            }
            .overlay(alignment: .top) { header }
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: Screen.self) { screen in
                switch screen {
                case .route(let id): RouteView(id: id, path: $path)
                case .you: YouView(path: $path)
                case .profile(let profile): ProfileView(profile: profile)
                }
            }
        }
        .sheet(item: $sheet) { sheet in
            switch sheet {
            case .start:
                SheetPage(title: "Where do you start?") {
                    VStack(spacing: 16) {
                        PlaceSearch(near: odo.start?.position) { place in
                            odo.choose(start: place)
                            self.sheet = nil
                        }
                    }
                }
                .presentationDetents([.medium, .large])
            case .custom:
                if let rider = odo.rider {
                    CustomRideView(rider: rider, start: odo.start, route: nil) { route in
                        self.sheet = nil
                        path.append(.route(route.id))
                    }
                }
            }
        }
        .onAppear { visible = visible ?? odo.profiles.first?.id }
        .onChange(of: odo.profiles) {
            if !odo.profiles.contains(where: { $0.id == visible }) { visible = odo.profiles.first?.id }
        }
        .task(id: Wanted(profile: visible, round: odo.round, profiles: odo.profiles)) { await suggest() }
    }

    private struct Wanted: Equatable {
        var profile: String?
        var round: Int
        var profiles: [RouteProfile]
    }

    private var index: Int { odo.profiles.firstIndex { $0.id == visible } ?? 0 }

    private var route: Route? {
        visible.flatMap { odo.suggestions[$0]?.value }
    }

    /// The ride in view first, then one ahead: enough for a swipe, without asking for rides nobody looks at.
    private func suggest() async {
        for profile in odo.profiles.dropFirst(index).prefix(2) {
            await odo.suggest(for: profile)
        }
    }

    private var map: some View {
        RouteMap(
            lines: lines,
            markers: markers,
            // Only ever grows while odo searches, so that the map stays calm from one loop to the next.
            frame: route?.track ?? (loops.isEmpty ? nil : loops.flatMap(\.self)),
            center: odo.start?.position ?? LatLon(lat: 47.85, lon: 9.01),
            padding: UIEdgeInsets(top: 120, left: 44, bottom: 370, right: 44),
            // Across from the button for a custom ride. The top belongs to the start.
            sourcesAboveBottom: tilesHeight + 38
        )
        .ignoresSafeArea()
        .accessibilityLabel("Map with the suggested ride")
    }

    /// The ride in view, or while odo searches for one, every loop that it tries.
    private var lines: [MapLine] {
        guard odo.profiles.indices.contains(index) else { return [] }
        let color = Color(hex: odo.profiles[index].color)
        return route.map { .outlined($0.track, color: color) } ?? .sketched(loops, color: color)
    }

    private var loops: [[TrackPoint]] {
        guard let visible, case .loading = odo.suggestions[visible] else { return [] }
        return odo.searches[visible]?.loops ?? []
    }

    private var markers: [MapMarker] {
        let start = odo.start.map {
            // The place is part of the identity, so that the marker moves by being replaced.
            MapMarker(id: "start-\($0.lat)-\($0.lon)", kind: .home, position: $0.position, label: "Start")
        }
        return [start].compactMap(\.self) + (route?.stops ?? []).map(MapMarker.init(stop:))
    }

    /// Where the ride starts, and whose rides these are.
    private var header: some View {
        HStack(spacing: 12) {
            Button {
                sheet = .start
            } label: {
                HStack(spacing: 8) {
                    Image(systemName: "mappin.and.ellipse").foregroundStyle(Palette.primary)
                    Text(odo.start?.name ?? "Choose where you start").font(.odo(17, bold: true)).lineLimit(1)
                    Image(systemName: "chevron.down").font(.system(size: 12, weight: .bold)).foregroundStyle(Palette.textMuted)
                }
                .foregroundStyle(Palette.text)
                .padding(.horizontal, 16)
                .frame(minHeight: 48)
                .background(.white, in: .capsule)
            }
            .buttonStyle(.press)
            .floating()
            .accessibilityLabel("Start: \(odo.start?.label ?? "not chosen")")
            Spacer(minLength: 0)
            Button {
                path.append(.you)
            } label: {
                Text((odo.rider?.name.first.map(String.init) ?? "").uppercased())
                    .font(.odo(18, bold: true))
                    .foregroundStyle(Palette.primary)
                    .frame(width: 48, height: 48)
                    .background(.white, in: .circle)
            }
            .buttonStyle(.press)
            .floating()
            .accessibilityLabel("Your profile")
        }
        .padding(.horizontal, 16)
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
    }

    private var buttons: some View {
        HStack(spacing: 12) {
            Spacer()
            RoundButton(label: "Plan a custom ride", icon: "plus", primary: true) { sheet = .custom }
        }
        .padding(.horizontal, 16)
    }

    private var tiles: some View {
        ScrollView(.horizontal) {
            LazyHStack(spacing: 8) {
                ForEach(odo.profiles) { profile in
                    RouteTile(profile: profile) { path.append(.route($0.id)) }
                        .containerRelativeFrame(.horizontal) { width, _ in width - 28 }
                        .scrollTransition(.interactive) { tile, phase in
                            tile.scaleEffect(phase.isIdentity ? 1 : 0.96)
                        }
                }
            }
            .scrollTargetLayout()
        }
        .contentMargins(.horizontal, 20, for: .scrollContent)
        .scrollTargetBehavior(.viewAligned)
        .scrollPosition(id: $visible)
        .scrollIndicators(.hidden)
        .scrollClipDisabled()
        .fixedSize(horizontal: false, vertical: true)
        .sensoryFeedback(.selection, trigger: visible)
    }
}

extension MapMarker {
    init(stop: StopPoint) {
        self.init(id: "stop-\(stop.at)", kind: .stop, position: stop.position, label: stop.label)
    }
}
