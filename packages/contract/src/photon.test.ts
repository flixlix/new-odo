import { describe, expect, it } from 'vite-plus/test';

import { placesFrom } from './photon.ts';

const at = (lat: number, name: string): Parameters<typeof placesFrom>[0]['features'][number] => ({
  geometry: { coordinates: [9, lat] },
  properties: { city: 'Konstanz', country: 'Germany', name },
});

describe('place search', () => {
  it('names a place that the map has twice only once', () => {
    const places = placesFrom({ features: [at(47.1, 'Bahnhof'), at(47.2, 'Bahnhof'), at(47.3, 'Hafen')] });


    expect(places.map(({ label }) => label)).toStrictEqual([
      'Bahnhof, Konstanz, Germany',
      'Hafen, Konstanz, Germany',
    ]);
    expect(places[0]?.lat).toBe(47.1);
  });

  it('shows no more places than fit under the search', () => {
    const features = Array.from({ length: 15 }, (_, index) => at(47, `Street ${index}`));


    expect(placesFrom({ features })).toHaveLength(6);
  });
});
