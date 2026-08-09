import type { RouteId } from "@odo-bike/domain";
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

export async function exportRouteAsGpx(
  store: RiderSyncStore,
  input: ExportGpxInput,
): Promise<ExportGpxResult> {
  const exportedAt = input.exportedAt ?? new Date().toISOString();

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

  const updated = await store.updateRoute(route.id, {
    lastExportedAt: exportedAt,
    lastExportKind: "gpx",
  });

  return { route: updated, gpx };
}
