import Foundation

public struct OdoError: LocalizedError, Equatable, Sendable {
    public enum Code: String, Sendable {
        case invalid, unauthorized, upstream, `internal`
        case notFound = "not_found"
        case noRoute = "no_route"
        case tooMany = "too_many"
        case offline
    }

    public var code: Code
    public var message: String

    public var errorDescription: String? { message }
}

/// Talks to the odo API. The token comes from outside, so that signing in and out needs no new client.
public struct OdoClient: Sendable {
    private struct Failure: Decodable {
        struct Detail: Decodable {
            var code: String
            var message: String
        }
        var error: Detail
    }

    private struct AuthFailure: Decodable {
        var code: String?
        var message: String?
    }

    private struct Session: Decodable { var token: String }
    private struct Empty: Codable {}
    private struct Suggest: Encodable {
        var refresh: Bool
        var start: LatLon
        var startTime: Date
    }
    private struct Shared: Decodable { var path: String }

    public let baseURL: URL
    private let token: @Sendable () -> String?
    private let session: URLSession

    public init(baseURL: URL, session: URLSession = .odo, token: @escaping @Sendable () -> String?) {
        self.baseURL = baseURL
        self.session = session
        self.token = token
    }

    // MARK: Account

    public func signUp(name: String, email: String, password: String) async throws -> String {
        try await authenticate("sign-up/email", ["name": name, "email": email, "password": password])
    }

    public func signIn(email: String, password: String) async throws -> String {
        try await authenticate("sign-in/email", ["email": email, "password": password])
    }

    public func signOut() async throws {
        _ = try await data("POST", "auth/sign-out", body: Empty())
    }

    public func deleteAccount(password: String) async throws {
        _ = try await data("POST", "auth/delete-user", body: ["password": password])
    }

    private func authenticate(_ path: String, _ body: [String: String]) async throws -> String {
        let answer: Session = try await send("POST", "auth/\(path)", body: body)
        return answer.token
    }

    // MARK: Rider and profiles

    public func rider() async throws -> Rider { try await get("rider") }

    public func update(_ update: RiderUpdate) async throws -> Rider {
        try await send("PATCH", "rider", body: update)
    }

    public func finish(_ onboarding: Onboarding) async throws -> Rider {
        try await send("POST", "rider/onboarding", body: onboarding)
    }

    public func profiles() async throws -> [RouteProfile] { try await get("profiles") }

    public func save(_ profile: RouteProfileInput, id: String?) async throws -> RouteProfile {
        if let id {
            return try await send("PUT", "profiles/\(id)", body: profile)
        }
        return try await send("POST", "profiles", body: profile)
    }

    public func deleteProfile(_ id: String) async throws {
        _ = try await data("DELETE", "profiles/\(id)")
    }

    // MARK: Routes

    /// Tells every step of a search as it happens.
    public typealias Watcher = @Sendable (SearchStep) async -> Void

    public func suggestion(
        profile: String, start: LatLon, refresh: Bool, onStep: Watcher
    ) async throws -> Route {
        let body = Suggest(refresh: refresh, start: start, startTime: .now)
        return try await search("profiles/\(profile)/suggestion", body: body, onStep: onStep)
    }

    public func generate(_ input: GenerateInput, onStep: Watcher) async throws -> Route {
        try await search("routes", body: input, onStep: onStep)
    }

    public func savedRoutes() async throws -> [RouteSummary] { try await get("routes") }

    public func route(_ id: String) async throws -> Route { try await get("routes/\(id)") }

    public func update(route id: String, _ update: RouteUpdate) async throws -> Route {
        try await send("PATCH", "routes/\(id)", body: update)
    }

    public func reroute(_ id: String, _ input: RerouteInput) async throws -> Route {
        try await send("POST", "routes/\(id)/reroute", body: input)
    }

    public func conditions(route id: String, startTime: Date) async throws -> Conditions {
        try await get("routes/\(id)/conditions", query: ["startTime": Wire.string(from: startTime)])
    }

    /// Sun and shade along the ride, or `nil` where the heights of trees are not known.
    public func light(route id: String, startTime: Date) async throws -> RideLight? {
        try await get("routes/\(id)/light", query: ["startTime": Wire.string(from: startTime)])
    }

    public func photos(route id: String) async throws -> [Photo] { try await get("routes/\(id)/photos") }

    public func gpx(route id: String) async throws -> Data { try await data("GET", "routes/\(id)/gpx") }

    /// A public link to the route, for anyone.
    public func share(route id: String) async throws -> URL {
        let shared: Shared = try await send("POST", "routes/\(id)/share", body: Empty())
        return resolve(shared.path)
    }

    // MARK: Places and community

    public func places(matching text: String, near: LatLon?) async throws -> [Place] {
        try await Photon(session: session).places(matching: text, near: near)
    }

    public func share(_ photo: PhotoInput) async throws {
        _ = try await data("POST", "photos", body: photo)
    }

    public func report(_ hazard: HazardInput) async throws {
        _ = try await data("POST", "hazards", body: hazard)
    }

