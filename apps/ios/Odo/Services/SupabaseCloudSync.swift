import Foundation

struct SupabaseCloudSync: CloudRouteSyncing {
    var supabaseURL: URL
    var anonKey: String
    var accessToken: () async -> String?

    func migrate(preferences: Preferences, routes: [LocalRoute]) async throws -> (
        preferences: Preferences,
        routes: [LocalRoute]
    ) {
        let token = try await requireToken()
        let riderId = try await ensureRider(token: token)
        try await upsertPreferences(preferences, riderId: riderId, token: token)
        var uploaded: [LocalRoute] = []
        for route in routes {
            uploaded.append(try await uploadRoute(route, riderId: riderId, token: token))
        }
        return (preferences, uploaded)
    }

    func pullLibrary() async throws -> (preferences: Preferences, routes: [LocalRoute]) {
        let token = try await requireToken()
        let riderId = try await ensureRider(token: token)
        let preferences = try await fetchPreferences(riderId: riderId, token: token)
        let routes = try await fetchRoutes(riderId: riderId, token: token)
        return (preferences, routes)
    }

    private func requireToken() async throws -> String {
        guard let token = await accessToken() else {
            throw NSError(
                domain: "odo.sync",
                code: 401,
                userInfo: [NSLocalizedDescriptionKey: "Account session required"]
            )
        }
        return token
    }

