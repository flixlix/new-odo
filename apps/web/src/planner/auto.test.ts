import type { LatLon, LocalForecast, RideWishes } from '@odo/contract';
import { UNCALIBRATED, distanceBetween, overlapShare, trackLength } from '@odo/engine';
import type { RiderModel } from '@odo/engine';
import { describe, expect, it } from 'vite-plus/test';

import { findLoops, withPins } from './auto.ts';
import type { LoopAsk, Sources } from './auto.ts';
import { joinLegs, planFromLoop } from './lines.ts';
import { EMPTY, addPoint, isLoop } from './plan.ts';
import type { LegLine } from './valhalla.ts';

const START = { lat: 47.99, lon: 7.85 };
const NOON = Date.parse('2026-05-09T10:00:00Z');

const wishes: RideWishes = {
  bike: null,
  direction: 'any',
  elevation: 'flat',
  length: { by: 'distance', km: 40 },
  quiet: false,
  stop: 'none',
  surface: 'paved',
};
const rider: RiderModel = {
  bike: 'road',
  calibration: UNCALIBRATED,
  level: 'intermediate',
  pace: 1,
  usualMinutes: 120,
};

const windFrom = (degrees: number): LocalForecast => ({
  hours: Array.from({ length: 12 }, (_, hour) => ({
    cloudCover: 0,
    code: 0,
    gusts: 30,
    night: false,
    rain: 0,
    rainChance: 0,
    temperature: 18,
    time: NOON + hour * 3_600_000,
    windFrom: degrees,
    windSpeed: 25,
  })),
  sunrises: [],
  sunsets: [],
});

/** Roads that zigzag, so that they are a third longer than the straight line. */
const legBetween = (from: LatLon, to: LatLon): LegLine => ({
  junctions: [],
  points: Array.from({ length: 41 }, (_, index) => {
    const share = index / 40;
    const aside = index % 2 === 0 ? 0 : 0.44 / 40;
    return {
      elevation: 200,
      lat: from.lat + (to.lat - from.lat) * share + (to.lon - from.lon) * aside * 0.67,
      lon: from.lon + (to.lon - from.lon) * share - ((to.lat - from.lat) * aside) / 0.67,
    };
  }),
});

const PLAIN = { forest: false, lake: false, shore: false, town: false };

const sources: Sources = {
  findLines: async (places) => places.slice(1).map((to, index) => legBetween(places[index] ?? to, to)),
  findWays: async ({ points }) => ({
    lights: [],
    ways: points.slice(1).map(() => ({ highway: 'tertiary', surface: 'asphalt' })),
  }),
  landAt: async () => PLAIN,
};

const ask: LoopAsk = {
  forecast: windFrom(270),
  pins: [START],
  rider,
  seed: 5,
  start: NOON,
  tastes: ['wind'],
  wishes,
};

const corner = (lat: number, lon: number): LatLon & { pinned: boolean } => ({ lat, lon, pinned: false });

/** A river from north to south, west of the start. */
const isShore = (lon: number): boolean => Math.abs(lon - START.lon + 0.08) < 0.01;

/** A lake east of the start, too wide to see the other side. */
const isLake = (lon: number): boolean => lon > START.lon + 0.04;

