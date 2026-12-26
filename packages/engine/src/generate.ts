import type { Direction, LatLon, Place, RideWishes, Stop, TrackPoint } from '@odo/contract';

import type { RiderModel } from './effort.ts';
import { distanceForDuration, estimateDuration } from './effort.ts';
import { ascentAndDescent, sampleElevation } from './elevation.ts';
import {
  bearingBetween,
  bearingDifference,
  destination,
  pointAt,
  distanceBetween,
  toLatLon,
  trackLength,
} from './geo.ts';
import type { Line, RawRoute, WayTags } from './raw-route.ts';
import { overlapShare, removeSpurs, toLine } from './raw-route.ts';
import { roadSpans, roadTypeOf, sharesOf, terrainOf, terrainSpans } from './ways.ts';

/** Metres of ascent per kilometre that each preference aims for. */
const ASCENT_PER_KM: Readonly<Record<RideWishes['elevation'], number>> = {
  flat: 3,
  hilly: 15,
  max: 30,
  rolling: 8,
};

const BEARINGS: Readonly<Record<Exclude<Direction, 'any'>, number>> = {
  e: 90,
  n: 0,
  ne: 45,
  nw: 315,
  s: 180,
  se: 135,
  sw: 225,
  w: 270,
};

export type RoutingRequest = {
  readonly waypoints: readonly LatLon[];
  readonly wishes: RideWishes;
  /** A spot the route must stay away from, such as a closed road. */
  readonly avoid: LatLon | null;
};

export type RouteEngine = (request: RoutingRequest) => Promise<RawRoute>;

export type StopFinder = (
  kind: Exclude<Stop, 'none'>,
  around: LatLon,
  radius: number,
) => Promise<readonly Place[]>;

export type GenerateRequest = {
  readonly start: LatLon;
  readonly wishes: RideWishes;
  readonly rider: RiderModel;
  /** Same seed and inputs, same loop. A new one gives a different ride. */
  readonly seed: number;
};

export type Loop = Line & { readonly stop: Place | null; readonly score: number };

export class NoRouteError extends Error {
  public override readonly name = 'NoRouteError';
}

export const ascentPerKm = (wishes: RideWishes): number => ASCENT_PER_KM[wishes.elevation];

export const targetDistance = (wishes: RideWishes, rider: RiderModel): number =>
  wishes.length.by === 'distance'
    ? wishes.length.km * 1000
    : distanceForDuration(rider, wishes.length.minutes, Math.min(20, ascentPerKm(wishes)));

/** A small deterministic generator (Park and Miller), so a suggestion can be reproduced. */
export const random = (seed: number): (() => number) => {
  const modulus = 2_147_483_647;
  let state = (Math.abs(Math.trunc(seed)) % (modulus - 1)) + 1;
  const next = (): number => {
    state = (state * 48_271) % modulus;
    return state / modulus;
  };
  // Neighbouring seeds start out alike, so skip the first few values.
  next();
  next();
  next();
  return next;
};

/** How much longer roads are than the straight lines between waypoints. */
const DETOUR = 1.32;

/** Points on a circle through the start, whose centre lies towards `bearing`. */
export const loopWaypoints = (
  start: LatLon,
  bearing: number,
  distance: number,
  clockwise: boolean,
  squash: number,
): LatLon[] => {
  const radius = distance / DETOUR / (4 * Math.SQRT2);
  const centre = destination(start, bearing, radius);
  const turn = clockwise ? 1 : -1;
  const corners = [90, 180, 270].map((angle) =>
    destination(centre, bearing + 180 + turn * angle, radius * (angle === 180 ? 1 : squash)),
  );
  return [start, ...corners, start];
};

/** A loop out to a stop and home another way. */
const stopWaypoints = (start: LatLon, stop: LatLon, distance: number, clockwise: boolean): LatLon[] => {
  const straight = distanceBetween(start, stop);
  const bearing = bearingBetween(start, stop);
  const legs = distance / DETOUR / 2;
  // Height of the triangle that makes both legs together as long as we need.
  const height = Math.sqrt(Math.max(0, (legs / 2) ** 2 - (straight / 2) ** 2));
  const middle = destination(start, bearing, straight / 2);
  const side = clockwise ? 90 : -90;
  const offset = Math.max(800, height);
  return [
    start,
    destination(middle, bearing - side, offset),
    stop,
    destination(middle, bearing + side, offset),
    start,
  ];
};

/** One loop worth trying. Its size can change without changing its shape. */
type Candidate = {
  readonly stop: Place | null;
  readonly bearing: number;
  readonly clockwise: boolean;
  readonly squash: number;
  readonly distance: number;
};

