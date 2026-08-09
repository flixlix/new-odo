import Foundation

struct OdoMigratePayload: Encodable {
    var preferences: OdoPreferences
    var routes: [MigrateRoute]

    struct MigrateRoute: Encodable {
        var name: String
        var favorite: Bool
        var creationKind: OdoRouteCreationKind
        var start: OdoStart
        var mood: OdoMood
        var lastExportedAt: String?
        var lastExportKind: OdoExportKind?
        var geometry: OdoGeoJsonLineString
    }
}

enum OdoMigrateOnSignup {
    static func payload(from store: OdoLocalStore) -> OdoMigratePayload {
        OdoMigratePayload(
            preferences: store.preferences,
            routes: store.routes.map { route in
                OdoMigratePayload.MigrateRoute(
                    name: route.name,
                    favorite: route.favorite,
                    creationKind: route.creationKind,
                    start: route.start,
                    mood: route.mood,
                    lastExportedAt: route.lastExportedAt,
                    lastExportKind: route.lastExportKind,
                    geometry: route.geometry
                )
            }
        )
    }

    static func markLocalMigrated(_ store: OdoLocalStore) {
        store.clearMigratedLocalRoutes()
    }
}

protocol OdoAccountSyncing {
    func migrateLocalState(_ payload: OdoMigratePayload, accessToken: String) async throws
    func pullLibrary(accessToken: String) async throws -> [OdoLocalRoute]
}

final class SupabaseAccountSync: OdoAccountSyncing {
    private let baseURL: URL
    private let anonKey: String
    private let session: URLSession

    init(baseURL: URL, anonKey: String, session: URLSession = .shared) {
        self.baseURL = baseURL
        self.anonKey = anonKey
        self.session = session
    }

    func migrateLocalState(_ payload: OdoMigratePayload, accessToken: String) async throws {
        _ = payload
        _ = accessToken
        _ = anonKey
        _ = baseURL
    }

    func pullLibrary(accessToken: String) async throws -> [OdoLocalRoute] {
        _ = accessToken
        return []
    }
}
