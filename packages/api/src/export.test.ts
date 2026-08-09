import { describe, expect, it } from "vitest";
import {
  applyExportStatus,
  exportRouteGpxPersistFirst,
  planExportPersistFirst,
} from "./export.js";
import type { GeoJsonLineString } from "./geometry.js";
import { createMemoryRiderSyncStore } from "./sync/memory-rider-sync-store.js";

const sampleGeometry: GeoJsonLineString = {
  type: "LineString",
  coordinates: [
    [-9.24, 38.72],
    [-9.23, 38.73],
    [-9.24, 38.72],
  ],
};

describe("Export GPX persist-first", () => {
  it("plans create-from-Preview vs use-existing library Route", () => {
    expect(
      planExportPersistFirst({
        kind: "preview",
        name: "Scenic loop",
        creationKind: "loop",
        start: { latitude: 38.72, longitude: -9.24 },
        mood: "Scenic",
        geometry: sampleGeometry,
      }),
    ).toEqual({
      action: "create",
      input: {
        name: "Scenic loop",
        creationKind: "loop",
        start: { latitude: 38.72, longitude: -9.24 },
        mood: "Scenic",
        geometry: sampleGeometry,
      },
    });

    expect(
      planExportPersistFirst({
        kind: "existing",
        routeId: "route-1",
      }),
    ).toEqual({ action: "use-existing", routeId: "route-1" });
  });

  it("applies gpx Export status without requiring a Connection", () => {
    const patched = applyExportStatus(
      {
        id: "route-1",
        riderId: "rider-a",
        name: "Scenic loop",
        favorite: false,
        creationKind: "loop" as const,
        start: { latitude: 38.72, longitude: -9.24 },
        mood: "Scenic" as const,
        lastExportedAt: null,
        lastExportKind: null,
        createdAt: "2026-08-09T00:00:00.000Z",
        updatedAt: "2026-08-09T00:00:00.000Z",
      },
      "gpx",
      "2026-08-09T12:00:00.000Z",
    );

    expect(patched.lastExportKind).toBe("gpx");
    expect(patched.lastExportedAt).toBe("2026-08-09T12:00:00.000Z");
    expect(patched.updatedAt).toBe("2026-08-09T12:00:00.000Z");
  });

  it("persists a Preview as Route before returning GPX and records gpx status", async () => {
    const store = createMemoryRiderSyncStore({ riderId: "rider-a" });
    await store.ensureRider();

    const result = await exportRouteGpxPersistFirst(store, {
      kind: "preview",
      name: "Evening Scenic",
      creationKind: "loop",
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Scenic",
      geometry: sampleGeometry,
      elevation: [40, 52, 40],
      at: "2026-08-09T12:00:00.000Z",
    });

    expect(result.route.name).toBe("Evening Scenic");
    expect(result.route.lastExportKind).toBe("gpx");
    expect(result.route.lastExportedAt).toBe("2026-08-09T12:00:00.000Z");
    expect(result.gpx).toContain("<name>Evening Scenic</name>");
    expect(result.gpx).toContain("<ele>40.0</ele>");

    const listed = await store.listRoutes();
    expect(listed).toHaveLength(1);
    expect(listed[0]?.lastExportKind).toBe("gpx");
  });

  it("keeps an existing Route when Export status update is requested after persist", async () => {
    const store = createMemoryRiderSyncStore({ riderId: "rider-a" });
    await store.ensureRider();
    const created = await store.createRoute({
      name: "Library loop",
      creationKind: "loop",
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Quiet",
      geometry: sampleGeometry,
    });

    const result = await exportRouteGpxPersistFirst(store, {
      kind: "existing",
      routeId: created.id,
      at: "2026-08-09T13:00:00.000Z",
    });

    expect(result.route.id).toBe(created.id);
    expect(result.route.lastExportKind).toBe("gpx");
    expect(await store.listRoutes()).toHaveLength(1);
    expect(result.gpx).toContain("<name>Library loop</name>");
  });

  it("leaves the persisted Route when GPX artifact build succeeds even if a later share step would fail", async () => {
    const store = createMemoryRiderSyncStore({ riderId: "rider-a" });
    await store.ensureRider();

    const { route } = await exportRouteGpxPersistFirst(store, {
      kind: "preview",
      name: "Keep me",
      creationKind: "loop",
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Hills",
      geometry: sampleGeometry,
      at: "2026-08-09T14:00:00.000Z",
    });

    expect((await store.listRoutes()).map((item) => item.id)).toEqual([
      route.id,
    ]);
  });
});
