import Foundation
import SwiftUI

@MainActor
final class AuthModel: ObservableObject {
    @Published private(set) var session: AccountSession?
    @Published private(set) var configured: Bool

    private let memory: MemoryAuthSession?
    private let supabase: SupabaseAuthSession?

    init() {
        if let url = AppConfig.supabaseURL, let key = AppConfig.supabaseAnonKey {
            configured = true
            supabase = SupabaseAuthSession(supabaseURL: url, anonKey: key)
            memory = nil
            session = supabase?.session
        } else {
            configured = false
            memory = MemoryAuthSession()
            supabase = nil
            session = nil
        }
    }

    func refresh() async {
        if let supabase {
            await supabase.refresh()
            session = supabase.session
        } else if let memory {
            await memory.refresh()
            session = memory.session
        }
    }

    func signInWithApple() async -> AuthResult {
        let result: AuthResult
        if let supabase {
            result = await supabase.signInWithApple()
            session = supabase.session
        } else if let memory {
            result = await memory.signInWithApple()
            session = memory.session
        } else {
            result = AuthResult(error: "Auth unavailable")
        }
        return result
    }

    func signInWithGoogle() async -> AuthResult {
        let result: AuthResult
        if let supabase {
            result = await supabase.signInWithGoogle()
            session = supabase.session
        } else if let memory {
            result = await memory.signInWithGoogle()
            session = memory.session
        } else {
            result = AuthResult(error: "Auth unavailable")
        }
        return result
    }

    func sendEmailOtp(email: String) async -> AuthResult {
        if let supabase {
            return await supabase.sendEmailOtp(email: email)
        }
        if let memory {
            return await memory.sendEmailOtp(email: email)
        }
        return AuthResult(error: "Auth unavailable")
    }

    func verifyEmailOtp(email: String, token: String) async -> AuthResult {
        let result: AuthResult
        if let supabase {
            result = await supabase.verifyEmailOtp(email: email, token: token)
            session = supabase.session
        } else if let memory {
            result = await memory.verifyEmailOtp(email: email, token: token)
            session = memory.session
        } else {
            result = AuthResult(error: "Auth unavailable")
        }
        return result
    }

    func signOut() async {
        if let supabase {
            await supabase.signOut()
            session = supabase.session
        } else if let memory {
            await memory.signOut()
            session = memory.session
        }
    }

    func accessToken() async -> String? {
        if let supabase {
            return await supabase.accessToken()
        }
        if let memory {
            return await memory.accessToken()
        }
        return nil
    }
}
