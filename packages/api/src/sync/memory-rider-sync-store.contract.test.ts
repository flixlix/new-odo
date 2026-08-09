import { describe, expect, it } from "vitest";
import type { GeoJsonLineString } from "../geometry.js";
import { syncContractNotes } from "../sync.js";
import { createMemoryRiderSyncStore } from "./memory-rider-sync-store.js";
import { filterSyncedRoutes } from "./route-library-filter.js";

const sampleGeometry: GeoJsonLineString = {
  type: "LineString",
  coordinates: [
    [-9.24, 38.72],
    [-9.23, 38.73],
    [-9.24, 38.72],
  ],
};

describe("RiderSyncStore memory contracts", () => {
  it("saves, lists, favorites, renames, and deletes Routes without syncing Previews", async () => {
    const store = createMemoryRiderSyncStore({ riderId: "rider-a" });
    await store.ensureRider();

    const created = await store.createRoute({
      name: "Carnaxide loop",
      creationKind: "loop",
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Scenic",
      geometry: sampleGeometry,
    });

    expect(created).toMatchObject({
      riderId: "rider-a",
      name: "Carnaxide loop",
      creationKind: "loop",
      mood: "Scenic",
      start: { latitude: 38.72, longitude: -9.24 },
      favorite: false,
    });
    expect(await store.getRouteGeometry(created.id)).toEqual(sampleGeometry);
    expect(syncContractNotes.previews).toMatch(/never written/i);

    await store.updateRoute(created.id, { favorite: true });
    await store.updateRoute(created.id, { name: "Evening Scenic" });

    const listed = await store.listRoutes();
    expect(listed).toEqual([
      expect.objectContaining({
        id: created.id,
        name: "Evening Scenic",
        favorite: true,
      }),
    ]);

    await store.deleteRoute(created.id);
    expect(await store.listRoutes()).toEqual([]);
    await expect(store.getRouteGeometry(created.id)).rejects.toThrow();
  });

  it("filters library by favorites and Mood while keeping date order from listRoutes", async () => {
    const store = createMemoryRiderSyncStore({ riderId: "rider-a" });
    await store.ensureRider();

    const scenic = await store.createRoute({
      name: "Scenic loop",
      creationKind: "loop",
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Scenic",
      geometry: sampleGeometry,
    });
    const quiet = await store.createRoute({
      name: "Quiet loop",
      creationKind: "loop",
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Quiet",
      favorite: true,
      geometry: sampleGeometry,
    });

    const listed = await store.listRoutes();
    expect(listed.map((route) => route.id)).toEqual([quiet.id, scenic.id]);

    expect(
      filterSyncedRoutes(listed, { favoritesOnly: true }).map((route) => route.id),
    ).toEqual([quiet.id]);
    expect(
      filterSyncedRoutes(listed, { mood: "Scenic" }).map((route) => route.id),
    ).toEqual([scenic.id]);
    expect(
      filterSyncedRoutes(
        listed,
        { updatedWithinDays: 7 },
        new Date("2026-08-09T12:00:00.010Z"),
      ).map((route) => route.id),
    ).toEqual([quiet.id, scenic.id]);
    expect(
      filterSyncedRoutes(
        listed,
        { updatedWithinDays: 7 },
        new Date("2026-08-20T12:00:00.000Z"),
      ),
    ).toEqual([]);
  });
});
