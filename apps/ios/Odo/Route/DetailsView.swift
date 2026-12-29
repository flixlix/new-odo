import OdoKit
import SwiftUI

/// Everything to know before setting out, the most important first.
struct DetailsView: View {
    @Environment(RouteFocus.self) private var focus
    let route: Route
    let topics: [Lens: Topic]
    let conditions: Loadable<Conditions>
    let light: Loadable<RideLight?>
    let onRetry: () async -> Void
    @State private var reached: Set<Lens> = []
    /// In hundredths, because it is rounded to pixels.
    @ScaledMetric private var growth = 100.0

    /// How much wider the columns of the climbs are. Their text stops growing at some point.
    private var textScale: Double { min(growth / 100, 1.25) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                stats
                if let warnings = conditions.value?.warnings, !warnings.isEmpty { WarningList(warnings: warnings) }
                PlannedStop(route: route)
                climbs.reading(.climbs, $reached)
                composition(.surface, route.texts.terrain).reading(.surface, $reached)
                composition(.roads, route.texts.roads).reading(.roads, $reached)
                switch light {
                case .loaded(let light?): composition(.shade, light.text).reading(.shade, $reached)
                case .loading: composition(.shade, "Looking for trees, houses and hills along the way.")
                default: EmptyView()
                }
                switch conditions {
                case .loading: ProgressView().frame(maxWidth: .infinity).padding(.vertical, 40).card()
                case .failed(let message):
                    VStack(spacing: 14) {
                        Problem(message: message)
                        WideButton("Try again", tone: .quiet, action: onRetry)
                    }
                    .padding(20)
                    .card()
                case .loaded(let conditions):
                    if let forecast = conditions.forecast {
                        composition(.wind, forecast.windText, hours: forecast.wind).reading(.wind, $reached)
                        WeatherPart(forecast: forecast)
                    }
                    PreparePart(items: conditions.prepare)
                }
            }
            .padding(.horizontal, 12)
            .padding(.top, 16)
            .padding(.bottom, 116)
        }
        .fadingEdges()
        .accessibilityIdentifier("details")
        // The map and the graph take on the topic of the part being read.
        .onChange(of: reached) { focus.read(Lens.allCases.last(where: reached.contains) ?? .climbs) }
    }

    // MARK: Numbers

    /// The four numbers that decide whether this ride fits the day.
    private var stats: some View {
        HStack(alignment: .top, spacing: 12) {
            stat("Time") { Amount(Format.duration(route.duration), size: 21) }
            Spacer(minLength: 0)
            stat("Distance") { Amount(Format.distance(route.distance), size: 21) }
            Spacer(minLength: 0)
            stat("Climbing") { Amount(Format.metres(route.ascent), size: 21) }
            Spacer(minLength: 0)
            stat(route.difficulty.label) { DifficultyDots(difficulty: route.difficulty) }
        }
        .padding(.horizontal, 12)
        .padding(.bottom, 4)
    }

    private func stat(_ name: String, @ViewBuilder value: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            value().minimumScaleFactor(0.7).frame(minHeight: 28)
            Text(name).font(.odo(13)).foregroundStyle(Palette.textMuted).lineLimit(1).minimumScaleFactor(0.8)
        }
        .accessibilityElement(children: .combine)
    }

    // MARK: Climbs

    /// Every climb in the order of the ride. Tapping one takes the map and the graph there, and back again.
    private var climbs: some View {
        let longest = route.climbs.map { $0.to - $0.from }.max() ?? 1
        return Part(title: Lens.climbs.label, text: route.texts.elevation) {
            VStack(spacing: 0) {
                ForEach(route.climbs.indices, id: \.self) { index in
                    let climb = route.climbs[index]
                    let place = climb.from < 50 ? "at the start" : "at \(Format.mark(climb.from))"
                    PickRow(on: focus.climb == index) {
                        focus.toggle(climb: index)
                    } content: {
                        Text("\(index + 1)")
                            .font(.numbers(13, bold: true))
                            .foregroundStyle(.white)
                            .frame(width: 24, height: 24)
                            .background(Palette.text, in: .circle)
                        Text(place).frame(width: 82 * textScale, alignment: .leading)
                        ClimbSteps(climb: climb, longest: longest)
                        Text("+\(Format.metres(climb.ascent))").frame(width: 62 * textScale, alignment: .trailing)
                        Text("\(Int(climb.averageGrade.rounded()))%")
                            .foregroundStyle(Palette.textMuted)
                            .frame(width: 40 * textScale, alignment: .trailing)
                    }
                    .font(.numbers(15))
                    .lineLimit(1)
                    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
                    .accessibilityLabel(
                        "Climb \(index + 1) \(place), \(climb.difficulty.label), "
                            + "\(Format.metres(climb.ascent)) up at \(Int(climb.averageGrade.rounded()))%"
                    )
                    .accessibilityIdentifier("climb-\(index + 1)")
                }
            }
        }
    }

    // MARK: Surface, roads and wind

    /// How much there is of each kind. Tapping one shows where it is, on the graph and on the map.
    private func composition(_ lens: Lens, _ text: String, hours: [WindHour] = []) -> some View {
        let entries = topics[lens]?.entries ?? []
        return Part(title: lens.label, text: text) {
            VStack(spacing: 0) {
                ShareBar(entries: entries).frame(height: 12).padding(.bottom, 6)
                ForEach(entries, id: \.kind) { entry in
                    PickRow(on: focus.lens == lens && focus.kind == entry.kind) {
                        focus.toggle(entry.kind, of: lens)
                    } content: {
                        Swatch(color: entry.kind.color, radius: 5).frame(width: 16, height: 16)
                        Text(entry.kind.label).font(.odo(17)).frame(maxWidth: .infinity, alignment: .leading)
                        Text(Format.distance(entry.distance)).font(.numbers(15))
                        Text(Format.percent(entry.share))
                            .font(.numbers(15))
                            .foregroundStyle(Palette.textMuted)
                            .frame(width: 48, alignment: .trailing)
                    }
                }
                if !hours.isEmpty { WindHours(hours: hours).padding(.top, 16) }
            }
        }
    }
}

