import type { LatLon, LocalForecast, RideWishes } from '@odo/contract';
import { UNCALIBRATED, distanceBetween, trackLength } from '@odo/engine';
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

const sources: Sources = {
  findLines: async (places) => places.slice(1).map((to, index) => legBetween(places[index] ?? to, to)),
  findWays: async ({ points }) => ({
    lights: [],
    ways: points.slice(1).map(() => ({ highway: 'tertiary', surface: 'asphalt' })),
  }),
  isInLake: async () => false,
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
