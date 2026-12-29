import { setTimeout } from 'node:timers/promises';

import type { Bike, LatLon, RideWishes } from '@odo/contract';
import { NoRouteError, isFerry, removeSpurs, staysOnRoad } from '@odo/engine';
import type { RawRoute, RouteEngine, WayTags } from '@odo/engine';
import { z } from 'zod';

import { UpstreamError, createClient } from './http.ts';
import type { Client, Fetch } from './http.ts';
import { onRoadProfile } from './on-road.ts';
import type { OwnProfile } from './on-road.ts';

const Answer = z.object({
  features: z
    .array(
      z.object({
        geometry: z.object({ coordinates: z.array(z.array(z.number()).min(2)).min(2) }),
        properties: z.object({
          messages: z.array(z.array(z.string())).default([]),
          /** Index into the coordinates, command, exit number, distance and angle. */
          voicehints: z.array(z.array(z.number())).default([]),
        }),
      }),
    )
    .min(1),
});

const Uploaded = z.object({ error: z.string().optional() });

const FALLBACK = 'trekking';

/** BRouter's own profiles, matched to the bike and what the rider wants under the wheels. */
const profileFor = (bike: Bike, wishes: RideWishes): string => {
  if (bike === 'mountain') {
    return wishes.surface === 'paved' ? FALLBACK : 'mtb';
  }
  if (wishes.surface === 'unpaved' || (bike === 'gravel' && wishes.surface === 'mixed')) {
    return 'gravel';
  }
  if (bike === 'road' || wishes.surface === 'paved') {
    return wishes.quiet ? 'fastbike-lowtraffic' : 'fastbike';
  }
  return wishes.quiet ? 'safety' : FALLBACK;
};

/** Reads `highway=track surface=gravel name=Am See`, where a value may contain spaces. */
const parseTags = (text: string): WayTags => {
  const tags: Record<string, string> = {};
  let key: string | null = null;
  for (const word of text.split(' ')) {
    const split = word.indexOf('=');
    if (split > 0) {
      key = word.slice(0, split);
      tags[key] = word.slice(split + 1);
    } else if (key !== null) {
      tags[key] = `${tags[key] ?? ''} ${word}`;
    }
  }
  return tags;
};

const near = (degrees: number, micro: string | undefined): boolean =>
  Math.abs(degrees * 1e6 - Number(micro)) <= 2;

/** Each message row describes the piece of road that ends at its coordinate. */
const waysOf = (coordinates: readonly (readonly number[])[], messages: readonly string[][]): WayTags[] => {
  const [header = [], ...rows] = messages;
  const column = (name: string): number => header.indexOf(name);
  const [lon, lat, tags] = [column('Longitude'), column('Latitude'), column('WayTags')];
  const ways: WayTags[] = [];
  for (const row of rows) {
    const end = coordinates.findIndex(
      (point, index) => index > ways.length && near(point[0] ?? 0, row[lon]) && near(point[1] ?? 0, row[lat]),
    );
    const parsed = parseTags(row[tags] ?? '');
    while (ways.length < end) {
      ways.push(parsed);
    }
  }
  while (ways.length < coordinates.length - 1) {
    ways.push(ways.at(-1) ?? {});
  }
  return ways;
};

const toRawRoute = (answer: z.infer<typeof Answer>): RawRoute => {
  const [feature] = answer.features;
  if (feature === undefined) {
    throw new NoRouteError('BRouter returned no track');
  }
  const { coordinates } = feature.geometry;
  let elevation = coordinates.find((point) => point[2] !== undefined)?.[2] ?? 0;
  const points = coordinates.map(([lon = 0, lat = 0, height]) => {
    elevation = height ?? elevation;
    return { elevation, lat, lon };
  });
  const { messages, voicehints } = feature.properties;
  const junctions = voicehints.flatMap(([index = 0, , exit = 0]) => {
    const point = points[index];
    return point === undefined
      ? []
      : [{ exit: exit === 0 ? null : Math.abs(exit), lat: point.lat, lon: point.lon }];
  });
  return { junctions, points, ways: waysOf(coordinates, messages) };
};

const place = ({ lat, lon }: LatLon): string => `${lon.toFixed(6)},${lat.toFixed(6)}`;

const isUnroutable = (error: unknown): boolean =>
  error instanceof UpstreamError &&
  /not mapped|no track found|not found in|target island/iu.test(error.message);

/** The public server stops requests at random when it has too many, and turns away who asked a lot. */
const isBusy = (error: unknown): boolean =>
  error instanceof UpstreamError &&
  (error.status === 403 || error.status === 429 || error.message.includes('watchdog'));

