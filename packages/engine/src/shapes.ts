import type { Direction, LatLon, Place } from '@odo/contract';

import { bearingBetween, bearingDifference, destination, distanceBetween } from './geo.ts';
import { outlookOf } from './relief.ts';
import type { HeightAt } from './relief.ts';
import { climbPenalty } from './score.ts';
import type { GenerateRequest } from './score.ts';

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
export const DETOUR = 1.32;

const straightLength = (waypoints: readonly LatLon[]): number =>
  waypoints.reduce((sum, point, index) => sum + distanceBetween(waypoints[index - 1] ?? point, point), 0);

/** How far each corner of a loop lies from its centre, where 1 makes it a square. */
type Corners = readonly [number, number, number];

/** Corners around a centre that lies towards `bearing`, as far out as it takes for the distance. */
export const loopWaypoints = (
  start: LatLon,
  bearing: number,
  distance: number,
  clockwise: boolean,
  corners: Corners,
): LatLon[] => {
  const turn = clockwise ? 1 : -1;
  const withRadius = (radius: number): LatLon[] => {
    const centre = destination(start, bearing, radius);
    const places = corners.map((away, index) =>
      destination(centre, bearing + 180 + turn * 90 * (index + 1), radius * away),
    );
    return [start, ...places, start];
  };
  const square = distance / DETOUR / (4 * Math.SQRT2);
  return withRadius((square * distance) / DETOUR / straightLength(withRadius(square)));
};

/** Straight to a stop, and the wide way home. Every corner more may lie across a lake. */
const stopWaypoints = (start: LatLon, stop: LatLon, distance: number, clockwise: boolean): LatLon[] => {
  const straight = distanceBetween(start, stop);
  const bearing = bearingBetween(start, stop);
  const back = distance / DETOUR - straight;
  // Height of the triangle whose other two sides are as long as the way home should be.
  const height = Math.sqrt(Math.max(0, (back / 2) ** 2 - (straight / 2) ** 2));
  const middle = destination(start, bearing, straight / 2);
  return [start, stop, destination(middle, bearing + (clockwise ? 90 : -90), Math.max(800, height)), start];
};

/** One loop worth trying. Its size can change without changing its shape. */
export type Candidate = {
  readonly stop: Place | null;
  readonly bearing: number;
  readonly clockwise: boolean;
  readonly corners: Corners;
  readonly distance: number;
};

export const waypointsOf = (start: LatLon, candidate: Candidate): LatLon[] =>
  candidate.stop === null
    ? loopWaypoints(start, candidate.bearing, candidate.distance, candidate.clockwise, candidate.corners)
    : stopWaypoints(start, candidate.stop, candidate.distance, candidate.clockwise);

/** How far a corner is moved in, as a share of its way to the centre. */
const MOVED = 0.75;

/** The same loop with the corner closest to a place moved in, or `null` when a stop decides where it leads. */
export const awayFrom = (start: LatLon, candidate: Candidate, spot: LatLon): Candidate | null => {
  if (candidate.stop !== null) {
    return null;
  }
  const away = waypointsOf(start, candidate)
    .slice(1, -1)
    .map((corner) => distanceBetween(corner, spot));
  const closest = away.indexOf(Math.min(...away));
  const [a, b, c] = candidate.corners;
  return {
    ...candidate,
    corners: [
      a * (closest === 0 ? MOVED : 1),
      b * (closest === 1 ? MOVED : 1),
      c * (closest === 2 ? MOVED : 1),
    ],
  };
};

/** A stop is best this part of the ride away, as the way home is the longer one. */
const STOP_AT = 2.6;

