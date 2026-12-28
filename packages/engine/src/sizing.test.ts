import { describe, expect, it } from 'vite-plus/test';

import type { Candidate } from './shapes.ts';
import { awayFrom, waypointsOf } from './shapes.ts';
import type { Trial } from './sizing.ts';
import { nextSize } from './sizing.ts';

const START = { lat: 47.74, lon: 8.97 };

const loopOf = (distance: number): Candidate => ({
  bearing: 90,
  clockwise: true,
  corners: [1, 1, 1],
  distance,
  stop: null,
});

const trial = (distance: number, fit: number): Trial => ({ candidate: loopOf(distance), fit });

describe('sizes for a loop', () => {
  it('grow by as much as the loop was too short', () => {
    const short = trial(40_000, 0.8);

    expect(nextSize(short, [short])).toBe(50_000);
  });

  it('lie between one that was too short and one that was too long', () => {
    const short = trial(34_900, 0.719);
    const long = trial(48_500, 1.383);
    const size = nextSize(short, [short, long]) ?? 0;

    expect(size).toBeGreaterThan(36_000);
    expect(size).toBeLessThan(47_000);
  });

  it('are not tried twice', () => {
    const short = trial(40_000, 0.8);

    expect(nextSize(short, [short, trial(50_000, 0.7)])).toBeNull();
  });

  it('do not learn from other shapes', () => {
    const short = trial(40_000, 0.8);
    const other: Trial = { candidate: { ...loopOf(50_000), bearing: 180 }, fit: 1.4 };

    expect(nextSize(short, [short, other])).toBe(50_000);
  });
});

describe('a loop with a corner on a ferry line', () => {
  it('moves that corner in and leaves the others', () => {
    const loop = loopOf(40_000);
    const pier = waypointsOf(START, loop)[2] ?? START;

    expect(awayFrom(START, loop, pier)?.corners).toStrictEqual([1, 0.75, 1]);
  });
});
