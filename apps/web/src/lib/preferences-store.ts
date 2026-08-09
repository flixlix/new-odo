import type { Preferences } from "@odo-bike/domain";
import { defaultPreferences } from "@odo-bike/domain";
import type { SyncedPreferences } from "@odo-bike/api";
import type { SupabaseClient } from "@supabase/supabase-js";

export type PreferencesStore = {
  ensureRider?(): Promise<void>;
  getPreferences(): Promise<SyncedPreferences>;
  upsertPreferences(preferences: Preferences): Promise<SyncedPreferences>;
};

type PreferencesRow = {
  rider_id: string;
  default_mood: Preferences["defaultMood"];
  distance_mode: Preferences["distanceMode"];
  bike_style: Preferences["bikeStyle"];
  updated_at: string;
};

function mapRow(row: PreferencesRow): SyncedPreferences {
  return {
    riderId: row.rider_id,
    defaultMood: row.default_mood,
    distanceMode: row.distance_mode,
    bikeStyle: row.bike_style,
    updatedAt: row.updated_at,
  };
}

export function createMemoryPreferencesStore(
  riderId = "local-rider",
  initial: Preferences = defaultPreferences,
): PreferencesStore {
  let current: SyncedPreferences = {
    riderId,
    ...initial,
    updatedAt: new Date(0).toISOString(),
  };

  return {
    async getPreferences() {
      return { ...current };
    },
    async upsertPreferences(preferences) {
      current = {
        riderId,
        ...preferences,
        updatedAt: new Date().toISOString(),
      };
      return { ...current };
    },
  };
}

export function createSupabasePreferencesStore(
  client: SupabaseClient,
  riderId: string,
): PreferencesStore {
  async function upsertPreferences(
    preferences: Preferences,
  ): Promise<SyncedPreferences> {
    const updatedAt = new Date().toISOString();
    const { data, error } = await client
      .from("preferences")
      .upsert(
        {
          rider_id: riderId,
          default_mood: preferences.defaultMood,
          distance_mode: preferences.distanceMode,
          bike_style: preferences.bikeStyle,
          updated_at: updatedAt,
        },
        { onConflict: "rider_id" },
      )
      .select("rider_id, default_mood, distance_mode, bike_style, updated_at")
      .single();
    if (error) {
      throw error;
    }
    return mapRow(data as PreferencesRow);
  }

  return {
    async ensureRider() {
      const { error: riderError } = await client
        .from("riders")
        .upsert({ id: riderId }, { onConflict: "id", ignoreDuplicates: true });
      if (riderError) {
        throw riderError;
      }
    },
    async getPreferences() {
      const { data, error } = await client
        .from("preferences")
        .select("rider_id, default_mood, distance_mode, bike_style, updated_at")
        .eq("rider_id", riderId)
        .maybeSingle();
      if (error) {
        throw error;
      }
      if (!data) {
        return upsertPreferences(defaultPreferences);
      }
      return mapRow(data as PreferencesRow);
    },
    upsertPreferences,
  };
}
