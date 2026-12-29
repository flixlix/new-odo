import type {
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
  StyleSpecification,
} from '@maplibre/maplibre-gl-style-spec';

import { colors } from './tokens.ts';

const SOURCE = 'openmaptiles';
/** The first layer of names that lies over a route. Names of roads lie under it, as they would run along it. */
export const FIRST_ABOVE_ROUTE = 'peak';
const TERRAIN = 'terrain';
const REGULAR = ['Noto Sans Regular'];
const BOLD = ['Noto Sans Bold'];
const ITALIC = ['Noto Sans Italic'];

/** Lifts names off the ground without a hard edge. */
const HALO = '#FFFFFFD9';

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
  readonly color: string;
  readonly casing: string;
  readonly minzoom: number;
  /** Below this a road is only a line, so that small ones do not turn towns grey. */
  readonly casingFrom: number;
  readonly widths: readonly (readonly [number, number])[];
};

/** The smaller the road, the better it is to ride. So the big ones stay thin, and motorways step back. */
const ROADS: readonly Road[] = [
  {
    id: 'motorway',
    classes: ['motorway'],
    color: colors.mapMotorway,
    casing: colors.mapMotorwayCasing,
    minzoom: 5,
    casingFrom: 9,
    widths: [
      [5, 0.8],
      [12, 2.6],
      [20, 34],
    ],
  },
  {
    id: 'service',
    classes: ['service'],
    color: colors.mapRoad,
    casing: colors.mapRoadCasing,
    minzoom: 13,
    casingFrom: 15,
    widths: [
      [13, 0.6],
      [16, 3],
      [20, 14],
    ],
  },
  {
    id: 'minor',
    classes: ['minor'],
    color: colors.mapRoad,
    casing: colors.mapRoadCasing,
    minzoom: 11,
    casingFrom: 12.5,
    widths: [
      [11, 0.5],
      [14, 2.8],
      [20, 24],
    ],
  },
  {
    id: 'main',
    classes: ['secondary', 'tertiary'],
    color: colors.mapRoad,
    casing: colors.mapRoadCasing,
    minzoom: 8,
    casingFrom: 10.5,
    widths: [
      [8, 0.6],
      [12, 2.4],
      [20, 30],
    ],
  },
  {
    id: 'major',
    classes: ['primary', 'trunk'],
    color: colors.mapRoad,
    casing: colors.mapRoadCasing,
    minzoom: 6,
    casingFrom: 9.5,
    widths: [
      [6, 0.6],
      [12, 2.9],
      [20, 34],
    ],
  },
];

const transportation = { source: SOURCE, 'source-layer': 'transportation' } as const;
const ROUND = { 'line-cap': 'round', 'line-join': 'round' } as const;

/** Paths where signs send bikes, whether or not they are called cycleways. */
const FOR_BIKES: ExpressionSpecification = [
  'any',
  ['==', ['get', 'subclass'], 'cycleway'],
  ['==', ['get', 'bicycle'], 'designated'],
];

