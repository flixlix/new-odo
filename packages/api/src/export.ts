import type {
  ExportKind,
  Mood,
  Route,
  RouteCreationKind,
  RouteId,
  Start,
} from "@odo-bike/domain";
import { toGpx } from "./gpx.js";
import type { GeoJsonLineString } from "./geometry.js";
import type {
  CreateRouteInput,
  RiderSyncStore,
  SyncedRoute,
} from "./sync.js";

export type ExportSource =
  | {
      kind: "existing";
      routeId: RouteId;
      at?: string;
    }
  | {
      kind: "preview";
      name: string;
      creationKind: RouteCreationKind;
      start: Start;
      mood: Mood;
      geometry: GeoJsonLineString;
      elevation?: number[];
      at?: string;
    };

export type PersistFirstPlan =
  | { action: "use-existing"; routeId: RouteId }
  | { action: "create"; input: CreateRouteInput };

export function planExportPersistFirst(source: ExportSource): PersistFirstPlan {
  if (source.kind === "existing") {
    return { action: "use-existing", routeId: source.routeId };
  }

  return {
    action: "create",
    input: {
      name: source.name,
      creationKind: source.creationKind,
      start: source.start,
      mood: source.mood,
      geometry: source.geometry,
    },
  };
}

export function applyExportStatus<
  T extends Pick<Route, "lastExportedAt" | "lastExportKind" | "updatedAt">,
>(route: T, kind: ExportKind, at = new Date().toISOString()): T {
  return {
    ...route,
    lastExportKind: kind,
    lastExportedAt: at,
    updatedAt: at,
  };
}

export async function exportRouteGpxPersistFirst(
  store: RiderSyncStore,
  source: ExportSource,
): Promise<{ route: SyncedRoute; gpx: string }> {
  const plan = planExportPersistFirst(source);
  const at =
    source.at ?? new Date().toISOString();

  let route: SyncedRoute;
  let geometry: GeoJsonLineString;
  let elevation: number[] | undefined;
  let name: string;
  let start: Start;

  if (plan.action === "create") {
    route = await store.createRoute(plan.input);
    geometry = plan.input.geometry;
    elevation = source.kind === "preview" ? source.elevation : undefined;
    name = route.name;
    start = route.start;
  } else {
    const listed = await store.listRoutes();
    const existing = listed.find((item) => item.id === plan.routeId);
    if (!existing) {
      throw new Error(`Route ${plan.routeId} not found`);
    }
    route = existing;
    geometry = await store.getRouteGeometry(plan.routeId);
    elevation = undefined;
    name = existing.name;
    start = existing.start;
  }

  const gpx = toGpx({
    name,
    start,
    geometry,
    elevation,
  });

  const status = applyExportStatus(
    {
      lastExportedAt: route.lastExportedAt,
      lastExportKind: route.lastExportKind,
      updatedAt: route.updatedAt,
    },
    "gpx",
    at,
  );

  const updated = await store.updateRoute(route.id, {
    lastExportedAt: status.lastExportedAt,
    lastExportKind: status.lastExportKind,
  });

  return { route: updated, gpx };
}
