import { describe, expect, it } from "vitest";
import type { GeoJsonLineString } from "./geometry.js";
import { migrateLocalState, planMigrateLocalState } from "./migrate.js";
import { createMemoryRiderSyncStore } from "./sync/memory-rider-sync-store.js";

const sampleGeometry: GeoJsonLineString = {
  type: "LineString",
  coordinates: [
    [-9.24, 38.72],
    [-9.23, 38.73],
    [-9.24, 38.72],
  ],
};

describe("migrateLocalState", () => {
  it("plans Preferences upsert and Route creates from local try-before state", () => {
    const plan = planMigrateLocalState({
      preferences: {
        defaultMood: "Quiet",
        distanceMode: "Short",
        bikeStyle: "Gravel",
      },
      routes: [
        {
          name: "Local Scenic",
          favorite: true,
          creationKind: "loop",
          start: { latitude: 38.72, longitude: -9.24 },
          mood: "Scenic",
          lastExportedAt: "2026-08-09T10:00:00.000Z",
          lastExportKind: "gpx",
          geometry: sampleGeometry,
        },
      ],
    });

    expect(plan.preferences).toEqual({
      defaultMood: "Quiet",
      distanceMode: "Short",
      bikeStyle: "Gravel",
    });
    expect(plan.creates).toEqual([
      {
        name: "Local Scenic",
        favorite: true,
        creationKind: "loop",
        start: { latitude: 38.72, longitude: -9.24 },
        mood: "Scenic",
        lastExportedAt: "2026-08-09T10:00:00.000Z",
        lastExportKind: "gpx",
        geometry: sampleGeometry,
      },
    ]);
  });

  it("migrates local Preferences and Routes into an Account RiderSyncStore", async () => {
    const store = createMemoryRiderSyncStore({ riderId: "account-rider" });
    await store.ensureRider();

    const result = await migrateLocalState(store, {
      preferences: {
        defaultMood: "Hills",
        distanceMode: "Long",
        bikeStyle: "Road",
      },
      routes: [
        {
          name: "Try-before loop",
          favorite: false,
          creationKind: "loop",
          start: { latitude: 38.72, longitude: -9.24 },
          mood: "Easy",
          lastExportedAt: null,
          lastExportKind: null,
          geometry: sampleGeometry,
        },
      ],
    });

    expect(result.preferences).toMatchObject({
      riderId: "account-rider",
      defaultMood: "Hills",
      distanceMode: "Long",
      bikeStyle: "Road",
    });
    expect(result.routes).toHaveLength(1);
    expect(result.routes[0]).toMatchObject({
      name: "Try-before loop",
      mood: "Easy",
      riderId: "account-rider",
    });
    expect(await store.getRouteGeometry(result.routes[0]!.id)).toEqual(
      sampleGeometry,
    );
  });
});
