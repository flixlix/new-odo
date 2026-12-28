import process from 'node:process';
import { setTimeout } from 'node:timers/promises';

import { serve } from '@hono/node-server';

import { createFakeUpstreams } from './fake-upstreams.ts';

/** Milliseconds per route, so that a test can watch the search. The real service is never as quick as this one. */
const delay = Number(process.env['ROUTE_DELAY'] ?? 0);
const upstreams = createFakeUpstreams();

const fetch = async (request: Request): Promise<Response> => {
  if (new URL(request.url).pathname === '/brouter') {
    await setTimeout(delay);
  }
  return upstreams.fetch(request);
};

serve({ fetch, port: Number(process.env['PORT'] ?? 8788) }, ({ port }) => {
  process.stdout.write(`Fake map, routing and weather services on http://localhost:${port}\n`);
});
