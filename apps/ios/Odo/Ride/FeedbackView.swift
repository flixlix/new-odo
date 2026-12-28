import OdoKit
import SwiftUI

/// The end of one ride and the start of better ones.
struct FeedbackView: View {
    @Environment(OdoModel.self) private var odo
    private let route: Route
    private let onDone: () -> Void
    @State private var feedback: FeedbackInput
    @State private var problem: String?

    init(route: Route, minutes: Int?, onDone: @escaping () -> Void) {
        self.route = route
        self.onDone = onDone
        var feedback = FeedbackInput(routeId: route.id)
        feedback.minutes = minutes
        _feedback = State(initialValue: feedback)
    }

    var body: some View {
        SheetPage(title: "How was it?") {
            VStack(spacing: 26) {
                enjoyment
                Choices(
                    "The effort",
                    look: .segments,
                    options: [.init(-2, "Too easy"), .init(0, "Just right"), .init(2, "Too hard")],
                    selection: $feedback.effort
                )
                opinions
                AddPhoto(route: route)
                Problem(message: problem)
                WideButton("Finish") {
                    do {
                        try await odo.send(feedback)
                        onDone()
                    } catch {
                        problem = error.localizedDescription
                    }
                }
                TextButton(title: "End without feedback", action: onDone)
            }
        }
    }

    /// Five faces on one line. The chosen one is large and named, so that nobody has to guess what it stands for.
    private var enjoyment: some View {
        VStack(spacing: 6) {
            HStack(spacing: 0) {
                ForEach(Self.faces.indices, id: \.self) { index in
                    let on = feedback.enjoyment == index + 1
                    Button {
                        feedback.enjoyment = index + 1
                    } label: {
                        Text(Self.faces[index].face)
                            .font(.system(size: 30))
                            .scaleEffect(on ? 1.3 : 1)
                            .saturation(on ? 1 : 0.3)
                            .opacity(on ? 1 : 0.55)
                            .frame(maxWidth: .infinity, minHeight: 56)
                            .contentShape(.rect)
                    }
                    .buttonStyle(.press)
                    .accessibilityLabel(Self.faces[index].name)
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            Text(Self.faces.indices.contains(feedback.enjoyment - 1) ? Self.faces[feedback.enjoyment - 1].name : " ")
                .font(.odo(17, bold: true))
                .accessibilityHidden(true)
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 12)
        .card()
        .animation(.smooth(duration: 0.2), value: feedback.enjoyment)
        .sensoryFeedback(.selection, trigger: feedback.enjoyment)
    }

    private static let faces = [
        (face: "😣", name: "Awful"), (face: "😕", name: "Not great"), (face: "🙂", name: "Fine"),
        (face: "😀", name: "Good"), (face: "🤩", name: "Amazing"),
    ]

    /// One line for each thing worth a word, with a thumb up or down, or none.
    private var opinions: some View {
        VStack(spacing: 10) {
            FieldLabel(text: "What stood out?")
            VStack(spacing: 0) {
                ForEach(FeedbackTag.allCases, id: \.self) { tag in
                    HStack(spacing: 6) {
                        Text(tag.label)
                        Spacer(minLength: 8)
                        thumb("hand.thumbsup", "\(tag.label): Good", Palette.primary, tag, on: \.liked, off: \.disliked)
                        thumb("hand.thumbsdown", "\(tag.label): Bad", Palette.danger, tag, on: \.disliked, off: \.liked)
                    }
                    .padding(.leading, 18)
                    .padding(.trailing, 8)
                    .frame(minHeight: 54)
                    .overlay(alignment: .bottom) {
                        if tag != FeedbackTag.allCases.last { Palette.line.frame(height: 1).padding(.horizontal, 18) }
                    }
                }
            }
            .card()
        }
        .sensoryFeedback(.selection, trigger: feedback.liked + feedback.disliked)
    }

    /// Nothing can be good and bad at the same time; the last word counts.
    private func thumb(
        _ icon: String,
        _ label: String,
        _ color: Color,
        _ tag: FeedbackTag,
        on side: WritableKeyPath<FeedbackInput, [FeedbackTag]>,
        off other: WritableKeyPath<FeedbackInput, [FeedbackTag]>
    ) -> some View {
        let on = feedback[keyPath: side].contains(tag)
        return Button {
            feedback[keyPath: side].removeAll { $0 == tag }
            feedback[keyPath: other].removeAll { $0 == tag }
            if !on { feedback[keyPath: side].append(tag) }
        } label: {
            Image(systemName: icon)
                .font(.system(size: 18, weight: .medium))
                .foregroundStyle(on ? .white : Palette.textMuted)
                .frame(width: 44, height: 44)
                .background(on ? color : .clear, in: .circle)
                .contentShape(.circle)
        }
        .buttonStyle(.press)
        .accessibilityLabel(label)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}
