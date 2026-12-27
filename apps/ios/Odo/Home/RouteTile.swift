import OdoKit
import SwiftUI

/// A ride in the colour of its profile.
struct RouteTile: View {
    @Environment(OdoModel.self) private var odo
    let profile: RouteProfile
    let open: (Route) -> Void
    @ScaledMetric private var height = 190.0

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                Circle().fill(Color(hex: profile.color)).frame(width: 10, height: 10)
                Text(profile.name).font(.odo(14, bold: true)).foregroundStyle(Palette.textMuted).lineLimit(1)
            }
            .padding(.leading, 20)
            .padding(.trailing, 60)
            .padding(.top, 16)
            card
        }
        .frame(maxWidth: .infinity, alignment: .topLeading)
        .frame(height: height, alignment: .topLeading)
        .background(.white)
        .clipShape(.rect(cornerRadius: 28))
        .floating()
    }

    @ViewBuilder private var card: some View {
        if odo.start == nil {
            Text("Choose where you start, and odo finds a ride for you.").font(.odo(18)).padding(20)
        } else {
            switch odo.suggestions[profile.id] {
            case .loaded(let route): ride(route)
            case .failed(let message):
                VStack(alignment: .leading, spacing: 12) {
                    Text(message).font(.odo(15))
                    Spacer(minLength: 0)
                    WideButton("Try again", tone: .quiet) { await odo.suggest(for: profile) }
                }
                .padding(20)
            case .loading, nil:
                Searching(wishes: profile.wishes, color: Color(hex: profile.color))
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
    }

    private func ride(_ route: Route) -> some View {
        Button {
            open(route)
        } label: {
            VStack(alignment: .leading, spacing: 0) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(route.name).font(.odo(21, bold: true, style: .title3)).lineLimit(1).padding(.trailing, 32)
                    HStack(alignment: .firstTextBaseline, spacing: 14) {
                        Amount(Format.duration(route.duration), size: 17)
                        Amount(Format.distance(route.distance), size: 17)
                        Amount("↑ \(Format.metres(route.ascent))", size: 17)
                    }
                    .minimumScaleFactor(0.8)
                    Text(route.difficulty.label).font(.odo(14)).foregroundStyle(Palette.textMuted)
                }
                .foregroundStyle(Palette.text)
                .padding(.horizontal, 20)
                .padding(.top, 4)
                Spacer(minLength: 8)
                Hills(
                    heights: route.sparkline, low: route.minElevation, high: route.maxElevation, color: Color(hex: profile.color)
                )
                .frame(height: 60)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .contentShape(.rect)
        }
        .buttonStyle(.press)
        .accessibilityIdentifier("ride")
        .overlay(alignment: .topTrailing) {
            Button("Suggest another ride", systemImage: "shuffle") {
                Task { await odo.suggest(for: profile, refresh: true) }
            }
            .labelStyle(.iconOnly)
            .foregroundStyle(Palette.textMuted)
            .frame(width: 48, height: 48)
            // Next to the name of the profile, above the ride itself.
            .offset(x: -4, y: -30)
        }
    }
}

/// The heights of a ride as a landscape in the colour of its profile.
struct Hills: View {
    /// The share of the height that is ground, so that the flattest ride still shows its colour.
    private static let ground = 0.26

    let heights: [Double]
    let low: Double
    let high: Double
    let color: Color

    var body: some View {
        Canvas { context, size in
            guard heights.count > 1 else { return }
            // Flat rides should look flat, not like a mountain range drawn from ten metres.
            let span = max(high - low, Heights.smallestSpan)
            let points = heights.enumerated().map { index, height in
                let share = Self.ground + (height - low) / span * (0.98 - Self.ground)
                return CGPoint(x: size.width * Double(index) / Double(heights.count - 1), y: size.height * (1 - share))
            }
            context.fill(.area(under: points, to: size.height), with: .color(color))
        }
        .accessibilityHidden(true)
    }
}

extension Path {
    static func line(through points: [CGPoint]) -> Path {
        Path { path in path.addLines(points) }
    }

    static func area(under points: [CGPoint], to bottom: CGFloat) -> Path {
        Path { path in
            guard let first = points.first, let last = points.last else { return }
            path.move(to: CGPoint(x: first.x, y: bottom))
            for point in points { path.addLine(to: point) }
            path.addLine(to: CGPoint(x: last.x, y: bottom))
            path.closeSubpath()
        }
    }
}
