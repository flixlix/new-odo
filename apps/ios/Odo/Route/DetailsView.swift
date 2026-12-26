import OdoKit
import SwiftUI

struct DetailsView: View {
    @Environment(RouteFocus.self) private var focus
    let route: Route
    let conditions: Loadable<Conditions>

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                stats
                ElevationPart(route: route)
                CompositionPart(title: "Terrain types", text: route.texts.terrain, spans: route.terrain, distance: route.distance)
                CompositionPart(title: "Road types", text: route.texts.roads, spans: route.roads, distance: route.distance)
                switch conditions {
                case .loading: ProgressView().frame(maxWidth: .infinity).padding(40)
                case .failed(let message): Problem(message: message).padding(.vertical, 24)
                case .loaded(let conditions):
                    if let forecast = conditions.forecast {
                        WeatherPart(forecast: forecast)
                        WindPart(forecast: forecast)
                    }
                    PreparePart(items: conditions.prepare)
                    WarningsPart(warnings: conditions.warnings)
                }
            }
            .padding(.horizontal, 20)
            .padding(.top, 22)
            .padding(.bottom, 100)
        }
    }

    private var stats: some View {
        VStack(spacing: 20) {
            HStack {
                Text("Details").font(.odo(28, bold: true, style: .title)).accessibilityAddTraits(.isHeader)
                Spacer()
                DifficultyDots(difficulty: route.difficulty, labelFirst: true)
            }
            HStack(spacing: 0) {
                stat("hourglass", "Duration", Format.duration(route.duration))
                Divider()
                stat("point.topleft.down.to.point.bottomright.curvepath", "Distance", Format.distance(route.distance))
                Divider()
                stat("mountain.2", "Ascent", Format.metres(route.ascent))
                Divider()
                stat(nil, "Average speed", "\(Int(route.averageSpeed.rounded())) km/h")
            }
            .fixedSize(horizontal: false, vertical: true)
        }
        .padding(.bottom, 24)
    }

    private func stat(_ icon: String?, _ name: String, _ value: String) -> some View {
        VStack(spacing: 8) {
            Group {
                if let icon { Image(systemName: icon) } else { Text(verbatim: "Ø") }
            }
            .font(.system(size: 20, weight: .medium))
            .frame(height: 26)
            Text(value).font(.numbers(14)).lineLimit(1).minimumScaleFactor(0.7)
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(name): \(value)")
    }
}

/// One part of the details: a title, a sentence that says it all, and the evidence.
struct Part<Content: View, Accessory: View>: View {
    let title: String
    let text: String
    @ViewBuilder let content: Content
    @ViewBuilder let accessory: Accessory

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .center) {
                Text(title).font(.odo(21, bold: true, style: .title3)).accessibilityAddTraits(.isHeader)
                Spacer()
                accessory
            }
            .frame(minHeight: 34)
            Text(text).foregroundStyle(Palette.textMuted).padding(.bottom, 16)
            content
        }
        .padding(.vertical, 22)
        .overlay(alignment: .top) { Palette.line.frame(height: 1) }
    }
}

extension Part where Accessory == EmptyView {
    init(title: String, text: String, @ViewBuilder content: () -> Content) {
        self.init(title: title, text: text, content: content, accessory: { EmptyView() })
    }
}

// MARK: Elevation

private struct ElevationPart: View {
    @Environment(RouteFocus.self) private var focus
    let route: Route
    @State private var selected: Int?

    var body: some View {
        Part(title: "Elevation", text: route.texts.elevation) {
            VStack(spacing: 18) {
                ElevationChart(
                    track: route.track, climbs: route.climbs, selected: selected, cursor: cursor, onSelect: select
                )
                .frame(height: 170)
                if let selected { details(selected) }
            }
        } accessory: {
            if !route.climbs.isEmpty {
                Button("Show climbs", systemImage: "chevron.down") { select(selected == nil ? 0 : nil) }
                    .labelStyle(.iconOnly)
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(Palette.text)
                    .rotationEffect(.degrees(selected == nil ? 0 : 180))
                    .frame(width: 44, height: 44)
            }
        }
    }

    private var cursor: Binding<Double?> {
        Binding(get: { focus.cursor }, set: { focus.cursor = $0 })
    }

    private func select(_ index: Int?) {
        withAnimation(.smooth(duration: 0.25)) { selected = index }
        focus.stretch = index.map { route.climbs[$0].stretch }
    }

