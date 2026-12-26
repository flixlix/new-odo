import OdoKit
import SwiftUI

/// A little ride around a loop, for as long as odo searches for the real one.
struct Searching: View {
    private static let phraseTime = 2.4

    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var began = Date.now
    let wishes: RideWishes
    let color: Color

    var body: some View {
        TimelineView(.animation) { timeline in
            let elapsed = max(0, timeline.date.timeIntervalSince(began))
            let phrases = wishes.searchPhrases
            let turn = Int(elapsed / Self.phraseTime)
            VStack(spacing: 12) {
                // Slow instead of still, so it remains clear that odo is at work.
                loop(at: (elapsed / (calm ? 12 : 2.8)).truncatingRemainder(dividingBy: 1))
                    .aspectRatio(106 / 78, contentMode: .fit)
                    .frame(height: 100)
                Text(phrases[turn % phrases.count])
                    .font(.odo(15))
                    .foregroundStyle(Palette.textMuted)
                    .id(turn)
                    .transition(.opacity.combined(with: .offset(y: calm ? 0 : 6)))
                    .animation(.smooth(duration: 0.26), value: turn)
            }
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement()
        .accessibilityLabel("Looking for a ride")
    }

    private func loop(at progress: Double) -> some View {
        Canvas { context, size in
            let scale = size.width / 106
            let path = Self.path.applying(
                CGAffineTransform(translationX: -4, y: -10).concatenating(CGAffineTransform(scaleX: scale, y: scale))
            )
            let line = StrokeStyle(lineWidth: 5 * scale, lineCap: .round, lineJoin: .round)
            context.stroke(path, with: .color(Palette.line), style: line)

            let head = progress + 0.3
            context.stroke(path.trimmedPath(from: progress, to: min(1, head)), with: .color(color), style: line)
            if head > 1 {
                context.stroke(path.trimmedPath(from: 0, to: head - 1), with: .color(color), style: line)
            }

            dot(at: CGPoint(x: 16 * scale, y: 50 * scale), radius: 5.5 * scale, border: 1.5 * scale, Palette.text, in: context)
            let place = head.truncatingRemainder(dividingBy: 1)
            if let rider = path.trimmedPath(from: 0, to: max(0.001, place)).currentPoint {
                dot(at: rider, radius: 5 * scale, border: 2.5 * scale, color, in: context)
            }
        }
    }

    private func dot(
        at center: CGPoint, radius: Double, border: Double, _ color: Color, in context: GraphicsContext
    ) {
        func circle(_ radius: Double) -> Path {
            Path(ellipseIn: CGRect(x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2))
        }
        context.fill(circle(radius + border), with: .color(.white))
        context.fill(circle(radius), with: .color(color))
    }

    /// The same loop as in `apps/web/src/components/searching.tsx`.
    private static let path = Path { path in
        func curve(_ x1: Double, _ y1: Double, _ x2: Double, _ y2: Double, _ x: Double, _ y: Double) {
            path.addCurve(
                to: CGPoint(x: x, y: y), control1: CGPoint(x: x1, y: y1), control2: CGPoint(x: x2, y: y2)
            )
        }
        path.move(to: CGPoint(x: 20, y: 60))
        curve(8, 44, 16, 22, 36, 20)
        curve(50, 18, 54, 30, 66, 24)
        curve(80, 16, 100, 20, 102, 38)
        curve(104, 52, 90, 54, 88, 64)
        curve(86, 78, 64, 82, 48, 76)
        curve(36, 72, 28, 72, 20, 60)
    }
}
