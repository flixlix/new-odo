/// The average odo expects of riders who have not said how fast they are.
/// The numbers are those of `packages/engine/src/effort.ts`, and `PaceTests` compares the results.
public enum Pace {
    public static let range = 8.0...45.0

    public static func expected(level: RiderLevel, bike: Bike) -> Double {
        let flat: Double = switch level {
        case .beginner: 17
        case .intermediate: 21
        case .advanced: 26
        case .expert: 31
        }
        let factor: Double = switch bike {
        case .road: 1.1
        case .gravel: 1
        case .ebike: 1.05
        case .mountain, .city: 0.86
        }
        let climbing: Double = switch level {
        case .beginner: 380
        case .intermediate: 600
        case .advanced: 850
        case .expert: 1150
        }
        let rolling = 1 / (flat * factor * 0.96)
        let climbs = 5 / (climbing * (bike == .ebike ? 1.9 : 1)) * 0.45
        return 1 / (rolling + climbs)
    }
}

extension Rider {
    /// In km/h, their own number or what odo expects.
    public var pace: Double { averageSpeed ?? Pace.expected(level: level, bike: bike) }
}

extension RideWishes {
    /// What odo weighs while it searches, from the wishes of this very ride.
    public var searchPhrases: [String] {
        var phrases = ["Trying a few loops"]
        switch stop {
        case .none: break
        case .swim: phrases.append("Looking for a place to swim")
        case .cafe: phrases.append("Looking for a good café")
        case .viewpoint: phrases.append("Looking for a view")
        case .water: phrases.append("Looking for drinking water")
        }
        switch elevation {
        case .flat: phrases.append("Going around the hills")
        case .rolling: phrases.append("Mixing in a few bumps")
        case .hilly: phrases.append("Adding some hills")
        case .max: phrases.append("Picking the big climbs")
        }
        if quiet { phrases.append("Avoiding busy roads") }
        switch length {
        case .duration(let minutes): phrases.append("Fitting it into \(Format.duration(Double(minutes) * 60))")
        case .distance(let km): phrases.append("Making it \(Int(km)) km")
        }
        return phrases
    }
}
