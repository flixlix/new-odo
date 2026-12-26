import type { LatLon, Place } from '@odo/contract';
import { z } from 'zod';

import { createClient } from './http.ts';
import type { Fetch } from './http.ts';

const Answer = z.object({
  features: z.array(
    z.object({
      geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
      properties: z.object({
        name: z.string().optional(),
        street: z.string().optional(),
        housenumber: z.string().optional(),
        city: z.string().optional(),
        county: z.string().optional(),
        country: z.string().optional(),
      }),
    }),
  ),
});
type Feature = z.infer<typeof Answer>['features'][number];

const toPlace = ({ geometry, properties }: Feature): Place => {
  const { name, street, housenumber, city, county, country } = properties;
  const address = street === undefined ? undefined : [street, housenumber].filter(Boolean).join(' ');
  const parts = [name ?? address, name === undefined ? undefined : address, city ?? county, country];
  const label = [...new Set(parts.filter((part) => part !== undefined && part !== ''))].join(', ');
  const [lon, lat] = geometry.coordinates;
  return { label: label === '' ? 'Unnamed place' : label.slice(0, 200), lat, lon };
};

export type Places = {
  readonly search: (query: string, near: LatLon | null) => Promise<Place[]>;
  readonly reverse: (position: LatLon) => Promise<Place[]>;
};

export const createPhoton = (base: string, fetch: Fetch): Places => {
  const client = createClient({ fetch, parallel: 4, service: 'Photon', timeout: 8000 });
  const ask = async (path: string, values: Readonly<Record<string, string>>): Promise<Place[]> => {
    const url = new URL(path, base);
    url.search = new URLSearchParams(values).toString();
    const { features } = await client.get(url, Answer);
    return features.map(toPlace);
  };
  return {
    reverse: async ({ lat, lon }) => ask('/reverse', { lat: String(lat), limit: '1', lon: String(lon) }),
    search: async (query, near) =>
      ask('/api', {
        limit: '6',
        q: query,
        ...(near === null ? {} : { lat: near.lat.toFixed(2), lon: near.lon.toFixed(2) }),
      }),
  };
};
