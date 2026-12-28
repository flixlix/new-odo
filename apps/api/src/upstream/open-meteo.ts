import type { TrackPoint } from '@odo/contract';
import { pointAt } from '@odo/engine';
import type { HeightFinder, Moving, WeatherHour, WeatherStation } from '@odo/engine';
import { z } from 'zod';

import { createClient } from './http.ts';
import type { Fetch } from './http.ts';
import { remember } from './remember.ts';

const series = z.array(z.number().nullable());
const Location = z.object({
  utc_offset_seconds: z.number(),
  hourly: z.object({
    time: z.array(z.number()),
    temperature_2m: series,
    precipitation_probability: series,
    precipitation: series,
    weather_code: series,
    cloud_cover: series,
    wind_speed_10m: series,
    wind_direction_10m: series,
    wind_gusts_10m: series,
    is_day: series,
  }),
  daily: z.object({ sunrise: z.array(z.number()), sunset: z.array(z.number()) }),
});
type Location = z.infer<typeof Location>;
const Answer = z.union([z.array(Location).min(1), Location.transform((one) => [one])]);

const DAY = 86_400_000;
const HOURLY = Object.keys(Location.shape.hourly.shape).filter((name) => name !== 'time');

const hoursOf = ({ hourly }: Location): WeatherHour[] =>
  hourly.time.flatMap((time, index) => {
    const temperature = hourly.temperature_2m[index] ?? null;
    const code = hourly.weather_code[index] ?? null;
    if (temperature === null || code === null) {
      return [];
    }
    return [
      {
        cloudCover: hourly.cloud_cover[index] ?? 0,
        code,
        gusts: hourly.wind_gusts_10m[index] ?? 0,
        night: hourly.is_day[index] === 0,
        rain: hourly.precipitation[index] ?? 0,
        rainChance: hourly.precipitation_probability[index] ?? 0,
        temperature,
        time: time * 1000,
        windFrom: hourly.wind_direction_10m[index] ?? 0,
        windSpeed: hourly.wind_speed_10m[index] ?? 0,
      },
    ];
  });

export type Weather = { readonly stations: readonly WeatherStation[]; readonly offsetSeconds: number };
export type WeatherSource = (track: readonly TrackPoint[], moving: Moving) => Promise<Weather | null>;

const isoDay = (time: number): string => new Date(time).toISOString().slice(0, 10);

/** The forecast at a few points along a ride, or `null` beyond the sixteen days there is one for. */
export const createOpenMeteo = (base: string, fetch: Fetch, now: () => number): WeatherSource => {
  const client = createClient({ fetch, parallel: 4, service: 'Open-Meteo', timeout: 10_000 });
  const cached = remember<Location[]>(20, now);
  return async (track, moving) => {
    const end = moving.start + moving.duration * 1000;
    if (end > now() + 14 * DAY || moving.start < now() - 60 * DAY) {
      return null;
    }
    const count = Math.max(2, Math.min(6, Math.round(moving.distance / 12_000) + 1));
    const places = Array.from({ length: count }, (_, index) => {
      const at = (moving.distance * index) / (count - 1);
      const [lon, lat] = pointAt(track, at);
      return { at, lat: lat.toFixed(3), lon: lon.toFixed(3) };
    });
    const url = new URL('/v1/forecast', base);
    url.searchParams.set('latitude', places.map(({ lat }) => lat).join(','));
    url.searchParams.set('longitude', places.map(({ lon }) => lon).join(','));
    url.searchParams.set('hourly', HOURLY.join(','));
    url.searchParams.set('daily', 'sunrise,sunset');
    url.searchParams.set('timeformat', 'unixtime');
    url.searchParams.set('timezone', 'auto');
    url.searchParams.set('wind_speed_unit', 'kmh');
    url.searchParams.set('start_date', isoDay(moving.start - DAY / 2));
    url.searchParams.set('end_date', isoDay(end + DAY / 2));
    const locations = await cached(url.search, async () => client.get(url, Answer));
    return {
      offsetSeconds: locations[0]?.utc_offset_seconds ?? 0,
      stations: places.flatMap(({ at }, index) => {
        const location = locations[index];
        return location === undefined
          ? []
          : [
              {
                at,
                hours: hoursOf(location),
                sunrises: location.daily.sunrise.map((time) => time * 1000),
                sunsets: location.daily.sunset.map((time) => time * 1000),
              },
            ];
      }),
    };
  };
};

const Heights = z.object({ elevation: z.array(z.number()) });

/** The height of the land at up to a hundred places at once. */
export const createHeights = (base: string, fetch: Fetch, now: () => number): HeightFinder => {
  // Loops can be found without it, so nobody waits long for this.
  const client = createClient({ fetch, parallel: 4, service: 'Open-Meteo', timeout: 3000 });
  const cached = remember<readonly number[]>(24 * 60, now);
  return async (places) => {
    const url = new URL('/v1/elevation', base);
    url.searchParams.set('latitude', places.map(({ lat }) => lat.toFixed(4)).join(','));
    url.searchParams.set('longitude', places.map(({ lon }) => lon.toFixed(4)).join(','));
    return cached(url.search, async () => {
      const { elevation } = await client.get(url, Heights);
      return elevation;
    });
  };
};
