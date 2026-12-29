import { Hono } from 'hono';
import { PbfWriter } from 'pbf';

/** Map tiles in the format of OpenMapTiles, with the same woods, lake, town and places on every one. */

type Corner = readonly [x: number, y: number];
type Feature = { readonly points: readonly Corner[]; readonly tags: Readonly<Record<string, string>> };
type Layer = { readonly name: string; readonly features: readonly Feature[] };

const SIZE = 4096;
const POINT = 1;
const POLYGON = 3;

const box = (left: number, top: number, width: number, height: number): readonly Corner[] => [
  [left, top],
  [left + width, top],
  [left + width, top + height],
  [left, top + height],
];

const LAYERS: readonly Layer[] = [
  { features: [{ points: box(200, 200, 1500, 1400), tags: { class: 'wood' } }], name: 'landcover' },
  { features: [{ points: box(2300, 2400, 900, 700), tags: { class: 'lake' } }], name: 'water' },
  { features: [{ points: box(2200, 700, 900, 900), tags: { class: 'residential' } }], name: 'landuse' },
  {
    features: [
      { points: [[900, 2100]], tags: { class: 'cafe', name: 'Café Seeblick', subclass: 'cafe' } },
      { points: [[2700, 1200]], tags: { class: 'drinking_water', subclass: 'drinking_water' } },
      { points: [[3300, 3000]], tags: { class: 'attraction', name: 'Hohe Aussicht', subclass: 'viewpoint' } },
      { points: [[1700, 3100]], tags: { class: 'grocery', name: 'Dorfladen', subclass: 'supermarket' } },
    ],
    name: 'poi',
  },
];

/** Numbers of either sign, small ones first, as the format wants them. */
const zigzag = (value: number): number => (value < 0 ? -value * 2 - 1 : value * 2);

/** Move to the first corner, draw to the others, and close the shape. */
const shapeOf = (points: readonly Corner[]): number[] => {
  const steps = points.flatMap(([x, y], index) => {
    const [fromX, fromY] = points[index - 1] ?? [0, 0];
    const step = [zigzag(x - fromX), zigzag(y - fromY)];
    return index === 1 ? [(points.length - 1) * 8 + 2, ...step] : step;
  });
  return [9, ...steps, ...(points.length > 1 ? [15] : [])];
};

const writeText = (text: string, writer: PbfWriter): void => {
  writer.writeStringField(1, text);
};

const writeLayer = ({ features, name }: Layer, writer: PbfWriter): void => {
  const pairs = features.flatMap(({ tags }) => Object.entries(tags));
  writer.writeVarintField(15, 2);
  writer.writeStringField(1, name);
  let written = 0;
  for (const { points, tags } of features) {
    const first = written;
    written += Object.keys(tags).length;
    const numbers = Object.keys(tags).flatMap((_, index) => [first + index, first + index]);
    const write = (_: unknown, feature: PbfWriter): void => {
      feature.writePackedVarint(2, numbers);
      feature.writeVarintField(3, points.length > 1 ? POLYGON : POINT);
      feature.writePackedVarint(4, shapeOf(points));
    };
    writer.writeMessage(2, write, null);
  }
  for (const [key] of pairs) {
    writer.writeStringField(3, key);
  }
  for (const [, value] of pairs) {
    writer.writeMessage(4, writeText, value);
  }
  writer.writeVarintField(5, SIZE);
};

const tile = (): Uint8Array<ArrayBuffer> => {
  const writer = new PbfWriter();
  for (const layer of LAYERS) {
    writer.writeMessage(3, writeLayer, layer);
  }
  return new Uint8Array(writer.finish());
};

export const fakeTiles = (): Hono =>
  new Hono()
    .get('/', (context) =>
      context.json({
        maxzoom: 14,
        minzoom: 0,
        tilejson: '3.0.0',
        tiles: ['https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf'],
      }),
    )
    .get('/:zoom/:x/:file', (context) =>
      context.body(tile(), 200, { 'content-type': 'application/x-protobuf' }),
    );
