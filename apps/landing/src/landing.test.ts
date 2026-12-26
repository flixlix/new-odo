import { describe, expect, it } from 'vite-plus/test';

import {
  DISTANCE,
  LOOPS,
  TOPICS,
  levelAt,
  loopRoutes,
  placeAt,
  rideGraph,
  riderSteps,
  stepsBetween,
} from './draw.ts';

describe('the ride', () => {
  it('ends where it starts', () => {
    const [x, y] = placeAt(DISTANCE);
    const [startX, startY] = placeAt(0);

    expect(x).toBeCloseTo(startX, 2);
    expect(y).toBeCloseTo(startY, 2);
  });

  it('keeps the exact ends of a stretch', () => {
    const steps = stepsBetween(1.234, 5.678);

    expect(steps[0]).toBe(1.234);
    expect(steps.at(-1)).toBe(5.678);
    expect(steps).toStrictEqual(steps.toSorted((a, b) => a - b));
  });

  it('stays inside the graph', () => {
    const levels = stepsBetween(0, DISTANCE).map(levelAt);

    expect(Math.min(...levels)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...levels)).toBeLessThanOrEqual(1);
  });
});

describe('the drawings', () => {
  it('have one loop for each tile', () => {
    expect(loopRoutes().match(/<g data-loop/gu)).toHaveLength(LOOPS.length);
  });

  it.each(TOPICS)('have a graph of %s without broken numbers', (topic) => {
    expect(rideGraph(topic)).not.toMatch(/NaN|undefined/u);
  });

  it('move the rider from the start to the end', () => {
    expect(riderSteps()).toMatch(/0%\{transform:translate\(0cqw/u);
    expect(riderSteps()).toMatch(/100%\{transform:translate\(100cqw/u);
  });
});
