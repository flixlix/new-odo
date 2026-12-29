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
    /// How much of the box the heights take. The rest is for the band below them.
    let hill: CGFloat

    init(_ samples: [ElevationSample], shown: Stretch, size: CGSize, hill: CGFloat) {
        let heights = samples.map(\.elevation)
        self.shown = shown
        self.size = size
        self.hill = hill
        low = heights.min() ?? 0
        span = max((heights.max() ?? 0) - low, Self.smallestSpan)
    }

    /// Round heights to compare the ride with, two of them at most.
    var rounds: [Double] {
        let step = [50.0, 100, 200, 250, 500].first { span / $0 <= 2 } ?? 1000
        return Array(stride(from: (low / step).rounded(.up) * step, through: low + span, by: step))
    }

    func x(_ at: Double) -> Double { (at - shown.from) / max(1, shown.to - shown.from) * size.width }
    /// The fifth above the highest point is for the numbers of the climbs.
    func y(_ elevation: Double) -> Double { hill * (0.94 - (elevation - low) / span * 0.74) }
    func at(_ x: Double) -> Double {
        shown.from + max(0, min(1, x / max(1, size.width))) * (shown.to - shown.from)
    }
}

/// The heights of the ride, with the colours of the route on the map, and a finger on it moves a dot along both.
/// The steepness of a climb belongs to its height, so it fills the hill. Everything else goes into a band below,
/// where each kilometre is as wide as the next.
struct RideGraph: View {
    /// Metres of ascent from which a climb gets its number without being asked for, here and on the map.
    static let notable = 40.0
    /// Room for the heights on the right.
    private static let gutter: CGFloat = 36

    @Environment(RouteFocus.self) private var focus
    let samples: [ElevationSample]
    let shown: Stretch
    /// The topic of the colours, or `nil` in the preview.
    let lens: Lens?
    let paints: [Paint]
    let climbs: [Climb]
    let wind: [WindEffect]
    /// Someone takes over, so nothing should move by itself any more.
    let onTouch: () -> Void

    private var solid: Bool { lens == .climbs }
    /// The colour under the line where there is nothing to say.
    private var ground: Color { Color(hex: solid ? "#DDEFE6" : "#E6EBE5") }
    private var band: CGFloat { lens == .wind ? 24 : 8 }

