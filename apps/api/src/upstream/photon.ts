import { photonSearch, PhotonAnswer, placesFrom } from '@odo/contract';
import type { LatLon, Place } from '@odo/contract';

import { createClient } from './http.ts';
import type { Fetch } from './http.ts';

export type Places = {
  readonly search: (query: string, near: LatLon | null) => Promise<Place[]>;
  readonly reverse: (position: LatLon) => Promise<Place[]>;
};

export const createPhoton = (base: string, fetch: Fetch): Places => {
  const client = createClient({ fetch, parallel: 4, service: 'Photon', timeout: 8000 });
  const ask = async (url: URL): Promise<Place[]> => placesFrom(await client.get(url, PhotonAnswer));
  return {
    reverse: async ({ lat, lon }) => {
      const url = new URL('/reverse', base);
      url.search = new URLSearchParams({ lat: String(lat), limit: '1', lon: String(lon) }).toString();
      return ask(url);
    },
    search: async (query, near) => ask(photonSearch(base, query, near)),
  };
};
