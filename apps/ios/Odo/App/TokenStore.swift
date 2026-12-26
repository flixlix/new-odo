import Foundation
import Security
import Synchronization

/// Keeps the token in the keychain, on this device only, and at hand for requests.
nonisolated final class TokenStore: Sendable {
    private let cached: Mutex<String?>

    init() {
        cached = Mutex(Self.read())
    }

    var token: String? {
        get { cached.withLock { $0 } }
        set {
            cached.withLock { $0 = newValue }
            Self.write(newValue)
        }
    }

    private static var item: [CFString: Any] {
        [
            kSecClass: kSecClassGenericPassword,
            kSecAttrService: "com.flixlix.odo",
            kSecAttrAccount: "session",
        ]
    }

    private static func read() -> String? {
        var query = item
        query[kSecReturnData] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess, let data = result as? Data else {
            return nil
        }
        return String(data: data, encoding: .utf8)
    }

    private static func write(_ token: String?) {
        SecItemDelete(item as CFDictionary)
        guard let token else { return }
        var query = item
        query[kSecValueData] = Data(token.utf8)
        // Navigation goes on with the screen locked, so the token has to stay readable.
        query[kSecAttrAccessible] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(query as CFDictionary, nil)
    }
}
