import type { RideWishes } from '@odo/contract';
import { describe, expect, it } from 'vite-plus/test';

import { createBrouter } from './brouter.ts';

const wishes: RideWishes = {
  bike: null,
  direction: 'any',
  elevation: 'rolling',
  length: { by: 'distance', km: 40 },
  quiet: true,
  stop: 'none',
  surface: 'mixed',
};

const from = (lon: number): Parameters<ReturnType<ReturnType<typeof createBrouter>>>[0] => ({
  avoid: null,
  waypoints: [{ lat: 47, lon }],
  wishes,
});

describe('the routing queue', () => {
  it('lets a rider who needs a new way pass the rides that are only ideas', async () => {
    const sent: string[] = [];
    const engineFor = createBrouter('http://test', async (url) => {
      sent.push(new URL(url).searchParams.get('lonlats')?.slice(0, 1) ?? '');
      const coordinates = [
        [9, 47],
        [9, 47.1],
      ];
      return Response.json({ features: [{ geometry: { coordinates }, properties: {} }] });
    });
    const idea = engineFor('gravel');
    const ideas = [1, 2, 3, 4, 5].map(async (lon) => idea(from(lon)));

    await Promise.all([...ideas, engineFor('gravel', true)(from(9))]);

    expect(sent).toStrictEqual(['1', '2', '9', '3', '4', '5']);
  });
});

describe('the public routing server', () => {
  it('is asked for all-round ways once the one for the bike took a ferry', async () => {
    const asked: (string | null)[] = [];
    const engineFor = createBrouter('http://test', async (url) => {
      const profile = new URL(url).searchParams.get('profile');
      asked.push(profile);
      const way = profile === 'gravel' ? 'route=ferry' : 'highway=track';
      const messages = [
        ['Longitude', 'Latitude', 'WayTags'],
        ['9000000', '47100000', way],
      ];
      const coordinates = [
        [9, 47],
        [9, 47.1],
      ];
      return Response.json({ features: [{ geometry: { coordinates }, properties: { messages } }] });
    });

    const engine = engineFor('gravel', true);
    const { ways } = await engine(from(9));
    await engine(from(9));

    expect(ways).toStrictEqual([{ highway: 'track' }]);
    expect(asked).toStrictEqual(['gravel', 'trekking', 'trekking']);
  });

  it('is asked for ways without ferries', async () => {
    const ferries: (string | null)[] = [];
    const engineFor = createBrouter('http://test', async (url) => {
      ferries.push(new URL(url).searchParams.get('profile:allow_ferries'));
      const coordinates = [
        [9, 47],
        [9, 47.1],
      ];
      return Response.json({ features: [{ geometry: { coordinates }, properties: {} }] });
    });

    await engineFor('gravel')(from(9));

    expect(ferries).toStrictEqual(['0']);
  });

  it('is asked for the same way again after it stopped a request at random', async () => {
    const profiles: (string | null)[] = [];
    const engineFor = createBrouter('http://test', async (url) => {
      profiles.push(new URL(url).searchParams.get('profile'));
      const coordinates = [
        [9, 47],
        [9, 47.1],
      ];
      return profiles.length === 1
        ? new Response('operation killed by thread-priority-watchdog', { status: 400 })
        : Response.json({ features: [{ geometry: { coordinates }, properties: {} }] });
    });

    await engineFor('gravel')(from(9));

    expect(profiles).toStrictEqual(['gravel', 'gravel']);
  });

  it('is asked again after a pause when it turned a request away', async () => {
    const asked: number[] = [];
    const engineFor = createBrouter('http://test', async () => {
      asked.push(performance.now());
      const coordinates = [
        [9, 47],
        [9, 47.1],
      ];
      return asked.length === 1
        ? new Response('Please, retry later!', { status: 403 })
        : Response.json({ features: [{ geometry: { coordinates }, properties: {} }] });
    });

    await engineFor('gravel')(from(9));

    const [first = 0, second = 0] = asked;

    expect(asked).toHaveLength(2);
    expect(second - first).toBeGreaterThan(400);
  });
});
