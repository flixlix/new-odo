import type {
  Connection,
  ConnectionProvider,
  Preferences,
  RouteId,
} from "@odo-bike/domain";
import { defaultPreferences } from "@odo-bike/domain";
import type {
  CreateRouteInput,
  GeoJsonLineString,
  RiderSyncStore,
  SyncedPreferences,
  SyncedRoute,
  UpdateRouteInput,
  UpsertConnectionInput,
} from "@odo-bike/api";
import type { SupabaseClient } from "@supabase/supabase-js";

type PreferencesRow = {
  rider_id: string;
  default_mood: Preferences["defaultMood"];
  distance_mode: Preferences["distanceMode"];
  bike_style: Preferences["bikeStyle"];
  updated_at: string;
};

type RouteRow = {
  id: string;
  rider_id: string;
  name: string;
  favorite: boolean;
  creation_kind: SyncedRoute["creationKind"];
  start_latitude: number;
  start_longitude: number;
  mood: SyncedRoute["mood"];
  geometry_path: string;
  last_exported_at: string | null;
  last_export_kind: SyncedRoute["lastExportKind"];
  created_at: string;
  updated_at: string;
};

type ConnectionRow = {
  id: string;
  rider_id: string;
  provider: Connection["provider"];
  status: Connection["status"];
  updated_at: string;
};

function mapPreferences(row: PreferencesRow): SyncedPreferences {
  return {
    riderId: row.rider_id,
    defaultMood: row.default_mood,
    distanceMode: row.distance_mode,
    bikeStyle: row.bike_style,
    updatedAt: row.updated_at,
  };
}

