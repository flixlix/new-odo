import OdoKit
import SwiftUI

/// Everything a rider can ask of a route, shared by profiles and custom rides.
struct WishesForm: View {
    private enum Unit { case time, distance }

    @Environment(OdoModel.self) private var odo
    @Binding var wishes: RideWishes

    var body: some View {
        VStack(spacing: 26) {
            length
            Choices(
                "Elevation", look: .segments, options: Elevation.allCases.map { .init($0, $0.label) }, selection: $wishes.elevation
            )
            Choices(
                "Surface", look: .segments, options: SurfacePreference.allCases.map { .init($0, $0.label) },
                selection: $wishes.surface
            )
            Choices("On the way", options: StopWish.allCases.map { .init($0, $0.label) }, selection: $wishes.stop)
            Compass(direction: $wishes.direction)
            Choices(
                "Bike", options: [.init(nil, "My usual")] + Bike.allCases.map { .init($0, $0.label) }, selection: $wishes.bike
            )
            Toggle(isOn: $wishes.quiet) {
                Text("Prefer quiet roads").font(.odo(16, bold: true))
                Text("Even if that makes the ride a bit longer").font(.odo(14)).foregroundStyle(Palette.textMuted)
            }
            .padding(.horizontal, 18)
            .padding(.vertical, 12)
            .card(radius: 20)
            if (wishes.bike ?? odo.rider?.bike) == .road, wishes.surface != .unpaved {
                Toggle(isOn: Binding(get: { wishes.preferRoad == true }, set: { wishes.preferRoad = $0 })) {
                    Text("Road over cycle path").font(.odo(16, bold: true))
                    Text("Cycle paths only where they are compulsory, or there is no good road")
                        .font(.odo(14)).foregroundStyle(Palette.textMuted)
                }
                .padding(.horizontal, 18)
                .padding(.vertical, 12)
                .card(radius: 20)
            }
        }
    }

    private var unit: Binding<Unit> {
        Binding {
            if case .distance = wishes.length { .distance } else { .time }
        } set: { next in
            guard next != self.unit.wrappedValue else { return }
            wishes.length = wishes.length.otherWayRound(speed: odo.rider?.pace ?? 20)
        }
    }

    @ViewBuilder private var length: some View {
        VStack(spacing: 16) {
            Choices(
                nil, look: .segments, options: [.init(.time, "Time"), .init(.distance, "Distance")], selection: unit
            )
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
    /// How long after its start a ride is no longer the one that a rider means to edit.
    private static let late: TimeInterval = 30 * 60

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
        // A ride that was planned for a day gone by starts now.
        let planned = route?.startTime ?? .now
        _time = State(initialValue: planned < .now - Self.late ? .now : planned)
    }

    var body: some View {
        ScrollViewReader { page in
            SheetPage(title: route == nil ? "Plan a ride" : "Edit this route") {
                VStack(spacing: 26) {
                    VStack(spacing: 10) {
                        FieldLabel(text: "Start")
                        PlacePicker(place: start, showing: $placesShowing) { start = $0 }
                    }
                    DatePicker("When", selection: $time).font(.odo(15, bold: true))
                    WishesForm(wishes: $wishes)
                }
            }
            // Stays in reach however far the wishes have been scrolled. The keyboard leaves no room for it.
            .safeAreaInset(edge: .bottom, spacing: 0) {
                if placesShowing == nil { footer }
            }
            .onChange(of: placesShowing) {
                guard placesShowing != nil else { return }
                withAnimation(.smooth(duration: 0.25)) { page.scrollTo(PlaceSearch.field, anchor: .top) }
            }
        }
    }

    private var footer: some View {
        VStack(spacing: 12) {
            if searching {
                Searching(wishes: wishes, color: Palette.primary).padding(.vertical, 14).card()
            }
            Problem(message: problem)
            WideButton("Find my ride", action: find)
        }
        .padding(.horizontal, 24)
        .padding(.top, 14)
        .padding(.bottom, 8)
        .background(alignment: .top) {
            // The wishes fade out above the button instead of being cut.
            Palette.background
                .overlay(alignment: .top) {
                    LinearGradient(
                        colors: [Palette.background.opacity(0), Palette.background], startPoint: .top, endPoint: .bottom
                    )
                    .frame(height: 24)
                    .offset(y: -24)
                    .allowsHitTesting(false)
                }
                .ignoresSafeArea(edges: .bottom)
        }
        .animation(.smooth(duration: 0.25), value: searching)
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
