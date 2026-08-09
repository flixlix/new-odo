import Foundation

protocol OdoAccountAuth {
    func signInWithApple() async throws -> OdoAccountSession
    func signInWithGoogle() async throws -> OdoAccountSession
    func sendEmailOTP(email: String) async throws
    func verifyEmailOTP(email: String, code: String) async throws -> OdoAccountSession
    func signOut() async
}

enum OdoAccountAuthError: Error, LocalizedError {
    case notConfigured
    case cancelled
    case invalidCode
    case transport(String)

    var errorDescription: String? {
        switch self {
        case .notConfigured: return "Account auth is not configured on this build."
        case .cancelled: return "Sign in cancelled."
        case .invalidCode: return "That code did not match."
        case .transport(let message): return message
        }
    }
}

final class DogfoodAccountAuth: OdoAccountAuth {
    private var pendingEmail: String?

    func signInWithApple() async throws -> OdoAccountSession {
        OdoAccountSession(
            accountId: "apple-\(UUID().uuidString)",
            email: nil,
            accessToken: "dev-local"
        )
    }

    func signInWithGoogle() async throws -> OdoAccountSession {
        OdoAccountSession(
            accountId: "google-\(UUID().uuidString)",
            email: nil,
            accessToken: "dev-local"
        )
    }

    func sendEmailOTP(email: String) async throws {
        pendingEmail = email
    }

    func verifyEmailOTP(email: String, code: String) async throws -> OdoAccountSession {
        guard code.count == 6 else { throw OdoAccountAuthError.invalidCode }
        return OdoAccountSession(
            accountId: "email-\(email.lowercased())",
            email: email,
            accessToken: "dev-local"
        )
    }

    func signOut() async {}
}