const hasNoSuchProfile = (error: unknown): boolean =>
  error instanceof UpstreamError && /profile/iu.test(error.message);

/** Milliseconds to wait before asking a busy server again. The same request often works a moment later. */
const PAUSES: readonly number[] = [500, 2000];

type Ask = { readonly client: Client; readonly url: (profile: string) => URL; readonly turn: number };

/** Asks one profile, and the all-round one when a server does not have it. */
const askWithFallback = async (
  ask: Ask,
  profile: string,
  pauses = PAUSES,
): Promise<z.infer<typeof Answer>> => {
  const { client, turn, url } = ask;
  try {
    return await client.get(url(profile), Answer, turn);
  } catch (error) {
    const [pause, ...later] = pauses;
    if (isBusy(error) && pause !== undefined) {
      await setTimeout(pause);
      return askWithFallback(ask, profile, later);
    }
    if (hasNoSuchProfile(error) && profile !== FALLBACK && !profile.startsWith('custom_')) {
      return client.get(url(FALLBACK), Answer, turn);
    }
    throw error;
  }
};

type Upload = (profile: OwnProfile) => Promise<void>;

/** Sends a profile to the server once, however many rides are waiting for it. */
const uploader = (client: Client, base: string): Upload => {
  const running = new Map<string, Promise<void>>();
  const send = async ({ name, text }: OwnProfile): Promise<void> => {
    const init = { body: text, headers: { 'content-type': 'text/plain' }, method: 'POST' };
    const { error } = await client.call(new URL(`/brouter/profile/${name}`, base), init, Uploaded);
    if (error !== undefined) {
      throw new UpstreamError('BRouter', null, error);
    }
  };
  return async (profile) => {
    const sending = running.get(profile.name) ?? send(profile);
    running.set(profile.name, sending);
    try {
      await sending;
    } finally {
      running.delete(profile.name);
    }
  };
};

/** The server forgets the profiles it was sent after a while, so one that is missing is sent again. */
const askOnRoad = async (ask: Ask, own: OwnProfile, upload: Upload): Promise<z.infer<typeof Answer>> => {
  try {
    return await askWithFallback(ask, own.name);
  } catch (error) {
    if (!hasNoSuchProfile(error)) {
      throw error;
    }
    await upload(own);
    return askWithFallback(ask, own.name);
  }
};

/** `urgent` is for a rider who is out there waiting for a way. */
export type RouteEngineFor = (bike: Bike, urgent?: boolean) => RouteEngine;

export const createBrouter = (base: string, fetch: Fetch): RouteEngineFor => {
  // The public server gets no more done with more requests at once, it only answers each of them later.
  const client = createClient({ fetch, parallel: 2, service: 'BRouter', timeout: 15_000 });
  const upload = uploader(client, base);
  let rides = 0;
  return (bike, urgent = false) => {
    // A ride takes several requests. The one that began first is finished first, or all would finish last.
    rides += 1;
    const turn = urgent ? 0 : rides;
    let ferries = false;
    return async ({ waypoints, wishes, avoid }) => {
      const url = (profile: string): URL => {
        const target = new URL('/brouter', base);
        target.searchParams.set('lonlats', waypoints.map(place).join('|'));
        target.searchParams.set('profile', profile);
        target.searchParams.set('alternativeidx', '0');
        target.searchParams.set('format', 'geojson');
        // A loop is ridden, so around the lake instead of across it.
        target.searchParams.set('profile:allow_ferries', '0');
        // Any turn instruction mode adds the junctions to the answer.
        target.searchParams.set('timode', '2');
        if (avoid !== null) {
          target.searchParams.set('nogos', `${place(avoid)},40`);
        }
        return target;
      };
      try {
        // The gravel profile takes ferries whatever it is told. The all-round one listens, so once a
        // Ride met a ferry, its other loops ask that one right away instead of every time twice.
        const ask = { client, turn, url };
        if (staysOnRoad(bike, wishes)) {
          return toRawRoute(await askOnRoad(ask, onRoadProfile(wishes.quiet), upload));
        }
        const profile = ferries ? FALLBACK : profileFor(bike, wishes);
        const route = toRawRoute(await askWithFallback(ask, profile));
        // Out and back on a ferry only means that a corner of a loop lies on its way. That is cut off later.
        if (profile === FALLBACK || !removeSpurs(route, null).ways.some(isFerry)) {
          return route;
        }
        ferries = true;
        return toRawRoute(await client.get(url(FALLBACK), Answer, turn));
      } catch (error) {
        if (isUnroutable(error)) {
          throw new NoRouteError('There is no road odo knows here', { cause: error });
        }
        throw error;
      }
    };
  };
};
