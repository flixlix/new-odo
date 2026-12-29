import { describe, expect, it } from 'vite-plus/test';

import { straightLine } from './lines.ts';
import {
  EMPTY,
  addPoint,
  closeLoop,
  insertPoint,
  isLoop,
  movePoint,
  planOf,
  removePoint,
  reversePlan,
} from './plan.ts';
import type { Plan } from './plan.ts';

const at = (lat: number, lon: number): { lat: number; lon: number } => ({ lat, lon });

const line = (...lons: readonly number[]): Plan =>
  lons.reduce((plan, lon) => addPoint(plan, at(48, lon), 'road'), EMPTY);

const lonsOf = ({ points }: Plan): number[] => points.map(({ lon }) => lon);
const modesOf = ({ legs }: Plan): string[] => legs.map(({ mode }) => mode);

const kept = (id: number): Parameters<typeof planOf>[1][number] => ({ id, junctions: [], points: [] });

describe('a plan of points', () => {
  it('grows at the end, with one leg less than points', () => {
    const plan = line(1, 2, 3);

    expect(lonsOf(plan)).toStrictEqual([1, 2, 3]);
    expect(modesOf(plan)).toStrictEqual(['road', 'road']);
  });

  it('puts new points before the end of a loop', () => {
    const plan = addPoint(closeLoop(line(1, 2), 'road'), at(48, 3), 'straight');

    expect(lonsOf(plan)).toStrictEqual([1, 2, 3, 1]);
    expect(modesOf(plan)).toStrictEqual(['road', 'straight', 'straight']);
    expect(isLoop(plan)).toBe(true);
  });

  it('splits one leg and leaves the others alone', () => {
    const plan = insertPoint(line(1, 2, 3), 1, at(48, 1.5), 'straight');

    expect(lonsOf(plan)).toStrictEqual([1, 1.5, 2, 3]);
    expect(modesOf(plan)).toStrictEqual(['straight', 'straight', 'road']);
  });

  it('moves the start and the end of a loop together', () => {
    const plan = movePoint(closeLoop(line(1, 2, 3), 'road'), 0, at(48, 9));

    expect(lonsOf(plan)).toStrictEqual([9, 2, 3, 9]);
    expect(isLoop(plan)).toBe(true);
  });

  it('forgets the name of a point that moves', () => {
    const plan = addPoint(line(1), { ...at(48, 2), label: 'Café' }, 'road');

    expect(movePoint(plan, 1, at(48, 3)).points[1]?.label).toBeUndefined();
  });

  it('closes a loop again when its start is removed', () => {
    const plan = removePoint(closeLoop(line(1, 2, 3, 4), 'road'), 0);

    expect(lonsOf(plan)).toStrictEqual([2, 3, 4, 2]);
    expect(plan.legs).toHaveLength(3);
  });

  it('removes points down to none', () => {
    expect(removePoint(line(1, 2), 0).legs).toStrictEqual([]);
    expect(lonsOf(removePoint(line(1, 2, 3), 2))).toStrictEqual([1, 2]);
    expect(removePoint(line(1), 0)).toStrictEqual(EMPTY);
    expect(lonsOf(removePoint(closeLoop(line(1, 2), 'road'), 1))).toStrictEqual([1]);
  });

  it('routes only the legs beside a point that moved', () => {
    const plan = planOf([at(48, 1), at(48, 2), at(48, 3), at(48, 4)], [kept(1), kept(2), kept(3)]);

    expect(modesOf(movePoint(plan, 1, at(49, 2)))).toStrictEqual(['road', 'road', 'kept']);
  });

  it('turns a line around with everything on it', () => {
    const [from, to] = [at(48, 1), at(48, 1.01)];
    const points = straightLine(from, to).map((place) => ({ ...place, elevation: 0 }));
    const plan = reversePlan(planOf([from, to], [{ id: 1, junctions: [], points }]));
    const [leg] = plan.legs;

    expect(lonsOf(plan)).toStrictEqual([1.01, 1]);
    expect(leg?.mode === 'kept' ? leg.kept.points[0]?.lon : null).toBe(1.01);
  });
});
