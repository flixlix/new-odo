import Foundation

enum OdoMood: String, Codable, CaseIterable, Identifiable {
    case scenic = "Scenic"
    case quiet = "Quiet"
    case hills = "Hills"
    case easy = "Easy"

    var id: String { rawValue }
}

enum OdoDistanceMode: String, Codable, CaseIterable {
    case short = "Short"
    case standard = "Standard"
    case long = "Long"
    case auto = "Auto"
}

enum OdoBikeStyle: String, Codable, CaseIterable {
    case road = "Road"
    case gravel = "Gravel"
}

enum OdoRouteCreationKind: String, Codable {
    case loop
    case custom
}

enum OdoExportKind: String, Codable {
    case gpx
    case garminCourse = "garmin_course"
    case stravaGuided = "strava_guided"
}

struct OdoStart: Codable, Hashable {
    var latitude: Double
    var longitude: Double
}

struct OdoPreferences: Codable, Equatable {
    var defaultMood: OdoMood
    var distanceMode: OdoDistanceMode
    var bikeStyle: OdoBikeStyle

    static let `default` = OdoPreferences(
        defaultMood: .scenic,
        distanceMode: .auto,
        bikeStyle: .road
    )
}

struct OdoGeoJsonLineString: Codable, Equatable {
    var type: String = "LineString"
    var coordinates: [[Double]]
}

struct OdoLoopPreview: Codable, Equatable {
    var distanceMeters: Double
    var climbMeters: Double
    var durationSeconds: Double
    var geometry: OdoGeoJsonLineString
    var elevation: [Double]
    var seed: String?
    var targetDistanceKm: Double?
    var regionMode: String?
}

struct OdoLocalRoute: Codable, Identifiable, Equatable {
    var id: String
    var name: String
    var favorite: Bool
    var creationKind: OdoRouteCreationKind
    var start: OdoStart
    var mood: OdoMood
    var lastExportedAt: String?
    var lastExportKind: OdoExportKind?
    var createdAt: String
    var updatedAt: String
    var geometry: OdoGeoJsonLineString
    var elevation: [Double]
}

struct OdoAccountSession: Codable, Equatable {
    var accountId: String
    var email: String?
    var accessToken: String
}
