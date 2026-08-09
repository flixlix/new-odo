import Foundation

protocol OdoLocalStore {
    var preferences: OdoPreferences { get set }
    var routes: [OdoLocalRoute] { get set }
    var preview: OdoLoopPreview? { get set }
    var previewMood: OdoMood? { get set }
    var previewStart: OdoStart? { get set }
    func clearMigratedLocalRoutes()
}

final class UserDefaultsLocalStore: OdoLocalStore {
    private let defaults: UserDefaults
    private let preferencesKey = "odo.local.preferences"
    private let routesKey = "odo.local.routes"
    private let previewKey = "odo.local.preview"
    private let previewMoodKey = "odo.local.previewMood"
    private let previewStartKey = "odo.local.previewStart"

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
    }

    var preferences: OdoPreferences {
        get { decode(OdoPreferences.self, key: preferencesKey) ?? .default }
        set { encode(newValue, key: preferencesKey) }
    }

    var routes: [OdoLocalRoute] {
        get { decode([OdoLocalRoute].self, key: routesKey) ?? [] }
        set { encode(newValue, key: routesKey) }
    }

    var preview: OdoLoopPreview? {
        get { decode(OdoLoopPreview.self, key: previewKey) }
        set { encodeOptional(newValue, key: previewKey) }
    }

    var previewMood: OdoMood? {
        get {
            guard let raw = defaults.string(forKey: previewMoodKey) else { return nil }
            return OdoMood(rawValue: raw)
        }
        set { defaults.set(newValue?.rawValue, forKey: previewMoodKey) }
    }

    var previewStart: OdoStart? {
        get { decode(OdoStart.self, key: previewStartKey) }
        set { encodeOptional(newValue, key: previewStartKey) }
    }

    func clearMigratedLocalRoutes() {
        routes = []
    }

    private func encode<T: Encodable>(_ value: T, key: String) {
        defaults.set(try? JSONEncoder().encode(value), forKey: key)
    }

    private func encodeOptional<T: Encodable>(_ value: T?, key: String) {
        if let value {
            encode(value, key: key)
        } else {
            defaults.removeObject(forKey: key)
        }
    }

    private func decode<T: Decodable>(_ type: T.Type, key: String) -> T? {
        guard let data = defaults.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(type, from: data)
    }
}