function mapRoute(row: RouteRow): SyncedRoute {
  return {
    id: row.id,
    riderId: row.rider_id,
    name: row.name,
    favorite: row.favorite,
    creationKind: row.creation_kind,
    start: {
      latitude: row.start_latitude,
      longitude: row.start_longitude,
    },
    mood: row.mood,
    geometryPath: row.geometry_path,
    lastExportedAt: row.last_exported_at,
    lastExportKind: row.last_export_kind,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapConnection(row: ConnectionRow): Connection {
  return {
    id: row.id,
    riderId: row.rider_id,
    provider: row.provider,
    status: row.status,
    updatedAt: row.updated_at,
  };
}

async function requireAccountId(client: SupabaseClient): Promise<string> {
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) {
    throw new Error(error?.message ?? "Account required");
  }
  return data.user.id;
}

export function createSupabaseRiderSyncStore(
  client: SupabaseClient,
): RiderSyncStore {
  return {
    async ensureRider() {
      const accountId = await requireAccountId(client);
      const { error: riderError } = await client
        .from("riders")
        .upsert({ id: accountId }, { onConflict: "id", ignoreDuplicates: true });
      if (riderError) {
        throw riderError;
      }
      const { error: preferencesError } = await client.from("preferences").upsert(
        {
          rider_id: accountId,
          default_mood: defaultPreferences.defaultMood,
          distance_mode: defaultPreferences.distanceMode,
          bike_style: defaultPreferences.bikeStyle,
        },
        { onConflict: "rider_id", ignoreDuplicates: true },
      );
      if (preferencesError) {
        throw preferencesError;
      }
      return { riderId: accountId, accountId };
    },

    async getPreferences() {
      const { data, error } = await client
        .from("preferences")
        .select(
          "rider_id, default_mood, distance_mode, bike_style, updated_at",
        )
        .single();
      if (error || !data) {
        throw error ?? new Error("Preferences not found");
      }
      return mapPreferences(data as PreferencesRow);
    },

    async upsertPreferences(preferences: Preferences) {
      const accountId = await requireAccountId(client);
      const { data, error } = await client
        .from("preferences")
        .upsert(
          {
            rider_id: accountId,
            default_mood: preferences.defaultMood,
            distance_mode: preferences.distanceMode,
            bike_style: preferences.bikeStyle,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "rider_id" },
        )
        .select(
          "rider_id, default_mood, distance_mode, bike_style, updated_at",
        )
        .single();
      if (error || !data) {
        throw error ?? new Error("Preferences upsert failed");
      }
      return mapPreferences(data as PreferencesRow);
    },

    async listRoutes() {
      const { data, error } = await client
        .from("routes")
        .select("*")
        .order("updated_at", { ascending: false });
      if (error) {
        throw error;
      }
      return ((data ?? []) as RouteRow[]).map(mapRoute);
    },

    async createRoute(input: CreateRouteInput) {
      const accountId = await requireAccountId(client);
      const routeId = crypto.randomUUID();
      const geometryPath = `${accountId}/${routeId}.json`;
      const { error: storageError } = await client.storage
        .from("route-geometry")
        .upload(
          geometryPath,
          new Blob([JSON.stringify(input.geometry)], {
            type: "application/json",
          }),
          {
            contentType: "application/json",
            upsert: false,
          },
        );
      if (storageError) {
        throw storageError;
      }

      const { data, error } = await client
        .from("routes")
        .insert({
          id: routeId,
          rider_id: accountId,
          name: input.name,
          favorite: input.favorite ?? false,
          creation_kind: input.creationKind,
          start_latitude: input.start.latitude,
          start_longitude: input.start.longitude,
          mood: input.mood,
          geometry_path: geometryPath,
          last_exported_at: input.lastExportedAt ?? null,
          last_export_kind: input.lastExportKind ?? null,
        })
        .select("*")
        .single();
      if (error || !data) {
        await client.storage.from("route-geometry").remove([geometryPath]);
        throw error ?? new Error("Route create failed");
      }
      return mapRoute(data as RouteRow);
    },

    async updateRoute(routeId: RouteId, input: UpdateRouteInput) {
      const patch: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (input.name !== undefined) {
        patch.name = input.name;
      }
      if (input.favorite !== undefined) {
        patch.favorite = input.favorite;
      }
      if (Object.hasOwn(input, "lastExportedAt")) {
        patch.last_exported_at = input.lastExportedAt ?? null;
      }
      if (Object.hasOwn(input, "lastExportKind")) {
        patch.last_export_kind = input.lastExportKind ?? null;
      }

      const { data, error } = await client
        .from("routes")
        .update(patch)
        .eq("id", routeId)
        .select("*")
        .single();
      if (error || !data) {
        throw error ?? new Error("Route not found");
      }
      return mapRoute(data as RouteRow);
    },

    async deleteRoute(routeId: RouteId) {
      const { data, error } = await client
        .from("routes")
        .delete()
        .eq("id", routeId)
        .select("geometry_path")
        .single();
      if (error || !data) {
        throw error ?? new Error("Route not found");
      }
      await client.storage
        .from("route-geometry")
        .remove([(data as { geometry_path: string }).geometry_path]);
    },

    async getRouteGeometry(routeId: RouteId) {
      const { data: route, error: routeError } = await client
        .from("routes")
        .select("geometry_path")
        .eq("id", routeId)
        .single();
      if (routeError || !route) {
        throw routeError ?? new Error("Route geometry not found");
      }
      const { data, error } = await client.storage
        .from("route-geometry")
        .download((route as { geometry_path: string }).geometry_path);
      if (error || !data) {
        throw error ?? new Error("Route geometry not found");
      }
      return JSON.parse(await data.text()) as GeoJsonLineString;
    },

    async listConnections() {
      const { data, error } = await client
        .from("connections")
        .select("id, rider_id, provider, status, updated_at")
        .order("provider");
      if (error) {
        throw error;
      }
      return ((data ?? []) as ConnectionRow[]).map(mapConnection);
    },

    async upsertConnection(input: UpsertConnectionInput) {
      const accountId = await requireAccountId(client);
      const { data, error } = await client
        .from("connections")
        .upsert(
          {
            rider_id: accountId,
            provider: input.provider,
            status: input.status,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "rider_id,provider" },
        )
        .select("id, rider_id, provider, status, updated_at")
        .single();
      if (error || !data) {
        throw error ?? new Error("Connection upsert failed");
      }
      return mapConnection(data as ConnectionRow);
    },

    async deleteConnection(provider: ConnectionProvider) {
      const { data, error } = await client
        .from("connections")
        .delete()
        .eq("provider", provider)
        .select("id");
      if (error) {
        throw error;
      }
      if (!data?.length) {
        throw new Error("Connection not found");
      }
    },
  };
}
