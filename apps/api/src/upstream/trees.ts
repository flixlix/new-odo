import { promisify } from 'node:util';
import { inflate } from 'node:zlib';

import type { Client } from './http.ts';
import { UpstreamError } from './http.ts';
import { remember } from './remember.ts';
import type { Tile } from './terrain.ts';

/**
 * The heights of trees come as GeoTIFF files, one for each map tile at zoom 10. Inside, a file is cut into blocks,
 * which are the tiles at zoom 16, and says at its beginning where each block is. So only the blocks along a ride
 * have to come here: https://registry.opendata.aws/dataforgood-fb-forestsv2
 */
const FILE_ZOOM = 10;
export const BLOCK_ZOOM = 16;
const ACROSS = 2 ** (BLOCK_ZOOM - FILE_ZOOM);

/** The beginning of a file, with room to spare. */
const HEAD = 65_536;

const TAG = {
  compression: 259,
  counts: 325,
  height: 257,
  offsets: 324,
  predictor: 317,
  tileWidth: 322,
  width: 256,
};
const DEFLATE = 8;

type Files = { readonly size: number; readonly blockAt: (index: number) => { from: number; to: number } };

/** Reads where the blocks are. Only knows the kind of TIFF that these files are, and turns others away. */
const readHead = (bytes: Uint8Array<ArrayBuffer>): Files => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const directory = view.getUint32(4, true);
  const values = new Map(
    Array.from({ length: view.getUint16(directory, true) }, (_, index): [number, number] => {
      const entry = directory + 2 + index * 12;
      const short = view.getUint16(entry + 2, true) === 3;
      return [
        view.getUint16(entry, true),
        short ? view.getUint16(entry + 8, true) : view.getUint32(entry + 8, true),
      ];
    }),
  );
  const size = values.get(TAG.tileWidth) ?? 0;
  const known =
    view.getUint32(0, true) === 0x00_2a_49_49 &&
    size * ACROSS === values.get(TAG.width) &&
    size * ACROSS === values.get(TAG.height) &&
    values.get(TAG.compression) === DEFLATE &&
    (values.get(TAG.predictor) ?? 1) === 1;
  const [offsets, counts] = [values.get(TAG.offsets), values.get(TAG.counts)];
  if (!known || offsets === undefined || counts === undefined) {
    throw new UpstreamError('Trees', null, 'the file is not laid out as expected');
  }
  return {
    blockAt: (index) => {
      const from = view.getUint32(offsets + index * 4, true);
      return { from, to: from + view.getUint32(counts + index * 4, true) };
    },
    size,
  };
};

const unpack = promisify<Uint8Array, Buffer>(inflate);

/** The name of a map tile as a path from the whole world down, a digit from 0 to 3 for each step. */
const quadkey = (x: number, y: number): string =>
  Array.from({ length: FILE_ZOOM }, (_, index) => {
    const size = 2 ** (FILE_ZOOM - 1 - index);
    return (Math.floor(x / size) % 2) + (Math.floor(y / size) % 2) * 2;
  }).join('');

const BARE: Tile = () => 0;
/** Says that nothing is known here, which over the sea is right. */
const UNKNOWN = 255;

export const createTrees = (
  base: string,
  client: Client,
  now: () => number,
): ((x: number, y: number) => Promise<Tile>) => {
  const heads = remember<Files | null>(24 * 60, now, 20);
  const headOf = async (url: URL): Promise<Files | null> => {
    try {
      return readHead(await client.bytes(url, 0, HEAD));
    } catch (error) {
      // There are no files for the open sea.
      if (error instanceof UpstreamError && error.status === 404) {
        return null;
      }
      throw error;
    }
  };
  return async (x, y) => {
    const url = new URL(`${base}/${quadkey(Math.floor(x / ACROSS), Math.floor(y / ACROSS))}.tif`);
    const file = await heads(url.href, async () => headOf(url));
    if (file === null) {
      return BARE;
    }
    const { from, to } = file.blockAt((y % ACROSS) * ACROSS + (x % ACROSS));
    if (to === from) {
      return BARE;
    }
    const heights = await unpack(await client.bytes(url, from, to));
    return (across, down) => {
      const height = heights[Math.floor(down * file.size) * file.size + Math.floor(across * file.size)] ?? 0;
      return height === UNKNOWN ? 0 : height;
    };
  };
};
