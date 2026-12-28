import OdoKit
import SwiftUI

/// The way in sections, one card at a time, which turn with the ride. A finger on them takes over.
struct PreviewView: View {
    @Environment(OdoModel.self) private var odo
    @Environment(RouteFocus.self) private var focus
    @Environment(\.accessibilityReduceMotion) private var calm
    let route: Route
    let conditions: Conditions?
    let ride: RideThrough
    let width: CGFloat
    @State private var photos: [Photo] = []
    @State private var card: Int?
    /// Whether a finger moved the cards. Otherwise they follow the ride, and must not lead.
    @State private var swiped = false
    @State private var photo: Photo?

    var body: some View {
        let cardWidth = min(322, width - 44)
        ScrollView(.horizontal) {
            HStack(spacing: 12) {
                ForEach(route.sections.indices, id: \.self) { index in
                    SectionCard(
                        route: route,
                        index: index,
                        conditions: conditions?.sections.indices.contains(index) == true ? conditions?.sections[index] : nil,
                        photo: photos.first { route.sections[index].from <= $0.at && $0.at < route.sections[index].to },
                        active: focus.section == index,
                        onPhoto: { photo = $0 }
                    )
                    .frame(width: max(0, cardWidth))
                    .contentShape(.rect)
                    .onTapGesture {
                        ride.stop()
                        focus.show(section: index)
                    }
                }
            }
            .fixedSize(horizontal: false, vertical: true)
            .scrollTargetLayout()
        }
        .accessibilityIdentifier("sections")
        .scrollIndicators(.hidden)
        .scrollTargetBehavior(.viewAligned)
        .scrollPosition(id: $card, anchor: .leading)
        .contentMargins(.leading, 20, for: .scrollContent)
        // The last card has to reach the same place as the others.
        .contentMargins(.trailing, max(20, width - cardWidth - 20), for: .scrollContent)
        .onScrollPhaseChange { _, phase in
            if phase == .interacting {
                swiped = true
                ride.stop()
            } else if phase == .idle, swiped {
                swiped = false
                if let card, card != focus.section { focus.show(section: card) }
            }
        }
        .onChange(of: focus.section) { _, section in
            guard !swiped, card != section else { return }
            withAnimation(calm ? nil : .smooth(duration: 0.35)) { card = section }
        }
        .padding(.top, 12)
        .padding(.bottom, 88)
        .task { photos = (try? await odo.client.photos(route: route.id)) ?? [] }
        .sheet(item: $photo) { PhotoSheet(photo: $0) }
    }
}

/// Four answers about a part of the way: how hard, on what, in which weather, and whether there is a break.
private struct SectionCard: View {
    /// Less than this share of a section is over before a rider has thought about it.
    private static let worthNaming = 0.05

    @Environment(OdoModel.self) private var odo
    let route: Route
    let index: Int
    let conditions: SectionConditions?
    let photo: Photo?
    let active: Bool
    let onPhoto: (Photo) -> Void

    private var section: RouteSection { route.sections[index] }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(section.name).font(.odo(17, bold: true)).accessibilityAddTraits(.isHeader)
                    Text("\(Format.clock(route.time(at: section.from))) · \(Format.distance(section.to - section.from))")
                        .font(.numbers(13))
                        .foregroundStyle(Palette.textMuted)
                }
                .lineLimit(1)
                Spacer(minLength: 0)
                if let photo { thumbnail(photo) }
            }
            // As tall as a photo, which goes to the end, so that nothing moves when the photos arrive.
            .frame(minHeight: 44)
            Grid(alignment: .topLeading, horizontalSpacing: 16, verticalSpacing: 8) {
                GridRow {
                    fact(climbing)
                    fact((ground, conditions?.trafficTitle ?? " "))
                }
                GridRow {
                    fact(weather)
                    fact(stop)
                }
            }
            // Next to a photo, the words would rather shrink than take the height they need.
            .fixedSize(horizontal: false, vertical: true)
        }
        .padding([.horizontal, .bottom], 16)
        .padding(.top, 8)
        .frame(maxHeight: .infinity, alignment: .top)
        .card()
        .overlay { RoundedRectangle(cornerRadius: 24).strokeBorder(active ? Palette.primary : .clear, lineWidth: 2) }
        .animation(.smooth(duration: 0.2), value: active)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .accessibilityElement(children: .contain)
    }

    private func thumbnail(_ photo: Photo) -> some View {
        Button {
            onPhoto(photo)
        } label: {
            Palette.recess
                .overlay {
                    AsyncImage(url: odo.client.resolve(photo.url)) { $0.resizable().scaledToFill() } placeholder: { Color.clear }
                }
                .frame(width: 44, height: 44)
                .clipShape(.rect(cornerRadius: 12))
        }
        .buttonStyle(.press)
        .accessibilityLabel("Show the photo of this section")
    }

    private func fact(_ words: (title: String, text: String)) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(words.title).font(.odo(15, bold: true))
            Text(words.text).font(.odo(13)).foregroundStyle(Palette.textMuted)
        }
        .lineLimit(1)
        .minimumScaleFactor(0.85)
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    private var climbing: (String, String) {
        let ascent = route.track.slice(section.stretch).ascent
        let up = ascent < 5 ? "Flat" : "+\(Format.metres(ascent))"
        guard let index = route.hardestClimb(in: section.stretch) else { return (up, "No climbs") }
        return (up, "Up to \(Int(route.climbs[index].maxGrade.rounded()))%, climb \(index + 1)")
    }

    /// What is under the tyres, if it is anything but asphalt.
    private var ground: String {
        let rough = shares(of: clip(route.terrain, to: section.stretch)).first { $0.kind != .asphalt }
        guard let rough else { return "All asphalt" }
        guard rough.share >= Self.worthNaming else { return "Mostly asphalt" }
        return "\(Format.percent(rough.share)) \(rough.kind.label.lowercased())"
    }

    private var weather: (String, String) {
        let around = "Around \(Format.clock(route.time(at: (section.from + section.to) / 2)))"
        guard let weather = conditions?.weather else { return ("No forecast yet", around) }
        // The number already says how warm it is, so only the sky needs words.
        let sky = weather.title.lowercased().split(separator: " & ").first ?? ""
        return ("\(Int(weather.temperature.rounded()))° \(sky)", around)
    }

    private var stop: (String, String) {
        guard let stop = route.stops.first(where: { $0.at >= section.from && $0.at <= section.to }) else {
            return ("No planned stop", "Ride straight through")
        }
        return ("\(stop.kind.stopName), \(Format.mark(stop.at))", stop.label)
    }
}

private struct PhotoSheet: View {
    @Environment(OdoModel.self) private var odo
    let photo: Photo

    var body: some View {
        SheetPage(title: "Along this section") {
            VStack(alignment: .leading, spacing: 12) {
                AsyncImage(url: odo.client.resolve(photo.url)) { image in
                    image.resizable().scaledToFit()
                } placeholder: {
                    ProgressView().frame(maxWidth: .infinity, minHeight: 240)
                }
                .clipShape(.rect(cornerRadius: 16))
                .accessibilityLabel("Photo taken along this section")
                Group {
                    if let source = photo.creditUrl.flatMap(URL.init(string:)) {
                        Link(photo.credit, destination: source)
                    } else {
                        Text(photo.credit)
                    }
                }
                .font(.odo(13))
                .foregroundStyle(Palette.textMuted)
            }
        }
    }
}
