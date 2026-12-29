import type { LatLon } from '@odo/contract';
import { destination, distanceBetween } from '@odo/engine';
import { encode } from 'fast-png';
import { Hono } from 'hono';
import { z } from 'zod';

import { createFakeLand } from './fake-land.ts';
import { fakeTiles } from './fake-tiles.ts';
import { fakeValhalla } from './fake-valhalla.ts';

/**
 * A stand-in for BRouter, Valhalla, Open-Meteo, Overpass, Photon and Wikimedia that
 * answers in their formats from a made-up landscape. Tests and offline checks
 * use it; odo itself never does.
 */

const elevationAt = ({ lat, lon }: LatLon): number =>
  430 +
  70 * Math.sin(lat * 95) * Math.cos(lon * 70) +
  28 * Math.sin(lat * 310 + lon * 120) +
  6 * Math.cos(lon * 900);

const TAGS: readonly string[] = [
  'highway=cycleway surface=asphalt bicycle=designated estimated_river_class=5',
  'highway=track surface=gravel tracktype=grade2 estimated_forest_class=6',
  'highway=secondary surface=asphalt name=Lange Gasse',
  'highway=unclassified surface=asphalt',
  'highway=track surface=ground estimated_forest_class=5',
  'highway=residential surface=sett estimated_town_class=5',
];

const tagsAt = (place: LatLon, start: LatLon): string => {
  const away = distanceBetween(place, start);
  if (away < 1200) {
    return 'highway=residential surface=asphalt estimated_town_class=5';
  }
  // Every ride has cobblestones, so that the tests can always look for them.
  if (away < 1800) {
    return 'highway=residential surface=sett estimated_town_class=5';
  }
  const pick = Math.floor(Math.abs(Math.sin(place.lat * 60) + Math.cos(place.lon * 45)) * 3);
  return TAGS[pick] ?? 'highway=cycleway surface=asphalt';
};

const parsePlace = (text: string): LatLon => {
  const [lon = '0', lat = '0'] = text.split(',');
  return { lat: Number(lat), lon: Number(lon) };
};

const winding = (waypoints: readonly LatLon[]): LatLon[] => {
  const places: LatLon[] = [];
  for (const [index, to] of waypoints.entries()) {
    const from = waypoints[index - 1];
    if (from !== undefined) {
      const steps = Math.max(1, Math.round(distanceBetween(from, to) / 90));
      for (let step = index === 1 ? 0 : 1; step <= steps; step += 1) {
        const share = step / steps;
        const sway = Math.sin(share * Math.PI);
        places.push({
          lat: from.lat + (to.lat - from.lat) * share + sway * Math.sin(share * 23 + index) * 0.0035,
          lon: from.lon + (to.lon - from.lon) * share + sway * Math.cos(share * 17 + index) * 0.0045,
        });
      }
    }
  }
  return places;
};

const micro = (degrees: number): string => String(Math.round(degrees * 1e6));

const brouter = (lonlats: string): object => {
  const places = winding(lonlats.split('|').map(parsePlace));
  const [start = { lat: 0, lon: 0 }] = places;
  const hints = Array.from({ length: Math.floor(places.length / 12) }, (_, index) => [
    index * 12 + 6,
    2,
    0,
    0,
    0,
  ]);
  const rows = places
    .slice(1)
    .map((place) => [micro(place.lon), micro(place.lat), '0', '90', tagsAt(place, start)]);
  return {
    features: [
      {
        geometry: {
          coordinates: places.map((place) => [
            Number(place.lon.toFixed(6)),
            Number(place.lat.toFixed(6)),
            Number(elevationAt(place).toFixed(2)),
          ]),
          type: 'LineString',
        },
        properties: {
          creator: 'fake',
          voicehints: hints,
          messages: [['Longitude', 'Latitude', 'Elevation', 'Distance', 'WayTags'], ...rows],
        },
        type: 'Feature',
      },
    ],
    type: 'FeatureCollection',
  };
};

const HOUR = 3600;

