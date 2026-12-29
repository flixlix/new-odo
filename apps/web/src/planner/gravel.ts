import { distanceBetween, terrainOf } from '@odo/engine';

import { withLand } from './land.ts';
import { findAlternates, findWays } from './valhalla.ts';
import type { Costing, LegLine, LegWays, Via } from './valhalla.ts';

/** How much longer than the direct line a rider goes for gravel. */
const DETOUR = 1.25;
/** Metres between two points below which there is hardly a choice. */
const NEAR = 2500;

const lengthOf = ({ points }: LegLine): number =>
  points.slice(1).reduce((sum, point, index) => sum + distanceBetween(points[index] ?? point, point), 0);

/** The share of a line that is gravel or earth. */
export const gravelShare = ({ points }: LegLine, { ways }: LegWays): number => {
  let loose = 0;
  let whole = 0;
  for (const [index, tags] of ways.entries()) {
    const [from, to] = [points[index], points[index + 1]];
    const length = from === undefined || to === undefined ? 0 : distanceBetween(from, to);
    const terrain = terrainOf(tags);
    whole += length;
    loose += terrain === 'gravel' || terrain === 'dirt' ? length : 0;
  }
  return whole === 0 ? 0 : loose / whole;
};

/** Whether the routing server should offer several lines, to keep the one with the most gravel. */
export const looksForGravel = (costing: Costing, from: Via, to: Via): boolean =>
  costing.avoid_bad_surfaces === 0 && distanceBetween(from, to) > NEAR;

/** What the lines that were compared are like, so that nobody has to ask for the winner again. */
const known = new WeakMap<LegLine, LegWays>();
export const knownWays = (line: LegLine): LegWays | undefined => known.get(line);

/** The way with the most gravel that is not much longer than the shortest. */
export const findGravel = async (from: Via, to: Via, costing: Costing): Promise<LegLine> => {
  const [first, ...others] = await findAlternates(from, to, costing);
  const longest = Math.min(...[first, ...others].map(lengthOf)) * DETOUR;
  const near = others.filter((line) => lengthOf(line) <= longest);
  if (near.length === 0) {
    return first;
  }
  const compared = await Promise.all(
    [first, ...near].map(async (line) => {
      // A line that nobody knows anything about cannot win, but is no reason to have none.
      const ways = await findWays(line.points).catch(() => null);
      return { line, share: ways === null ? -1 : gravelShare(line, ways), ways };
    }),
  );
  const [best = { line: first, ways: null }] = compared.toSorted((a, b) => b.share - a.share);
  if (best.ways !== null) {
    const { lights, ways } = best.ways;
    known.set(best.line, { lights, ways: await withLand(best.line.points, ways) });
  }
  return best.line;
};
