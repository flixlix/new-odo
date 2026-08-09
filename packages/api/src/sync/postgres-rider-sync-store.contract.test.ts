import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { GeoJsonLineString } from "../geometry.js";
import { syncContractNotes } from "../sync.js";
import { createPgRiderSyncStore } from "./postgres-rider-sync-store.js";
import {
  applySyncCoreSchema,
  createTestAccount,
  createTestPool,
  resetSyncData,
  type TestPool,
} from "./test-harness.js";

const sampleGeometry: GeoJsonLineString = {
  type: "LineString",
  coordinates: [
    [-9.24, 38.72],
    [-9.23, 38.73],
    [-9.24, 38.72],
  ],
};

describe("RiderSyncStore postgres/RLS contracts", () => {
  let pool: TestPool;
  let riderA: string;
  let riderB: string;

  beforeAll(async () => {
    pool = await createTestPool();
    await applySyncCoreSchema(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  beforeEach(async () => {
    await resetSyncData(pool);
    riderA = await createTestAccount(pool);
    riderB = await createTestAccount(pool);
  });

  it("keeps Account/Rider 1:1 and seeds default Preferences", async () => {
    const store = createPgRiderSyncStore(pool, riderA);
    const ensured = await store.ensureRider();
    expect(ensured).toEqual({ riderId: riderA, accountId: riderA });
    expect(syncContractNotes.accountRider).toMatch(/1:1/);

    const preferences = await store.getPreferences();
    expect(preferences).toMatchObject({
      riderId: riderA,
      defaultMood: "Scenic",
      distanceMode: "Auto",
      bikeStyle: "Road",
    });
    expect(preferences.updatedAt).toEqual(expect.any(String));
  });

  it("persists Preferences with last-write-wins via updatedAt", async () => {
    const store = createPgRiderSyncStore(pool, riderA);
    await store.ensureRider();
    const first = await store.upsertPreferences({
      defaultMood: "Hills",
      distanceMode: "Long",
      bikeStyle: "Gravel",
    });
    const second = await store.upsertPreferences({
      defaultMood: "Easy",
      distanceMode: "Short",
      bikeStyle: "Road",
    });

    expect(new Date(second.updatedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(first.updatedAt).getTime(),
    );
    expect(await store.getPreferences()).toMatchObject({
      defaultMood: "Easy",
      distanceMode: "Short",
      bikeStyle: "Road",
    });
    expect(syncContractNotes.conflict).toMatch(/updatedAt/);
  });

  it("stores Route metadata in Postgres and geometry behind Storage RLS", async () => {
    const store = createPgRiderSyncStore(pool, riderA);
    await store.ensureRider();

    const created = await store.createRoute({
      name: "Carnaxide loop",
      creationKind: "loop",
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Scenic",
      geometry: sampleGeometry,
      lastExportedAt: "2026-08-09T12:00:00.000Z",
      lastExportKind: "gpx",
    });

    expect(created).toMatchObject({
      riderId: riderA,
      name: "Carnaxide loop",
      favorite: false,
      creationKind: "loop",
      mood: "Scenic",
      start: { latitude: 38.72, longitude: -9.24 },
      geometryPath: `${riderA}/${created.id}.json`,
    });
    expect(await store.getRouteGeometry(created.id)).toEqual(sampleGeometry);
    expect(syncContractNotes.previews).toMatch(/never written/i);

    const favorited = await store.updateRoute(created.id, { favorite: true });
    expect(favorited.favorite).toBe(true);

    const renamed = await store.updateRoute(created.id, {
      name: "Evening Scenic",
    });
    expect(renamed.name).toBe("Evening Scenic");
    expect(await store.listRoutes()).toEqual([
      expect.objectContaining({
        id: created.id,
        name: "Evening Scenic",
        favorite: true,
        mood: "Scenic",
        creationKind: "loop",
      }),
    ]);

    await store.deleteRoute(created.id);
    expect(await store.listRoutes()).toHaveLength(0);
    await expect(store.getRouteGeometry(created.id)).rejects.toThrow();
  });

  it("upserts and deletes Garmin Connections for the Rider", async () => {
    const store = createPgRiderSyncStore(pool, riderA);
    await store.ensureRider();

    const connected = await store.upsertConnection({
      provider: "garmin",
      status: "connected",
    });
    expect(connected).toMatchObject({
      riderId: riderA,
      provider: "garmin",
      status: "connected",
    });
    expect(await store.listConnections()).toHaveLength(1);

    await store.deleteConnection("garmin");
    expect(await store.listConnections()).toHaveLength(0);
  });

  it("denies cross-Rider reads and writes through RLS", async () => {
    const storeA = createPgRiderSyncStore(pool, riderA);
    const storeB = createPgRiderSyncStore(pool, riderB);
    await storeA.ensureRider();
    await storeB.ensureRider();

    const route = await storeA.createRoute({
      name: "Private loop",
      creationKind: "loop",
      start: { latitude: 38.72, longitude: -9.24 },
      mood: "Quiet",
      geometry: sampleGeometry,
    });
    await storeA.upsertConnection({
      provider: "garmin",
      status: "connected",
    });

    expect(await storeB.listRoutes()).toEqual([]);
    expect(await storeB.listConnections()).toEqual([]);
    await expect(storeB.getRouteGeometry(route.id)).rejects.toThrow();
    await expect(
      storeB.updateRoute(route.id, { name: "hijacked" }),
    ).rejects.toThrow();
    await expect(storeB.deleteRoute(route.id)).rejects.toThrow();
    await expect(storeB.deleteConnection("garmin")).rejects.toThrow();

    await expect(
      storeB.upsertPreferences({
        defaultMood: "Hills",
        distanceMode: "Long",
        bikeStyle: "Gravel",
      }),
    ).resolves.toMatchObject({ riderId: riderB, defaultMood: "Hills" });
    expect(await storeA.getPreferences()).toMatchObject({
      riderId: riderA,
      defaultMood: "Scenic",
    });
    expect(await storeA.listConnections()).toHaveLength(1);
  });

  it("rejects access when Account is missing", async () => {
    const store = createPgRiderSyncStore(pool, randomUUID());
    await expect(store.ensureRider()).rejects.toThrow();
  });

  it("allows PostgREST-style riders upsert (insert + on conflict update)", async () => {
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query("select set_config('request.jwt.claim.sub', $1, true)", [
        riderA,
      ]);
      await client.query("set local role authenticated");
      await client.query(
        `insert into public.riders (id) values ($1)
         on conflict (id) do update set id = excluded.id`,
        [riderA],
      );
      await client.query(
        `insert into public.riders (id) values ($1)
         on conflict (id) do update set id = excluded.id`,
        [riderA],
      );
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  });
});
