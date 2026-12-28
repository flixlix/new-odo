import OdoKit
import SwiftUI

struct YouView: View {
    @Environment(OdoModel.self) private var odo
    @Binding var path: [Screen]
    @State private var saved: Loadable<[RouteSummary]> = .loading
    @State private var minutes = 120
    @State private var speed: Double?
    @State private var problem: String?
    @State private var leaving = false
    @State private var placesShowing: Int?
    /// Whether the greeting has left the page, which is when the bar takes it over.
    @State private var greeted = false

    var body: some View {
        ScrollViewReader { page in
            ScrollView {
                if let rider = odo.rider {
                    VStack(alignment: .leading, spacing: 36) {
                        // A part of the page, because the fade at its top would hide the large title of the bar.
                        VStack(alignment: .leading, spacing: 10) {
                            Text(greeting)
                                .font(.odo(32, bold: true, style: .largeTitle))
                                .accessibilityAddTraits(.isHeader)
                            Text(learned(from: rider)).foregroundStyle(Palette.textMuted)
                        }
                        group("Your rides") { rides }
                        group("Route profiles") { profiles }
                        group("How you ride") { settings(rider) }
                        group("Account") { account(rider) }
                    }
                    .padding(.horizontal, 16)
                    .padding(.vertical, 20)
                }
            }
            .onScrollGeometryChange(for: Bool.self) { $0.contentOffset.y + $0.contentInsets.top > 56 } action: { _, new in
                greeted = new
            }
            .onChange(of: placesShowing) {
                guard placesShowing != nil else { return }
                withAnimation(.smooth(duration: 0.25)) { page.scrollTo(PlaceSearch.field, anchor: .top) }
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .fadingEdges()
        .background(Palette.background)
        .navigationTitle(greeted ? greeting : "")
        .navigationBarTitleDisplayMode(.inline)
        .onAppear {
            minutes = odo.rider?.usualMinutes ?? minutes
            speed = odo.rider?.averageSpeed
            Task { await load() }
        }
        .sheet(isPresented: $leaving) { DeleteAccountView().presentationDetents([.medium]) }
    }

    private var greeting: String { "Hi \(odo.rider?.name ?? "")" }

    private func learned(from rider: Rider) -> String {
        let rides = rider.calibration.rides
        guard rides > 0 else { return "Tell odo how a ride was, and the next ones will fit you better." }
        let pace = switch rider.calibration.speed {
        case ..<0.97: "a bit slower than"
        case 1.03...: "faster than"
        default: "about as fast as"
        }
        return "From \(rides) \(rides == 1 ? "ride" : "rides"): you are \(pace) expected."
    }

    private func group(_ title: String, @ViewBuilder content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(title).font(.odo(22, bold: true, style: .title2)).accessibilityAddTraits(.isHeader)
            content()
        }
    }

    // MARK: Rides

    private func load() async {
        do {
            saved = .loaded(try await odo.client.savedRoutes())
        } catch is CancellationError {
            return
        } catch {
            saved = .failed(error.localizedDescription)
        }
    }

    @ViewBuilder private var rides: some View {
        switch saved {
        case .loading: ProgressView().frame(maxWidth: .infinity)
        case .failed(let message): Problem(message: message)
        case .loaded([]): Text("Rides you bookmark show up here.").foregroundStyle(Palette.textMuted)
        case .loaded(let routes):
            VStack(spacing: 0) {
                ForEach(routes) { route in
                    row(divider: route.id != routes.last?.id) {
                        path.append(.route(route.id))
                    } label: {
                        Hills(
                            heights: route.sparkline, low: route.minElevation, high: route.maxElevation,
                            color: Color(hex: route.color)
                        )
                        .padding(.top, 8)
                        .frame(width: 64, height: 48)
                        .background(Palette.recess)
                        .clipShape(.rect(cornerRadius: 12))
                        VStack(alignment: .leading, spacing: 2) {
                            Text(route.name).font(.odo(17, bold: true)).lineLimit(1)
                            Text("\(Format.duration(route.duration)) · \(Format.distance(route.distance)) · ↑ \(Format.metres(route.ascent))")
                                .font(.numbers(14))
                                .lineLimit(1)
                                .minimumScaleFactor(0.8)
                                .foregroundStyle(Palette.textMuted)
                        }
                        Spacer(minLength: 8)
                        if route.ridden {
                            Image(systemName: "checkmark.circle")
                                .font(.system(size: 19, weight: .semibold))
                                .foregroundStyle(Palette.primary)
                                .accessibilityLabel("Ridden")
                        } else {
                            Self.chevron
                        }
                    }
                }
            }
            .card()
        }
    }

    private var profiles: some View {
        VStack(spacing: 0) {
            ForEach(odo.profiles) { profile in
                row(divider: true) {
                    path.append(.profile(profile))
                } label: {
                    Circle().fill(Color(hex: profile.color)).frame(width: 28, height: 28)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(profile.name).font(.odo(17, bold: true)).lineLimit(1)
                        Text(profile.wishes.summary).font(.numbers(14)).foregroundStyle(Palette.textMuted).lineLimit(1)
                    }
                    Spacer(minLength: 8)
                    Self.chevron
                }
            }
            row(divider: false) {
                path.append(.profile(nil))
            } label: {
                Image(systemName: "plus").font(.system(size: 18, weight: .bold)).frame(width: 28)
                Text("Add a profile").font(.odo(17, bold: true))
                Spacer()
            }
            .foregroundStyle(Palette.primary)
        }
        .card()
    }

