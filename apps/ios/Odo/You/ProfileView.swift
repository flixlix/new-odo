import OdoKit
import SwiftUI

/// A new profile, or changes to one.
struct ProfileView: View {
    @Environment(OdoModel.self) private var odo
    @Environment(\.dismiss) private var dismiss
    let profile: RouteProfile?
    @State private var draft: RouteProfileInput
    @State private var problem: String?
    @State private var deleting = false

    private static let swatches = [
        ("Sky", "#9DCAE8"), ("Orange", "#FE7E3D"), ("Green", "#2B9671"), ("Slate", "#5F5B6D"), ("Yellow", "#D9A41B"),
        ("Pink", "#C2577B"), ("Blue", "#3E6FB0"),
    ]
    private static let days = [(1, "Mon"), (2, "Tue"), (3, "Wed"), (4, "Thu"), (5, "Fri"), (6, "Sat"), (0, "Sun")]

    init(profile: RouteProfile?) {
        self.profile = profile
        _draft = State(initialValue: profile.map(RouteProfileInput.init) ?? RouteProfileInput())
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 26) {
                VStack(spacing: 6) {
                    FieldLabel(text: "Name")
                    TextField("After work", text: $draft.name)
                        .accessibilityLabel("Name")
                        .field()
                }
                colours
                WishesForm(wishes: $draft.wishes)
                moment
                Problem(message: problem)
                WideButton("Save profile", action: save)
                if profile != nil {
                    TextButton(title: "Delete this profile", color: Palette.danger) { deleting = true }
                }
            }
            .padding(24)
        }
        .scrollDismissesKeyboard(.interactively)
        .fadingEdges()
        .background(Palette.background)
        .navigationTitle(profile?.name ?? "New profile")
        .navigationBarTitleDisplayMode(.inline)
        .confirmationDialog("Delete this profile?", isPresented: $deleting, titleVisibility: .visible) {
            Button("Delete profile", role: .destructive) { Task { await delete() } }
        } message: {
            Text("odo stops suggesting rides for “\(profile?.name ?? "")”. The ones you saved stay with you.")
        }
    }

    private var colours: some View {
        VStack(spacing: 10) {
            FieldLabel(text: "Colour")
            HStack(spacing: 0) {
                ForEach(Self.swatches, id: \.1) { name, swatch in
                    let on = swatch.caseInsensitiveCompare(draft.color) == .orderedSame
                    Button {
                        draft.color = swatch
                    } label: {
                        Circle()
                            .fill(Color(hex: swatch))
                            .frame(width: 30, height: 30)
                            .padding(5)
                            .overlay { Circle().strokeBorder(on ? Palette.text : .clear, lineWidth: 2) }
                            .frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .buttonStyle(.press)
                    .accessibilityLabel(name)
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            .padding(.horizontal, 6)
            .padding(.vertical, 6)
            .card(radius: 20)
        }
    }

    private var chosenDays: Binding<[Int]> {
        Binding {
            draft.moment?.days ?? []
        } set: { days in
            if days.isEmpty {
                draft.moment = nil
            } else {
                draft.moment = Moment(days: days, fromHour: draft.moment?.fromHour ?? 8, toHour: draft.moment?.toHour ?? 20)
            }
        }
    }

    private var moment: some View {
        VStack(spacing: 18) {
            Choices("Show this first on", options: Self.days.map { .init($0.0, $0.1) }, selection: chosenDays)
            if let moment = draft.moment {
                ValueSlider(
                    title: "From",
                    shown: hour(moment.fromHour),
                    range: 0...23,
                    step: 1,
                    value: Binding(get: { Double(moment.fromHour) }) { hour in
                        draft.moment?.fromHour = Int(hour)
                        draft.moment?.toHour = max(moment.toHour, Int(hour) + 1)
                    }
                )
                ValueSlider(
                    title: "Until",
                    shown: hour(moment.toHour),
                    range: 1...24,
                    step: 1,
                    value: Binding(get: { Double(moment.toHour) }) { hour in
                        draft.moment?.toHour = Int(hour)
                        draft.moment?.fromHour = min(moment.fromHour, Int(hour) - 1)
                    }
                )
            } else {
                Text("On other days it waits behind the ones that fit better.")
                    .font(.odo(15))
                    .foregroundStyle(Palette.textMuted)
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }

    private func hour(_ hour: Int) -> String { "\(hour < 10 ? "0" : "")\(hour):00" }

    private func save() async {
        draft.name = draft.name.trimmingCharacters(in: .whitespaces)
        guard !draft.name.isEmpty else {
            problem = "Give this profile a name."
            return
        }
        do {
            try await odo.save(draft, id: profile?.id)
            dismiss()
        } catch {
            problem = error.localizedDescription
        }
    }

    private func delete() async {
        guard let profile else { return }
        do {
            try await odo.deleteProfile(profile.id)
            dismiss()
        } catch {
            problem = error.localizedDescription
        }
    }
}
