import type { LatLon, TrackPoint } from '@odo/contract';

import { distanceBetween, trackLength } from './geo.ts';

export type WayTags = Readonly<Record<string, string>>;

/** A place where the rider has to decide which way to go, in riding order. */
export type Junction = LatLon & { readonly exit: number | null };

/** What a routing engine returns: a line, and the OpenStreetMap tags of the way under each piece of it. */
export type RawRoute = {
  readonly points: readonly { readonly lat: number; readonly lon: number; readonly elevation: number }[];
  /** `ways[i]` is the way between `points[i]` and `points[i + 1]`. */
  readonly ways: readonly WayTags[];
  readonly junctions: readonly Junction[];
};

export type Line = {
  readonly track: readonly TrackPoint[];
  readonly ways: readonly WayTags[];
  readonly junctions: readonly Junction[];
};

const samePlace = (a: LatLon, b: LatLon): boolean =>
  Math.abs(a.lat - b.lat) < 0.000002 && Math.abs(a.lon - b.lon) < 0.000002;

export const toLine = (route: RawRoute): Line => {
  const track: TrackPoint[] = [];
  const ways: WayTags[] = [];
  let distance = 0;
  let previous: RawRoute['points'][number] | undefined;
  for (const [index, point] of route.points.entries()) {
    const step = previous === undefined ? 0 : distanceBetween(previous, point);
    if (previous === undefined || step > 0) {
      distance += step;
      track.push([point.lon, point.lat, point.elevation, distance]);
      const way = route.ways[index - 1];
      if (way !== undefined) {
        ways.push(way);
      }
    }
    previous = point;
  }
  return { junctions: route.junctions, track, ways };
};

const cell = (point: TrackPoint): string => `${point[0].toFixed(5)},${point[1].toFixed(5)}`;

/** Share of the line, 0 to 1, that rides a stretch the line already used. */
export const overlapShare = (track: readonly TrackPoint[]): number => {
  const used = new Set<string>();
  let repeated = 0;
  let total = 0;
  let previous: TrackPoint | undefined;
  for (const point of track) {
    if (previous !== undefined) {
      const length = point[3] - previous[3];
      const key = [cell(previous), cell(point)].toSorted().join('|');
      total += length;
      if (used.has(key)) {
        repeated += length;
      }
      used.add(key);
    }
    previous = point;
  }
  return total > 0 ? repeated / total : 0;
};

/** A longer detour, as a share of the ride, is part of its shape. */
const MAX_SPUR = 0.3;

/** Whether a stretch that ends where it began came back mostly the way it went. */
const isSpur = (points: RawRoute['points'], longest: number): boolean => {
  const { track } = toLine({ junctions: [], points, ways: [] });
  return trackLength(track) <= longest && overlapShare(track) > 0.25;
};

/**
 * Generated waypoints rarely sit on a through road, so engines ride up to them
 * and straight back, or back after a turn around the block. This removes those
 * spurs. `keep` protects one that leads to a stop the rider asked for.
 */
export const removeSpurs = (route: RawRoute, keep: LatLon | null): RawRoute => {
  type Point = RawRoute['points'][number];
  const points: Point[] = [];
  const ways: WayTags[] = [];
  const longest = MAX_SPUR * trackLength(toLine(route).track);
  let protectedLength = 0;
  let closestToStop = Number.POSITIVE_INFINITY;
  let stopIndex = -1;
  if (keep !== null) {
    for (const [index, point] of route.points.entries()) {
      const distance = distanceBetween(point, keep);
      if (distance < closestToStop) {
        closestToStop = distance;
        stopIndex = index;
      }
    }
  }
  for (const [index, point] of route.points.entries()) {
    const beforeLast = points.at(-2);
    const turnsBack =
      beforeLast !== undefined && samePlace(beforeLast, point) && points.length > protectedLength;
    if (turnsBack) {
      points.pop();
      ways.pop();
    } else {
      const way = route.ways[index - 1];
      if (way !== undefined) {
        ways.push(way);
      }
      points.push(point);
      const fork = points.findLastIndex(
        (earlier, at) => at > 0 && at < points.length - 1 && samePlace(earlier, point),
      );
      if (fork >= protectedLength - 1 && fork > 0 && isSpur(points.slice(fork), longest)) {
        points.length = fork + 1;
        ways.length = fork;
      }
    }
    if (index === stopIndex) {
      // Popping back past the stop would remove it, so freeze everything up to here.
      protectedLength = points.length + 1;
    }
  }
  return { junctions: route.junctions, points, ways };
};
