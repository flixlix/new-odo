import OdoKit
import SwiftUI

/// The one topic that the map and the graph talk about at a time, in the order of the page.
enum Lens: CaseIterable, Hashable {
    case climbs, surface, roads, wind, shade

    var label: String {
        switch self {
        case .climbs: "Climbs"
        case .surface: "Surface"
        case .roads: "Roads"
        case .wind: "Wind"
        case .shade: "Shade"
        }
    }
}

/// What a stretch can be, whichever topic it belongs to.
nonisolated enum PaintKind: Hashable {
    case climb(Steepness)
    case surface(Terrain)
    case road(RoadType)
    case wind(WindFeel)
    case light(Light)

    var label: String {
        switch self {
        case .climb(.light): "under 4%"
        case .climb(.medium): "4–7%"
        case .climb(.hard): "7–10%"
        case .climb(.extreme): "over 10%"
        case .surface(let terrain): terrain.label
        case .road(let road): road.label
        case .wind(let feel): feel.label
        case .light(let light): light.label
        }
    }

    var color: Color {
        switch self {
        case .climb(.light): Palette.climbLight
        case .climb(.medium): Palette.climbMedium
        case .climb(.hard): Palette.climbHard
        case .climb(.extreme): Palette.climbExtreme
        case .surface(.asphalt): Palette.terrainAsphalt
        case .surface(.gravel): Palette.terrainGravel
        case .surface(.cobblestones): Palette.terrainCobblestones
        case .surface(.dirt): Palette.terrainDirt
        case .surface(.unknown): Palette.terrainUnknown
        case .road(.cycleway): Palette.roadCycleway
        case .road(.backroad): Palette.roadBackroad
        case .road(.street): Palette.roadStreet
        case .road(.countryRoad): Palette.roadCountry
        case .road(.path): Palette.roadPath
        case .wind(.tail): Palette.tailwind
        case .wind(.side): Palette.windNeutral
        case .wind(.head): Palette.headwind
        case .light(.sun): Palette.lightSun
        case .light(.shade): Palette.lightShade
        case .light(.dark): Palette.lightDark
        }
    }
}

/// What there is to say about a topic.
struct Topic {
    struct Piece {
        var stretch: Stretch
        var kind: PaintKind
    }

    struct Entry {
        var kind: PaintKind
        var distance: Double
        var share: Double
    }

    /// The coloured stretches, for the route on the map and the area under the line.
    var pieces: [Piece]
    /// The same with every speck, for a closer look.
    var exact: [Piece]
    /// How much there is of each kind, the most first. Climbs have none.
    var entries: [Entry] = []

    /// Shorter than this share of the ride and a stretch is a speck, not information.
    private static let speck = 0.01

    static func climbs(of route: Route) -> Topic {
        let pieces = route.climbs.flatMap(\.pieces).map {
            Piece(stretch: Stretch(from: $0.from, to: $0.to), kind: .climb($0.steepness))
        }
        return Topic(pieces: pieces, exact: pieces)
    }

    static func composed<Kind>(
        _ spans: [WaySpan<Kind>], distance: Double, as paint: (Kind) -> PaintKind
    ) -> Topic {
        func pieces(_ spans: [WaySpan<Kind>]) -> [Piece] {
            spans.map { Piece(stretch: Stretch(from: $0.from, to: $0.to), kind: paint($0.kind)) }
        }
        return Topic(
            pieces: pieces(joined(spans, speck: distance * speck)),
            exact: pieces(joined(spans)),
            entries: shares(of: spans).map { Entry(kind: paint($0.kind), distance: $0.distance, share: $0.share) }
        )
    }

    /// Shadows are so short that joining specks to their neighbours would lie, so the API has a calm version.
    static func shade(_ light: RideLight?) -> Topic {
        func pieces(_ spans: [WaySpan<Light>]) -> [Piece] {
            spans.map { Piece(stretch: Stretch(from: $0.from, to: $0.to), kind: .light($0.kind)) }
        }
        let spans = light?.spans ?? []
        return Topic(
            pieces: pieces(light?.overview ?? []),
            exact: pieces(spans),
            entries: shares(of: spans).map { Entry(kind: .light($0.kind), distance: $0.distance, share: $0.share) }
        )
    }

    static func all(of route: Route, wind: [WindEffect], light: RideLight?) -> [Lens: Topic] {
        [
            .climbs: climbs(of: route),
            .surface: composed(route.terrain, distance: route.distance, as: PaintKind.surface),
            .roads: composed(route.roads, distance: route.distance, as: PaintKind.road),
            .wind: composed(wind.spans, distance: route.distance, as: PaintKind.wind),
            .shade: shade(light),
        ]
    }
}

/// What the rider is looking at, so that the map, the graph and the text all show the same thing.
@Observable
final class RouteFocus {
    /// Metres to show on both sides of a climb or a place with a warning.
    private static let around = 300.0

    private let route: Route
    private(set) var lens = Lens.climbs
    /// The kind to point out. The others turn white.
    private(set) var kind: PaintKind?
    /// The climb to point out, by its place in the list.
    private(set) var climb: Int?
    /// The part that the map and the graph have zoomed to.
    private(set) var stretch: Stretch?
    /// The place of the warning to point out.
    private(set) var place: Stretch?
    private(set) var cursor: Double?
    /// The section of the preview being looked at.
    private(set) var section = 0

    init(route: Route) {
        self.route = route
    }

    /// Changes the topic, but not the camera: reading on should not move the map.
    func read(_ next: Lens) {
        // A warning's place keeps its topic, or the map would no longer show what the warning is about.
        guard lens != next, place == nil else { return }
        (lens, kind, climb) = (next, nil, nil)
    }

    func toggle(_ next: PaintKind, of lens: Lens) {
        let on = kind == next
        reset()
        self.lens = lens
        kind = on ? nil : next
    }

    func toggle(climb index: Int) {
        let on = climb == index
        reset()
        lens = .climbs
        guard !on else { return }
        climb = index
        stretch = around(route.climbs[index].stretch)
    }

    /// Goes to a place with a warning, and to the topic that shows what the warning is about.
    func toggle(_ next: Stretch, about warning: OdoKit.Warning.Kind) {
        let on = place == next
        reset()
        guard !on else { return }
        switch warning {
        case .cobblestones:
            lens = .surface
            kind = .surface(.cobblestones)
        case .traffic: lens = .roads
        case .wind: lens = .wind
        default: break
        }
        place = next
        stretch = around(next)
    }

    private func around(_ part: Stretch) -> Stretch {
        Stretch(from: max(0, part.from - Self.around), to: min(route.distance, part.to + Self.around))
    }

    func show(section index: Int) {
        (section, cursor) = (index, nil)
    }

    func point(at distance: Double?) {
        cursor = distance
        // Said only when it changes, or everything about sections would be drawn again with every step.
        if let distance, let next = route.section(at: distance), next != section { section = next }
    }

    func reset() {
        (kind, climb, stretch, place, cursor, section) = (nil, nil, nil, nil, nil, 0)
    }
}
