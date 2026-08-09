import type { Mood } from "@odo-bike/domain";
import type { SyncedRoute } from "../sync.js";

export type RouteLibraryFilter = {
  favoritesOnly?: boolean;
  mood?: Mood | null;
};

export function filterSyncedRoutes(
  routes: SyncedRoute[],
  filter: RouteLibraryFilter = {},
): SyncedRoute[] {
  return routes.filter((route) => {
    if (filter.favoritesOnly && !route.favorite) {
      return false;
    }
    if (filter.mood && route.mood !== filter.mood) {
      return false;
    }
    return true;
  });
}
