import type {
  Connection,
  ConnectionProvider,
  Preferences,
  RouteId,
} from "@odo-bike/domain";
import { defaultPreferences } from "@odo-bike/domain";
import type { GeoJsonLineString } from "../geometry.js";
import type {
  CreateRouteInput,
  RiderSyncStore,
  SyncedPreferences,
  SyncedRoute,
  UpdateRouteInput,
  UpsertConnectionInput,
} from "../sync.js";

export type MemoryRiderSyncStoreOptions = {
  riderId: string;
  accountId?: string;
};

function newId() {
  return crypto.randomUUID();
}

export function createMemoryRiderSyncStore(
  options: MemoryRiderSyncStoreOptions,
): RiderSyncStore {
  const riderId = options.riderId;
  const accountId = options.accountId ?? options.riderId;
  let ensured = false;
  let preferences: SyncedPreferences | null = null;
  let clock = 0;
  const routes = new Map<RouteId, SyncedRoute>();
  const geometries = new Map<RouteId, GeoJsonLineString>();
  const connections = new Map<ConnectionProvider, Connection>();

  function requireEnsured() {
    if (!ensured || !preferences) {
      throw new Error("Rider not ensured");
    }
  }

  function nextStamp() {
    clock += 1;
    return new Date(Date.UTC(2026, 7, 9, 12, 0, 0, clock)).toISOString();
  }

  return {
    async ensureRider() {
      ensured = true;
      if (!preferences) {
        preferences = {
          riderId,
          ...defaultPreferences,
          updatedAt: nextStamp(),
        };
      }
      return { riderId, accountId };
    },

    async getPreferences() {
      requireEnsured();
      return preferences!;
    },

    async upsertPreferences(next: Preferences) {
      requireEnsured();
      preferences = {
        riderId,
        ...next,
        updatedAt: nextStamp(),
      };
      return preferences;
    },

    async listRoutes() {
      requireEnsured();
      return [...routes.values()].sort((a, b) =>
        a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0,
      );
    },

    async createRoute(input: CreateRouteInput) {
      requireEnsured();
      const id = newId();
      const stamp = nextStamp();
      const route: SyncedRoute = {
        id,
        riderId,
        name: input.name,
        favorite: input.favorite ?? false,
        creationKind: input.creationKind,
        start: input.start,
        mood: input.mood,
        geometryPath: `${riderId}/${id}.json`,
        lastExportedAt: input.lastExportedAt ?? null,
        lastExportKind: input.lastExportKind ?? null,
        createdAt: stamp,
        updatedAt: stamp,
      };
      routes.set(id, route);
      geometries.set(id, input.geometry);
      return route;
    },

    async updateRoute(routeId: RouteId, input: UpdateRouteInput) {
      requireEnsured();
      const existing = routes.get(routeId);
      if (!existing) {
        throw new Error("Route not found");
      }
      const updated: SyncedRoute = {
        ...existing,
        name: input.name ?? existing.name,
        favorite: input.favorite ?? existing.favorite,
        lastExportedAt: Object.hasOwn(input, "lastExportedAt")
          ? (input.lastExportedAt ?? null)
          : existing.lastExportedAt,
        lastExportKind: Object.hasOwn(input, "lastExportKind")
          ? (input.lastExportKind ?? null)
          : existing.lastExportKind,
        updatedAt: nextStamp(),
      };
      routes.set(routeId, updated);
      return updated;
    },

    async deleteRoute(routeId: RouteId) {
      requireEnsured();
      if (!routes.has(routeId)) {
        throw new Error("Route not found");
      }
      routes.delete(routeId);
      geometries.delete(routeId);
    },

    async getRouteGeometry(routeId: RouteId) {
      requireEnsured();
      const geometry = geometries.get(routeId);
      if (!geometry) {
        throw new Error("Route geometry not found");
      }
      return geometry;
    },

    async listConnections() {
      requireEnsured();
      return [...connections.values()].sort((a, b) =>
        a.provider.localeCompare(b.provider),
      );
    },

    async upsertConnection(input: UpsertConnectionInput) {
      requireEnsured();
      const existing = connections.get(input.provider);
      const connection: Connection = {
        id: existing?.id ?? newId(),
        riderId,
        provider: input.provider,
        status: input.status,
        updatedAt: nextStamp(),
      };
      connections.set(input.provider, connection);
      return connection;
    },

    async deleteConnection(provider: ConnectionProvider) {
      requireEnsured();
      if (!connections.has(provider)) {
        throw new Error("Connection not found");
      }
      connections.delete(provider);
    },
  };
}
