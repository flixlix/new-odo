import { describe, expect, it } from 'vite-plus/test';

import { effectOf, topicsOf, windSpans, withoutSpecks } from './lens.ts';
import { scaleOf } from './scale.ts';

describe('the topics of a ride', () => {
  it('joins specks to their neighbour, and equal neighbours to each other', () => {
    expect(
      withoutSpecks(
        [
          { from: 0, kind: 'asphalt', to: 4000 },
          { from: 4000, kind: 'gravel', to: 4050 },
          { from: 4050, kind: 'asphalt', to: 7000 },
          { from: 7000, kind: 'gravel', to: 10_000 },
        ],
        10_000,
      ),
    ).toStrictEqual([
      { from: 0, kind: 'asphalt', to: 7000 },
      { from: 7000, kind: 'gravel', to: 10_000 },
    ]);
  });

  it('keeps the specks for a closer look', () => {
    const terrain = [
      { from: 0, kind: 'asphalt' as const, to: 40_000 },
      { from: 40_000, kind: 'cobblestones' as const, to: 40_200 },
      { from: 40_200, kind: 'asphalt' as const, to: 60_000 },
    ];
    const { surface } = topicsOf({ climbs: [], distance: 60_000, roads: [], terrain }, []);

    expect(surface.paints.map(({ kind }) => kind)).toStrictEqual(['asphalt']);
    expect(surface.exact.map(({ kind }) => kind)).toStrictEqual(['asphalt', 'cobblestones', 'asphalt']);
  });

  it('only calls it wind when a rider notices it', () => {
    expect([-3, -2.9, 0, 2.9, 3].map(effectOf)).toStrictEqual(['head', 'side', 'side', 'side', 'tail']);
  });

  it('turns wind samples into stretches', () => {
    const effects = [-5, -4, 1, 6].map((effect, index) => ({ at: index * 500, cross: 0, effect }));

    expect(windSpans(effects)).toStrictEqual([
      { from: 0, kind: 'head', to: 1000 },
      { from: 1000, kind: 'side', to: 1500 },
    ]);
    expect(windSpans([])).toStrictEqual([]);
  });

  it('keeps a flat ride flat', () => {
    const samples = [
      { at: 0, elevation: 400 },
      { at: 1000, elevation: 415 },
    ];
    const { x, y } = scaleOf(samples, { from: 0, to: 1000 });

    expect(x(500)).toBe(50);
    expect(y(400) - y(415)).toBeLessThan(8);
  });
});
