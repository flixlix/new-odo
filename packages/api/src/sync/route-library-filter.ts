import type { Mood } from "@odo-bike/domain";
import type { SyncedRoute } from "../sync.js";

export type RouteLibraryFilter = {
  favoritesOnly?: boolean;
  mood?: Mood | null;
  updatedWithinDays?: number | null;
};

export function filterSyncedRoutes(
  routes: SyncedRoute[],
  filter: RouteLibraryFilter = {},
  now = new Date(),
): SyncedRoute[] {
  const cutoff =
    filter.updatedWithinDays && filter.updatedWithinDays > 0
      ? new Date(
          now.getTime() - filter.updatedWithinDays * 24 * 60 * 60 * 1000,
        ).toISOString()
      : null;

  return routes.filter((route) => {
    if (filter.favoritesOnly && !route.favorite) {
      return false;
    }
    if (filter.mood && route.mood !== filter.mood) {
      return false;
    }
    if (cutoff && route.updatedAt < cutoff) {
      return false;
    }
    return true;
  });
}