/** A mild day that clouds over in the late afternoon, with wind from the west. */
const forecast = (from: string, to: string): object => {
  const start = Date.parse(`${from}T00:00:00Z`) / 1000;
  const end = Date.parse(`${to}T23:00:00Z`) / 1000;
  const time = Array.from({ length: (end - start) / HOUR + 1 }, (_, index) => start + index * HOUR);
  const each = (value: (hour: number) => number): number[] =>
    time.map((at) => value(new Date(at * 1000).getUTCHours()));
  const days = time.filter((at) => at % (24 * HOUR) === 0);
  return {
    daily: { sunrise: days.map((day) => day + 5.5 * HOUR), sunset: days.map((day) => day + 18.7 * HOUR) },
    hourly: {
      cloud_cover: each((hour) => (hour > 14 ? 60 : 15)),
      is_day: each((hour) => (hour > 5 && hour < 19 ? 1 : 0)),
      precipitation: each(() => 0),
      precipitation_probability: each((hour) => (hour > 16 ? 20 : 5)),
      temperature_2m: each((hour) => 14 + 9 * Math.sin(((hour - 6) / 24) * 2 * Math.PI)),
      time,
      weather_code: each((hour) => (hour > 14 ? 2 : 0)),
      wind_direction_10m: each((hour) => 250 + hour),
      wind_gusts_10m: each((hour) => 18 + hour),
      wind_speed_10m: each((hour) => 9 + hour / 2),
    },
    utc_offset_seconds: 3600,
  };
};

const PLACES = [
  { city: 'Überlingen', name: 'Strandbad Ost', position: { lat: 47.764, lon: 9.171 } },
  { city: 'Stockach', name: 'Bahnhof Stockach', position: { lat: 47.8528, lon: 9.0116 } },
];

const photon = (): object => ({
  features: PLACES.map(({ city, name, position }) => ({
    geometry: { coordinates: [position.lon, position.lat], type: 'Point' },
    properties: { city, country: 'Germany', name },
  })),
});

const overpass = (query: string): object => {
  if (query.includes('construction')) {
    const line = /around:20,(?<line>[\d.,-]+)/u.exec(query)?.groups?.['line'] ?? '';
    const numbers = line.split(',').map(Number);
    const middle = Math.floor(numbers.length / 4) * 2;
    const [lat = 0, lon = 0] = numbers.slice(middle, middle + 2);
    return { elements: [{ center: { lat, lon }, tags: { highway: 'construction' }, type: 'way' }] };
  }
  const box = /\((?<box>[\d.-]+(?:,[\d.-]+){3})\)/u.exec(query)?.groups?.['box'] ?? '';
  const [south = 0, west = 0, north = 0, east = 0] = box.split(',').map(Number);
  const middle = { lat: (south + north) / 2, lon: (west + east) / 2 };
  const radius = distanceBetween(middle, { ...middle, lat: north });
  const spots = [130, 200, 310].map((bearing) => destination(middle, bearing, radius * 0.8));
  return {
    elements: spots.map((spot, index) => ({
      ...spot,
      tags: index === 0 ? { name: 'Strandbad Ost' } : {},
      type: 'node',
    })),
  };
};

const TILE = 64;

/** The heights of a map tile in its colours, as Terrarium tiles have them. */
const terrainTile = (zoom: number, x: number, y: number): Uint8Array<ArrayBuffer> => {
  const data = Uint8Array.from({ length: TILE * TILE }).reduce<number[]>((colours, _, index) => {
    const across = (x + ((index % TILE) + 0.5) / TILE) / 2 ** zoom;
    const down = (y + (Math.floor(index / TILE) + 0.5) / TILE) / 2 ** zoom;
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * down))) * 180) / Math.PI;
    const value = elevationAt({ lat, lon: across * 360 - 180 }) + 32_768;
    colours.push(Math.floor(value / 256), Math.floor(value % 256), Math.floor((value % 1) * 256));
    return colours;
  }, []);
  return new Uint8Array(encode({ channels: 3, data: new Uint8Array(data), height: TILE, width: TILE }));
};

const task = (id: number, status: string): object => ({
  task: {
    errors: [],
    id,
    items: status === 'completed' ? [{ item_id: id, item_type: 'route', item_url: null }] : [],
    status,
  },
});

/** The number in an address such as `/tasks/12.json`. */
const numberIn = (file: string): number => Number(file.replace('.json', ''));

