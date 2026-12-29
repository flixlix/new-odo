import { ForecastAnswer, forecastSearch, forecastsFrom } from '@odo/contract';
import type { TrackPoint } from '@odo/contract';
import { pointAt } from '@odo/engine';
import type { Moving, Weather } from '@odo/engine';

import { createClient } from './http.ts';
import type { Fetch } from './http.ts';
import { remember } from './remember.ts';

const DAY = 86_400_000;

export type WeatherSource = (track: readonly TrackPoint[], moving: Moving) => Promise<Weather | null>;

/** The forecast at a few points along a ride, or `null` beyond the sixteen days there is one for. */
export const createOpenMeteo = (base: string, fetch: Fetch, now: () => number): WeatherSource => {
  const client = createClient({ fetch, parallel: 4, service: 'Open-Meteo', timeout: 10_000 });
  const cached = remember<ForecastAnswer>(20, now);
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
    const url = forecastSearch(base, places, { from: moving.start - DAY / 2, to: end + DAY / 2 });
    const answer = await cached(url.search, async () => client.get(url, ForecastAnswer));
    const forecasts = forecastsFrom(answer);
    return {
      offsetSeconds: answer[0]?.utc_offset_seconds ?? 0,
      stations: places.flatMap(({ at }, index) => {
        const forecast = forecasts[index];
        return forecast === undefined ? [] : [{ at, ...forecast }];
      }),
    };
  };
};
