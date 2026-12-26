import type {
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
  StyleSpecification,
} from '@maplibre/maplibre-gl-style-spec';

import { colors } from './tokens.ts';

const SOURCE = 'openmaptiles';
const REGULAR = ['Noto Sans Regular'];
const BOLD = ['Noto Sans Bold'];
const ITALIC = ['Noto Sans Italic'];

/** OpenStreetMap names in Latin script where there is one. */
const NAME: ExpressionSpecification = ['coalesce', ['get', 'name:latin'], ['get', 'name']];

const width = (...stops: readonly (readonly [number, number])[]): ExpressionSpecification => [
  'interpolate',
  ['exponential', 1.5],
  ['zoom'],
  ...stops.flat(),
];

const classIn = (...names: readonly string[]): FilterSpecification => [
  'match',
  ['get', 'class'],
  [...names],
  true,
  false,
];

const fill = (
  id: string,
  layer: string,
  color: string,
  filter?: FilterSpecification,
): LayerSpecification => ({
  id,
  type: 'fill',
  source: SOURCE,
  'source-layer': layer,
  paint: { 'fill-antialias': true, 'fill-color': color },
  ...(filter === undefined ? {} : { filter }),
});

type Road = {
  readonly id: string;
  readonly classes: readonly string[];
  readonly minzoom: number;
  readonly widths: readonly (readonly [number, number])[];
};

const ROADS: readonly Road[] = [
  {
    id: 'service',
    classes: ['service', 'track'],
    minzoom: 13,
    widths: [
      [13, 0.6],
      [16, 3],
      [20, 14],
    ],
  },
  {
    id: 'minor',
    classes: ['minor'],
    minzoom: 11.5,
    widths: [
      [11.5, 0.5],
      [14, 2.6],
      [20, 24],
    ],
  },
  {
    id: 'main',
    classes: ['secondary', 'tertiary'],
    minzoom: 8,
    widths: [
      [8, 0.6],
      [12, 2.4],
      [20, 32],
    ],
  },
  {
    id: 'major',
    classes: ['primary', 'trunk', 'motorway'],
    minzoom: 5,
    widths: [
      [5, 0.6],
      [12, 3.2],
      [20, 40],
    ],
  },
];

const roadLayers = (): LayerSpecification[] => [
  ...ROADS.map(({ id, classes, minzoom, widths }): LayerSpecification => ({
    id: `road-${id}-casing`,
    type: 'line',
    source: SOURCE,
    'source-layer': 'transportation',
    minzoom: Math.max(minzoom, 10),
    filter: classIn(...classes),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': colors.mapRoadCasing,
      'line-width': width(...widths.map(([zoom, size]): [number, number] => [zoom, size + 1.4])),
    },
  })),
  ...ROADS.map(({ id, classes, minzoom, widths }): LayerSpecification => ({
    id: `road-${id}`,
    type: 'line',
    source: SOURCE,
    'source-layer': 'transportation',
    minzoom,
    filter: classIn(...classes),
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': colors.mapRoad, 'line-width': width(...widths) },
  })),
  {
    id: 'cycleway',
    type: 'line',
    source: SOURCE,
    'source-layer': 'transportation',
    minzoom: 12,
    filter: ['==', ['get', 'subclass'], 'cycleway'],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': colors.mapCycleway, 'line-width': width([12, 0.8], [16, 2.4], [20, 8]) },
  },
  {
    id: 'path',
    type: 'line',
    source: SOURCE,
    'source-layer': 'transportation',
    minzoom: 14,
    filter: ['all', ['==', ['get', 'class'], 'path'], ['!=', ['get', 'subclass'], 'cycleway']],
    paint: {
      'line-color': colors.mapRoad,
      'line-dasharray': [2, 1.5],
      'line-width': width([14, 0.8], [20, 5]),
    },
  },
  {
    id: 'rail',
    type: 'line',
    source: SOURCE,
    'source-layer': 'transportation',
    minzoom: 11,
    filter: classIn('rail', 'transit'),
    paint: { 'line-color': '#C9C5B2', 'line-dasharray': [4, 2], 'line-width': width([11, 0.6], [18, 3]) },
  },
];

