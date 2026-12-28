import Foundation

public enum Format {
    public static func duration(_ seconds: Double) -> String {
        let minutes = max(1, Int((seconds / 60).rounded()))
        let (hours, rest) = minutes.quotientAndRemainder(dividingBy: 60)
        if hours == 0 { return "\(minutes) min" }
        return rest == 0 ? "\(hours) h" : "\(hours) h \(rest) min"
    }

    /// Below ten kilometres the first decimal matters.
    public static func kilometres(_ metres: Double) -> String {
        let kilometres = metres / 1000
        if kilometres >= 10 { return String(Int(kilometres.rounded())) }
        let tenths = Int((kilometres * 10).rounded())
        return tenths % 10 == 0 ? String(tenths / 10) : "\(tenths / 10).\(tenths % 10)"
    }

    public static func distance(_ metres: Double) -> String {
        metres < 1000 ? "\(Int((metres / 10).rounded()) * 10) m" : "\(kilometres(metres)) km"
    }

    /// A point along the way, always to the hundred metres.
    public static func mark(_ metres: Double) -> String {
        "\((metres / 1000).formatted(.number.precision(.fractionLength(1)).locale(Locale(identifier: "en_US")))) km"
    }

    /// The end of an axis, which gives the numbers before it their unit.
    public static func end(_ metres: Double) -> String {
        let digits = metres < 20_000 ? 1 : 0
        let km = (metres / 1000).formatted(
            .number.precision(.fractionLength(0...digits)).locale(Locale(identifier: "en_US"))
        )
        return "\(km) km"
    }

    public static func range(_ stretch: Stretch) -> String {
        let (from, to) = (kilometres(stretch.from), kilometres(stretch.to))
        return from == to ? "at \(from) km" : "\(from)–\(to) km"
    }

    public static func metres(_ metres: Double) -> String { "\(Int(metres.rounded())) m" }

    /// In km/h.
    public static func speed(_ speed: Double) -> String { "\(Int(speed.rounded())) km/h" }

    public static func percent(_ share: Double) -> String {
        share > 0 && share < 0.01 ? "<1%" : "\(Int((share * 100).rounded()))%"
    }

    /// The full hour, for columns of a forecast.
    public static func hour(_ time: Date, calendar: Calendar = .current) -> String {
        "\(padded(calendar.component(.hour, from: time))):00"
    }

    public static func clock(_ time: Date, calendar: Calendar = .current) -> String {
        let parts = calendar.dateComponents([.hour, .minute], from: time)
        return "\(padded(parts.hour ?? 0)):\(padded(parts.minute ?? 0))"
    }

    private static func padded(_ value: Int) -> String { value < 10 ? "0\(value)" : "\(value)" }

    /// Like "Today, 15:05" or "Sat 9 May, 15:05". The year only shows when it is another one.
    public static func start(_ time: Date, now: Date = .now, calendar: Calendar = .current) -> String {
        let days = calendar.dateComponents(
            [.day], from: calendar.startOfDay(for: now), to: calendar.startOfDay(for: time)
        ).day
        let day =
            switch days {
            case 0: "Today"
            case 1: "Tomorrow"
            default: date(time, withYear: !calendar.isDate(time, equalTo: now, toGranularity: .year), calendar: calendar)
            }
        return "\(day), \(clock(time, calendar: calendar))"
    }

    private static func date(_ time: Date, withYear: Bool, calendar: Calendar) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_GB")
        formatter.calendar = calendar
        formatter.timeZone = calendar.timeZone
        formatter.dateFormat = withYear ? "EEE d MMM yyyy" : "EEE d MMM"
        return formatter.string(from: time)
    }
}

extension Difficulty {
    public var label: String { rawValue.capitalized }
}

extension Terrain {
    public var label: String { rawValue.capitalized }
}

extension RoadType {
    public var label: String { self == .countryRoad ? "Country road" : rawValue.capitalized }
}

extension RiderLevel {
    public var label: String {
        switch self {
        case .beginner: "Just starting"
        case .intermediate: "Regular"
        case .advanced: "Sporty"
        case .expert: "Expert"
        }
    }

    public var hint: String {
        switch self {
        case .beginner: "I ride now and then"
        case .intermediate: "I ride most weeks"
        case .advanced: "I train and like long days"
        case .expert: "I race, or could"
        }
    }
}

extension Bike {
    public var label: String { self == .ebike ? "E-bike" : rawValue.capitalized }
}

extension Bike {
    public var hint: String {
        switch self {
        case .road: "Light, fast and on tarmac"
        case .gravel: "Tarmac and forest tracks alike"
        case .mountain: "Trails, roots and steep bits"
        case .city: "Upright, for getting around"
        case .ebike: "With a little help uphill"
        }
    }
}

extension Priority {
    public var label: String { self == .cafes ? "Café stops" : rawValue.capitalized }
}

extension Avoidance {
    public var label: String { rawValue.capitalized }
}

extension Elevation {
    public var label: String { rawValue.capitalized }
}

extension RideWishes {
    /// What tells one profile from another, like "2 h · Hilly · Café".
    public var summary: String {
        let long =
            switch length {
            case .distance(let km): "\(Int(km)) km"
            case .duration(let minutes): Format.duration(Double(minutes) * 60)
            }
        let climbing = elevation == .max ? "Max climbing" : elevation.label
        return ([long, climbing] + (stop == .none ? [] : [stop.label])).joined(separator: " · ")
    }
}

extension Direction {
    public var label: String { self == .any ? "Any" : rawValue.uppercased() }
}

extension SurfacePreference {
    public var label: String { rawValue.capitalized }
}

extension StopWish {
    public var label: String {
        switch self {
        case .none: "No stop"
        case .swim: "Swim"
        case .cafe: "Café"
        case .viewpoint: "Viewpoint"
        case .water: "Drinking water"
        }
    }

    /// The break itself, not the wish for one.
    public var stopName: String {
        switch self {
        case .swim: "Swim stop"
        case .cafe: "Café stop"
        case .none, .viewpoint, .water: label
        }
    }
}

extension FeedbackTag {
    public var label: String { self == .quiet ? "Quiet roads" : rawValue.capitalized }
}

extension HazardKind {
    public var label: String {
        switch self {
        case .blocked: "The way is blocked"
        case .construction: "Construction"
        case .hazard: "Something dangerous"
        }
    }
}

extension Turn {
    public var text: String {
        if let exit {
            let ordinals = ["", "first", "second", "third", "fourth", "fifth", "sixth"]
            return "Take the \(ordinals.indices.contains(exit) ? ordinals[exit] : "\(exit)th") exit"
        }
        return switch kind {
        case .left: "Turn left"
        case .right: "Turn right"
        case .slightLeft: "Keep left"
        case .slightRight: "Keep right"
        case .sharpLeft: "Turn sharp left"
        case .sharpRight: "Turn sharp right"
        case .straight: "Go straight on"
        case .uTurn: "Turn around"
        case .roundabout: "Enter the roundabout"
        }
    }
}
