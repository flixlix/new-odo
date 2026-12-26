import OdoKit
import SwiftUI

/// Everything to know before setting out, the most important first.
struct DetailsView: View {
    @Environment(RouteFocus.self) private var focus
    let route: Route
    let topics: [Lens: Topic]
    let conditions: Loadable<Conditions>
    @State private var reached: Set<Lens> = []

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                stats
                if let warnings = conditions.value?.warnings, !warnings.isEmpty { WarningList(warnings: warnings) }
                climbs.reading(.climbs, $reached)
                composition(.surface, route.texts.terrain).reading(.surface, $reached)
                composition(.roads, route.texts.roads).reading(.roads, $reached)
                switch conditions {
                case .loading: ProgressView().frame(maxWidth: .infinity).padding(40)
                case .failed(let message): Problem(message: message).padding(.vertical, 24)
                case .loaded(let conditions):
                    if let forecast = conditions.forecast {
                        composition(.wind, forecast.windText, hours: forecast.wind).reading(.wind, $reached)
                        WeatherPart(forecast: forecast)
                    }
                    PreparePart(items: conditions.prepare)
                }
            }
            .padding(.horizontal, 20)
            .padding(.top, 18)
            .padding(.bottom, 100)
        }
        .accessibilityIdentifier("details")
        // The map and the graph take on the topic of the part being read.
        .onChange(of: reached) { focus.read(Lens.allCases.last(where: reached.contains) ?? .climbs) }
    }

    // MARK: Numbers

    /// The four numbers that decide whether this ride fits the day.
    private var stats: some View {
        HStack(alignment: .top, spacing: 12) {
            stat("Time") { Text(Format.duration(route.duration)) }
            Spacer(minLength: 0)
            stat("Distance") { Text(Format.distance(route.distance)) }
            Spacer(minLength: 0)
            stat("Climbing") { Text(Format.metres(route.ascent)) }
            Spacer(minLength: 0)
            stat(route.difficulty.label) { DifficultyDots(difficulty: route.difficulty, labelled: false) }
        }
        .padding(.bottom, 20)
    }

    private func stat(_ name: String, @ViewBuilder value: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            value().font(.numbers(17)).lineLimit(1).minimumScaleFactor(0.7).frame(minHeight: 24)
            Text(name).font(.odo(13)).foregroundStyle(Palette.textMuted).lineLimit(1)
        }
        .accessibilityElement(children: .combine)
    }

    // MARK: Climbs

    /// Every climb in the order of the ride. Tapping one takes the map and the graph there, and back again.
    private var climbs: some View {
        Part(title: Lens.climbs.label, text: route.texts.elevation) {
            VStack(spacing: 0) {
                ForEach(route.climbs.indices, id: \.self) { index in
                    let climb = route.climbs[index]
                    PickRow(on: focus.climb == index) {
                        focus.toggle(climb: index)
                    } content: {
                        Text("\(index + 1)").foregroundStyle(Palette.textMuted).frame(width: 18, alignment: .leading)
                        Text("at \(Format.mark(climb.from))").frame(maxWidth: .infinity, alignment: .leading)
                        DifficultyDots(difficulty: climb.difficulty, labelled: false)
                        Text("+\(Format.metres(climb.ascent))").frame(width: 62, alignment: .trailing)
                        Text("\(Int(climb.averageGrade.rounded())) %")
                            .foregroundStyle(Palette.textMuted)
                            .frame(width: 42, alignment: .trailing)
                    }
                    .font(.numbers(14))
                    .accessibilityLabel(
                        "Climb \(index + 1) at \(Format.mark(climb.from)), \(climb.difficulty.label), "
                            + "\(Format.metres(climb.ascent)) up at \(Int(climb.averageGrade.rounded())) %"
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
                ShareBar(entries: entries).frame(height: 10).padding(.bottom, 6)
                ForEach(entries, id: \.kind) { entry in
                    PickRow(on: focus.lens == lens && focus.kind == entry.kind) {
                        focus.toggle(entry.kind, of: lens)
                    } content: {
                        Swatch(color: entry.kind.color, radius: 6).frame(width: 20, height: 20)
                        Text(entry.kind.label).font(.odo(16)).frame(maxWidth: .infinity, alignment: .leading)
                        Text(Format.distance(entry.distance)).font(.numbers(14))
                        Text(Format.percent(entry.share))
                            .font(.numbers(14))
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
    var alignment = VerticalAlignment.center
    let action: () -> Void
    @ViewBuilder let content: Content

    var body: some View {
        Button(action: action) {
            HStack(alignment: alignment, spacing: 12) { content }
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
            Text(title).font(.odo(20, bold: true, style: .title3)).accessibilityAddTraits(.isHeader)
            Text(text).foregroundStyle(Palette.textMuted).padding(.top, 4).padding(.bottom, 14)
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, 22)
        .overlay(alignment: .top) { Palette.line.frame(height: 1) }
    }
}