    public func send(_ feedback: FeedbackInput) async throws -> Rider {
        try await send("POST", "feedback", body: feedback)
    }

    /// Photos of odo riders come with a path, those of other services with a full address.
    public func resolve(_ address: String) -> URL {
        URL(string: address, relativeTo: baseURL)?.absoluteURL ?? baseURL
    }

    // MARK: Transport

    private func get<Answer: Decodable>(_ path: String, query: [String: String] = [:]) async throws -> Answer {
        try Wire.decoder.decode(Answer.self, from: await data("GET", path, query: query))
    }

    private func send<Answer: Decodable>(
        _ method: String, _ path: String, body: some Encodable & Sendable
    ) async throws -> Answer {
        try Wire.decoder.decode(Answer.self, from: await data(method, path, body: body))
    }

    private func data(_ method: String, _ path: String, query: [String: String] = [:]) async throws -> Data {
        try await perform(request(method, path, query: query))
    }

    private func data(_ method: String, _ path: String, body: some Encodable & Sendable) async throws -> Data {
        try await perform(request(method, path, body: body))
    }

    /// One line of JSON for every step, and the ride in the last one.
    private func search(_ path: String, body: some Encodable & Sendable, onStep: Watcher) async throws -> Route {
        var request = try request("POST", path, body: body)
        request.setValue(Self.news, forHTTPHeaderField: "Accept")
        do {
            let (bytes, response) = try await session.bytes(for: request)
            guard response.mimeType == Self.news else {
                var data = Data()
                for try await byte in bytes { data.append(byte) }
                return try Wire.decoder.decode(Route.self, from: Self.checked(data, response))
            }
            for try await line in bytes.lines {
                switch try Wire.decoder.decode(SearchNews.self, from: Data(line.utf8)) {
                case .step(let step): await onStep(step)
                case .done(let route): return route
                case .failed(let error): throw error
                }
            }
        } catch let error as URLError {
            throw Self.explained(error)
        }
        throw OdoError(code: .internal, message: "Something went wrong on our side.")
    }

    private static let news = "application/x-ndjson"

    private func request(_ method: String, _ path: String, body: some Encodable) throws -> URLRequest {
        var request = request(method, path)
        request.httpBody = try Wire.encoder.encode(body)
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        return request
    }

    func request(_ method: String, _ path: String, query: [String: String] = [:]) -> URLRequest {
        var url = baseURL.appending(path: "api/\(path)")
        if !query.isEmpty {
            // A plain "+" would arrive as a space, and times carry one in their offset.
            var parts = URLComponents(url: url, resolvingAgainstBaseURL: false)
            var allowed = CharacterSet.urlQueryAllowed
            allowed.remove(charactersIn: "+&=")
            parts?.percentEncodedQueryItems = query.sorted { $0.key < $1.key }.map { name, value in
                URLQueryItem(name: name, value: value.addingPercentEncoding(withAllowedCharacters: allowed))
            }
            url = parts?.url ?? url
        }
        var request = URLRequest(url: url)
        request.httpMethod = method
        // The API accepts account changes only from its own address.
        request.setValue(origin, forHTTPHeaderField: "Origin")
        if let token = token() {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        return request
    }

    private var origin: String {
        let port = baseURL.port.map { ":\($0)" } ?? ""
        return "\(baseURL.scheme ?? "https")://\(baseURL.host() ?? "")\(port)"
    }

    private func perform(_ request: URLRequest) async throws -> Data {
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch let error as URLError {
            throw Self.explained(error)
        }
        return try Self.checked(data, response)
    }

    private static func explained(_ error: URLError) -> any Error {
        error.code == .cancelled
            ? CancellationError()
            : OdoError(code: .offline, message: "odo is not reachable. Check your connection.")
    }

    private static func checked(_ data: Data, _ response: URLResponse) throws -> Data {
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else { throw error(from: data, status: status) }
        return data
    }

    static func error(from data: Data, status: Int) -> OdoError {
        if let failure = try? Wire.decoder.decode(Failure.self, from: data) {
            return OdoError(code: .init(rawValue: failure.error.code) ?? .internal, message: failure.error.message)
        }
        let failure = try? Wire.decoder.decode(AuthFailure.self, from: data)
        let message = friendly[failure?.code ?? ""] ?? failure?.message
        guard status < 500, let message else {
            return OdoError(code: .internal, message: "Something went wrong on our side.")
        }
        return OdoError(code: .invalid, message: message)
    }

    private static let friendly = [
        "INVALID_EMAIL_OR_PASSWORD": "That email and password do not match.",
        "INVALID_PASSWORD": "That password is not right.",
        "PASSWORD_TOO_SHORT": "Use at least 8 characters.",
        "USER_ALREADY_EXISTS": "There is already an account with this email. Sign in instead.",
        "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL": "There is already an account with this email. Sign in instead.",
    ]
}

extension URLSession {
    /// No cookies and no cache: the token in the keychain is the only thing that signs a rider in.
    public static let odo: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpCookieStorage = nil
        configuration.httpShouldSetCookies = false
        configuration.timeoutIntervalForRequest = 60
        return URLSession(configuration: configuration)
    }()
}
