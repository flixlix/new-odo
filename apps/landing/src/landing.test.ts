import { describe, expect, it } from 'vite-plus/test';

import { MAP_RADIUS, projector } from './camera.ts';
import { RIDE, STRETCHES, beyond, placeAt, upTo } from './ride.ts';

const level = { pitch: 0, radius: 580, rise: 1, x: 300, y: 200, yaw: 0 };

describe('the camera', () => {
  it('shows the edge of the map one radius from its middle when looking straight down', () => {
    expect(projector(level)(MAP_RADIUS, 0, 0)).toStrictEqual({ x: 880, y: 200 });
  });

  it('lifts what is high up the screen once tilted', () => {
    const project = projector({ ...level, pitch: 60 });

    expect(project(0, 0, 1).y).toBeLessThan(project(0, 0, 0).y);
  });
});

describe('the ride', () => {
  it('ends where it starts', () => {
    expect(placeAt(RIDE.distance).x).toBeCloseTo(placeAt(0).x, 2);
    expect(placeAt(RIDE.distance).y).toBeCloseTo(placeAt(0).y, 2);
  });

  it('stays on the map', () => {
    expect(Math.max(...RIDE.points.map(({ x, y }) => Math.hypot(x, y)))).toBeLessThan(MAP_RADIUS);
  });

  it('has a surface everywhere', () => {
    const covered = STRETCHES.surface.reduce((sum, { from, to }) => sum + to - from, 0);

    expect(covered).toBeCloseTo(RIDE.distance, 1);
  });

  it('cuts a stretch where the colour has got to', () => {
    const [first] = upTo('surface', 1);
    const [rest] = beyond('surface', 1);

    expect(first?.to).toBe(1);
    expect(rest?.from).toBe(1);
  });
});