const roadLayers = (): LayerSpecification[] => [
  {
    id: 'track',
    type: 'line',
    ...transportation,
    minzoom: 12.5,
    filter: classIn('track'),
    paint: {
      'line-color': colors.mapTrack,
      'line-dasharray': [4, 1.5],
      'line-opacity': ['interpolate', ['linear'], ['zoom'], 12.5, 0, 13.5, 0.75],
      'line-width': width([12.5, 0.5], [16, 1.8], [20, 7]),
    },
  },
  {
    id: 'path',
    type: 'line',
    ...transportation,
    minzoom: 13.5,
    filter: ['all', ['==', ['get', 'class'], 'path'], ['!', FOR_BIKES]],
    paint: {
      'line-color': colors.mapTrack,
      'line-dasharray': [1.5, 1.5],
      'line-opacity': 0.7,
      'line-width': width([13.5, 0.7], [20, 5]),
    },
  },
  ...ROADS.map(({ id, casing, casingFrom, classes, widths }): LayerSpecification => ({
    id: `road-${id}-casing`,
    type: 'line',
    ...transportation,
    minzoom: casingFrom,
    filter: classIn(...classes),
    layout: ROUND,
    paint: {
      'line-color': casing,
      'line-opacity': ['interpolate', ['linear'], ['zoom'], casingFrom, 0, casingFrom + 1, 1],
      'line-width': width(...widths.map(([zoom, size]): [number, number] => [zoom, size + 1.4])),
    },
  })),
  ...ROADS.map(({ id, classes, color, minzoom, widths }): LayerSpecification => ({
    id: `road-${id}`,
    type: 'line',
    ...transportation,
    minzoom,
    filter: classIn(...classes),
    layout: ROUND,
    paint: { 'line-color': color, 'line-width': width(...widths) },
  })),
  {
    id: 'rail',
    type: 'line',
    ...transportation,
    minzoom: 11,
    filter: classIn('rail', 'transit'),
    paint: {
      'line-color': colors.mapMotorwayCasing,
      'line-dasharray': [4, 2],
      'line-width': width([11, 0.6], [18, 3]),
    },
  },
  {
    id: 'cycleway',
    type: 'line',
    ...transportation,
    minzoom: 11.5,
    filter: ['all', ['==', ['get', 'class'], 'path'], FOR_BIKES],
    layout: ROUND,
    paint: {
      'line-color': colors.mapCycleway,
      'line-opacity': ['interpolate', ['linear'], ['zoom'], 11.5, 0, 12.5, 0.7],
      'line-width': width([11.5, 0.6], [16, 2.4], [20, 8]),
    },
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
    id: 'road-name',
    type: 'symbol',
    source: SOURCE,
    'source-layer': 'transportation_name',
    minzoom: 14,
    layout: {
      'symbol-placement': 'line',
      'text-field': NAME,
      'text-font': REGULAR,
      'text-size': width([14, 9.5], [18, 13]),
    },
    paint: { 'text-color': colors.mapTextMuted, 'text-halo-color': colors.mapRoad, 'text-halo-width': 1.4 },
  },
  {
    id: FIRST_ABOVE_ROUTE,
    type: 'symbol',
    source: SOURCE,
    'source-layer': 'mountain_peak',
    minzoom: 11.5,
    filter: ['all', ['==', ['get', 'class'], 'peak'], ['has', 'ele'], ['has', 'name']],
    layout: {
      'symbol-sort-key': ['get', 'rank'],
      'text-field': ['concat', '▲\n', NAME, '\n', ['get', 'ele'], ' m'],
      'text-font': REGULAR,
      'text-max-width': 8,
      'text-padding': 12,
      'text-size': width([11, 9.5], [16, 12]),
    },
    paint: { 'text-color': colors.mapTextMuted, 'text-halo-color': HALO, 'text-halo-width': 1.4 },
  },
  {
    id: 'water-name',
    type: 'symbol',
    source: SOURCE,
    'source-layer': 'water_name',
    layout: {
      'text-field': NAME,
      'text-font': ITALIC,
      'text-letter-spacing': 0.04,
      'text-max-width': 7,
      'text-size': width([8, 10], [14, 15]),
    },
    paint: { 'text-color': colors.mapWaterText, 'text-halo-color': colors.mapWater, 'text-halo-width': 1 },
  },
  // Hamlets come first and cities last, because the last ones get their place first.
  ...PLACES.map(({ id, classes, font, minzoom, maxzoom, sizes }): LayerSpecification => ({
    id: `place-${id}`,
    type: 'symbol',
    source: SOURCE,
    'source-layer': 'place',
    minzoom,
    maxzoom,
    filter: classIn(...classes),
    layout: {
      'symbol-sort-key': ['get', 'rank'],
      'text-field': NAME,
      'text-font': [...font],
      'text-justify': 'auto',
      'text-max-width': 8,
      // Steps aside for the route and the marks on it.
      'text-radial-offset': 0.9,
      'text-size': width(...sizes),
      'text-variable-anchor': [
        'center',
        'top',
        'bottom',
        'left',
        'right',
        'bottom-right',
        'bottom-left',
        'top-right',
        'top-left',
      ],
    },
    paint: {
      'text-color': id === 'hamlet' ? colors.mapTextMuted : colors.mapText,
      'text-halo-color': HALO,
      'text-halo-width': 1.6,
    },
  })),
];

/** The map odo rides on: soft land with its hills, roads by how much they matter to a bike, and nothing that competes with the route. */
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
    [TERRAIN]: {
      type: 'raster-dem',
      tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
      encoding: 'terrarium',
      maxzoom: 12,
      // Twice their real size: soft hills need no more, and it saves three quarters of the download.
      tileSize: 512,
      attribution:
        '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain Tiles</a>',
    },
  },
  layers: [
    { id: 'land', type: 'background', paint: { 'background-color': colors.mapLand } },
    fill('farmland', 'landcover', colors.mapFarmland, classIn('farmland')),
    fill('grass', 'landcover', colors.mapGrass, classIn('grass', 'wetland')),
    fill('sand', 'landcover', '#F1E9C6', classIn('sand')),
    fill('rock', 'landcover', '#E3E1D8', classIn('rock')),
    fill('ice', 'landcover', '#F4FAFB', classIn('ice')),
    fill(
      'town',
      'landuse',
      colors.mapTown,
      classIn('residential', 'suburb', 'commercial', 'industrial', 'retail'),
    ),
    fill('forest', 'landcover', colors.mapForest, classIn('wood')),
    {
      id: 'hills',
      type: 'hillshade',
      source: TERRAIN,
      minzoom: 6,
      paint: {
        'hillshade-accent-color': colors.mapShade,
        'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 6, 0.2, 10, 0.34, 13, 0.28, 16, 0.12],
        'hillshade-highlight-color': '#FFFFFF73',
        'hillshade-shadow-color': colors.mapShade,
      },
    },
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
      filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
      paint: { 'line-color': '#A7A08A', 'line-dasharray': [3, 2], 'line-width': width([3, 0.6], [12, 1.6]) },
    },
    ...labelLayers(),
  ],
});
