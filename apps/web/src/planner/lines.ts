import type { LatLon, Route } from '@odo/contract';
import { distanceBetween, nearestOnTrack, pointAt, toLatLon, toLine } from '@odo/engine';
import type { RawRoute } from '@odo/engine';

import type { FoundLoop } from './auto.ts';
import { nextId, planOf } from './plan.ts';
import type { Kept, NewPoint, Plan } from './plan.ts';
import type { LegLine, LegWays, Point } from './valhalla.ts';

/** Whole kilometres of line between two points to hold it by, so that moving one leaves the rest alone. */
const HOLD = { count: 9, least: 1500 };

const toPoint = ([lon, lat, elevation]: Route['track'][number]): Point => ({ elevation, lat, lon });

/** Cuts a line at distances along it. */
export const cutLine = ({ points, junctions }: LegLine, cuts: readonly number[], known?: LegWays): Kept[] => {
  const { track } = toLine({ junctions: [], points, ways: points.slice(1).map(() => ({})) });
  const placed = junctions.map((junction) => ({ at: nearestOnTrack(track, junction).at, junction }));
  return cuts.slice(1).map((to, index) => {
    const from = cuts[index] ?? 0;
    const first = track.findIndex((point) => point[3] > from);
    const beyond = track.findIndex((point) => point[3] >= to);
    const end = beyond === -1 ? track.length : beyond;
    return {
      id: nextId(),
      junctions: placed.filter(({ at }) => at > from && at <= to).map(({ junction }) => junction),
      ...(known === undefined
        ? {}
        : { known: { lights: known.lights, ways: known.ways.slice(first - 1, end) } }),
      points: [
        toPoint(pointAt(track, from)),
        ...track.slice(first, end).map(toPoint),
        toPoint(pointAt(track, to)),
      ],
    };
  });
};

/** Where to hold a line that has no points of its own. */
const holdsOf = (length: number): number[] => {
  const count = Math.max(1, Math.min(HOLD.count, Math.floor(length / HOLD.least)));
  return Array.from({ length: count + 1 }, (_, index) => (length * index) / count);
};

export const lengthOf = (points: readonly LatLon[]): number =>
  points.reduce((sum, point, index) => sum + distanceBetween(points[index - 1] ?? point, point), 0);

/** A line that ends where it began is a loop, also when a recording stops a few metres before the door. */
const CLOSED = 80;

export const planFromLine = (line: LegLine): Plan => {
  const length = lengthOf(line.points);
  const cuts = holdsOf(length);
  const kept = cutLine(line, cuts);
  const points = [kept[0]?.points[0], ...kept.map((part) => part.points.at(-1))].flatMap(
    (point, index): NewPoint[] =>
      point === undefined
        ? []
        : [{ lat: point.lat, lon: point.lon, ...(index > 0 && index < kept.length ? { loose: true } : {}) }],
  );
  const [start] = points;
  const last = points.at(-1);
  const closed = start !== undefined && last !== undefined && distanceBetween(start, last) < CLOSED;
  return planOf(closed && points.length > 2 ? [...points.slice(0, -1), start] : points, kept);
};

/** Opens a ride that is already there, exactly the way it is. */
export const planFromRoute = ({ distance, track, turns, waypoints }: Route): Plan => {
  const line = {
    junctions: turns.map(({ at, exit }) => ({ ...toLatLon(pointAt(track, at)), exit })),
    points: track.map(toPoint),
  };
  if (waypoints === undefined) {
    return planFromLine(line);
  }
  const cuts = waypoints.map(({ at }, index) => (index === waypoints.length - 1 ? distance : at));
  return planOf(
    waypoints.map(({ label, lat, lon, loose, stop }) => ({
      lat,
      lon,
      ...(label === undefined ? {} : { label }),
      ...(loose === undefined ? {} : { loose }),
      ...(stop === undefined ? {} : { stop }),
    })),
    cutLine(line, cuts),
  );
};

/** Turns a loop that odo found into points and lines that can be moved like any other. */
export const planFromLoop = ({ holds, known, line }: FoundLoop, before: Plan): Plan =>
  planOf(
    holds.map(({ lat, lon, at, pinned }) => {
      const own = before.points.find((point) => point.lat === lat && point.lon === lon);
      if (pinned) {
        const { id: _, ...rest } = own ?? { id: 0, lat, lon };
        return rest;
      }
      return { ...toLatLon(pointAt(toLine({ ...line, ways: [] }).track, at)), loose: true };
    }),
    cutLine(
      line,
      holds.map(({ at }) => at),
      known,
    ),
  );

/** Metres between two heights on a straight line. */
const STRIDE = 60;

export const straightLine = (from: LatLon, to: LatLon): LatLon[] => {
  const count = Math.max(1, Math.min(200, Math.round(distanceBetween(from, to) / STRIDE)));
  return Array.from({ length: count + 1 }, (_, index) => ({
    lat: from.lat + ((to.lat - from.lat) * index) / count,
    lon: from.lon + ((to.lon - from.lon) * index) / count,
  }));
};

export type LegData = LegLine & { readonly known: LegWays | null };

export type Joined = {
  readonly raw: RawRoute;
  readonly lights: readonly LatLon[];
  /** Metres from the start to each point of the plan. */
  readonly marks: readonly number[];
};

/** All legs as one line. */
export const joinLegs = (legs: readonly LegData[]): Joined => {
  const points: Point[] = [];
  const ways: RawRoute['ways'][number][] = [];
  const marks = [0];
  let length = 0;
  for (const { known, points: part } of legs) {
    // The end of one leg and the start of the next can lie metres apart, on both sides of the point between them.
    const [first] = part;
    const last = points.at(-1);
    if (last !== undefined && first !== undefined) {
      ways.push(known?.ways[0] ?? {});
      length += distanceBetween(last, first);
    }
    points.push(...part);
    ways.push(...part.slice(1).map((_, index) => known?.ways[index] ?? {}));
    length += lengthOf(part);
    marks.push(length);
  }
  return {
    lights: legs.flatMap(({ known }) => known?.lights ?? []),
    marks,
    raw: { junctions: legs.flatMap(({ junctions }) => junctions), points, ways },
  };
};
