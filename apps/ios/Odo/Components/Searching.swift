import OdoKit
import SwiftUI

/// The loops that odo tries, one after the other, for as long as it searches.
struct Searching: View {
    /// Seconds after which the rider wants to know that odo is still at it.
    private static let long = 9.0

    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var stillAtIt = false
    let wishes: RideWishes
    let color: Color
    let steps: [SearchStep]

    var body: some View {
        VStack(spacing: 12) {
            TriedLoop(track: steps.loops.last, color: color, calm: calm)
                .aspectRatio(106 / 78, contentMode: .fit)
                .frame(height: 100)
            Text(words)
                .font(.odo(15))
                .foregroundStyle(Palette.textMuted)
                .lineLimit(1)
                .padding(.horizontal, 20)
                .id(words)
                .transition(
                    .asymmetric(insertion: .opacity.combined(with: .offset(y: calm ? 0 : 6)), removal: .identity)
                )
        }
        .animation(.smooth(duration: 0.26), value: words)
        .frame(maxWidth: .infinity)
        .accessibilityElement()
        .accessibilityLabel("Looking for a ride")
        .task(id: steps.count) {
            stillAtIt = false
            try? await Task.sleep(for: .seconds(Self.long))
            // How long a step takes is up to the routing service.
            if !Task.isCancelled { stillAtIt = true }
        }
    }

    private var words: String {
        stillAtIt && steps.isRouting ? "Still working out the roads" : steps.words(stop: wishes.stop)
    }
}

/// A loop with a rider on it. A real one is drawn from its start, as if with a pen, while the one before fades.
private struct TriedLoop: View {
    private static let box = CGSize(width: 106, height: 78)
    private static let edge = 7.0

    @State private var began = Date.now
    @State private var path = Self.someLoop
    @State private var before: Path?
    @State private var drawnAt = Date.distantPast
    let track: [TrackPoint]?
    let color: Color
    let calm: Bool

    var body: some View {
        TimelineView(.animation) { timeline in
            let elapsed = max(0, timeline.date.timeIntervalSince(began))
            let since = max(0, timeline.date.timeIntervalSince(drawnAt))
            Canvas { context, size in
                context.scaleBy(x: size.width / Self.box.width, y: size.height / Self.box.height)
                if let before, since < 0.32 {
                    var fading = context
                    fading.opacity = 1 - since / 0.32
                    Self.way(before, in: fading)
                }
                var drawn = context
                // Without movement the next loop only fades in.
                if calm { drawn.opacity = min(1, since / 0.2) }
                let share = calm ? 1 : Self.eased(min(1, since / 0.7))
                Self.way(share < 1 ? path.trimmedPath(from: 0, to: share) : path, in: drawn)

                var riding = drawn
                riding.opacity *= calm ? 1 : min(1, max(0, (since - 0.5) / 0.2))
                // Slow instead of still, so it remains clear that odo is at work.
                ride(at: (elapsed / (calm ? 12 : 2.4)).truncatingRemainder(dividingBy: 1), in: riding)
            }
        }
        .onChange(of: track, initial: true) {
            guard let track, track.count > 1 else { return }
            before = path
            path = Self.path(of: track)
            drawnAt = .now
        }
    }

    private static let line = StrokeStyle(lineWidth: 4, lineCap: .round, lineJoin: .round)

    private static func way(_ path: Path, in context: GraphicsContext) {
        context.stroke(path, with: .color(Palette.line), style: line)
    }

    private func ride(at progress: Double, in context: GraphicsContext) {
        let head = progress + 0.3
        context.stroke(path.trimmedPath(from: progress, to: min(1, head)), with: .color(color), style: Self.line)
        if head > 1 {
            context.stroke(path.trimmedPath(from: 0, to: head - 1), with: .color(color), style: Self.line)
        }
        let place = max(0.001, head.truncatingRemainder(dividingBy: 1))
        if let rider = path.trimmedPath(from: 0, to: place).currentPoint {
            context.fill(Self.circle(at: rider, radius: 7), with: .color(.white))
            context.fill(Self.circle(at: rider, radius: 4.5), with: .color(color))
        }
    }

    private static func circle(at center: CGPoint, radius: Double) -> Path {
        Path(ellipseIn: CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2))
    }

    private static func eased(_ share: Double) -> Double {
        share < 0.5 ? 4 * pow(share, 3) : 1 - pow(2 - 2 * share, 3) / 2
    }

    /// As large as the box allows, and in the middle of it.
    private static func path(of track: [TrackPoint]) -> Path {
        // Degrees of longitude get shorter towards the poles.
        let squeeze = cos((track.first?.lat ?? 0) * .pi / 180)
        let shape = Path.line(through: track.map { CGPoint(x: $0.lon * squeeze, y: -$0.lat) })
        let bounds = shape.boundingRect
        let scale = min(
            (box.width - 2 * edge) / max(bounds.width, 1e-6), (box.height - 2 * edge) / max(bounds.height, 1e-6)
        )
        return shape.applying(
            CGAffineTransform(translationX: -bounds.midX, y: -bounds.midY)
                .concatenating(CGAffineTransform(scaleX: scale, y: scale))
                .concatenating(CGAffineTransform(translationX: box.width / 2, y: box.height / 2))
        )
    }

    /// Stands in until odo has a loop to show. The same as in `apps/web/src/components/searching.tsx`.
    private static let someLoop = Path { path in
        func curve(_ x1: Double, _ y1: Double, _ x2: Double, _ y2: Double, _ x: Double, _ y: Double) {
            path.addCurve(
                to: CGPoint(x: x, y: y), control1: CGPoint(x: x1, y: y1), control2: CGPoint(x: x2, y: y2)
            )
        }
        path.move(to: CGPoint(x: 16, y: 50))
        curve(4, 34, 12, 12, 32, 10)
        curve(46, 8, 50, 20, 62, 14)
        curve(76, 6, 96, 10, 98, 28)
        curve(100, 42, 86, 44, 84, 54)
        curve(82, 68, 60, 72, 44, 66)
        curve(32, 62, 24, 62, 16, 50)
    }
}
