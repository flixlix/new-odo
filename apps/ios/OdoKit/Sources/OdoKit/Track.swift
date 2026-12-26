import Foundation

private let earthRadius = 6_371_008.8

private func radians(_ degrees: Double) -> Double { degrees * .pi / 180 }

extension LatLon {
    /// Metres between two places.
    public func distance(to other: LatLon) -> Double {
        let dLat = radians(other.lat - lat)
        let dLon = radians(other.lon - lon)
        let h = pow(sin(dLat / 2), 2) + cos(radians(lat)) * cos(radians(other.lat)) * pow(sin(dLon / 2), 2)
        return 2 * earthRadius * asin(min(1, sqrt(h)))
    }
}

public struct ElevationSample: Hashable, Sendable {
    public var at: Double
    public var elevation: Double
}

public struct Nearest: Hashable, Sendable {
    /// Metres from the start.
    public var at: Double
    /// Metres away from the line.
    public var offset: Double
}

extension [TrackPoint] {
    public var length: Double { last?.at ?? 0 }

    /// The point `distance` metres along the track, interpolated between its neighbours.
    public func point(at distance: Double) -> TrackPoint {
        precondition(!isEmpty, "A track needs at least one point")
        var low = 0
        var high = count - 1
        while high - low > 1 {
            let middle = (low + high) / 2
            if self[middle].at <= distance { low = middle } else { high = middle }
        }
        let a = self[low]
        let b = self[high]
        let share = b.at > a.at ? Swift.max(0, Swift.min(1, (distance - a.at) / (b.at - a.at))) : 0
        func mix(_ from: Double, _ to: Double) -> Double { from + (to - from) * share }
        return TrackPoint(
            lon: mix(a.lon, b.lon),
            lat: mix(a.lat, b.lat),
            elevation: mix(a.elevation, b.elevation),
            at: mix(a.at, b.at)
        )
    }

    /// The part of the track between two distances, with exact end points.
    public func slice(_ stretch: Stretch) -> [TrackPoint] {
        [point(at: stretch.from)] + filter { $0.at > stretch.from && $0.at < stretch.to } + [point(at: stretch.to)]
    }

    /// Evenly spaced, smoothed elevations.
    public func elevations(step: Double = 50) -> [ElevationSample] {
        let samples = Swift.max(2, Int((length / step).rounded()) + 1)
        let raw = (0..<samples).map { index in
            let at = length * Double(index) / Double(samples - 1)
            return ElevationSample(at: at, elevation: point(at: at).elevation)
        }
        return raw.indices.map { index in
            let window = raw[Swift.max(0, index - 2)...Swift.min(raw.count - 1, index + 2)]
            let mean = window.reduce(0) { $0 + $1.elevation } / Double(window.count)
            return ElevationSample(at: raw[index].at, elevation: mean)
        }
    }

    /// Where on the track a position is closest.
    public func nearest(to position: LatLon) -> Nearest {
        guard let first else { return Nearest(at: 0, offset: .infinity) }
        let metresPerDegree = Double.pi * earthRadius / 180
        let lonScale = metresPerDegree * cos(radians(position.lat))
        var best = Nearest(at: first.at, offset: first.position.distance(to: position))
        for (a, b) in zip(self, dropFirst()) {
            let ax = (a.lon - position.lon) * lonScale
            let ay = (a.lat - position.lat) * metresPerDegree
            let dx = (b.lon - a.lon) * lonScale
            let dy = (b.lat - a.lat) * metresPerDegree
            let square = dx * dx + dy * dy
            let share = square > 0 ? Swift.max(0, Swift.min(1, -(ax * dx + ay * dy) / square)) : 0
            let offset = hypot(ax + dx * share, ay + dy * share)
            if offset < best.offset {
                best = Nearest(at: a.at + (b.at - a.at) * share, offset: offset)
            }
        }
        return best
    }
}

public struct Share<Kind: Hashable & Sendable>: Hashable, Sendable {
    public var kind: Kind
    public var distance: Double
    /// Zero to one.
    public var share: Double
}

/// How much of the route each kind makes up, the largest first.
public func shares<Kind>(of spans: [WaySpan<Kind>]) -> [Share<Kind>] {
    let total = spans.reduce(0) { $0 + $1.to - $1.from }
    let distances = Dictionary(spans.map { ($0.kind, $0.to - $0.from) }, uniquingKeysWith: +)
    return distances
        .map { Share(kind: $0.key, distance: $0.value, share: total > 0 ? $0.value / total : 0) }
        .sorted { $0.distance > $1.distance }
}
