import type { TrackPoint } from '@odo/contract';
import { describe, expect, it } from 'vite-plus/test';

import {
  calmOf,
  departuresOf,
  hardship,
  meritsOf,
  outlookFor,
  reversedOutlook,
  sceneryOf,
  surroundingsOf,
} from './index.ts';
import type { Line, Moving, WayTags, WeatherHour, WeatherStation } from './index.ts';

const NOON = Date.UTC(2026, 5, 10, 12);
const HOUR = 3_600_000;
const LENGTH = 30_000;

/** Due west for half of the ride, and back. */
const track: readonly TrackPoint[] = Array.from({ length: 61 }, (_, index) => {
  const at = (LENGTH * index) / 60;
  const west = Math.min(at, LENGTH - at);
  return [9 - west / 74_700, 47.85, 400, at];
});
const moving: Moving = { distance: LENGTH, duration: 5400, start: NOON };

const hourAt = (index: number): WeatherHour => ({
  cloudCover: 20,
  code: index >= 6 ? 61 : 0,
  gusts: 40,
  night: false,
  rain: index >= 6 ? 2 : 0,
  rainChance: index >= 6 ? 90 : 0,
  temperature: 18,
  time: NOON + index * HOUR,
  windFrom: 270,
  windSpeed: 25,
});
const stations: readonly WeatherStation[] = [
  { at: 0, hours: Array.from({ length: 12 }, (_, index) => hourAt(index)), sunrises: [], sunsets: [] },
];

const lineWith = (first: WayTags, second: WayTags): Line => ({
  junctions: [],
  track,
  ways: Array.from({ length: 60 }, (_, index) => (index < 30 ? first : second)),
});

describe('the day', () => {
  it('knows headwind first from headwind at the end', () => {
    const out = outlookFor(track, stations, moving);

    expect(out?.homeward).toBeGreaterThan(20);
    // The wind takes more against it than it gives back.
    expect(out?.windCost).toBeGreaterThan(0);
  });

  it('counts the same out and back the other way round', () => {
    expect(reversedOutlook(track, stations, moving)?.homeward).toBeGreaterThan(20);
  });

  it('finds the hours before the rain, as far as the forecast goes', () => {
    const departures = departuresOf(track, stations, moving, { from: NOON, hours: 24 });
    const [best] = departures.toSorted((a, b) => a.hardship - b.hardship);

    expect(departures.length).toBeLessThan(12);
    expect(best?.time).toBeLessThan(NOON + 5 * HOUR);
    expect(departures.at(-1)?.hardship).toBeGreaterThan((best?.hardship ?? 0) + 30);
  });

  it('would rather have the tailwind on the way home', () => {
    const calm = { dark: 0, homeward: 0, rainChance: 0, temperature: 18, wet: 0, windCost: 0 };

    expect(hardship({ ...calm, homeward: 6 })).toBeLessThan(hardship({ ...calm, homeward: -6 }));
  });
});

describe('what is around a rider', () => {
  const lake: WayTags = { estimated_river_class: '5', highway: 'cycleway', surface: 'asphalt' };
  const main: WayTags = { estimated_town_class: '5', highway: 'primary', surface: 'asphalt' };

  it('says what riders see and how much traffic there is', () => {
    expect([sceneryOf(lake), sceneryOf(main)]).toStrictEqual(['water', 'town']);
    expect([calmOf(lake), calmOf(main)]).toStrictEqual(['free', 'busy']);
  });

  it('measures how much of it a ride has', () => {
    const { calm, signed } = surroundingsOf(lineWith(lake, main));
    const nice = meritsOf(lineWith(lake, lake), 0);
    const loud = meritsOf(lineWith(main, main), 40);

    expect(calm).toHaveLength(2);
    expect(signed).toBe(0);
    expect(nice.quiet).toBeGreaterThan(loud.quiet);
    expect(nice.flow).toBeGreaterThan(loud.flow);
    expect(nice.water).toBe(1);
    expect(nice.scenery).toBeGreaterThan(loud.scenery);
  });
});
