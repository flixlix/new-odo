import { FAR, NEAR } from '@odo/engine';
import type { HeightOnMap, Land, Look } from '@odo/engine';

import { orElse } from '#api/or-else.ts';

import { createHouses, HOUSE_ZOOM } from './houses.ts';
import { createClient } from './http.ts';
import type { Fetch } from './http.ts';
import { remember } from './remember.ts';
import { readTile } from './terrain.ts';
import type { Tile } from './terrain.ts';
import { BLOCK_ZOOM, createTrees } from './trees.ts';

/** Finds what stands between a rider and the sun, all along a ride. */
export type LandFinder = (looks: readonly Look[]) => Promise<Land>;

/** Shows single hills, and four of these tiles are enough for most rides. */
const GROUND_ZOOM = 12;

type Layer = {
  readonly zoom: number;
  readonly load: (x: number, y: number) => Promise<Tile>;
};

/** Metres from the rider to look for tiles at, close enough together to miss none that matters. */
const NEARBY = [0, NEAR / 2, NEAR];
const UP_TO_THE_HILLS = [0, NEAR, 1000, 2000, 3000, 4000, FAR];

/** Loads the tiles that lie between the riders and the sun, and reads them as one map. */
const cover = async (
  looks: readonly Look[],
  distances: readonly number[],
  { zoom, load }: Layer,
): Promise<HeightOnMap> => {
  const count = 2 ** zoom;
  // One number for both ways, because this is asked for a million times.
  const nameOf = (x: number, y: number): number => Math.floor(y * count) * count + Math.floor(x * count);
  const names = new Set(
    looks.flatMap(({ x, y, dx, dy }) => distances.map((away) => nameOf(x + dx * away, y + dy * away))),
  );
  const tiles = new Map(
    await Promise.all(
      [...names].map(async (name): Promise<[number, Tile]> => [
        name,
        await load(name % count, Math.floor(name / count)),
      ]),
    ),
  );
  return (x, y) => tiles.get(nameOf(x, y))?.((x * count) % 1, (y * count) % 1) ?? 0;
};

const FLAT: HeightOnMap = () => 0;

type Sources = { readonly houses: string; readonly terrain: string; readonly trees: string };

export const createLand = (urls: Sources, fetch: Fetch, now: () => number): LandFinder => {
  const terrain = createClient({ fetch, parallel: 6, service: 'Terrain', timeout: 8000 });
  const loadTrees = createTrees(
    urls.trees,
    createClient({ fetch, parallel: 16, service: 'Trees', timeout: 10_000 }),
    now,
  );
  // The map is a gift, so odo takes it slowly.
  const loadHouses = createHouses(
    urls.houses,
    createClient({ fetch, parallel: 4, service: 'Houses', timeout: 8000 }),
    now,
  );
  const kept = {
    ground: remember<Tile>(24 * 60, now, 40),
    houses: remember<Tile>(24 * 60, now, 60),
    trees: remember<Tile>(24 * 60, now, 250),
  };
  const keep =
    (tiles: (typeof kept)['trees'], load: Layer['load']): Layer['load'] =>
    async (x, y) =>
      tiles(`${x}/${y}`, async () => load(x, y));
  const ground: Layer = {
    load: keep(kept.ground, async (x, y) =>
      readTile(await terrain.bytes(new URL(`${urls.terrain}/terrarium/${GROUND_ZOOM}/${x}/${y}.png`))),
    ),
    zoom: GROUND_ZOOM,
  };
  const trees: Layer = { load: keep(kept.trees, loadTrees), zoom: BLOCK_ZOOM };
  const houses: Layer = { load: keep(kept.houses, loadHouses), zoom: HOUSE_ZOOM };
  return async (looks) => {
    const lit = looks.filter(({ rise }) => rise !== null);
    // Trees give most of the shade, so without them there is no answer. Without the others there still is one.
    const [found, ...others] = await Promise.all([
      cover(lit, NEARBY, trees),
      orElse(cover(lit, NEARBY, houses), FLAT),
      orElse(cover(lit, UP_TO_THE_HILLS, ground), FLAT),
    ]);
    return { ground: others[1], houses: others[0], trees: found };
  };
};
