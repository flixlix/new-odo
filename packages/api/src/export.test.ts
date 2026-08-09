import { describe, expect, it } from "vitest";
import {
  applyExportStatus,
  exportGpxFromPreview,
  exportGpxFromRoute,
  toGpx,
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

describe("Export GPX floor", () => {
  it("serializes a LineString into GPX 1.1 with optional elevation", () => {
    const gpx = toGpx({
      name: "Carnaxide loop",
      start: { latitude: 38.72, longitude: -9.24 },
      geometry: {
        type: "LineString",
        coordinates: [
          [-9.24, 38.72],
          [-9.23, 38.73],
        ],
      },
      elevation: [40, 55],
    });

    expect(gpx).toContain('creator="odo"');
    expect(gpx).toContain("<name>Carnaxide loop</name>");
    expect(gpx).toContain('<trkpt lat="38.72" lon="-9.24">');
    expect(gpx).toContain("<ele>40.0</ele>");
    expect(gpx).toContain('<trkpt lat="38.73" lon="-9.23">');
    expect(gpx).toContain("<ele>55.0</ele>");
  });

  it("escapes Route names in GPX XML", () => {
    const gpx = toGpx({
      name: `A & B <loop>`,
      start: { latitude: 38.72, longitude: -9.24 },
      geometry: sampleGeometry,
    });
    expect(gpx).toContain("<name>A &amp; B &lt;loop&gt;</name>");
  });

  it("applies GPX export status fields without requiring a Connection", () => {
    const route = {
      id: "route-1",
      riderId: "rider-a",
      name: "Loop",
      favorite: false,
      creationKind: "loop" as const,
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Scenic" as const,
      lastExportedAt: null,
      lastExportKind: null,
      createdAt: "2026-08-09T00:00:00.000Z",
      updatedAt: "2026-08-09T00:00:00.000Z",
      geometryPath: "rider-a/route-1.json",
    };

    const exported = applyExportStatus(route, "gpx", "2026-08-09T01:00:00.000Z");
    expect(exported.lastExportKind).toBe("gpx");
    expect(exported.lastExportedAt).toBe("2026-08-09T01:00:00.000Z");
    expect(exported.updatedAt).toBe("2026-08-09T01:00:00.000Z");
  });

  it("persists a Preview as Route before offering GPX", async () => {
    const store = createMemoryRiderSyncStore({ riderId: "rider-a" });
    await store.ensureRider();

    const result = await exportGpxFromPreview(store, {
      name: "Evening Scenic",
      creationKind: "loop",
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Scenic",
      geometry: sampleGeometry,
      elevation: [40, 55, 40],
      exportedAt: "2026-08-09T01:00:00.000Z",
    });

    expect(result.gpx).toContain("<name>Evening Scenic</name>");
    expect(result.route.name).toBe("Evening Scenic");
    expect(result.route.lastExportKind).toBe("gpx");
    expect(result.route.lastExportedAt).toBe("2026-08-09T01:00:00.000Z");

    const listed = await store.listRoutes();
    expect(listed).toHaveLength(1);
    expect(listed[0]?.id).toBe(result.route.id);
    expect(listed[0]?.lastExportKind).toBe("gpx");
  });

  it("keeps the Route when GPX serialization fails after persist", async () => {
    const store = createMemoryRiderSyncStore({ riderId: "rider-a" });
    await store.ensureRider();

    await expect(
      exportGpxFromPreview(store, {
        name: "Broken",
        creationKind: "loop",
        start: { latitude: 38.72, longitude: -9.24 },
        mood: "Scenic",
        geometry: { type: "LineString", coordinates: [] },
        elevation: [],
        serializeGpx: () => {
          throw new Error("share cancelled");
        },
      }),
    ).rejects.toThrow(/share cancelled/);

    const listed = await store.listRoutes();
    expect(listed).toHaveLength(1);
    expect(listed[0]?.name).toBe("Broken");
    expect(listed[0]?.lastExportKind).toBeNull();
  });

  it("exports an existing library Route as GPX and records status", async () => {
    const store = createMemoryRiderSyncStore({ riderId: "rider-a" });
    await store.ensureRider();
    const created = await store.createRoute({
      name: "Library loop",
      creationKind: "loop",
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Quiet",
      geometry: sampleGeometry,
    });

    const result = await exportGpxFromRoute(store, created.id, {
      elevation: [10, 20, 10],
      exportedAt: "2026-08-09T02:00:00.000Z",
    });

    expect(result.gpx).toContain("<name>Library loop</name>");
    expect(result.gpx).toContain("<ele>10.0</ele>");
    expect(result.route.lastExportKind).toBe("gpx");
    expect(result.route.lastExportedAt).toBe("2026-08-09T02:00:00.000Z");

    const listed = await store.listRoutes();
    expect(listed[0]?.lastExportKind).toBe("gpx");
  });
});
