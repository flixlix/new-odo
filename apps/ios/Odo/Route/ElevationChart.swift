import OdoKit
import SwiftUI

/// Height over distance, with the climbs marked. A finger on it moves a dot along the map.
struct ElevationChart: View {
    let track: [TrackPoint]
    let climbs: [Climb]
    /// The climb drawn in its colours. The others stay grey.
    var selected: Int?
    /// Shows only this part.
    var stretch: Stretch?
    var cursor: Binding<Double?>?
    var onSelect: ((Int) -> Void)?

    private nonisolated struct Scale {
        let from: Double
        let to: Double
        let low: Double
        let span: Double
        let size: CGSize

        func x(_ at: Double) -> Double { (at - from) / max(1, to - from) * size.width }
        func y(_ elevation: Double) -> Double { size.height * (0.94 - (elevation - low) / span * 0.88) }
        func at(_ x: Double) -> Double { from + max(0, min(1, x / size.width)) * (to - from) }
    }

    var body: some View {
        let shown = stretch ?? Stretch(from: 0, to: track.length)
        let samples = track.elevations(step: max(25, (shown.to - shown.from) / 220))
            .filter { $0.at >= shown.from && $0.at <= shown.to }
        let low = samples.map(\.elevation).min() ?? 0
        let high = samples.map(\.elevation).max() ?? 0
        HStack(alignment: .top, spacing: 8) {
            VStack(spacing: 5) {
                GeometryReader { box in
                    let scale = Scale(from: shown.from, to: shown.to, low: low, span: max(high - low, 60), size: box.size)
                    profile(samples, scale)
                        .contentShape(.rect)
                        .onTapGesture { point in tap(scale.at(point.x)) }
                        .gesture(SidewaysPan { x in cursor?.wrappedValue = x.map(scale.at) })
                        .overlay { mark(samples, scale) }
                }
                axis(shown)
            }
            VStack(alignment: .trailing) {
                Text(Format.metres(high))
                Spacer()
                Text(Format.metres(low))
            }
            .font(.numbers(11, style: .caption2))
            .foregroundStyle(Palette.textMuted)
            .padding(.bottom, 20)
        }
        .accessibilityElement()
        .accessibilityLabel("Elevation between \(Format.metres(low)) and \(Format.metres(high))")
    }

    private func profile(_ samples: [ElevationSample], _ scale: Scale) -> some View {
        Canvas { context, size in
            func points(_ from: Double, _ to: Double) -> [CGPoint] {
                samples.filter { $0.at >= from && $0.at <= to }.map { CGPoint(x: scale.x($0.at), y: scale.y($0.elevation)) }
            }
            for share in [0.06, 0.5, 0.94] {
                context.stroke(.level(size.height * share, width: size.width), with: .color(Color(hex: "#D9E1DE")), style: .grid)
            }
            for (index, climb) in climbs.enumerated() {
                if index == selected {
                    for piece in climb.pieces {
                        context.fill(.area(under: points(piece.from, piece.to), to: size.height), with: .color(piece.steepness.color))
                    }
                } else {
                    context.fill(.area(under: points(climb.from, climb.to), to: size.height), with: .color(Color(hex: "#DFE4E2")))
                }
            }
            let line = points(scale.from, scale.to)
            context.stroke(.line(through: line), with: .color(Palette.text), style: .init(lineWidth: 2, lineJoin: .round))
        }
    }

    private func tap(_ at: Double) {
        if let index = climbs.firstIndex(where: { $0.from <= at && $0.to >= at }) { onSelect?(index) }
    }

    @ViewBuilder private func mark(_ samples: [ElevationSample], _ scale: Scale) -> some View {
        if let at = cursor?.wrappedValue, let here = samples.first(where: { $0.at >= at }) {
            let x = scale.x(here.at)
            ZStack {
                Palette.primary.frame(width: 1).position(x: x, y: scale.size.height / 2)
                Circle()
                    .fill(Palette.primary)
                    .stroke(.white, lineWidth: 2)
                    .frame(width: 12, height: 12)
                    .position(x: x, y: scale.y(here.elevation))
                Text(Format.metres(here.elevation))
                    .font(.numbers(11, style: .caption2))
                    .foregroundStyle(.white)
                    .padding(.horizontal, 6)
                    .padding(.vertical, 3)
                    .background(Palette.text, in: .rect(cornerRadius: 6))
                    .position(x: x + (x > scale.size.width * 0.6 ? -34 : 34), y: 8)
            }
            .allowsHitTesting(false)
        }
    }

    /// Kilometre marks at a round distance, about four of them.
    private func axis(_ shown: Stretch) -> some View {
        let rough = (shown.to - shown.from) / 4
        let step = [100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].first { $0 >= rough } ?? 100_000
        let ticks = Array(stride(from: (shown.from / step).rounded(.up) * step, through: shown.to, by: step))
        return GeometryReader { box in
            ForEach(ticks, id: \.self) { tick in
                let x = (tick - shown.from) / max(1, shown.to - shown.from) * box.size.width
                // Marks can be 200 m apart, so they are not rounded like distances.
                Text((tick / 1000).formatted(.number.locale(Locale(identifier: "en_US"))))
                    .fixedSize()
                    .position(x: max(5, min(box.size.width - 8, x)), y: 7)
            }
        }
        .font(.numbers(11, style: .caption2))
        .foregroundStyle(Palette.textMuted)
        .frame(height: 15)
    }
}

/// Follows a finger that moves sideways, and leaves every other drag to the page, so that it still scrolls.
/// A SwiftUI `DragGesture` would hold on to both.
private struct SidewaysPan: UIGestureRecognizerRepresentable {
    /// Gets where the finger is, and `nil` once it is gone.
    let onMove: (Double?) -> Void

    final class Coordinator: NSObject, UIGestureRecognizerDelegate {
        func gestureRecognizerShouldBegin(_ recognizer: UIGestureRecognizer) -> Bool {
            guard let pan = recognizer as? UIPanGestureRecognizer else { return true }
            let velocity = pan.velocity(in: pan.view)
            return abs(velocity.x) > abs(velocity.y)
        }
    }

    func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

    func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
        let pan = UIPanGestureRecognizer()
        pan.delegate = context.coordinator
        return pan
    }

    func handleUIGestureRecognizerAction(_ recognizer: UIPanGestureRecognizer, context: Context) {
        switch recognizer.state {
        case .began, .changed: onMove(context.converter.localLocation.x)
        default: onMove(nil)
        }
    }
}

extension Steepness {
    var color: Color {
        switch self {
        case .light: Palette.climbLight
        case .medium: Palette.climbMedium
        case .hard: Palette.climbHard
        case .extreme: Palette.climbExtreme
        }
    }
}
