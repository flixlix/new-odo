import { colors } from '@odo/map-style';

import loops from './loops.json' with { type: 'json' };
import ride from './ride.json' with { type: 'json' };

/**
 * Everything the page draws, made once while building. The browser gets finished
 * SVG and only ever moves or fades it, so there is nothing to compute per frame.
 */

type Point = readonly [x: number, y: number];
type Stretch = { readonly from: number; readonly kind: string; readonly to: number };

export type LoopName = keyof typeof loops;
export const LOOPS: readonly LoopName[] = ['swim', 'fast', 'chill', 'climb'];
export const TOPICS = ['climbs', 'surface', 'roads', 'wind'] as const;
export type Topic = (typeof TOPICS)[number];

const KIND_COLORS: Readonly<Record<string, string>> = {
  asphalt: colors.terrainAsphalt,
  backroad: colors.roadBackroad,
  country_road: colors.roadCountry,
  cycleway: colors.roadCycleway,
  extreme: colors.climbExtreme,
  gravel: colors.terrainGravel,
  hard: colors.climbHard,
  head: colors.headwind,
  light: colors.climbLight,
  medium: colors.climbMedium,
  path: colors.roadPath,
  side: colors.windNeutral,
  street: colors.roadStreet,
  tail: colors.tailwind,
};

const STRETCHES: Readonly<Record<Topic, readonly Stretch[]>> = {
  climbs: ride.climbs.flatMap(({ pieces }) => pieces),
  roads: ride.roads,
  surface: ride.surface,
  wind: ride.wind,
};

export const DISTANCE = ride.distance;
export const MINUTES = ride.minutes;

const colorOf = (kind: string): string => {
  const color = KIND_COLORS[kind];
  if (color === undefined) {
    throw new Error(`There is no colour for ${kind}.`);
  }
  return color;
};

const round = (value: number): number => Math.round(value * 10) / 10;
const pathOf = (points: readonly Point[]): string =>
  `M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}`;

const isPoint = (values: readonly number[]): values is [number, number] => values.length === 2;
const isPlace = (values: readonly number[]): values is [number, number, number] => values.length === 3;

const LAST = ride.points.length - 1;
const measured = ride.points.filter(isPlace);

/** Heights come in whole metres, which draws stairs. The mean of the neighbours draws the hill again. */
const places = measured.map(([x, y, height], index): readonly [number, number, number] => {
  const near = measured.slice(Math.max(0, index - 2), index + 3);
  return index === 0 || index === LAST
    ? [x, y, height]
    : [x, y, near.reduce((sum, place) => sum + place[2], 0) / near.length];
});

/** Where the ride is after some kilometres: kilometres east and south of the map's middle, and the height. */
export const placeAt = (km: number): readonly [x: number, y: number, height: number] => {
  const at = Math.min(LAST, Math.max(0, (km / DISTANCE) * LAST));
  const before = places[Math.floor(at)] ?? [0, 0, 0];
  const after = places[Math.ceil(at)] ?? before;
  const share = at - Math.floor(at);
  return [
    before[0] + (after[0] - before[0]) * share,
    before[1] + (after[1] - before[1]) * share,
    before[2] + (after[2] - before[2]) * share,
  ];
};

/** The kilometres where a stretch starts, ends, and passes a measured point. */
export const stepsBetween = (from: number, to: number): readonly number[] => {
  const step = DISTANCE / LAST;
  const first = Math.floor(from / step) + 1;
  const count = Math.max(0, Math.ceil(to / step) - first);
  return [from, ...Array.from({ length: count }, (_, index) => (first + index) * step), to];
};

// The four loops behind the first screen, on a map of 1920 by 1200.

export const loopRoutes = (): string =>
  LOOPS.map((name) => {
    const path = pathOf(loops[name].line.filter(isPoint));
    return `<g data-loop="${name}"><path class="casing" pathLength="1" d="${path}"/><path class="line" pathLength="1" d="${path}"/></g>`;
  }).join('');

/** The small profile on a tile, 100 by 30, on the same scale for every loop so they compare. */
export const sparkline = (name: LoopName): string => {
  const { heights } = loops[name];
  const points = heights.map((height, index): Point => [
    (index / (heights.length - 1)) * 100,
    29 - ((height - 390) / 290) * 28,
  ]);
  const line = pathOf(points);
  return `<svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path class="under" d="${line}L100 30L0 30Z"/><path class="over" d="${line}"/></svg>`;
};

export const factsOf = (name: LoopName): string =>
  `${Math.round(loops[name].distance / 1000)} km · ${loops[name].ascent} m`;

// One ride, opened: a map of 1200 by 900 and a graph of 1000 by 150, in the same colours.

const PIXELS_PER_KM = 110;
const onMap = (km: number): Point => {
  const [x, y] = placeAt(km);
  return [x * PIXELS_PER_KM, y * PIXELS_PER_KM];
};

const WHOLE = pathOf(stepsBetween(0, DISTANCE).map(onMap));

