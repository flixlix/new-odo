import { fileURLToPath } from 'node:url';

import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import type { Database } from './index.ts';
import * as schema from './schema.ts';

const MIGRATIONS = fileURLToPath(new URL('../migrations', import.meta.url));

/** Postgres inside this process, stored in `directory` or, without one, in memory. */
export const connectLocal = async (directory: string | null): Promise<Database> => {
  const client = directory === null ? new PGlite() : new PGlite(directory);
  const database = drizzle({ client, schema });
  await migrate(database, { migrationsFolder: MIGRATIONS });
  return database;
};
