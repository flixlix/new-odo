import Foundation

enum GpxExport {
    static func toGpx(
        name: String,
        geometry: GeoJsonLineString,
        elevation: [Double] = []
    ) throws -> String {
        guard !geometry.coordinates.isEmpty else {
            throw NSError(
                domain: "odo.gpx",
                code: 1,
                userInfo: [NSLocalizedDescriptionKey: "GPX requires at least one trackpoint"]
            )
        }

        let points = geometry.coordinates.enumerated().map { index, coordinate -> String in
            let lon = coordinate[0]
            let lat = coordinate[1]
            let ele: String
            if index < elevation.count {
                ele = String(format: "\n        <ele>%.1f</ele>", elevation[index])
            } else {
                ele = ""
            }
            return """
                  <trkpt lat="\(lat)" lon="\(lon)">\(ele)
                  </trkpt>
            """
        }

        return """
        <?xml version="1.0" encoding="UTF-8"?>
        <gpx version="1.1" creator="odo" xmlns="http://www.topografix.com/GPX/1/1">
          <metadata>
            <name>\(escapeXml(name))</name>
          </metadata>
          <trk>
            <name>\(escapeXml(name))</name>
            <trkseg>
        \(points.joined(separator: "\n"))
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
