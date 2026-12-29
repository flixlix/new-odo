import type { TrackPoint, WindEffect } from '@odo/contract';

import { trackLength } from './geo.ts';
import type { Moving, WeatherStation } from './weather.ts';
import { timeAt, weatherAt, windEffects } from './weather.ts';

/** What the weather does to a ride, in numbers that can be compared. */
export type RideOutlook = {
  /** Seconds that the wind adds to the ride, or takes off it. */
  readonly windCost: number;
  /** How much more the wind helps on the second half than on the first, in km/h. Above zero is headwind first. */
  readonly homeward: number;
  /** Highest chance of rain on the way, in per cent. */
  readonly rainChance: number;
  /** Shares of the ride, 0 to 1. */
  readonly wet: number;
  readonly dark: number;
  /** Degrees, on average. */
  readonly temperature: number;
};

/**
 * Wind is measured ten metres up. A rider feels about 60 % of it, and at the same effort
 * gives up or gains about half of what they feel.
 */
const FELT = 0.3;

const mean = (values: readonly number[]): number =>
  values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;

/** Seconds more than without wind. */
export const windCostOf = (effects: readonly WindEffect[], { distance, duration }: Moving): number => {
  if (effects.length < 2 || distance === 0) {
    return 0;
  }
  const speed = (distance / duration) * 3.6;
  const length = distance / 1000 / effects.length;
  return effects.reduce((sum, { effect }) => {
    const windy = Math.max(speed * 0.45, speed + effect * FELT);
    return sum + (length / windy - length / speed) * 3600;
  }, 0);
};

/** Above zero when the wind is in the face on the way out and pushes on the way home. */
export const homewardWind = (effects: readonly WindEffect[], distance: number): number =>
  mean(effects.filter(({ at }) => at >= distance / 2).map(({ effect }) => effect)) -
  mean(effects.filter(({ at }) => at < distance / 2).map(({ effect }) => effect));

export const outlookFor = (
  track: readonly TrackPoint[],
  stations: readonly WeatherStation[],
  moving: Moving,
): RideOutlook | null => {
  const samples = Array.from({ length: 13 }, (_, index) => (moving.distance * index) / 12).flatMap(
    (at) => weatherAt(stations, at, timeAt(moving, at)) ?? [],
  );
  if (samples.length < 13) {
    return null;
  }
  const effects = windEffects(track, stations, moving, 24);
  return {
    dark: samples.filter(({ night }) => night).length / samples.length,
    homeward: homewardWind(effects, moving.distance),
    rainChance: Math.max(...samples.map(({ rainChance }) => rainChance)),
    temperature: mean(samples.map(({ temperature }) => temperature)),
    wet: samples.filter(({ rain, rainChance }) => rain >= 0.2 || rainChance >= 60).length / samples.length,
    windCost: windCostOf(effects, moving),
  };
};

/** Everything bad about the weather of a ride, in minutes that a rider would ride longer to avoid it. */
export const hardship = ({ dark, homeward, rainChance, temperature, wet, windCost }: RideOutlook): number =>
  windCost / 60 +
  wet * 45 +
  rainChance * 0.1 +
  dark * 40 +
  Math.max(0, temperature - 26) * 3 +
  Math.max(0, 6 - temperature) * 2 -
  Math.max(-8, Math.min(8, homeward)) * 0.5;

export type Departure = { readonly time: number; readonly outlook: RideOutlook; readonly hardship: number };

const HOUR = 3_600_000;

/** The same ride, setting off at each full hour from `from` on, as far as the forecast goes. */
export const departuresOf = (
  track: readonly TrackPoint[],
  stations: readonly WeatherStation[],
  moving: Moving,
  { from, hours }: { readonly from: number; readonly hours: number },
): Departure[] =>
  Array.from({ length: hours }, (_, index) => from + index * HOUR).flatMap((time) => {
    const outlook = outlookFor(track, stations, { ...moving, start: time });
    return outlook === null ? [] : [{ hardship: hardship(outlook), outlook, time }];
  });

/** The same way in the other direction. */
export const reverseTrack = (track: readonly TrackPoint[]): TrackPoint[] => {
  const length = trackLength(track);
  return track.toReversed().map(([lon, lat, elevation, at]) => [lon, lat, elevation, length - at]);
};

/** What the weather would do on the same ride the other way round. */
export const reversedOutlook = (
  track: readonly TrackPoint[],
  stations: readonly WeatherStation[],
  { start, duration, distance }: Moving,
): RideOutlook | null =>
  outlookFor(
    reverseTrack(track),
    stations.map((station) => ({ ...station, at: distance - station.at })),
    { distance, duration, start },
  );
