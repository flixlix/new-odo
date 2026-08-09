import Foundation

enum AppConfig {
    static var generateBaseURL: URL {
        if let raw = Bundle.main.object(forInfoDictionaryKey: "ODOGenerateBaseURL") as? String,
           let url = URL(string: raw) {
            return url
        }
        return URL(string: "http://127.0.0.1:8787")!
    }

    static var supabaseURL: URL? {
        guard let raw = Bundle.main.object(forInfoDictionaryKey: "ODOSupabaseURL") as? String,
              let url = URL(string: raw), !raw.isEmpty else {
            return nil
        }
        return url
    }

    static var supabaseAnonKey: String? {
        guard let key = Bundle.main.object(forInfoDictionaryKey: "ODOSupabaseAnonKey") as? String,
              !key.isEmpty else {
            return nil
        }
        return key
    }

    static var authConfigured: Bool {
        supabaseURL != nil && supabaseAnonKey != nil
    }

    static let dogfoodStart = Start(latitude: 38.72, longitude: -9.24)
}