const waypointsOf = (start: LatLon, candidate: Candidate): LatLon[] =>
  candidate.stop === null
    ? loopWaypoints(start, candidate.bearing, candidate.distance, candidate.clockwise, candidate.squash)
    : stopWaypoints(start, candidate.stop, candidate.distance, candidate.clockwise);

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

export const scoreLine = (line: Line, request: GenerateRequest): number => {
  const distance = trackLength(line.track);
  const { wishes, rider } = request;
  const { ascent } = ascentAndDescent(sampleElevation(line.track));
  const climbing = ascent / (distance / 1000);
  const wanted = ascentPerKm(wishes);
  const terrain = sharesOf(terrainSpans(line));
  const paved = terrain.find((share) => share.kind === 'asphalt')?.share ?? 0;
  const cobbles = terrain.find((share) => share.kind === 'cobblestones')?.share ?? 0;
  const cars = sharesOf(roadSpans(line)).find((share) => share.kind === 'country_road')?.share ?? 0;
  const pavedTarget =
    { mixed: 0.55, paved: 1, unpaved: 0.2 }[wishes.surface] - rider.calibration.unpavedTaste * 0.15;
  const climbPenalty =
    wishes.elevation === 'flat' || wishes.elevation === 'max'
      ? (Math.max(0, wishes.elevation === 'flat' ? climbing - wanted : wanted - climbing) / 12) * 1.2
      : Math.abs(climbing - wanted) / 12;
  const surfacePenalty =
    wishes.surface === 'mixed' ? Math.abs(paved - pavedTarget) * 0.6 : Math.abs(paved - pavedTarget);
  const carPenalty = cars * ((wishes.quiet ? 2 : 0.8) - rider.calibration.trafficTolerance);
  return (
    Math.abs(fitOf(line, request) - 1) * 5 +
    climbPenalty +
    surfacePenalty +
    carPenalty +
    cobbles * 2 +
    overlapShare(line.track) * 3
  );
};

const straightestStops = (places: readonly Place[], request: GenerateRequest, target: number): Place[] => {
  const { start, wishes } = request;
  const ideal = target / DETOUR / 3;
  const cost = (place: Place): number => {
    const away = Math.abs(distanceBetween(start, place) - ideal) / ideal;
    const turn =
      wishes.direction === 'any'
        ? 0
        : bearingDifference(bearingBetween(start, place), BEARINGS[wishes.direction]) / 90;
    return away + turn;
  };
  return places
    .filter(
      (place) =>
        distanceBetween(start, place) < target / DETOUR / 2.05 && distanceBetween(start, place) > 700,
    )
    .toSorted((a, b) => cost(a) - cost(b));
};

const firstCandidates = (request: GenerateRequest, stops: readonly Place[], target: number): Candidate[] => {
  const next = random(request.seed);
  if (stops.length > 0) {
    // Different seeds start from different stops, but always among the best few.
    const offset = Math.floor(next() * Math.min(3, stops.length));
    const chosen = [stops[offset], stops[(offset + 1) % stops.length]].filter((stop) => stop !== undefined);
    return chosen.flatMap((stop) =>
      [true, false].map((clockwise) => ({ bearing: 0, clockwise, distance: target, squash: 1, stop })),
    );
  }
  const { direction } = request.wishes;
  const base = direction === 'any' ? next() * 360 : BEARINGS[direction];
  const offsets = direction === 'any' ? [0, 90, 180, 270] : [0, -22, 22, 0];
  return offsets.map((offset, index) => ({
    bearing: base + offset,
    clockwise: index % 2 === 0,
    distance: target,
    squash: 0.8 + next() * 0.35,
    stop: null,
  }));
};

const usable = (line: Line, target: number): boolean =>
  line.track.length > 10 && trackLength(line.track) > target * 0.35;
const describeFailure = (results: readonly PromiseSettledResult<Loop | null>[]): string => {
  const failed = results.find((result) => result.status === 'rejected');
  return failed === undefined ? 'every loop was too short' : String(failed.reason);
};

/**
 * Loops are searched for, not computed: route a few differently shaped ones,
 * score them against the wishes, then resize the best one towards its target.
 */
