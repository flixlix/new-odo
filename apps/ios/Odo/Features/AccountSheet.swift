import SwiftUI

struct AccountSheet: View {
    @ObservedObject var auth: AuthModel
    var onDismiss: () -> Void

    @State private var email = ""
    @State private var otp = ""
    @State private var message: String?
    @State private var otpSent = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text("Create an Account to sync Preferences and saved Routes. Try-before generate and local saves stay on this device until then.")
                        .font(.footnote)
                        .foregroundStyle(Color.Odo.muted)
                }

                Section("Providers") {
                    Button("Sign in with Apple") {
                        Task {
                            let result = await auth.signInWithApple()
                            handle(result)
                        }
                    }
                    Button("Continue with Google") {
                        Task {
                            let result = await auth.signInWithGoogle()
                            handle(result)
                        }
                    }
                }

                Section("Email OTP") {
                    TextField("Email", text: $email)
                        .textInputAutocapitalization(.never)
                        .keyboardType(.emailAddress)
                    if otpSent {
                        TextField("Code", text: $otp)
                            .keyboardType(.numberPad)
                        Button("Verify code") {
                            Task {
                                let result = await auth.verifyEmailOtp(email: email, token: otp)
                                handle(result)
                            }
                        }
                    } else {
                        Button("Send code") {
                            Task {
                                let result = await auth.sendEmailOtp(email: email)
                                if result.error == nil {
                                    otpSent = true
                                    message = "Check your email for a one-time code."
                                } else {
                                    message = result.error
                                }
                            }
                        }
                    }
                }

                if let message {
                    Section {
                        Text(message).foregroundStyle(Color.Odo.muted)
                    }
                }
            }
            .navigationTitle("Account")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close", action: onDismiss)
                }
            }
        }
    }

    private func handle(_ result: AuthResult) {
        if let error = result.error {
            message = error
            return
        }
        onDismiss()
    }
}
