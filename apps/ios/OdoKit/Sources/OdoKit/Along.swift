import Foundation

/// What the wind does to a rider.
public enum WindFeel: String, Codable, Sendable {
    case tail, side, head

    /// Below three kilometres an hour a rider does not notice the wind.
    public init(effect: Double) {
        self = effect >= 3 ? .tail : effect <= -3 ? .head : .side
    }

    public var label: String {
        switch self {
        case .tail: "Tailwind"
        case .side: "Little effect"
        case .head: "Headwind"
        }
    }
}

/// What a route has at one point.
public func kind<Kind>(in spans: [WaySpan<Kind>], at distance: Double) -> Kind? {
    (spans.first { distance < $0.to } ?? spans.last)?.kind
}

/// The parts of the spans that lie within a stretch.
public func clip<Kind>(_ spans: [WaySpan<Kind>], to stretch: Stretch) -> [WaySpan<Kind>] {
    spans
        .filter { $0.to > stretch.from && $0.from < stretch.to }
        .map { WaySpan(from: max($0.from, stretch.from), to: min($0.to, stretch.to), kind: $0.kind) }
}

/// Joins equal neighbours, and everything shorter than `speck` metres to whatever comes before it.
/// For drawing only: the numbers stay exact.
public func joined<Kind>(_ spans: [WaySpan<Kind>], speck: Double = 0) -> [WaySpan<Kind>] {
    spans.reduce(into: []) { joined, span in
        if let last = joined.last, last.kind == span.kind || span.to - span.from < speck {
            joined[joined.count - 1].to = span.to
        } else {
            joined.append(span)
        }
    }
}

extension [WindEffect] {
    public var spans: [WaySpan<WindFeel>] {
        OdoKit.joined(zip(self, dropFirst()).map { WaySpan(from: $0.at, to: $1.at, kind: WindFeel(effect: $0.effect)) })
    }

    /// Tailwind is positive and headwind negative, in km/h.
    public func effect(at distance: Double) -> Double {
        self.min { abs($0.at - distance) < abs($1.at - distance) }?.effect ?? 0
    }
}

extension [ElevationSample] {
    /// The height at a point, on the straight line between the samples around it.
    public func elevation(at distance: Double) -> Double {
        guard let next = firstIndex(where: { $0.at >= distance }) else { return last?.elevation ?? 0 }
        let after = self[next]
        guard next > 0 else { return after.elevation }
        let before = self[next - 1]
        let share = after.at > before.at ? (distance - before.at) / (after.at - before.at) : 1
        return before.elevation + (after.elevation - before.elevation) * share
    }

    /// Per cent, over the hundred metres around a point: what a rider feels rather than a single bump.
    public func grade(at distance: Double) -> Double {
        let from = Swift.max(0, distance - 50)
        let to = Swift.min(last?.at ?? 0, distance + 50)
        return to > from ? (elevation(at: to) - elevation(at: from)) / (to - from) * 100 : 0
    }

    /// All metres up, ignoring wiggles smaller than `threshold`. The same as `packages/engine/src/elevation.ts`.
    public func ascent(threshold: Double = 3) -> Double {
        var ascent = 0.0
        var reference = first?.elevation ?? 0
        for sample in self where abs(sample.elevation - reference) >= threshold {
            ascent += Swift.max(0, sample.elevation - reference)
            reference = sample.elevation
        }
        return ascent
    }
}

extension [TrackPoint] {
    /// All metres up along this part of a track.
    public var ascent: Double {
        let start = first?.at ?? 0
        return map { TrackPoint(lon: $0.lon, lat: $0.lat, elevation: $0.elevation, at: $0.at - start) }.elevations().ascent()
    }
}

extension Route {
    /// When the rider gets to a point, on this ride at this rider's pace.
    public func time(at distance: Double) -> Date {
        startTime.addingTimeInterval(distance / Swift.max(1, self.distance) * duration)
    }

    /// The steepest climb that shares more than a hundred metres with a part of the way.
    public func hardestClimb(in stretch: Stretch) -> Int? {
        climbs.indices
            .filter { min(climbs[$0].to, stretch.to) - max(climbs[$0].from, stretch.from) > 100 }
            .max { climbs[$0].maxGrade < climbs[$1].maxGrade }
    }

    public func section(at distance: Double) -> Int? {
        sections.firstIndex { distance < $0.to }
    }
}

/// Kilometre marks at a round distance, at most about `count` of them.
public func ticks(in stretch: Stretch, count: Int = 4) -> [Double] {
    let rough = (stretch.to - stretch.from) / Double(count)
    let step = [100, 200, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000].first { $0 >= rough } ?? 100_000
    return Array(stride(from: (stretch.from / step).rounded(.up) * step, through: stretch.to, by: step))
}
