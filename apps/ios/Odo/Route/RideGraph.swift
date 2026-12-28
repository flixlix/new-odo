import OdoKit
import SwiftUI

/// Maps a stretch of the ride onto a box. Heights keep the scale of the whole ride, so a zoom exaggerates nothing.
nonisolated struct Heights {
    /// Metres. A ride with less height than this between its ends looks as flat as it feels.
    static let smallestSpan = 150.0

    let shown: Stretch
    let low: Double
    let span: Double
    let size: CGSize

    init(_ samples: [ElevationSample], shown: Stretch, size: CGSize) {
        let heights = samples.map(\.elevation)
        self.shown = shown
        self.size = size
        low = heights.min() ?? 0
        span = max((heights.max() ?? 0) - low, Self.smallestSpan)
    }

    func x(_ at: Double) -> Double { (at - shown.from) / max(1, shown.to - shown.from) * size.width }
    func y(_ elevation: Double) -> Double { size.height * (0.96 - (elevation - low) / span * 0.74) }
    func at(_ x: Double) -> Double {
        shown.from + max(0, min(1, x / max(1, size.width))) * (shown.to - shown.from)
    }
}

/// The heights of the ride. The area under the line has the colours of the route on the map,
/// and a finger on it moves a dot along both.
struct RideGraph: View {
    @Environment(RouteFocus.self) private var focus
    let samples: [ElevationSample]
    let shown: Stretch
    /// The colour under the line where there is nothing to say.
    let ground: Color
    let paints: [Paint]
    /// Someone takes over, so nothing should move by itself any more.
    let onTouch: () -> Void

    var body: some View {
        VStack(spacing: 4) {
            GeometryReader { box in
                let heights = Heights(samples, shown: shown, size: box.size)
                profile(heights)
                    .overlay { GraphMark(samples: samples, heights: heights) }
                    .contentShape(.rect)
                    .gesture(
                        DragGesture(minimumDistance: 0)
                            .onChanged { touch in
                                onTouch()
                                focus.point(at: heights.at(touch.location.x))
                            }
                            .onEnded { _ in focus.point(at: nil) }
                    )
            }
            axis
        }
        .accessibilityElement()
        .accessibilityLabel("Heights of the ride")
        .accessibilityAdjustableAction { direction in
            onTouch()
            let step = (shown.to - shown.from) / 20 * (direction == .increment ? 1 : -1)
            focus.point(at: max(shown.from, min(shown.to, (focus.cursor ?? shown.from) + step)))
        }
        .modifier(SpokenCursor(samples: samples))
    }

    private func profile(_ heights: Heights) -> some View {
        Canvas { context, size in
            func points(_ part: Stretch) -> [CGPoint] {
                let inside = samples.filter { $0.at > part.from && $0.at < part.to }.map { ($0.at, $0.elevation) }
                let ends = [part.from, part.to].map { ($0, samples.elevation(at: $0)) }
                return ([ends[0]] + inside + [ends[1]]).map { CGPoint(x: heights.x($0.0), y: heights.y($0.1)) }
            }
            let line = points(shown)
            context.fill(.area(under: line, to: size.height), with: .color(ground))
            for paint in paints where paint.stretch.to > shown.from && paint.stretch.from < shown.to {
                let part = Stretch(from: max(paint.stretch.from, shown.from), to: min(paint.stretch.to, shown.to))
                context.fill(.area(under: points(part), to: size.height), with: .color(paint.color))
            }
            context.stroke(.line(through: line), with: .color(Palette.text), style: .init(lineWidth: 2, lineJoin: .round))
        }
    }

    private var axis: some View {
        GeometryReader { box in
            let heights = Heights(samples, shown: shown, size: box.size)
            // The last number leaves room for the end of the axis, however narrow the graph is.
            ForEach(ticks(in: shown).filter { heights.x($0) < box.size.width - 56 }, id: \.self) { tick in
                Text((tick / 1000).formatted(.number.locale(Locale(identifier: "en_US"))))
                    .fixedSize()
                    .position(x: max(4, heights.x(tick)), y: 7)
            }
            Text(Format.end(shown.to)).frame(maxWidth: .infinity, alignment: .trailing)
        }
        .font(.numbers(12, style: .caption2))
        .foregroundStyle(Palette.textMuted)
        .frame(height: 14)
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
    }
}

/// Reads the cursor by itself, so that the drawing below stays as it is while the dot moves.
private struct GraphMark: View {
    @Environment(RouteFocus.self) private var focus
    let samples: [ElevationSample]
    let heights: Heights

    var body: some View {
        let shown = heights.shown
        if let at = focus.cursor, at >= shown.from, at <= shown.to {
            let x = heights.x(at)
            Palette.text.frame(width: 1).position(x: x, y: heights.size.height / 2)
            Circle()
                .fill(Palette.text)
                .stroke(.white, lineWidth: 2)
                .frame(width: 11, height: 11)
                .position(x: x, y: heights.y(samples.elevation(at: at)))
        } else if let peak = samples.filter({ $0.at >= shown.from && $0.at <= shown.to })
            .max(by: { $0.elevation < $1.elevation }) {
            Text(Format.metres(peak.elevation))
                .font(.numbers(12, style: .caption2))
                .dynamicTypeSize(...DynamicTypeSize.xLarge)
                .foregroundStyle(Palette.textMuted)
                .fixedSize()
                .position(
                    x: max(20, min(heights.size.width - 20, heights.x(peak.at))),
                    y: heights.y(peak.elevation) - 9
                )
        }
    }
}

private struct SpokenCursor: ViewModifier {
    @Environment(RouteFocus.self) private var focus
    let samples: [ElevationSample]

    func body(content: Content) -> some View {
        let at = focus.cursor
        content.accessibilityValue(at.map { "\(Format.mark($0)), \(Format.metres(samples.elevation(at: $0)))" } ?? "")
    }
}
