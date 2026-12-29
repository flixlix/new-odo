import type { VectorTileFeature } from '@mapbox/vector-tile';
import type { LatLon } from '@odo/contract';
import { distanceBetween } from '@odo/engine';
import type { WayTags } from '@odo/engine';

import { addressOf, keyOf, loadTile, onTiles } from './tiles.ts';
import type { Layers } from './tiles.ts';

/** Woods, lakes and towns are all on tiles this large, about six kilometres wide. */
const ZOOM = 12;
/** Metres from the water within which a way runs along it. A lake is seen from further away than a river. */
const SHORE = { lake: 220, river: 110 };
/** Metres after which it is worth looking again. */
const LOOK = 70;

type Ring = readonly { readonly x: number; readonly y: number }[];
type Shape = {
  readonly rings: readonly Ring[];
  readonly box: readonly [number, number, number, number];
};
type Land = {
  readonly forest: readonly Shape[];
  readonly town: readonly Shape[];
  readonly lakes: readonly Shape[];
  readonly rivers: readonly Shape[];
  readonly extent: number;
};

const TOWN = new Set(['residential', 'industrial', 'commercial', 'retail', 'suburb', 'neighbourhood']);

const shapesOf = (layers: Layers, name: string, wanted: (feature: VectorTileFeature) => boolean): Shape[] => {
  const layer = layers[name];
  return Array.from({ length: layer?.length ?? 0 }).flatMap((_, index) => {
    const feature = layer?.feature(index);
    if (feature === undefined || !wanted(feature)) {
      return [];
    }
    const [west = 0, south = 0, east = 0, north = 0] = feature.bbox();
    return [{ box: [west, south, east, north] as const, rings: feature.loadGeometry() }];
  });
};

/** A garden pond is water, but nobody rides there for it. */
const LARGE = 90;
const isLarge = ({ box: [west, south, east, north] }: Shape): boolean =>
  Math.max(east - west, north - south) >= LARGE;

const landOf = (layers: Layers): Land => ({
  extent: layers['water']?.extent ?? layers['landcover']?.extent ?? 4096,
  forest: shapesOf(layers, 'landcover', ({ properties }) => properties['class'] === 'wood'),
  lakes: shapesOf(layers, 'water', ({ properties }) => properties['class'] !== 'swimming_pool').filter(
    isLarge,
  ),
  rivers: shapesOf(layers, 'waterway', ({ properties }) =>
    ['river', 'canal'].includes(String(properties['class'])),
  ),
  town: shapesOf(layers, 'landuse', ({ properties }) => TOWN.has(String(properties['class']))),
});

const lands = new Map<string, Promise<Land | null>>();

const loadLand = async (place: LatLon, zoom = ZOOM): Promise<Land | null> => {
  const address = addressOf(place, zoom);
  const key = keyOf(address);
  const known = lands.get(key);
  if (known !== undefined) {
    return known;
  }
  const loading = (async (): Promise<Land | null> => {
    const layers = await loadTile(address);
    if (layers === null) {
      lands.delete(key);
      return null;
    }
    return landOf(layers);
  })();
  lands.set(key, loading);
  return loading;
};

const isNear = ({ box: [west, south, east, north] }: Shape, x: number, y: number, reach: number): boolean =>
  x >= west - reach && x <= east + reach && y >= south - reach && y <= north + reach;

const isInside = ({ rings }: Shape, x: number, y: number): boolean => {
  let inside = false;
  for (const ring of rings) {
    let previous = ring.at(-1);
    for (const point of ring) {
      if (
        previous !== undefined &&
        point.y > y !== previous.y > y &&
        x < ((previous.x - point.x) * (y - point.y)) / (previous.y - point.y) + point.x
      ) {
        inside = !inside;
      }
      previous = point;
    }
  }
  return inside;
};

