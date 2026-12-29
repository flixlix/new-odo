import Foundation
import Testing

@testable import OdoKit

private func fixture<Value: Decodable>(_ name: String) throws -> Value {
    let url = try #require(Bundle.module.url(forResource: name, withExtension: "json", subdirectory: "Fixtures"))
    return try Wire.decoder.decode(Value.self, from: Data(contentsOf: url))
}

private func object(_ value: some Encodable) throws -> [String: Any] {
    try #require(try JSONSerialization.jsonObject(with: Wire.encoder.encode(value)) as? [String: Any])
}

/// Ten kilometres east, then the same way back, which is where naive tracking gets lost.
private let outAndBack: [TrackPoint] = (0...40).map { index in
    let share = Double(index <= 20 ? index : 40 - index) / 20
    return TrackPoint(lon: 9 + share * 0.0671, lat: 48, elevation: 400 + share * 100, at: Double(index) * 250)
}

@Suite("Answers of the API")
struct FixtureTests {
    @Test func readsARoute() throws {
        let route: Route = try fixture("route")
        #expect(route.track.count > 50)
        #expect(abs(route.track.length - route.distance) < 100)
        #expect(route.sections.first?.from == 0)
        #expect(route.stops.first?.kind == .swim)
        #expect(route.startTime == Wire.date(from: "2026-06-25T15:05:00+02:00"))
    }

    @Test func readsConditions() throws {
        let conditions: Conditions = try fixture("conditions")
        let route: Route = try fixture("route")
        let forecast = try #require(conditions.forecast)
        #expect(conditions.sections.count == route.sections.count)
        #expect(forecast.tiles.contains { if case .sunset = $0 { true } else { false } })
        #expect(!forecast.windEffect.isEmpty)
    }

    @Test func readsSunAndShade() throws {
        let light: RideLight = try fixture("light")
        let route: Route = try fixture("route")
        #expect(light.spans.last?.to == route.distance)
        #expect(light.overview.map(\.kind) == [.sun, .shade])
        // Where the heights of trees are not known, the API says `null`.
        #expect(try Wire.decoder.decode(RideLight?.self, from: Data("null".utf8)) == nil)
    }

    @Test func readsEverythingElse() throws {
        let rider: Rider = try fixture("rider")
        let profiles: [RouteProfile] = try fixture("profiles")
        let photos: [Photo] = try fixture("photos")
        let places: [Place] = try fixture("places")
        #expect(rider.home?.label == "Home")
        #expect(rider.averageSpeed == 24)
        #expect(profiles.count == 4)
        #expect(photos.count == 2)
        #expect(!places.isEmpty)
    }
}

