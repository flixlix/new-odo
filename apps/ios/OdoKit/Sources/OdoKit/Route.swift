import Foundation

public enum Terrain: String, Codable, Sendable {
    case asphalt, gravel, cobblestones, dirt, unknown
}

public enum RoadType: String, Codable, Sendable {
    case cycleway, backroad, street, path
    case countryRoad = "country_road"
}

public enum Difficulty: String, Codable, CaseIterable, Sendable {
    case easy, moderate, demanding, hard, extreme

    /// One to five, for the dots.
    public var level: Int { (Self.allCases.firstIndex(of: self) ?? 0) + 1 }
}

public enum Steepness: String, Codable, Sendable {
    case light, medium, hard, extreme
}

/// A part of the route, in metres from the start.
public struct Stretch: Hashable, Sendable {
    public var from: Double
    public var to: Double

    public init(from: Double, to: Double) {
        self.from = from
        self.to = to
    }
}

public struct WaySpan<Kind: Codable & Hashable & Sendable>: Codable, Hashable, Sendable {
    public var from: Double
    public var to: Double
    public var kind: Kind

    public init(from: Double, to: Double, kind: Kind) {
        self.from = from
        self.to = to
        self.kind = kind
    }
}

public struct Climb: Codable, Hashable, Sendable {
    public struct Piece: Codable, Hashable, Sendable {
        public var from: Double
        public var to: Double
        public var grade: Double
        public var steepness: Steepness
    }

    public var from: Double
    public var to: Double
    public var ascent: Double
    public var averageGrade: Double
    public var maxGrade: Double
    public var difficulty: Difficulty
    public var pieces: [Piece]

    public var stretch: Stretch { Stretch(from: from, to: to) }
}

public struct RouteSection: Codable, Hashable, Sendable {
    public enum Kind: String, Codable, Sendable {
        case town, forest, water, climb, descent, flat, rolling
    }

    public var from: Double
    public var to: Double
    public var name: String
    public var kind: Kind
    public var carShare: Double
    public var elevationSummary: String

    public var stretch: Stretch { Stretch(from: from, to: to) }
}

public struct StopPoint: Codable, Hashable, Sendable {
    public var at: Double
    public var kind: StopWish
    public var label: String
    public var lat: Double
    public var lon: Double

    public var position: LatLon { LatLon(lat: lat, lon: lon) }
}

public enum TurnKind: String, Codable, Sendable {
    case left, right, straight, roundabout
    case slightLeft = "slight_left"
    case slightRight = "slight_right"
    case sharpLeft = "sharp_left"
    case sharpRight = "sharp_right"
    case uTurn = "u_turn"
}

public struct Turn: Codable, Hashable, Sendable {
    public var at: Double
    public var kind: TurnKind
    /// Which exit of a roundabout to take.
    public var exit: Int?

    public init(at: Double, kind: TurnKind, exit: Int? = nil) {
        self.at = at
        self.kind = kind
        self.exit = exit
    }
}

/// Travels as `[longitude, latitude, elevation, metres from the start]`.
public struct TrackPoint: Codable, Hashable, Sendable {
    public var lon: Double
    public var lat: Double
    public var elevation: Double
    public var at: Double

    public init(lon: Double, lat: Double, elevation: Double, at: Double) {
        self.lon = lon
        self.lat = lat
        self.elevation = elevation
        self.at = at
    }

    public init(from decoder: any Decoder) throws {
        var values = try decoder.unkeyedContainer()
        lon = try values.decode(Double.self)
        lat = try values.decode(Double.self)
        elevation = try values.decode(Double.self)
        at = try values.decode(Double.self)
    }

    public func encode(to encoder: any Encoder) throws {
        var values = encoder.unkeyedContainer()
        for value in [lon, lat, elevation, at] {
            try values.encode(value)
        }
    }

    public var position: LatLon { LatLon(lat: lat, lon: lon) }
}

public struct RouteSummary: Codable, Hashable, Sendable, Identifiable {
    public var id: String
    public var name: String
    public var color: String
    public var profileName: String
    public var difficulty: Difficulty
    public var distance: Double
    public var duration: Double
    public var ascent: Double
    public var minElevation: Double
    public var maxElevation: Double
    public var sparkline: [Double]
    public var saved: Bool
    public var ridden: Bool
}

public struct Route: Codable, Hashable, Sendable, Identifiable {
    public struct Texts: Codable, Hashable, Sendable {
        public var elevation: String
        public var terrain: String
        public var roads: String
    }

    public var id: String
    public var name: String
    public var color: String
    public var profileId: String?
    public var profileName: String
    public var difficulty: Difficulty
    /// Metres.
    public var distance: Double
    /// Seconds, for this rider.
    public var duration: Double
    public var ascent: Double
    public var descent: Double
    /// Kilometres per hour, for this rider.
    public var averageSpeed: Double
    public var minElevation: Double
    public var maxElevation: Double
    public var sparkline: [Double]
    public var startTime: Date
    public var saved: Bool
    public var ridden: Bool
    public var shareId: String?
    public var start: LatLon
    /// The map service was silent, so nobody knows whether there is the stop that was asked for.
    public var stopUnknown: Bool?
    public var stops: [StopPoint]
    public var climbs: [Climb]
    public var sections: [RouteSection]
    public var terrain: [WaySpan<Terrain>]
    public var roads: [WaySpan<RoadType>]
    public var texts: Texts
    public var track: [TrackPoint]
    public var turns: [Turn]
    public var wishes: RideWishes
}

public struct RouteUpdate: Encodable, Hashable, Sendable {
    public var name: String?
    public var saved: Bool?
    public var startTime: Date?

    public init(name: String? = nil, saved: Bool? = nil, startTime: Date? = nil) {
        self.name = name
        self.saved = saved
        self.startTime = startTime
    }
}

public struct GenerateInput: Encodable, Hashable, Sendable {
    public var profileId: String?
    public var start: LatLon
    public var startTime: Date
    public var wishes: RideWishes

    public init(profileId: String?, start: LatLon, startTime: Date, wishes: RideWishes) {
        self.profileId = profileId
        self.start = start
        self.startTime = startTime
        self.wishes = wishes
    }

    private enum Key: String, CodingKey { case profileId, start, startTime, wishes }

    public func encode(to encoder: any Encoder) throws {
        var values = encoder.container(keyedBy: Key.self)
        try values.encode(profileId, forKey: .profileId)
        try values.encode(start, forKey: .start)
        try values.encode(startTime, forKey: .startTime)
        try values.encode(wishes, forKey: .wishes)
    }
}

public enum RerouteReason: String, Codable, Sendable {
    case rain, tired, blocked
    case offRoute = "off_route"
}

public struct RerouteInput: Encodable, Hashable, Sendable {
    public var position: LatLon
    public var reason: RerouteReason
    /// Metres already ridden.
    public var ridden: Double
    public var time: Date

    public init(position: LatLon, reason: RerouteReason, ridden: Double, time: Date) {
        self.position = position
        self.reason = reason
        self.ridden = ridden
        self.time = time
    }
}
