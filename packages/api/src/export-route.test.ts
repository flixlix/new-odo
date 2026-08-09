import { describe, expect, it } from "vitest";
import { exportRouteAsGpx, exportRouteWithKind } from "./export-route.js";
import type { GeoJsonLineString } from "./geometry.js";
import type { RiderSyncStore, SyncedRoute } from "./sync.js";
import { createMemoryRiderSyncStore } from "./sync/memory-rider-sync-store.js";

const sampleGeometry: GeoJsonLineString = {
  type: "LineString",
  coordinates: [
    [-9.24, 38.72],
    [-9.23, 38.73],
    [-9.24, 38.72],
  ],
};

describe("exportRouteAsGpx", () => {
  it("persists a Preview as a Route, then returns GPX and records gpx export status", async () => {
    const store = createMemoryRiderSyncStore({ riderId: "rider-a" });
    await store.ensureRider();

    const result = await exportRouteAsGpx(store, {
      source: "preview",
      create: {
        name: "Carnaxide Scenic",
        creationKind: "loop",
        start: { latitude: 38.72, longitude: -9.24 },
        mood: "Scenic",
        geometry: sampleGeometry,
      },
      elevation: [40, 52, 40],
      exportedAt: "2026-08-09T15:00:00.000Z",
    });

    expect(result.route).toMatchObject({
      name: "Carnaxide Scenic",
      lastExportKind: "gpx",
      lastExportedAt: "2026-08-09T15:00:00.000Z",
    });
    expect(result.gpx).toContain("<name>Carnaxide Scenic</name>");
    expect(result.gpx).toContain("<ele>40.0</ele>");

    const listed = await store.listRoutes();
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({
      id: result.route.id,
      lastExportKind: "gpx",
      lastExportedAt: "2026-08-09T15:00:00.000Z",
    });
    expect(await store.listConnections()).toEqual([]);
  });

  it("exports an existing library Route as GPX without creating another Route", async () => {
    const store = createMemoryRiderSyncStore({ riderId: "rider-a" });
    await store.ensureRider();
    const created = await store.createRoute({
      name: "Quiet loop",
      creationKind: "loop",
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Quiet",
      geometry: sampleGeometry,
    });

    const result = await exportRouteAsGpx(store, {
      source: "library",
      routeId: created.id,
      exportedAt: "2026-08-09T16:00:00.000Z",
    });

    expect(result.route.id).toBe(created.id);
    expect(result.route.lastExportKind).toBe("gpx");
    expect(result.route.lastExportedAt).toBe("2026-08-09T16:00:00.000Z");
    expect(result.gpx).toContain("<name>Quiet loop</name>");
    expect(await store.listRoutes()).toHaveLength(1);
  });

  it("keeps the persisted Route when export status update fails after save", async () => {
    const inner = createMemoryRiderSyncStore({ riderId: "rider-a" });
    await inner.ensureRider();

    const store: RiderSyncStore = {
      ensureRider: () => inner.ensureRider(),
      getPreferences: () => inner.getPreferences(),
      upsertPreferences: (preferences) => inner.upsertPreferences(preferences),
      listRoutes: () => inner.listRoutes(),
      createRoute: (input) => inner.createRoute(input),
      updateRoute: async () => {
        throw new Error("export status write failed");
      },
      deleteRoute: (routeId) => inner.deleteRoute(routeId),
      getRouteGeometry: (routeId) => inner.getRouteGeometry(routeId),
      listConnections: () => inner.listConnections(),
      upsertConnection: (input) => inner.upsertConnection(input),
      deleteConnection: (provider) => inner.deleteConnection(provider),
    };

    await expect(
      exportRouteAsGpx(store, {
        source: "preview",
        create: {
          name: "Kept after fail",
          creationKind: "loop",
          start: { latitude: 38.72, longitude: -9.24 },
          mood: "Hills",
          geometry: sampleGeometry,
        },
      }),
    ).rejects.toThrow(/export status write failed/);

    const listed = await inner.listRoutes();
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({
      name: "Kept after fail",
      lastExportKind: null,
      lastExportedAt: null,
    } satisfies Partial<SyncedRoute>);
  });
});

describe("exportRouteWithKind", () => {
  it("records strava_guided after persist-first guided GPX Export", async () => {
    const store = createMemoryRiderSyncStore({ riderId: "rider-a" });
    await store.ensureRider();
    const created = await store.createRoute({
      name: "Scenic loop",
      creationKind: "loop",
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Scenic",
      geometry: sampleGeometry,
    });

    const result = await exportRouteWithKind(
      store,
      {
        source: "library",
        routeId: created.id,
        exportedAt: "2026-08-09T17:00:00.000Z",
      },
      "strava_guided",
    );

    expect(result.kind).toBe("strava_guided");
    expect(result.route.lastExportKind).toBe("strava_guided");
    expect(result.gpx).toContain("<name>Scenic loop</name>");
  });

  it("keeps the Route and skips status when Garmin Courses stays inactive", async () => {
    const store = createMemoryRiderSyncStore({ riderId: "rider-a" });
    await store.ensureRider();
    await store.upsertConnection({ provider: "garmin", status: "connected" });
    const created = await store.createRoute({
      name: "Hills loop",
      creationKind: "loop",
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Hills",
      geometry: sampleGeometry,
    });

    const result = await exportRouteWithKind(
      store,
      { source: "library", routeId: created.id },
      "garmin_course",
      { garminConnectionStatus: "connected" },
    );

    expect(result.garmin).toEqual({ ok: false, reason: "inactive" });
    expect(result.route.lastExportKind).toBeNull();
    expect(await store.listRoutes()).toEqual([
      expect.objectContaining({ id: created.id, name: "Hills loop" }),
    ]);
  });
});
