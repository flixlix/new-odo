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
                    columns: 3,
                    options: [.init(-2, "Too easy"), .init(0, "Just right"), .init(2, "Too hard")],
                    selection: $feedback.effort
                )
                Choices("What you liked", options: Options.tags, selection: $feedback.liked)
                Choices("What you did not", options: Options.tags, selection: $feedback.disliked)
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
                Button("End without feedback", action: onDone).foregroundStyle(Palette.textMuted).frame(minHeight: 44)
            }
        }
        // Nothing can be good and bad at the same time; the last word counts.
        .onChange(of: feedback.liked) { feedback.disliked.removeAll(where: feedback.liked.contains) }
        .onChange(of: feedback.disliked) { feedback.liked.removeAll(where: feedback.disliked.contains) }
    }

    private var enjoyment: some View {
        VStack(spacing: 10) {
            FieldLabel(text: "The ride")
            HStack(spacing: 8) {
                ForEach(Array(["😣", "😕", "🙂", "😀", "🤩"].enumerated()), id: \.offset) { index, face in
                    let on = feedback.enjoyment == index + 1
                    Button {
                        feedback.enjoyment = index + 1
                    } label: {
                        Text(face)
                            .font(.system(size: 28))
                            .frame(maxWidth: .infinity, minHeight: 56)
                            .background(on ? Palette.primaryTint : .white, in: .rect(cornerRadius: 16))
                            .overlay {
                                RoundedRectangle(cornerRadius: 16)
                                    .strokeBorder(on ? Palette.primary : Palette.line, lineWidth: on ? 2 : 1)
                            }
                    }
                    .buttonStyle(.press)
                    .accessibilityLabel("\(index + 1) of 5")
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
        }
        .sensoryFeedback(.selection, trigger: feedback.enjoyment)
    }
}