    var body: some View {
        VStack(spacing: 4) {
            GeometryReader { box in
                let heights = heights(in: box.size)
                profile(heights)
                    .overlay { numbers(heights) }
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
            .padding(.trailing, Self.gutter)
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

    private func heights(in size: CGSize) -> Heights {
        Heights(samples, shown: shown, size: size, hill: solid ? size.height : size.height - band - 3)
    }

    private func profile(_ heights: Heights) -> some View {
        Canvas { context, size in
            func points(_ part: Stretch) -> [CGPoint] {
                let inside = samples.filter { $0.at > part.from && $0.at < part.to }.map { ($0.at, $0.elevation) }
                let ends = [part.from, part.to].map { ($0, samples.elevation(at: $0)) }
                return ([ends[0]] + inside + [ends[1]]).map { CGPoint(x: heights.x($0.0), y: heights.y($0.1)) }
            }
            for round in heights.rounds {
                context.fill(Path(CGRect(x: 0, y: heights.y(round), width: size.width, height: 1)), with: .color(Palette.line))
            }
            let line = points(shown)
            context.fill(.area(under: line, to: heights.hill), with: .color(ground))
            let parts = paints.filter { $0.stretch.to > shown.from && $0.stretch.from < shown.to }.map {
                Paint(
                    stretch: Stretch(from: max($0.stretch.from, shown.from), to: min($0.stretch.to, shown.to)),
                    color: $0.color
                )
            }
            for part in parts {
                let color = part.color.opacity(solid ? 1 : 0.22)
                context.fill(.area(under: points(part.stretch), to: heights.hill), with: .color(color))
            }
            context.stroke(.line(through: line), with: .color(Palette.text), style: .init(lineWidth: 2, lineJoin: .round))
            if lens == .wind {
                drawWind(parts, heights, in: context)
            } else if !solid {
                drawBand(parts, heights, in: context)
            }
        }
    }

    /// What lies along the way, however high the hill above it is.
    private func drawBand(_ parts: [Paint], _ heights: Heights, in context: GraphicsContext) {
        let top = heights.size.height - band
        context.fill(Path(CGRect(x: 0, y: top, width: heights.size.width, height: band)), with: .color(ground))
        for part in parts {
            let from = heights.x(part.stretch.from)
            let width = max(2, heights.x(part.stretch.to) - from - 1)
            context.fill(Path(CGRect(x: from, y: top, width: width, height: band)), with: .color(part.color))
        }
    }

    /// How strong the wind is along the way: up where it pushes, down where it is in the way.
    private func drawWind(_ parts: [Paint], _ heights: Heights, in context: GraphicsContext) {
        // Kilometres an hour that fill the band. A stronger wind stretches the scale, a breeze stays small.
        let most = max(12, wind.map { abs($0.effect) }.max() ?? 0)
        let middle = heights.size.height - band / 2
        context.fill(Path(CGRect(x: 0, y: middle, width: heights.size.width, height: 1)), with: .color(Palette.line))
        for (here, next) in zip(wind, wind.dropFirst()) {
            let (from, to) = (max(here.at, shown.from), min(next.at, shown.to))
            guard to > from else { continue }
            let color = parts.first { (from + to) / 2 >= $0.stretch.from && (from + to) / 2 < $0.stretch.to }?.color
            let height = max(1, abs(here.effect) / most * band / 2)
            let bar = CGRect(
                x: heights.x(from), y: here.effect > 0 ? middle - height : middle,
                width: max(1, heights.x(to) - heights.x(from) - 1), height: height
            )
            context.fill(Path(bar), with: .color(color ?? ground))
        }
    }

    /// The round heights on the right, and the climbs at their tops, numbered as on the map.
    private func numbers(_ heights: Heights) -> some View {
        ZStack(alignment: .topLeading) {
            ForEach(heights.rounds, id: \.self) { round in
                Text(round == heights.rounds.last ? Format.metres(round) : "\(Int(round))")
                    .fixedSize()
                    .frame(width: Self.gutter, alignment: .trailing)
                    .position(x: heights.size.width + Self.gutter / 2, y: heights.y(round) - 6)
            }
            ForEach(tops(heights), id: \.self) { index in
                let top = climbs[index].to
                Text("\(index + 1)")
                    .font(.numbers(10, bold: true, style: .caption2))
                    .foregroundStyle(.white)
                    .frame(width: 16, height: 16)
                    .background(Palette.text, in: .circle)
                    .position(x: heights.x(top), y: heights.y(samples.elevation(at: top)) - 11)
            }
        }
        .font(.numbers(12, style: .caption2))
        .foregroundStyle(Palette.textMuted)
        .dynamicTypeSize(...DynamicTypeSize.large)
        .allowsHitTesting(false)
    }

    /// Where two numbers would touch, the higher climb keeps its own.
    private func tops(_ heights: Heights) -> [Int] {
        guard solid else { return [] }
        let zoomed = shown.to - shown.from < (samples.last?.at ?? 0) - 1
        var kept: [Int] = []
        for (index, climb) in climbs.enumerated().sorted(by: { $0.element.ascent > $1.element.ascent })
        where climb.to > shown.from && climb.to <= shown.to && (zoomed || climb.ascent >= Self.notable) {
            if kept.allSatisfy({ abs(heights.x(climbs[$0].to) - heights.x(climb.to)) >= 18 }) { kept.append(index) }
        }
        return kept
    }

    private var axis: some View {
        GeometryReader { box in
            let heights = heights(in: CGSize(width: box.size.width - Self.gutter, height: box.size.height))
            // The last number leaves room for the end of the axis, however narrow the graph is.
            ForEach(ticks(in: shown).filter { heights.x($0) < heights.size.width - 18 }, id: \.self) { tick in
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
