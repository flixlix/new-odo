import OdoKit
import SwiftUI

/// The map and the heights as one picture: one topic, the same colours, one dot on both.
struct RideCard: View {
    /// Metres of ascent from which a climb gets its number on the map without being asked for.
    private static let notable = 40.0
    /// Points between the route and the middle of a climb's number, which must not hide how steep it is.
    private static let beside = 20.0

    @Environment(RouteFocus.self) private var focus
    let route: Route
    let wind: [WindEffect]
    let light: RideLight?
    let topics: [Lens: Topic]
    let samples: [ElevationSample]
    let ride: RideThrough
    let preview: Bool
    /// How tall the map is, or `nil` when it takes all the room there is.
    let mapHeight: CGFloat?

    var body: some View {
        let section = preview && route.sections.indices.contains(focus.section) ? route.sections[focus.section].stretch : nil
        let paints = paints
        let part = section ?? focus.stretch
        let whole = Stretch(from: 0, to: route.distance)
        VStack(spacing: 0) {
            CursorMap(
                route: route,
                lines: section.map { .highlighted(route.track, $0) } ?? .painted(route.track, paints),
                markers: markers,
                frame: part.map(route.track.slice) ?? route.track,
                ride: ride,
                faded: !preview
            )
            .frame(minHeight: mapHeight ?? 0, maxHeight: mapHeight ?? .infinity)
            .overlay(alignment: .topTrailing) { wholeRide }
            VStack(spacing: 8) {
                Readout(route: route, wind: wind, light: light, topics: topics, samples: samples, preview: preview)
                HStack(alignment: .top, spacing: 14) {
                    if preview { playButton }
                    RideGraph(
                        samples: samples,
                        shown: preview ? whole : focus.stretch ?? whole,
                        ground: Color(hex: focus.lens == .climbs && !preview ? "#DDEFE6" : "#E6EBE5"),
                        paints: section.map { [Paint(stretch: $0, color: Palette.primary.opacity(0.28))] } ?? paints,
                        onTouch: ride.stop
                    )
                    .frame(height: 80)
                }
            }
            .padding(.horizontal, 14)
            .padding(.top, 10)
            .padding(.bottom, 8)
        }
        .background(Palette.surface)
        .clipShape(.rect(cornerRadius: 24))
        .card()
        .padding(.horizontal, 12)
    }

    /// The colours of the topic, or only those that the reader picked.
    private var paints: [Paint] {
        let only = focus.climb.map { route.climbs[$0] }
        // What is a speck on the whole ride can be what someone is looking for.
        let close = focus.kind != nil || focus.stretch != nil
        let topic = topics[focus.lens]
        return ((close ? topic?.exact : topic?.pieces) ?? [])
            .filter { piece in
                (focus.kind == nil || piece.kind == focus.kind)
                    && (only.map { piece.stretch.from >= $0.from - 1 && piece.stretch.to <= $0.to + 1 } ?? true)
            }
            .map { Paint(stretch: $0.stretch, color: $0.kind.color) }
    }

    private var markers: [MapMarker] {
        var markers = [MapMarker(id: "start", kind: .start, position: route.start, label: "Start")]
        markers += route.stops.map(MapMarker.init(stop:))
        guard focus.lens == .climbs, !preview else { return markers }
        // The longest way up first, because where two numbers collide on the map, the first one stays.
        for (index, climb) in route.climbs.enumerated().sorted(by: { $0.element.ascent > $1.element.ascent })
        where focus.climb.map({ $0 == index }) ?? (climb.ascent >= Self.notable) {
            let side = route.track.outside(of: climb.stretch)
            markers.append(
                MapMarker(
                    id: "climb-\(index)", kind: .climb, position: side.position, label: "\(index + 1)",
                    offset: CGVector(dx: side.x * Self.beside, dy: side.y * Self.beside)
                )
            )
        }
        return markers
    }

    @ViewBuilder private var wholeRide: some View {
        if !preview, focus.stretch != nil {
            Button {
                focus.reset()
            } label: {
                Label("Whole ride", systemImage: "arrow.up.left.and.arrow.down.right")
                    .font(.odo(14, bold: true))
                    .foregroundStyle(Palette.text)
                    .padding(.horizontal, 14)
                    .frame(minHeight: 36)
                    .background(.white, in: .capsule)
                    .padding(6)
                    .contentShape(.rect)
            }
            .buttonStyle(.press)
            .floating()
            .padding(4)
        }
    }

    private var playButton: some View {
        Button {
            if ride.playing { ride.stop() } else { ride.play() }
        } label: {
            Image(systemName: ride.playing ? "pause.fill" : "play.fill")
                .font(.system(size: 18, weight: .bold))
                .contentTransition(.symbolEffect(.replace))
                .foregroundStyle(.white)
                .frame(width: 44, height: 44)
                .background(Palette.primary, in: .circle)
        }
        .buttonStyle(.press)
        .padding(.top, 10)
        .accessibilityLabel(ride.playing ? "Pause" : "Ride through")
    }
}

