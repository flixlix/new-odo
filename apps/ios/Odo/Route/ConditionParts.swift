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

/// Hours side by side, that fill the width and scroll up to the edge of the card when there are many.
private struct Strip<Item: Hashable, Column: View>: View {
    let items: [Item]
    @ViewBuilder let column: (Item) -> Column

    var body: some View {
        ViewThatFits(in: .horizontal) {
            columns
            ScrollView(.horizontal) { columns }
                .scrollIndicators(.hidden)
                .contentMargins(.horizontal, 12, for: .scrollContent)
        }
        .padding(.horizontal, -20)
    }

    private var columns: some View {
        HStack(spacing: 0) {
            ForEach(items, id: \.self) { item in
                VStack(spacing: 7) { column(item) }
                    .frame(minWidth: 60, maxWidth: .infinity, maxHeight: .infinity)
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
                    Text("\(Int(hour.temperature.rounded()))°").font(.numbers(17, bold: true))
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
                .font(.system(size: 20, weight: .bold))
                .foregroundStyle(Palette.primary)
                .rotationEffect(.degrees(hour.from + 180))
                .accessibilityHidden(true)
            Text(hour.compass).font(.odo(13)).accessibilityLabel("Wind from \(hour.compass)")
            Text("\(Int(hour.speed.rounded()))").font(.numbers(17, bold: true)).accessibilityLabel(Format.speed(hour.speed))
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

/// First of all, because they can change whether to go at all. Tapping a place shows it.
struct WarningList: View {
    /// Warnings that say the same, and every place they are about.
    private struct Notice: Identifiable {
        let warning: OdoKit.Warning
        var places: [Stretch]

        var id: String { "\(warning.kind) \(warning.title) \(warning.text)" }
    }

    @Environment(RouteFocus.self) private var focus
    let warnings: [OdoKit.Warning]

    var body: some View {
        let notices = notices
        VStack(spacing: 0) {
            ForEach(notices) { notice in
                row(notice)
                if notice.id != notices.last?.id { Palette.line.frame(height: 1) }
            }
        }
        .padding(.horizontal, 20)
        .padding(.vertical, 4)
        .card()
    }

    private var notices: [Notice] {
        var notices: [Notice] = []
        for warning in warnings {
            let places = [warning.stretch].compactMap(\.self)
            let notice = Notice(warning: warning, places: places)
            if let index = notices.firstIndex(where: { $0.id == notice.id }) {
                notices[index].places += places
            } else {
                notices.append(notice)
            }
        }
        return notices
    }

    private func row(_ notice: Notice) -> some View {
        let warning = notice.warning
        return HStack(alignment: .top, spacing: 14) {
            Image(systemName: warning.kind.symbol)
                .font(.system(size: 16, weight: .semibold))
                .foregroundStyle(warning.kind == .construction ? Palette.text : .white)
                .frame(width: 36, height: 36)
                .background(warning.kind.color, in: .circle)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(warning.title).font(.odo(17, bold: true))
                Text(warning.text).font(.odo(15)).foregroundStyle(Palette.textMuted)
                if !notice.places.isEmpty {
                    Flow(spacing: 6) {
                        ForEach(notice.places, id: \.self) { place(warning, $0) }
                    }
                    .padding(.top, 6)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.vertical, 14)
    }

    private func place(_ warning: OdoKit.Warning, _ stretch: Stretch) -> some View {
        let on = focus.place == stretch
        return Button {
            focus.toggle(stretch, about: warning.kind)
        } label: {
            Text(Format.range(stretch))
                .font(.numbers(14, bold: true))
                .foregroundStyle(on ? .white : Palette.text)
                .padding(.horizontal, 13)
                .frame(minHeight: 34)
                .background(on ? Palette.primary : Palette.recess, in: .capsule)
                .padding(.vertical, 3)
                .contentShape(.rect)
        }
        .buttonStyle(.press)
        .accessibilityLabel("\(warning.title), \(Format.range(stretch))")
        .accessibilityAddTraits(on ? .isSelected : [])
        .accessibilityHint("Shows it on the map")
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
