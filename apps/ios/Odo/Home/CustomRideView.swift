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
    @State private var search: Task<Void, Never>?
    @State private var steps: [SearchStep] = []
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
            Problem(message: problem)
            if search == nil {
                WideButton("Find my ride") { find() }
            } else {
                Searching(wishes: wishes, color: Palette.primary, steps: steps)
                    .padding(.vertical, 14)
                    .card()
                    // Far from the button that was here, which a rider may tap twice.
                    .overlay(alignment: .topTrailing) {
                        Button("Stop looking", systemImage: "xmark", action: stop)
                            .labelStyle(.iconOnly)
                            .font(.system(size: 15, weight: .semibold))
                            .foregroundStyle(Palette.textMuted)
                            .frame(width: 48, height: 48)
                            .contentShape(.rect)
                    }
                    .transition(.opacity.combined(with: .scale(scale: 0.97, anchor: .bottom)))
            }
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
        .animation(.smooth(duration: 0.25), value: search == nil)
    }

    private func find() {
        guard search == nil else { return }
        guard let start else {
            problem = "Choose where you start first."
            return
        }
        problem = nil
        steps = []
        let input = GenerateInput(profileId: route?.profileId, start: start.position, startTime: time, wishes: wishes)
        search = Task {
            do {
                let found = try await odo.generate(input) { @MainActor step in steps.append(step) }
                guard !Task.isCancelled else { return }
                onFound(found)
            } catch {
                // Whoever stopped the search knows why there is no ride.
                guard !Task.isCancelled else { return }
                problem = error.localizedDescription
            }
            search = nil
        }
    }

    private func stop() {
        search?.cancel()
        search = nil
    }
}
