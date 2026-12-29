import {
  ApiError,
  BikeComputer,
  Conditions,
  Delivery,
  Photo,
  RideLight,
  Rider,
  Route,
  RouteProfile,
  RouteSummary,
  SEARCH_NEWS,
  SearchNews,
} from '@odo/contract';
import type { Onboarding } from '@odo/contract';
import { connectLocal } from '@odo/db/local';
import { defaultProfiles } from '@odo/engine';
import type { Hono } from 'hono';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { z } from 'zod';

import { createApp } from './app.ts';
import { createAuth } from './auth.ts';
import { createServices } from './services.ts';
import { createFakeUpstreams } from './testing/fake-upstreams.ts';

const START = { lat: 47.8528, lon: 9.0116 };
const NOW = Date.parse('2026-06-24T08:00:00Z');
const RIDE = '2026-06-24T15:05:00+02:00';
const HOST = 'http://localhost:8787';

const answers: Onboarding = {
  averageSpeed: null,
  avoid: ['traffic'],
  bike: 'gravel',
  home: { ...START, label: 'Home' },
  level: 'intermediate',
  priorities: ['nature'],
  usualMinutes: 120,
};

const now = (): number => NOW;

type Works = { readonly map: boolean; readonly routing: boolean; readonly titles: boolean };

const buildApp = async (
  works: Works,
  fake = createFakeUpstreams(),
  tasks: Promise<void>[] = [],
): Promise<Hono> => {
  const database = await connectLocal(null);
  const base = 'http://fake';
  return createApp({
    auth: createAuth(database, {
      baseUrl: null,
      behindProxy: false,
      limitAttempts: false,
      secret: 'only-for-this-test-run-0123456789',
    }),
    database,
    later: (task) => {
      tasks.push(task);
    },
    now,
    secret: 'only-for-this-test-run-0123456789',
    services: createServices(
      {
        aiGateway: base,
        brouter: base,
        houses: `${base}/houses`,
        openMeteo: base,
        overpass: base,
        photon: base,
        rideWithGps: base,
        terrain: base,
        trees: `${base}/trees`,
        wikimedia: base,
      },
      {
        rideWithGps: { clientId: 'odo', clientSecret: 'secret' },
        titles: { model: 'test/model', token: async () => 'let-me-write' },
      },
      async (url, init) => {
        const refused =
          (!works.routing && url.includes('/brouter')) ||
          (!works.map && url.includes('/interpreter')) ||
          (!works.titles && url.includes('/chat/completions'));
        if (refused) {
          throw new TypeError('connection refused');
        }
        return fake.request(url, init);
      },
      now,
    ),
  });
};

type Send = <Schema extends z.ZodType>(
  method: string,
  path: string,
  schema: Schema,
  body?: unknown,
) => Promise<z.output<Schema>>;

