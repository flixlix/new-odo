import { colors } from '@odo/map-style';

import loops from './loops.json' with { type: 'json' };
import ride from './ride.json' with { type: 'json' };
import { GRAPH, HIGHEST, LOWEST, MAP, PIXELS_PER_KM } from './scale.ts';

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

const pin = ([x, y]: Point, color: string): string =>
  `<circle class="pin" cx="${round(x)}" cy="${round(y)}" r="13" fill="${color}"/>`;

/** Where a line is after a share of its length. */
const alongLine = (line: readonly Point[], share: number): Point => {
  const lengths = line.map(([x, y], index) => {
    const [fromX, fromY] = line[index - 1] ?? [x, y];
    return Math.hypot(x - fromX, y - fromY);
  });
  const goal = lengths.reduce((sum, length) => sum + length, 0) * share;
  let gone = 0;
  const at = lengths.findIndex((length) => {
    gone += length;
    return gone >= goal;
  });
  return line[at] ?? [0, 0];
};

const lake = (at: Point): string =>
  `<g class="stop">${pin(at, colors.primary)}<text class="town after" x="${round(at[0] + 23)}" y="${round(at[1] + 7)}">Sipplingen</text></g>`;

export const loopRoutes = (): string =>
  LOOPS.map((name) => {
    const line = loops[name].line.filter(isPoint);
    const path = pathOf(line);
    const stop = name === 'swim' ? lake(alongLine(line, ride.swimAt / DISTANCE)) : '';
    return `<g data-loop="${name}"><path class="edge" pathLength="1" d="${path}"/><path class="core" pathLength="1" d="${path}"/>${stop}</g>`;
  }).join('');

/** The same numbers as in the tiles of the app. */
const GROUND = 26;
const SKY = 24;
const SMALLEST_SPAN = 150;

/** The heights of a loop as land in the colour of its tile, with the same hills from the other side behind. */
export const hillsOf = (name: LoopName): string => {
  const { heights } = loops[name];
  const min = Math.min(...heights);
  const span = Math.max(Math.max(...heights) - min, SMALLEST_SPAN);
  const land = (values: readonly number[], ground: number, top: number): string => {
    const points = values.map((height, index): Point => [
      (index / (values.length - 1)) * 100,
      100 - ground - ((height - min) / span) * (top - ground),
    ]);
    return `${pathOf(points)}L100 101L0 101Z`;
  };
  return `<svg class="hills" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="far" d="${land(heights.toReversed(), GROUND + SKY, 98)}"/><path d="${land(heights, GROUND, 98 - SKY)}"/></svg>`;
};

/** A number that stands out from its units: large digits, small letters. */
const amount = (text: string): string =>
  `<span class="amount">${text.replaceAll(/[a-z]+/gu, '<small>$&</small>')}</span>`;

