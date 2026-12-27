import OdoKit
import SwiftUI

/// One or several answers out of a few, in the form that suits how many there are and how much they say.
struct Choices<Value: Hashable>: View {
    struct Option: Identifiable {
        let value: Value
        let label: String
        var hint: String?
        var icon: String?

        var id: Value { value }
    }

    enum Look {
        /// Answers that need a sentence.
        case rows
        /// Short answers in no particular order.
        case chips
        /// Steps on the same scale.
        case segments
    }

    private let title: String?
    private let look: Look
    private let options: [Option]
    private let isOn: (Value) -> Bool
    private let toggle: (Value) -> Void
    @Namespace private var space

    var body: some View {
        VStack(spacing: 10) {
            if let title { FieldLabel(text: title) }
            switch look {
            case .rows:
                VStack(spacing: 8) {
                    ForEach(options) { row($0) }
                }
            case .chips:
                Flow(spacing: 8) {
                    ForEach(options) { chip($0) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            case .segments:
                HStack(spacing: 0) {
                    ForEach(options) { segment($0) }
                }
                .padding(4)
                .background(Palette.recess, in: .capsule)
                .animation(.smooth(duration: 0.2), value: options.map { isOn($0.value) })
            }
        }
        .sensoryFeedback(.selection, trigger: options.map { isOn($0.value) })
    }

    private func answer(_ option: Option, @ViewBuilder label: () -> some View) -> some View {
        Button {
            toggle(option.value)
        } label: {
            label().contentShape(.rect)
        }
        .buttonStyle(.press)
        .accessibilityAddTraits(isOn(option.value) ? .isSelected : [])
    }

    private func row(_ option: Option) -> some View {
        let on = isOn(option.value)
        return answer(option) {
            HStack(spacing: 14) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(option.label).font(.odo(17, bold: true))
                    if let hint = option.hint {
                        Text(hint).font(.odo(15)).foregroundStyle(Palette.textMuted).multilineTextAlignment(.leading)
                    }
                }
                Spacer(minLength: 0)
                Image(systemName: on ? "checkmark.circle.fill" : "circle")
                    .font(.system(size: 24))
                    .foregroundStyle(on ? Palette.primary : Color(hex: "#C3CCC6"))
                    .accessibilityHidden(true)
            }
            .foregroundStyle(Palette.text)
            .padding(.horizontal, 18)
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity, minHeight: 62)
            .modifier(Chosen(on: on, shape: .rect(cornerRadius: 20)))
        }
    }

    private func chip(_ option: Option) -> some View {
        let on = isOn(option.value)
        return answer(option) {
            HStack(spacing: 7) {
                if let icon = option.icon {
                    Image(systemName: icon).font(.system(size: 15, weight: .medium)).accessibilityHidden(true)
                }
                // As wide as its bold self, so that choosing it moves nothing.
                Text(option.label).font(.odo(16, bold: true)).hidden().overlay {
                    Text(option.label).font(.odo(16, bold: on)).fixedSize()
                }
            }
            .foregroundStyle(on ? Palette.primary : Palette.text)
            .padding(.horizontal, 16)
            .frame(minHeight: 44)
            .modifier(Chosen(on: on, shape: .capsule))
        }
    }

    private func segment(_ option: Option) -> some View {
        let on = isOn(option.value)
        return answer(option) {
            Text(option.label)
                .font(.odo(15, bold: on))
                .foregroundStyle(on ? Palette.text : Palette.textMuted)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
                .padding(.horizontal, 6)
                .frame(maxWidth: .infinity, minHeight: 40)
                .background {
                    if on {
                        Capsule()
                            .fill(.white)
                            .shadow(color: .black.opacity(0.14), radius: 2, y: 1)
                            .matchedGeometryEffect(id: "chosen", in: space)
                    }
                }
        }
    }
}

extension Choices {
    /// Exactly one answer.
    init(_ title: String?, look: Look = .chips, options: [Option], selection: Binding<Value>) {
        self.init(
            title: title,
            look: look,
            options: options,
            isOn: { $0 == selection.wrappedValue },
            toggle: { selection.wrappedValue = $0 }
        )
    }

