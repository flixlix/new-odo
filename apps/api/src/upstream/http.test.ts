import { describe, expect, it } from 'vite-plus/test';
import { z } from 'zod';

import { createClient } from './http.ts';

describe('requests to a public service', () => {
  it('go out for the ride that began first', async () => {
    const sent: string[] = [];
    const client = createClient({
      fetch: async (url) => {
        sent.push(new URL(url).pathname);
        return Response.json({});
      },
      parallel: 1,
      service: 'Test',
      timeout: 1000,
    });
    const ask = async (path: string, turn: number): Promise<unknown> =>
      client.get(new URL(path, 'http://test'), z.object({}), turn);

    await Promise.all([ask('/1a', 1), ask('/2a', 2), ask('/2b', 2), ask('/1b', 1)]);

    expect(sent).toStrictEqual(['/1a', '/1b', '/2a', '/2b']);
  });

  it('say why they could not connect', async () => {
    const client = createClient({
      fetch: async () => {
        const refused = Object.assign(new Error('connect ECONNREFUSED 192.0.2.1:443'), {
          code: 'ECONNREFUSED',
        });
        throw new TypeError('fetch failed', { cause: new AggregateError([refused], 'No address answered') });
      },
      parallel: 1,
      service: 'Test',
      timeout: 1000,
    });

    await expect(client.get(new URL('http://test'), z.object({}))).rejects.toThrow(
      /fetch failed.*ECONNREFUSED 192\.0\.2\.1:443/u,
    );
  });
});