export const factsOf = (name: LoopName): string => {
  const { ascent, distance, minutes } = loops[name];
  const time = `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
  return [time, `${Math.round(distance / 1000)} km`, `↑ ${ascent} m`].map(amount).join(' ');
};

export const levelOf = (name: LoopName): string => loops[name].difficulty;

// One ride, opened: a map of 1200 by 900 and a graph of 1000 by 150, in the same colours.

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

const town = ([x, y]: Point): string =>
  `<text class="town" x="${round(x - 26)}" y="${round(y + 7)}">Stockach</text>`;

const overMap = (attributes: string, inside: string): string =>
  `<svg ${attributes} viewBox="${-MAP.width / 2} ${-MAP.height / 2} ${MAP.width} ${MAP.height}" aria-hidden="true">${inside}</svg>`;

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

/** How high the line is after some kilometres, from 0 at the bottom of the graph to 1. */
export const levelAt = (km: number): number => (placeAt(km)[2] - LOWEST) / (HIGHEST - LOWEST);

type Frame = { readonly height: number; readonly width: number };

type Outline = (from: number, to: number) => string;

const profile = ({ height, width }: Frame): { readonly top: Outline; readonly under: Outline } => {
  const at = (km: number): Point => [(km / DISTANCE) * width, height - levelAt(km) * (height - 4) - 1];
  const top = (from: number, to: number): string => pathOf(stepsBetween(from, to).map(at));
  const under = (from: number, to: number): string =>
    `${top(from, to)}L${round((to / DISTANCE) * width)} ${height}L${round((from / DISTANCE) * width)} ${height}Z`;
  return { top, under };
};

/** Under the line where the colours have nothing to say, as in the app. */
const GROUND_COLOR = '#ddefe6';

export const rideGraph = (topic: Topic): string => {
  const { top, under } = profile(GRAPH);
  const pieces = STRETCHES[topic]
    .map(({ from, kind, to }) => `<path fill="${colorOf(kind)}" d="${under(from, to)}"/>`)
    .join('');
  return `<svg viewBox="0 0 ${GRAPH.width} ${GRAPH.height}" preserveAspectRatio="none" aria-hidden="true"><path fill="${GROUND_COLOR}" d="${under(0, DISTANCE)}"/>${pieces}<path class="ridge" d="${top(0, DISTANCE)}"/></svg>`;
};

/** Kilometres under the graph. A phone has room for every second one. */
export const axis = (): string => {
  const ticks = [0, 5, 10, 15, 20, 25].map(
    (km) => `<span style="--at: ${round((km / DISTANCE) * 100)}%">${km}</span>`,
  );
  return `${ticks.join('')}<span>${Math.round(DISTANCE)} km</span>`;
};

// The land at the end of the page, the farthest and palest first, as on the app's first page.

const LAND_WIDTH = 1200;
const LAND_STEP = 12;

const ridgeline = (seed: number, height: number, rough: number): string => {
  const points = Array.from({ length: LAND_WIDTH / LAND_STEP + 1 }, (_, index): Point => {
    const at = (index * LAND_STEP) / LAND_WIDTH;
    const wave =
      Math.sin(at * 7 + seed) * 0.5 +
      Math.sin(at * 17 + seed * 2.3) * 0.3 +
      Math.sin(at * 41 + seed * 4.1) * 0.12 * rough;
    return [index * LAND_STEP, 300 - height - wave * 46];
  });
  return `${pathOf(points)}L${LAND_WIDTH} 301L0 301Z`;
};

/** Each range is a picture of its own, so that the browser can move it without drawing it again. */
export const landscape = (): string =>
  [
    { color: colors.primaryTint, path: ridgeline(1.2, 200, 1) },
    { color: colors.routeLater, path: ridgeline(3.4, 132, 1.6) },
    { color: colors.primary, path: ridgeline(0.3, 62, 1) },
  ]
    .map(
      ({ color, path }) =>
        `<svg viewBox="0 0 ${LAND_WIDTH} 300" preserveAspectRatio="none" aria-hidden="true"><path fill="${color}" d="${path}"/></svg>`,
    )
    .join('');

// The long ride: the same profile, several screens wide.

const LONG: Frame = { height: 400, width: 4000 };

export const longRide = (): string => {
  const { top, under } = profile(LONG);
  const climbs = STRETCHES.climbs
    .map(({ from, kind, to }) => `<path fill="${colorOf(kind)}" d="${under(from, to)}"/>`)
    .join('');
  return `<svg viewBox="0 0 ${LONG.width} ${LONG.height}" preserveAspectRatio="none" aria-hidden="true"><path fill="${GROUND_COLOR}" d="${under(0, DISTANCE)}"/>${climbs}<path class="ridge" d="${top(0, DISTANCE)}"/></svg>`;
};

/** The rider follows the line: one step for every 1.25 % of the way, in container units of the graph. */
export const riderSteps = (): string => {
  const steps = Array.from({ length: 81 }, (_, index) => {
    const share = index / 80;
    const level = levelAt(share * DISTANCE);
    return `${round(share * 100 * 10) / 10}%{transform:translate(${round(share * 1000) / 10}cqw,${round(-level * 1000) / 10}cqh)}`;
  });
  return `@keyframes rider{${steps.join('')}}`;
};