/// Reads the cursor by itself, so that the lines are not worked out again with every step of the dot.
private struct CursorMap: View {
    @Environment(RouteFocus.self) private var focus
    let route: Route
    let lines: [MapLine]
    let markers: [MapMarker]
    let frame: [TrackPoint]
    let ride: RideThrough
    let faded: Bool

    var body: some View {
        let dot = focus.cursor.map {
            MapMarker(id: "cursor", kind: .cursor, position: route.track.point(at: $0).position)
        }
        RouteMap(
            lines: lines,
            markers: markers + [dot].compactMap(\.self),
            frame: frame,
            center: route.start,
            chase: ride.flowing ? route.track : nil,
            faded: faded
        )
        .accessibilityLabel("Map of \(route.name)")
    }
}

/// What the colours mean, or everything about the point under the finger. Always one line, so that nothing moves.
private struct Readout: View {
    /// Less than this share of the ride does not earn a place in the key.
    private static let worthNaming = 0.03

    @Environment(RouteFocus.self) private var focus
    let route: Route
    let wind: [WindEffect]
    let light: RideLight?
    let topics: [Lens: Topic]
    let samples: [ElevationSample]
    let preview: Bool
    /// Whether the line goes on beyond the edge, which only then fades.
    @State private var overflows = false

    var body: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 12) {
                if let at = focus.cursor { point(at) } else { resting }
            }
            .lineLimit(1)
            .frame(minHeight: 20)
            // Lets the last word leave the fade.
            .padding(.trailing, 24)
        }
        .onScrollGeometryChange(for: Bool.self) { $0.contentSize.width - 24 > $0.containerSize.width } action: { _, new in
            overflows = new
        }
        .mask {
            HStack(spacing: 0) {
                Color.black
                LinearGradient(colors: [.black, overflows ? .clear : .black], startPoint: .leading, endPoint: .trailing)
                    .frame(width: 24)
            }
        }
        .scrollIndicators(.hidden)
        .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
        .font(.odo(14))
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private func point(_ at: Double) -> some View {
        Text(Format.mark(at)).font(.numbers(14, bold: true))
        Text(Format.clock(route.time(at: at))).font(.numbers(14))
        Text(Format.metres(samples.elevation(at: at))).font(.numbers(14))
        Text(value(at)).font(.odo(14, bold: true))
    }

    private func value(_ at: Double) -> String {
        switch preview ? .climbs : focus.lens {
        case .climbs:
            let grade = Int(samples.grade(at: at).rounded())
            return "\(grade > 0 ? "+" : grade < 0 ? "−" : "")\(abs(grade))%"
        case .surface: return kind(in: route.terrain, at: at)?.label ?? ""
        case .roads: return kind(in: route.roads, at: at)?.label ?? ""
        case .shade: return kind(in: light?.spans ?? [], at: at)?.label ?? ""
        case .wind:
            let effect = wind.effect(at: at)
            return abs(effect) < 1 ? "No wind" : "\(effect > 0 ? "Tailwind" : "Headwind") \(Format.speed(abs(effect)))"
        }
    }

    @ViewBuilder private var resting: some View {
        if preview, route.sections.indices.contains(focus.section) {
            let section = route.sections[focus.section]
            Text(section.name).font(.odo(14, bold: true))
            Text(Format.range(section.stretch)).font(.numbers(14)).foregroundStyle(Palette.textMuted)
        } else if let index = focus.climb {
            let climb = route.climbs[index]
            Text("Climb \(index + 1)").font(.odo(14, bold: true))
            Text(Format.mark(climb.to - climb.from)).font(.numbers(14))
            Text(String(format: "%.1f%% average", climb.averageGrade)).font(.numbers(14))
            Text("\(Int(climb.maxGrade.rounded()))% at most").font(.numbers(14))
        } else if focus.lens == .climbs, route.climbs.isEmpty {
            Text("No climbs on this one").foregroundStyle(Palette.textMuted)
        } else {
            ForEach(key, id: \.self) { kind in
                HStack(spacing: 6) {
                    Swatch(color: kind.color, radius: 3).frame(width: 10, height: 10)
                    Text(kind.label)
                }
            }
        }
    }

    private var key: [PaintKind] {
        guard focus.lens != .climbs else {
            return [Steepness.light, .medium, .hard, .extreme].map(PaintKind.climb)
        }
        return (topics[focus.lens]?.entries ?? []).filter { $0.share > Self.worthNaming }.map(\.kind)
    }
}

struct Swatch: View {
    let color: Color
    let radius: CGFloat

    var body: some View {
        RoundedRectangle(cornerRadius: radius)
            .fill(color)
            .strokeBorder(.black.opacity(0.1))
            .accessibilityHidden(true)
    }
}
