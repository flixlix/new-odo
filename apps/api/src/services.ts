import type { HeightFinder } from '@odo/engine';

import { createBrouter } from './upstream/brouter.ts';
import type { RouteEngineFor } from './upstream/brouter.ts';
import type { Fetch } from './upstream/http.ts';
import { createHeights, createOpenMeteo } from './upstream/open-meteo.ts';
import type { WeatherSource } from './upstream/open-meteo.ts';
import { createOverpass } from './upstream/overpass.ts';
import type { Overpass } from './upstream/overpass.ts';
import { createPhoton } from './upstream/photon.ts';
import type { Places } from './upstream/photon.ts';
import { createWikimedia } from './upstream/wikimedia.ts';
import type { PhotoSource } from './upstream/wikimedia.ts';

/** Where the open map, routing and weather services live. All of them can be self-hosted. */
export type ServiceUrls = {
  readonly brouter: string;
  readonly openMeteo: string;
  readonly overpass: string;
  readonly photon: string;
  readonly wikimedia: string;
};

export const PUBLIC_SERVICES: ServiceUrls = {
  brouter: 'https://brouter.de',
  openMeteo: 'https://api.open-meteo.com',
  // Knows Europe only, but is open to apps, unlike overpass-api.de, which also turns away cloud servers.
  overpass: 'https://ovp.dresel.systems',
  photon: 'https://photon.komoot.io',
  wikimedia: 'https://commons.wikimedia.org',
};

export type Services = {
  readonly engineFor: RouteEngineFor;
  readonly heights: HeightFinder;
  readonly weather: WeatherSource;
  readonly map: Overpass;
  readonly places: Places;
  readonly photos: PhotoSource;
};

export const createServices = (urls: ServiceUrls, fetch: Fetch, now: () => number): Services => ({
  engineFor: createBrouter(urls.brouter, fetch),
  heights: createHeights(urls.openMeteo, fetch, now),
  map: createOverpass(urls.overpass, fetch, now),
  photos: createWikimedia(urls.wikimedia, fetch, now),
  places: createPhoton(urls.photon, fetch),
  weather: createOpenMeteo(urls.openMeteo, fetch, now),
});
