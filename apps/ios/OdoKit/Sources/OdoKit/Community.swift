import Foundation

public struct Photo: Codable, Hashable, Sendable, Identifiable {
    public enum Source: String, Codable, Sendable { case rider, wikimedia }

    public var id: String
    /// Metres from the start of the route.
    public var at: Double
    public var url: String
    public var source: Source
    public var credit: String
    public var creditUrl: String?
}

public struct PhotoInput: Encodable, Sendable {
    public var lat: Double
    public var lon: Double
    public var data: String
    public var mime = "image/jpeg"

    public init(position: LatLon, jpeg: Data) {
        lat = position.lat
        lon = position.lon
        data = jpeg.base64EncodedString()
    }
}

public enum HazardKind: String, Codable, CaseIterable, Sendable {
    case blocked, construction, hazard
}

public struct HazardInput: Encodable, Hashable, Sendable {
    public var lat: Double
    public var lon: Double
    public var kind: HazardKind
    public var note = ""

    public init(position: LatLon, kind: HazardKind) {
        lat = position.lat
        lon = position.lon
        self.kind = kind
    }
}

public enum FeedbackTag: String, Codable, CaseIterable, Sendable {
    case scenery, quiet, surface, climbs, stops, flow
}

public struct FeedbackInput: Encodable, Hashable, Sendable {
    public var routeId: String
    /// One to five.
    public var enjoyment = 4
    /// -2 is far too easy and 2 far too hard.
    public var effort = 0
    public var liked: [FeedbackTag] = []
    public var disliked: [FeedbackTag] = []
    /// Only finished rides say something about the rider's pace.
    public var minutes: Int?
    public var note = ""

    public init(routeId: String) {
        self.routeId = routeId
    }

    private enum Key: String, CodingKey { case routeId, enjoyment, effort, liked, disliked, minutes, note }

    public func encode(to encoder: any Encoder) throws {
        var values = encoder.container(keyedBy: Key.self)
        try values.encode(routeId, forKey: .routeId)
        try values.encode(enjoyment, forKey: .enjoyment)
        try values.encode(effort, forKey: .effort)
        try values.encode(liked, forKey: .liked)
        try values.encode(disliked, forKey: .disliked)
        try values.encode(minutes, forKey: .minutes)
        try values.encode(note, forKey: .note)
    }
}