/** Ride with GPS for one rider. Uploads take a moment, and a pin is what brings a ride to the bike computer. */
const createFakeRideWithGps = (): Hono => {
  const uploads: string[] = [];
  const pinned = new Set<number>();
  return (
    new Hono()
      .get('/oauth/authorize', (context) => {
        const { redirect_uri: back = '', state = '' } = context.req.query();
        return context.redirect(`${back}?${new URLSearchParams({ code: 'granted', state }).toString()}`);
      })
      .post('/oauth/token.json', async (context) => {
        const { code } = z.object({ code: z.string() }).parse(await context.req.json());
        return code === 'granted'
          ? context.json({ access_token: 'let-me-in', token_type: 'Bearer', user_id: 1 })
          : context.json({ error: 'invalid_grant' }, 401);
      })
      .post('/oauth/revoke.json', (context) => context.json({}))
      .use('/api/v1/*', async (context, next) => {
        if (context.req.header('authorization') === 'Bearer let-me-in') {
          await next();
          return;
        }
        context.res = context.json({ errors: ['Authentication is required and has failed'] }, 401);
      })
      .post('/api/v1/routes', async (context) => {
        const { file } = await context.req.parseBody();
        uploads.push(file instanceof File ? await file.text() : '');
        return context.json(task(uploads.length, 'pending'), 202);
      })
      .get('/api/v1/tasks/:file', (context) =>
        context.json(task(numberIn(context.req.param('file')), 'completed')),
      )
      .post('/api/v1/collections/pinned/items.json', async (context) => {
        const { item } = z.object({ item: z.object({ id: z.number() }) }).parse(await context.req.json());
        pinned.add(item.id);
        return context.body(null, 204);
      })
      .delete('/api/v1/collections/pinned/items/route/:file', (context) => {
        pinned.delete(numberIn(context.req.param('file')));
        return context.body(null, 204);
      })
      // Not part of the real service. Tests look here for what arrived.
      .get('/arrived', (context) => context.json({ pinned: [...pinned], uploads }))
  );
};

export const createFakeUpstreams = (): Hono => {
  /** What was sent to BRouter, which keeps it for a while. */
  const profiles = new Set<string>();
  return new Hono()
    .get('/brouter', (context) => {
      const lonlats = context.req.query('lonlats') ?? '';
      const profile = context.req.query('profile') ?? '';
      if (profile.startsWith('custom_') && !profiles.has(profile)) {
        return context.text(`profile ${profile}.brf does not exist`, 400);
      }
      // The Atlantic has no roads.
      return parsePlace(lonlats).lon < -20
        ? context.text('from-position not mapped in existing datafile', 400)
        : context.json(brouter(lonlats));
    })
    .post('/brouter/profile/:name', (context) => {
      const { name } = context.req.param();
      profiles.add(name);
      return context.json({ profileid: name });
    })
    .get('/v1/forecast', (context) => {
      const { latitude = '', start_date: from = '', end_date: to = '' } = context.req.query();
      const answer = latitude.split(',').map(() => forecast(from, to));
      return context.json(answer.length === 1 ? answer[0] : answer);
    })
    .get('/terrarium/:zoom/:x/:file', (context) => {
      const { zoom, x, file } = context.req.param();
      return context.body(terrainTile(Number(zoom), Number(x), Number(file.replace('.png', ''))));
    })
    .post('/api/interpreter', async (context) => {
      const { data } = await context.req.parseBody();
      return context.json(overpass(typeof data === 'string' ? data : ''));
    })
    .get('/api', (context) => context.json(photon()))
    .get('/reverse', (context) => context.json(photon()))
    .route('/planet', fakeTiles())
    .route('/', fakeValhalla({ elevationAt, winding }))
    .get('/w/api.php', (context) => context.json({}))
    .post('/v1/chat/completions', (context) =>
      context.req.header('authorization') === 'Bearer let-me-write'
        ? context.json({ choices: [{ message: { content: '"Quiet Heron Ramble"\n', role: 'assistant' } }] })
        : context.json({ error: { message: 'Unauthorized' } }, 401),
    )
    .route('/', createFakeLand())
    .route('/', createFakeRideWithGps());
};
