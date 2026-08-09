import Foundation

@MainActor
final class LocalRiderStore: ObservableObject {
    @Published private(set) var preferences: Preferences
    @Published private(set) var routes: [LocalRoute]
    @Published private(set) var localPreview: (preview: LoopPreview, mood: Mood, start: Start)?

    private let preferencesKey = "odo.local.preferences"
    private let routesKey = "odo.local.routes"
    private let migratedKey = "odo.local.migratedAccountId"
    private let defaults: UserDefaults

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        if let data = defaults.data(forKey: preferencesKey),
           let decoded = try? JSONDecoder().decode(Preferences.self, from: data) {
            preferences = decoded
        } else {
            preferences = .default
        }
        if let data = defaults.data(forKey: routesKey),
           let decoded = try? JSONDecoder().decode([LocalRoute].self, from: data) {
            routes = decoded.sorted { $0.updatedAt > $1.updatedAt }
        } else {
            routes = []
        }
        localPreview = nil
    }

    var hasMigrated: Bool {
        defaults.string(forKey: migratedKey) != nil
    }

    func updatePreferences(_ next: Preferences) {
        preferences = next
        persistPreferences()
    }

    func setPreview(_ preview: LoopPreview, mood: Mood, start: Start) {
        localPreview = (preview, mood, start)
    }

    func clearPreview() {
        localPreview = nil
    }

    @discardableResult
    func savePreviewAsRoute(name: String) throws -> LocalRoute {
        guard let localPreview else {
            throw NSError(
                domain: "odo.local",
                code: 1,
                userInfo: [NSLocalizedDescriptionKey: "No Preview to save"]
            )
        }
        let stamp = ISO8601DateFormatter().string(from: Date())
        let route = LocalRoute(
            id: UUID().uuidString,
            name: name,
            favorite: false,
            creationKind: "loop",
            start: localPreview.start,
            mood: localPreview.mood,
            geometry: localPreview.preview.geometry,
            elevation: localPreview.preview.elevation,
            lastExportedAt: nil,
            lastExportKind: nil,
            createdAt: stamp,
            updatedAt: stamp
        )
        routes.insert(route, at: 0)
        persistRoutes()
        return route
    }

    @discardableResult
    func exportGpxFromPreview(name: String) throws -> (gpx: String, route: LocalRoute) {
        let route = try savePreviewAsRoute(name: name)
        let gpx: String
        do {
            gpx = try GpxExport.toGpx(
                name: route.name,
                geometry: route.geometry,
                elevation: route.elevation
            )
        } catch {
            throw error
        }
        return (gpx, markExported(routeId: route.id))
    }

    @discardableResult
    func exportGpxFromRoute(routeId: String) throws -> (gpx: String, route: LocalRoute) {
        guard let route = routes.first(where: { $0.id == routeId }) else {
            throw NSError(
                domain: "odo.local",
                code: 2,
                userInfo: [NSLocalizedDescriptionKey: "Route not found"]
            )
        }
        let gpx = try GpxExport.toGpx(
            name: route.name,
            geometry: route.geometry,
            elevation: route.elevation
        )
        return (gpx, markExported(routeId: route.id))
    }

    func markMigrated(accountId: String) {
        defaults.set(accountId, forKey: migratedKey)
    }

    func snapshotForMigration() -> (preferences: Preferences, routes: [LocalRoute]) {
        (preferences, routes)
    }

    func replaceWithSynced(preferences: Preferences, routes: [LocalRoute]) {
        self.preferences = preferences
        self.routes = routes.sorted { $0.updatedAt > $1.updatedAt }
        persistPreferences()
        persistRoutes()
    }

    private func markExported(routeId: String) -> LocalRoute {
        let stamp = ISO8601DateFormatter().string(from: Date())
        guard let index = routes.firstIndex(where: { $0.id == routeId }) else {
            fatalError("Route missing after export persist")
        }
        routes[index].lastExportKind = "gpx"
        routes[index].lastExportedAt = stamp
        routes[index].updatedAt = stamp
        persistRoutes()
        return routes[index]
    }

    private func persistPreferences() {
        if let data = try? JSONEncoder().encode(preferences) {
            defaults.set(data, forKey: preferencesKey)
        }
    }

    private func persistRoutes() {
        if let data = try? JSONEncoder().encode(routes) {
            defaults.set(data, forKey: routesKey)
        }
    }
}
