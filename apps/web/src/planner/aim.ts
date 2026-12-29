import type { LatLon } from '@odo/contract';
import { destination, pointAt, toLatLon, toLine, trackLength } from '@odo/engine';
import type { Taste } from '@odo/engine';

import type { Seen } from './land.ts';

/** What lies around a place, before there is a road to it. */
export type LandAt = (place: LatLon) => Promise<Seen>;

/** Places along a shape where odo looks at the map. */
const LOOKS = 28;

/** How little the land under a shape suits the rider. A first guess, but one that costs nothing. */
export const landCost = async (
  places: readonly LatLon[],
  tastes: readonly Taste[],
  landAt: LandAt,
): Promise<number> => {
  const { track } = toLine({
    junctions: [],
    points: places.map(({ lat, lon }) => ({ elevation: 0, lat, lon })),
    ways: [],
  });
  const length = trackLength(track);
  const seen = await Promise.all(
    Array.from({ length: LOOKS }, async (_, index) =>
      landAt(toLatLon(pointAt(track, (length * (index + 0.5)) / LOOKS))),
    ),
  );
  const share = (kind: keyof Seen): number => seen.filter((land) => land[kind]).length / LOOKS;
  const [shore, forest] = [share('shore'), share('forest')];
  const asked = (taste: Taste, much: number): number => (tastes.includes(taste) ? much : 0);
  // Over a lake there is only a ferry, or a long way around.
  return (
    share('lake') * 12 +
    share('town') * (0.8 + asked('quiet', 0.6) + asked('flow', 1.2)) -
    shore * (0.5 + asked('water', 15) + asked('scenery', 1.6)) -
    forest * (0.3 + asked('shade', 12) + asked('scenery', 1))
  );
};

/** Metres around a corner where a better place for it could be, the nearest first. */
const RINGS = [600, 1200, 2000, 3000];
const SIDES = [0, 45, 90, 135, 180, 225, 270, 315];

/** The nearest place by the water, or in the woods, for a rider who asked for that. */
export const betterPlace = async (
  place: LatLon,
  tastes: readonly Taste[],
  landAt: LandAt,
): Promise<LatLon> => {
  const wants = [
    ...(tastes.includes('water') ? (['shore'] as const) : []),
    ...(tastes.includes('shade') ? (['forest'] as const) : []),
  ];
  if (wants.length === 0) {
    return place;
  }
  const around = [place, ...RINGS.flatMap((ring) => SIDES.map((side) => destination(place, side, ring)))];
  const lands = await Promise.all(around.map(landAt));
  const suits = (land: Seen): boolean => !land.lake && wants.some((want) => land[want]);
  return around.find((_, index) => lands[index] !== undefined && suits(lands[index])) ?? place;
};