@Suite("Place search")
struct PhotonTests {
    @Test func namesPlaces() throws {
        let answer = #"""
        {"features": [
          {"geometry": {"coordinates": [9.0116, 47.8528]},
           "properties": {"name": "Bahnhof Stockach", "city": "Stockach", "country": "Germany"}},
          {"geometry": {"coordinates": [9.17, 47.66]},
           "properties": {"street": "Seestraße", "housenumber": "3", "city": "Konstanz", "country": "Germany"}},
          {"geometry": {"coordinates": [9.1, 47.7]}, "properties": {"name": "Konstanz", "city": "Konstanz"}},
          {"geometry": {"coordinates": [9.2, 47.7]}, "properties": {"name": "Konstanz", "city": "Konstanz"}}
        ]}
        """#
        let places = try Photon.places(from: Data(answer.utf8))
        #expect(places.map(\.label) == [
            "Bahnhof Stockach, Stockach, Germany", "Seestraße 3, Konstanz, Germany", "Konstanz",
        ])
        #expect(places.first?.lat == 47.8528)
        #expect(places.map(\.name) == ["Bahnhof Stockach", "Seestraße 3", "Konstanz"])
        #expect(places.map(\.area) == ["Stockach, Germany", "Konstanz, Germany", ""])
    }

    @Test func putsTownsFirst() throws {
        let answer = #"""
        {"features": [
          {"geometry": {"coordinates": [9, 47.7]},
           "properties": {"name": "Radolfzell", "city": "Langenargen", "osm_key": "highway", "osm_value": "bus_stop"}},
          {"geometry": {"coordinates": [9, 47.7]},
           "properties": {"name": "Radolfzell am Bodensee", "osm_key": "place", "osm_value": "town"}}
        ]}
        """#
        #expect(try Photon.places(from: Data(answer.utf8)).first?.name == "Radolfzell am Bodensee")
    }

    @Test func saysInWhichTownAStreetIs() throws {
        let answer = #"""
        {"features": [{"geometry": {"coordinates": [9, 47.8]}, "properties": {
          "name": "Stockach", "street": "Bahnhofstraße", "city": "Stockach", "country": "Germany"}}]}
        """#
        #expect(try Photon.places(from: Data(answer.utf8)).first?.area == "Bahnhofstraße, Stockach, Germany")
    }

    @Test func tellsNobodyWhoAsks() throws {
        let request = Photon.request("Café & Bar", near: LatLon(lat: 47.85281, lon: 9.01159))
        let address = try #require(request.url?.absoluteString)
        #expect(address.contains("lat=47.85&lon=9.01"))
        #expect(address.contains("%26"))
        #expect(request.value(forHTTPHeaderField: "Authorization") == nil)
    }
}

@Suite("Requests")
struct RequestTests {
    private let client = OdoClient(baseURL: URL(string: "https://odo.example:8443")!) { "secret" }

    @Test func signsRequestsAndKeepsTheOffsetOfTimes() throws {
        let request = client.request("GET", "routes/1/conditions", query: ["startTime": "2026-06-25T15:05:00+02:00"])
        let address = try #require(request.url?.absoluteString)
        #expect(address.hasPrefix("https://odo.example:8443/api/routes/1/conditions?startTime="))
        #expect(address.contains("%2B02:00") || address.contains("%2B02%3A00"))
        #expect(request.value(forHTTPHeaderField: "Authorization") == "Bearer secret")
        #expect(request.value(forHTTPHeaderField: "Origin") == "https://odo.example:8443")
    }

    @Test func resolvesPhotoAddresses() {
        #expect(client.resolve("/api/photos/7").absoluteString == "https://odo.example:8443/api/photos/7")
        #expect(client.resolve("https://upload.example/a.jpg").absoluteString == "https://upload.example/a.jpg")
    }

    @Test func writesOutWhatIsNull() throws {
        let input = GenerateInput(profileId: nil, start: LatLon(lat: 1, lon: 2), startTime: .now, wishes: RideWishes())
        let body = try object(input)
        #expect(body["profileId"] is NSNull)
        let wishes = try #require(body["wishes"] as? [String: Any])
        #expect(wishes["bike"] is NSNull)
        #expect((wishes["length"] as? [String: Any])?["by"] as? String == "duration")
    }

    @Test func leavesOutWhatDoesNotChange() throws {
        #expect(try object(RouteUpdate(saved: true)).keys.sorted() == ["saved"])
        #expect(try object(RiderUpdate(bike: .road)).keys.sorted() == ["bike"])
    }

    @Test func explainsFailures() {
        let route = Data(#"{"error":{"code":"no_route","message":"There is no road odo knows here"}}"#.utf8)
        #expect(OdoClient.error(from: route, status: 422).code == .noRoute)
        let password = Data(#"{"code":"INVALID_EMAIL_OR_PASSWORD","message":"x"}"#.utf8)
        #expect(OdoClient.error(from: password, status: 401).message == "That email and password do not match.")
        #expect(OdoClient.error(from: Data(), status: 502).code == .internal)
    }
}

@Suite("Following a route")
struct GuidanceTests {
    private func guide(lon: Double, lat: Double = 48, previous: Double, turns: [Turn] = []) -> Guidance {
        Guidance(
            track: outAndBack, turns: turns, duration: 3600, position: LatLon(lat: lat, lon: lon), previous: previous
        )
    }

    @Test func staysOnTheRightLegOfAnOutAndBack() {
        #expect(abs(guide(lon: 9.03355, previous: 2400).at - 2500) < 5)
        #expect(abs(guide(lon: 9.03355, previous: 7400).at - 7500) < 5)
    }

    @Test func noticesWhenTheRiderLeaves() {
        #expect(guide(lon: 9.03, lat: 48.01, previous: 2000).offRoute)
        #expect(!guide(lon: 9.03, lat: 48.0002, previous: 2000).offRoute)
    }

    @Test func arrivesOnlyAtTheEnd() {
        #expect(guide(lon: 9, previous: 9900).arrived)
        #expect(!guide(lon: 9, previous: 0).arrived)
    }

    @Test func announcesATurnTwice() {
        let turns = [Turn(at: 1000, kind: .left)]
        var announcer = TurnAnnouncer()
        func say(_ lon: Double, _ previous: Double) -> String? {
            announcer.announcement(for: guide(lon: lon, previous: previous, turns: turns), speed: 5)
        }
        #expect(say(9.0067, 400) == nil)
        #expect(say(9.0121, 850) == "In 100 metres, turn left")
        #expect(say(9.0122, 900) == nil)
        #expect(say(9.0132, 950) == "Turn left")
        #expect(say(9.0133, 980) == nil)
    }
}

@Suite("Words and order")
struct WordTests {
    @Test func formats() {
        #expect(Format.duration(8100) == "2 h 15 min")
        #expect(Format.duration(7200) == "2 h")
        #expect(Format.distance(41_200) == "41 km")
        #expect(Format.distance(7_000) == "7 km")
        #expect(Format.distance(4_210) == "4.2 km")
        #expect(Format.distance(154) == "150 m")
        #expect(Format.percent(0.004) == "<1%")
        #expect(Format.range(Stretch(from: 5200, to: 7700)) == "5.2–7.7 km")
        #expect(Format.range(Stretch(from: 18_900, to: 19_100)) == "at 19 km")
        #expect(RideWishes(elevation: .hilly, stop: .cafe).summary == "2 h · Hilly · Café")
        #expect(Turn(at: 0, kind: .roundabout, exit: 2).text == "Take the second exit")
    }

    @Test func startTimes() throws {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = try #require(TimeZone(identifier: "Europe/Berlin"))
        func at(_ year: Int, _ month: Int, _ day: Int, _ hour: Int, _ minute: Int) throws -> Date {
            try #require(
                calendar.date(from: DateComponents(year: year, month: month, day: day, hour: hour, minute: minute))
            )
        }
        let now = try at(2026, 5, 7, 23, 30)
        #expect(Format.start(try at(2026, 5, 7, 6, 5), now: now, calendar: calendar) == "Today, 06:05")
        #expect(Format.start(try at(2026, 5, 8, 0, 15), now: now, calendar: calendar) == "Tomorrow, 00:15")
        #expect(Format.start(try at(2026, 5, 9, 15, 5), now: now, calendar: calendar) == "Sat 9 May, 15:05")
        #expect(Format.start(try at(2027, 1, 1, 9, 0), now: now, calendar: calendar) == "Fri 1 Jan 2027, 09:00")
    }

    @Test func startsWithTheProfileOfTheMoment() throws {
        let profiles: [RouteProfile] = try fixture("profiles")
        #expect(profiles.ordered(month: 7, day: 3, hour: 18).first?.name == "Chill Ride")
        #expect(profiles.ordered(month: 7, day: 0, hour: 6).first?.name == "Most elevation")
        #expect(profiles.ordered(month: 7, day: 3, hour: 13).first?.name == "Go for a swim")
        #expect(profiles.ordered(month: 12, day: 3, hour: 13).first?.name == "Chill Ride")
        #expect(profiles.ordered(month: 7, day: 3, hour: 2).map(\.position) == [0, 1, 2, 3])
    }

    @Test func addsUpShares() {
        let spans = [
            WaySpan(from: 0, to: 100, kind: Terrain.gravel),
            WaySpan(from: 100, to: 400, kind: Terrain.asphalt),
        ]
        #expect(shares(of: spans).map(\.kind) == [.asphalt, .gravel])
        #expect(shares(of: spans).first?.share == 0.75)
    }
}

@Suite("Along the way")
struct AlongTests {
    private let spans = [
        WaySpan(from: 0, to: 4000, kind: Terrain.asphalt), WaySpan(from: 4000, to: 4050, kind: .gravel),
        WaySpan(from: 4050, to: 8000, kind: .asphalt), WaySpan(from: 8000, to: 10_000, kind: .gravel),
    ]

    @Test func joinsSpecksForTheDrawingOnly() {
        #expect(
            joined(spans, speck: 100) == [
                WaySpan(from: 0, to: 8000, kind: .asphalt), WaySpan(from: 8000, to: 10_000, kind: .gravel),
            ]
        )
        #expect(joined(spans) == spans)
    }

    @Test func knowsWhatIsWhere() {
        #expect(kind(in: spans, at: 4020) == .gravel)
        #expect(kind(in: spans, at: 10_000) == .gravel)
        #expect(clip(spans, to: Stretch(from: 7000, to: 9000)).map(\.kind) == [.asphalt, .gravel])
        #expect(clip(spans, to: Stretch(from: 7000, to: 9000)).first?.from == 7000)
    }

    @Test func feelsTheWind() {
        #expect([-8, -2.9, 0, 3].map { WindFeel(effect: $0) } == [.head, .side, .side, .tail])
        let effects = [(0.0, 5.0), (500, 6), (1000, 0), (1500, 0)].map { WindEffect(at: $0.0, cross: 0, effect: $0.1) }
        #expect(effects.spans == [WaySpan(from: 0, to: 1000, kind: .tail), WaySpan(from: 1000, to: 1500, kind: .side)])
        #expect(effects.effect(at: 400) == 6)
    }

    @Test func readsHeights() {
        let samples = outAndBack.elevations(step: 100)
        #expect(abs(samples.elevation(at: 2500) - 450) < 2)
        #expect(abs(samples.grade(at: 2500) - 2) < 0.1)
        #expect(samples.grade(at: 7500) < 0)
        #expect(abs(samples.ascent() - 100) < 5)
    }

    @Test func findsTheWayOutOfALoop() {
        // One corner after the other: east along the north, down, west along the south, and up again.
        let loop = [(9.0, 48.0), (9.1, 48.0), (9.1, 47.9), (9.0, 47.9), (9.0, 48.0)].enumerated().map { index, corner in
            TrackPoint(lon: corner.0, lat: corner.1, elevation: 400, at: Double(index) * 1000)
        }
        let sides = (0..<4).map { loop.outside(of: Stretch(from: Double($0) * 1000, to: Double($0 + 1) * 1000)) }
        #expect(sides.map { Int($0.x.rounded()) } == [0, 1, 0, -1])
        #expect(sides.map { Int($0.y.rounded()) } == [-1, 0, 1, 0])
        let bend = loop.outside(of: Stretch(from: 500, to: 2500))
        #expect(bend.position.lon == 9.1)
    }

    @Test func placesRoundMarks() {
        #expect(ticks(in: Stretch(from: 0, to: 32_000)) == [0, 10_000, 20_000, 30_000])
        #expect(ticks(in: Stretch(from: 1250, to: 3100)) == [1500, 2000, 2500, 3000])
        #expect(Format.mark(14_260) == "14.3 km")
        #expect(Format.end(14_260) == "14.3 km")
        #expect(Format.end(9_000) == "9 km")
        #expect(Format.end(48_700) == "49 km")
    }

    @Test func followsARoute() throws {
        let route: Route = try fixture("route")
        #expect(route.time(at: route.distance) == route.startTime.addingTimeInterval(route.duration))
        #expect(route.section(at: 0) == 0)
        for (index, climb) in route.climbs.enumerated() {
            #expect(route.hardestClimb(in: climb.stretch) == index)
        }
    }
}

@Suite("Pace")
struct PaceTests {
    /// Computed with `expectedSpeed` of `packages/engine`, which holds the same numbers.
    @Test(arguments: [
        (RiderLevel.beginner, Bike.city, 12.958), (.intermediate, .gravel, 18.743), (.advanced, .road, 25.596),
        (.expert, .ebike, 30.274), (.intermediate, .mountain, 16.279),
    ])
    func expectsTheSameAsTheAPI(level: RiderLevel, bike: Bike, speed: Double) {
        #expect(abs(Pace.expected(level: level, bike: bike) - speed) < 0.001)
    }

    @Test func switchesBetweenTimeAndDistance() {
        #expect(RideLength.duration(minutes: 150).otherWayRound(speed: 19) == .distance(km: 50))
        #expect(RideLength.distance(km: 50).otherWayRound(speed: 19) == .duration(minutes: 165))
        #expect(RideLength.distance(km: 200).otherWayRound(speed: 10) == .duration(minutes: 480))
    }
}

@Suite("Searching for a ride")
struct SearchTests {
    @Test func readsAndDescribesEveryStep() throws {
        let news: [SearchNews] = try fixture("search")
        let steps: [SearchStep] = news.compactMap { if case .step(let step) = $0 { step } else { nil } }
        #expect(steps.count == 4)
        #expect(steps.loops.map(\.count) == [3])
        let words = (0...4).map { Array(steps.prefix($0)).words(stop: .swim) }
        #expect(
            words == [
                "Looking for a place to swim", "Trying a loop to Strandbad Ost", "Trying a loop to Strandbad Ost",
                "9.4 km is too short, trying a longer loop", "Found one, giving it a name",
            ]
        )
        guard case .failed(let error) = news.last else {
            Issue.record("The last line is a failure")
            return
        }
        #expect(error == OdoError(code: .noRoute, message: "odo found no ride here."))
    }
}
