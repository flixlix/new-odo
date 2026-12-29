import type { LatLon, Place, RideWishes, SearchStep, Stop, TrackPoint, TryReason } from '@odo/contract';

import { bearingBetween, bearingDifference, pointAt, toLatLon, trackLength } from './geo.ts';
import type { Line, RawRoute, WayTags } from './raw-route.ts';
import { removeSpurs, toLine } from './raw-route.ts';
import { outlookOf } from './relief.ts';
import type { HeightAt, TerrainFinder } from './relief.ts';
import { FITS, fitOf, lengthPenalty, scoreLine, targetDistance } from './score.ts';
import type { GenerateRequest } from './score.ts';
import { DETOUR, candidatesFor, landPenalty, shapesFor, waypointsOf } from './shapes.ts';
import type { Candidate } from './shapes.ts';
import { isSameShape, nextSize, sizeAfter } from './sizing.ts';
import type { Trial } from './sizing.ts';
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

/** Hears about every step of a search while it goes on. */
export type SearchWatcher = (step: SearchStep) => void;

/** For a search that nobody watches. */
export const unwatched: SearchWatcher = () => {
  // Nobody wants to know.
};

export type Loop = Line & { readonly stop: Place | null; readonly score: number };

export class NoRouteError extends Error {
  public override readonly name = 'NoRouteError';
}

/** A ride without the stop that was asked for only wins where those with one are far too long or short. */
const NO_STOP = 1;

const isLoop = (line: Line, target: number): boolean =>
  line.track.length > 10 && trackLength(line.track) > target * 0.35;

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

const MAX_TRIES = 6;

/** A shape is made longer or shorter this often before it is given up. */
const MAX_RESIZES = 2;

/** Every try means waiting for a routing service, so after this many milliseconds the best so far has to do. */
const PATIENCE = 9000;

/** Off by more than this, a ride is not the one that was asked for, and worth waiting twice as long. */
const WAY_OFF = 0.2;

const patienceFor = (best: Found): number => (Math.abs(best.fit - 1) > WAY_OFF ? PATIENCE * 2 : PATIENCE);

/** Enough points for a line on a map that shows the whole ride. */
const SKETCH = 300;

const sketchOf = ({ track }: Line): TrackPoint[] => {
  const stride = Math.max(1, Math.ceil(track.length / SKETCH));
  return track
    .filter((_, index) => index % stride === 0 || index === track.length - 1)
    .map(([lon, lat, height, at]) => [
      Math.round(lon * 1e5) / 1e5,
      Math.round(lat * 1e5) / 1e5,
      Math.round(height),
      Math.round(at),
    ]);
};

const reasonFor = (candidate: Candidate, best: Found | undefined, tried: number): TryReason => {
  if (tried === 1) {
    return 'first';
  }
  if (best === undefined || !isSameShape(candidate, best.candidate)) {
    return 'other';
  }
  return candidate.distance > best.candidate.distance ? 'longer' : 'shorter';
};

/** What to say about a candidate before it is routed. */
const announce = (candidate: Candidate, best: Found | undefined, tried: number): SearchStep => {
  const reason = reasonFor(candidate, best, tried);
  const resized = reason === 'longer' || reason === 'shorter';
  return {
    last: best !== undefined && resized ? trackLength(best.loop.track) : null,
    reason,
    step: 'try',
    stop: candidate.stop?.label ?? null,
  };
};

type Surroundings = {
  /** Coasts and mountains: closer to the start there may be roads after all. */
  readonly closer: Candidate[];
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
  const closerFor = (target: number): Candidate[] =>
    candidatesFor({ ...request, seed: request.seed + 1 }, [], target * 0.7, heightAt);
  const [likely] = candidatesFor(request, [], usual, heightAt);
  if (heightAt === null || likely === undefined) {
    return { closer: closerFor(usual), heightAt: null, least: 0, places, target: usual };
  }
  const { climbing } = outlookOf(heightAt, waypointsOf(start, likely));
  const target = targetDistance(wishes, rider, Math.min(25, climbing));
  return {
    closer: closerFor(target),
    heightAt,
    least: landPenalty(request, likely, heightAt),
    places,
    target,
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
  watch: SearchWatcher = unwatched,
): Promise<Loop> => {
  const { wishes, start } = request;
  const { closer, places, heightAt, least, target } = await survey(request, findStops, findTerrain);
  const began = Date.now();
  const shapes = shapesFor(request, places, target, heightAt);
  const found: Found[] = [];
  /** Every loop there was, also those with a ferry, as they too show how long a shape turns out. */
  const trials: Trial[] = [];
  /** How long to ask for, from how long the last loop turned out. */
  let size: number | null = null;
  let failure = 'every loop was too short or took a ferry';
  const attempt = async (candidate: Candidate): Promise<Found | null> => {
    try {
      const waypoints = waypointsOf(start, candidate);
      const raw = await engine({ avoid: null, waypoints, wishes });
      const line = toLine(removeSpurs(raw, candidate.stop));
      const stopless = places.length > 0 && candidate.stop === null;
      if (!isLoop(line, target)) {
        return null;
      }
      const result = judge(line, candidate, request, stopless);
      trials.push(result);
      return line.ways.some(isFerry) ? null : result;
    } catch (error) {
      failure = String(error);
      return null;
    }
  };

  const nextCandidate = (best: Found | undefined): Candidate | undefined => {
    if (best !== undefined && !fits(best) && (roughness(best) - least < 1 || found.length > 2)) {
      const times = trials.filter(({ candidate }) => isSameShape(candidate, best.candidate)).length;
      const distance = nextSize(best, trials);
      if (times <= MAX_RESIZES && distance !== null) {
        return { ...best.candidate, distance };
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
    watch(announce(candidate, best, tried));
    // oxlint-disable-next-line no-await-in-loop
    const result = await attempt(candidate);
    if (result !== null) {
      watch({ distance: trackLength(result.loop.track), step: 'loop', track: sketchOf(result.loop) });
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
