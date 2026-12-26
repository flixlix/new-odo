import OdoKit
import SwiftUI

extension Sky {
    func symbol(night: Bool) -> String {
        switch self {
        case .sunny: night ? "moon.stars" : "sun.max"
        case .partlyCloudy: night ? "cloud.moon" : "cloud.sun"
        case .cloudy: "cloud"
        case .fog: "cloud.fog"
        case .drizzle: "cloud.drizzle"
        case .rain: "cloud.rain"
        case .snow: "snowflake"
        case .thunderstorm: "cloud.bolt.rain"
        }
    }

    func color(night: Bool) -> Color {
        switch self {
        case .sunny, .partlyCloudy: Color(hex: night ? "#5F5B6D" : "#E0A11C")
        case .cloudy, .fog: Color(hex: "#7D8A94")
        case .drizzle, .rain: Color(hex: "#4B82B5")
        case .snow: Color(hex: "#5FA3CC")
        case .thunderstorm: Color(hex: "#5F5B6D")
        }
    }

    var label: String { self == .partlyCloudy ? "Partly cloudy" : rawValue.capitalized }
}

struct SkyIcon: View {
    let sky: Sky
    let night: Bool

    var body: some View {
        Image(systemName: sky.symbol(night: night))
            .font(.system(size: 24))
            .foregroundStyle(sky.color(night: night))
            .frame(width: 34, height: 30)
            .accessibilityLabel(sky.label)
    }
}

/// Columns in turn tinted and white, that fill the width and scroll when there are many.
private struct Strip<Item: Hashable, Column: View>: View {
    let items: [Item]
    @ViewBuilder let column: (Item) -> Column

    var body: some View {
        ViewThatFits(in: .horizontal) {
            columns
            ScrollView(.horizontal) { columns }.scrollIndicators(.hidden)
        }
        .clipShape(.rect(cornerRadius: 18))
        .overlay { RoundedRectangle(cornerRadius: 18).strokeBorder(Palette.line) }
    }

    private var columns: some View {
        HStack(spacing: 0) {
            ForEach(Array(items.enumerated()), id: \.element) { index, item in
                VStack(spacing: 8) { column(item) }
                    .padding(.vertical, 16)
                    .frame(minWidth: 66, maxWidth: .infinity, maxHeight: .infinity)
                    .background(index.isMultiple(of: 2) ? Color(hex: "#EAF5F1") : .white)
                    .accessibilityElement(children: .combine)
            }
        }
        .fixedSize(horizontal: false, vertical: true)
    }
}

struct WeatherPart: View {
    let forecast: Forecast

    var body: some View {
        Part(title: "Weather", text: forecast.weatherText) {
            Strip(items: forecast.tiles) { tile in
                switch tile {
                case .hour(let hour):
                    SkyIcon(sky: hour.sky, night: hour.night)
                    Text("\(Int(hour.temperature.rounded()))°").font(.numbers(17))
                    Text(Format.hour(hour.time)).font(.numbers(13)).foregroundStyle(Palette.textMuted)
                case .sunrise(let time): sun("Sunrise", "sunrise", time)
                case .sunset(let time): sun("Sunset", "sunset", time)
                }
            }
        }
    }

    @ViewBuilder private func sun(_ name: String, _ icon: String, _ time: Date) -> some View {
        Image(systemName: icon).font(.system(size: 24)).foregroundStyle(Color(hex: "#F28C28")).frame(height: 30)
        Text(name).font(.odo(13)).frame(minHeight: 21)
        Text(Format.clock(time)).font(.numbers(13)).foregroundStyle(Palette.textMuted)
    }
}

struct WindPart: View {
    private enum Mode: String, CaseIterable { case direction = "Direction", effect = "Effect" }

    let forecast: Forecast
    @State private var mode = Mode.direction

