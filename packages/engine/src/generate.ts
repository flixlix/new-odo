import type { LatLon, Place, RideWishes, Stop, TrackPoint } from '@odo/contract';

import { bearingBetween, bearingDifference, pointAt, toLatLon, trackLength } from './geo.ts';
import type { Line, RawRoute, WayTags } from './raw-route.ts';
import { removeSpurs, toLine } from './raw-route.ts';
import { outlookOf } from './relief.ts';
import type { HeightAt, TerrainFinder } from './relief.ts';
import { FITS, fitOf, lengthPenalty, scoreLine, targetDistance } from './score.ts';
import type { GenerateRequest } from './score.ts';
import { DETOUR, candidatesFor, landPenalty, shapesFor, waypointsOf } from './shapes.ts';
import type { Candidate } from './shapes.ts';
import { isFerry, roadTypeOf, terrainOf } from './ways.ts';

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

export type Loop = Line & { readonly stop: Place | null; readonly score: number };

export class NoRouteError extends Error {
  public override readonly name = 'NoRouteError';
}

/** A ride without the stop that was asked for only wins where those with one are far too long or short. */
const NO_STOP = 1;

const usable = (line: Line, target: number): boolean =>
  line.track.length > 10 && trackLength(line.track) > target * 0.35 && !line.ways.some(isFerry);

type Found = { readonly candidate: Candidate; readonly loop: Loop; readonly fit: number };

/** `stopless` when there are stops of the kind that was asked for, and this candidate has none. */
const judge = (line: Line, candidate: Candidate, request: GenerateRequest, stopless: boolean): Found => ({
  candidate,
  fit: fitOf(line, request),
  loop: { ...line, score: scoreLine(line, request) + (stopless ? NO_STOP : 0), stop: candidate.stop },
});

/** What is left of the score without how well the length fits: hills, surface, cars and doubled roads. */
const roughness = ({ loop, fit }: Found): number => loop.score - lengthPenalty(fit);

const fits = ({ fit }: Found): boolean => Math.abs(fit - 1) <= FITS;

/**
 * Whether to stop here. The more loops have been tried, the less a new one is likely to add.
 * `least` is what the land has against even the best loop, such as no hills for a rider who wants some.
 */
const goodEnough = (best: Found, tried: number, least: number): boolean => {
  const limit = { 1: 0.6, 2: 1.4 }[tried] ?? Number.POSITIVE_INFINITY;
  return fits(best) && roughness(best) - least < limit;
};

const resize = ({ candidate, fit }: Found): number =>
  candidate.distance * Math.max(0.5, Math.min(1.8, 1 / fit));

/**
 * How long to ask for in another shape. A loop that is far off mostly met something that only it had to
 * go around, such as a river, so half of what it was off by is enough.
 */
const sizeAfter = (result: Found): number => Math.sqrt(result.candidate.distance * resize(result));

const MAX_TRIES = 6;

/** A shape is made longer or shorter this often before it is given up. */
const MAX_RESIZES = 2;

/** Every try means waiting for a routing service, so after this many milliseconds the best so far has to do. */
const PATIENCE = 9000;

/** Off by more than this, a ride is not the one that was asked for, and worth waiting twice as long. */
const WAY_OFF = 0.2;

const patienceFor = (best: Found): number => (Math.abs(best.fit - 1) > WAY_OFF ? PATIENCE * 2 : PATIENCE);

type Surroundings = {
  readonly places: readonly Place[];
  readonly heightAt: HeightAt | null;
  /** What the land has against even the best loop, such as no hills for a rider who wants some. */
  readonly least: number;
  /** Metres to plan for. */
  readonly target: number;
};

/** What there is to know about the surroundings before the first route. */
const survey = async (
  request: GenerateRequest,
  findStops: StopFinder,
  findTerrain: TerrainFinder,
): Promise<Surroundings> => {
  const { start, wishes, rider } = request;
  const usual = targetDistance(wishes, rider);
  const reach = usual / DETOUR / 2.05;
  const [places, heightAt] = await Promise.all([
    wishes.stop === 'none' ? [] : findStops(wishes.stop, start, reach),
    // Loops may turn out longer than planned.
    findTerrain(start, reach * 1.5),
  ]);
  const [likely] = candidatesFor(request, [], usual, heightAt);
  if (heightAt === null || likely === undefined) {
    return { heightAt: null, least: 0, places, target: usual };
  }
  const { climbing } = outlookOf(heightAt, waypointsOf(start, likely));
  return {
    heightAt,
    least: landPenalty(request, likely, heightAt),
    places,
    target: targetDistance(wishes, rider, Math.min(25, climbing)),
  };
};

/**
 * Loops are searched for, not computed: route one, score it against the wishes,
 * and try another shape or size until one is good. One after the other, because
 * each result shows how long loops turn out here, which makes the next one fit.
 */
export const generateLoop = async (
  request: GenerateRequest,
  engine: RouteEngine,
  findStops: StopFinder,
  findTerrain: TerrainFinder = async () => null,
): Promise<Loop> => {
  const { wishes, start } = request;
  const { places, heightAt, least, target } = await survey(request, findStops, findTerrain);
  const began = Date.now();
  const shapes = shapesFor(request, places, target, heightAt);
  // Coasts and mountains: closer to the start there may be roads after all.
  const closer = candidatesFor({ ...request, seed: request.seed + 1 }, [], target * 0.7, heightAt);

  const found: Found[] = [];
  const resizes = new Map<string, number>();
  let failure = 'every loop was too short or took a ferry';
  const attempt = async (candidate: Candidate): Promise<Found | null> => {
    try {
      const waypoints = waypointsOf(start, candidate);
      const raw = await engine({ avoid: null, waypoints, wishes });
      const line = toLine(removeSpurs(raw, candidate.stop));
      const stopless = places.length > 0 && candidate.stop === null;
      return usable(line, target) ? judge(line, candidate, request, stopless) : null;
    } catch (error) {
      failure = String(error);
      return null;
    }
  };
  /** How long to ask for, from how long the last loop turned out. */
  let size: number | null = null;

  const nextCandidate = (best: Found | undefined): Candidate | undefined => {
    if (best !== undefined && !fits(best) && (roughness(best) - least < 1 || found.length > 2)) {
      const { bearing, clockwise, stop } = best.candidate;
      const shape = JSON.stringify([bearing, clockwise, stop]);
      const times = resizes.get(shape) ?? 0;
      if (times < MAX_RESIZES) {
        resizes.set(shape, times + 1);
        return { ...best.candidate, distance: resize(best) };
      }
    }
    const shaped = shapes.next(size ?? target);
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
      (goodEnough(best, found.length, least) || tried > MAX_TRIES || Date.now() - began > patienceFor(best))
    ) {
      return best.loop;
    }
    const candidate = nextCandidate(best);
    if (candidate === undefined || Date.now() - began > PATIENCE * 2) {
      break;
    }
    // oxlint-disable-next-line no-await-in-loop
    const result = await attempt(candidate);
    if (result !== null) {
      found.push(result);
      size = sizeAfter(result);
    }
    if (result === null || result.fit > 1 + WAY_OFF) {
      shapes.moveOn(candidate, size ?? target);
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