type Label = {
  readonly id: string;
  readonly classes: readonly string[];
  readonly font: readonly string[];
  readonly minzoom: number;
  readonly maxzoom: number;
  readonly sizes: readonly (readonly [number, number])[];
};

const PLACES: readonly Label[] = [
  {
    id: 'hamlet',
    classes: ['hamlet', 'suburb', 'neighbourhood'],
    font: REGULAR,
    minzoom: 12.5,
    maxzoom: 17,
    sizes: [
      [12, 10],
      [16, 13],
    ],
  },
  {
    id: 'village',
    classes: ['village'],
    font: REGULAR,
    minzoom: 10,
    maxzoom: 16,
    sizes: [
      [10, 10],
      [15, 15],
    ],
  },
  {
    id: 'town',
    classes: ['town'],
    font: BOLD,
    minzoom: 7.5,
    maxzoom: 15,
    sizes: [
      [8, 11],
      [14, 17],
    ],
  },
  {
    id: 'city',
    classes: ['city'],
    font: BOLD,
    minzoom: 4,
    maxzoom: 14,
    sizes: [
      [4, 11],
      [12, 21],
    ],
  },
];

const labelLayers = (): LayerSpecification[] => [
  {
    id: 'water-name',
    type: 'symbol',
    source: SOURCE,
    'source-layer': 'water_name',
    layout: {
      'text-field': NAME,
      'text-font': ITALIC,
      'text-max-width': 7,
      'text-size': width([8, 10], [14, 15]),
    },
    paint: { 'text-color': colors.mapWaterText, 'text-halo-color': colors.mapWater, 'text-halo-width': 1 },
  },
  {
    id: 'road-name',
    type: 'symbol',
    source: SOURCE,
    'source-layer': 'transportation_name',
    minzoom: 14,
    layout: {
      'symbol-placement': 'line',
      'text-field': NAME,
      'text-font': REGULAR,
      'text-size': width([14, 9], [18, 13]),
    },
    paint: { 'text-color': colors.mapText, 'text-halo-color': colors.mapRoad, 'text-halo-width': 1.4 },
  },
  ...PLACES.map(({ id, classes, font, minzoom, maxzoom, sizes }): LayerSpecification => ({
    id: `place-${id}`,
    type: 'symbol',
    source: SOURCE,
    'source-layer': 'place',
    minzoom,
    maxzoom,
    filter: classIn(...classes),
    layout: {
      'text-field': NAME,
      'text-font': [...font],
      'text-max-width': 8,
      'text-size': width(...sizes),
    },
    paint: { 'text-color': colors.mapText, 'text-halo-color': '#FFFFFFCC', 'text-halo-width': 1.4 },
  })),
];

/** The map odo rides on: soft land and water, white roads, and nothing that competes with the route. */
export const mapStyle = (): StyleSpecification => ({
  version: 8,
  name: 'odo',
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    [SOURCE]: {
      type: 'vector',
      url: 'https://tiles.openfreemap.org/planet',
      attribution:
        '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    },
  },
  layers: [
    { id: 'land', type: 'background', paint: { 'background-color': colors.mapLand } },
    fill('farmland', 'landcover', colors.mapFarmland, classIn('farmland')),
    fill('sand', 'landcover', '#F1E9C6', classIn('sand')),
    fill('ice', 'landcover', '#F4FAFB', classIn('ice')),
    fill(
      'town',
      'landuse',
      colors.mapTown,
      classIn('residential', 'suburb', 'commercial', 'industrial', 'retail'),
    ),
    fill('forest', 'landcover', colors.mapForest, classIn('wood')),
    fill('water', 'water', colors.mapWater),
    {
      id: 'waterway',
      type: 'line',
      source: SOURCE,
      'source-layer': 'waterway',
      paint: { 'line-color': colors.mapWater, 'line-width': width([8, 0.6], [14, 2.4], [20, 10]) },
    },
    { ...fill('building', 'building', colors.mapBuilding), minzoom: 14 },
    ...roadLayers(),
    {
      id: 'border',
      type: 'line',
      source: SOURCE,
      'source-layer': 'boundary',
      filter: ['==', ['get', 'admin_level'], 2],
      paint: { 'line-color': '#A7A08A', 'line-dasharray': [3, 2], 'line-width': width([3, 0.6], [12, 1.6]) },
    },
    ...labelLayers(),
  ],
});
