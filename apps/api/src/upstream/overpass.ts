import type { LatLon, Place, Stop, TrackPoint } from '@odo/contract';
import { destination, nearestOnTrack, pointAt, trackLength } from '@odo/engine';
import type { RouteHazard, StopFinder } from '@odo/engine';
import { z } from 'zod';

import { createClient } from './http.ts';
import type { Fetch } from './http.ts';
import { remember } from './remember.ts';

const Element = z.object({
  lat: z.number().optional(),
  lon: z.number().optional(),
  center: z.object({ lat: z.number(), lon: z.number() }).optional(),
  tags: z.record(z.string(), z.string()).default({}),
});
const Answer = z.object({ elements: z.array(Element) });

const FILTERS: Readonly<Record<Exclude<Stop, 'none'>, readonly string[]>> = {
  cafe: ['["amenity"="cafe"]["name"]', '["amenity"="biergarten"]["name"]', '["amenity"="ice_cream"]["name"]'],
  swim: [
    '["leisure"="swimming_area"]',
    '["leisure"="bathing_place"]',
    '["natural"="beach"]["access"!="private"]',
    '["leisure"="beach_resort"]',
  ],
  viewpoint: ['["tourism"="viewpoint"]', '["man_made"="tower"]["tower:type"="observation"]'],
  water: ['["amenity"="drinking_water"]'],
};

/** What to call a place nobody has named on the map. */
const UNNAMED: Readonly<Record<Exclude<Stop, 'none'>, string>> = {
  cafe: 'the Café',
  swim: 'the Lake',
  viewpoint: 'the Viewpoint',
  water: 'the Fountain',
};

const positionOf = (element: z.infer<typeof Element>): LatLon | null => {
  if (element.center !== undefined) {
    return element.center;
  }
  return element.lat === undefined || element.lon === undefined
    ? null
    : { lat: element.lat, lon: element.lon };
};

export type Overpass = {
  readonly findStops: StopFinder;
  readonly findConstruction: (key: string, track: readonly TrackPoint[]) => Promise<readonly RouteHazard[]>;
};

export const createOverpass = (base: string, fetch: Fetch, now: () => number): Overpass => {
  // A ride can do without a stop, so riders do not wait long for a busy server.
  const client = createClient({ fetch, parallel: 2, service: 'Overpass', timeout: 10_000 });
  const url = new URL('/api/interpreter', base);
  const stops = remember<Place[]>(24 * 60, now);
  const works = remember<RouteHazard[]>(6 * 60, now);
  const query = async (text: string): Promise<z.infer<typeof Answer>> =>
    client.post(url, new URLSearchParams({ data: `[out:json][timeout:10];${text}` }), Answer);

  return {
    findConstruction: async (key, track) =>
      works(key, async () => {
        const distance = trackLength(track);
        const count = Math.min(120, Math.max(2, Math.round(distance / 400)));
        // Leaves out both ends, as they give away where the rider lives.
        const line = Array.from({ length: count }, (_, index) => {
          const [lon, lat] = pointAt(track, (distance * (index + 1)) / (count + 1));
          return `${lat.toFixed(5)},${lon.toFixed(5)}`;
        }).join(',');
        const { elements } = await query(
          `way["highway"="construction"](around:20,${line});out center tags 20;`,
        );
        return elements.flatMap((element) => {
          const position = positionOf(element);
          const near = position === null ? null : nearestOnTrack(track, position);
          return near === null || near.offset > 80
            ? []
            : [
                {
                  from: Math.max(0, near.at - 100),
                  kind: 'construction' as const,
                  note: element.tags['name'] ?? '',
                  to: Math.min(distance, near.at + 100),
                },
              ];
        });
      }),
    findStops: async (kind, around, radius) => {
      // About a kilometre is exact enough, and does not give away where the rider lives.
      // A box, because the server takes many times longer to look around a point.
      const [south, west] = [destination(around, 180, radius).lat, destination(around, 270, radius).lon];
      const [north, east] = [destination(around, 0, radius).lat, destination(around, 90, radius).lon];
      const area = `(${[south, west, north, east].map((degrees) => degrees.toFixed(2)).join(',')})`;
      return stops(`${kind}${area}`, async () => {
        const parts = FILTERS[kind].map((filter) => `nwr${filter}${area};`).join('');
        const { elements } = await query(`(${parts});out center tags 300;`);
        return elements.flatMap((element) => {
          const position = positionOf(element);
          const label = (element.tags['name'] ?? UNNAMED[kind]).slice(0, 60);
          return position === null ? [] : [{ ...position, label }];
        });
      });
    },
  };
};
