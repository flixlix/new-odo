import { setTimeout } from 'node:timers/promises';

import { z } from 'zod';

import { UpstreamError, createClient } from './http.ts';
import type { Fetch } from './http.ts';

/** Comes from registering odo at https://ridewithgps.com/api/api_clients. */
export type RideWithGpsAccess = { readonly clientId: string; readonly clientSecret: string };

/** An account that riders can link to their Garmin, Wahoo or Hammerhead. Whatever is pinned there goes on to it. */
export type RideWithGps = {
  readonly connectUrl: string;
  readonly connect: (code: string, redirectUri: string) => Promise<string>;
  readonly disconnect: (token: string) => Promise<void>;
  /** Stores a ride there and returns its number. */
  readonly upload: (token: string, name: string, tcx: string) => Promise<number>;
  readonly pin: (token: string, route: number) => Promise<void>;
};

const Token = z.object({ access_token: z.string().min(1) });
const Item = z.object({ item_id: z.number().int().nullish(), item_type: z.string().nullish() });
const Task = z.object({
  task: z.object({
    errors: z.array(Item.extend({ code: z.string(), message: z.string().nullish() })),
    id: z.number().int(),
    items: z.array(Item),
    status: z.string(),
  }),
});
type Task = z.infer<typeof Task>['task'];

const SERVICE = 'Ride with GPS';

/** Milliseconds between two looks at an upload, about 40 seconds in all. */
const LOOKS = [500, 1000, 1500, 2000, 3000, 4000, 6000, 10_000, 12_000];

const bearer = (token: string): { readonly authorization: string } => ({ authorization: `Bearer ${token}` });
const json = (body: unknown): RequestInit => ({
  body: JSON.stringify(body),
  headers: { 'content-type': 'application/json' },
  method: 'POST',
});

/** A ride that is there already counts as an error, which names it. */
const routeOf = ({ errors, items }: Task): number => {
  const known = errors.filter(({ code }) => code === 'duplicate');
  const id = [...items, ...known].find(({ item_type: type }) => type === 'route')?.item_id;
  if (typeof id !== 'number') {
    throw new UpstreamError(SERVICE, null, `no route came of the upload: ${JSON.stringify(errors)}`);
  }
  return id;
};

export const createRideWithGps = (
  base: string,
  { clientId, clientSecret }: RideWithGpsAccess,
  fetch: Fetch,
): RideWithGps => {
  const client = createClient({ fetch, parallel: 4, service: SERVICE, timeout: 15_000 });
  const finished = async (token: string, id: number): Promise<Task> => {
    for (const pause of LOOKS) {
      // Each look has to wait for the one before.
      // oxlint-disable-next-line no-await-in-loop
      await setTimeout(pause);
      // oxlint-disable-next-line no-await-in-loop
      const { task } = await client.call(
        new URL(`/api/v1/tasks/${id}.json`, base),
        { headers: bearer(token) },
        Task,
      );
      if (task.status === 'completed') {
        return task;
      }
    }
    throw new UpstreamError(SERVICE, null, 'the upload took too long');
  };
  const connectUrl = new URL('/oauth/authorize', base);
  connectUrl.search = new URLSearchParams({ client_id: clientId, response_type: 'code' }).toString();
  return {
    connect: async (code, redirectUri) => {
      const { access_token: token } = await client.call(
        new URL('/oauth/token.json', base),
        json({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
        }),
        Token,
      );
      return token;
    },
    connectUrl: connectUrl.href,
    disconnect: async (token) => {
      await client.call(
        new URL('/oauth/revoke.json', base),
        json({ client_id: clientId, client_secret: clientSecret, token }),
        z.unknown(),
      );
    },
    pin: async (token, route) => {
      const items = '/api/v1/collections/pinned/items';
      // Only a new pin sends a ride to the bike computer. Taking off one that is not there does no harm.
      await client.call(
        new URL(`${items}/route/${route}.json`, base),
        { headers: bearer(token), method: 'DELETE' },
        z.unknown(),
      );
      const init = json({ item: { id: route, type: 'route' } });
      await client.call(
        new URL(`${items}.json`, base),
        { ...init, headers: { ...bearer(token), 'content-type': 'application/json' } },
        z.unknown(),
      );
    },
    upload: async (token, name, tcx) => {
      const form = new FormData();
      form.set('file', new File([tcx], 'odo.tcx', { type: 'application/vnd.garmin.tcx+xml' }));
      form.set('name', name);
      const { task } = await client.call(
        new URL('/api/v1/routes', base),
        { body: form, headers: bearer(token), method: 'POST' },
        Task,
      );
      return routeOf(task.status === 'completed' ? task : await finished(token, task.id));
    },
  };
};
