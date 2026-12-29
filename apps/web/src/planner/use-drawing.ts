import type { RideWishes, Route, StopPoint } from '@odo/contract';
import { describeRoute, meritsOf, surroundingsOf, toLine } from '@odo/engine';
import type { RiderModel, Surroundings, Taste } from '@odo/engine';
import { useQueries } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { lineQuery, waysQuery } from './legs.ts';
import type { LegAsk, Routing } from './legs.ts';
import { joinLegs } from './lines.ts';
import type { Joined, LegData } from './lines.ts';
import type { Plan, PlanPoint } from './plan.ts';
import type { LegLine } from './valhalla.ts';

type Answers<Answer> = {
  readonly data: readonly (Answer | undefined)[];
  readonly errors: readonly (Error | null)[];
  readonly waiting: boolean;
};

const answersOf = <Answer>(results: readonly UseQueryResult<Answer>[]): Answers<Answer> => ({
  data: results.map(({ data }) => data),
  errors: results.map(({ error }) => error),
  waiting: results.some(({ isPending, error }) => isPending && error === null),
});

/** Everything about a route that is drawn from end to end. */
export type Drawn = {
  readonly route: Route;
  readonly joined: Joined;
  readonly shade: number;
  readonly around: Surroundings;
  readonly merits: Readonly<Record<Exclude<Taste, 'wind'>, number>>;
};

export type Drawing = {
  /** The line of each leg, as soon as it is there. */
  readonly lines: readonly (LegLine | undefined)[];
  /** The last route that was complete, which stays while the next one is on its way. */
  readonly drawn: Drawn | null;
  /** Whether `drawn` is what the plan says. */
  readonly current: boolean;
  /** Whether surface, traffic and scenery are known as well. */
  readonly detailed: boolean;
  /** The first leg without a way. */
  readonly failure: { readonly leg: number; readonly error: Error } | null;
};

/** What a route is described with. Those of the rider only matter once it is stored. */
const ANY_WISHES: RideWishes = {
  bike: null,
  direction: 'any',
  elevation: 'rolling',
  length: { by: 'distance', km: 40 },
  quiet: true,
  stop: 'none',
  surface: 'mixed',
};

const stopsOf = (points: readonly PlanPoint[], marks: readonly number[]): StopPoint[] =>
  points.flatMap(({ label = 'Stop', lat, lon, stop }, index) =>
    stop === undefined ? [] : [{ at: marks[index] ?? 0, kind: stop, label, lat, lon }],
  );

/** Not stored yet, so it has no number of its own. */
const NO_ID = '00000000-0000-4000-8000-000000000000';

const draw = (
  legs: readonly LegData[],
  rider: RiderModel,
): Omit<Drawn, 'route'> & {
  readonly facts: Omit<ReturnType<typeof describeRoute>, 'shade'>;
} => {
  const joined = joinLegs(legs);
  const line = toLine(joined.raw);
  const { shade, ...facts } = describeRoute(line, rider, ANY_WISHES, null);
  return {
    around: surroundingsOf(line),
    facts,
    joined,
    merits: meritsOf(line, joined.lights.length),
    shade,
  };
};

/** Turns the points of a plan into a route, asking only for what is new. */
export const useDrawing = (
  plan: Plan,
  costing: Routing,
  { rider, startTime }: { readonly rider: RiderModel; readonly startTime: string },
): Drawing => {
  const asks = useMemo(
    () =>
      plan.legs.flatMap((leg, index): LegAsk[] => {
        const from = plan.points[index];
        const to = plan.points[index + 1];
        return from === undefined || to === undefined ? [] : [{ costing, from, leg, to }];
      }),
    [plan, costing],
  );
  const lines = useQueries({ combine: answersOf<LegLine>, queries: asks.map(lineQuery) });
  const ways = useQueries({
    combine: answersOf,
    queries: asks.map((ask, index) => waysQuery(ask, lines.data[index])),
  });
  const complete = useMemo(() => {
    const legs = lines.data.flatMap((line, index): LegData[] =>
      line === undefined ? [] : [{ ...line, known: ways.data[index] ?? null }],
    );
    return legs.length === 0 || legs.length < asks.length ? null : draw(legs, rider);
  }, [asks, lines, ways, rider]);
  const [last, setLast] = useState(complete);
  if (complete !== null && complete !== last) {
    setLast(complete);
  }
  const shown = plan.legs.length === 0 ? null : (complete ?? last);
  const { points } = plan;
  const drawn = useMemo((): Drawn | null => {
    if (shown === null) {
      return null;
    }
    const { facts, ...rest } = shown;
    return {
      ...rest,
      route: {
        ...facts,
        color: '#088559',
        createdAt: startTime,
        id: NO_ID,
        name: 'Your ride',
        profileId: null,
        profileName: 'Drawn by you',
        ridden: false,
        saved: false,
        shareId: null,
        startTime,
        stops: stopsOf(points, rest.joined.marks),
      },
    };
  }, [shown, points, startTime]);
  const failed = lines.errors.findIndex((problem) => problem !== null);
  const error = lines.errors[failed] ?? null;
  return {
    current: complete !== null,
    detailed: complete !== null && !ways.waiting,
    drawn,
    failure: error === null ? null : { error, leg: failed },
    lines: lines.data,
  };
};
