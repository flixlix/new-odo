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

describe('a road bike that stays on the road', () => {
  const onRoad = { ...from(9), wishes: { ...wishes, preferRoad: true } };

  it('has ways found by a profile of its own, which is sent when the server does not know it', async () => {
    const known = new Set<string>();
    const asked: string[] = [];
    const engineFor = createBrouter('http://test', async (address, init) => {
      const url = new URL(address);
      if (init?.method === 'POST') {
        const name = url.pathname.split('/').at(-1) ?? '';
        known.add(name);
        asked.push(`send ${name}`);
        return Response.json({ profileid: name });
      }
      const profile = url.searchParams.get('profile') ?? '';
      asked.push(profile);
      const coordinates = [
        [9, 47],
        [9, 47.1],
      ];
      return known.has(profile)
        ? Response.json({ features: [{ geometry: { coordinates }, properties: {} }] })
        : new Response(`profile ${profile}.brf does not exist`, { status: 400 });
    });
    const engine = engineFor('road');
    await engine(onRoad);
    await engine(onRoad);
    const [name = ''] = asked;

    expect(name).toMatch(/^custom_odo/u);
    expect(asked).toStrictEqual([name, `send ${name}`, name, name]);
  });

  it('says so when the server does not take the profile, and does not use the cycle paths instead', async () => {
    const engineFor = createBrouter('http://test', async (_, init) =>
      init?.method === 'POST'
        ? Response.json({ error: 'Profile error: line 7' })
        : new Response('profile x.brf does not exist', { status: 400 }),
    );

    await expect(engineFor('road')(onRoad)).rejects.toThrow('Profile error');
  });

  it('is nothing for other bikes', async () => {
    const profiles: (string | null)[] = [];
    const engineFor = createBrouter('http://test', async (url) => {
      profiles.push(new URL(url).searchParams.get('profile'));
      const coordinates = [
        [9, 47],
        [9, 47.1],
      ];
      return Response.json({ features: [{ geometry: { coordinates }, properties: {} }] });
    });

    await engineFor('gravel')(onRoad);

    expect(profiles).toStrictEqual(['gravel']);
  });
});
