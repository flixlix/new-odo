import type {
  ExportKind,
  Mood,
  Preferences,
  RouteCreationKind,
  Start,
} from "@odo-bike/domain";
import type { GeoJsonLineString } from "./geometry.js";
import type {
  CreateRouteInput,
  RiderSyncStore,
  SyncedPreferences,
  SyncedRoute,
} from "./sync.js";

export type LocalSavedRoute = {
  name: string;
  favorite: boolean;
  creationKind: RouteCreationKind;
  start: Start;
  mood: Mood;
  lastExportedAt: string | null;
  lastExportKind: ExportKind | null;
  geometry: GeoJsonLineString;
};

export type MigrateLocalStateInput = {
  preferences: Preferences;
  routes: LocalSavedRoute[];
};

export type MigrateLocalStatePlan = {
  preferences: Preferences;
  creates: CreateRouteInput[];
};

export function planMigrateLocalState(
  input: MigrateLocalStateInput,
): MigrateLocalStatePlan {
  return {
    preferences: input.preferences,
    creates: input.routes.map((route) => ({
      name: route.name,
      favorite: route.favorite,
      creationKind: route.creationKind,
      start: route.start,
      mood: route.mood,
      lastExportedAt: route.lastExportedAt,
      lastExportKind: route.lastExportKind,
      geometry: route.geometry,
    })),
  };
}

export async function migrateLocalState(
  store: RiderSyncStore,
  input: MigrateLocalStateInput,
): Promise<{ preferences: SyncedPreferences; routes: SyncedRoute[] }> {
  await store.ensureRider();
  const plan = planMigrateLocalState(input);
  const preferences = await store.upsertPreferences(plan.preferences);
  const routes: SyncedRoute[] = [];
  for (const create of plan.creates) {
    routes.push(await store.createRoute(create));
  }
  return { preferences, routes };
}
