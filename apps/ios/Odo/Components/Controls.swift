import OdoKit
import SwiftUI

/// Answers to a finger the moment it lands.
struct PressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .opacity(configuration.isPressed ? 0.85 : 1)
            .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
            .onChange(of: configuration.isPressed) { _, pressed in
                tapLog.notice("pressed \(pressed, privacy: .public)")
            }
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
            tapLog.notice("action, busy \(busy, privacy: .public)")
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

    private var foreground: Color { tone == .quiet ? Palette.primaryDeep : .white }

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
                Text(shown).font(.numbers(19, bold: true)).contentTransition(.numericText())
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

/// One to five dots. They need the word next to them.
struct DifficultyDots: View {
    let difficulty: Difficulty

    var body: some View {
        HStack(spacing: 4) {
            ForEach(1...5, id: \.self) { dot in
                Circle().fill(Palette.text.opacity(dot <= difficulty.level ? 1 : 0.18)).frame(width: 9, height: 9)
            }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Difficulty: \(difficulty.label), \(difficulty.level) of 5")
    }
}

/// A number that stands out from its units: large digits, small letters.
struct Amount: View {
    let text: String
    let size: CGFloat

    init(_ text: String, size: CGFloat) {
        self.text = text
        self.size = size
    }

    var body: some View {
        Text(styled).lineLimit(1)
    }

    private var styled: AttributedString {
        var styled = AttributedString()
        for word in text.split(separator: " ") {
            let unit = word.first?.isLetter == true
            var part = AttributedString(styled.characters.isEmpty ? "\(word)" : " \(word)")
            part.font = unit ? .odo(size * 0.78) : .numbers(size, bold: true)
            if unit { part.foregroundColor = Palette.textMuted }
            styled += part
        }
        return styled
    }
}

/// The way out, which should not compete with the main button.
struct TextButton: View {
    let title: String
    var icon: String?
    var color = Palette.textMuted
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 8) {
                if let icon { Image(systemName: icon) }
                Text(title)
            }
            .font(.odo(16, bold: true))
            .foregroundStyle(color)
            .frame(maxWidth: .infinity, minHeight: 44)
            .contentShape(.rect)
        }
        .buttonStyle(.press)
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
                    .font(.system(size: 14, weight: .bold))
                    .foregroundStyle(Palette.textMuted)
                    .frame(width: 36, height: 36)
                    .background(Palette.recess, in: .circle)
                    .padding(4)
                    .contentShape(.rect)
            }
            .padding(.leading, 24)
            .padding(.trailing, 14)
            .padding(.top, 18)
            ScrollView {
                content.padding(.horizontal, 24).padding(.bottom, 28)
            }
            // What the page scrolls to stays clear of the fade.
            .contentMargins(.top, 12, for: .scrollContent)
            .fadingEdges()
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
