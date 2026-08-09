import Foundation

struct OdoGenerateRequest: Encodable {
    var start: OdoStart
    var mood: OdoMood
    var distanceMode: OdoDistanceMode
    var bikeStyle: OdoBikeStyle
}

enum OdoGenerateClientError: Error, LocalizedError {
    case unauthorized
    case rateLimited
    case dependencyDown
    case unavailable(String)
    case transport(String)

    var errorDescription: String? {
        switch self {
        case .unauthorized: return "Sign in required to generate."
        case .rateLimited: return "Too many generates — try again shortly."
        case .dependencyDown: return "Generation is temporarily down."
        case .unavailable(let message): return message
        case .transport(let message): return message
        }
    }
}

protocol OdoGenerateClienting {
    func generate(_ request: OdoGenerateRequest, accessToken: String) async throws -> OdoLoopPreview
}

final class OdoGenerateClient: OdoGenerateClienting {
    private let baseURL: URL
    private let session: URLSession

    init(baseURL: URL, session: URLSession = .shared) {
        self.baseURL = baseURL
        self.session = session
    }

    func generate(_ request: OdoGenerateRequest, accessToken: String) async throws -> OdoLoopPreview {
        var urlRequest = URLRequest(url: baseURL.appendingPathComponent("v1/generate"))
        urlRequest.httpMethod = "POST"
        urlRequest.setValue("application/json", forHTTPHeaderField: "content-type")
        urlRequest.setValue("Bearer \(accessToken)", forHTTPHeaderField: "authorization")
        urlRequest.httpBody = try JSONEncoder().encode(request)

        let (data, response) = try await session.data(for: urlRequest)
        guard let http = response as? HTTPURLResponse else {
            throw OdoGenerateClientError.transport("Invalid response")
        }
        switch http.statusCode {
        case 200:
            return try JSONDecoder().decode(OdoLoopPreview.self, from: data)
        case 401:
            throw OdoGenerateClientError.unauthorized
        case 429:
            throw OdoGenerateClientError.rateLimited
        case 503:
            throw OdoGenerateClientError.dependencyDown
        default:
            let message = String(data: data, encoding: .utf8) ?? "Generate failed"
            throw OdoGenerateClientError.unavailable(message)
        }
    }
}
