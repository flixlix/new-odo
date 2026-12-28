import OdoKit
import SwiftUI

/// Navigation with only what matters on the bike: the next turn, what is left, and a way out.
struct RideView: View {
    private enum Sheet: Identifiable {
        case help, done
        var id: Self { self }
    }

    @Environment(OdoModel.self) private var odo
    @State private var tracker: RideTracker
    @State private var sheet: Sheet?
    @State private var rainAhead = false
    @State private var rerouting = false
    @State private var problem: String?
    /// Called with `true` when the ride is over.
    let onClose: (Bool) -> Void

    init(route: Route, onClose: @escaping (Bool) -> Void) {
        _tracker = State(initialValue: RideTracker(route: route))
        self.onClose = onClose
    }

    var body: some View {
        ZStack {
            map
            VStack(spacing: 12) {
                instruction
                if tracker.guidance?.offRoute == true {
                    banner("arrow.triangle.2.circlepath", "Find a way back to your ride?", "Reroute") { await reroute(.offRoute) }
                } else if rainAhead {
                    banner("cloud.rain", "Rain within the hour.", "Head home") { await reroute(.rain) }
                }
                if problem != nil {
                    Problem(message: problem).padding(14).background(.white, in: .rect(cornerRadius: 18)).floating()
                }
                Spacer()
                HStack(spacing: 12) {
                    Spacer()
                    RoundButton(
                        label: tracker.muted ? "Say turns out loud" : "Mute",
                        icon: tracker.muted ? "speaker.slash" : "speaker.wave.2"
                    ) { tracker.muted.toggle() }
                    RoundButton(label: "Report a problem or go home", icon: "exclamationmark.triangle") { sheet = .help }
                }
                figures
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 8)
        }
        // Keeps the clock readable above the names on the map.
        .overlay(alignment: .top) {
            Rectangle().fill(.ultraThinMaterial).ignoresSafeArea(edges: .top).frame(height: 0).allowsHitTesting(false)
        }
        .animation(.smooth(duration: 0.25), value: tracker.guidance?.offRoute)
        .task { await tracker.follow() }
        .task(id: tracker.route.id) { await watchForRain() }
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
        .sheet(item: $sheet) { sheet in
            switch sheet {
            case .help:
                HelpView(position: tracker.position) { reason in
                    self.sheet = nil
                    if let reason { Task { await reroute(reason) } }
                }
                .presentationDetents([.medium])
            case .done:
                FeedbackView(route: tracker.route, minutes: minutes) {
                    self.sheet = nil
                    onClose(true)
                }
            }
        }
    }

    /// How long the ride took, if it was ridden to the end.
    private var minutes: Int? {
        guard tracker.guidance?.arrived == true else { return nil }
        return max(1, Int((Date.now.timeIntervalSince(tracker.started) / 60).rounded()))
    }

    private var map: some View {
        let route = tracker.route
        let at = ((tracker.guidance?.at ?? 0) / 25).rounded() * 25
        // Home is where the ride ends. After a reroute it starts wherever the rider was.
        var markers = route.track.last.map { [MapMarker(id: "home", kind: .home, position: $0.position, label: "Home")] } ?? []
        // On the doorstep, its mark would lie under the rider.
        if let position = tracker.position { markers.removeAll { $0.position.distance(to: position) < 100 } }
        markers += route.stops.map(MapMarker.init(stop:))
        if let position = tracker.position {
            markers.append(MapMarker(id: "rider", kind: .rider, position: position, label: "You"))
        }
        // Where a loop meets itself, only the stronger green tells which way to go.
        let next = Stretch(from: at, to: min(route.track.length, at + 500))
        let ahead = MapLine(track: route.track.slice(next), color: Palette.primary, width: [MapLine].core)
        return RouteMap(
            lines: [MapLine(track: route.track.slice(Stretch(from: 0, to: at)), color: Palette.recess, width: 5)]
                + .outlined(route.track.slice(Stretch(from: at, to: route.track.length)), color: Palette.routeLater)
                + [ahead],
            markers: markers,
            frame: route.track,
            center: route.start,
            padding: UIEdgeInsets(top: 160, left: 40, bottom: 180, right: 40),
            follow: tracker.position,
            sourcesAboveBottom: 110
        )
        .ignoresSafeArea()
        .accessibilityLabel("Navigation map")
    }

    // MARK: Instruction

    private var words: (icon: String, title: String, text: String) {
        if tracker.signal == .denied {
            return ("location.slash", "No location", "Allow odo to use your location in Settings.")
        }
        guard let guidance = tracker.guidance else {
            return ("location.magnifyingglass", "Finding you", "Go outside for a better signal.")
        }
        if guidance.arrived { return ("flag.checkered", "You made it", "That was a good one.") }
        if guidance.offRoute {
            return ("arrow.triangle.2.circlepath", "You left the route", "Head back to the line, or let odo find a new way.")
        }
        guard let next = guidance.next else {
            return ("flag.checkered", Format.distance(guidance.nextIn), "Follow the route to the finish")
        }
        return (next.kind.symbol, Format.distance(guidance.nextIn), next.text)
    }

