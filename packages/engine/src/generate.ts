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
import { isFerry, roadSpans, roadTypeOf, sharesOf, terrainOf, terrainSpans } from './ways.ts';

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

const FIT_WEIGHT = 5;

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
    Math.abs(fitOf(line, request) - 1) * FIT_WEIGHT +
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

/** Differently shaped loops, the most promising first. */
const candidatesFor = (request: GenerateRequest, stops: readonly Place[], target: number): Candidate[] => {
  const next = random(request.seed);
  if (stops.length > 0) {
    // Different seeds start from different stops, but always among the best few.
    const offset = Math.floor(next() * Math.min(3, stops.length));
    const chosen = [0, 1, 2]
      .slice(0, stops.length)
      .flatMap((index) => stops[(offset + index) % stops.length] ?? []);
    return [true, false].flatMap((clockwise) =>
      chosen.map((stop) => ({ bearing: 0, clockwise, distance: target, squash: 1, stop })),
    );
  }
  const { direction } = request.wishes;
  const base = direction === 'any' ? next() * 360 : BEARINGS[direction];
  const offsets = direction === 'any' ? [0, 180, 90, 270] : [0, -22, 22, 0];
  return offsets.map((offset, index) => ({
    bearing: base + offset,
    clockwise: index % 2 === 0,
    distance: target,
    squash: 0.8 + next() * 0.35,
    stop: null,
  }));
};

const usable = (line: Line, target: number): boolean =>
  line.track.length > 10 && trackLength(line.track) > target * 0.35 && !line.ways.some(isFerry);

type Found = { readonly candidate: Candidate; readonly loop: Loop; readonly fit: number };

/** Off by no more than this, a ride is as long as it was asked for. */
const FITS = 0.1;

/** What is left of the score without how well the length fits: hills, surface, cars and doubled roads. */
const roughness = ({ loop, fit }: Found): number => loop.score - Math.abs(fit - 1) * FIT_WEIGHT;

/** Whether to stop here. The more loops have been tried, the less a new one is likely to add. */
const goodEnough = (best: Found, tried: number): boolean => {
  const limit = { 1: 0.6, 2: 1.4 }[tried] ?? Number.POSITIVE_INFINITY;
  return Math.abs(best.fit - 1) <= FITS && roughness(best) < limit;
};

const resize = ({ candidate, fit }: Found): number =>
  candidate.distance * Math.max(0.5, Math.min(1.8, 1 / fit));

const MAX_TRIES = 6;

/** Every try means waiting for a routing service, so after this many milliseconds the best so far has to do. */
const PATIENCE = 9000;

/** Off by more than this, a ride is not the one that was asked for, and worth waiting twice as long. */
const WAY_OFF = 0.2;

const patienceFor = (best: Found): number => (Math.abs(best.fit - 1) > WAY_OFF ? PATIENCE * 2 : PATIENCE);

/**
 * Loops are searched for, not computed: route one, score it against the wishes,
 * and try another shape or size until one is good. One after the other, because
 * each result shows how long loops turn out here, which makes the next one fit.
 */
export const generateLoop = async (
  request: GenerateRequest,
  engine: RouteEngine,
  findStops: StopFinder,
): Promise<Loop> => {
  const { wishes, start } = request;
  const began = Date.now();
  const target = targetDistance(wishes, request.rider);
  const places = wishes.stop === 'none' ? [] : await findStops(wishes.stop, start, target / DETOUR / 2.05);
  const shapes = candidatesFor(request, straightestStops(places, request, target), target);
  // Coasts and mountains: closer to the start there may be roads after all.
  const closer = candidatesFor({ ...request, seed: request.seed + 1 }, [], target * 0.7);

  const ride = async (candidate: Candidate): Promise<Found | null> => {
    const raw = await engine({ avoid: null, waypoints: waypointsOf(start, candidate), wishes });
    const line = toLine(removeSpurs(raw, candidate.stop));
    return usable(line, target)
      ? {
          candidate,
          fit: fitOf(line, request),
          loop: { ...line, score: scoreLine(line, request), stop: candidate.stop },
        }
      : null;
  };

  const found: Found[] = [];
  const resized = new Set<string>();
  let failure = 'every loop was too short or took a ferry';
  /** How long to ask for, from how long the last loop turned out. */
  let size: number | null = null;

  const nextCandidate = (best: Found | undefined): Candidate | undefined => {
    const shape = best === undefined ? '' : JSON.stringify([best.candidate.bearing, best.candidate.stop]);
    if (best !== undefined && size !== null && roughness(best) < 1 && !resized.has(shape)) {
      resized.add(shape);
      return { ...best.candidate, distance: resize(best) };
    }
    const reach = (size ?? target) / DETOUR / 2.05;
    const within = shapes.findIndex(({ stop }) => stop === null || distanceBetween(start, stop) < reach);
    const [shaped] = shapes.splice(Math.max(0, within), 1);
    if (shaped !== undefined) {
      return size === null ? shaped : { ...shaped, distance: size };
    }
    return best === undefined ? closer.shift() : undefined;
  };

  const tries = MAX_TRIES + closer.length;
  for (let tried = 1; tried <= tries; tried += 1) {
    const [best] = found.toSorted((a, b) => a.loop.score - b.loop.score);
    if (
      best !== undefined &&
      (goodEnough(best, found.length) || tried > MAX_TRIES || Date.now() - began > patienceFor(best))
    ) {
      return best.loop;
    }
    const candidate = nextCandidate(best);
    if (candidate === undefined || Date.now() - began > PATIENCE * 2) {
      break;
    }
    try {
      // oxlint-disable-next-line no-await-in-loop
      const result = await ride(candidate);
      if (result !== null) {
        found.push(result);
        size = resize(result);
      }
    } catch (error) {
      failure = String(error);
    }
  }
  const [best] = found.toSorted((a, b) => a.loop.score - b.loop.score);
  if (best === undefined) {
    throw new NoRouteError(`No loop found: ${failure}`);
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
