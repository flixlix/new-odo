import process from 'node:process';

import { serve } from '@hono/node-server';

import { createFakeUpstreams } from './fake-upstreams.ts';

serve({ fetch: createFakeUpstreams().fetch, port: Number(process.env['PORT'] ?? 8788) }, ({ port }) => {
  process.stdout.write(`Fake map, routing and weather services on http://localhost:${port}\n`);
});
