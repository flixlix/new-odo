import type { LatLon } from '@odo/contract';

import { destination, distanceBetween } from './geo.ts';

/** The height above sea level at each place, in the same order. */
export type HeightFinder = (places: readonly LatLon[]) => Promise<readonly number[]>;

type Spot = LatLon & { readonly height: number };

/** What a loop through these waypoints would be like, going by the lie of the land. */
export type Outlook = {
  /** Metres of ascent per kilometre. */
  readonly climbing: number;
  /** Share of the way, 0 to 1, that seems to lie on a lake. */
  readonly water: number;
};
export type Relief = (waypoints: readonly LatLon[]) => Outlook;

/** As many places as Open-Meteo tells the heights of in one request. */
const SPOTS = 100;

/** Degrees between one spot and the next, which spreads them evenly over a disc like seeds in a sunflower. */
const GOLDEN_ANGLE = 137.507764;

/** Roads climb more than the smooth land between spots a few kilometres apart. */
const ROADS_CLIMB = 1.5;

const spotsAround = (start: LatLon, reach: number): LatLon[] =>
  Array.from({ length: SPOTS }, (_, index) =>
    destination(start, index * GOLDEN_ANGLE, reach * Math.sqrt((index + 0.5) / SPOTS)),
  );

/** Lakes are perfectly level in terrain models, and land hardly ever is. */
const LEVEL = 0.3;

/** The height between the nearest spots, the closer ones counting more, and whether they are all level. */
const landAt = (spots: readonly Spot[], place: LatLon): { height: number; level: boolean } => {
  const nearest = spots
    .map(({ height, ...spot }) => ({ away: Math.max(1, distanceBetween(spot, place)), height }))
    .toSorted((a, b) => a.away - b.away)
    .slice(0, 4);
  const weights = nearest.map(({ away }) => 1 / away ** 2);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const heights = nearest.map(({ height }) => height);
  return {
    height: heights.reduce((sum, height, index) => sum + height * (weights[index] ?? 0), 0) / total,
    level: Math.max(...heights) - Math.min(...heights) < LEVEL,
  };
};

const placesBetween = (from: LatLon, to: LatLon, step: number): LatLon[] => {
  const count = Math.max(1, Math.round(distanceBetween(from, to) / step));
  return Array.from({ length: count }, (_, index) => {
    const share = (index + 1) / count;
    return { lat: from.lat + (to.lat - from.lat) * share, lon: from.lon + (to.lon - from.lon) * share };
  });
};

/** Looks at the land within `reach` metres once, to tell hilly loops from flat ones before asking for a route. */
export const surveyRelief = async (
  start: LatLon,
  reach: number,
  findHeights: HeightFinder,
): Promise<Relief | null> => {
  const places = spotsAround(start, reach);
  const heights = await findHeights(places);
  if (heights.length !== places.length) {
    return null;
  }
  const spots = places.map((place, index) => ({ ...place, height: heights[index] ?? 0 }));
  const step = reach / Math.sqrt(SPOTS) / 2;
  return (waypoints) => {
    const [first] = waypoints;
    if (first === undefined) {
      return { climbing: 0, water: 0 };
    }
    const way = waypoints
      .slice(1)
      .flatMap((to, index) => placesBetween(waypoints[index] ?? first, to, step))
      .map((place) => ({ ...place, ...landAt(spots, place) }));
    let { height } = landAt(spots, first);
    let from: LatLon = first;
    let ascent = 0;
    let distance = 0;
    for (const place of way) {
      ascent += Math.max(0, place.height - height);
      distance += distanceBetween(from, place);
      ({ height } = place);
      from = place;
    }
    return {
      climbing: distance > 0 ? (ascent / (distance / 1000)) * ROADS_CLIMB : 0,
      water: way.length > 0 ? way.filter(({ level }) => level).length / way.length : 0,
    };
  };
};
