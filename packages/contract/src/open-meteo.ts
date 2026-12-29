import { z } from 'zod';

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

/** One place comes as an object and several as a list. */
export const ForecastAnswer = z.union([z.array(Location).min(1), Location.transform((one) => [one])]);
export type ForecastAnswer = z.infer<typeof ForecastAnswer>;

const HOURLY = Object.keys(Location.shape.hourly.shape).filter((name) => name !== 'time');

const isoDay = (time: number): string => new Date(time).toISOString().slice(0, 10);

type Position = { readonly lat: string; readonly lon: string };

/** Where Open-Meteo has the hours between two times, in milliseconds, for a few places. */
export const forecastSearch = (
  base: string,
  places: readonly Position[],
  { from, to }: { readonly from: number; readonly to: number },
): URL => {
  const url = new URL('/v1/forecast', base);
  url.searchParams.set('latitude', places.map(({ lat }) => lat).join(','));
  url.searchParams.set('longitude', places.map(({ lon }) => lon).join(','));
  url.searchParams.set('hourly', HOURLY.join(','));
  url.searchParams.set('daily', 'sunrise,sunset');
  url.searchParams.set('timeformat', 'unixtime');
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('wind_speed_unit', 'kmh');
  url.searchParams.set('start_date', isoDay(from));
  url.searchParams.set('end_date', isoDay(to));
  return url;
};

/** An hour of weather. Times are milliseconds since the epoch. */
export type ForecastHour = {
  readonly time: number;
  readonly temperature: number;
  readonly rainChance: number;
  readonly rain: number;
  readonly code: number;
  readonly cloudCover: number;
  readonly windSpeed: number;
  readonly windFrom: number;
  readonly gusts: number;
  readonly night: boolean;
};

const hoursOf = ({ hourly }: Location): ForecastHour[] =>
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

export type LocalForecast = {
  readonly hours: readonly ForecastHour[];
  readonly sunrises: readonly number[];
  readonly sunsets: readonly number[];
};

/** The forecast of each place, in the order they were asked for. */
export const forecastsFrom = (answer: ForecastAnswer): LocalForecast[] =>
  answer.map((location) => ({
    hours: hoursOf(location),
    sunrises: location.daily.sunrise.map((time) => time * 1000),
    sunsets: location.daily.sunset.map((time) => time * 1000),
  }));
