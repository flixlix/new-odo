import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

const url = process.env['DATABASE_URL'];
if (url === undefined) {
  throw new Error('Set DATABASE_URL to the database that should be migrated.');
}

const pool = new Pool({ connectionString: url });
await migrate(drizzle({ client: pool }), {
  migrationsFolder: fileURLToPath(new URL('../migrations', import.meta.url)),
});
await pool.end();
process.stdout.write('Migrations applied.\n');
