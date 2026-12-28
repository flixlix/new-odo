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

  it('puts a town before the stops that carry its name', () => {
    const stop = at(47.1, 'Radolfzell');
    const town = {
      ...at(47.2, 'Radolfzell am Bodensee'),
      properties: { name: 'Radolfzell am Bodensee', osm_key: 'place', osm_value: 'town' },
    };

    expect(placesFrom({ features: [stop, town] })[0]?.label).toBe('Radolfzell am Bodensee');
  });

  it('says in which town a street is, also when the place has the name of the town', () => {
    const station = at(47.8, 'Konstanz');
    const features = [{ ...station, properties: { ...station.properties, street: 'Bahnhofplatz' } }];

    expect(placesFrom({ features })[0]?.label).toBe('Konstanz, Bahnhofplatz, Konstanz, Germany');
  });

  it('shows no more places than fit under the search', () => {
    const features = Array.from({ length: 15 }, (_, index) => at(47, `Street ${index}`));

    expect(placesFrom({ features })).toHaveLength(6);
  });
});