    private static var chevron: some View {
        Image(systemName: "chevron.right")
            .font(.system(size: 14, weight: .semibold))
            .foregroundStyle(Palette.textMuted)
            .accessibilityHidden(true)
    }

    private func row(
        divider: Bool, action: @escaping () -> Void, @ViewBuilder label: () -> some View
    ) -> some View {
        Button(action: action) {
            HStack(spacing: 14, content: label)
                .padding(.horizontal, 16)
                .padding(.vertical, 8)
                .frame(minHeight: 60)
                .contentShape(.rect)
        }
        .buttonStyle(.press)
        .overlay(alignment: .bottom) {
            if divider { Palette.line.frame(height: 1) }
        }
    }

    // MARK: Settings

    /// Saves every change right away, the way iOS settings do.
    private func change<Value>(_ value: Value, _ update: @escaping (Value) -> RiderUpdate) -> Binding<Value> {
        Binding(get: { value }, set: { send(update($0)) })
    }

    private func send(_ update: RiderUpdate) {
        Task {
            do {
                try await odo.update(update)
                problem = nil
            } catch {
                problem = error.localizedDescription
            }
        }
    }

    private func settings(_ rider: Rider) -> some View {
        VStack(spacing: 26) {
            VStack(spacing: 12) {
                FieldLabel(text: "Usual start")
                PlacePicker(place: rider.home, hereLabel: "Home", showing: $placesShowing) {
                    send(RiderUpdate(home: $0))
                }
            }
            Choices("Rider type", options: Options.levels, selection: change(rider.level) { RiderUpdate(level: $0) })
            Choices("Bike", options: Options.bikes, selection: change(rider.bike) { RiderUpdate(bike: $0) })
            Choices(
                "Looking for", options: Options.priorities, selection: change(rider.priorities) { RiderUpdate(priorities: $0) }
            )
            Choices("Avoiding", options: Options.avoidances, selection: change(rider.avoid) { RiderUpdate(avoid: $0) })
            ValueSlider(
                title: "A usual ride",
                shown: Format.duration(Double(minutes) * 60),
                range: 30...360,
                step: 15,
                value: $minutes.asDouble
            ) { send(RiderUpdate(usualMinutes: minutes)) }
            SpeedSlider(speed: $speed, level: rider.level, bike: rider.bike) { send(RiderUpdate(averageSpeed: speed)) }
            Problem(message: problem)
        }
    }

    private func account(_ rider: Rider) -> some View {
        VStack(spacing: 14) {
            Text(rider.email).foregroundStyle(Palette.textMuted).lineLimit(1).frame(maxWidth: .infinity, alignment: .leading)
            WideButton("Sign out", icon: "rectangle.portrait.and.arrow.right", tone: .quiet) { await odo.signOut() }
            TextButton(title: "Delete account", color: Palette.danger) { leaving = true }
        }
    }
}

private struct DeleteAccountView: View {
    @Environment(OdoModel.self) private var odo
    @State private var password = ""
    @State private var problem: String?

    var body: some View {
        SheetPage(title: "Delete your account?") {
            VStack(spacing: 16) {
                Text("Your profiles, routes, photos and everything odo learned about you are deleted for good.")
                SecureField("Your password", text: $password)
                    .textContentType(.password)
                    .field()
                Problem(message: problem)
                WideButton("Delete everything", tone: .danger) {
                    do {
                        try await odo.deleteAccount(password: password)
                    } catch {
                        problem = error.localizedDescription
                    }
                }
            }
        }
    }
}
