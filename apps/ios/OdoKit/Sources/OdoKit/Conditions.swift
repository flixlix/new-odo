import Foundation

public enum Sky: String, Codable, Sendable {
    case sunny, cloudy, fog, drizzle, rain, snow, thunderstorm
    case partlyCloudy = "partly_cloudy"
}

/// One tile in the weather strip: an hour of the ride, or a sunrise or sunset within it.
public enum WeatherTile: Codable, Hashable, Sendable {
    public struct Hour: Codable, Hashable, Sendable {
        public var time: Date
        public var sky: Sky
        public var night: Bool
        public var temperature: Double
        public var rainChance: Double
    }

    case hour(Hour)
    case sunrise(Date)
    case sunset(Date)

    private enum Key: String, CodingKey { case type, time }
    private enum Kind: String, Codable { case hour, sunrise, sunset }

    public init(from decoder: any Decoder) throws {
        let values = try decoder.container(keyedBy: Key.self)
        switch try values.decode(Kind.self, forKey: .type) {
        case .hour: self = .hour(try Hour(from: decoder))
        case .sunrise: self = .sunrise(try values.decode(Date.self, forKey: .time))
        case .sunset: self = .sunset(try values.decode(Date.self, forKey: .time))
        }
    }

    public func encode(to encoder: any Encoder) throws {
        var values = encoder.container(keyedBy: Key.self)
        switch self {
        case .hour(let hour):
            try values.encode(Kind.hour, forKey: .type)
            try hour.encode(to: encoder)
        case .sunrise(let time):
            try values.encode(Kind.sunrise, forKey: .type)
            try values.encode(time, forKey: .time)
        case .sunset(let time):
            try values.encode(Kind.sunset, forKey: .type)
            try values.encode(time, forKey: .time)
        }
    }

    public var time: Date {
        switch self {
        case .hour(let hour): hour.time
        case .sunrise(let time), .sunset(let time): time
        }
    }

    /// Whether this hour is likely to get the rider wet.
    public var isWet: Bool {
        guard case .hour(let hour) = self else { return false }
        return hour.rainChance >= 60 || hour.sky == .rain || hour.sky == .thunderstorm
    }
}

public struct WindHour: Codable, Hashable, Sendable {
    public var time: Date
    /// Where the wind comes from.
    public var compass: String
    public var from: Double
    public var speed: Double
}

/// Tailwind is positive and headwind negative, in km/h.
public struct WindEffect: Codable, Hashable, Sendable {
    public var at: Double
    public var cross: Double
    public var effect: Double
}

public struct Forecast: Codable, Hashable, Sendable {
    public var tiles: [WeatherTile]
    public var weatherText: String
    public var wind: [WindHour]
    public var windEffect: [WindEffect]
    public var windText: String
}

public struct PrepareItem: Codable, Hashable, Sendable {
    public enum Kind: String, Codable, Sendable {
        case water, food, lights
        case rainJacket = "rain_jacket"
        case noRainJacket = "no_rain_jacket"
        case warmLayer = "warm_layer"
    }

    public var kind: Kind
    public var title: String
    public var text: String
    public var count: Int
}

public struct Warning: Codable, Hashable, Sendable {
    public enum Kind: String, Codable, Sendable {
        case sun, construction, cobblestones, wind, rain, ice, dark, traffic, blocked, hazard
    }

    public var kind: Kind
    public var title: String
    public var text: String
    public var from: Double?
    public var to: Double?

    public var stretch: Stretch? {
        guard let from, let to else { return nil }
        return Stretch(from: from, to: to)
    }
}

public enum Traffic: String, Codable, CaseIterable, Sendable {
    case low, medium, high

    /// One to three, for the bars.
    public var level: Int { (Self.allCases.firstIndex(of: self) ?? 0) + 1 }
}

public struct SectionConditions: Codable, Hashable, Sendable {
    public struct Weather: Codable, Hashable, Sendable {
        public var sky: Sky
        public var night: Bool
        public var title: String
        public var temperature: Double
    }

    public var traffic: Traffic
    public var trafficTitle: String
    public var trafficText: String
    public var weather: Weather?
}

public struct Conditions: Codable, Hashable, Sendable {
    public var startTime: Date
    /// `nil` when the start is outside the range weather services forecast.
    public var forecast: Forecast?
    public var prepare: [PrepareItem]
    /// One entry for each of the route's sections, in order.
    public var sections: [SectionConditions]
    public var warnings: [Warning]
}

/// Above a ride with a clear sky: the sun itself, the shadow of a tree, house or hill, or no sun at all.
public enum Light: String, Codable, Sendable {
    case sun, shade, dark

    public var label: String {
        switch self {
        case .sun: "In the sun"
        case .shade: "In the shade"
        case .dark: "Sun is down"
        }
    }
}

public struct RideLight: Codable, Hashable, Sendable {
    /// What there is more of in each part of the ride, for a map of all of it.
    public var overview: [WaySpan<Light>]
    /// Every shadow, for a closer look and to add up.
    public var spans: [WaySpan<Light>]
    public var startTime: Date
    public var text: String
}
