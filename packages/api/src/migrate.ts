import type { Preferences } from "@odo-bike/domain";
import type {
  CreateRouteInput,
  RiderSyncStore,
  SyncedPreferences,
  SyncedRoute,
} from "./sync.js";

export type MigrateLocalStateRequest = {
  preferences: Preferences;
  routes: CreateRouteInput[];
};

export type MigrateLocalStateResult = {
  preferences: SyncedPreferences;
  routes: SyncedRoute[];
};

export async function migrateLocalState(
  store: RiderSyncStore,
  request: MigrateLocalStateRequest,
): Promise<MigrateLocalStateResult> {
  await store.ensureRider();
  const preferences = await store.upsertPreferences(request.preferences);
  const routes: SyncedRoute[] = [];
  for (const route of request.routes) {
    routes.push(await store.createRoute(route));
  }
  return { preferences, routes };
}
