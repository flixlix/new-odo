import { describe, expect, it } from "vitest";
import type { GeoJsonLineString } from "./geometry.js";
import { migrateLocalState } from "./migrate.js";
import { syncContractNotes } from "./sync.js";
import { createMemoryRiderSyncStore } from "./sync/memory-rider-sync-store.js";

const sampleGeometry: GeoJsonLineString = {
  type: "LineString",
  coordinates: [
    [-9.24, 38.72],
    [-9.23, 38.73],
    [-9.24, 38.72],
  ],
};

describe("migrate-on-signup", () => {
  it("uploads local Preferences and saved Routes into the Account store", async () => {
    const store = createMemoryRiderSyncStore({
      riderId: "account-1",
      accountId: "account-1",
    });
    await store.ensureRider();

    const result = await migrateLocalState(store, {
      preferences: {
        defaultMood: "Hills",
        distanceMode: "Long",
        bikeStyle: "Gravel",
      },
      routes: [
        {
          name: "Try-before Scenic",
          creationKind: "loop",
          start: { latitude: 38.72, longitude: -9.24 },
          mood: "Scenic",
          geometry: sampleGeometry,
          favorite: true,
          lastExportedAt: "2026-08-09T01:00:00.000Z",
          lastExportKind: "gpx",
        },
        {
          name: "Try-before Quiet",
          creationKind: "loop",
          start: { latitude: 38.73, longitude: -9.25 },
          mood: "Quiet",
          geometry: sampleGeometry,
        },
      ],
    });

    expect(result.preferences).toMatchObject({
      riderId: "account-1",
      defaultMood: "Hills",
      distanceMode: "Long",
      bikeStyle: "Gravel",
    });
    expect(result.routes).toHaveLength(2);
    expect(result.routes[0]).toMatchObject({
      name: "Try-before Scenic",
      favorite: true,
      lastExportKind: "gpx",
    });

    expect(await store.getPreferences()).toMatchObject({
      defaultMood: "Hills",
      distanceMode: "Long",
      bikeStyle: "Gravel",
    });
    const listed = await store.listRoutes();
    expect(listed.map((route) => route.name).sort()).toEqual([
      "Try-before Quiet",
      "Try-before Scenic",
    ]);
    expect(await store.getRouteGeometry(result.routes[0]!.id)).toEqual(
      sampleGeometry,
    );
  });

  it("documents that Previews are never migrated through RiderSyncStore", () => {
    expect(syncContractNotes.previews).toMatch(/never written/i);
    expect(syncContractNotes.migrateOnSignup).toMatch(/Preferences/i);
    expect(syncContractNotes.migrateOnSignup).toMatch(/Routes/i);
    expect(syncContractNotes.migrateOnSignup).toMatch(/Preview/i);
  });
});
