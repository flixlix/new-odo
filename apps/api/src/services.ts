import type { TerrainFinder } from '@odo/engine';

import { createTitleWriter } from './upstream/ai-gateway.ts';
import type { TitleAccess, TitleWriter } from './upstream/ai-gateway.ts';
import { createBrouter } from './upstream/brouter.ts';
import type { RouteEngineFor } from './upstream/brouter.ts';
import type { Fetch } from './upstream/http.ts';
import { createLand } from './upstream/land.ts';
import type { LandFinder } from './upstream/land.ts';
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
  readonly aiGateway: string;
  readonly brouter: string;
  readonly houses: string;
  readonly openMeteo: string;
  readonly overpass: string;
  readonly photon: string;
  readonly rideWithGps: string;
  readonly terrain: string;
  readonly trees: string;
  readonly wikimedia: string;
};

export const PUBLIC_SERVICES: ServiceUrls = {
  aiGateway: 'https://ai-gateway.vercel.sh',
  brouter: 'https://brouter.de',
  // The map that the apps draw also knows where houses are, and how high some of them.
  houses: 'https://tiles.openfreemap.org/planet',
  openMeteo: 'https://api.open-meteo.com',
  // Knows Europe only, but is open to apps, unlike overpass-api.de, which also turns away cloud servers.
  overpass: 'https://ovp.dresel.systems',
  photon: 'https://photon.komoot.io',
  rideWithGps: 'https://ridewithgps.com',
  // https://registry.opendata.aws/terrain-tiles. Its copy in Frankfurt turns everyone away.
  terrain: 'https://s3.amazonaws.com/elevation-tiles-prod',
  // The height of every tree, by Meta and WRI: https://registry.opendata.aws/dataforgood-fb-forestsv2
  trees: 'https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3/chm',
  wikimedia: 'https://commons.wikimedia.org',
};

export type Services = {
  readonly engineFor: RouteEngineFor;
  readonly weather: WeatherSource;
  /** What can stand between a rider and the sun. */
  readonly land: LandFinder;
  readonly map: Overpass;
  readonly places: Places;
  readonly photos: PhotoSource;
  /** The way to bike computers, or `null` without access to it. */
  readonly rideWithGps: RideWithGps | null;
  readonly terrain: TerrainFinder;
  /** Writes titles, or `null` without access to a model. */
  readonly titles: TitleWriter | null;
};

/** What the services that know odo ask for. Without it they are left out. */
export type Access = { readonly rideWithGps: RideWithGpsAccess | null; readonly titles: TitleAccess | null };

export const createServices = (
  urls: ServiceUrls,
  access: Access,
  fetch: Fetch,
  now: () => number,
): Services => ({
  engineFor: createBrouter(urls.brouter, fetch),
  land: createLand(urls, fetch, now),
  map: createOverpass(urls.overpass, fetch, now),
  photos: createWikimedia(urls.wikimedia, fetch, now),
  places: createPhoton(urls.photon, fetch),
  rideWithGps:
    access.rideWithGps === null ? null : createRideWithGps(urls.rideWithGps, access.rideWithGps, fetch),
  terrain: createTerrain(urls.terrain, fetch, now),
  titles: access.titles === null ? null : createTitleWriter(urls.aiGateway, access.titles, fetch),
  weather: createOpenMeteo(urls.openMeteo, fetch, now),
});
