import OdoKit
import SwiftUI

/// Answers to a finger the moment it lands.
struct PressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .opacity(configuration.isPressed ? 0.85 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
    }
}

extension ButtonStyle where Self == PressStyle {
    static var press: PressStyle { PressStyle() }
}

/// The main button of a screen. Shows that it is busy for as long as its action runs.
struct WideButton: View {
    enum Tone { case primary, quiet, danger }

    private let title: String
    private let icon: String?
    private let tone: Tone
    private let action: () async -> Void
    @State private var busy = false

    init(_ title: String, icon: String? = nil, tone: Tone = .primary, action: @escaping () async -> Void) {
        self.title = title
        self.icon = icon
        self.tone = tone
        self.action = action
    }

    var body: some View {
        Button {
            guard !busy else { return }
            busy = true
            Task {
                await action()
                busy = false
            }
        } label: {
            HStack(spacing: 8) {
                if busy {
                    ProgressView().tint(foreground)
                } else if let icon {
                    Image(systemName: icon)
                }
                Text(title)
            }
            .font(.odo(17, bold: true))
            .foregroundStyle(foreground)
            .frame(maxWidth: .infinity, minHeight: 54)
            .background(background, in: .capsule)
        }
        .buttonStyle(.press)
    }

    private var foreground: Color { tone == .quiet ? Palette.primary : .white }

    private var background: Color {
        switch tone {
        case .primary: Palette.primary
        case .quiet: Palette.primaryTint
        case .danger: Palette.danger
        }
    }
}

struct RoundButton: View {
    let label: String
    let icon: String
    var primary = false
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: icon)
                .font(.system(size: 20, weight: .semibold))
                .foregroundStyle(primary ? .white : Palette.text)
                .frame(width: 48, height: 48)
                .background(primary ? Palette.primary : .white, in: .circle)
        }
        .buttonStyle(.press)
        .floating()
        .accessibilityLabel(label)
    }
}

struct Problem: View {
    let message: String?

    var body: some View {
        if let message {
            Text(message)
                .font(.odo(15))
                .foregroundStyle(Palette.danger)
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityAddTraits(.updatesFrequently)
        }
    }
}

struct FieldLabel: View {
    let text: String

    var body: some View {
        Text(text).font(.odo(15, bold: true)).frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// One or several answers out of a few, as tiles.
struct Choices<Value: Hashable>: View {
    struct Option: Identifiable {
        let value: Value
        let label: String
        var hint: String?

        var id: Value { value }
    }

    var title: String?
    var columns = 2
    let options: [Option]
    let isOn: (Value) -> Bool
    let toggle: (Value) -> Void

    var body: some View {
        VStack(spacing: 10) {
            if let title { FieldLabel(text: title) }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: columns), spacing: 8) {
                ForEach(options) { option in
                    tile(option)
                }
            }
        }
        .sensoryFeedback(.selection, trigger: options.map { isOn($0.value) })
    }

