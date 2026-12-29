import { RoadLines } from '@odo/contract';
import type { LatLon, RoadInput } from '@odo/contract';
import { queryOptions } from '@tanstack/react-query';

import { ApiFailureError, request } from '#web/lib/api.ts';

import { inChains } from './chains.ts';
import { findGravel, knownWays, looksForGravel } from './gravel.ts';
import { withLand } from './land.ts';
import { straightLine } from './lines.ts';
import type { PlanLeg } from './plan.ts';
import { findHeights, findLines, findWays } from './valhalla.ts';
import type { Costing, LegLine, LegWays, Via } from './valhalla.ts';

/** On the road, which is for odo's own server to find: Valhalla would ignore that a cycle path is compulsory. */
export type OnRoad = { readonly onRoad: true; readonly quiet: boolean };
export type Routing = Costing | OnRoad;

const findOnRoad = async (places: readonly LatLon[], { quiet }: OnRoad): Promise<LegLine[]> =>
  request('POST', '/lines', RoadLines, {
    places: places.map(({ lat, lon }) => ({ lat, lon })),
    quiet,
  } satisfies RoadInput);

/** One line for each pair of neighbours, on the kind of road that the rider wants. */
export const linesBetween = async (places: readonly Via[], routing: Routing): Promise<LegLine[]> =>
  'onRoad' in routing ? findOnRoad(places, routing) : findLines(places, routing);

type RoadAsk = { readonly from: LatLon; readonly to: LatLon; readonly costing: Costing };

const placeKey = ({ lat, lon }: LatLon): string => `${lat.toFixed(6)},${lon.toFixed(6)}`;
const costKey = (costing: Routing): string => Object.values(costing).join('/');

const askLine = inChains<RoadAsk, LegLine>(
  (before, next) =>
    placeKey(before.to) === placeKey(next.from) && costKey(before.costing) === costKey(next.costing),
  async (chain) => {
    const [first] = chain;
    return first === undefined ? [] : findLines([first.from, ...chain.map(({ to }) => to)], first.costing);
  },
  15,
);

const endOf = ({ points }: LegLine): string => {
  const last = points.at(-1);
  return last === undefined ? '' : placeKey(last);
};
const startOf = ({ points }: LegLine): string => {
  const [first] = points;
  return first === undefined ? '' : placeKey(first);
};

const askWays = inChains<LegLine, LegWays>(
  (before, next) => endOf(before) === startOf(next),
  async (chain) => {
    // The end of one leg is the start of the next, and counts once.
    const line = chain.flatMap(({ points }, index) => (index === 0 ? points : points.slice(1)));
    const { lights, ways } = await findWays(line);
    const seen = await withLand(line, ways);
    let from = 0;
    return chain.map(({ points }) => {
      const to = from + points.length - 1;
      const inside = new Set(points.map(placeKey));
      const part = {
        lights: lights.filter((light) => inside.has(placeKey(light))),
        ways: seen.slice(from, to),
      };
      from = to;
      return part;
    });
  },
  12,
);

export type LegAsk = {
  readonly leg: PlanLeg;
  readonly from: LatLon;
  readonly to: LatLon;
  readonly costing: Routing;
};

/** Two legs with one key are the same line, so going back to an earlier plan asks for nothing. */
export const legKey = ({ costing, from, leg, to }: LegAsk): string => {
  if (leg.mode === 'kept') {
    return `kept ${leg.kept.id}`;
  }
  const places = `${placeKey(from)} ${placeKey(to)}`;
  return leg.mode === 'straight' ? `straight ${places}` : `${costKey(costing)} ${places}`;
};

const loadLine = async ({ costing, from, leg, to }: LegAsk): Promise<LegLine> => {
  if (leg.mode === 'kept') {
    return leg.kept;
  }
  if (leg.mode === 'straight') {
    return { junctions: [], points: await findHeights(straightLine(from, to)) };
  }
  if ('onRoad' in costing) {
    const [line] = await findOnRoad([from, to], costing);
    if (line === undefined) {
      throw new ApiFailureError('upstream', 'The routing server lost its way. Try again in a moment.');
    }
    return line;
  }
  return looksForGravel(costing, from, to) ? findGravel(from, to, costing) : askLine({ costing, from, to });
};

const FOREVER = {
  gcTime: Number.POSITIVE_INFINITY,
  // Where there is no way, asking again finds none either.
  retry: (count: number, error: Error): boolean =>
    count < 1 && !(error instanceof ApiFailureError && error.code === 'no_route'),
  staleTime: Number.POSITIVE_INFINITY,
};

// Query options keep their full type only when it is inferred.
/* oxlint-disable typescript/explicit-function-return-type, typescript/explicit-module-boundary-types */

export const lineQuery = (ask: LegAsk) =>
  queryOptions({
    queryFn: async () => loadLine(ask),
    queryKey: ['planner', 'line', legKey(ask)],
    ...FOREVER,
    ...(ask.leg.mode === 'kept' ? { initialData: ask.leg.kept satisfies LegLine } : {}),
  });

/** What it is like to ride there comes after the line itself, which should not wait for it. */
export const waysQuery = (ask: LegAsk, line: LegLine | undefined) =>
  queryOptions({
    enabled: line !== undefined,
    queryFn: async (): Promise<LegWays> => {
      if (line === undefined || ask.leg.mode === 'straight') {
        const points = line?.points ?? [];
        return {
          lights: [],
          ways: await withLand(
            points,
            points.slice(1).map(() => ({ highway: 'path' })),
          ),
        };
      }
      return knownWays(line) ?? askWays(line);
    },
    queryKey: ['planner', 'ways', legKey(ask)],
    ...FOREVER,
    ...(ask.leg.mode === 'kept' && ask.leg.kept.known !== undefined
      ? { initialData: ask.leg.kept.known }
      : {}),
  });

/* oxlint-enable typescript/explicit-function-return-type, typescript/explicit-module-boundary-types */
