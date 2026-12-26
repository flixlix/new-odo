import process from 'node:process';

import { serve } from '@hono/node-server';

import { appFromEnvironment } from './environment.ts';

const app = await appFromEnvironment();
serve({ fetch: app.fetch, port: Number(process.env['PORT'] ?? 8787) }, ({ port }) => {
  process.stdout.write(`odo API on http://localhost:${port}\n`);
});
