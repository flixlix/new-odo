import type { LatLon, StopKind } from '@odo/contract';

import type { LegLine, LegWays } from './valhalla.ts';

/** A point that the rider set, or that odo set for them and they can move. */
export type PlanPoint = LatLon & {
  readonly id: number;
  readonly label?: string;
  readonly stop?: StopKind;
  /** Set by odo for a loop. The next search may put it elsewhere, unless the rider moves it first. */
  readonly loose?: boolean;
};

/** A line that does not come from the router: from a file, or from a ride that already exists. */
export type Kept = LegLine & { readonly id: number; readonly known?: LegWays };

/** How to get from one point to the next. */
export type PlanLeg =
  | { readonly mode: 'kept'; readonly kept: Kept }
  | { readonly mode: 'road' }
  | { readonly mode: 'straight' };

/** Never changed, only replaced, so that every earlier one can come back. `legs[i]` leads to `points[i + 1]`. */
export type Plan = { readonly points: readonly PlanPoint[]; readonly legs: readonly PlanLeg[] };

export const EMPTY: Plan = { legs: [], points: [] };

let ids = 0;
export const nextId = (): number => {
  ids += 1;
  return ids;
};

export type NewPoint = Omit<PlanPoint, 'id'>;
export type LegMode = 'road' | 'straight';

const samePlace = (a: LatLon | undefined, b: LatLon | undefined): boolean =>
  a !== undefined && b !== undefined && a.lat === b.lat && a.lon === b.lon;

export const isLoop = ({ points }: Plan): boolean => points.length > 2 && samePlace(points[0], points.at(-1));

const withId = (point: NewPoint): PlanPoint => ({ ...point, id: nextId() });

/** Puts a point between two others, or at the end where `index` is the number of points. */
export const insertPoint = (plan: Plan, index: number, point: NewPoint, mode: LegMode): Plan => {
  const points = plan.points.toSpliced(index, 0, withId(point));
  if (plan.points.length === 0) {
    return { legs: [], points };
  }
  const inside = index > 0 && index < plan.points.length;
  const legs = inside
    ? plan.legs.toSpliced(index - 1, 1, { mode }, { mode })
    : plan.legs.toSpliced(Math.max(0, index - 1), 0, { mode });
  return { legs, points };
};

/** Which of the rider's own places this is, in riding order. Those that odo added do not count. */
export const numberOf = ({ points }: Plan, index: number): number =>
  points.slice(1, index + 1).filter(({ loose }) => loose !== true).length;

/** A new point goes to the end, but the end of a loop stays its start. */
export const addPoint = (plan: Plan, point: NewPoint, mode: LegMode): Plan =>
  insertPoint(plan, isLoop(plan) ? plan.points.length - 1 : plan.points.length, point, mode);

const rerouted = (leg: PlanLeg): PlanLeg => (leg.mode === 'kept' ? { mode: 'road' } : leg);

/** The first and last point of a loop are one, so they move together. */
export const movePoint = (plan: Plan, index: number, place: LatLon): Plan => {
  const last = plan.points.length - 1;
  const moved = isLoop(plan) && (index === 0 || index === last) ? [0, last] : [index];
  return {
    legs: plan.legs.map((leg, at) => (moved.includes(at) || moved.includes(at + 1) ? rerouted(leg) : leg)),
    // What it was called no longer fits where it is.
    points: plan.points.map(({ id, lat, lon, ...rest }, at) =>
      moved.includes(at) ? { id, lat: place.lat, lon: place.lon } : { id, lat, lon, ...rest },
    ),
  };
};

/** There and back again to one point is no loop any more. */
const tidied = (plan: Plan): Plan =>
  plan.points.length === 2 && samePlace(plan.points[0], plan.points[1])
    ? { legs: [], points: plan.points.slice(0, 1) }
    : plan;

export const removePoint = (plan: Plan, index: number): Plan => {
  const last = plan.points.length - 1;
  if (isLoop(plan) && (index === 0 || index === last)) {
    // The next point becomes the start, and the loop closes there.
    const points = plan.points.slice(1, -1);
    const [start] = points;
    return start === undefined || points.length < 2
      ? { legs: [], points }
      : {
          legs: [...plan.legs.slice(1, -1), { mode: 'road' }],
          points: [...points, { ...start, id: nextId() }],
        };
  }
  const points = plan.points.toSpliced(index, 1);
  if (index === 0 || index === last) {
    return { legs: plan.legs.toSpliced(index === 0 ? 0 : index - 1, 1), points };
  }
  const mode = plan.legs[index - 1]?.mode === 'straight' && plan.legs[index]?.mode === 'straight';
  return tidied({
    legs: plan.legs.toSpliced(index - 1, 2, { mode: mode ? 'straight' : 'road' }),
    points,
  });
};

export const closeLoop = (plan: Plan, mode: LegMode): Plan => {
  const [start] = plan.points;
  return start === undefined || plan.points.length < 2 || isLoop(plan)
    ? plan
    : { legs: [...plan.legs, { mode }], points: [...plan.points, { ...start, id: nextId() }] };
};

const reversedLeg = (leg: PlanLeg): PlanLeg =>
  leg.mode === 'kept'
    ? {
        kept: {
          id: nextId(),
          junctions: leg.kept.junctions.toReversed(),
          ...(leg.kept.known === undefined
            ? {}
            : { known: { ...leg.kept.known, ways: leg.kept.known.ways.toReversed() } }),
          points: leg.kept.points.toReversed(),
        },
        mode: 'kept',
      }
    : leg;

export const reversePlan = ({ legs, points }: Plan): Plan => ({
  legs: legs.toReversed().map(reversedLeg),
  points: points.toReversed(),
});

/** A plan from lines that already exist, each from one point to the next. */
export const planOf = (points: readonly NewPoint[], lines: readonly Kept[]): Plan => ({
  legs: lines.map((kept) => ({ kept, mode: 'kept' })),
  points: points.map(withId),
});

/** Changes how to get to a point: along roads, or straight across where the map knows none. */
export const switchLeg = (plan: Plan, leg: number): Plan => ({
  ...plan,
  legs: plan.legs.map((before, index) =>
    index === leg ? { mode: before.mode === 'straight' ? 'road' : 'straight' } : before,
  ),
});
