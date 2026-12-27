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
    /// A small phone, where the way in would otherwise end below the screen.
    @State private var small = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: small ? 11 : 16) {
                Text("odo")
                    .font(.odo(small ? 23 : 30, bold: true))
                    .foregroundStyle(.white)
                    .frame(width: small ? 50 : 68, height: small ? 50 : 68)
                    .background(Palette.primary, in: .rect(cornerRadius: small ? 14 : 18))
                    .accessibilityHidden(true)
                Text("Rides that fit you and the moment.").font(.odo(small ? 29 : 36, bold: true, style: .largeTitle)).tracking(-0.8)
                Text("odo plans loops from your door, with the climbs, surfaces, weather and wind you will meet.")
                    .foregroundStyle(Palette.textMuted)
                fields.padding(.top, 4)
                Problem(message: problem)
                WideButton(mode.rawValue, action: enter)
                TextButton(
                    title: mode == .create ? "I already have an account" : "I am new here", color: Palette.primary
                ) { mode = mode == .create ? .signIn : .create }
            }
            .padding(.horizontal, 24)
            .padding(.top, small ? 12 : 64)
            .padding(.bottom, small ? 8 : 24)
        }
        // The whole screen, because the keyboard takes some of the page.
        .background {
            Color.clear
                .ignoresSafeArea()
                .onGeometryChange(for: Bool.self) { $0.size.height < 700 } action: { small = $0 }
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
        VStack(spacing: small ? 4 : 6) {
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