    var body: some View {
        Part(title: "Wind (km/h)", text: forecast.windText) {
            VStack(spacing: 16) {
                Picker("Show wind by", selection: $mode) {
                    ForEach(Mode.allCases, id: \.self) { Text($0.rawValue) }
                }
                .pickerStyle(.segmented)
                switch mode {
                case .direction: directions
                case .effect: WindEffectChart(effects: forecast.windEffect)
                }
            }
        }
    }

    private var directions: some View {
        Strip(items: forecast.wind) { hour in
            // The arrow points where the wind blows to, the letters say where it comes from.
            Image(systemName: "arrow.up")
                .font(.system(size: 20, weight: .semibold))
                .rotationEffect(.degrees(hour.from + 180))
                .accessibilityHidden(true)
            Text(hour.compass).font(.odo(13)).accessibilityLabel("Wind from \(hour.compass)")
            Text("\(Int(hour.speed.rounded()))").font(.numbers(17))
            Text(Format.hour(hour.time)).font(.numbers(13)).foregroundStyle(Palette.textMuted)
        }
    }
}

/// Green above the line pushes, red below it holds back.
private struct WindEffectChart: View {
    let effects: [WindEffect]

    var body: some View {
        let distance = max(1, effects.last?.at ?? 1)
        let limit = max(8, effects.map { abs($0.effect) }.max() ?? 0) * 1.35
        VStack(spacing: 5) {
            GeometryReader { box in
                let size = box.size
                let points = effects.map {
                    CGPoint(x: $0.at / distance * size.width, y: size.height / 2 * (1 - $0.effect / limit))
                }
                chart(points)
                ForEach(peaks, id: \.self) { index in
                    label(effects[index].effect)
                        .position(
                            x: max(20, min(size.width - 20, points[index].x)),
                            y: points[index].y + (effects[index].effect > 0 ? -16 : 16)
                        )
                }
                Text("Tailwind").font(.odo(12, style: .caption)).foregroundStyle(Palette.textMuted)
                Text("Headwind")
                    .font(.odo(12, style: .caption))
                    .foregroundStyle(Palette.textMuted)
                    .frame(maxHeight: .infinity, alignment: .bottom)
            }
            .frame(height: 176)
            HStack {
                Text("0 km")
                Spacer()
                Text(Format.distance(distance))
            }
            .font(.numbers(11, style: .caption2))
            .foregroundStyle(Palette.textMuted)
        }
    }

    private func chart(_ points: [CGPoint]) -> some View {
        Canvas { context, size in
            let middle = size.height / 2
            let area = Path.area(under: points, to: middle)
            for (top, color) in [(0, Palette.tailwind), (middle, Palette.headwind)] {
                var half = context
                half.clip(to: Path(CGRect(x: 0, y: top, width: size.width, height: middle)))
                half.fill(area, with: .color(color.opacity(0.3)))
            }
            context.stroke(.level(middle, width: size.width), with: .color(Color(hex: "#B9C3BF")))
            context.stroke(.line(through: points), with: .color(Palette.text), style: .init(lineWidth: 2, lineJoin: .round))
        }
        .accessibilityLabel("Tailwind and headwind along the route")
    }

    /// The strongest push and the strongest brake, if they are worth a number.
    private var peaks: [Int] {
        let strongest = effects.indices.max { effects[$0].effect < effects[$1].effect }
        let weakest = effects.indices.min { effects[$0].effect < effects[$1].effect }
        return Set([strongest, weakest].compactMap(\.self)).filter { abs(effects[$0].effect) >= 2 }.sorted()
    }

    private func label(_ effect: Double) -> some View {
        Text("\(effect > 0 ? "+" : "−")\(abs(Int(effect.rounded())))")
            .font(.numbers(12, style: .caption))
            .foregroundStyle(effect > 0 ? Color(hex: "#1F7A37") : Palette.danger)
            .padding(.horizontal, 6)
            .padding(.vertical, 2)
            .background(.white, in: .rect(cornerRadius: 6))
            .shadow(color: .black.opacity(0.16), radius: 1.5, y: 1)
    }
}

