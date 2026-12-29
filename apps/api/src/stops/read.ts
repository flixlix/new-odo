import type { Stop } from '@odo/contract';
import type { stop } from '@odo/db';
import { z } from 'zod';

type Kind = Exclude<Stop, 'none'>;
export type StopRow = typeof stop.$inferInsert;

/** One line of `osmium export --output-format=geojsonseq`. */
const Feature = z.object({
  geometry: z.object({ coordinates: z.unknown() }),
  properties: z.record(z.string(), z.string()),
});

const CAFES = new Set(['biergarten', 'cafe', 'ice_cream']);
const SWIMS = new Set(['bathing_place', 'beach_resort', 'swimming_area']);

const kindOf = (tags: Readonly<Record<string, string>>): Kind | null => {
  const { amenity = '', leisure = '', name = '' } = tags;
  if (tags['access'] === 'private' || tags['access'] === 'no') {
    return null;
  }
  if (CAFES.has(amenity) && name.trim() !== '') {
    return 'cafe';
  }
  if (amenity === 'drinking_water') {
    return 'water';
  }
  if (SWIMS.has(leisure) || tags['natural'] === 'beach') {
    return 'swim';
  }
  const tower = tags['man_made'] === 'tower' && tags['tower:type'] === 'observation';
  return tower || tags['tourism'] === 'viewpoint' ? 'viewpoint' : null;
};

const Position = z.tuple([z.number(), z.number()]).rest(z.number());

/** Every corner of a point, line or area, however deep GeoJSON nests them. */
const positionsIn = (coordinates: unknown): [number, number][] => {
  const position = Position.safeParse(coordinates);
  if (position.success) {
    return [[position.data[0], position.data[1]]];
  }
  return Array.isArray(coordinates) ? coordinates.flatMap(positionsIn) : [];
};

const middleOf = (values: readonly number[]): number => {
  let [least, most] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const value of values) {
    least = Math.min(least, value);
    most = Math.max(most, value);
  }
  return Math.fround((least + most) / 2);
};

/** The stop a line of the export describes, or null if a ride would not stop there. */
export const readStop = (line: string): StopRow | null => {
  // Each line may start with a record separator.
  const { geometry, properties } = Feature.parse(JSON.parse(line.slice(line.indexOf('{'))));
  const kind = kindOf(properties);
  const positions = kind === null ? [] : positionsIn(geometry.coordinates);
  if (kind === null || positions.length === 0) {
    return null;
  }
  const name = (properties['name'] ?? '').trim().slice(0, 60);
  return {
    kind,
    lat: middleOf(positions.map(([, lat]) => lat)),
    lon: middleOf(positions.map(([lon]) => lon)),
    name: name === '' ? null : name,
  };
};
