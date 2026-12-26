import OdoKit
import SwiftUI

/// A ride in the colour of its profile.
struct RouteTile: View {
    @Environment(OdoModel.self) private var odo
    let profile: RouteProfile
    let open: (Route) -> Void

    var body: some View {
        VStack(spacing: 0) {
            card
                .frame(maxWidth: .infinity, minHeight: 172, alignment: .topLeading)
                .background(.white, in: .rect(cornerRadius: 22))
            Text(profile.name)
                .font(.odo(16, bold: true))
                .foregroundStyle(.white)
                .shadow(color: .black.opacity(0.28), radius: 1, y: 1)
                .lineLimit(1)
                .padding(.top, 9)
                .padding(.bottom, 7)
        }
        .padding(6)
        .background(Color(hex: profile.color), in: .rect(cornerRadius: 28))
        .floating()
    }

    @ViewBuilder private var card: some View {
        if odo.start == nil {
            Text("Choose where you start, and odo finds a ride for you.").padding(18)
        } else {
            switch odo.suggestions[profile.id] {
            case .loaded(let route): ride(route)
            case .failed(let message):
                VStack(alignment: .leading, spacing: 12) {
                    Text(message).font(.odo(15))
                    Spacer(minLength: 0)
                    WideButton("Try again", tone: .quiet) { await odo.suggest(for: profile) }
                }
                .padding(18)
            case .loading, nil: Waiting()
            }
        }
    }

    private func ride(_ route: Route) -> some View {
        Button {
            open(route)
        } label: {
            VStack(alignment: .leading, spacing: 0) {
                Text(route.name).font(.odo(21, bold: true, style: .title3)).lineLimit(1).padding(.trailing, 36)
                Text(facts(route)).font(.numbers(14)).lineLimit(1).minimumScaleFactor(0.8).padding(.top, 3)
                DifficultyDots(difficulty: route.difficulty).padding(.top, 9)
                Sparkline(route: route, color: Color(hex: profile.color)).frame(height: 62).padding(.top, 12)
            }
            .padding(18)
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
            .frame(width: 52, height: 52)
        }
    }

    private func facts(_ route: Route) -> String {
        [Format.duration(route.duration), Format.distance(route.distance), Format.metres(route.ascent)]
            .joined(separator: " · ")
    }
}

private struct Waiting: View {
    @State private var dim = false

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Capsule().frame(width: 180, height: 22)
            Capsule().frame(width: 230, height: 14)
            Spacer(minLength: 0)
            RoundedRectangle(cornerRadius: 12).frame(height: 62)
        }
        .foregroundStyle(Color(hex: "#E9EFEC"))
        .opacity(dim ? 0.5 : 1)
        .animation(.easeInOut(duration: 0.8).repeatForever(), value: dim)
        .onAppear { dim = true }
        .padding(18)
        .accessibilityElement()
        .accessibilityLabel("Looking for a ride")
    }
}

/// The shape of the ride on a tile, between its highest and lowest point.
struct Sparkline: View {
    let route: Route
    let color: Color

    var body: some View {
        HStack(spacing: 8) {
            Canvas { context, size in
                let heights = route.sparkline
                guard heights.count > 1 else { return }
                // Flat rides should look flat, not like a mountain range drawn from ten metres.
                let span = max(route.maxElevation - route.minElevation, 80)
                func y(_ share: Double) -> Double { size.height * (0.9 - share * 0.8) }
                for share in [0, 0.5, 1] {
                    context.stroke(.level(y(share), width: size.width), with: .color(Color(hex: "#D9E1DE")), style: .grid)
                }
                let points = heights.enumerated().map { index, height in
                    CGPoint(
                        x: size.width * Double(index) / Double(heights.count - 1),
                        y: y((height - route.minElevation) / span)
                    )
                }
                context.fill(.area(under: points, to: size.height), with: .color(color.opacity(0.16)))
                context.stroke(.line(through: points), with: .color(color), style: .init(lineWidth: 2.25, lineJoin: .round))
            }
            VStack(alignment: .trailing) {
                Text(Format.metres(route.maxElevation))
                Spacer()
                Text(Format.metres(route.minElevation))
            }
            .font(.numbers(11, style: .caption2))
            .foregroundStyle(Palette.textMuted)
        }
        .accessibilityHidden(true)
    }
}

extension StrokeStyle {
    static var grid: StrokeStyle { StrokeStyle(lineWidth: 1, dash: [3, 3]) }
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

    static func level(_ y: CGFloat, width: CGFloat) -> Path {
        Path { path in
            path.move(to: CGPoint(x: 0, y: y))
            path.addLine(to: CGPoint(x: width, y: y))
        }
    }
}
