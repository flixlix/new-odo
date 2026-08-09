import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  Connection,
  ConnectionProvider,
  Preferences,
} from "@odo-bike/domain";
import { defaultPreferences } from "@odo-bike/domain";
import pg from "pg";
import type { GeoJsonLineString } from "../geometry.js";
import type {
  CreateRouteInput,
  RiderSyncStore,
  SyncedPreferences,
  SyncedRoute,
  UpdateRouteInput,
  UpsertConnectionInput,
} from "../sync.js";

export type TestPool = pg.Pool;

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../",
);

function databaseUrl(): string {
  return (
    process.env.ODO_SYNC_DATABASE_URL ??
    process.env.DATABASE_URL ??
    "postgresql://postgres@localhost:5432/odo_sync_test"
  );
}

export async function createTestPool(): Promise<TestPool> {
  const admin = new pg.Client({
    connectionString:
      process.env.ODO_SYNC_ADMIN_DATABASE_URL ??
      "postgresql://postgres@localhost:5432/postgres",
  });
  await admin.connect();
  await admin.query("drop database if exists odo_sync_test with (force)");
  await admin.query("create database odo_sync_test");
  await admin.end();

  const pool = new pg.Pool({ connectionString: databaseUrl() });
  await pool.query("create extension if not exists pgcrypto");
  return pool;
}

export async function applySyncCoreSchema(pool: TestPool): Promise<void> {
  const harness = await readFile(
    path.join(repoRoot, "supabase/local-harness.sql"),
    "utf8",
  );
  const migration = await readFile(
    path.join(
      repoRoot,
      "supabase/migrations/20260809140000_sync_core.sql",
    ),
    "utf8",
  );
  await pool.query(harness);
  await pool.query(migration);
  await pool.query(`
    grant select, insert, update, delete on all tables in schema public to authenticated;
    grant select, insert, update, delete on all tables in schema storage to authenticated;
    grant usage, select on all sequences in schema public to authenticated;
  `);
}

export async function resetSyncData(pool: TestPool): Promise<void> {
  await pool.query(`
    truncate table storage.objects, public.routes, public.connections,
      public.preferences, public.riders, auth.users restart identity cascade;
  `);
}

export async function createTestAuthUser(pool: TestPool): Promise<string> {
  const id = randomUUID();
  await pool.query("insert into auth.users (id, email) values ($1, $2)", [
    id,
    `${id}@example.test`,
  ]);
  return id;
}

type Queryable = {
  query: pg.Pool["query"];
};

