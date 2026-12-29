import type { LatLon, StopKind, TrackPoint } from '@odo/contract';
import { distanceBetween, nearestOnTrack, pointAt, toLatLon, trackLength } from '@odo/engine';

import { addressOf, fromTiles, keyOf, loadTile } from './tiles.ts';
import type { Layers, TileAddress } from './tiles.ts';

/** What riders told us they look for on the way. */
export type Service = 'cafe' | 'food' | 'repair' | 'shelter' | 'swim' | 'toilets' | 'viewpoint' | 'water';

export type Spot = LatLon & {
  readonly key: string;
  readonly service: Service;
  readonly name: string;
  /** Metres from the start, and metres beside the route. */
  readonly at: number;
  readonly offset: number;
};

const ZOOM = 14;
/** Metres beside the route that a rider would go for a stop. */
const REACH = 350;

const KINDS: Readonly<Record<string, Service>> = {
  bakery: 'cafe',
  beach: 'swim',
  bicycle: 'repair',
  bicycle_repair_station: 'repair',
  biergarten: 'cafe',
  cafe: 'cafe',
  convenience: 'food',
  drinking_water: 'water',
  ice_cream: 'cafe',
  shelter: 'shelter',
  supermarket: 'food',
  swimming: 'swim',
  swimming_area: 'swim',
  toilets: 'toilets',
  viewpoint: 'viewpoint',
};

const UNNAMED: Readonly<Record<Service, string>> = {
  cafe: 'Café',
  food: 'Shop',
  repair: 'Bike repair',
  shelter: 'Shelter',
  swim: 'Swimming spot',
  toilets: 'Toilets',
  viewpoint: 'Viewpoint',
  water: 'Drinking water',
};

/** Which of them odo can keep as the stop of a ride. */
export const STOP_OF: Readonly<Partial<Record<Service, StopKind>>> = {
  cafe: 'cafe',
  swim: 'swim',
  viewpoint: 'viewpoint',
  water: 'water',
};

type Place = Omit<Spot, 'at' | 'offset'>;

const placesOn = (layers: Layers, { x, y, zoom }: TileAddress): Place[] => {
  const { poi } = layers;
  return Array.from({ length: poi?.length ?? 0 }).flatMap((_, index) => {
    const feature = poi?.feature(index);
    const service = KINDS[String(feature?.properties['subclass'])];
    const point = feature === undefined || service === undefined ? undefined : feature.loadGeometry()[0]?.[0];
    if (feature === undefined || service === undefined || point === undefined) {
      return [];
    }
    const { name } = feature.properties;
    const place = fromTiles(x + point.x / feature.extent, y + point.y / feature.extent, zoom);
    return [
      {
        ...place,
        key: `${service} ${place.lat.toFixed(5)} ${place.lon.toFixed(5)}`,
        name: typeof name === 'string' ? name : UNNAMED[service],
        service,
      },
    ];
  });
};

const known = new Map<string, Promise<Place[]>>();

const loadPlaces = async (address: TileAddress): Promise<Place[]> => {
  const key = keyOf(address);
  const loading =
    known.get(key) ??
    (async (): Promise<Place[]> => {
      const layers = await loadTile(address);
      if (layers === null) {
        known.delete(key);
      }
      return layers === null ? [] : placesOn(layers, address);
    })();
  known.set(key, loading);
  return loading;
};

/** Everything useful beside a ride, in riding order. */
export const spotsAlong = async (track: readonly TrackPoint[]): Promise<Spot[]> => {
  const length = trackLength(track);
  const steps = Math.ceil(length / 300);
  const tiles = new Map(
    Array.from({ length: steps + 1 }, (_, index) => {
      const address = addressOf(toLatLon(pointAt(track, (length * index) / steps)), ZOOM);
      return [keyOf(address), address] as const;
    }),
  );
  const places = await Promise.all([...tiles.values()].map(loadPlaces));
  // A place at the edge of a tile is on the next one as well.
  const single = new Map(places.flat().map((place) => [place.key, place]));
  const spots = [...single.values()].flatMap((place): Spot[] => {
    const { at, offset } = nearestOnTrack(track, place);
    return offset <= REACH ? [{ ...place, at, offset }] : [];
  });
  return spots
    .toSorted((a, b) => a.at - b.at)
    .filter(
      (spot, index, all) =>
        // The edge of a tile repeats what lies on it.
        !all
          .slice(Math.max(0, index - 6), index)
          .some((other) => other.service === spot.service && distanceBetween(other, spot) < 15),
    );
};
