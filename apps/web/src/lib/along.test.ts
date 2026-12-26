import type { TrackPoint } from '@odo/contract';
import { describe, expect, it } from 'vite-plus/test';

import { clip, elevationAt, gradeAt, outsideOf, spanAt, ticksBetween, windAt } from './along.ts';

const spans = [
  { from: 0, kind: 'asphalt', to: 1000 },
  { from: 1000, kind: 'gravel', to: 2500 },
] as const;

const samples = [0, 50, 100, 150, 200].map((at) => ({ at, elevation: 400 + at / 10 }));

describe('along the ride', () => {
  it('knows what is under the tyres', () => {
    expect(spanAt(spans, 0)).toBe('asphalt');
    expect(spanAt(spans, 1000)).toBe('gravel');
    expect(spanAt(spans, 2500)).toBe('gravel');
    expect(spanAt([], 10)).toBeUndefined();
  });

  it('cuts spans to a stretch', () => {
    expect(clip(spans, { from: 500, to: 1500 })).toStrictEqual([
      { from: 500, kind: 'asphalt', to: 1000 },
      { from: 1000, kind: 'gravel', to: 1500 },
    ]);
  });

  it('reads height, grade and wind at a point', () => {
    expect(elevationAt(samples, 110)).toBe(411);
    expect(gradeAt(samples, 100)).toBeCloseTo(10);
    expect(gradeAt([], 100)).toBe(0);
    expect(
      windAt(
        [
          { at: 0, cross: 0, effect: -4 },
          { at: 600, cross: 0, effect: 7 },
        ],
        500,
      ),
    ).toBe(7);
  });

  it('puts kilometre marks at round distances', () => {
    expect(ticksBetween({ from: 0, to: 28_000 })).toStrictEqual([0, 10_000, 20_000]);
    expect(ticksBetween({ from: 17_061, to: 20_463 })).toStrictEqual([18_000, 19_000, 20_000]);
  });

  it('finds the way out of a loop', () => {
    // One corner after the other: east along the north, down, west along the south, and up again.
    const loop: TrackPoint[] = [
      [9, 48, 400, 0],
      [9.1, 48, 400, 1000],
      [9.1, 47.9, 400, 2000],
      [9, 47.9, 400, 3000],
      [9, 48, 400, 4000],
    ];
    const sides = [0, 1000, 2000, 3000].map((from) => outsideOf(loop, { from, to: from + 1000 }));

    expect(sides.map(({ x }) => Math.round(x) + 0)).toStrictEqual([0, 1, 0, -1]);
    expect(sides.map(({ y }) => Math.round(y) + 0)).toStrictEqual([-1, 0, 1, 0]);
    expect(outsideOf(loop, { from: 500, to: 2500 }).position.lon).toBe(9.1);
  });
});
