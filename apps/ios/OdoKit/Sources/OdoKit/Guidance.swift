/// Everything the navigation screen says about a position. Follows `packages/engine/src/follow.ts`.
public struct Guidance: Hashable, Sendable {
    /// Metres from the start.
    public var at: Double
    public var offRoute: Bool
    /// Metres still to go.
    public var remaining: Double
    /// Seconds still to go, at the pace planned for this route.
    public var remainingTime: Double
    public var next: Turn?
    /// Metres to the next turn, or to the finish.
    public var nextIn: Double
    public var arrived: Bool

    /// Further from the line than this, and the rider has left the route.
    static let offRouteDistance = 60.0

    public init(route: Route, position: LatLon, previous: Double) {
        self.init(track: route.track, turns: route.turns, duration: route.duration, position: position, previous: previous)
    }

    init(track: [TrackPoint], turns: [Turn], duration: Double, position: LatLon, previous: Double) {
        let total = track.length
        let nearest = Self.follow(track, position: position, previous: previous)
        at = nearest.at
        offRoute = nearest.offset > Self.offRouteDistance
        remaining = total - nearest.at
        remainingTime = total > 0 ? duration * remaining / total : 0
        next = turns.first { $0.at > nearest.at + 5 }
        nextIn = (next?.at ?? total) - nearest.at
        arrived = remaining < 40 && nearest.at > total * 0.8 && !offRoute
    }

    /// Loops cross themselves and end where they start, so the stretch just
    /// ahead of the last known spot wins if it fits.
    static func follow(_ track: [TrackPoint], position: LatLon, previous: Double) -> Nearest {
        // Cut to size, as points can be far apart on straight roads.
        let ahead = track.slice(Stretch(from: max(0, previous - 150), to: min(track.length, previous + 1500)))
        let near = ahead.nearest(to: position)
        if near.offset <= offRouteDistance { return near }
        return track.nearest(to: position)
    }
}

/// Decides when a turn is spoken: once with time to prepare, and once right before it.
public struct TurnAnnouncer: Sendable {
    private var spoken: Set<String> = []

    public init() {}

    /// What to say now, if anything. `speed` is in metres per second.
    public mutating func announcement(for guidance: Guidance, speed: Double) -> String? {
        guard !guidance.offRoute, let turn = guidance.next else { return nil }
        let soon = max(30, speed * 6)
        let early = max(120, speed * 25)
        if guidance.nextIn <= soon {
            return say(turn.text, key: "\(turn.at)-now")
        }
        if guidance.nextIn <= early {
            let metres = Int((guidance.nextIn / 10).rounded()) * 10
            return say("In \(metres) metres, \(turn.text.lowercasedFirst)", key: "\(turn.at)-early")
        }
        return nil
    }

    private mutating func say(_ text: String, key: String) -> String? {
        spoken.insert(key).inserted ? text : nil
    }
}

extension String {
    var lowercasedFirst: String { prefix(1).lowercased() + dropFirst() }
}
