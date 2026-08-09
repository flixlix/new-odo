import Foundation

enum OdoGpx {
    static func serialize(
        name: String,
        geometry: OdoGeoJsonLineString,
        elevation: [Double] = []
    ) -> String {
        let points = geometry.coordinates.enumerated().map { index, coordinate -> String in
            let lon = coordinate[0]
            let lat = coordinate[1]
            let ele: String
            if index < elevation.count {
                ele = String(format: "\n        <ele>%.1f</ele>", elevation[index])
            } else {
                ele = ""
            }
            return "      <trkpt lat=\"\(lat)\" lon=\"\(lon)\">\(ele)\n      </trkpt>"
        }.joined(separator: "\n")

        return """
        <?xml version="1.0" encoding="UTF-8"?>
        <gpx version="1.1" creator="odo" xmlns="http://www.topografix.com/GPX/1/1">
          <metadata>
            <name>\(escapeXml(name))</name>
          </metadata>
          <trk>
            <name>\(escapeXml(name))</name>
            <trkseg>
        \(points)
            </trkseg>
          </trk>
        </gpx>
        """
    }

    private static func escapeXml(_ value: String) -> String {
        value
            .replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
            .replacingOccurrences(of: "\"", with: "&quot;")
            .replacingOccurrences(of: "'", with: "&apos;")
    }
}

enum OdoExportPersistFirst {
    static func exportPreview(
        store: OdoLocalStore,
        name: String,
        mood: OdoMood,
        start: OdoStart,
        preview: OdoLoopPreview,
        at: String = ISO8601DateFormatter().string(from: Date())
    ) -> (route: OdoLocalRoute, gpx: String) {
        let route = OdoLocalRoute(
            id: UUID().uuidString,
            name: name,
            favorite: false,
            creationKind: .loop,
            start: start,
            mood: mood,
            lastExportedAt: nil,
            lastExportKind: nil,
            createdAt: at,
            updatedAt: at,
            geometry: preview.geometry,
            elevation: preview.elevation
        )
        var routes = store.routes
        routes.insert(route, at: 0)
        store.routes = routes
        let gpx = OdoGpx.serialize(
            name: route.name,
            geometry: route.geometry,
            elevation: route.elevation
        )
        var exported = route
        exported.lastExportedAt = at
        exported.lastExportKind = .gpx
        exported.updatedAt = at
        routes[0] = exported
        store.routes = routes
        return (exported, gpx)
    }

    static func exportExisting(
        store: OdoLocalStore,
        routeId: String,
        at: String = ISO8601DateFormatter().string(from: Date())
    ) throws -> (route: OdoLocalRoute, gpx: String) {
        var routes = store.routes
        guard let index = routes.firstIndex(where: { $0.id == routeId }) else {
            throw OdoGenerateClientError.unavailable("Route not found")
        }
        let route = routes[index]
        let gpx = OdoGpx.serialize(
            name: route.name,
            geometry: route.geometry,
            elevation: route.elevation
        )
        routes[index].lastExportedAt = at
        routes[index].lastExportKind = .gpx
        routes[index].updatedAt = at
        store.routes = routes
        return (routes[index], gpx)
    }
}
