import { VectorTile } from '@mapbox/vector-tile';
import type { VectorTileLayer } from '@mapbox/vector-tile';
import type { LatLon } from '@odo/contract';
import { PbfReader } from 'pbf';
import { z } from 'zod';

/** The same tiles that the map is drawn from, free and without a limit. */
const SOURCE = 'https://tiles.openfreemap.org/planet';

const TileJson = z.object({ tiles: z.array(z.string()).min(1) });

let template: Promise<string> | null = null;

const findTemplate = async (): Promise<string> => {
  const response = await fetch(SOURCE, { credentials: 'omit' });
  const { tiles } = TileJson.parse(await response.json());
  return tiles[0] ?? '';
};

export type TileAddress = { readonly x: number; readonly y: number; readonly zoom: number };

/** Where a place lies, in tiles from the corner of the world. */
export const onTiles = ({ lat, lon }: LatLon, zoom: number): { readonly x: number; readonly y: number } => {
  const size = 2 ** zoom;
  return {
    x: ((lon + 180) / 360) * size,
    y: ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * size,
  };
};

export const fromTiles = (x: number, y: number, zoom: number): LatLon => {
  const size = 2 ** zoom;
  return {
    lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / size))) * 180) / Math.PI,
    lon: (x / size) * 360 - 180,
  };
};

export type Layers = Readonly<Record<string, VectorTileLayer>>;

/** Reads a tile. `null` where the sea has none, or where the map server is silent. */
export const loadTile = async ({ x, y, zoom }: TileAddress): Promise<Layers | null> => {
  try {
    template ??= findTemplate();
    const address = await template;
    const url = address.replace('{z}', String(zoom)).replace('{x}', String(x)).replace('{y}', String(y));
    const response = await fetch(url, { credentials: 'omit' });
    return response.ok
      ? new VectorTile(new PbfReader(new Uint8Array(await response.arrayBuffer()))).layers
      : null;
  } catch {
    // The next one asks for the address again.
    template = null;
    return null;
  }
};

export const addressOf = (place: LatLon, zoom: number): TileAddress => {
  const { x, y } = onTiles(place, zoom);
  return { x: Math.floor(x), y: Math.floor(y), zoom };
};

export const keyOf = ({ x, y, zoom }: TileAddress): string => `${zoom}/${x}/${y}`;
