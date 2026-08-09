import Foundation

protocol AuthSessioning: AnyObject {
    var session: AccountSession? { get }
    func refresh() async
    func signInWithApple() async -> AuthResult
    func signInWithGoogle() async -> AuthResult
    func sendEmailOtp(email: String) async -> AuthResult
    func verifyEmailOtp(email: String, token: String) async -> AuthResult
    func signOut() async
    func accessToken() async -> String?
}

@MainActor
final class MemoryAuthSession: ObservableObject, AuthSessioning {
    @Published private(set) var session: AccountSession?
    private var token: String?
    private var pendingEmail: String?
    private let otpCode: String

    init(session: AccountSession? = nil, accessToken: String? = nil, otpCode: String = "123456") {
        self.session = session
        self.token = accessToken
        self.otpCode = otpCode
        if let accessToken {
            KeychainStore.write(account: "accessToken", value: accessToken)
        }
    }

    func refresh() async {
        if let stored = KeychainStore.read(account: "accessToken"), session == nil {
            token = stored
        }
    }

    func signInWithApple() async -> AuthResult {
        publish(AccountSession(accountId: "apple-account", email: "apple@odo.bike"), token: "apple-token")
        return AuthResult(error: nil)
    }

    func signInWithGoogle() async -> AuthResult {
        publish(AccountSession(accountId: "google-account", email: "google@odo.bike"), token: "google-token")
        return AuthResult(error: nil)
    }

    func sendEmailOtp(email: String) async -> AuthResult {
        let trimmed = email.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.contains("@") else {
            return AuthResult(error: "Enter a valid email.")
        }
        pendingEmail = trimmed
        return AuthResult(error: nil)
    }

    func verifyEmailOtp(email: String, token: String) async -> AuthResult {
        guard let pendingEmail, pendingEmail == email.trimmingCharacters(in: .whitespacesAndNewlines) else {
            return AuthResult(error: "Request a code before verifying.")
        }
        guard token.trimmingCharacters(in: .whitespacesAndNewlines) == otpCode else {
            return AuthResult(error: "That code is incorrect.")
        }
        publish(AccountSession(accountId: "email-account", email: pendingEmail), token: "email-token")
        self.pendingEmail = nil
        return AuthResult(error: nil)
    }

    func signOut() async {
        token = nil
        KeychainStore.delete(account: "accessToken")
        session = nil
    }

    func accessToken() async -> String? {
        token ?? KeychainStore.read(account: "accessToken")
    }

    private func publish(_ session: AccountSession, token: String) {
        self.session = session
        self.token = token
        KeychainStore.write(account: "accessToken", value: token)
        KeychainStore.write(account: "accountId", value: session.accountId)
    }
}

@MainActor
final class SupabaseAuthSession: ObservableObject, AuthSessioning {
    @Published private(set) var session: AccountSession?

    private let supabaseURL: URL
    private let anonKey: String
    private var accessTokenValue: String?
    private var pendingEmail: String?

    init(supabaseURL: URL, anonKey: String) {
        self.supabaseURL = supabaseURL
        self.anonKey = anonKey
        self.accessTokenValue = KeychainStore.read(account: "accessToken")
        if let accountId = KeychainStore.read(account: "accountId") {
            session = AccountSession(accountId: accountId, email: KeychainStore.read(account: "email"))
        }
    }

    func refresh() async {
        accessTokenValue = KeychainStore.read(account: "accessToken")
        if let accountId = KeychainStore.read(account: "accountId") {
            session = AccountSession(accountId: accountId, email: KeychainStore.read(account: "email"))
        }
    }

    func signInWithApple() async -> AuthResult {
        await startOAuth(provider: "apple")
    }

    func signInWithGoogle() async -> AuthResult {
        await startOAuth(provider: "google")
    }

    func sendEmailOtp(email: String) async -> AuthResult {
        let trimmed = email.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.contains("@") else {
            return AuthResult(error: "Enter a valid email.")
        }
        var request = URLRequest(url: supabaseURL.appending(path: "auth/v1/otp"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.httpBody = try? JSONSerialization.data(withJSONObject: [
            "email": trimmed,
            "create_user": true,
        ])
        do {
            let (_, response) = try await URLSession.shared.data(for: request)
            guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
                return AuthResult(error: "Could not send email code.")
            }
            pendingEmail = trimmed
            return AuthResult(error: nil)
        } catch {
            return AuthResult(error: error.localizedDescription)
        }
    }

    func verifyEmailOtp(email: String, token: String) async -> AuthResult {
        var request = URLRequest(url: supabaseURL.appending(path: "auth/v1/verify"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(anonKey, forHTTPHeaderField: "apikey")
        request.httpBody = try? JSONSerialization.data(withJSONObject: [
            "email": email.trimmingCharacters(in: .whitespacesAndNewlines),
            "token": token.trimmingCharacters(in: .whitespacesAndNewlines),
            "type": "email",
        ])
        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode) else {
                return AuthResult(error: "That code is incorrect.")
            }
            return applySessionPayload(data)
        } catch {
            return AuthResult(error: error.localizedDescription)
        }
    }

    func signOut() async {
        accessTokenValue = nil
        session = nil
        KeychainStore.delete(account: "accessToken")
        KeychainStore.delete(account: "accountId")
        KeychainStore.delete(account: "email")
    }

    func accessToken() async -> String? {
        accessTokenValue ?? KeychainStore.read(account: "accessToken")
    }

    private func startOAuth(provider: String) async -> AuthResult {
        AuthResult(
            error: "Complete \(provider) sign-in in the system browser, then return to odo. Configure SUPABASE URL/key and Auth redirect for production dogfood."
        )
    }

    private func applySessionPayload(_ data: Data) -> AuthResult {
        guard
            let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
            let accessToken = json["access_token"] as? String,
            let user = json["user"] as? [String: Any],
            let accountId = user["id"] as? String
        else {
            return AuthResult(error: "Unexpected auth response.")
        }
        let email = user["email"] as? String
        accessTokenValue = accessToken
        session = AccountSession(accountId: accountId, email: email)
        KeychainStore.write(account: "accessToken", value: accessToken)
        KeychainStore.write(account: "accountId", value: accountId)
        if let email {
            KeychainStore.write(account: "email", value: email)
        }
        pendingEmail = nil
        return AuthResult(error: nil)
    }
}
