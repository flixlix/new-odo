import OdoKit
import SwiftUI

struct OnboardingView: View {
    private enum Step: Int, CaseIterable {
        case level, bike, priorities, time, avoid, summary

        var title: String {
            switch self {
            case .level: "What kind of rider are you?"
            case .bike: "What do you ride?"
            case .priorities: "What makes a ride a good one?"
            case .time: "How long are you usually out?"
            case .avoid: "What do you rather avoid?"
            case .summary: "This is you"
            }
        }

        var text: String {
            switch self {
            case .level: "odo uses this for times and difficulty, and learns the rest from your rides."
            case .bike: "You can pick another one for a single ride later."
            case .priorities: "Choose as many as you like."
            case .time: "Time in the saddle, without the coffee."
            case .avoid: "Choose as many as you like, or none."
            case .summary: "You can change all of it later in your profile."
            }
        }
    }

    @Environment(OdoModel.self) private var odo
    @State private var answers = Onboarding()
    @State private var step = Step.level
    @State private var problem: String?
    @State private var placesShowing: Int?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            progress
            ScrollViewReader { page in
                ScrollView {
                    VStack(alignment: .leading, spacing: 8) {
                        Text(step.title)
                            .font(.odo(30, bold: true, style: .largeTitle))
                            .accessibilityAddTraits(.isHeader)
                        Text(step.text).foregroundStyle(Palette.textMuted).padding(.bottom, 20)
                        question
                    }
                    .padding(.top, 28)
                    .id(step)
                    .transition(.opacity)
                }
                .scrollBounceBehavior(.basedOnSize)
                .scrollDismissesKeyboard(.interactively)
                .onChange(of: placesShowing) {
                    guard placesShowing != nil else { return }
                    withAnimation(.smooth(duration: 0.25)) { page.scrollTo(PlaceSearch.field, anchor: .top) }
                }
            }
            // The keyboard leaves little room, and the results need it more than the button does.
            if placesShowing == nil {
                Problem(message: problem).padding(.bottom, 8)
                WideButton(step == .summary ? "Find my first rides" : "Continue", action: next)
                    .padding(.bottom, 12)
            }
        }
        .padding(.horizontal, 24)
        .animation(.smooth(duration: 0.25), value: step)
    }

    private var progress: some View {
        HStack(spacing: 6) {
            Button("Back", systemImage: "chevron.left") {
                step = Step(rawValue: step.rawValue - 1) ?? .level
            }
            .labelStyle(.iconOnly)
            .font(.system(size: 20, weight: .semibold))
            .foregroundStyle(Palette.text)
            .frame(width: 44, height: 44, alignment: .leading)
            .opacity(step == .level ? 0 : 1)
            .disabled(step == .level)
            ForEach(Step.allCases, id: \.self) { each in
                Capsule().fill(each.rawValue <= step.rawValue ? Palette.primary : Palette.line).frame(height: 6)
            }
        }
        .accessibilityElement(children: .contain)
    }

    @ViewBuilder private var question: some View {
        switch step {
        case .level: Choices(nil, columns: 1, options: Options.levels, selection: $answers.level)
        case .bike: Choices(nil, options: Options.bikes, selection: $answers.bike)
        case .priorities: Choices(nil, options: Options.priorities, selection: $answers.priorities)
        case .time:
            VStack(spacing: 32) {
                ValueSlider(
                    title: "A usual ride",
                    shown: Format.duration(Double(answers.usualMinutes) * 60),
                    range: 30...360,
                    step: 15,
                    value: $answers.usualMinutes.asDouble
                )
                SpeedSlider(speed: $answers.averageSpeed, level: answers.level, bike: answers.bike)
            }
        case .avoid: Choices(nil, options: Options.avoidances, selection: $answers.avoid)
        case .summary: summary
        }
    }

    private var summary: some View {
        VStack(spacing: 20) {
            VStack(spacing: 0) {
                row("You ride", answers.level.label)
                row("On", answers.bike.label)
                row("Looking for", list(answers.priorities.map(\.label)))
                row("Usually for", Format.duration(Double(answers.usualMinutes) * 60))
                row("Averaging", Format.speed(answers.averageSpeed ?? Pace.expected(level: answers.level, bike: answers.bike)))
                row("Avoiding", list(answers.avoid.map(\.label)), last: true)
            }
            .padding(.horizontal, 20)
            .card()
            Text("Where do you usually start?")
                .font(.odo(19, bold: true))
                .frame(maxWidth: .infinity, alignment: .leading)
            if let home = answers.home {
                PlaceTag(label: home.label)
            }
            PlaceSearch(near: answers.home?.position, hereLabel: "Home", showing: $placesShowing) {
                answers.home = $0
                problem = nil
            }
        }
    }

    private func list(_ labels: [String]) -> String {
        labels.isEmpty ? "Nothing in particular" : labels.joined(separator: ", ")
    }

    private func row(_ title: String, _ value: String, last: Bool = false) -> some View {
        HStack(alignment: .top, spacing: 24) {
            Text(title).foregroundStyle(Palette.textMuted)
            Spacer()
            Text(value).multilineTextAlignment(.trailing)
        }
        .padding(.vertical, 14)
        .overlay(alignment: .bottom) {
            if !last { Palette.line.frame(height: 1) }
        }
    }

    private func next() async {
        problem = nil
        if let following = Step(rawValue: step.rawValue + 1) {
            step = following
            return
        }
        guard answers.home != nil else {
            problem = "Choose where you usually start, so that odo can find rides there."
            return
        }
        do {
            try await odo.finish(answers)
        } catch {
            problem = error.localizedDescription
        }
    }
}

struct PlaceTag: View {
    let label: String

    var body: some View {
        Label(label, systemImage: "mappin")
            .font(.odo(17, bold: true))
            .lineLimit(1)
            .padding(.horizontal, 16)
            .frame(maxWidth: .infinity, minHeight: 50, alignment: .leading)
            .background(Palette.primaryTint, in: .rect(cornerRadius: 16))
    }
}
