import CoreLocation
import OdoKit

enum Location {
    enum Failure: LocalizedError {
        case denied, missing

        var errorDescription: String? {
            switch self {
            case .denied: "odo may not use your location. You can allow it in Settings, or search for a place."
            case .missing: "odo could not find your location. Search for a place instead."
            }
        }
    }

    /// Where the rider is right now. Asks for permission the first time.
    static func current() async throws -> LatLon {
        let session = CLServiceSession(authorization: .whenInUse)
        defer { session.invalidate() }
        for try await update in CLLocationUpdate.liveUpdates() {
            if update.authorizationDenied || update.authorizationDeniedGlobally { throw Failure.denied }
            if update.locationUnavailable { throw Failure.missing }
            if let location = update.location, location.horizontalAccuracy < 200 {
                return LatLon(location.coordinate)
            }
        }
        throw Failure.missing
    }
}