    private var instruction: some View {
        let words = words
        return HStack(spacing: 16) {
            Image(systemName: words.icon).font(.system(size: 34, weight: .semibold)).frame(width: 46)
            VStack(alignment: .leading, spacing: 2) {
                Text(words.title).font(.numbers(32, bold: true, style: .title)).tracking(-0.6).lineLimit(1).minimumScaleFactor(0.7)
                Text(words.text)
            }
            Spacer(minLength: 0)
        }
        .foregroundStyle(.white)
        .padding(18)
        .background(Palette.primary, in: .rect(cornerRadius: 24))
        .floating()
        .accessibilityElement(children: .combine)
    }

    private func banner(_ icon: String, _ text: String, _ action: String, run: @escaping () async -> Void) -> some View {
        HStack(spacing: 12) {
            Image(systemName: icon).font(.system(size: 20, weight: .semibold)).foregroundStyle(Palette.primary)
            Text(text).frame(maxWidth: .infinity, alignment: .leading)
            Button {
                Task { await run() }
            } label: {
                HStack(spacing: 6) {
                    if rerouting { ProgressView().tint(.white) }
                    Text(action)
                }
                .font(.odo(16, bold: true))
                .foregroundStyle(.white)
                .padding(.horizontal, 16)
                .frame(minHeight: 44)
                .background(Palette.primary, in: .capsule)
            }
            .buttonStyle(.press)
            .disabled(rerouting)
        }
        .padding(.leading, 16)
        .padding([.vertical, .trailing], 10)
        .background(.white, in: .rect(cornerRadius: 24))
        .floating()
    }

    // MARK: Figures

    private var figures: some View {
        HStack(spacing: 0) {
            figure(Format.distance(tracker.guidance?.remaining ?? tracker.route.distance), "to go")
            figure(Format.duration(tracker.guidance?.remainingTime ?? tracker.route.duration), "left")
            figure("\(Int((tracker.speed * 3.6).rounded()))", "km/h")
            Button("End") { sheet = .done }
                .font(.odo(17, bold: true))
                .foregroundStyle(.white)
                .padding(.horizontal, 24)
                .frame(minHeight: 54)
                .background(Palette.text, in: .capsule)
                .buttonStyle(.press)
        }
        .padding(12)
        .background(.white, in: .rect(cornerRadius: 28))
        .floating()
    }

    private func figure(_ value: String, _ label: String) -> some View {
        VStack(spacing: 1) {
            Amount(value, size: 21).minimumScaleFactor(0.7)
            Text(label).font(.odo(13)).foregroundStyle(Palette.textMuted)
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
    }

    // MARK: Changes on the way

    private func reroute(_ reason: RerouteReason) async {
        guard !rerouting else { return }
        rerouting = true
        defer { rerouting = false }
        let route = tracker.route
        let input = RerouteInput(
            position: tracker.position ?? route.start, reason: reason, ridden: tracker.guidance?.at ?? 0, time: .now
        )
        do {
            tracker.switch(to: try await odo.reroute(route.id, input))
            rainAhead = false
            problem = nil
        } catch {
            problem = error.localizedDescription
        }
    }

    /// Looks every ten minutes for rain in the next hour that the rider may not be expecting.
    private func watchForRain() async {
        while !Task.isCancelled {
            let conditions = try? await odo.client.conditions(route: tracker.route.id, startTime: .now)
            let soon = Date.now.addingTimeInterval(75 * 60)
            rainAhead = conditions?.forecast?.tiles.contains { $0.isWet && $0.time < soon } ?? false
            try? await Task.sleep(for: .seconds(600))
        }
    }
}

extension TurnKind {
    var symbol: String {
        switch self {
        case .left, .sharpLeft: "arrow.turn.up.left"
        case .right, .sharpRight: "arrow.turn.up.right"
        case .slightLeft: "arrow.up.left"
        case .slightRight: "arrow.up.right"
        case .straight: "arrow.up"
        case .uTurn: "arrow.uturn.down"
        case .roundabout: "arrow.triangle.2.circlepath"
        }
    }
}

private struct HelpView: View {
    @Environment(OdoModel.self) private var odo
    let position: LatLon?
    let onDone: (RerouteReason?) -> Void
    @State private var problem: String?

    var body: some View {
        SheetPage(title: "What’s wrong?") {
            VStack(spacing: 12) {
                WideButton("Take me home", icon: "house") { onDone(.tired) }
                Text("Or tell other riders what is here:")
                    .foregroundStyle(Palette.textMuted)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.top, 6)
                ForEach(HazardKind.allCases, id: \.self) { kind in
                    WideButton(kind.label, tone: .quiet) { await report(kind) }
                }
                Problem(message: problem)
            }
        }
    }

    private func report(_ kind: HazardKind) async {
        guard let position else {
            problem = "odo does not know where you are yet."
            return
        }
        do {
            try await odo.client.report(HazardInput(position: position, kind: kind))
            onDone(kind == .blocked ? .blocked : nil)
        } catch {
            problem = error.localizedDescription
        }
    }
}
