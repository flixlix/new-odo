import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vite-plus/test';

import { colors, mapStyle } from './index.ts';

describe('map style', () => {
  it('is a valid MapLibre style', () => {
    expect(validateStyleMin(mapStyle())).toStrictEqual([]);
  });

  it('gives every layer its own id', () => {
    const ids = mapStyle().layers.map((layer) => layer.id);

    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('tokens', () => {
  it('are six digit hex colours, which both platforms can read', () => {
    expect(Object.values(colors).every((color) => /^#[\dA-F]{6}$/u.test(color))).toBe(true);
  });
});
