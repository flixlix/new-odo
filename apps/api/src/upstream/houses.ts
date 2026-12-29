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

/** Where a line of squares crosses the outline of a house, from left to right. */
const crossings = (rings: readonly (readonly Corner[])[], y: number): number[] =>
  rings
    .flatMap((ring) =>
      ring.flatMap((to, index) => {
        const from = ring[index - 1];
        return from === undefined || from.y > y === to.y > y
          ? []
          : [from.x + ((y - from.y) / (to.y - from.y)) * (to.x - from.x)];
      }),
    )
    .toSorted((a, b) => a - b);

/** Colours in a house on a grid of heights. Its yards stay empty. */
const fill = (grid: Uint8Array, rings: readonly (readonly Corner[])[], height: number): void => {
  const rows = rings.flatMap((ring) => ring.map(({ y }) => y));
  const last = Math.min(SIZE - 1, Math.floor(Math.max(...rows)));
  for (let row = Math.max(0, Math.floor(Math.min(...rows))); row <= last; row += 1) {
    const edges = crossings(rings, row + 0.5);
    for (let index = 0; index + 1 < edges.length; index += 2) {
      const from = Math.max(0, Math.round(edges[index] ?? 0));
      const to = Math.min(SIZE, Math.round(edges[index + 1] ?? 0));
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
