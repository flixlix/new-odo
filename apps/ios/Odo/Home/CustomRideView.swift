import OdoKit
import SwiftUI

/// Everything a rider can ask of a route, shared by profiles and custom rides.
struct WishesForm: View {
    private enum Unit { case time, distance }

    @Binding var wishes: RideWishes

    var body: some View {
        VStack(spacing: 26) {
            length
            Choices("Elevation", columns: 4, options: Elevation.allCases.map { .init($0, $0.label) }, selection: $wishes.elevation)
            Choices("On the way", options: StopWish.allCases.map { .init($0, $0.label) }, selection: $wishes.stop)
            Choices("Surface", columns: 3, options: SurfacePreference.allCases.map { .init($0, $0.label) }, selection: $wishes.surface)
            // Laid out like a compass.
            Choices("Direction", columns: 3, options: Self.compass.map { .init($0, $0.label) }, selection: $wishes.direction)
            Choices(
                "Bike",
                columns: 3,
                options: [.init(nil, "My usual")] + Bike.allCases.map { .init($0, $0.label) },
                selection: $wishes.bike
            )
            Toggle(isOn: $wishes.quiet) {
                Text("Prefer quiet roads").font(.odo(16, bold: true))
                Text("Even if that makes the ride a bit longer").font(.odo(14)).foregroundStyle(Palette.textMuted)
            }
        }
    }

    private static let compass: [Direction] = [.nw, .n, .ne, .w, .any, .e, .sw, .s, .se]

    private var unit: Binding<Unit> {
        Binding {
            if case .distance = wishes.length { .distance } else { .time }
        } set: { unit in
            wishes.length = unit == .distance ? .distance(km: 40) : .duration(minutes: 120)
        }
    }

    @ViewBuilder private var length: some View {
        VStack(spacing: 16) {
            Picker("Plan by", selection: unit) {
                Text("Time").tag(Unit.time)
                Text("Distance").tag(Unit.distance)
            }
            .pickerStyle(.segmented)
            switch wishes.length {
            case .distance(let km):
                ValueSlider(
                    title: "How far?",
                    shown: "\(Int(km)) km",
                    range: 10...200,
                    step: 5,
                    value: Binding(get: { km }, set: { wishes.length = .distance(km: $0) })
                )
            case .duration(let minutes):
                ValueSlider(
                    title: "How long?",
                    shown: Format.duration(Double(minutes) * 60),
                    range: 30...480,
                    step: 15,
                    value: Binding(get: { Double(minutes) }, set: { wishes.length = .duration(minutes: Int($0)) })
                )
            }
        }
    }
}

/// A ride made to order, or an existing one with other wishes.
struct CustomRideView: View {
    private static let end = "end"

    @Environment(OdoModel.self) private var odo
    private let route: Route?
    private let onFound: (Route) -> Void
    @State private var wishes: RideWishes
    @State private var start: Place?
    @State private var time: Date
    @State private var problem: String?
    @State private var searching = false
    @State private var placesShowing: Int?

    init(rider: Rider, start: Place?, route: Route?, onFound: @escaping (Route) -> Void) {
        self.route = route
        self.onFound = onFound
        _wishes = State(initialValue: route?.wishes ?? RideWishes(usualFor: rider))
        _start = State(initialValue: start)
        _time = State(initialValue: route?.startTime ?? .now)
    }

    var body: some View {
        ScrollViewReader { page in
            SheetPage(title: route == nil ? "Plan a ride" : "Edit this route") {
                VStack(spacing: 26) {
                    WishesForm(wishes: $wishes)
                    DatePicker("When?", selection: $time).font(.odo(15, bold: true))
                    VStack(spacing: 12) {
                        FieldLabel(text: "Where do you start?")
                        if let start { PlaceTag(label: start.label) }
                        PlaceSearch(near: start?.position, showing: $placesShowing) { start = $0 }
                    }
                    Problem(message: problem)
                    if searching { Searching(wishes: wishes, color: Palette.primary) }
                    WideButton("Find my ride", action: find).id(Self.end)
                }
            }
            // The search shows up below everything that was asked, so bring it into view.
            .onChange(of: searching) {
                withAnimation { page.scrollTo(Self.end, anchor: .bottom) }
            }
            .onChange(of: placesShowing) {
                guard placesShowing != nil else { return }
                withAnimation(.smooth(duration: 0.25)) { page.scrollTo(PlaceSearch.field, anchor: .top) }
            }
        }
    }

    private func find() async {
        guard let start else {
            problem = "Choose where you start first."
            return
        }
        problem = nil
        searching = true
        defer { searching = false }
        do {
            onFound(
                try await odo.generate(
                    GenerateInput(profileId: route?.profileId, start: start.position, startTime: time, wishes: wishes)
                )
            )
        } catch {
            problem = error.localizedDescription
        }
    }
}