const isBeside = ({ rings }: Shape, x: number, y: number, reach: number): boolean =>
  rings.some((ring) =>
    ring.some((point, index) => {
      const previous = ring[index - 1];
      if (previous === undefined) {
        return false;
      }
      const dx = point.x - previous.x;
      const dy = point.y - previous.y;
      const square = dx * dx + dy * dy;
      const share =
        square > 0 ? Math.max(0, Math.min(1, ((x - previous.x) * dx + (y - previous.y) * dy) / square)) : 0;
      return Math.hypot(previous.x + dx * share - x, previous.y + dy * share - y) <= reach;
    }),
  );

export type Seen = {
  readonly lake: boolean;
  readonly shore: boolean;
  readonly forest: boolean;
  readonly town: boolean;
};

const see = (land: Land, place: LatLon, zoom: number, shore: typeof SHORE): Seen => {
  const { x: across, y: down } = onTiles(place, zoom);
  const x = (across % 1) * land.extent;
  const y = (down % 1) * land.extent;
  const metres = (40_075_017 * Math.cos((place.lat * Math.PI) / 180)) / 2 ** zoom;
  const [lake, river] = [(shore.lake / metres) * land.extent, (shore.river / metres) * land.extent];
  const inside = (shape: Shape): boolean => isNear(shape, x, y, 0) && isInside(shape, x, y);
  const beside =
    (reach: number) =>
    (shape: Shape): boolean =>
      isNear(shape, x, y, reach) && isBeside(shape, x, y, reach);
  return {
    forest: land.forest.some(inside),
    lake: land.lakes.some(inside),
    shore: land.lakes.some(beside(lake)) || land.rivers.some(beside(river)),
    town: land.town.some(inside),
  };
};

/** What lies around a place, in the classes that odo already knows. */
const around = (land: Land, place: LatLon): WayTags => {
  const { forest, shore, town } = see(land, place, ZOOM, SHORE);
  return {
    ...(shore ? { estimated_river_class: '5' } : {}),
    ...(forest ? { estimated_forest_class: '6' } : {}),
    ...(town ? { estimated_town_class: '5' } : {}),
  };
};

/** Tiles of a whole region, for a first look at where a ride could go before there is a road. */
const WIDE = 10;
/** The road is never quite where the first idea of it was. */
const WIDE_SHORE = { lake: 500, river: 400 };
const NOWHERE: Seen = { forest: false, lake: false, shore: false, town: false };

/** Roughly what a rider would find at a place. Knows nothing where the map is silent. */
export const landAt = async (place: LatLon): Promise<Seen> => {
  const land = await loadLand(place, WIDE);
  return land === null ? NOWHERE : see(land, place, WIDE, WIDE_SHORE);
};

const NOTHING: WayTags = {};

/** Adds to each piece of a line what a rider sees from there. Leaves it as it is where the map is silent. */
export const withLand = async (line: readonly LatLon[], ways: readonly WayTags[]): Promise<WayTags[]> => {
  const tiles = new Map(line.map((place) => [keyOf(addressOf(place, ZOOM)), place]));
  const loaded = new Map(
    await Promise.all([...tiles].map(async ([key, place]) => [key, await loadLand(place)] as const)),
  );
  // Pieces of one way share their tags, so equal ones are made once.
  const made = new Map<WayTags, Map<string, WayTags>>();
  let seen = NOTHING;
  let since = Number.POSITIVE_INFINITY;
  return ways.map((tags, index) => {
    const a = line[index];
    const b = line[index + 1];
    if (a === undefined || b === undefined) {
      return tags;
    }
    if (since >= LOOK) {
      const land = loaded.get(keyOf(addressOf(b, ZOOM)));
      seen = land === undefined || land === null ? NOTHING : around(land, b);
      since = 0;
    }
    since += distanceBetween(a, b);
    const key = Object.keys(seen).join(' ');
    const variants = made.get(tags) ?? new Map<string, WayTags>();
    const known = variants.get(key) ?? { ...tags, ...seen };
    variants.set(key, known);
    made.set(tags, variants);
    return known;
  });
};
