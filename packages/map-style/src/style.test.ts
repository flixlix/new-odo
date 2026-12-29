import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vite-plus/test';

import { colors, FIRST_ABOVE_ROUTE, mapStyle } from './index.ts';

describe('map style', () => {
  it('is a valid MapLibre style', () => {
    expect(validateStyleMin(mapStyle())).toStrictEqual([]);
  });

  it('gives every layer its own id', () => {
    const ids = mapStyle().layers.map((layer) => layer.id);

    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('names on the map', () => {
  it('lie over a route, except those of roads', () => {
    const { layers } = mapStyle();
    const names = layers.filter(({ type }) => type === 'symbol').map(({ id }) => id);
    const route = layers.findIndex(({ id }) => id === FIRST_ABOVE_ROUTE);

    expect(names.filter((id) => layers.findIndex((layer) => layer.id === id) < route)).toStrictEqual([
      'road-name',
    ]);
    expect(layers.slice(route).every(({ type }) => type === 'symbol')).toBe(true);
  });
});

describe('tokens', () => {
  it('are six digit hex colours, which both platforms can read', () => {
    expect(Object.values(colors).every((color) => /^#[\dA-F]{6}$/u.test(color))).toBe(true);
  });
});
