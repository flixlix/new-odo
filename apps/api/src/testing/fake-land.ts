import { promisify } from 'node:util';
import { deflate } from 'node:zlib';

import { Hono } from 'hono';
import { PbfWriter } from 'pbf';

/** Trees and houses for the sun to be behind, the same ones in every tile. */

const BLOCK = 64;
const BLOCKS = 64;
const HEAD = 8;

/** Rows of trees, 15 metres high, with twice as much open land between them. */
const woods = await promisify<Uint8Array, Buffer>(deflate)(
  Uint8Array.from({ length: BLOCK * BLOCK }, (_, index) => ((index % BLOCK) % 24 < 8 ? 15 : 0)),
);

/** A GeoTIFF as small as the reader accepts, in which all blocks are one and the same. */
const treeFile = (): Uint8Array<ArrayBuffer> => {
  const size = BLOCK * BLOCKS;
  const count = BLOCKS * BLOCKS;
  const lists = HEAD + 2 + 8 * 12 + 4;
  const block = lists + count * 8;
  const bytes = new Uint8Array(block + woods.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x00_2a_49_49, true);
  view.setUint32(4, HEAD, true);
  const entries = [
    [256, 1, size],
    [257, 1, size],
    [258, 1, 8],
    [259, 1, 8],
    [322, 1, BLOCK],
    [323, 1, BLOCK],
    [324, count, lists],
    [325, count, lists + count * 4],
  ] as const;
  view.setUint16(HEAD, entries.length, true);
  for (const [index, [tag, length, value]] of entries.entries()) {
    const entry = HEAD + 2 + index * 12;
    view.setUint16(entry, tag, true);
    view.setUint16(entry + 2, 4, true);
    view.setUint32(entry + 4, length, true);
    view.setUint32(entry + 8, value, true);
  }
  for (let index = 0; index < count; index += 1) {
    view.setUint32(lists + index * 4, block, true);
    view.setUint32(lists + (count + index) * 4, woods.length, true);
  }
  bytes.set(woods, block);
  return bytes;
};

/** A map tile with one house, 12 metres high, on the square from 1000 to 2000 of 4096. */
const houseTile = (): Uint8Array<ArrayBuffer> => {
  const writer = new PbfWriter();
  writer.writeMessage(
    3,
    (_, layer) => {
      layer.writeVarintField(15, 2);
      layer.writeStringField(1, 'building');
      layer.writeMessage(
        2,
        (__, house) => {
          house.writePackedVarint(2, [0, 0]);
          house.writeVarintField(3, 3);
          house.writePackedVarint(4, [9, 2000, 2000, 26, 2000, 0, 0, 2000, 1999, 0, 15]);
        },
        null,
      );
      layer.writeStringField(3, 'render_height');
      layer.writeMessage(
        4,
        (__, value) => {
          value.writeVarintField(4, 12);
        },
        null,
      );
      layer.writeVarintField(5, 4096);
    },
    null,
  );
  return new Uint8Array(writer.finish());
};

export const createFakeLand = (): Hono => {
  const trees = treeFile();
  return new Hono()
    .get('/trees/:file', (context) => {
      const range = /^bytes=(?<from>\d+)-(?<to>\d+)$/u.exec(context.req.header('range') ?? '');
      const { from = '0', to = '0' } = range?.groups ?? {};
      return context.body(trees.slice(Number(from), Number(to) + 1), 206);
    })
    .get('/houses', (context) =>
      context.json({ tiles: [`${new URL(context.req.url).origin}/houses/{z}/{x}/{y}.pbf`] }),
    )
    .get('/houses/:zoom/:x/:file', (context) => context.body(houseTile()));
};