    private func tile(_ option: Option) -> some View {
        let on = isOn(option.value)
        return Button {
            toggle(option.value)
        } label: {
            VStack(alignment: .leading, spacing: 2) {
                Text(option.label).font(.odo(16, bold: on)).lineLimit(1).minimumScaleFactor(0.75)
                if let hint = option.hint {
                    Text(hint).font(.odo(14)).foregroundStyle(Palette.textMuted).multilineTextAlignment(.leading)
                }
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 8)
            .frame(maxWidth: .infinity, minHeight: 50, maxHeight: .infinity, alignment: columns > 2 ? .center : .leading)
            .background(on ? Palette.primaryTint : .white, in: .rect(cornerRadius: 16))
            .overlay {
                RoundedRectangle(cornerRadius: 16)
                    .strokeBorder(on ? Palette.primary : Palette.line, lineWidth: on ? 2 : 1)
            }
        }
        .buttonStyle(.press)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

extension Choices {
    /// Exactly one answer.
    init(_ title: String?, columns: Int = 2, options: [Option], selection: Binding<Value>) {
        self.init(
            title: title,
            columns: columns,
            options: options,
            isOn: { $0 == selection.wrappedValue },
            toggle: { selection.wrappedValue = $0 }
        )
    }

    /// Any number of answers.
    init(_ title: String?, columns: Int = 2, options: [Option], selection: Binding<[Value]>) {
        self.init(
            title: title,
            columns: columns,
            options: options,
            isOn: { selection.wrappedValue.contains($0) },
            toggle: { value in
                if let index = selection.wrappedValue.firstIndex(of: value) {
                    selection.wrappedValue.remove(at: index)
                } else {
                    selection.wrappedValue.append(value)
                }
            }
        )
    }
}

/// A slider that says what it is set to.
struct ValueSlider: View {
    let title: String
    let shown: String
    let range: ClosedRange<Double>
    let step: Double
    @Binding var value: Double
    var onEnd: () -> Void = {}

    var body: some View {
        VStack(spacing: 6) {
            HStack {
                Text(title).font(.odo(15, bold: true))
                Spacer()
                Text(shown).font(.numbers(17)).contentTransition(.numericText())
            }
            Slider(value: $value, in: range, step: step) { editing in
                if !editing { onEnd() }
            }
            .accessibilityLabel(title)
            .accessibilityValue(shown)
        }
    }
}

/// The rider's own average, or what odo expects of them until they set one.
struct SpeedSlider: View {
    @Binding var speed: Double?
    let level: RiderLevel
    let bike: Bike
    var onEnd: () -> Void = {}

    var body: some View {
        let shown = speed ?? Pace.expected(level: level, bike: bike).rounded()
        VStack(alignment: .leading, spacing: 6) {
            ValueSlider(
                title: "Your average speed",
                shown: Format.speed(shown),
                range: Pace.range,
                step: 1,
                value: Binding(get: { shown }, set: { speed = $0 }),
                onEnd: onEnd
            )
            Text(
                speed == nil
                    ? "A guess from your rider type and bike. Move it to what your rides usually show."
                    : "On an ordinary ride. odo adjusts it for hills and surface."
            )
            .font(.odo(14))
            .foregroundStyle(Palette.textMuted)
        }
    }
}

extension Binding where Value == Int {
    var asDouble: Binding<Double> {
        Binding<Double>(get: { Double(wrappedValue) }, set: { wrappedValue = Int($0.rounded()) })
    }
}

struct DifficultyDots: View {
    let difficulty: Difficulty
    var labelFirst = false

    var body: some View {
        HStack(spacing: 8) {
            if labelFirst { label }
            HStack(spacing: 4) {
                ForEach(1...5, id: \.self) { dot in
                    Circle().fill(dot <= difficulty.level ? Palette.text : Color(hex: "#D5DAD8")).frame(width: 9, height: 9)
                }
            }
            if !labelFirst { label }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Difficulty: \(difficulty.label), \(difficulty.level) of 5")
    }

    private var label: some View {
        Text(difficulty.label).font(.numbers(13))
    }
}

/// A sheet as tall as what it holds needs, up to the whole screen.
struct SheetPage<Content: View>: View {
    let title: String
    @ViewBuilder let content: Content
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text(title).font(.odo(24, bold: true, style: .title2)).accessibilityAddTraits(.isHeader)
                Spacer()
                Button("Close", systemImage: "xmark") { dismiss() }
                    .labelStyle(.iconOnly)
                    .font(.system(size: 17, weight: .semibold))
                    .foregroundStyle(Palette.text)
                    .frame(width: 44, height: 44)
            }
            .padding(.leading, 24)
            .padding(.trailing, 14)
            .padding(.top, 18)
            ScrollView {
                content.padding(.horizontal, 24).padding(.top, 8).padding(.bottom, 28)
            }
            .scrollDismissesKeyboard(.interactively)
        }
        .background(Palette.background)
        .presentationDragIndicator(.visible)
        .presentationCornerRadius(32)
    }
}

/// Hands files and links to other apps.
struct ShareSheet: UIViewControllerRepresentable {
    let item: URL

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [item], applicationActivities: nil)
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

struct SharedItem: Identifiable {
    let url: URL
    var id: URL { url }
}
