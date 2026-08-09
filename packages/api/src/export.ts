import type { ExportKind, Route, Start } from "@odo-bike/domain";
import type { GeoJsonLineString } from "./geometry.js";
import type { CreateRouteInput, RiderSyncStore, SyncedRoute } from "./sync.js";

export type GpxRouteInput = {
  name: string;
  start: Start;
  geometry: GeoJsonLineString;
  elevation?: number[];
};

export type ExportGpxResult = {
  gpx: string;
  route: SyncedRoute;
};

export type ExportGpxFromPreviewInput = CreateRouteInput & {
  elevation?: number[];
  exportedAt?: string;
  serializeGpx?: (input: GpxRouteInput) => string;
};

export type ExportGpxFromRouteOptions = {
  elevation?: number[];
  exportedAt?: string;
  serializeGpx?: (input: GpxRouteInput) => string;
};

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function toGpx(input: GpxRouteInput): string {
  if (input.geometry.coordinates.length === 0) {
    throw new Error("GPX requires at least one trackpoint");
  }

  const points = input.geometry.coordinates.map(([lon, lat], index) => {
    const elevation = input.elevation?.[index];
    const ele =
      elevation === undefined
        ? ""
        : `\n        <ele>${elevation.toFixed(1)}</ele>`;
    return `      <trkpt lat="${lat}" lon="${lon}">${ele}
      </trkpt>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="odo" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${escapeXml(input.name)}</name>
  </metadata>
  <trk>
    <name>${escapeXml(input.name)}</name>
    <trkseg>
${points.join("\n")}
    </trkseg>
  </trk>
</gpx>
`;
}

export function applyExportStatus<T extends Route>(
  route: T,
  kind: ExportKind,
  at = new Date().toISOString(),
): T {
  return {
    ...route,
    lastExportKind: kind,
    lastExportedAt: at,
    updatedAt: at,
  };
}

export async function exportGpxFromPreview(
  store: RiderSyncStore,
  input: ExportGpxFromPreviewInput,
): Promise<ExportGpxResult> {
  const {
    elevation,
    exportedAt,
    serializeGpx = toGpx,
    ...createInput
  } = input;

  const created = await store.createRoute(createInput);

  const gpx = serializeGpx({
    name: created.name,
    start: created.start,
    geometry: createInput.geometry,
    elevation,
  });

  const stamped = applyExportStatus(created, "gpx", exportedAt);
  const route = await store.updateRoute(created.id, {
    lastExportKind: stamped.lastExportKind,
    lastExportedAt: stamped.lastExportedAt,
  });

  return { gpx, route };
}

export async function exportGpxFromRoute(
  store: RiderSyncStore,
  routeId: string,
  options: ExportGpxFromRouteOptions = {},
): Promise<ExportGpxResult> {
  const serializeGpx = options.serializeGpx ?? toGpx;
  const routes = await store.listRoutes();
  const existing = routes.find((route) => route.id === routeId);
  if (!existing) {
    throw new Error("Route not found");
  }

  const geometry = await store.getRouteGeometry(routeId);
  const gpx = serializeGpx({
    name: existing.name,
    start: existing.start,
    geometry,
    elevation: options.elevation,
  });

  const stamped = applyExportStatus(existing, "gpx", options.exportedAt);
  const route = await store.updateRoute(routeId, {
    lastExportKind: stamped.lastExportKind,
    lastExportedAt: stamped.lastExportedAt,
  });

  return { gpx, route };
}
