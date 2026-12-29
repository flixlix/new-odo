import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { z } from 'zod';

import type { Client } from './http.ts';
import { UpstreamError } from './http.ts';
import { remember } from './remember.ts';
import type { Tile } from './terrain.ts';

/** The closest look at which the map has tiles of its own. */
export const HOUSE_ZOOM = 14;

/** Squares across a tile. In Europe one is about a metre and a half wide. */
const SIZE = 1024;

const TileJson = z.object({ tiles: z.array(z.url()).min(1) });
/** The map says 5 metres where it knows neither the height nor the floors. */
const UNSAID = 5;

type Corner = { readonly x: number; readonly y: number };

/**
 * Colours in houses on a grid of heights. Their yards stay empty. The map puts hundreds of houses of the same height
 * into one shape, so this goes along the walls once, instead of through all of them for every row.
 */
const fill = (grid: Uint8Array, rings: readonly (readonly Corner[])[], height: number): void => {
  const rows = Array.from({ length: SIZE }, (): number[] => []);
  for (const ring of rings) {
    for (const [index, to] of ring.entries()) {
      const from = ring[index - 1] ?? to;
      const last = Math.min(SIZE - 1, Math.ceil(Math.max(from.y, to.y) - 0.5) - 1);
      for (let row = Math.max(0, Math.ceil(Math.min(from.y, to.y) - 0.5)); row <= last; row += 1) {
        rows[row]?.push(from.x + ((row + 0.5 - from.y) / (to.y - from.y)) * (to.x - from.x));
      }
    }
  }
  for (const [row, walls] of rows.entries()) {
    walls.sort((left, right) => left - right);
    for (let index = 0; index + 1 < walls.length; index += 2) {
      const from = Math.max(0, Math.round(walls[index] ?? 0));
      const to = Math.min(SIZE, Math.round(walls[index + 1] ?? 0));
      if (to > from) {
        grid.fill(height, row * SIZE + from, row * SIZE + to);
      }
    }
  }
};

const readHouses = (bytes: Uint8Array): Tile => {
  const grid = new Uint8Array(SIZE * SIZE);
  const layer = new VectorTile(new PbfReader(bytes)).layers['building'];
  for (let index = 0; index < (layer?.length ?? 0); index += 1) {
    const house = layer?.feature(index);
    if (house !== undefined) {
      const { render_height: height } = house.properties;
      const scale = SIZE / house.extent;
      const rings = house
        .loadGeometry()
        .map((ring) => ring.map(({ x, y }) => ({ x: x * scale, y: y * scale })));
      fill(grid, rings, Math.min(255, Math.round(typeof height === 'number' ? height : UNSAID)));
    }
  }
  return (x, y) => grid[Math.floor(y * SIZE) * SIZE + Math.floor(x * SIZE)] ?? 0;
};

export const createHouses = (
  source: string,
  client: Client,
  now: () => number,
): ((x: number, y: number) => Promise<Tile>) => {
  // The address of the tiles changes with every update of the map.
  const address = remember<string>(60, now, 1);
  return async (x, y) => {
    const template = await address(source, async () => {
      const { tiles } = await client.get(new URL(source), TileJson);
      return tiles[0] ?? '';
    });
    const filled = template
      .replace('{z}', String(HOUSE_ZOOM))
      .replace('{x}', String(x))
      .replace('{y}', String(y));
    try {
      return readHouses(await client.bytes(new URL(filled)));
    } catch (error) {
      if (error instanceof UpstreamError && error.status === 404) {
        return () => 0;
      }
      throw error;
    }
  };
};