    private func ensureRider(token: String) async throws -> String {
        let userId = try await fetchUserId(token: token)
        var request = authorizedRequest(
            path: "rest/v1/riders",
            token: token,
            method: "POST"
        )
        request.setValue("resolution=ignore-duplicates", forHTTPHeaderField: "Prefer")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["id": userId])
        _ = try await send(request)
        return userId
    }

    private func upsertPreferences(
        _ preferences: Preferences,
        riderId: String,
        token: String
    ) async throws {
        var request = authorizedRequest(
            path: "rest/v1/preferences",
            token: token,
            method: "POST"
        )
        request.setValue("resolution=merge-duplicates,return=representation", forHTTPHeaderField: "Prefer")
        request.httpBody = try JSONSerialization.data(withJSONObject: [
            "rider_id": riderId,
            "default_mood": preferences.defaultMood.rawValue,
            "distance_mode": preferences.distanceMode.rawValue,
            "bike_style": preferences.bikeStyle.rawValue,
        ])
        _ = try await send(request)
    }

    private func uploadRoute(
        _ route: LocalRoute,
        riderId: String,
        token: String
    ) async throws -> LocalRoute {
        let geometryPath = "\(riderId)/\(route.id).json"
        try await uploadGeometry(route, path: geometryPath, token: token)

        var request = authorizedRequest(
            path: "rest/v1/routes",
            token: token,
            method: "POST"
        )
        request.setValue("return=representation", forHTTPHeaderField: "Prefer")
        request.httpBody = try JSONSerialization.data(withJSONObject: [
            "id": route.id,
            "rider_id": riderId,
            "name": route.name,
            "favorite": route.favorite,
            "creation_kind": route.creationKind,
            "start_latitude": route.start.latitude,
            "start_longitude": route.start.longitude,
            "mood": route.mood.rawValue,
            "geometry_path": geometryPath,
            "last_exported_at": route.lastExportedAt as Any,
            "last_export_kind": route.lastExportKind as Any,
        ])
        _ = try await send(request)
        return route
    }

    private func uploadGeometry(_ route: LocalRoute, path: String, token: String) async throws {
        var request = URLRequest(
            url: supabaseURL.appending(path: "storage/v1/object/route-geometry/\(path)")
        )
        request.httpMethod = "POST"
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("true", forHTTPHeaderField: "x-upsert")
        let payload: [String: Any] = [
            "type": "Feature",
            "geometry": [
                "type": "LineString",
                "coordinates": route.geometry.coordinates,
            ],
            "properties": [
                "elevation": route.elevation,
            ],
        ]
        request.httpBody = try JSONSerialization.data(withJSONObject: payload)
        _ = try await send(request)
    }

    private func fetchPreferences(riderId: String, token: String) async throws -> Preferences {
        var request = authorizedRequest(
            path: "rest/v1/preferences?rider_id=eq.\(riderId)&select=*",
            token: token,
            method: "GET"
        )
        let data = try await send(request)
        guard
            let rows = try JSONSerialization.jsonObject(with: data) as? [[String: Any]],
            let row = rows.first,
            let mood = row["default_mood"] as? String,
            let distance = row["distance_mode"] as? String,
            let bike = row["bike_style"] as? String,
            let decodedMood = Mood(rawValue: mood),
            let decodedDistance = DistanceMode(rawValue: distance),
            let decodedBike = BikeStyle(rawValue: bike)
        else {
            return .default
        }
        return Preferences(
            defaultMood: decodedMood,
            distanceMode: decodedDistance,
            bikeStyle: decodedBike
        )
    }

    private func fetchRoutes(riderId: String, token: String) async throws -> [LocalRoute] {
        var request = authorizedRequest(
            path: "rest/v1/routes?rider_id=eq.\(riderId)&select=*&order=updated_at.desc",
            token: token,
            method: "GET"
        )
        let data = try await send(request)
        guard let rows = try JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
            return []
        }
        var routes: [LocalRoute] = []
        for row in rows {
            guard
                let id = row["id"] as? String,
                let name = row["name"] as? String,
                let favorite = row["favorite"] as? Bool,
                let creationKind = row["creation_kind"] as? String,
                let lat = row["start_latitude"] as? Double,
                let lon = row["start_longitude"] as? Double,
                let moodRaw = row["mood"] as? String,
                let mood = Mood(rawValue: moodRaw),
                let geometryPath = row["geometry_path"] as? String,
                let createdAt = row["created_at"] as? String,
                let updatedAt = row["updated_at"] as? String
            else {
                continue
            }
            let geometry = try await downloadGeometry(path: geometryPath, token: token)
            routes.append(
                LocalRoute(
                    id: id,
                    name: name,
                    favorite: favorite,
                    creationKind: creationKind,
                    start: Start(latitude: lat, longitude: lon),
                    mood: mood,
                    geometry: geometry.geometry,
                    elevation: geometry.elevation,
                    lastExportedAt: row["last_exported_at"] as? String,
                    lastExportKind: row["last_export_kind"] as? String,
                    createdAt: createdAt,
                    updatedAt: updatedAt
                )
            )
        }
        return routes
    }

    private func downloadGeometry(path: String, token: String) async throws -> (
        geometry: GeoJsonLineString,
        elevation: [Double]
    ) {
        var request = URLRequest(
            url: supabaseURL.appending(path: "storage/v1/object/route-geometry/\(path)")
        )
        request.httpMethod = "GET"
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        let data = try await send(request)
        let json = try JSONSerialization.jsonObject(with: data) as? [String: Any]
        let geometryJson = json?["geometry"] as? [String: Any]
        let coordinates = geometryJson?["coordinates"] as? [[Double]] ?? []
        let elevation = (json?["properties"] as? [String: Any])?["elevation"] as? [Double] ?? []
        return (GeoJsonLineString(coordinates: coordinates), elevation)
    }

    private func fetchUserId(token: String) async throws -> String {
        var request = URLRequest(url: supabaseURL.appending(path: "auth/v1/user"))
        request.httpMethod = "GET"
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        let data = try await send(request)
        guard
            let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
            let id = json["id"] as? String
        else {
            throw NSError(
                domain: "odo.sync",
                code: 401,
                userInfo: [NSLocalizedDescriptionKey: "Could not resolve Account"]
            )
        }
        return id
    }

    private func authorizedRequest(path: String, token: String, method: String) -> URLRequest {
        var request = URLRequest(url: supabaseURL.appending(path: path))
        if path.contains("?") {
            request = URLRequest(url: URL(string: supabaseURL.absoluteString + "/" + path)!)
        }
        request.httpMethod = method
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        return request
    }

    private func send(_ request: URLRequest) async throws -> Data {
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            throw NSError(
                domain: "odo.sync",
                code: code,
                userInfo: [NSLocalizedDescriptionKey: "Sync request failed (\(code))"]
            )
        }
        return data
    }
}
