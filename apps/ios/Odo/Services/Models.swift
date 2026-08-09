import Foundation

enum Mood: String, Codable, CaseIterable, Identifiable {
    case scenic = "Scenic"
    case quiet = "Quiet"
    case hills = "Hills"
    case easy = "Easy"

    var id: String { rawValue }
}

enum DistanceMode: String, Codable, CaseIterable {
    case short = "Short"
    case standard = "Standard"
    case long = "Long"
    case auto = "Auto"
}

enum BikeStyle: String, Codable, CaseIterable {
    case road = "Road"
    case gravel = "Gravel"
}

struct Start: Codable, Equatable {
    var latitude: Double
    var longitude: Double
}

struct Preferences: Codable, Equatable {
    var defaultMood: Mood
    var distanceMode: DistanceMode
    var bikeStyle: BikeStyle

    static let `default` = Preferences(
        defaultMood: .scenic,
        distanceMode: .auto,
        bikeStyle: .road
    )
}

struct GeoJsonLineString: Codable, Equatable {
    var type: String = "LineString"
    var coordinates: [[Double]]
}

struct LoopPreview: Codable, Equatable {
    var distanceMeters: Double
    var climbMeters: Double
    var durationSeconds: Double
    var geometry: GeoJsonLineString
    var elevation: [Double]
    var softDegradeReason: String?
    var seed: String
    var targetDistanceKm: Double
    var regionMode: String
}

struct LocalRoute: Codable, Identifiable, Equatable {
    var id: String
    var name: String
    var favorite: Bool
    var creationKind: String
    var start: Start
    var mood: Mood
    var geometry: GeoJsonLineString
    var elevation: [Double]
    var lastExportedAt: String?
    var lastExportKind: String?
    var createdAt: String
    var updatedAt: String
}

struct AccountSession: Equatable {
    var accountId: String
    var email: String?
}

struct AuthResult {
    var error: String?
}
