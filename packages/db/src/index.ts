import { drizzle } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';

import * as schema from './schema.ts';

export * from './schema.ts';
export { schema };

/** Neon in production, PGlite on a laptop and in tests. Queries are the same for both. */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

// Connections close quickly, because functions can be frozen while they hold one.
export const connect = (url: string): Database =>
  drizzle({ client: new Pool({ connectionString: url, idleTimeoutMillis: 5000, max: 5 }), schema });
