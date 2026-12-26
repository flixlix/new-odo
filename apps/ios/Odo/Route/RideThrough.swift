import OdoKit
import QuartzCore
import UIKit

/// Moves along the ride by itself: the whole way in under half a minute.
@Observable
final class RideThrough {
    private static let seconds = 28.0

    private let route: Route
    private let focus: RouteFocus
    private(set) var playing = false
    /// Whether the dot flows along the way, rather than jumping from section to section.
    private(set) var flowing = false
    @ObservationIgnored private var link: CADisplayLink?
    @ObservationIgnored private var steps: Task<Void, Never>?
    @ObservationIgnored private var last: CFTimeInterval = 0

    init(route: Route, focus: RouteFocus) {
        self.route = route
        self.focus = focus
    }

    func play() {
        guard !playing else { return }
        let start = focus.cursor ?? (route.sections.indices.contains(focus.section) ? route.sections[focus.section].from : 0)
        playing = true
        focus.point(at: start)
        if UIAccessibility.isReduceMotionEnabled {
            steps = Task { await walk() }
        } else {
            flowing = true
            last = 0
            let link = CADisplayLink(target: self, selector: #selector(move))
            link.add(to: .main, forMode: .common)
            self.link = link
        }
    }

    func stop() {
        guard playing else { return }
        link?.invalidate()
        steps?.cancel()
        (link, steps, playing, flowing) = (nil, nil, false, false)
    }

    private func end() {
        stop()
        focus.reset()
    }

    @objc private func move(_ link: CADisplayLink) {
        // The first frame has nothing before it, and an app in the background should not jump ahead afterwards.
        let passed = last == 0 ? 0 : min(link.timestamp - last, 0.1)
        last = link.timestamp
        let next = (focus.cursor ?? 0) + passed / Self.seconds * route.distance
        if next >= route.distance { end() } else { focus.point(at: next) }
    }

    private func walk() async {
        let pause = Self.seconds / Double(max(1, route.sections.count))
        while !Task.isCancelled {
            try? await Task.sleep(for: .seconds(pause))
            guard !Task.isCancelled else { return }
            guard let next = route.sections.first(where: { $0.from > focus.cursor ?? 0 }) else { return end() }
            focus.point(at: next.from)
        }
    }
}