    private func details(_ index: Int) -> some View {
        let climb = route.climbs[index]
        return VStack(spacing: 16) {
            HStack {
                step("Previous climb", "chevron.left", to: index - 1)
                Spacer()
                Text("Climb \(index + 1)/\(route.climbs.count)").font(.odo(17, bold: true)).monospacedDigit()
                Spacer()
                step("Next climb", "chevron.right", to: index + 1)
            }
            Grid(alignment: .leading, horizontalSpacing: 24, verticalSpacing: 14) {
                GridRow {
                    fact("Difficulty") { DifficultyDots(difficulty: climb.difficulty) }
                    fact("Distance") { Text(Format.distance(climb.to - climb.from)) }
                }
                GridRow {
                    fact("Total Asc.") { Text(Format.metres(climb.ascent)) }
                    fact("Avg. Grade") { Text(String(format: "%.1f %%", climb.averageGrade)) }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            ElevationChart(track: route.track, climbs: [climb], selected: 0, stretch: climb.stretch).frame(height: 180)
        }
        .padding(16)
        .card()
    }

    private func step(_ label: String, _ icon: String, to index: Int) -> some View {
        Button(label, systemImage: icon) { select(index) }
            .labelStyle(.iconOnly)
            .foregroundStyle(Palette.text)
            .frame(width: 44, height: 44)
            .disabled(!route.climbs.indices.contains(index))
            .opacity(route.climbs.indices.contains(index) ? 1 : 0.3)
    }

    private func fact(_ title: String, @ViewBuilder value: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title).font(.odo(14)).foregroundStyle(Palette.textMuted)
            value().font(.numbers(15))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: Terrain and roads

nonisolated protocol SurfaceKind: Codable, Hashable, Sendable {
    var label: String { get }
    var color: Color { get }
    var pattern: SurfacePattern? { get }
}

nonisolated enum SurfacePattern { case dots, bricks }

nonisolated extension Terrain: SurfaceKind {
    var color: Color {
        switch self {
        case .asphalt: Palette.terrainAsphalt
        case .gravel: Palette.terrainGravel
        case .cobblestones: Palette.terrainCobblestones
        case .dirt: Palette.terrainDirt
        case .unknown: Palette.terrainUnknown
        }
    }

    var pattern: SurfacePattern? {
        switch self {
        case .gravel, .dirt: .dots
        case .cobblestones: .bricks
        case .asphalt, .unknown: nil
        }
    }
}

nonisolated extension RoadType: SurfaceKind {
    var color: Color {
        switch self {
        case .cycleway: Palette.roadCycleway
        case .backroad: Palette.roadBackroad
        case .street: Palette.roadStreet
        case .countryRoad: Palette.roadCountry
        case .path: Palette.roadPath
        }
    }

    var pattern: SurfacePattern? { nil }
}

/// What the route is made of: how much of it, or where along the way.
private struct CompositionPart<Kind: SurfaceKind>: View {
    private enum Mode: String, CaseIterable { case percentage = "Percentage", location = "Location" }

    let title: String
    let text: String
    let spans: [WaySpan<Kind>]
    let distance: Double
    @State private var mode = Mode.percentage

    var body: some View {
        let shares = shares(of: spans)
        Part(title: title, text: text) {
            VStack(alignment: .leading, spacing: 14) {
                Picker(title, selection: $mode) {
                    ForEach(Mode.allCases, id: \.self) { Text($0.rawValue) }
                }
                .pickerStyle(.segmented)
                bar(shares).frame(height: 48).clipShape(.rect(cornerRadius: 12)).accessibilityHidden(true)
                if mode == .location {
                    HStack {
                        Text("0 km")
                        Spacer()
                        Text(Format.distance(distance))
                    }
                    .font(.numbers(11, style: .caption2))
                    .foregroundStyle(Palette.textMuted)
                    .padding(.top, -8)
                }
                ForEach(shares, id: \.kind) { share in
                    HStack(spacing: 12) {
                        Swatch(kind: share.kind).frame(width: 20, height: 20).clipShape(.rect(cornerRadius: 6))
                        Text("\(share.kind.label):")
                        Text("\(Format.distance(share.distance)) – \(Format.percent(share.share))").font(.numbers(15))
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }

    private func bar(_ shares: [Share<Kind>]) -> some View {
        let gap = mode == .percentage ? 2.0 : 0
        let pieces = mode == .percentage
            ? shares.map { ($0.kind, $0.share) }
            : spans.map { ($0.kind, ($0.to - $0.from) / max(1, distance)) }
        return GeometryReader { box in
            HStack(spacing: gap) {
                ForEach(pieces.indices, id: \.self) { index in
                    let room = box.size.width - gap * Double(pieces.count - 1)
                    Swatch(kind: pieces[index].0).frame(width: max(0, room * pieces[index].1))
                }
            }
        }
    }
}

private struct Swatch<Kind: SurfaceKind>: View {
    let kind: Kind

    var body: some View {
        Canvas { context, size in
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .color(kind.color))
            switch kind.pattern {
            case .dots:
                for row in 0...Int(size.height / 7) {
                    for column in 0...Int(size.width / 8) {
                        let x = Double(column) * 8 + (row.isMultiple(of: 2) ? 2 : 6)
                        let dot = CGRect(x: x, y: Double(row) * 7 + 3, width: 2, height: 2)
                        context.fill(Path(ellipseIn: dot), with: .color(.white.opacity(0.4)))
                    }
                }
            case .bricks:
                for row in 0...Int(size.height / 8) {
                    let y = Double(row) * 8
                    context.stroke(.level(y, width: size.width), with: .color(.white.opacity(0.35)))
                    for column in 0...Int(size.width / 11) {
                        let x = Double(column) * 11 + (row.isMultiple(of: 2) ? 0 : 5.5)
                        let joint = Path { $0.addLines([CGPoint(x: x, y: y), CGPoint(x: x, y: y + 8)]) }
                        context.stroke(joint, with: .color(.white.opacity(0.35)))
                    }
                }
            case nil: break
            }
        }
    }
}
