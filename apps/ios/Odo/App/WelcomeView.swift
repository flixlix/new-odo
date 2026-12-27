import OdoKit
import SwiftUI

struct WelcomeView: View {
    private enum Mode: String {
        case create = "Create account"
        case signIn = "Sign in"
    }

    private enum Field { case name, email, password }

    @Environment(OdoModel.self) private var odo
    @State private var mode = Mode.create
    @State private var name = ""
    @State private var email = ""
    @State private var password = ""
    @State private var problem: String?
    @FocusState private var focus: Field?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("odo")
                    .font(.odo(30, bold: true))
                    .foregroundStyle(.white)
                    .frame(width: 68, height: 68)
                    .background(Palette.primary, in: .rect(cornerRadius: 18))
                    .accessibilityHidden(true)
                Text("Rides that fit you and the moment.").font(.odo(36, bold: true, style: .largeTitle)).tracking(-0.8)
                Text("odo plans loops from your door, with the climbs, surfaces, weather and wind you will meet.")
                    .foregroundStyle(Palette.textMuted)
                fields.padding(.top, 4)
                Problem(message: problem)
                WideButton(mode.rawValue, action: enter)
                TextButton(
                    title: mode == .create ? "I already have an account" : "I am new here", color: Palette.primary
                ) { mode = mode == .create ? .signIn : .create }
            }
            .padding(24)
            .padding(.top, 40)
        }
        .scrollBounceBehavior(.basedOnSize)
        // Keeps the clock readable when the keyboard pushes the page up.
        .overlay(alignment: .top) { Palette.background.frame(height: 0).ignoresSafeArea(edges: .top) }
        .scrollDismissesKeyboard(.interactively)
        .onChange(of: mode) { problem = nil }
    }

    @ViewBuilder private var fields: some View {
        if mode == .create {
            field("Name") {
                TextField("Name", text: $name)
                    .textContentType(.name)
                    .focused($focus, equals: .name)
                    .submitLabel(.next)
                    .onSubmit { focus = .email }
            }
        }
        field("Email") {
            TextField("Email", text: $email)
                .textContentType(.username)
                .keyboardType(.emailAddress)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .focused($focus, equals: .email)
                .submitLabel(.next)
                .onSubmit { focus = .password }
        }
        field("Password") {
            SecureField(mode == .create ? "At least 8 characters" : "Password", text: $password)
                .textContentType(mode == .create ? .newPassword : .password)
                .focused($focus, equals: .password)
                .submitLabel(.go)
                .onSubmit { Task { await enter() } }
                .accessibilityLabel("Password")
        }
    }

    private func field(_ title: String, @ViewBuilder input: () -> some View) -> some View {
        VStack(spacing: 6) {
            FieldLabel(text: title)
            input().field()
        }
    }

    private func enter() async {
        problem = nil
        let address = email.trimmingCharacters(in: .whitespaces)
        do {
            switch mode {
            case .create:
                let name = name.trimmingCharacters(in: .whitespaces)
                guard !name.isEmpty else {
                    problem = "What should odo call you?"
                    return
                }
                try await odo.signUp(name: name, email: address, password: password)
            case .signIn:
                try await odo.signIn(email: address, password: password)
            }
        } catch {
            problem = error.localizedDescription
        }
    }
}
