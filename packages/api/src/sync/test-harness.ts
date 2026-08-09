import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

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
  const migrationsDir = path.join(repoRoot, "supabase/migrations");
  const migrationFiles = (await readdir(migrationsDir))
    .filter((name) => name.endsWith(".sql"))
    .sort();
  await pool.query(harness);
  for (const name of migrationFiles) {
    const sql = await readFile(path.join(migrationsDir, name), "utf8");
    await pool.query(sql);
  }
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

export async function createTestAccount(pool: TestPool): Promise<string> {
  const id = randomUUID();
  await pool.query("insert into auth.users (id, email) values ($1, $2)", [
    id,
    `${id}@example.test`,
  ]);
  return id;
}
