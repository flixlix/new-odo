import Foundation

public enum Format {
    public static func duration(_ seconds: Double) -> String {
        let minutes = max(1, Int((seconds / 60).rounded()))
        let (hours, rest) = minutes.quotientAndRemainder(dividingBy: 60)
        if hours == 0 { return "\(minutes) m" }
        return rest == 0 ? "\(hours) h" : "\(hours) h \(rest) m"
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

    public static func range(_ stretch: Stretch) -> String {
        "\(kilometres(stretch.from))–\(kilometres(stretch.to)) km"
    }

    public static func metres(_ metres: Double) -> String { "\(Int(metres.rounded())) m" }

    /// In km/h.
    public static func speed(_ speed: Double) -> String { "\(Int(speed.rounded())) km/h" }

    public static func percent(_ share: Double) -> String {
        share > 0 && share < 0.01 ? "<1 %" : "\(Int((share * 100).rounded())) %"
    }

    public static func hour(_ time: Date, calendar: Calendar = .current) -> String {
        "\(calendar.component(.hour, from: time)) h"
    }

    public static func clock(_ time: Date, calendar: Calendar = .current) -> String {
        let parts = calendar.dateComponents([.hour, .minute], from: time)
        let minute = parts.minute ?? 0
        return "\(parts.hour ?? 0):\(minute < 10 ? "0" : "")\(minute)"
    }

    /// Like "June 25, 2025, 15:05".
    public static func start(_ time: Date) -> String {
        let day = time.formatted(
            Date.FormatStyle(locale: Locale(identifier: "en_US")).month(.wide).day().year()
        )
        return "\(day), \(clock(time))"
    }
}

extension Difficulty {
    public var label: String { rawValue.capitalized }
}

extension Terrain {
    public var label: String { rawValue.capitalized }
}

extension RoadType {
    public var label: String { self == .countryRoad ? "Country Road" : rawValue.capitalized }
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

extension Priority {
    public var label: String { self == .cafes ? "Café stops" : rawValue.capitalized }
}

extension Avoidance {
    public var label: String { rawValue.capitalized }
}

extension Elevation {
    public var label: String { rawValue.capitalized }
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
        case .swim: "Go for a swim"
        case .cafe: "Café"
        case .viewpoint: "Viewpoint"
        case .water: "Drinking water"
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
