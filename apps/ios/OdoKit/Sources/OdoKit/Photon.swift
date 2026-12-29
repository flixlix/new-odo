import Foundation

/// The place search service. The phone asks it directly, as it does not always answer cloud servers.
/// Its requests carry no token, because it is not part of odo.
struct Photon: Sendable {
    private struct Answer: Decodable {
        var features: [Feature]
    }

    private struct Feature: Decodable {
        struct Geometry: Decodable { var coordinates: [Double] }
        struct Properties: Decodable {
            var name: String?
            var street: String?
            var housenumber: String?
            var city: String?
            var county: String?
            var country: String?
            var osm_key: String?
            var osm_value: String?
        }
        var geometry: Geometry
        var properties: Properties

        var isSettlement: Bool {
            properties.osm_key == "place" && ["city", "town", "village"].contains(properties.osm_value)
        }
    }

    /// Few enough to read while typing.
    private static let shown = 6

    private static let failure = OdoError(
        code: .upstream, message: "Place search is not answering. Try again in a moment."
    )

    /// The tests start the app with a stand-in, as the public service does not always answer them.
    private static var server: URL {
        UserDefaults.standard.string(forKey: "OdoPlaces").flatMap(URL.init(string:))
            ?? URL(string: "https://photon.komoot.io")!
    }

    var session: URLSession

    func places(matching text: String, near: LatLon?) async throws -> [Place] {
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: Self.request(text, near: near))
        } catch let error as URLError where error.code == .cancelled {
            throw CancellationError()
        } catch is URLError {
            throw Self.failure
        }
        guard (response as? HTTPURLResponse)?.statusCode == 200, let places = try? Self.places(from: data) else {
            throw Self.failure
        }
        return places
    }

    static func request(_ text: String, near: LatLon?) -> URLRequest {
        // More than are shown, because the map often has the same place several times.
        var query = [URLQueryItem(name: "limit", value: "15"), URLQueryItem(name: "q", value: text)]
        if let near {
            // About a kilometre is enough to sort by, and does not give away where the rider lives.
            query.append(URLQueryItem(name: "lat", value: Self.coarse(near.lat)))
            query.append(URLQueryItem(name: "lon", value: Self.coarse(near.lon)))
        }
        var request = URLRequest(url: server.appending(path: "api").appending(queryItems: query))
        request.timeoutInterval = 10
        return request
    }

    static func places(from data: Data) throws -> [Place] {
        var seen: Set<String> = []
        let features = try JSONDecoder().decode(Answer.self, from: data).features
        // A town before the stations and bus stops that carry its name.
        let places = (features.filter(\.isSettlement) + features.filter { !$0.isSettlement }).compactMap(place)
        return Array(places.filter { seen.insert($0.label).inserted }.prefix(shown))
    }

    private static func coarse(_ degrees: Double) -> String {
        String(format: "%.2f", locale: Locale(identifier: "en_US_POSIX"), degrees)
    }

    private static func place(_ feature: Feature) -> Place? {
        guard feature.geometry.coordinates.count >= 2 else { return nil }
        let found = feature.properties
        let address = found.street.map { [$0, found.housenumber].compactMap(\.self).joined(separator: " ") }
        let town = found.city ?? found.county
        // A street says little without its town, even where the place is named after the town.
        let street = found.name == nil || address == found.name ? nil : address
        let parts = [found.name ?? address, street, street == nil && town == found.name ? nil : town, found.country]
        let label = parts.compactMap(\.self).filter { !$0.isEmpty }
        return Place(
            lat: feature.geometry.coordinates[1],
            lon: feature.geometry.coordinates[0],
            label: label.isEmpty ? "Unnamed place" : String(label.joined(separator: ", ").prefix(200))
        )
    }
}
