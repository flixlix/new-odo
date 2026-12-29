import { describe, expect, it } from 'vite-plus/test';

import { createFakeLand } from '#api/testing/fake-land.ts';

import { createHouses } from './houses.ts';
import { createClient } from './http.ts';

describe('the houses of the map', () => {
  it('stand where the map has them, with their height, and nowhere else', async () => {
    const land = createFakeLand();
    const client = createClient({
      fetch: async (url, init) => land.request(url, init),
      parallel: 1,
      service: 'Houses',
      timeout: 1000,
    });
    const houses = await createHouses('http://land.test/houses', client, Date.now)(8602, 5705);
    const middle = 1500 / 4096;

    expect(houses(middle, middle)).toBe(12);
    expect([
      houses(0.2, middle),
      houses(0.6, middle),
      houses(middle, 0.2),
      houses(middle, 0.6),
    ]).toStrictEqual([0, 0, 0, 0]);
  });
});
