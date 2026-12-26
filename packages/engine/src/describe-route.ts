import type { LatLon, RideWishes, Route, StopPoint } from '@odo/contract';

import { shadeShare } from './advice.ts';
import { difficultyFor, estimateDuration } from './effort.ts';
import type { RiderModel } from './effort.ts';
import { ascentAndDescent, describeClimbs, findClimbs, sampleElevation, sparkline } from './elevation.ts';
import { simplifyLine } from './generate.ts';
import { distanceBetween, nearestOnTrack, toLatLon, trackLength } from './geo.ts';
import type { Line } from './raw-route.ts';
import { buildSections } from './sections.ts';
import { findTurns } from './turns.ts';
import { describeRoads, describeTerrain, roadSpans, sharesOf, terrainSpans } from './ways.ts';

/** Everything about a route that follows from the line and who rides it. */
export type RouteFacts = Omit<
  Route,
  | 'color'
  | 'createdAt'
  | 'id'
  | 'name'
  | 'profileId'
  | 'profileName'
  | 'ridden'
  | 'saved'
  | 'shareId'
  | 'startTime'
> & {
  /** Share of the route under trees, 0 to 1. */
  readonly shade: number;
};

export const unpavedShare = (route: Pick<Route, 'terrain'>): number =>
  sharesOf(route.terrain)
    .filter(({ kind }) => kind === 'gravel' || kind === 'dirt')
    .reduce((sum, { share }) => sum + share, 0);

export const describeRoute = (
  line: Line,
  rider: RiderModel,
  wishes: RideWishes,
  stop: (LatLon & { readonly label: string }) | null,
): RouteFacts => {
  const [first] = line.track;
  if (first === undefined) {
    throw new Error('A route needs at least one point.');
  }
  const samples = sampleElevation(line.track);
  const heights = samples.map((sample) => sample.elevation);
  const distance = trackLength(line.track);
  const { ascent, descent } = ascentAndDescent(samples);
  const climbs = findClimbs(samples);
  const terrain = terrainSpans(line);
  const roads = roadSpans(line);
  const duration = estimateDuration(rider, terrain, ascent);
  const stops: StopPoint[] =
    stop === null || wishes.stop === 'none'
      ? []
      : [{ ...stop, at: nearestOnTrack(line.track, stop).at, kind: wishes.stop }];
  const pieces = line.ways.map((tags, index) => {
    const from = line.track[index];
    const to = line.track[index + 1];
    return {
      length: from === undefined || to === undefined ? 0 : distanceBetween(toLatLon(from), toLatLon(to)),
      tags,
    };
  });
  return {
    ascent,
    averageSpeed: distance / 1000 / (duration / 3600),
    climbs,
    descent,
    difficulty: difficultyFor(rider, distance, ascent, unpavedShare({ terrain })),
    distance,
    duration,
    maxElevation: Math.max(...heights),
    minElevation: Math.min(...heights),
    roads,
    sections: buildSections(line, samples, roads),
    shade: shadeShare(pieces),
    sparkline: sparkline(line.track),
    start: toLatLon(first),
    stops,
    terrain,
    texts: {
      elevation: describeClimbs(climbs, ascent, distance),
      roads: describeRoads(roads),
      terrain: describeTerrain(terrain),
    },
    track: simplifyLine(line),
    turns: findTurns(line),
    wishes,
  };
};
