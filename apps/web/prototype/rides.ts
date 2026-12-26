import type { Conditions, Route } from '@odo/contract';

import chill from './data/chill.json';
import climb from './data/climb.json';
import fast from './data/fast.json';
import swim from './data/swim.json';

/** Everything the prototype draws comes from four recorded rides. This file only resamples them. */

export type Surface = 'ferry' | 'gravel' | 'paved' | 'rough';
export type Traffic = 'cars' | 'free' | 'quiet';

export type Sample = {
  at: number;
  lon: number;
  lat: number;
  ele: number;
  /** Per cent, over about 250 m. */
  grade: number;
  surface: Surface;
  traffic: Traffic;
  /** km/h, positive pushes. */
  wind: number;
  /** Minutes since the start. */
  minute: number;
};

export type Ride = {
  key: string;
  name: string;
  profile: string;
  route: Route;
  conditions: Conditions;
  samples: Sample[];
  start: Date;
  minutes: number;
  km: number;
  ascent: number;
};

const COUNT = 480;

const SURFACE: Record<string, Surface> = {
  asphalt: 'paved',
  cobblestones: 'rough',
  dirt: 'rough',
  gravel: 'gravel',
  // The only unknown stretch in the recordings is a ferry across the lake.
  unknown: 'ferry',
};
const TRAFFIC: Record<string, Traffic> = {
  backroad: 'quiet',
  country_road: 'cars',
  cycleway: 'free',
  path: 'free',
  street: 'cars',
};

const kindAt = (spans: { from: number; to: number; kind: string }[], at: number): string =>
  (spans.find((span) => at >= span.from && at < span.to) ?? spans.at(-1))?.kind ?? 'unknown';

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

const along = (route: Route, at: number): [number, number, number] => {
  const { track } = route;
  const next = Math.max(1, track.findIndex((point) => point[3] >= at));
  const a = track[next - 1]!;
  const b = track[next]!;
  const t = b[3] === a[3] ? 0 : Math.min(1, (at - a[3]) / (b[3] - a[3]));
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
};

const build = (key: string, raw: unknown): Ride => {
  const { route, conditions } = raw as { route: Route; conditions: Conditions };
  const end = route.track.at(-1)![3];
  const step = end / (COUNT - 1);
  const points = Array.from({ length: COUNT }, (_, i) => along(route, i * step));
  const reach = Math.max(1, Math.round(60 / step));
  const smooth = points.map((_, i) => {
    const near = points.slice(Math.max(0, i - reach), i + reach + 1);
    return near.reduce((sum, p) => sum + p[2], 0) / near.length;
  });
  const window = Math.max(1, Math.round(125 / step));
  const effects = conditions.forecast?.windEffect ?? [];
  const samples = points.map(([lon, lat], i): Sample => {
    const lo = Math.max(0, i - window);
    const hi = Math.min(COUNT - 1, i + window);
    const at = i * step;
    const wind = effects.reduce((best, e) => (Math.abs(e.at - at) < Math.abs(best.at - at) ? e : best), {
      at: 1e9,
      effect: 0,
    } as { at: number; effect: number });
    return {
      at,
      ele: smooth[i]!,
      grade: ((smooth[hi]! - smooth[lo]!) / ((hi - lo) * step)) * 100,
      lat,
      lon,
      minute: 0,
      surface: SURFACE[kindAt(route.terrain, at)] ?? 'rough',
      traffic: TRAFFIC[kindAt(route.roads, at)] ?? 'quiet',
      wind: wind.effect,
    };
  });
  // The app's own pace model (flat speed plus climbing rate), scaled to the ride's total time.
  let clock = 0;
  for (let i = 1; i < COUNT; i += 1) {
    const rise = Math.max(0, samples[i]!.ele - samples[i - 1]!.ele);
    const slow = samples[i]!.surface === 'paved' ? 1 : 0.84;
    clock += step / 1000 / (21 * slow) + rise / 600;
    samples[i]!.minute = clock;
  }
  const minutes = route.duration / 60;
  for (const sample of samples) {
    sample.minute *= minutes / clock;
  }
  return {
    ascent: Math.round(route.ascent),
    conditions,
    key,
    km: route.distance / 1000,
    minutes,
    name: route.name,
    profile: route.profileName,
    route,
    samples,
    start: new Date(conditions.startTime),
  };
};

export const rides: Ride[] = [build('swim', swim), build('chill', chill), build('fast', fast), build('climb', climb)];

/** Clock time at the ride, whatever time zone the viewer is in. */
export const clock = (ride: Ride, minute: number): string =>
  new Date(ride.start.getTime() + minute * 60_000).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Berlin',
  });

export const minuteOf = (ride: Ride, time: string): number => (new Date(time).getTime() - ride.start.getTime()) / 60_000;

export const span = (minutes: number): string => {
  const whole = Math.round(minutes);
  return whole < 60 ? `${whole} min` : `${Math.floor(whole / 60)} h ${String(whole % 60).padStart(2, '0')}`;
};
export const km = (metres: number): string => (metres / 1000).toFixed(1);

export const nearest = (ride: Ride, at: number): Sample =>
  ride.samples[Math.max(0, Math.min(COUNT - 1, Math.round((at / ride.samples.at(-1)!.at) * (COUNT - 1))))]!;
export const atMinute = (ride: Ride, minute: number): Sample =>
  ride.samples.find((s) => s.minute >= minute) ?? ride.samples.at(-1)!;

export const temperatureAt = (ride: Ride, minute: number): number | null => {
  const hours = (ride.conditions.forecast?.tiles ?? []).filter((tile) => tile.type === 'hour');
  const best = hours.toSorted((a, b) => Math.abs(minuteOf(ride, a.time) - minute) - Math.abs(minuteOf(ride, b.time) - minute))[0];
  return best === undefined ? null : Math.round(best.temperature);
};

export type Run<T> = { from: number; to: number; value: T };
/** Neighbouring samples with the same value, joined. */
export const runs = <T,>(samples: Sample[], pick: (s: Sample) => T): Run<T>[] => {
  const result: Run<T>[] = [];
  for (const sample of samples) {
    const last = result.at(-1);
    const value = pick(sample);
    if (last !== undefined && last.value === value) {
      last.to = sample.at;
    } else {
      if (last !== undefined) {
        last.to = sample.at;
      }
      result.push({ from: sample.at, to: sample.at, value });
    }
  }
  return result;
};

export const shareOf = (ride: Ride, test: (s: Sample) => boolean): number =>
  ride.samples.filter(test).length / ride.samples.length;

export type Steep = 0 | 1 | 2 | 3;
export const steep = (grade: number): Steep => (grade >= 9 ? 3 : grade >= 6 ? 2 : grade >= 3 ? 1 : 0);
export const STEEP_LABEL = ['Under 3 %', '3 to 6 %', '6 to 9 %', 'Over 9 %'] as const;
export const SURFACE_LABEL: Record<Surface, string> = { ferry: 'Ferry', gravel: 'Gravel', paved: 'Asphalt', rough: 'Rough' };
export const TRAFFIC_LABEL: Record<Traffic, string> = { cars: 'With cars', free: 'Car-free', quiet: 'Quiet road' };
export const windWord = (wind: number): string =>
  Math.abs(wind) < 2 ? 'No wind' : `${Math.abs(Math.round(wind))} km/h ${wind > 0 ? 'tailwind' : 'headwind'}`;
