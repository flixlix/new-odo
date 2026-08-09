import {
  applyExportStatus,
  geometryObjectPathFor,
  parseGeometryPayload,
  routeFromDb,
  routeInsertFromPreview,
  serializeGeometryPayload,
  toGpx,
  type RouteDbRow,
  type RouteRow,
  type SaveRouteFromPreviewRequest,
} from "@odo-bike/api";
import type { SupabaseClient } from "@supabase/supabase-js";

const LOCAL_ROUTES_KEY = "odo.local.routes";

type LocalRoute = RouteRow & {
  geometry: SaveRouteFromPreviewRequest["geometry"];
  elevation: number[];
};

function readLocalRoutes(): LocalRoute[] {
  try {
    const raw = localStorage.getItem(LOCAL_ROUTES_KEY);
    if (!raw) {
      return [];
    }
    return JSON.parse(raw) as LocalRoute[];
  } catch {
    return [];
  }
}

function writeLocalRoutes(routes: LocalRoute[]) {
  localStorage.setItem(LOCAL_ROUTES_KEY, JSON.stringify(routes));
}

export async function listRoutes(
  client: SupabaseClient | null,
  riderId: string | null,
): Promise<RouteRow[]> {
  if (!client || !riderId) {
    return readLocalRoutes();
  }
  const { data, error } = await client
    .from("routes")
    .select("*")
    .eq("rider_id", riderId)
    .order("updated_at", { ascending: false });
  if (error) {
    throw error;
  }
  return (data as RouteDbRow[]).map(routeFromDb);
}

export async function saveRouteFromPreview(
  client: SupabaseClient | null,
  riderId: string | null,
  request: SaveRouteFromPreviewRequest,
): Promise<RouteRow> {
  if (!client || !riderId) {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const route: LocalRoute = {
      id,
      riderId: riderId ?? "local",
      name: request.name,
      favorite: false,
      creationKind: request.creationKind,
      mood: request.mood,
      bikeStyle: request.bikeStyle,
      start: request.start,
      distanceMeters: request.distanceMeters,
      climbMeters: request.climbMeters,
      durationSeconds: request.durationSeconds,
      geometryObjectPath: geometryObjectPathFor(riderId ?? "local", id),
      createdAt: now,
      updatedAt: now,
      geometry: request.geometry,
      elevation: request.elevation,
    };
    writeLocalRoutes([route, ...readLocalRoutes()]);
    return route;
  }

  const routeId = crypto.randomUUID();
  const geometryPath = geometryObjectPathFor(riderId, routeId);
  const payload = serializeGeometryPayload({
    geometry: request.geometry,
    elevation: request.elevation,
    start: request.start,
  });

  const { error: storageError } = await client.storage
    .from("route-geometry")
    .upload(geometryPath, new Blob([payload], { type: "application/json" }), {
      upsert: true,
      contentType: "application/json",
    });
  if (storageError) {
    throw storageError;
  }

  const insert = { id: routeId, ...routeInsertFromPreview(riderId, request, geometryPath) };
  const { data, error } = await client.from("routes").insert(insert).select("*").single();
  if (error) {
    throw error;
  }
  return routeFromDb(data as RouteDbRow);
}

export async function exportRouteGpx(
  client: SupabaseClient | null,
  riderId: string | null,
  route: RouteRow,
): Promise<{ gpx: string; route: RouteRow }> {
  let geometry = {
    type: "LineString" as const,
    coordinates: [] as [number, number][],
  };
  let elevation: number[] = [];

  if (!client || !riderId || route.riderId === "local") {
    const local = readLocalRoutes().find((item) => item.id === route.id);
    if (!local) {
      throw new Error("Local route geometry missing");
    }
    geometry = local.geometry;
    elevation = local.elevation;
  } else {
    const { data, error } = await client.storage
      .from("route-geometry")
      .download(route.geometryObjectPath);
    if (error || !data) {
      throw error ?? new Error("Geometry missing");
    }
    const parsed = parseGeometryPayload(await data.text());
    geometry = parsed.geometry;
    elevation = parsed.elevation;
  }

  const gpx = toGpx({
    name: route.name,
    start: route.start,
    geometry,
    elevation,
  });

  const exported = applyExportStatus(route, "gpx");

  if (!client || !riderId || route.riderId === "local") {
    writeLocalRoutes(
      readLocalRoutes().map((item) =>
        item.id === route.id ? { ...item, ...exported } : item,
      ),
    );
  } else {
    const { error } = await client
      .from("routes")
      .update({
        last_exported_at: exported.lastExportedAt,
        last_export_kind: exported.lastExportKind,
        updated_at: exported.updatedAt,
      })
      .eq("id", route.id)
      .eq("rider_id", riderId);
    if (error) {
      throw error;
    }
  }

  return { gpx, route: exported };
}

export function downloadTextFile(filename: string, contents: string) {
  const blob = new Blob([contents], { type: "application/gpx+xml" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
