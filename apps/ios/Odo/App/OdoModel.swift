import Foundation
import Observation
import OdoKit

/// What a screen shows while it waits for something.
enum Loadable<Value: Equatable>: Equatable {
    case loading
    case loaded(Value)
    case failed(String)

    var value: Value? {
        if case .loaded(let value) = self { value } else { nil }
    }
}

/// The rider, their profiles and the routes they have seen since they opened the app.
@Observable
final class OdoModel {
    enum Phase: Equatable {
        case opening, signedOut, new, ready
        case unreachable(String)
    }

    private(set) var phase = Phase.opening
    private(set) var rider: Rider?
    private(set) var profiles: [RouteProfile] = []
    private(set) var suggestions: [String: Loadable<Route>] = [:]
    /// What odo did so far to find the ride of a profile.
    private(set) var searches: [String: [SearchStep]] = [:]
    private(set) var routes: [String: Route] = [:]
    /// Counts up whenever all suggestions are out of date, so that home asks for new ones and forgets late answers.
    private(set) var round = 0
    /// Where rides start when that is not home.
    private(set) var chosenStart: Place?

    let client: OdoClient
    @ObservationIgnored private let token = TokenStore()

    var start: Place? { chosenStart ?? rider?.home }

    init() {
        let store = token
        // `-OdoAPI http://…` as a launch argument wins over the address in Info.plist.
        let address = UserDefaults.standard.string(forKey: "OdoAPI")
            ?? Bundle.main.object(forInfoDictionaryKey: "OdoAPI") as? String
        guard let address, let url = URL(string: address) else {
            preconditionFailure("Set ODO_API_URL in apps/ios/project.yml")
        }
        client = OdoClient(baseURL: url) { store.token }
        if UserDefaults.standard.bool(forKey: "OdoSignedOut") {
            store.token = nil
        }
    }

    // MARK: Account

    func open() async {
        guard token.token != nil else {
            phase = .signedOut
            return
        }
        phase = .opening
        do {
            try await load()
        } catch let error as OdoError where error.code == .unauthorized {
            forget()
        } catch is CancellationError {
            return
        } catch {
            phase = .unreachable(error.localizedDescription)
        }
    }

    func signUp(name: String, email: String, password: String) async throws {
        token.token = try await client.signUp(name: name, email: email, password: password)
        try await load()
    }

    func signIn(email: String, password: String) async throws {
        token.token = try await client.signIn(email: email, password: password)
        try await load()
    }

    func signOut() async {
        // The token is thrown away here in any case, so being offline does not keep anyone signed in.
        try? await client.signOut()
        forget()
    }

    func deleteAccount(password: String) async throws {
        try await client.deleteAccount(password: password)
        forget()
    }

    private func load() async throws {
        let rider = try await client.rider()
        self.rider = rider
        guard rider.onboarded else {
            phase = .new
            return
        }
        try await loadProfiles()
        phase = .ready
    }

    private func forget() {
        token.token = nil
        rider = nil
        profiles = []
        suggestions = [:]
        routes = [:]
        chosenStart = nil
        phase = .signedOut
    }

    // MARK: Rider and profiles

    func finish(_ onboarding: Onboarding) async throws {
        rider = try await client.finish(onboarding)
        try await loadProfiles()
        phase = .ready
    }

    func update(_ update: RiderUpdate) async throws {
        rider = try await client.update(update)
        startOver()
    }

    func save(_ profile: RouteProfileInput, id: String?) async throws {
        let saved = try await client.save(profile, id: id)
        suggestions[saved.id] = nil
        try await loadProfiles()
    }

    func deleteProfile(_ id: String) async throws {
        try await client.deleteProfile(id)
        try await loadProfiles()
    }

    /// The order suits the moment the app was opened, and stays put while it is open.
    private func loadProfiles() async throws {
        let now = Calendar.current.dateComponents([.month, .weekday, .hour], from: .now)
        profiles = try await client.profiles()
            .ordered(month: now.month ?? 1, day: (now.weekday ?? 1) - 1, hour: now.hour ?? 0)
    }

    // MARK: Routes

    func choose(start: Place) {
        chosenStart = start
        startOver()
    }

    private func startOver() {
        suggestions = [:]
        round += 1
    }

    /// Finds the ride for a profile, unless there is one already.
    func suggest(for profile: RouteProfile, refresh: Bool = false) async {
        guard let start else { return }
        switch suggestions[profile.id] {
        case .loading: return
        case .loaded where !refresh: return
        default: break
        }
        suggestions[profile.id] = .loading
        searches[profile.id] = []
        let asked = round
        // Finding a ride takes a while, so it goes on in a task of its own when the rider swipes to the next tile.
        await Task {
            do {
                let route = try await client.suggestion(
                    profile: profile.id, start: start.position, refresh: refresh
                ) { @MainActor step in
                    if asked == self.round { self.searches[profile.id, default: []].append(step) }
                }
                guard asked == round else { return }
                remember(route)
                suggestions[profile.id] = .loaded(route)
            } catch {
                guard asked == round else { return }
                suggestions[profile.id] = .failed(error.localizedDescription)
            }
        }.value
    }

    func generate(_ input: GenerateInput, onStep: OdoClient.Watcher) async throws -> Route {
        remember(try await client.generate(input, onStep: onStep))
    }

    func open(route id: String) async throws {
        if routes[id] == nil {
            remember(try await client.route(id))
        }
    }

    /// Shows the change right away, and takes it back if the API does not agree.
    func update(route id: String, _ update: RouteUpdate) async throws {
        let before = routes[id]
        if var route = before {
            route.name = update.name ?? route.name
            route.saved = update.saved ?? route.saved
            route.startTime = update.startTime ?? route.startTime
            routes[id] = route
        }
        do {
            remember(try await client.update(route: id, update))
        } catch {
            routes[id] = before
            throw error
        }
    }

    func reroute(_ id: String, _ input: RerouteInput) async throws -> Route {
        remember(try await client.reroute(id, input))
    }

    func send(_ feedback: FeedbackInput) async throws {
        rider = try await client.send(feedback)
    }

    @discardableResult
    private func remember(_ route: Route) -> Route {
        routes[route.id] = route
        return route
    }
}
