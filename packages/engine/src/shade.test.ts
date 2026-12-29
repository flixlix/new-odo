import type { TrackPoint } from '@odo/contract';
import { describe, expect, it } from 'vite-plus/test';

import { onMap } from './mercator.ts';
import { describeLight, looksAlong, sunAt } from './shade.ts';
import type { Land } from './shade.ts';

const LAKE = { lat: 47.74, lon: 8.97 };
/** Noon in summer time, with the sun almost in the south. */
const NOON = Date.parse('2026-06-21T11:25:00Z');
const flat: Land = { ground: () => 400, houses: () => 0, trees: () => 0 };

/** A kilometre straight to the east. */
const track: readonly TrackPoint[] = [
  [LAKE.lon, LAKE.lat, 400, 0],
  [LAKE.lon + 0.01336, LAKE.lat, 400, 1000],
];
const lightOn = (land: Land, start: number): string[] => {
  const moving = { distance: 1000, duration: 180, start };
  return describeLight(looksAlong(track, moving), land, moving).spans.map(({ kind }) => kind);
};

describe('sun and shade', () => {
  it('knows where the sun stands', () => {
    // At the solstice the sun is 23.44 degrees north of the equator.
    const noon = sunAt(LAKE, NOON);

    expect(noon.altitude).toBeCloseTo(90 - LAKE.lat + 23.44, 0);
    expect(noon.bearing).toBeCloseTo(180, -1);
    expect(sunAt(LAKE, Date.parse('2026-06-21T05:00:00Z')).bearing).toBeLessThan(90);
    expect(sunAt(LAKE, Date.parse('2026-06-21T23:00:00Z')).altitude).toBeLessThan(0);
  });

  it('puts a rider under trees into the shade, and one in the open into the sun', () => {
    expect(lightOn(flat, NOON)).toStrictEqual(['sun']);
    expect(lightOn({ ...flat, trees: () => 12 }, NOON)).toStrictEqual(['shade']);
  });

  it('casts the shadow of a row of houses away from the sun, and further when it is low', () => {
    const { y } = onMap(LAKE);
    const metre = 1 / (40_075_016.7 * Math.cos((LAKE.lat * Math.PI) / 180));
    const housesTo = (side: number): Land => ({
      ...flat,
      houses: (_, south) => (Math.abs(south - (y + side * 25 * metre)) < 5 * metre ? 10 : 0),
    });
    const winter = Date.parse('2026-12-21T11:25:00Z');

    expect(lightOn(housesTo(1), NOON)).toStrictEqual(['sun']);
    expect(lightOn(housesTo(1), winter)).toStrictEqual(['shade']);
    expect(lightOn(housesTo(-1), winter)).toStrictEqual(['sun']);
  });

  it('lets a mountain hide the evening sun', () => {
    const { x } = onMap(LAKE);
    const ground = (east: number): number => (east < x - 0.0001 ? 1400 : 400);
    const evening = Date.parse('2026-06-21T18:00:00Z');

    expect(lightOn(flat, evening)).toStrictEqual(['sun']);
    expect(lightOn({ ...flat, ground }, evening)).toStrictEqual(['shade']);
  });

  it('knows that nights have no shade', () => {
    expect(lightOn({ ...flat, trees: () => 12 }, Date.parse('2026-06-21T23:00:00Z'))).toStrictEqual(['dark']);
  });
});
