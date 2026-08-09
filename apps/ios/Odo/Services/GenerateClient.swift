import Foundation

struct GenerateClient {
    var baseURL: URL
    var getAccessToken: () async -> String?

    func generate(
        start: Start,
        mood: Mood,
        distanceMode: DistanceMode,
        bikeStyle: BikeStyle
    ) async throws -> LoopPreview {
        guard let token = await getAccessToken() else {
            throw NSError(
                domain: "odo.generate",
                code: 401,
                userInfo: [NSLocalizedDescriptionKey: "Sign in required to generate a Loop."]
            )
        }

        var request = URLRequest(url: baseURL.appending(path: "v1/generate"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.httpBody = try JSONEncoder().encode(
            GenerateBody(
                start: start,
                mood: mood.rawValue,
                distanceMode: distanceMode.rawValue,
                bikeStyle: bikeStyle.rawValue
            )
        )

        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse else {
            throw NSError(
                domain: "odo.generate",
                code: 0,
                userInfo: [NSLocalizedDescriptionKey: "Invalid generate response"]
            )
        }
        guard (200..<300).contains(http.statusCode) else {
            let message = (try? JSONDecoder().decode(APIErrorBody.self, from: data))?.message
                ?? "Generate failed (\(http.statusCode))"
            throw NSError(
                domain: "odo.generate",
                code: http.statusCode,
                userInfo: [NSLocalizedDescriptionKey: message]
            )
        }
        return try JSONDecoder().decode(LoopPreview.self, from: data)
    }
}

private struct GenerateBody: Encodable {
    var start: Start
    var mood: String
    var distanceMode: String
    var bikeStyle: String
}

private struct APIErrorBody: Decodable {
    var message: String
}
