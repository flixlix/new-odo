import type { LatLon } from '@odo/contract';
import type { HeightAt, TerrainFinder } from '@odo/engine';
import { decode } from 'fast-png';

import { createClient } from './http.ts';
import type { Fetch } from './http.ts';
import { remember } from './remember.ts';

const EQUATOR = 40_075_016.7;
const MAX_ZOOM = 10;

const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** Where a place is on the square map of the world, both ways from 0 to 1. */
const onMap = ({ lat, lon }: LatLon): { x: number; y: number } => ({
  x: (lon + 180) / 360,
  y: (1 - Math.asinh(Math.tan(radians(lat))) / Math.PI) / 2,
});

/** The closest look at which a tile is at least as wide as the whole area, so that four of them cover it. */
const zoomFor = (lat: number, reach: number): number =>
  Math.max(0, Math.min(MAX_ZOOM, Math.floor(Math.log2((EQUATOR * Math.cos(radians(lat))) / (2 * reach)))));

/** The heights in one tile, given a position in it both ways from 0 to 1. */
type Tile = (x: number, y: number) => number;

/** Terrarium tiles keep the height in the colours: https://github.com/tilezen/joerd/blob/master/docs/formats.md */
const readTile = (png: Uint8Array): Tile => {
  const { width, height, data, channels } = decode(png);
  return (x, y) => {
    const column = Math.min(width - 1, Math.floor(x * width));
    const row = Math.min(height - 1, Math.floor(y * height));
    const at = (row * width + column) * channels;
    return (data[at] ?? 0) * 256 + (data[at + 1] ?? 0) + (data[at + 2] ?? 0) / 256 - 32_768;
  };
};

export const createTerrain = (base: string, fetch: Fetch, now: () => number): TerrainFinder => {
  // The tiles come from far away, but only once a day, and a ride is much better with them.
  const client = createClient({ fetch, parallel: 4, service: 'Terrain', timeout: 8000 });
  const cached = remember<Tile>(24 * 60, now, 40);
  const root = base.endsWith('/') ? base : `${base}/`;
  return async (around, reach): Promise<HeightAt> => {
    const zoom = zoomFor(around.lat, reach);
    const count = 2 ** zoom;
    const middle = onMap(around);
    const away = reach / (EQUATOR * Math.cos(radians(around.lat)));
    const nameOf = (x: number, y: number): string =>
      `${zoom}/${((Math.floor(x * count) % count) + count) % count}/${Math.floor(y * count)}`;
    const names = new Set(
      [-away, away].flatMap((dx) => [-away, away].map((dy) => nameOf(middle.x + dx, middle.y + dy))),
    );
    const tiles = new Map(
      await Promise.all(
        [...names].map(async (name): Promise<[string, Tile]> => [
          name,
          await cached(name, async () =>
            readTile(await client.bytes(new URL(`terrarium/${name}.png`, root))),
          ),
        ]),
      ),
    );
    return (place) => {
      const { x, y } = onMap(place);
      return tiles.get(nameOf(x, y))?.((x * count) % 1, (y * count) % 1) ?? 0;
    };
  };
};