const straightestStops = (places: readonly Place[], request: GenerateRequest, target: number): Place[] => {
  const { start, wishes } = request;
  const ideal = target / DETOUR / STOP_AT;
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

/** Roads around a lake are longer than the way across, and make a loop hard to plan. */
const WATER_WEIGHT = 4;

/** What the land says against a loop, before there is a route. */
export const landPenalty = (request: GenerateRequest, candidate: Candidate, heightAt: HeightAt): number => {
  const { climbing, water } = outlookOf(heightAt, waypointsOf(request.start, candidate));
  return climbPenalty(climbing, request.wishes) + water * WATER_WEIGHT;
};

/** Every stop from its better side first, and then from the other. */
const loopsVia = (
  stops: readonly Place[],
  request: GenerateRequest,
  target: number,
  heightAt: HeightAt | null,
): Candidate[] => {
  const sides = stops.map((stop) => {
    const both = [true, false].map((clockwise) => ({
      bearing: 0,
      clockwise,
      corners: [1, 1, 1] as const,
      distance: target,
      stop,
    }));
    return heightAt === null
      ? both
      : both.toSorted((a, b) => landPenalty(request, a, heightAt) - landPenalty(request, b, heightAt));
  });
  return [0, 1].flatMap((side) => sides.flatMap((both) => both[side] ?? []));
};

/** So many loops are compared on the land alone, which costs nothing, to try the best few on the road. */
const DRAWN = 40;
const SHAPES = 4;

/** Loops that set off at a smaller angle than this are much the same ride. */
const APART = 40;

const loopsAround = (
  request: GenerateRequest,
  target: number,
  heightAt: HeightAt | null,
  next: () => number,
): Candidate[] => {
  const { direction } = request.wishes;
  const base = direction === 'any' ? next() * 360 : BEARINGS[direction];
  if (heightAt === null) {
    const offsets = direction === 'any' ? [0, 180, 90, 270] : [0, -22, 22, 0];
    return offsets.map((offset, index) => {
      const side = 0.8 + next() * 0.35;
      return {
        bearing: base + offset,
        clockwise: index % 2 === 0,
        corners: [side, 1, side],
        distance: target,
        stop: null,
      };
    });
  }
  const spread = direction === 'any' ? 360 : 50;
  const corner = (): number => 0.65 + next() * 0.7;
  const ranked = Array.from({ length: DRAWN }, (): Candidate => ({
    bearing: base + (next() - 0.5) * spread,
    clockwise: next() < 0.5,
    corners: [corner(), corner(), corner()],
    distance: target,
    stop: null,
  }))
    .map((candidate) => ({ candidate, penalty: landPenalty(request, candidate, heightAt) }))
    .toSorted((a, b) => a.penalty - b.penalty)
    .map(({ candidate }) => candidate);
  const apart = direction === 'any' ? APART : APART / 4;
  const chosen: Candidate[] = [];
  for (const candidate of ranked) {
    if (
      chosen.length < SHAPES &&
      chosen.every((other) => bearingDifference(other.bearing, candidate.bearing) >= apart)
    ) {
      chosen.push(candidate);
    }
  }
  return chosen;
};

/** Differently shaped loops, the most promising first. */
export const candidatesFor = (
  request: GenerateRequest,
  stops: readonly Place[],
  target: number,
  heightAt: HeightAt | null,
): Candidate[] => {
  const next = random(request.seed);
  if (stops.length === 0) {
    return loopsAround(request, target, heightAt, next);
  }
  // Different seeds start from different stops, but always among the best few.
  const offset = Math.floor(next() * Math.min(3, stops.length));
  const chosen = [0, 1, 2]
    .slice(0, stops.length)
    .flatMap((index) => stops[(offset + index) % stops.length] ?? []);
  return loopsVia(chosen, request, target, heightAt);
};

/** After this many stops that did not work out, a ride without one is tried. */
const MAX_MISSED = 2;

export type Shapes = {
  /** The next one to try, if possible with a stop that a ride of this length can reach. */
  readonly next: (length: number) => Candidate | undefined;
  /** Gives up on a stop that has no ride of this length. */
  readonly moveOn: (tried: Candidate, length: number) => void;
};

export const shapesFor = (
  request: GenerateRequest,
  places: readonly Place[],
  target: number,
  heightAt: HeightAt | null,
): Shapes => {
  let shapes = candidatesFor(request, straightestStops(places, request, target), target, heightAt);
  const missed: Place[] = [];
  return {
    moveOn: ({ stop }, length) => {
      if (stop === null) {
        return;
      }
      missed.push(stop);
      // What is across a lake for one stop is across it for its neighbours too, so this looks elsewhere.
      const others = places.filter((place) => missed.every((miss) => distanceBetween(miss, place) > 1000));
      shapes = candidatesFor(
        { ...request, seed: request.seed + missed.length },
        missed.length < MAX_MISSED ? straightestStops(others, request, length) : [],
        target,
        heightAt,
      );
    },
    next: (length) => {
      const reach = length / DETOUR / 2.05;
      const within = shapes.findIndex(
        ({ stop }) => stop === null || distanceBetween(request.start, stop) < reach,
      );
      return shapes.splice(Math.max(0, within), 1)[0];
    },
  };
};
