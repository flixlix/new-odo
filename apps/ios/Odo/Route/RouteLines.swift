import OdoKit
import SwiftUI

/// A coloured part of the way.
struct Paint: Hashable {
    var stretch: Stretch
    var color: Color
}

extension [MapLine] {
    private static let edge = 8.0
    static let core = 5.0

    /// A route that stands out on every ground, because its edge is dark.
    static func outlined(_ track: [TrackPoint], color: Color) -> [MapLine] {
        [MapLine(track: track, color: Palette.text, width: edge), MapLine(track: track, color: color, width: core)]
    }

    /// Every loop that odo tries. They have no edge yet, because nothing is decided, and the earlier ones step back.
    static func sketched(_ loops: [[TrackPoint]], color: Color) -> [MapLine] {
        loops.dropLast().map { MapLine(track: $0, color: color, width: 4, opacity: 0.35) }
            + loops.suffix(1).map { MapLine(track: $0, color: color, width: core) }
    }

    /// The same route, white where there is nothing to say and coloured where there is. Every colour lies there twice:
    /// its round ends close the gaps where two colours meet in a bend, and its flat ends show exactly where it stops.
    static func painted(_ track: [TrackPoint], _ paints: [Paint]) -> [MapLine] {
        let round = paints.map { MapLine(track: track.slice($0.stretch), color: $0.color, width: core) }
        let flat = round.map { MapLine(track: $0.track, color: $0.color, width: $0.width, flat: true) }
        return outlined(track, color: Palette.surface) + round + flat
    }

    /// One part of the way in green, and the rest just visible enough to see where it leads.
    static func highlighted(_ track: [TrackPoint], _ stretch: Stretch) -> [MapLine] {
        let part = track.slice(stretch)
        return [
            MapLine(track: track, color: Palette.text, width: 6, opacity: 0.33),
            MapLine(track: track, color: Palette.surface, width: 4),
            MapLine(track: part, color: Palette.surface, width: 9),
            MapLine(track: part, color: Palette.primary, width: 5.5),
        ]
    }
}