    /// Any number of answers.
    init(_ title: String?, look: Look = .chips, options: [Option], selection: Binding<[Value]>) {
        self.init(
            title: title,
            look: look,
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

    private init(
        title: String?,
        look: Look,
        options: [Option],
        isOn: @escaping (Value) -> Bool,
        toggle: @escaping (Value) -> Void
    ) {
        self.title = title
        self.look = look
        self.options = options
        self.isOn = isOn
        self.toggle = toggle
    }
}

/// White, or tinted with a green ring once it is the answer.
private struct Chosen: ViewModifier {
    let on: Bool
    let shape: AnyShape

    init(on: Bool, shape: some Shape) {
        self.on = on
        self.shape = AnyShape(shape)
    }

    func body(content: Content) -> some View {
        content
            .background {
                shape.fill(on ? Palette.primaryTint : .white).shadow(color: .black.opacity(on ? 0 : 0.06), radius: 1.5, y: 1)
            }
            // Half of the line lies outside of the shape, where it is cut off.
            .overlay { shape.stroke(on ? Palette.primary : .clear, lineWidth: 4).clipShape(shape) }
    }
}

/// Puts views next to each other for as long as there is room, and then starts a new line.
struct Flow: Layout {
    let spacing: CGFloat

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        arrange(subviews, within: proposal.width ?? .infinity).size
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for (subview, place) in zip(subviews, arrange(subviews, within: bounds.width).places) {
            subview.place(at: CGPoint(x: bounds.minX + place.x, y: bounds.minY + place.y), proposal: .unspecified)
        }
    }

    private func arrange(_ subviews: Subviews, within width: CGFloat) -> (size: CGSize, places: [CGPoint]) {
        var places: [CGPoint] = []
        var (x, y, line, widest) = (CGFloat.zero, CGFloat.zero, CGFloat.zero, CGFloat.zero)
        for subview in subviews {
            let size = subview.sizeThatFits(.unspecified)
            if x > 0, x + size.width > width {
                (x, y, line) = (0, y + line + spacing, 0)
            }
            places.append(CGPoint(x: x, y: y))
            widest = max(widest, x + size.width)
            x += size.width + spacing
            line = max(line, size.height)
        }
        return (CGSize(width: widest, height: y + line), places)
    }
}

/// Where to ride to, picked on a compass, with everywhere in the middle.
struct Compass: View {
    private static let around: [(direction: Direction, name: String)] = [
        (.n, "North"), (.ne, "North east"), (.e, "East"), (.se, "South east"),
        (.s, "South"), (.sw, "South west"), (.w, "West"), (.nw, "North west"),
    ]
    /// Points between the middle and a direction.
    private static let reach = 94.0

    @Binding var direction: Direction

    var body: some View {
        VStack(spacing: 10) {
            FieldLabel(text: "Direction")
            ZStack {
                Circle().fill(.white).shadow(color: .black.opacity(0.06), radius: 1.5, y: 1)
                pick(.any, name: "Any way", size: 88) { Text("Any way").font(.odo(15, bold: direction == .any)) }
                ForEach(Self.around.indices, id: \.self) { index in
                    let (value, name) = Self.around[index]
                    let angle = Double(index) * .pi / 4
                    let straight = value.label.count == 1
                    pick(value, name: name, size: 44) {
                        Text(value.label)
                            .font(.odo(15, bold: straight || direction == value))
                            .opacity(straight || direction == value ? 1 : 0.7)
                    }
                    .offset(x: sin(angle) * Self.reach, y: -cos(angle) * Self.reach)
                }
            }
            .frame(width: 240, height: 240)
            .dynamicTypeSize(...DynamicTypeSize.xLarge)
        }
        .sensoryFeedback(.selection, trigger: direction)
    }

    private func pick(_ value: Direction, name: String, size: CGFloat, @ViewBuilder label: () -> some View) -> some View {
        let on = direction == value
        return Button {
            direction = value
        } label: {
            label()
                .foregroundStyle(on ? .white : Palette.text)
                .frame(width: size, height: size)
                .background(on ? Palette.primary : value == .any ? Palette.recess : .clear, in: .circle)
                .contentShape(.circle)
        }
        .buttonStyle(.press)
        .accessibilityLabel(name)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}
