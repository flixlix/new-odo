import type { LatLon, RideWishes, RoadType } from '@odo/contract';

import type { RiderModel } from './effort.ts';
import { distanceForDuration, estimateDuration } from './effort.ts';
import { ascentAndDescent, sampleElevation } from './elevation.ts';
import { trackLength } from './geo.ts';
import type { Line } from './raw-route.ts';
import { overlapShare } from './raw-route.ts';
import { roadSpans, sharesOf, staysOnRoad, terrainSpans } from './ways.ts';

/** Metres of ascent per kilometre that each preference aims for. */
const ASCENT_PER_KM: Readonly<Record<RideWishes['elevation'], number>> = {
  flat: 3,
  hilly: 15,
  max: 30,
  rolling: 8,
};

export type GenerateRequest = {
  readonly start: LatLon;
  readonly wishes: RideWishes;
  readonly rider: RiderModel;
  /** Same seed and inputs, same loop. A new one gives a different ride. */
  readonly seed: number;
};

export const ascentPerKm = (wishes: RideWishes): number => ASCENT_PER_KM[wishes.elevation];

/** `climbing` in metres per kilometre is what the land has to offer, if that is known. */
export const targetDistance = (
  wishes: RideWishes,
  rider: RiderModel,
  climbing = Math.min(20, ascentPerKm(wishes)),
): number =>
  wishes.length.by === 'distance'
    ? wishes.length.km * 1000
    : distanceForDuration(rider, wishes.length.minutes, climbing);

/**
 * How long the ride is compared to what was asked, where 1 is exactly right.
 * Hills are only known once there is a route, so time is measured on the route itself.
 */
export const fitOf = (line: Line, { wishes, rider }: GenerateRequest): number => {
  if (wishes.length.by === 'distance') {
    return trackLength(line.track) / (wishes.length.km * 1000);
  }
  const { ascent } = ascentAndDescent(sampleElevation(line.track));
  return estimateDuration(rider, terrainSpans(line), ascent) / (wishes.length.minutes * 60);
};

/** Off by no more than this, a ride is as long as it was asked for. */
export const FITS = 0.1;

export const lengthPenalty = (fit: number): number => {
  const off = Math.abs(fit - 1);
  return off * 5 + Math.max(0, off - FITS) * 10;
};

/** Climbs are welcome in a hilly ride and a pity in a flat one. Between the two, it should be about right. */
export const climbPenalty = (climbing: number, wishes: RideWishes): number => {
  const wanted = ascentPerKm(wishes);
  return wishes.elevation === 'flat' || wishes.elevation === 'max'
    ? (Math.max(0, wishes.elevation === 'flat' ? climbing - wanted : wanted - climbing) / 12) * 1.2
    : Math.abs(climbing - wanted) / 12;
};

export const scoreLine = (line: Line, request: GenerateRequest): number => {
  const distance = trackLength(line.track);
  const { wishes, rider } = request;
  const { ascent } = ascentAndDescent(sampleElevation(line.track));
  const climbing = ascent / (distance / 1000);
  const terrain = sharesOf(terrainSpans(line));
  const paved = terrain.find((share) => share.kind === 'asphalt')?.share ?? 0;
  const cobbles = terrain.find((share) => share.kind === 'cobblestones')?.share ?? 0;
  const roads = sharesOf(roadSpans(line));
  const shareOn = (kind: RoadType): number => roads.find((share) => share.kind === kind)?.share ?? 0;
  const onRoad = staysOnRoad(rider.bike, wishes);
  const pavedTarget =
    { mixed: 0.55, paved: 1, unpaved: 0.2 }[wishes.surface] - rider.calibration.unpavedTaste * 0.15;
  const surfacePenalty =
    wishes.surface === 'mixed' ? Math.abs(paved - pavedTarget) * 0.6 : Math.abs(paved - pavedTarget);
  // Who asks for the road does not mind cars as such, but may still want few of them.
  const cars = { calm: onRoad ? 1 : 2, usual: onRoad ? 0 : 0.8 }[wishes.quiet ? 'calm' : 'usual'];
  const carPenalty = shareOn('country_road') * (cars - rider.calibration.trafficTolerance);
  const cyclewayPenalty = onRoad ? shareOn('cycleway') * 1.5 : 0;
  return (
    lengthPenalty(fitOf(line, request)) +
    climbPenalty(climbing, wishes) +
    surfacePenalty +
    carPenalty +
    cyclewayPenalty +
    cobbles * 2 +
    overlapShare(line.track) * 3
  );
};
