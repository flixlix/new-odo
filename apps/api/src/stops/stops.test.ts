import type { Place } from '@odo/contract';
import { connectLocal } from '@odo/db/local';
import { describe, expect, it } from 'vite-plus/test';

import { createStopFinder } from './find.ts';
import { readStop } from './read.ts';
import type { StopRow } from './read.ts';
import { replaceStops } from './replace.ts';

const START = { lat: 47.75, lon: 9 };

const line = (properties: Record<string, string>, coordinates: unknown = [9, 47.75]): string =>
  `\u001E${JSON.stringify({ geometry: { coordinates, type: 'Any' }, properties, type: 'Feature' })}`;

const stopAt = (kind: StopRow['kind'], lat: number, lon: number, name: string | null = null): StopRow => ({
  kind,
  lat,
  lon,
  name,
});

const overpass = async (): Promise<Place[]> => [{ ...START, label: 'From Overpass' }];

describe('reading stops from the map', () => {
  it('knows what a ride can stop at', () => {
    const kinds = [
      { amenity: 'cafe', name: 'Seeblick' },
      { amenity: 'drinking_water' },
      { access: 'yes', natural: 'beach' },
      { man_made: 'tower', 'tower:type': 'observation' },
    ].map((tags) => readStop(line(tags))?.kind);

    expect(kinds).toStrictEqual(['cafe', 'water', 'swim', 'viewpoint']);
  });

  it('leaves out cafés without a name, private places and other towers', () => {
    const stops = [
      { amenity: 'cafe' },
      { access: 'private', natural: 'beach' },
      { man_made: 'tower', 'tower:type': 'communication' },
    ].map((tags) => readStop(line(tags)));

    expect(stops).toStrictEqual([null, null, null]);
  });

  it('puts an area where its middle is', () => {
    const ring = [
      [9, 47],
      [9.5, 47],
      [9.5, 47.5],
      [9, 47],
    ];

    expect(readStop(line({ leisure: 'swimming_area' }, [[ring]]))).toStrictEqual(stopAt('swim', 47.25, 9.25));
  });
});

describe('stops in the database', { timeout: 30_000 }, () => {
  it('finds those of one kind nearby, and asks Overpass only before the first load', async () => {
    const database = await connectLocal(null);
    const find = createStopFinder(database, overpass);

    await expect(find('water', START, 5000)).resolves.toStrictEqual([{ ...START, label: 'From Overpass' }]);

    await replaceStops(database, [
      stopAt('water', 47.75, 9.03125),
      stopAt('cafe', 47.75, 9.03125, 'Seeblick'),
      stopAt('water', 47.75, 9.5),
    ]);

    await expect(find('water', START, 5000)).resolves.toStrictEqual([
      { label: 'the Fountain', lat: 47.75, lon: 9.03125 },
    ]);
    await expect(find('cafe', START, 5000)).resolves.toStrictEqual([
      { label: 'Seeblick', lat: 47.75, lon: 9.03125 },
    ]);
    await expect(find('swim', START, 5000)).resolves.toStrictEqual([]);
  });

  it('writes only what changed, and refuses a file that lost most stops', async () => {
    const database = await connectLocal(null);
    const [first, second, third, fourth] = [47.1, 47.2, 47.3, 47.4].map((lat) => stopAt('water', lat, 9.1));
    if (first === undefined || second === undefined || third === undefined || fourth === undefined) {
      throw new Error('Four places make four stops');
    }

    await expect(replaceStops(database, [first, second, third, third])).resolves.toStrictEqual({
      added: 3,
      removed: 0,
      total: 3,
    });
    await expect(replaceStops(database, [second, third, fourth])).resolves.toStrictEqual({
      added: 1,
      removed: 1,
      total: 3,
    });
    await expect(replaceStops(database, [first])).rejects.toThrow('Only 1 stops to replace 3');
  });
});
