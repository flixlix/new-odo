import type { Candidate } from './shapes.ts';

/** How long one loop was planned, and how long it turned out, where 1 is what was asked for. */
export type Trial = { readonly candidate: Candidate; readonly fit: number };

export const resize = ({ candidate, fit }: Trial): number =>
  candidate.distance * Math.max(0.5, Math.min(1.8, 1 / fit));

/**
 * How long to ask for in another shape. A loop that is far off mostly met something that only it had to
 * go around, such as a river, so half of what it was off by is enough.
 */
export const sizeAfter = (trial: Trial): number => Math.sqrt(trial.candidate.distance * resize(trial));

export const isSameShape = (a: Candidate, b: Candidate): boolean =>
  a.bearing === b.bearing &&
  a.clockwise === b.clockwise &&
  a.stop === b.stop &&
  a.corners.every((corner, index) => corner === b.corners[index]);

/** Sizes this close to each other lead over the same roads. */
const SAME = 0.03;

/**
 * The next size for a shape, or `null` when there is none left that could fit. Loops grow in leaps, as a
 * bridge is either within reach or not, so between one too short and one too long this looks in the middle.
 */
export const nextSize = (latest: Trial, trials: readonly Trial[]): number | null => {
  const alike = trials.filter(({ candidate }) => isSameShape(candidate, latest.candidate));
  const [short] = alike.filter(({ fit }) => fit < 1).toSorted((a, b) => b.fit - a.fit);
  const [long] = alike.filter(({ fit }) => fit >= 1).toSorted((a, b) => a.fit - b.fit);
  let size = resize(latest);
  if (short !== undefined && long !== undefined && short.candidate.distance < long.candidate.distance) {
    const share = Math.max(0.25, Math.min(0.75, (1 - short.fit) / (long.fit - short.fit)));
    size = short.candidate.distance + (long.candidate.distance - short.candidate.distance) * share;
  }
  return alike.some(({ candidate }) => Math.abs(candidate.distance / size - 1) < SAME) ? null : size;
};
