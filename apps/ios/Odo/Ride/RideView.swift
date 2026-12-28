import OdoKit
import SwiftUI

/// Navigation with only what matters on the bike: the next turn, what is left, and a way out.
struct RideView: View {
    private enum Sheet: Identifiable {
        case help, done
        var id: Self { self }
    }

    /// Metres from the start after which home is far enough away to be worth a new route.
    private static let underWay = 500.0
    /// Seconds after which a ride counts as one, even if odo never saw where it went.
    private static let aWhile: TimeInterval = 5 * 60

    @Environment(OdoModel.self) private var odo
    @State private var tracker: RideTracker
    @State private var sheet: Sheet?
    @State private var rainAhead = false
    /// Whether the rider has seen the news about rain, or is on the way home anyway.
    @State private var rainKnown = false
    /// Whether the rider has just reported something.
    @State private var thankful = false
    @State private var rerouted = false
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
                    banner(
                        "arrow.triangle.2.circlepath",
                        tracker.joined ? "Find a way back to your ride?" : "Find a way to your ride?",
                        action: ("Reroute", .offRoute)
                    )
                } else if rainAhead, !rainKnown {
                    banner(
                        "cloud.rain", "Rain within the hour.", action: underWay ? ("Head home", .rain) : nil,
                        onDismiss: { rainKnown = true }
                    )
                }
                if thankful {
                    banner("heart", "Thank you. odo warns the next riders.", onDismiss: { thankful = false })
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
        .animation(.smooth(duration: 0.25), value: rainKnown)
        .animation(.smooth(duration: 0.25), value: thankful)
        .task { await tracker.follow() }
        .task(id: tracker.route.id) { await watchForRain() }
        .task(id: thankful) {
            guard thankful else { return }
            try? await Task.sleep(for: .seconds(5))
            thankful = false
        }
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
        .sheet(item: $sheet) { sheet in
            switch sheet {
            case .help:
                HelpView(position: tracker.position, atHome: atHome) { reason in
                    self.sheet = nil
                    if let reason { Task { await reroute(reason) } } else { thankful = true }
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

    private var atHome: Bool {
        guard let position = tracker.position, let home = tracker.route.track.last?.position else { return false }
        return home.distance(to: position) < 100
    }

    private var underWay: Bool {
        rerouted || (tracker.joined && (tracker.guidance?.at ?? 0) > Self.underWay)
    }

    /// Somebody who only had a look has nothing to say about the ride.
    private func end() {
        if underWay || Date.now.timeIntervalSince(tracker.started) > Self.aWhile {
            sheet = .done
        } else {
            onClose(false)
        }
    }

    /// How long the ride took, if it was ridden to the end.
    private var minutes: Int? {
        guard tracker.guidance?.arrived == true else { return nil }
        return max(1, Int((Date.now.timeIntervalSince(tracker.started) / 60).rounded()))
    }

    private var map: some View {
        let route = tracker.route
        let at = tracker.joined ? ((tracker.guidance?.at ?? 0) / 25).rounded() * 25 : 0
        // Home is where the ride ends. After a reroute it starts wherever the rider was.
        // On the doorstep, its mark would lie under the rider.
        var markers = atHome ? [] : route.track.last.map {
            [MapMarker(id: "home", kind: .home, position: $0.position, label: "Home")]
        } ?? []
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
        if rerouting { return ("arrow.triangle.2.circlepath", "One moment", "odo is looking for another way.") }
        if tracker.signal == .denied {
            return ("location.slash", "No location", "Allow odo to use your location in Settings.")
        }
        guard let guidance = tracker.guidance else {
            return ("location.magnifyingglass", "Finding you", "Go outside for a better signal.")
        }
        if guidance.arrived { return ("flag.checkered", "You made it", "That was a good one.") }
        if !tracker.joined, let position = tracker.position {
            return ("flag.checkered", Format.distance(position.distance(to: tracker.route.start)), "to the start of your ride")
        }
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
            Image(systemName: words.icon)
                .font(.system(size: 34, weight: .semibold))
                .symbolEffect(.pulse, isActive: rerouting)
                .frame(width: 46)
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

    /// What comes up on the way. Without an action, it is only news.
    private func banner(
        _ icon: String, _ text: String, action: (title: String, reason: RerouteReason)? = nil, onDismiss: (() -> Void)? = nil
    ) -> some View {
        HStack(spacing: 12) {
            Image(systemName: icon).font(.system(size: 20, weight: .semibold)).foregroundStyle(Palette.primary)
            Text(text).frame(maxWidth: .infinity, alignment: .leading)
            if let action {
                Button(action.title) { Task { await reroute(action.reason) } }
                    .font(.odo(16, bold: true))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 16)
                    .frame(minHeight: 44)
                    .background(Palette.primary, in: .capsule)
                    .buttonStyle(.press)
                    // The turn above says what odo is doing.
                    .opacity(rerouting ? 0.6 : 1)
                    .disabled(rerouting)
            }
            if let onDismiss {
                Button("Dismiss", systemImage: "xmark", action: onDismiss)
                    .labelStyle(.iconOnly)
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(Palette.text)
                    .frame(width: 44, height: 44)
                    .contentShape(.rect)
                    .buttonStyle(.press)
            }
        }
        .padding(.leading, 16)
        .padding([.vertical, .trailing], 10)
        .background(.white, in: .rect(cornerRadius: 24))
        .floating()
    }

    // MARK: Figures

    private var figures: some View {
        // The whole ride is still to go until the rider is on it.
        let guidance = tracker.joined ? tracker.guidance : nil
        return HStack(spacing: 0) {
            figure(Format.distance(guidance?.remaining ?? tracker.route.distance), "to go")
            figure(Format.duration(guidance?.remainingTime ?? tracker.route.duration), "left")
            figure("\(Int((tracker.speed * 3.6).rounded()))", "km/h")
            Button("End", action: end)
                .font(.odo(17, bold: true))
                .lineLimit(1)
                .fixedSize()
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
            rerouted = true
            if reason == .rain || reason == .tired { rainKnown = true }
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

/// Out of reach until odo knows where the rider is.
private struct Located: ViewModifier {
    let position: LatLon?

    func body(content: Content) -> some View {
        content.disabled(position == nil).opacity(position == nil ? 0.5 : 1)
    }
}

/// Calls back with why the rider needs another way, or with nothing once a report is sent.
private struct HelpView: View {
    @Environment(OdoModel.self) private var odo
    let position: LatLon?
    /// Whether there is no way home to look for.
    let atHome: Bool
    let onDone: (RerouteReason?) -> Void
    @State private var problem: String?

    var body: some View {
        SheetPage(title: "What’s wrong?") {
            VStack(spacing: 12) {
                if !atHome {
                    WideButton("Take me home", icon: "house") { onDone(.tired) }.modifier(Located(position: position))
                }
                Text(
                    position == nil
                        ? "odo has to know where you are for this. It is still looking for you."
                        : "\(atHome ? "Tell" : "Or tell") other riders what is here:"
                )
                    .foregroundStyle(Palette.textMuted)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.top, 6)
                ForEach(HazardKind.allCases, id: \.self) { kind in
                    WideButton(kind.label, tone: .quiet) { await report(kind) }.modifier(Located(position: position))
                }
                Problem(message: problem)
            }
        }
    }

    private func report(_ kind: HazardKind) async {
        guard let position else { return }
        do {
            try await odo.client.report(HazardInput(position: position, kind: kind))
            onDone(kind == .blocked ? .blocked : nil)
        } catch {
            problem = error.localizedDescription
        }
    }
}
