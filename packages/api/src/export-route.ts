import type { ExportKind, RouteId, ConnectionStatus } from "@odo-bike/domain";
import { publishGarminCourse } from "./export-sheet.js";
import { toGpx } from "./gpx.js";
import type { CreateRouteInput, RiderSyncStore, SyncedRoute } from "./sync.js";

export type ExportGpxFromPreviewInput = {
  source: "preview";
  create: CreateRouteInput;
  elevation?: number[];
  exportedAt?: string;
};

export type ExportGpxFromLibraryInput = {
  source: "library";
  routeId: RouteId;
  elevation?: number[];
  exportedAt?: string;
};

export type ExportGpxInput =
  | ExportGpxFromPreviewInput
  | ExportGpxFromLibraryInput;

export type ExportGpxResult = {
  route: SyncedRoute;
  gpx: string;
};

export type ExportKindResult = ExportGpxResult & {
  kind: ExportKind;
  garmin?: Awaited<ReturnType<typeof publishGarminCourse>>;
};

async function persistAndBuildGpx(
  store: RiderSyncStore,
  input: ExportGpxInput,
): Promise<{ route: SyncedRoute; gpx: string }> {
  let route: SyncedRoute;
  let geometry;
  let name: string;
  let start;

  if (input.source === "preview") {
    route = await store.createRoute(input.create);
    geometry = input.create.geometry;
    name = route.name;
    start = route.start;
  } else {
    const listed = await store.listRoutes();
    const existing = listed.find((item) => item.id === input.routeId);
    if (!existing) {
      throw new Error("Route not found");
    }
    route = existing;
    geometry = await store.getRouteGeometry(input.routeId);
    name = existing.name;
    start = existing.start;
  }

  const gpx = toGpx({
    name,
    start,
    geometry,
    elevation: input.elevation,
  });

  return { route, gpx };
}

export async function exportRouteAsGpx(
  store: RiderSyncStore,
  input: ExportGpxInput,
): Promise<ExportGpxResult> {
  const result = await exportRouteWithKind(store, input, "gpx");
  return { route: result.route, gpx: result.gpx };
}

export async function exportRouteWithKind(
  store: RiderSyncStore,
  input: ExportGpxInput,
  kind: ExportKind,
  options: {
    garminConnectionStatus?: ConnectionStatus | null;
  } = {},
): Promise<ExportKindResult> {
  const exportedAt = input.exportedAt ?? new Date().toISOString();
  const persisted = await persistAndBuildGpx(store, input);

  if (kind === "garmin_course") {
    const garmin = await publishGarminCourse({
      connectionStatus: options.garminConnectionStatus ?? null,
      routeName: persisted.route.name,
    });
    if (!garmin.ok) {
      return {
        route: persisted.route,
        gpx: persisted.gpx,
        kind,
        garmin,
      };
    }
  }

  const updated = await store.updateRoute(persisted.route.id, {
    lastExportedAt: exportedAt,
    lastExportKind: kind,
  });

  return {
    route: updated,
    gpx: persisted.gpx,
    kind,
  };
}