struct PreparePart: View {
    let items: [PrepareItem]

    var body: some View {
        Part(title: "Prepare", text: "Here’s what you should take with you on your ride.") {
            VStack(alignment: .leading, spacing: 16) {
                ForEach(items, id: \.kind) { item in
                    AdviceRow(icon: item.kind.symbol, color: Palette.primary, background: Palette.primaryTint, text: item.text) {
                        Text(item.title).font(.odo(17, bold: true))
                    }
                }
            }
        }
    }
}

extension PrepareItem.Kind {
    var symbol: String {
        switch self {
        case .water: "waterbottle"
        case .food: "fork.knife"
        case .rainJacket: "umbrella"
        case .noRainJacket: "umbrella.percent"
        case .warmLayer: "tshirt"
        case .lights: "flashlight.on.fill"
        }
    }
}

private struct AdviceRow<Title: View>: View {
    let icon: String
    let color: Color
    let background: Color
    let text: String
    @ViewBuilder let title: Title

    var body: some View {
        HStack(alignment: .top, spacing: 16) {
            Image(systemName: icon)
                .font(.system(size: 19, weight: .semibold))
                .foregroundStyle(color)
                .frame(width: 44, height: 44)
                .background(background, in: .circle)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                title
                Text(text).font(.odo(15)).foregroundStyle(Palette.textMuted)
            }
            .padding(.top, 2)
        }
    }
}

struct WarningsPart: View {
    @Environment(RouteFocus.self) private var focus
    let warnings: [OdoKit.Warning]
    @State private var open = true

    var body: some View {
        if !warnings.isEmpty {
            Part(title: "Warnings", text: "Some things you might want to keep in mind.") {
                if open {
                    VStack(alignment: .leading, spacing: 16) {
                        ForEach(warnings, id: \.self, content: row)
                    }
                }
            } accessory: {
                Button(open ? "Hide warnings" : "Show warnings", systemImage: "chevron.down") {
                    withAnimation(.smooth(duration: 0.25)) { open.toggle() }
                }
                .labelStyle(.iconOnly)
                .font(.system(size: 18, weight: .semibold))
                .foregroundStyle(Palette.text)
                .rotationEffect(.degrees(open ? 180 : 0))
                .frame(width: 44, height: 44)
            }
        }
    }

    private func row(_ warning: OdoKit.Warning) -> some View {
        AdviceRow(
            icon: warning.kind.symbol,
            color: warning.kind == .construction ? Palette.text : .white,
            background: warning.kind.color,
            text: warning.text
        ) {
            HStack(spacing: 6) {
                Text(warning.title).font(.odo(17, bold: true))
                if let stretch = warning.stretch {
                    Button("(\(Format.range(stretch)))") { focus.stretch = stretch }
                        .font(.numbers(13))
                        .foregroundStyle(Palette.primary)
                        .accessibilityHint("Shows this part on the map")
                }
            }
        }
    }
}

extension OdoKit.Warning.Kind {
    var symbol: String {
        switch self {
        case .sun: "sun.max.fill"
        case .construction: "cone.fill"
        case .cobblestones: "square.grid.3x3.fill"
        case .wind: "wind"
        case .rain: "umbrella.fill"
        case .ice: "snowflake"
        case .dark: "moon.fill"
        case .traffic: "car.fill"
        case .blocked: "xmark.octagon.fill"
        case .hazard: "exclamationmark.triangle.fill"
        }
    }

    var color: Color {
        switch self {
        case .sun: Palette.warningSun
        case .construction: Palette.warningConstruction
        case .cobblestones, .traffic: Palette.warningNeutral
        case .wind, .dark: Palette.warningWind
        case .rain, .ice: Palette.roadStreet
        case .blocked, .hazard: Palette.danger
        }
    }
}