private extension View {
    /// Notes when a part has come up far enough to count as being read.
    func reading(_ lens: Lens, _ reached: Binding<Set<Lens>>) -> some View {
        onGeometryChange(for: Bool.self) { $0.frame(in: .scrollView(axis: .vertical)).minY < 130 } action: { up in
            if up { reached.wrappedValue.insert(lens) } else { reached.wrappedValue.remove(lens) }
        }
    }
}

/// How long a climb is next to the longest one, and how steep on the way up.
private struct ClimbSteps: View {
    let climb: Climb
    let longest: Double

    var body: some View {
        GeometryReader { box in
            let width = max(12, box.size.width * (climb.to - climb.from) / max(1, longest))
            HStack(spacing: 0) {
                ForEach(climb.pieces, id: \.from) { piece in
                    PaintKind.climb(piece.steepness).color
                        .frame(width: width * (piece.to - piece.from) / max(1, climb.to - climb.from))
                }
            }
            .frame(width: width, height: 10, alignment: .leading)
            .clipShape(.capsule)
            .frame(maxHeight: .infinity)
        }
        .frame(height: 24)
        .accessibilityHidden(true)
    }
}

private struct ShareBar: View {
    let entries: [Topic.Entry]

    var body: some View {
        GeometryReader { box in
            HStack(spacing: 2) {
                ForEach(entries, id: \.kind) { entry in
                    let room = box.size.width - 2 * Double(entries.count - 1)
                    entry.kind.color.frame(width: max(2, room * entry.share))
                }
            }
        }
        .clipShape(.capsule)
        .accessibilityHidden(true)
    }
}

/// A row that points something out on the map, and stays tinted while it does.
struct PickRow<Content: View>: View {
    let on: Bool
    let action: () -> Void
    @ViewBuilder let content: Content

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) { content }
                .foregroundStyle(Palette.text)
                .padding(.horizontal, 12)
                .frame(minHeight: 44)
                .background(on ? Palette.primaryTint : .clear, in: .rect(cornerRadius: 16))
                .contentShape(.rect)
        }
        .buttonStyle(.press)
        .padding(.horizontal, -12)
        .accessibilityAddTraits(on ? .isSelected : [])
        .accessibilityHint("Shows it on the map")
    }
}

/// One part of the details: a title, a sentence that says it all, and the evidence.
struct Part<Content: View>: View {
    let title: String
    let text: String
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(title).font(.odo(19, bold: true, style: .title3)).accessibilityAddTraits(.isHeader)
            Text(text).font(.odo(15)).foregroundStyle(Palette.textMuted).padding(.top, 3).padding(.bottom, 12)
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 20)
        .padding(.top, 18)
        .padding(.bottom, 16)
        .card()
    }
}