export const generateLoop = async (
  request: GenerateRequest,
  engine: RouteEngine,
  findStops: StopFinder,
): Promise<Loop> => {
  const { wishes, start } = request;
  const target = targetDistance(wishes, request.rider);
  const places = wishes.stop === 'none' ? [] : await findStops(wishes.stop, start, target / DETOUR / 2.05);
  const stops = straightestStops(places, request, target);
  const ride = async (candidate: Candidate): Promise<Loop | null> => {
    const raw = await engine({ avoid: null, waypoints: waypointsOf(start, candidate), wishes });
    const line = toLine(removeSpurs(raw, candidate.stop));
    return usable(line, target) ? { ...line, score: scoreLine(line, request), stop: candidate.stop } : null;
  };
  const attempts = async (
    candidates: readonly Candidate[],
  ): Promise<{ candidate: Candidate; loop: Loop }[]> => {
    const results = await Promise.allSettled(candidates.map(ride));
    const loops = results.flatMap((result, index) => {
      const candidate = candidates[index];
      return result.status === 'fulfilled' && result.value !== null && candidate !== undefined
        ? [{ candidate, loop: result.value }]
        : [];
    });
    if (loops.length === 0) {
      throw new NoRouteError(`No loop found: ${describeFailure(results)}`);
    }
    return loops;
  };

  const found = await attempts(firstCandidates(request, stops, target)).catch(async (error: unknown) => {
    // Coasts and mountains: try the same search closer to the start before giving up.
    if (error instanceof NoRouteError) {
      return attempts(firstCandidates({ ...request, seed: request.seed + 1 }, [], target * 0.7));
    }
    throw error;
  });

  const resized = new Set<Candidate>();
  for (let round = 0; round < 3; round += 1) {
    const ranked = found.toSorted((a, b) => a.loop.score - b.loop.score);
    const [best] = ranked;
    // Resizing the same loop again would only bring the same answer, so then the runner-up has a go.
    const next = ranked.find(({ candidate }) => !resized.has(candidate));
    if (best === undefined || next === undefined || Math.abs(fitOf(best.loop, request) - 1) < 0.08) {
      break;
    }
    resized.add(next.candidate);
    const scale = Math.max(0.5, Math.min(1.8, 1 / fitOf(next.loop, request)));
    const candidate: Candidate = { ...next.candidate, distance: next.candidate.distance * scale };
    // Each round builds on what the last one found, so they cannot run side by side.
    // oxlint-disable-next-line no-await-in-loop
    found.push(...(await attempts([candidate]).catch(() => [])));
  }

  const [best] = found.toSorted((a, b) => a.loop.score - b.loop.score);
  if (best === undefined) {
    throw new NoRouteError('No loop found');
  }
  return best.loop;
};

const connect = async (request: RoutingRequest, engine: RouteEngine): Promise<Line> => {
  const line = toLine(removeSpurs(await engine(request), null));
  if (line.track.length < 2) {
    throw new NoRouteError('No way found from here');
  }
  return line;
};

/** The way home from wherever the rider is, for rain or tired legs. */
export const generateReturn = async (
  position: LatLon,
  home: LatLon,
  wishes: RideWishes,
  engine: RouteEngine,
): Promise<Line> => connect({ avoid: null, waypoints: [position, home], wishes }, engine);

/** Back onto the planned track and along what is left of it, around a closed road if there is one. */
export const generateRejoin = async (
  position: LatLon,
  planned: { readonly track: readonly TrackPoint[]; readonly at: number; readonly blocked: boolean },
  wishes: RideWishes,
  engine: RouteEngine,
): Promise<Line> => {
  const total = trackLength(planned.track);
  const ahead = Math.min(total, planned.at + (planned.blocked ? 1200 : 400));
  const step = Math.max(2500, (total - ahead) / 10);
  const waypoints = [position];
  for (let at = ahead; at < total; at += step) {
    waypoints.push(toLatLon(pointAt(planned.track, at)));
  }
  waypoints.push(toLatLon(pointAt(planned.track, total)));
  const closed = toLatLon(pointAt(planned.track, Math.min(total, planned.at + 80)));
  return connect({ avoid: planned.blocked ? closed : null, waypoints, wishes }, engine);
};

/** Thins out a track for storage without moving it by more than about three metres. */
export const simplifyLine = (line: Line): TrackPoint[] => {
  const kept: TrackPoint[] = [];
  let previousTags: WayTags | undefined;
  for (const [index, point] of line.track.entries()) {
    const last = kept.at(-1);
    const next = line.track[index + 1];
    const tags = line.ways[index];
    const changesWay =
      tags !== undefined &&
      previousTags !== undefined &&
      (terrainOf(tags) !== terrainOf(previousTags) || roadTypeOf(tags) !== roadTypeOf(previousTags));
    const straight =
      last !== undefined &&
      next !== undefined &&
      point[3] - last[3] < 60 &&
      bearingDifference(
        bearingBetween(toLatLon(last), toLatLon(point)),
        bearingBetween(toLatLon(point), toLatLon(next)),
      ) < 4;
    if (!straight || changesWay) {
      kept.push([
        Math.round(point[0] * 1e5) / 1e5,
        Math.round(point[1] * 1e5) / 1e5,
        Math.round(point[2] * 10) / 10,
        Math.round(point[3] * 10) / 10,
      ]);
    }
    previousTags = tags;
  }
  return kept;
};
