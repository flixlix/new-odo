import { colors } from '@odo/map-style';

import { clamp, mix } from './camera.ts';
import data from './ride.json' with { type: 'json' };

export type Lens = 'climbs' | 'loop' | 'surface' | 'wind';

/** A stretch of the way in one colour, in kilometres from the start. */
export type Stretch = { readonly from: number; readonly to: number; readonly color: string };

export type Place = {
  readonly x: number;
  readonly y: number;
  /** Metres above the sea. */
  readonly elevation: number;
};

const COLORS: Readonly<Record<string, string>> = {
  asphalt: colors.terrainAsphalt,
  extreme: colors.climbExtreme,
  gravel: colors.terrainGravel,
  hard: colors.climbHard,
  head: colors.headwind,
  light: colors.climbLight,
  medium: colors.climbMedium,
  side: '#b9c7c1',
  tail: colors.tailwind,
};

const stretches = (
  parts: readonly { readonly from: number; readonly to: number; readonly kind: string }[],
): Stretch[] => parts.map(({ from, kind, to }) => ({ color: COLORS[kind] ?? colors.primary, from, to }));

/** A real ride from odo: from the station in Stockach to the beach in Sipplingen and back. */
export const RIDE = {
  climbTops: data.climbs.map(({ top }) => top),
  distance: data.distance,
  places: data.places.map(({ at: [x = 0, y = 0], name }) => ({ name, x, y })),
  points: data.points.map(([x = 0, y = 0, elevation = 0]): Place => ({ elevation, x, y })),
  swimAt: data.swimAt,
};

export const LOWEST = Math.min(...RIDE.points.map(({ elevation }) => elevation));
export const HIGHEST = Math.max(...RIDE.points.map(({ elevation }) => elevation));

/** What lies between the coloured stretches keeps the colour of the way itself. */
export const PLAIN: Readonly<Record<Lens, string>> = {
  climbs: '#ffffff',
  loop: colors.primary,
  surface: colors.terrainAsphalt,
  wind: '#b9c7c1',
};

export const STRETCHES: Readonly<Record<Lens, readonly Stretch[]>> = {
  climbs: stretches(data.climbs.flatMap(({ pieces }) => pieces)),
  loop: [],
  surface: stretches(data.surface),
  wind: stretches(data.wind),
};

/** Where the rider is after some kilometres. The points are evenly spaced. */
export const placeAt = (km: number): Place => {
  const position = clamp(km / RIDE.distance) * (RIDE.points.length - 1);
  const before = RIDE.points[Math.floor(position)];
  const after = RIDE.points[Math.ceil(position)];
  if (before === undefined || after === undefined) {
    throw new Error('The ride has no points.');
  }
  const share = position % 1;
  return {
    elevation: mix(before.elevation, after.elevation, share),
    x: mix(before.x, after.x, share),
    y: mix(before.y, after.y, share),
  };
};

/** The points of a stretch, with its exact ends. */
export const placesBetween = (from: number, to: number): Place[] => {
  const step = RIDE.distance / (RIDE.points.length - 1);
  return [
    placeAt(from),
    ...RIDE.points.slice(Math.floor(from / step) + 1, Math.max(0, Math.ceil(to / step))),
    placeAt(to),
  ];
};

/** The stretches of a lens up to some kilometre, for a colour that runs along the way. */
export const upTo = (lens: Lens, km: number): Stretch[] =>
  STRETCHES[lens].filter(({ from }) => from < km).map((part) => ({ ...part, to: Math.min(part.to, km) }));

/** And the ones from there on. */
export const beyond = (lens: Lens, km: number): Stretch[] =>
  STRETCHES[lens].filter(({ to }) => to > km).map((part) => ({ ...part, from: Math.max(part.from, km) }));
