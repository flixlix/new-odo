import Foundation

enum MigrateOnSignup {
    static func migrateIfNeeded(
        store: LocalRiderStore,
        session: AccountSession,
        sync: CloudRouteSyncing
    ) async throws {
        if store.hasMigrated {
            do {
                let remote = try await sync.pullLibrary()
                store.replaceWithSynced(preferences: remote.preferences, routes: remote.routes)
            } catch {
                return
            }
            return
        }

        let snapshot = store.snapshotForMigration()
        let migrated = try await sync.migrate(
            preferences: snapshot.preferences,
            routes: snapshot.routes
        )
        store.replaceWithSynced(preferences: migrated.preferences, routes: migrated.routes)
        store.markMigrated(accountId: session.accountId)
    }
}

protocol CloudRouteSyncing {
    func migrate(preferences: Preferences, routes: [LocalRoute]) async throws -> (
        preferences: Preferences,
        routes: [LocalRoute]
    )
    func pullLibrary() async throws -> (preferences: Preferences, routes: [LocalRoute])
}

struct MemoryCloudSync: CloudRouteSyncing {
    func migrate(preferences: Preferences, routes: [LocalRoute]) async throws -> (
        preferences: Preferences,
        routes: [LocalRoute]
    ) {
        (preferences, routes)
    }

    func pullLibrary() async throws -> (preferences: Preferences, routes: [LocalRoute]) {
        throw NSError(
            domain: "odo.sync",
            code: 1,
            userInfo: [
                NSLocalizedDescriptionKey:
                    "Cloud sync is not configured. Local library stays on device.",
            ]
        )
    }
}
