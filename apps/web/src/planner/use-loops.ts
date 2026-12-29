import type { RideWishes } from '@odo/contract';
import type { RiderModel, Taste } from '@odo/engine';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';

import { findLoops } from './auto.ts';
import type { FoundLoop } from './auto.ts';
import { cellsQuery, weatherSpots } from './forecast.ts';
import { landAt, withLand } from './land.ts';
import { linesBetween } from './legs.ts';
import type { Routing } from './legs.ts';
import type { Plan, PlanPoint } from './plan.ts';
import { findWays } from './valhalla.ts';

export type LoopWish = {
  readonly plan: Plan;
  readonly wishes: RideWishes;
  readonly tastes: readonly Taste[];
  readonly rider: RiderModel;
  readonly costing: Routing;
  readonly startTime: string;
  readonly seed: number;
};

export type LoopAnswer = { readonly before: Plan; readonly loops: readonly FoundLoop[] };

/** The places that the rider set: the start, and all that odo did not put there itself. */
export const pinsOf = ({ points }: Plan): PlanPoint[] => {
  const [start] = points;
  return points.filter(
    ({ lat, lon, loose }, index) =>
      index === 0 || (loose !== true && !(lat === start?.lat && lon === start.lon)),
  );
};

/** Looks for loops through everything that the rider has set by hand. */
export const useLoops = (): UseMutationResult<LoopAnswer, Error, LoopWish> => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ costing, plan, rider, seed, startTime, tastes, wishes }) => {
      const pins = pinsOf(plan);
      const [start = { lat: 0, lon: 0 }] = pins;
      const cells = weatherSpots([
        [start.lon, start.lat, 0, 0],
        [start.lon, start.lat, 0, 1],
      ]).map(({ cell }) => cell);
      // A loop without a forecast is still a good loop.
      const weather = await client
        .query({ ...cellsQuery([...new Set(cells)]), retry: false })
        .catch(() => null);
      const loops = await findLoops(
        {
          forecast: weather?.forecasts.get(cells[0] ?? '') ?? null,
          pins,
          rider,
          seed,
          start: Date.parse(startTime),
          tastes,
          wishes,
        },
        {
          findLines: async (places) => linesBetween(places, costing),
          findWays: async ({ points }) => {
            const { lights, ways } = await findWays(points, true);
            return { lights, ways: await withLand(points, ways) };
          },
          landAt,
        },
      );
      return { before: plan, loops };
    },
  });
};