const sender =
  (app: Hono, token: string): Send =>
  async (method, path, schema, body) => {
    const response = await app.request(`${HOST}/api${path}`, {
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return schema.parse(text === '' ? null : JSON.parse(text));
  };

const tokenFor = async (app: Hono, email: string): Promise<string> => {
  const response = await app.request(`${HOST}/api/auth/sign-up/email`, {
    body: JSON.stringify({ email, name: 'Test rider', password: 'a-long-test-password' }),
    headers: { 'content-type': 'application/json' },
    method: 'POST',
  });
  const { token } = z.object({ token: z.string() }).parse(await response.json());
  return token;
};

const signUp = async (app: Hono, email: string): Promise<Send> => sender(app, await tokenFor(app, email));

/** Follows a search to its end, and returns every line of the answer. */
const watchSearch = async (app: Hono, token: string, path: string, body: object): Promise<SearchNews[]> => {
  const response = await app.request(`${HOST}/api${path}`, {
    body: JSON.stringify(body),
    headers: { accept: SEARCH_NEWS, authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    method: 'POST',
  });
  const text = await response.text();
  return text
    .trim()
    .split('\n')
    .map((line) => SearchNews.parse(JSON.parse(line)));
};

const Profiles = z.array(RouteProfile);

describe('the API', { timeout: 30_000 }, () => {
  const works = { map: true, routing: true, titles: true };
  let app: Hono;
  let send: Send;
  let token: string;
  let profiles: RouteProfile[];

  const firstProfile = (): RouteProfile => {
    const [profile] = profiles;
    if (profile === undefined) {
      throw new Error('Onboarding made no profiles');
    }
    return profile;
  };
  const suggest = async (refresh: boolean): Promise<Route> =>
    send('POST', `/profiles/${firstProfile().id}/suggestion`, Route, {
      refresh,
      start: START,
      startTime: RIDE,
    });

  beforeAll(async () => {
    app = await buildApp(works);
    token = await tokenFor(app, 'rider@example.com');
    send = sender(app, token);
    await send('POST', '/rider/onboarding', Rider, answers);
    profiles = await send('GET', '/profiles', Profiles);
  });

  it('keeps everything but shared routes and photos behind a session', async () => {
    const response = await app.request(`${HOST}/api/routes`);

    expect(response.status).toBe(401);
    expect(ApiError.parse(await response.json()).error.code).toBe('unauthorized');
  });

  it('onboards a rider with the four profiles of the design', async () => {
    const rider = await send('GET', '/rider', Rider);

    expect(rider.onboarded).toBe(true);
    expect(rider.home?.label).toBe('Home');
    expect(profiles.map((profile) => profile.name).toSorted()).toStrictEqual([
      'Chill Ride',
      'Fast & Flat',
      'Go for a swim',
      'Most elevation',
    ]);
  });

  it('suggests one ride a day per profile, and another one on request', async () => {
    const first = await suggest(false);
    const again = await suggest(false);
    const other = await suggest(true);

    expect(first.distance).toBeGreaterThan(5000);
    expect(first.sections[0]?.from).toBe(0);
    expect(again.id).toBe(first.id);
    expect(other.id).not.toBe(first.id);
    expect(other.track).not.toStrictEqual(first.track);
  });

  it('tells every step of a search to whoever wants to watch', async () => {
    const path = `/profiles/${firstProfile().id}/suggestion`;
    const order = { start: START, startTime: RIDE };
    const news = await watchSearch(app, token, path, { ...order, refresh: true });
    const steps = news.map(({ step }) => step);
    const known = await watchSearch(app, token, path, { ...order, refresh: false });
    works.routing = false;
    const failure = await watchSearch(app, token, path, { ...order, refresh: true });
    works.routing = true;

    expect(steps[0]).toBe('try');
    expect(steps).toContain('loop');
    expect(steps.slice(-2)).toStrictEqual(['found', 'done']);
    expect(known.map(({ step }) => step)).toStrictEqual(['done']);
    expect(failure.at(-1)).toMatchObject({ error: { code: 'upstream' }, step: 'failed' });
  });

  it('has a model write the title, and a fixed one when it does not answer', async () => {
    const order = { profileId: null, start: START, startTime: RIDE, wishes: firstProfile().wishes };
    const written = await send('POST', '/routes', Route, order);
    works.titles = false;
    const fixed = await send('POST', '/routes', Route, order);
    works.titles = true;

    expect(written.name).toBe('Quiet Heron Ramble');
    expect(fixed.name).not.toBe(written.name);
    expect(fixed.name).toMatch(/^\w+(?: \w+)+$/u);
  });

  it('knows the weather, wind, packing list and warnings for a ride', async () => {
    const route = await suggest(false);
    const conditions = await send('GET', `/routes/${route.id}/conditions`, Conditions);

    expect(conditions.forecast?.tiles.length).toBeGreaterThan(0);
    expect(conditions.forecast?.windEffect.length).toBeGreaterThan(0);
    expect(conditions.sections).toHaveLength(route.sections.length);
    expect(conditions.prepare.map((item) => item.kind)).toContain('water');
    expect(conditions.warnings.map((warning) => warning.kind)).toContain('construction');
  });

  it('knows where a ride is in the sun and in the shade, and that the sun is down at night', async () => {
    const route = await suggest(false);
    const day = await send('GET', `/routes/${route.id}/light`, RideLight);
    const night = await send('GET', `/routes/${route.id}/light?startTime=2026-06-24T22:00:00Z`, RideLight);

    expect(day.spans.at(-1)?.to).toBeCloseTo(route.distance);
    expect(new Set(day.spans.map(({ kind }) => kind))).toStrictEqual(new Set(['shade', 'sun']));
    expect(day.overview.length).toBeLessThan(day.spans.length);
    expect(day.text).toMatch(/^About \d+% of this ride is in the shade/u);
    expect(night.spans).toStrictEqual([{ from: 0, kind: 'dark', to: route.distance }]);
  });

  it('has no forecast for a ride next spring, but still an answer', async () => {
    const route = await suggest(false);
    const conditions = await send(
      'GET',
      `/routes/${route.id}/conditions?startTime=2027-04-01T10:00:00Z`,
      Conditions,
    );

    expect(conditions.forecast).toBeNull();
    expect(conditions.prepare.length).toBeGreaterThan(0);
  });

  it('saves, renames, lists and deletes a route', async () => {
    const route = await send('POST', '/routes', Route, {
      profileId: null,
      start: START,
      startTime: RIDE,
      wishes: firstProfile().wishes,
    });
    await send('PATCH', `/routes/${route.id}`, Route, { name: 'Sunday spin', saved: true });
    const listed = await send('GET', '/routes', z.array(RouteSummary));

    expect(route.profileName).toBe('Custom ride');
    expect(listed.find((entry) => entry.id === route.id)?.name).toBe('Sunday spin');

    await send('DELETE', `/routes/${route.id}`, z.null());
    const gone = await send('GET', `/routes/${route.id}`, ApiError);

    expect(gone.error.code).toBe('not_found');
  });

  it('keeps a ride that was drawn by hand, and changes it in place', async () => {
    const found = await suggest(false);
    const drawn = {
      junctions: [],
      name: 'My own way',
      points: Array.from({ length: 40 }, (_, index) => [9 + index * 0.002, 47.85, 420 + index]),
      replaces: null,
      runs: [
        [0, 20],
        [1, 19],
      ],
      startTime: RIDE,
      tags: [
        { highway: 'track', surface: 'gravel' },
        { highway: 'cycleway', surface: 'asphalt' },
      ],
      waypoints: [
        { at: 0, lat: 47.85, lon: 9 },
        { at: 2990, label: 'Café Seeblick', lat: 47.85, lon: 9.04, stop: 'cafe' },
        { at: 5830, lat: 47.85, lon: 9.078 },
      ],
      wishes: found.wishes,
    };
    const route = await send('POST', '/drawn', Route, drawn);

    expect(route).toMatchObject({ name: 'My own way', saved: true });
    expect(route.distance).toBeGreaterThan(5700);
    expect(route.stops.map(({ label }) => label)).toStrictEqual(['Café Seeblick']);
    expect(route.waypoints).toHaveLength(3);

    const changed = await send('POST', '/drawn', Route, { ...drawn, name: 'Shorter', replaces: route.id });

    expect(changed).toMatchObject({ id: route.id, name: 'Shorter' });

    // A ride that odo found stays, and the changed one is kept beside it.
    const beside = await send('POST', '/drawn', Route, { ...drawn, replaces: found.id });

    expect(beside.id).not.toBe(found.id);

    const damaged = await send('POST', '/drawn', ApiError, { ...drawn, runs: [[0, 5]] });

    expect(damaged.error.code).toBe('invalid');
  });

  it('keeps riders out of each other’s routes unless they share them', async () => {
    const route = await suggest(false);
    const other = await signUp(app, 'someone-else@example.com');
    const refused = await other('GET', `/routes/${route.id}`, ApiError);
    const { shareId } = await send('POST', `/routes/${route.id}/share`, z.object({ shareId: z.string() }));
    const response = await app.request(`${HOST}/api/shared/${shareId}`);
    const shared = Route.parse(await response.json());

    expect(refused.error.code).toBe('not_found');
    expect(shared.name).toBe(route.name);
    expect(shared.profileId).toBeNull();
  });

  it('exports a GPX track that bike computers can read', async () => {
    const route = await suggest(false);
    const { shareId } = await send('POST', `/routes/${route.id}/share`, z.object({ shareId: z.string() }));
    const response = await app.request(`${HOST}/api/shared/${shareId}/gpx`);
    const text = await response.text();

    expect(response.headers.get('content-type')).toContain('application/gpx+xml');
    expect(text.match(/<trkpt /gu)).toHaveLength(route.track.length);
  });

  it('finds the way home in the rain and around a closed road', async () => {
    const route = await suggest(false);
    const middle = route.track[Math.floor(route.track.length / 2)];
    const position = { lat: middle?.[1] ?? 0, lon: middle?.[0] ?? 0 };
    const input = { position, ridden: route.distance / 2, time: RIDE };
    const home = await send('POST', `/routes/${route.id}/reroute`, Route, { ...input, reason: 'rain' });
    const around = await send('POST', `/routes/${route.id}/reroute`, Route, { ...input, reason: 'blocked' });

    expect(home.distance).toBeLessThan(route.distance);
    expect(home.name).toBe('The way home');
    expect(around.name).toBe(route.name);
    expect(home.track.at(-1)?.[1]).toBeCloseTo(START.lat, 3);
  });

  it('learns from feedback, once per ride', async () => {
    const route = await suggest(false);
    const feedback = {
      disliked: [],
      effort: 2,
      enjoyment: 4,
      liked: ['scenery'],
      minutes: 300,
      note: '',
      routeId: route.id,
    };
    const learned = await send('POST', '/feedback', Rider, feedback);
    const repeated = await send('POST', '/feedback', Rider, feedback);

    expect(learned.calibration.rides).toBe(1);
    expect(learned.calibration.capacity).toBeLessThan(1);
    expect(repeated.calibration).toStrictEqual(learned.calibration);
  });

  it('shows a rider’s photo and hazard to everyone on that road', async () => {
    const route = await suggest(false);
    const spot = route.track.at(40);
    const position = { lat: spot?.[1] ?? 0, lon: spot?.[0] ?? 0 };
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    const Added = z.object({ id: z.string(), url: z.string() });
    const added = await send('POST', '/photos', Added, {
      ...position,
      data: jpeg.toString('base64'),
      mime: 'image/jpeg',
    });
    await send('POST', '/hazards', z.null(), { ...position, kind: 'blocked', note: 'Fallen tree' });
    const photos = await send('GET', `/routes/${route.id}/photos`, z.array(Photo));
    const conditions = await send('GET', `/routes/${route.id}/conditions`, Conditions);
    const image = await app.request(`${HOST}${added.url}`);

    expect(photos.map((photo) => photo.id)).toContain(added.id);
    expect(conditions.warnings.map((warning) => warning.kind)).toContain('blocked');
    expect(Buffer.from(await image.arrayBuffer())).toStrictEqual(jpeg);
  });

  it('refuses a file that only claims to be a photo', async () => {
    const refused = await send('POST', '/photos', ApiError, {
      ...START,
      data: Buffer.from('<script>').toString('base64'),
      mime: 'image/jpeg',
    });

    expect(refused.error.code).toBe('invalid');
  });

  it('does not claim that there is no café when the map service is silent', async () => {
    const wishes = { ...firstProfile().wishes, stop: 'cafe' as const };
    works.map = false;
    const ride = await send('POST', '/routes', Route, {
      profileId: null,
      start: START,
      startTime: RIDE,
      wishes,
    });
    works.map = true;

    expect(ride.stops).toStrictEqual([]);
    expect(ride.stopUnknown).toBe(true);
  });

  it('says what went wrong when there is no road, or no routing service', async () => {
    const order = { profileId: null, startTime: RIDE, wishes: firstProfile().wishes };
    const atSea = await send('POST', '/routes', ApiError, { ...order, start: { lat: 45, lon: -30 } });
    works.routing = false;
    const offline = await send('POST', '/routes', ApiError, { ...order, start: START });
    works.routing = true;

    expect(atSea.error.code).toBe('no_route');
    expect(offline.error.code).toBe('upstream');
  });
});

describe('behind a proxy', () => {
  it('signs riders up at the address they see', async () => {
    const auth = createAuth(await connectLocal(null), {
      baseUrl: null,
      behindProxy: true,
      limitAttempts: false,
      secret: 'only-for-this-test-run-0123456789',
    });
    const signUpFrom = async (origin: string): Promise<Response> =>
      auth.handle(
        new Request('http://127.0.0.1/api/auth/sign-up/email', {
          body: JSON.stringify({ email: 'proxy@example.com', name: 'Rider', password: 'a-long-password' }),
          headers: {
            'content-type': 'application/json',
            cookie: 'theme=light',
            origin,
            'x-forwarded-host': 'odo.example',
            'x-forwarded-proto': 'https',
          },
          method: 'POST',
        }),
      );

    const foreign = await signUpFrom('https://elsewhere.example');

    expect(foreign.status).toBe(403);

    const own = await signUpFrom('https://odo.example');

    expect(own.status).toBe(200);
    expect(own.headers.get('set-cookie')).toContain('Secure');
  });
});

const Arrived = z.object({ pinned: z.array(z.number()), uploads: z.array(z.string()) });

describe('the way to a bike computer', { timeout: 30_000 }, () => {
  const CODE = { code: 'granted', redirectUri: 'http://localhost:5173/computer' };
  const works = { map: true, routing: true, titles: true };
  const fake = createFakeUpstreams();
  const tasks: Promise<void>[] = [];
  let app: Hono;
  let send: Send;

  const arrived = async (): Promise<z.infer<typeof Arrived>> => {
    await Promise.all(tasks);
    const response = await fake.request('/arrived');
    return Arrived.parse(await response.json());
  };
  const plan = async (): Promise<Route> =>
    send('POST', '/routes', Route, {
      profileId: null,
      start: START,
      startTime: RIDE,
      wishes: defaultProfiles(answers)[0]?.wishes,
    });
  const stateOf = async ({ id }: Route): Promise<string> => {
    const { state } = await send('GET', `/routes/${id}/delivery`, Delivery);
    return state;
  };

  beforeAll(async () => {
    app = await buildApp(works, fake, tasks);
    send = await signUp(app, 'garmin@example.com');
    await send('POST', '/rider/onboarding', Rider, answers);
  });

  it('starts with a permission', async () => {
    const before = await send('GET', '/computer', BikeComputer);
    const route = await plan();
    const refused = await send('POST', `/routes/${route.id}/delivery`, ApiError);
    const wrong = await send('PUT', '/computer', ApiError, { ...CODE, code: 'made-up' });
    const after = await send('PUT', '/computer', BikeComputer, CODE);

    expect(before.connected).toBe(false);
    expect(before.connectUrl).toContain('/oauth/authorize?client_id=odo');
    expect(refused.error.code).toBe('invalid');
    expect(wrong.error.code).toBe('upstream');
    expect(after).toMatchObject({ automatic: true, connected: true });
  });

  it('takes a ride there once it is saved, and only once', async () => {
    const route = await plan();
    const before = await stateOf(route);
    await send('PATCH', `/routes/${route.id}`, Route, { saved: true });
    const { pinned, uploads } = await arrived();
    const after = await stateOf(route);
    await send('POST', `/routes/${route.id}/delivery`, Delivery);
    const again = await arrived();

    expect(before).toBe('none');
    expect(after).toBe('sent');
    expect(uploads).toHaveLength(1);
    expect(uploads[0]).toContain('<Trackpoint>');
    expect(pinned).toHaveLength(1);
    expect(again.uploads).toHaveLength(1);
  });

  it('waits to be asked if the rider prefers that', async () => {
    await send('PATCH', '/computer', BikeComputer, { automatic: false });
    const route = await plan();
    await send('PATCH', `/routes/${route.id}`, Route, { saved: true });
    const { uploads } = await arrived();

    await expect(stateOf(route)).resolves.toBe('none');
    expect(uploads).toHaveLength(1);
  });

  it('keeps the rides of others to themselves', async () => {
    const stranger = await signUp(app, 'stranger@example.com');
    const route = await plan();
    const answer = await stranger('POST', `/routes/${route.id}/delivery`, ApiError);

    expect(answer.error.code).toBe('not_found');
  });

  it('forgets the permission when asked to', async () => {
    const after = await send('DELETE', '/computer', BikeComputer);

    expect(after.connected).toBe(false);
  });
});
