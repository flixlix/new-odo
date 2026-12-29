import type { TerrainFinder } from '@odo/engine';

import { createBrouter } from './upstream/brouter.ts';
import type { RouteEngineFor } from './upstream/brouter.ts';
import type { Fetch } from './upstream/http.ts';
import { createOpenMeteo } from './upstream/open-meteo.ts';
import type { WeatherSource } from './upstream/open-meteo.ts';
import { createOverpass } from './upstream/overpass.ts';
import type { Overpass } from './upstream/overpass.ts';
import { createPhoton } from './upstream/photon.ts';
import type { Places } from './upstream/photon.ts';
import { createRideWithGps } from './upstream/ride-with-gps.ts';
import type { RideWithGps, RideWithGpsAccess } from './upstream/ride-with-gps.ts';
import { createTerrain } from './upstream/terrain.ts';
import { createWikimedia } from './upstream/wikimedia.ts';
import type { PhotoSource } from './upstream/wikimedia.ts';

/** Where the open map, routing and weather services live. All of them can be self-hosted. */
export type ServiceUrls = {
  readonly brouter: string;
  readonly openMeteo: string;
  readonly overpass: string;
  readonly photon: string;
  readonly rideWithGps: string;
  readonly terrain: string;
  readonly wikimedia: string;
};

export const PUBLIC_SERVICES: ServiceUrls = {
  brouter: 'https://brouter.de',
  openMeteo: 'https://api.open-meteo.com',
  // Knows Europe only, but is open to apps, unlike overpass-api.de, which also turns away cloud servers.
  overpass: 'https://ovp.dresel.systems',
  photon: 'https://photon.komoot.io',
  rideWithGps: 'https://ridewithgps.com',
  // https://registry.opendata.aws/terrain-tiles. Its copy in Frankfurt turns everyone away.
  terrain: 'https://s3.amazonaws.com/elevation-tiles-prod',
  wikimedia: 'https://commons.wikimedia.org',
};

export type Services = {
  readonly engineFor: RouteEngineFor;
  readonly weather: WeatherSource;
  readonly map: Overpass;
  readonly places: Places;
  readonly photos: PhotoSource;
  /** The way to bike computers, or `null` without access to it. */
  readonly rideWithGps: RideWithGps | null;
  readonly terrain: TerrainFinder;
};

export const createServices = (
  urls: ServiceUrls,
  access: RideWithGpsAccess | null,
  fetch: Fetch,
  now: () => number,
): Services => ({
  engineFor: createBrouter(urls.brouter, fetch),
  map: createOverpass(urls.overpass, fetch, now),
  photos: createWikimedia(urls.wikimedia, fetch, now),
  places: createPhoton(urls.photon, fetch),
  rideWithGps: access === null ? null : createRideWithGps(urls.rideWithGps, access, fetch),
  terrain: createTerrain(urls.terrain, fetch, now),
  weather: createOpenMeteo(urls.openMeteo, fetch, now),
});