async function asRider<T>(
  pool: TestPool,
  riderId: string,
  run: (client: Queryable) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [
      riderId,
    ]);
    await client.query("set local role authenticated");
    const result = await run(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

function mapPreferences(row: {
  rider_id: string;
  default_mood: Preferences["defaultMood"];
  distance_mode: Preferences["distanceMode"];
  bike_style: Preferences["bikeStyle"];
  updated_at: Date;
}): SyncedPreferences {
  return {
    riderId: row.rider_id,
    defaultMood: row.default_mood,
    distanceMode: row.distance_mode,
    bikeStyle: row.bike_style,
    updatedAt: row.updated_at.toISOString(),
  };
}

function mapRoute(row: {
  id: string;
  rider_id: string;
  name: string;
  favorite: boolean;
  creation_kind: SyncedRoute["creationKind"];
  start_latitude: number;
  start_longitude: number;
  mood: SyncedRoute["mood"];
  geometry_path: string;
  last_exported_at: Date | null;
  last_export_kind: SyncedRoute["lastExportKind"];
  created_at: Date;
  updated_at: Date;
}): SyncedRoute {
  return {
    id: row.id,
    riderId: row.rider_id,
    name: row.name,
    favorite: row.favorite,
    creationKind: row.creation_kind,
    start: {
      latitude: row.start_latitude,
      longitude: row.start_longitude,
    },
    mood: row.mood,
    geometryPath: row.geometry_path,
    lastExportedAt: row.last_exported_at?.toISOString() ?? null,
    lastExportKind: row.last_export_kind,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function mapConnection(row: {
  id: string;
  rider_id: string;
  provider: Connection["provider"];
  status: Connection["status"];
  updated_at: Date;
}): Connection {
  return {
    id: row.id,
    riderId: row.rider_id,
    provider: row.provider,
    status: row.status,
    updatedAt: row.updated_at.toISOString(),
  };
}

export function createPgRiderSyncStore(
  pool: TestPool,
  riderId: string,
): RiderSyncStore {
  return {
    async ensureRider() {
      return asRider(pool, riderId, async (client) => {
        await client.query(
          `insert into public.riders (id) values (auth.uid())
           on conflict (id) do nothing`,
        );
        await client.query(
          `insert into public.preferences (
             rider_id, default_mood, distance_mode, bike_style
           ) values (auth.uid(), $1, $2, $3)
           on conflict (rider_id) do nothing`,
          [
            defaultPreferences.defaultMood,
            defaultPreferences.distanceMode,
            defaultPreferences.bikeStyle,
          ],
        );
        return { riderId };
      });
    },

    async getPreferences() {
      return asRider(pool, riderId, async (client) => {
        const { rows } = await client.query(
          `select rider_id, default_mood, distance_mode, bike_style, updated_at
           from public.preferences`,
        );
        if (!rows[0]) {
          throw new Error("Preferences not found");
        }
        return mapPreferences(rows[0]);
      });
    },

    async upsertPreferences(preferences) {
      return asRider(pool, riderId, async (client) => {
        const { rows } = await client.query(
          `insert into public.preferences (
             rider_id, default_mood, distance_mode, bike_style, updated_at
           ) values (auth.uid(), $1, $2, $3, now())
           on conflict (rider_id) do update set
             default_mood = excluded.default_mood,
             distance_mode = excluded.distance_mode,
             bike_style = excluded.bike_style,
             updated_at = now()
           returning rider_id, default_mood, distance_mode, bike_style, updated_at`,
          [
            preferences.defaultMood,
            preferences.distanceMode,
            preferences.bikeStyle,
          ],
        );
        return mapPreferences(rows[0]);
      });
    },

    async listRoutes() {
      return asRider(pool, riderId, async (client) => {
        const { rows } = await client.query(
          `select * from public.routes order by updated_at desc`,
        );
        return rows.map(mapRoute);
      });
    },

    async createRoute(input: CreateRouteInput) {
      return asRider(pool, riderId, async (client) => {
        const routeId = randomUUID();
        const geometryPath = `${riderId}/${routeId}.json`;
        const { rows } = await client.query(
          `insert into public.routes (
             id, rider_id, name, favorite, creation_kind,
             start_latitude, start_longitude, mood, geometry_path,
             last_exported_at, last_export_kind
           ) values (
             $1, auth.uid(), $2, $3, $4, $5, $6, $7, $8, $9, $10
           )
           returning *`,
          [
            routeId,
            input.name,
            input.favorite ?? false,
            input.creationKind,
            input.start.latitude,
            input.start.longitude,
            input.mood,
            geometryPath,
            input.lastExportedAt ?? null,
            input.lastExportKind ?? null,
          ],
        );

        await client.query(
          `insert into storage.objects (bucket_id, name, owner, content)
           values ('route-geometry', $1, auth.uid(), $2)`,
          [geometryPath, JSON.stringify(input.geometry)],
        );

        return mapRoute(rows[0]);
      });
    },

    async updateRoute(routeId, input: UpdateRouteInput) {
      return asRider(pool, riderId, async (client) => {
        const { rows } = await client.query(
          `update public.routes set
             name = coalesce($2, name),
             favorite = coalesce($3, favorite),
             last_exported_at = case
               when $4::boolean then $5::timestamptz
               else last_exported_at
             end,
             last_export_kind = case
               when $6::boolean then $7
               else last_export_kind
             end,
             updated_at = now()
           where id = $1
           returning *`,
          [
            routeId,
            input.name ?? null,
            input.favorite ?? null,
            Object.hasOwn(input, "lastExportedAt"),
            input.lastExportedAt ?? null,
            Object.hasOwn(input, "lastExportKind"),
            input.lastExportKind ?? null,
          ],
        );
        if (!rows[0]) {
          throw new Error("Route not found");
        }
        return mapRoute(rows[0]);
      });
    },

    async deleteRoute(routeId) {
      await asRider(pool, riderId, async (client) => {
        const { rows } = await client.query(
          `delete from public.routes
           where id = $1
           returning geometry_path`,
          [routeId],
        );
        if (!rows[0]) {
          throw new Error("Route not found");
        }
        await client.query(
          `delete from storage.objects
           where bucket_id = 'route-geometry' and name = $1`,
          [rows[0].geometry_path],
        );
      });
    },

    async getRouteGeometry(routeId) {
      return asRider(pool, riderId, async (client) => {
        const route = await client.query(
          `select geometry_path from public.routes where id = $1`,
          [routeId],
        );
        if (!route.rows[0]) {
          throw new Error("Route geometry not found");
        }
        const object = await client.query(
          `select content from storage.objects
           where bucket_id = 'route-geometry' and name = $1`,
          [route.rows[0].geometry_path],
        );
        if (!object.rows[0]?.content) {
          throw new Error("Route geometry not found");
        }
        return JSON.parse(object.rows[0].content) as GeoJsonLineString;
      });
    },

    async listConnections() {
      return asRider(pool, riderId, async (client) => {
        const { rows } = await client.query(
          `select id, rider_id, provider, status, updated_at
           from public.connections
           order by provider`,
        );
        return rows.map(mapConnection);
      });
    },

    async upsertConnection(input: UpsertConnectionInput) {
      return asRider(pool, riderId, async (client) => {
        const { rows } = await client.query(
          `insert into public.connections (rider_id, provider, status, updated_at)
           values (auth.uid(), $1, $2, now())
           on conflict (rider_id, provider) do update set
             status = excluded.status,
             updated_at = now()
           returning id, rider_id, provider, status, updated_at`,
          [input.provider, input.status],
        );
        return mapConnection(rows[0]);
      });
    },

    async deleteConnection(provider: ConnectionProvider) {
      await asRider(pool, riderId, async (client) => {
        const { rowCount } = await client.query(
          `delete from public.connections where provider = $1`,
          [provider],
        );
        if (!rowCount) {
          throw new Error("Connection not found");
        }
      });
    },
  };
}