const mapStretches = (topic: Topic): string => {
  const kinds = Map.groupBy(STRETCHES[topic], ({ kind }) => kind);
  return [...kinds]
    .map(([kind, stretches]) => {
      const path = stretches.map(({ from, to }) => pathOf(stepsBetween(from, to).map(onMap))).join('');
      return `<path stroke="${colorOf(kind)}" d="${path}"/>`;
    })
    .join('');
};

const climbNumbers = (): string => {
  const spots: Point[] = [];
  for (const { top } of ride.climbs.slice(1, -1)) {
    const [x, y] = onMap(top);
    const last = spots.at(-1);
    const spot: Point = [x + 26, y - 20];
    const crowded = last !== undefined && Math.hypot(spot[0] - last[0], spot[1] - last[1]) < 36;
    spots.push(crowded ? [last[0] + 36, last[1] + 6] : spot);
  }
  return spots
    .map(
      ([x, y], index) =>
        `<g transform="translate(${round(x)} ${round(y)})"><circle r="15"/><text y="5.5">${index + 2}</text></g>`,
    )
    .join('');
};

const pin = ([x, y]: Point, color: string): string =>
  `<circle cx="${round(x)}" cy="${round(y)}" r="14" fill="${color}" stroke="#fff" stroke-width="6"/>`;

const town = ([x, y]: Point): string =>
  `<text class="town" x="${round(x - 26)}" y="${round(y + 7)}">Stockach</text>`;

const overMap = (attributes: string, inside: string): string =>
  `<svg ${attributes} viewBox="-600 -450 1200 900" aria-hidden="true">${inside}</svg>`;

/** Every topic is a layer of its own, so that the browser fades it without drawing the map again. */
export const rideRoute = (): string =>
  [
    overMap('class="route"', `<path class="edge" d="${WHOLE}"/><path class="core" d="${WHOLE}"/>`),
    ...TOPICS.map((topic) =>
      overMap(
        `class="route topic" data-topic="${topic}"`,
        mapStretches(topic) + (topic === 'climbs' ? climbNumbers() : ''),
      ),
    ),
    overMap(
      'class="route pins"',
      pin(onMap(ride.swimAt), colors.primary) + pin(onMap(0), colors.text) + town(onMap(0)),
    ),
  ].join('');

type Frame = { readonly height: number; readonly width: number };

type Outline = (from: number, to: number) => string;

const profile = ({ height, width }: Frame): { readonly top: Outline; readonly under: Outline } => {
  const at = (km: number): Point => [
    (km / DISTANCE) * width,
    height - ((placeAt(km)[2] - 385) / (574 - 385)) * (height - 4) - 1,
  ];
  const top = (from: number, to: number): string => pathOf(stepsBetween(from, to).map(at));
  const under = (from: number, to: number): string =>
    `${top(from, to)}L${round((to / DISTANCE) * width)} ${height}L${round((from / DISTANCE) * width)} ${height}Z`;
  return { top, under };
};

const GRAPH: Frame = { height: 150, width: 1000 };

export const rideGraph = (topic: Topic): string => {
  const { top, under } = profile(GRAPH);
  const pieces = STRETCHES[topic]
    .map(({ from, kind, to }) => `<path fill="${colorOf(kind)}" d="${under(from, to)}"/>`)
    .join('');
  return `<svg viewBox="0 0 ${GRAPH.width} ${GRAPH.height}" preserveAspectRatio="none" aria-hidden="true"><path fill="${colors.primaryTint}" d="${under(0, DISTANCE)}"/>${pieces}<path class="ridge" d="${top(0, DISTANCE)}"/></svg>`;
};

// The long ride: the same profile, several screens wide.

const LONG: Frame = { height: 400, width: 4000 };

export const longRide = (): string => {
  const { top, under } = profile(LONG);
  const climbs = STRETCHES.climbs
    .map(({ from, kind, to }) => `<path fill="${colorOf(kind)}" d="${under(from, to)}"/>`)
    .join('');
  return `<svg viewBox="0 0 ${LONG.width} ${LONG.height}" preserveAspectRatio="none" aria-hidden="true"><path fill="${colors.primaryTint}" d="${under(0, DISTANCE)}"/>${climbs}<path class="ridge" d="${top(0, DISTANCE)}"/></svg>`;
};

/** How high the line is after some kilometres, from 0 at the bottom of the graph to 1. */
export const levelAt = (km: number): number => (placeAt(km)[2] - 385) / (574 - 385);

/** The rider follows the line: one step for every 1.25 % of the way, in container units of the graph. */
export const riderSteps = (): string => {
  const steps = Array.from({ length: 81 }, (_, index) => {
    const share = index / 80;
    const level = levelAt(share * DISTANCE);
    return `${round(share * 100 * 10) / 10}%{transform:translate(${round(share * 1000) / 10}cqw,${round(-level * 1000) / 10}cqh)}`;
  });
  return `@keyframes rider{${steps.join('')}}`;
};
