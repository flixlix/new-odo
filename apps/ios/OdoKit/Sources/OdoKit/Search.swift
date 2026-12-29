import Foundation

/// What odo is doing while it looks for a ride.
public enum SearchStep: Hashable, Sendable {
    /// How a loop differs from the best one so far.
    public enum Reason: String, Decodable, Sendable {
        case first, longer, shorter, other
    }

    /// `last` is the length in metres that turned out too long or too short, if that is the reason.
    case trying(Reason, last: Double?, stop: String?)
    /// A loop that exists, if not yet the best one.
    case loop([TrackPoint])
    /// The search is over, and the ride only needs a name.
    case found
}

/// A line of the answer to a search. The last one is the ride or the failure.
enum SearchNews: Decodable {
    case step(SearchStep)
    case done(Route)
    case failed(OdoError)

    private enum Key: String, CodingKey { case step, reason, last, stop, track, route, error }
    private enum Kind: String, Decodable { case trying = "try", loop, found, done, failed }
    private struct Detail: Decodable {
        var code: String
        var message: String
    }

    init(from decoder: any Decoder) throws {
        let values = try decoder.container(keyedBy: Key.self)
        switch try values.decode(Kind.self, forKey: .step) {
        case .trying:
            self = .step(
                .trying(
                    try values.decode(SearchStep.Reason.self, forKey: .reason),
                    last: try values.decodeIfPresent(Double.self, forKey: .last),
                    stop: try values.decodeIfPresent(String.self, forKey: .stop)
                )
            )
        case .loop: self = .step(.loop(try values.decode([TrackPoint].self, forKey: .track)))
        case .found: self = .step(.found)
        case .done: self = .done(try values.decode(Route.self, forKey: .route))
        case .failed:
            let detail = try values.decode(Detail.self, forKey: .error)
            self = .failed(OdoError(code: .init(rawValue: detail.code) ?? .internal, message: detail.message))
        }
    }
}

extension [SearchStep] {
    /// The loops that odo has tried, the latest one last.
    public var loops: [[TrackPoint]] {
        compactMap { if case .loop(let track) = $0 { track } else { nil } }
    }

    /// Whether odo waits for the routing service right now.
    public var isRouting: Bool {
        if case .trying = last { true } else { false }
    }

    /// What odo is doing right now, in the same words as `apps/web/src/lib/search.ts`.
    public func words(stop wish: StopWish) -> String {
        let step = last { if case .loop = $0 { false } else { true } }
        switch step {
        case .trying(let reason, let last?, _):
            let length = Format.distance(last)
            return reason == .longer
                ? "\(length) is too short, trying a longer loop" : "\(length) is too long, trying a shorter loop"
        case .trying(_, _, let stop?): return "Trying a loop to \(stop.components(separatedBy: ", ")[0])"
        case .trying(let reason, _, _): return reason == .first ? "Trying a first loop" : "Trying another way around"
        case .found: return "Found one, giving it a name"
        case .loop, nil: return wish.searchWords
        }
    }
}

extension StopWish {
    fileprivate var searchWords: String {
        switch self {
        case .none: "Looking at the land around you"
        case .swim: "Looking for a place to swim"
        case .cafe: "Looking for a good café"
        case .viewpoint: "Looking for a view"
        case .water: "Looking for drinking water"
        }
    }
}
