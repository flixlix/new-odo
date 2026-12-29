public enum Elevation: String, Codable, CaseIterable, Sendable {
    case flat, rolling, hilly, max
}

public enum Direction: String, Codable, CaseIterable, Sendable {
    case any, n, ne, e, se, s, sw, w, nw
}

public enum SurfacePreference: String, Codable, CaseIterable, Sendable {
    case paved, mixed, unpaved
}

public enum StopWish: String, Codable, CaseIterable, Sendable {
    case none, swim, cafe, viewpoint, water
}

/// The length of a ride, in the unit the rider thinks in.
public enum RideLength: Codable, Hashable, Sendable {
    case distance(km: Double)
    case duration(minutes: Int)

    private enum Key: String, CodingKey { case by, km, minutes }
    private enum Unit: String, Codable { case distance, duration }

    public init(from decoder: any Decoder) throws {
        let values = try decoder.container(keyedBy: Key.self)
        switch try values.decode(Unit.self, forKey: .by) {
        case .distance: self = .distance(km: try values.decode(Double.self, forKey: .km))
        case .duration: self = .duration(minutes: try values.decode(Int.self, forKey: .minutes))
        }
    }

    public func encode(to encoder: any Encoder) throws {
        var values = encoder.container(keyedBy: Key.self)
        switch self {
        case .distance(let km):
            try values.encode(Unit.distance, forKey: .by)
            try values.encode(km, forKey: .km)
        case .duration(let minutes):
            try values.encode(Unit.duration, forKey: .by)
            try values.encode(minutes, forKey: .minutes)
        }
    }
}

extension RideLength {
    /// The same ride in the other unit, so that switching between time and distance keeps what was chosen.
    /// `speed` is in km/h.
    public func otherWayRound(speed: Double) -> RideLength {
        switch self {
        case .distance(let km): .duration(minutes: Int(Self.within(30...480, km / speed * 60, step: 15)))
        case .duration(let minutes): .distance(km: Self.within(10...200, Double(minutes) / 60 * speed, step: 5))
        }
    }

    private static func within(_ range: ClosedRange<Double>, _ value: Double, step: Double) -> Double {
        min(range.upperBound, max(range.lowerBound, (value / step).rounded() * step))
    }
}

public struct RideWishes: Codable, Hashable, Sendable {
    /// `nil` rides the bike from the rider's own settings.
    public var bike: Bike?
    public var direction: Direction
    public var elevation: Elevation
    public var length: RideLength
    /// For road bikes: the road rather than the cycle path beside it, unless that one is compulsory.
    public var preferRoad: Bool?
    public var quiet: Bool
    public var stop: StopWish
    public var surface: SurfacePreference

    public init(
        bike: Bike? = nil,
        direction: Direction = .any,
        elevation: Elevation = .rolling,
        length: RideLength = .duration(minutes: 120),
        preferRoad: Bool? = nil,
        quiet: Bool = true,
        stop: StopWish = .none,
        surface: SurfacePreference = .mixed
    ) {
        self.bike = bike
        self.direction = direction
        self.elevation = elevation
        self.length = length
        self.preferRoad = preferRoad
        self.quiet = quiet
        self.stop = stop
        self.surface = surface
    }

    /// What a custom ride starts from.
    public init(usualFor rider: Rider) {
        self.init(
            elevation: rider.avoid.contains(.climbs) ? .flat : .rolling,
            length: .duration(minutes: rider.usualMinutes),
            quiet: rider.avoid.contains(.traffic),
            surface: rider.avoid.contains(.gravel) ? .paved : .mixed
        )
    }

    private enum Key: String, CodingKey { case bike, direction, elevation, length, preferRoad, quiet, stop, surface }

    /// The API tells "no bike" from "bike missing", so `nil` has to be written out.
    public func encode(to encoder: any Encoder) throws {
        var values = encoder.container(keyedBy: Key.self)
        try values.encode(bike, forKey: .bike)
        try values.encode(direction, forKey: .direction)
        try values.encode(elevation, forKey: .elevation)
        try values.encode(length, forKey: .length)
        try values.encodeIfPresent(preferRoad, forKey: .preferRoad)
        try values.encode(quiet, forKey: .quiet)
        try values.encode(stop, forKey: .stop)
        try values.encode(surface, forKey: .surface)
    }
}

/// When a profile is the natural first suggestion. Days: 0 is Sunday.
public struct Moment: Codable, Hashable, Sendable {
    public var days: [Int]
    public var fromHour: Int
    public var toHour: Int

    public init(days: [Int], fromHour: Int = 8, toHour: Int = 20) {
        self.days = days
        self.fromHour = fromHour
        self.toHour = toHour
    }

    func includes(day: Int, hour: Int) -> Bool {
        days.contains(day) && hour >= fromHour && hour < toHour
    }

    var width: Int { days.count * (toHour - fromHour) }
}

public struct RouteProfile: Codable, Hashable, Sendable, Identifiable {
    public var id: String
    public var name: String
    public var color: String
    public var moment: Moment?
    public var position: Int
    public var wishes: RideWishes
}

public struct RouteProfileInput: Encodable, Hashable, Sendable {
    public var name: String
    public var color: String
    public var moment: Moment?
    public var wishes: RideWishes

    public init(name: String = "", color: String = "#D9A41B", moment: Moment? = nil, wishes: RideWishes = .init()) {
        self.name = name
        self.color = color
        self.moment = moment
        self.wishes = wishes
    }

    public init(_ profile: RouteProfile) {
        self.init(name: profile.name, color: profile.color, moment: profile.moment, wishes: profile.wishes)
    }

    private enum Key: String, CodingKey { case name, color, moment, wishes }

    public func encode(to encoder: any Encoder) throws {
        var values = encoder.container(keyedBy: Key.self)
        try values.encode(name, forKey: .name)
        try values.encode(color, forKey: .color)
        try values.encode(moment, forKey: .moment)
        try values.encode(wishes, forKey: .wishes)
    }
}

extension [RouteProfile] {
    /// The profile whose moment is now comes first; the narrower moment wins a tie.
    /// A swim only does so from May to September, as in `packages/engine/src/defaults.ts`.
    public func ordered(month: Int, day: Int, hour: Int) -> [RouteProfile] {
        let first = filter { $0.moment?.includes(day: day, hour: hour) == true }
            .filter { $0.wishes.stop != .swim || (5...9).contains(month) }
            .min { ($0.moment?.width ?? .max) < ($1.moment?.width ?? .max) }
        let rest = sorted { $0.position < $1.position }.filter { $0.id != first?.id }
        return (first.map { [$0] } ?? []) + rest
    }
}