describe('automatic loops', () => {
  it('has the wind in the face first and in the back on the way home', async () => {
    const loops = await findLoops(ask, sources);

    expect(loops.length).toBeGreaterThan(1);
    expect(loops[0]?.outlook?.homeward ?? 0).toBeGreaterThan(8);
  });

  it('turns with the wind', async () => {
    const [west] = await findLoops(ask, sources);
    const [east] = await findLoops({ ...ask, forecast: windFrom(90) }, sources);
    const sideOf = (loop: typeof west): number =>
      (loop?.track[Math.floor((loop.track.length * 3) / 8)]?.[0] ?? 0) - START.lon;

    expect(sideOf(west)).toBeLessThan(0);
    expect(sideOf(east)).toBeGreaterThan(0);
  });

  it('is about as long as asked for, and closed', async () => {
    const [best] = await findLoops(ask, sources);
    const track = best?.track ?? [];

    expect(trackLength(track) / 40_000).toBeGreaterThan(0.88);
    expect(trackLength(track) / 40_000).toBeLessThan(1.12);
  });

  it('leads past every place of the rider, and gives points that can be moved', async () => {
    const lake = { label: 'Lake', lat: 48.03, lon: 7.95 };
    const before = addPoint(addPoint(EMPTY, START, 'road'), lake, 'road');
    const [best] = await findLoops({ ...ask, pins: [START, lake] }, sources);
    const plan = best === undefined ? EMPTY : planFromLoop(best, before);

    expect(isLoop(plan)).toBe(true);
    expect(plan.points.some(({ label }) => label === 'Lake')).toBe(true);
    expect(plan.points.some(({ loose }) => loose === true)).toBe(true);
    expect(plan.legs).toHaveLength(plan.points.length - 1);

    const { raw } = joinLegs(
      plan.legs.flatMap((leg) => (leg.mode === 'kept' ? [{ ...leg.kept, known: null }] : [])),
    );

    expect(Math.min(...raw.points.map((point) => distanceBetween(point, lake)))).toBeLessThan(50);
  });

  it('goes where the water is for those who ask for it', async () => {
    // A river from north to south, east of the start.
    const river: Sources = {
      ...sources,
      findWays: async ({ points }) => ({
        lights: [],
        ways: points.slice(1).map(({ lon }) => ({
          highway: 'tertiary',
          surface: 'asphalt',
          ...(Math.abs(lon - START.lon - 0.08) < 0.01 ? { estimated_river_class: '5' } : {}),
        })),
      }),
      landAt: async ({ lon }) => ({ ...PLAIN, shore: Math.abs(lon - START.lon - 0.08) < 0.01 }),
    };
    const calm = { ...ask, forecast: null, tastes: [] };
    const [any] = await findLoops(calm, sources);
    const [best] = await findLoops({ ...calm, tastes: ['water'] }, river);
    const shareOf = (loop: typeof best): number =>
      (loop?.track ?? []).filter(([lon]) => Math.abs(lon - START.lon - 0.08) < 0.02).length /
      (loop?.track.length ?? 1);

    expect(shareOf(best)).toBeGreaterThan(0.2);
    expect(shareOf(best)).toBeGreaterThan(shareOf(any) * 1.5);
  });

  it('puts the water before the wind for those who ask for both', async () => {
    // The wind from the east asks for the other side.
    const river: Sources = {
      ...sources,
      findWays: async ({ points }) => ({
        lights: [],
        ways: points.slice(1).map(({ lon }) => ({
          highway: 'tertiary',
          surface: 'asphalt',
          ...(isShore(lon) ? { estimated_river_class: '5' } : {}),
        })),
      }),
      landAt: async ({ lon }) => ({ ...PLAIN, shore: isShore(lon) }),
    };
    const loops = await findLoops({ ...ask, forecast: windFrom(90), tastes: ['wind', 'water'] }, river);
    const wet = loops.map(({ merits }) => merits.water);

    expect(wet[0]).toBeGreaterThan(0.2);
    expect(wet[0]).toBeGreaterThanOrEqual(Math.max(...wet) - 0.1);
  });

  it('stays on this side of a lake', async () => {
    // The only way over it is a ferry.
    const lake: Sources = {
      ...sources,
      findWays: async ({ points }) => ({
        lights: [],
        ways: points
          .slice(1)
          .map(({ lon }) => (isLake(lon) ? { route: 'ferry' } : { highway: 'tertiary', surface: 'asphalt' })),
      }),
      landAt: async ({ lon }) => ({
        ...PLAIN,
        lake: isLake(lon),
        shore: Math.abs(lon - START.lon - 0.04) < 0.01,
      }),
    };
    const loops = await findLoops({ ...ask, forecast: windFrom(90), tastes: ['wind', 'water'] }, lake);

    expect(loops.filter(({ track }) => track.some(([lon]) => isLake(lon)))).toHaveLength(0);
  });

  it('rides through the woods for those who ask for shade', async () => {
    // Woods in patches of about three kilometres.
    const woods: Sources = {
      ...sources,
      landAt: async ({ lat, lon }) => ({
        ...PLAIN,
        forest: Math.floor(lat * 25) % 2 === 0 && Math.floor(lon * 25) % 2 === 0,
      }),
    };
    const [best] = await findLoops({ ...ask, forecast: null, tastes: ['shade'] }, woods);
    const corners = (best?.holds ?? []).filter(({ pinned }) => !pinned);
    const shaded = await Promise.all(corners.map(woods.landAt));

    expect(corners.length).toBeGreaterThan(0);
    expect(shaded.every(({ forest }) => forest)).toBe(true);
  });

  it('puts the loop with the most gravel first for those who ask for it', async () => {
    // Gravel in the west only.
    const tracks: Sources = {
      ...sources,
      findWays: async ({ points }) => ({
        lights: [],
        ways: points
          .slice(1)
          .map(({ lon }) =>
            lon < START.lon - 0.02
              ? { highway: 'track', surface: 'gravel' }
              : { highway: 'tertiary', surface: 'asphalt' },
          ),
      }),
    };
    const loops = await findLoops(
      { ...ask, forecast: null, tastes: [], wishes: { ...wishes, surface: 'unpaved' } },
      tracks,
    );
    const shares = loops.map(
      ({ track }) => track.filter(([lon]) => lon < START.lon - 0.02).length / track.length,
    );

    expect(loops.length).toBeGreaterThan(1);
    expect(shares[0]).toBeGreaterThan(0.2);
    expect(shares[0]).toBeGreaterThanOrEqual(Math.max(...shares) - 0.05);
  });

  it('does not ride out to a corner and back on the same road', async () => {
    const dead: Sources = {
      ...sources,
      // Every leg begins and ends with the same two kilometres into a dead end, a little beside each other.
      findLines: async (places) =>
        places.slice(1).map((to, index) => {
          const from = places[index] ?? to;
          const [out, back] = [from, to].map(({ lat, lon }) => ({ lat: lat + 0.02, lon }));
          const line = legBetween(out ?? from, back ?? to);
          const stub = Array.from({ length: 21 }, (_, step) => step * 0.001);
          return {
            ...line,
            points: [
              ...stub.map((lat) => ({ elevation: 200, lat: from.lat + lat, lon: from.lon + 0.0001 })),
              ...line.points,
              ...stub.map((lat) => ({ elevation: 200, lat: to.lat + 0.02 - lat, lon: to.lon - 0.0001 })),
            ],
          };
        }),
    };
    const [best] = await findLoops(ask, dead);

    // Two kilometres out and back at each of three corners would be more than a quarter of the ride.
    expect(best?.holds.some(({ pinned }) => !pinned)).toBe(true);
    expect(overlapShare(best?.track ?? [])).toBeLessThan(0.1);
  });

  it('keeps the places of the rider in order', () => {
    const loop = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1), corner(0, 0)];
    const places = withPins(loop, [
      { lat: 0.5, lon: 0 },
      { lat: 0.5, lon: 1 },
    ]);

    expect(places.map(({ pinned }) => pinned)).toStrictEqual([false, true, false, false, true, false, false]);
  });

  it('says so when no road leads anywhere', async () => {
    const nowhere: Sources = {
      ...sources,
      findLines: async () => {
        throw new Error('no way');
      },
    };

    await expect(findLoops(ask, nowhere)).rejects.toThrow('odo found no loop here');
  });
});
