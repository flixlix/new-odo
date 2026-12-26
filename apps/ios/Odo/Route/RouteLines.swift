import OdoKit
import SwiftUI

/// A coloured part of the way.
struct Paint: Hashable {
    var stretch: Stretch
    var color: Color
}

extension [MapLine] {
    private static let edge = 8.0
    private static let core = 5.0

    /// A route that stands out on every ground, because its edge is dark.
    static func outlined(_ track: [TrackPoint], color: Color) -> [MapLine] {
        [MapLine(track: track, color: Palette.text, width: edge), MapLine(track: track, color: color, width: core)]
    }

    /// The same route, white where there is nothing to say and coloured where there is.
    static func painted(_ track: [TrackPoint], _ paints: [Paint]) -> [MapLine] {
        outlined(track, color: Palette.surface)
            + paints.map { MapLine(track: track.slice($0.stretch), color: $0.color, width: core, flat: true) }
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
