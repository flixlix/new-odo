import Foundation

/// The same shapes as `packages/contract`. `packages/contract/src/ios-fixtures.test.ts`
/// and `FixtureTests` read the same files, so both sides notice when they drift apart.
public struct LatLon: Codable, Hashable, Sendable {
    public var lat: Double
    public var lon: Double

    public init(lat: Double, lon: Double) {
        self.lat = lat
        self.lon = lon
    }
}

public struct Place: Codable, Hashable, Sendable {
    public var lat: Double
    public var lon: Double
    public var label: String

    public init(lat: Double, lon: Double, label: String) {
        self.lat = lat
        self.lon = lon
        self.label = label
    }

    public var position: LatLon { LatLon(lat: lat, lon: lon) }

    /// What the place is called, without the rest of its address.
    public var name: String { label.components(separatedBy: ", ")[0] }

    /// Where that is: the part of the address that tells two places of the same name apart.
    public var area: String { label.components(separatedBy: ", ").dropFirst().joined(separator: ", ") }
}

public enum RiderLevel: String, Codable, CaseIterable, Sendable {
    case beginner, intermediate, advanced, expert
}

public enum Bike: String, Codable, CaseIterable, Sendable {
    case road, gravel, mountain, city, ebike
}

public enum Priority: String, Codable, CaseIterable, Sendable {
    case nature, flow, viewpoints, cafes, challenge, safety
}

public enum Avoidance: String, Codable, CaseIterable, Sendable {
    case traffic, climbs, gravel, cobblestones, headwind
}

public struct Calibration: Codable, Hashable, Sendable {
    public var capacity: Double
    public var rides: Int
    public var speed: Double
    public var trafficTolerance: Double
    public var unpavedTaste: Double
}

public struct Rider: Codable, Hashable, Sendable, Identifiable {
    public var id: String
    public var name: String
    public var email: String
    public var level: RiderLevel
    public var bike: Bike
    public var priorities: [Priority]
    public var avoid: [Avoidance]
    public var usualMinutes: Int
    /// In km/h, or nil to let odo work it out from level and bike.
    public var averageSpeed: Double?
    public var home: Place?
    public var onboarded: Bool
    public var calibration: Calibration
}

/// Only the fields that are set are changed.
public struct RiderUpdate: Encodable, Hashable, Sendable {
    public var level: RiderLevel?
    public var bike: Bike?
    public var priorities: [Priority]?
    public var avoid: [Avoidance]?
    public var usualMinutes: Int?
    public var averageSpeed: Double?
    public var home: Place?

    public init(
        level: RiderLevel? = nil,
        bike: Bike? = nil,
        priorities: [Priority]? = nil,
        avoid: [Avoidance]? = nil,
        usualMinutes: Int? = nil,
        averageSpeed: Double? = nil,
        home: Place? = nil
    ) {
        self.level = level
        self.bike = bike
        self.priorities = priorities
        self.avoid = avoid
        self.usualMinutes = usualMinutes
        self.averageSpeed = averageSpeed
        self.home = home
    }
}

public struct Onboarding: Encodable, Hashable, Sendable {
    public var level = RiderLevel.intermediate
    public var bike = Bike.gravel
    public var priorities: [Priority] = [.nature]
    public var usualMinutes = 120
    public var averageSpeed: Double?
    public var avoid: [Avoidance] = []
    public var home: Place?

    public init() {}
}
