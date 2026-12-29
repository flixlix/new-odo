import { calmOf, decodeLine, encodeLine, isSigned, roadTypeOf, terrainOf } from '@odo/engine';
import { describe, expect, it } from 'vite-plus/test';

import { tagsOf, waysAlong } from './valhalla.ts';
import type { Edge } from './valhalla.ts';

const edge = (more: Partial<Edge>): Edge => ({ begin_shape_index: 0, end_shape_index: 1, ...more });

const at = (lon: number): { lat: number; lon: number } => ({ lat: 48, lon });

describe('lines as text', () => {
  it('come back the way they were', () => {
    const line = [
      { lat: 47.852812, lon: 9.011634 },
      { lat: -33.9, lon: -70.123456 },
      { lat: 0, lon: 0 },
    ];

    expect(decodeLine(encodeLine(line))).toStrictEqual(line);
  });
});

describe('the words of Valhalla', () => {
  it('mean the same roads to odo', () => {
    const path = tagsOf(edge({ cycle_lane: 'shared', road_class: 'service_other', use: 'path' }));
    const busy = tagsOf(edge({ cycle_lane: 'none', road_class: 'primary', use: 'road' }));
    const beside = tagsOf(edge({ cycle_lane: 'separated', road_class: 'primary', use: 'road' }));
    const forBikes = tagsOf(edge({ cycle_lane: 'none', road_class: 'residential', use: 'cycle_street' }));

    expect(roadTypeOf(path)).toBe('cycleway');
    expect([roadTypeOf(busy), calmOf(busy)]).toStrictEqual(['country_road', 'busy']);
    expect([roadTypeOf(beside), calmOf(beside)]).toStrictEqual(['cycleway', 'free']);
    expect(roadTypeOf(forBikes)).toBe('cycleway');
  });

  it('mean the same surface', () => {
    const surfaces = ['paved_smooth', 'paved', 'paved_rough', 'compacted', 'gravel', 'dirt', 'path'];

    expect(surfaces.map((surface) => terrainOf(tagsOf(edge({ surface, use: 'road' }))))).toStrictEqual([
      'asphalt',
      'asphalt',
      'cobblestones',
      'gravel',
      'gravel',
      'dirt',
      'dirt',
    ]);
  });

  it('know signposted routes', () => {
    expect(isSigned(tagsOf(edge({ bicycle_network: 2, use: 'road' })))).toBe(true);
  });

  it('fall on the right pieces of a line that has other points', () => {
    const edges = [
      edge({ end_shape_index: 1, surface: 'gravel', use: 'track' }),
      edge({ begin_shape_index: 1, end_shape_index: 2, surface: 'paved_smooth', use: 'road' }),
    ];
    const line = [at(9), at(9.001), at(9.002), at(9.003), at(9.004)];
    const ways = waysAlong(line, [at(9), at(9.002), at(9.004)], edges);

    expect(ways.map(terrainOf)).toStrictEqual(['gravel', 'gravel', 'asphalt', 'asphalt']);
    // Somewhere else altogether.
    expect(waysAlong(line, [at(9), at(9.05), at(9.1)], edges)).toStrictEqual([{}, {}, {}, {}]);
  });
});
