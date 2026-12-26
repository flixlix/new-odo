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

/// How the wind turns and grows over the hours.
struct WindHours: View {
    let hours: [WindHour]

    var body: some View {
        Strip(items: hours) { hour in
            // The arrow points where the wind blows to, the letters say where it comes from.
            Image(systemName: "arrow.up")
                .font(.system(size: 20, weight: .semibold))
                .rotationEffect(.degrees(hour.from + 180))
                .accessibilityHidden(true)
            Text(hour.compass).font(.odo(13)).accessibilityLabel("Wind from \(hour.compass)")
            Text("\(Int(hour.speed.rounded()))").font(.numbers(17)).accessibilityLabel(Format.speed(hour.speed))
            Text(Format.hour(hour.time)).font(.numbers(13)).foregroundStyle(Palette.textMuted)
        }
    }
}

struct PreparePart: View {
    let items: [PrepareItem]

    var body: some View {
        Part(title: "Prepare", text: "Here’s what you should take with you on your ride.") {
            VStack(alignment: .leading, spacing: 16) {
                ForEach(items, id: \.kind) { item in
                    HStack(alignment: .top, spacing: 16) {
                        Image(systemName: item.kind.symbol)
                            .font(.system(size: 19, weight: .semibold))
                            .foregroundStyle(Palette.primary)
                            .frame(width: 44, height: 44)
                            .background(Palette.primaryTint, in: .circle)
                            .accessibilityHidden(true)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(item.title).font(.odo(17, bold: true))
                            Text(item.text).font(.odo(15)).foregroundStyle(Palette.textMuted)
                        }
                        .padding(.top, 2)
                    }
                    .accessibilityElement(children: .combine)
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

/// First of all, because they can change whether to go at all. Tapping one shows the place.
struct WarningList: View {
    @Environment(RouteFocus.self) private var focus
    let warnings: [OdoKit.Warning]

    var body: some View {
        VStack(spacing: 0) {
            ForEach(warnings, id: \.self) { warning in
                if let stretch = warning.stretch {
                    PickRow(on: focus.stretch == stretch, alignment: .top) {
                        focus.toggle(stretch)
                    } content: {
                        row(warning)
                    }
                } else {
                    HStack(alignment: .top, spacing: 12) { row(warning) }.accessibilityElement(children: .combine)
                }
            }
        }
        .padding(.bottom, 16)
    }

    @ViewBuilder private func row(_ warning: OdoKit.Warning) -> some View {
        Image(systemName: warning.kind.symbol)
            .font(.system(size: 16, weight: .semibold))
            .foregroundStyle(warning.kind == .construction ? Palette.text : .white)
            .frame(width: 36, height: 36)
            .background(warning.kind.color, in: .circle)
            .padding(.vertical, 10)
            .accessibilityHidden(true)
        VStack(alignment: .leading, spacing: 2) {
            HStack(alignment: .firstTextBaseline) {
                Text(warning.title).font(.odo(16, bold: true))
                Spacer(minLength: 8)
                if let stretch = warning.stretch {
                    Text(Format.range(stretch)).font(.numbers(13)).foregroundStyle(Palette.primary)
                }
            }
            Text(warning.text).font(.odo(15)).foregroundStyle(Palette.textMuted).multilineTextAlignment(.leading)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, 10)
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
