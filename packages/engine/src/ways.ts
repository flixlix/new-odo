import type { Bike, RideWishes, RoadSpan, RoadType, Terrain, TerrainSpan } from '@odo/contract';

import type { Line, WayTags } from './raw-route.ts';

const TERRAIN: Readonly<Record<string, Terrain>> = {
  asphalt: 'asphalt',
  chipseal: 'asphalt',
  cobblestone: 'cobblestones',
  'cobblestone:flattened': 'cobblestones',
  compacted: 'gravel',
  concrete: 'asphalt',
  'concrete:lanes': 'asphalt',
  'concrete:plates': 'asphalt',
  dirt: 'dirt',
  earth: 'dirt',
  fine_gravel: 'gravel',
  grass: 'dirt',
  grass_paver: 'dirt',
  gravel: 'gravel',
  ground: 'dirt',
  metal: 'asphalt',
  mud: 'dirt',
  paved: 'asphalt',
  paving_stones: 'asphalt',
  pebblestone: 'gravel',
  rock: 'gravel',
  sand: 'dirt',
  sett: 'cobblestones',
  unhewn_cobblestone: 'cobblestones',
  unpaved: 'gravel',
  wood: 'asphalt',
  woodchips: 'dirt',
};

const PAVED_BY_DEFAULT = new Set([
  'motorway',
  'trunk',
  'primary',
  'secondary',
  'tertiary',
  'unclassified',
  'residential',
  'living_street',
  'service',
  'cycleway',
  'pedestrian',
]);

const baseClass = (tags: WayTags): string => (tags['highway'] ?? '').replace(/_link$/u, '');

export const terrainOf = (tags: WayTags): Terrain => {
  const surface = TERRAIN[tags['surface'] ?? ''];
  if (surface !== undefined) {
    return surface;
  }
  const highway = baseClass(tags);
  if (highway === 'track') {
    const grade = tags['tracktype'];
    if (grade === 'grade1') {
      return 'asphalt';
    }
    return grade === 'grade4' || grade === 'grade5' ? 'dirt' : 'gravel';
  }
  if (highway === 'path' || highway === 'bridleway') {
    return 'dirt';
  }
  return PAVED_BY_DEFAULT.has(highway) ? 'asphalt' : 'unknown';
};

/** A boat, not a road: nobody pedals there, and it runs when it likes. */
export const isFerry = (tags: WayTags): boolean => tags['route'] === 'ferry';

const BIKES_WELCOME = new Set(['designated', 'official']);
const hasOwnLane = (tags: WayTags): boolean =>
  ['cycleway', 'cycleway:right', 'cycleway:left', 'cycleway:both'].some((key) => tags[key] === 'track') ||
  tags['bicycle_road'] === 'yes' ||
  tags['cyclestreet'] === 'yes';

export const roadTypeOf = (tags: WayTags): RoadType => {
  const highway = baseClass(tags);
  if (highway === 'cycleway' || BIKES_WELCOME.has(tags['bicycle'] ?? '') || hasOwnLane(tags)) {
    return 'cycleway';
  }
  switch (highway) {
    case 'motorway':
    case 'trunk':
    case 'primary':
    case 'secondary':
    case 'tertiary': {
      return 'country_road';
    }
    case 'residential':
    case 'living_street':
    case 'pedestrian': {
      return 'street';
    }
    case 'unclassified':
    case 'service':
    case 'track':
    case 'road': {
      return 'backroad';
    }
    default: {
      return 'path';
    }
  }
};

/** Whether a ride takes the road rather than the cycle path. Only road bikes do, and not when looking for gravel. */
export const staysOnRoad = (
  bike: Bike,
  { preferRoad, surface }: Pick<RideWishes, 'preferRoad' | 'surface'>,
): boolean => bike === 'road' && preferRoad === true && surface !== 'unpaved';

export type Span<Kind extends string> = { from: number; to: number; kind: Kind };

/** Joins neighbours of one kind, and folds stretches too short to notice into the one before. */
export const spansOf = <Kind extends string>(
  line: Line,
  kindOf: (tags: WayTags) => Kind,
  shortest: number,
): Span<Kind>[] => {
  const spans: Span<Kind>[] = [];
  const add = (span: Span<Kind>): void => {
    const last = spans.at(-1);
    if (last?.kind === span.kind) {
      last.to = span.to;
    } else {
      spans.push({ ...span });
    }
  };
  for (const [index, tags] of line.ways.entries()) {
    const from = line.track[index]?.[3];
    const to = line.track[index + 1]?.[3];
    if (from !== undefined && to !== undefined) {
      add({ from, kind: kindOf(tags), to });
    }
  }
  const detailed = spans.splice(0);
  for (const span of detailed) {
    const last = spans.at(-1);
    if (last !== undefined && span.to - span.from < shortest) {
      last.to = span.to;
    } else {
      add(span);
    }
  }
  return spans;
};

export const terrainSpans = (line: Line): TerrainSpan[] => spansOf(line, terrainOf, 30);
export const roadSpans = (line: Line): RoadSpan[] => spansOf(line, roadTypeOf, 30);

export type Share<Kind extends string> = {
  readonly kind: Kind;
  readonly distance: number;
  readonly share: number;
};

/** Length and share of each kind, longest first. */
export const sharesOf = <Kind extends string>(spans: readonly Span<Kind>[]): Share<Kind>[] => {
  const totals = new Map<Kind, number>();
  let total = 0;
  for (const span of spans) {
    const length = span.to - span.from;
    totals.set(span.kind, (totals.get(span.kind) ?? 0) + length);
    total += length;
  }
  return [...totals]
    .map(([kind, distance]) => ({ distance, kind, share: total > 0 ? distance / total : 0 }))
    .toSorted((a, b) => b.distance - a.distance);
};

const TERRAIN_WORDS: Readonly<Record<Terrain, string>> = {
  asphalt: 'asphalt',
  cobblestones: 'cobblestone',
  dirt: 'dirt',
  gravel: 'gravel',
  unknown: 'unmapped surface',
};

const ROAD_WORDS: Readonly<Record<RoadType, string>> = {
  backroad: 'quiet backroads',
  country_road: 'country roads',
  cycleway: 'bike paths',
  path: 'trails',
  street: 'town streets',
};

/** Less than this share of a ride is not worth a word. */
const WORTH_A_WORD = 0.01;

const describe = <Kind extends string>(
  shares: readonly Share<Kind>[],
  words: Readonly<Record<Kind, string>>,
  short: (word: string) => string,
): string => {
  const [main, ...others] = shares;
  const [second, third] = others.filter(({ share }) => share >= WORTH_A_WORD);
  if (main === undefined) {
    return '';
  }
  if (second === undefined || main.share > 0.97) {
    return `${main.share > 0.995 ? 'Only' : 'Almost only'} ${words[main.kind]}.`;
  }
  const lead = main.share > 0.5 ? 'Mainly' : 'A mix of';
  const joint = main.share > 0.5 ? ', with' : ' and';
  const amount = second.share > 0.1 ? `some ${words[second.kind]}` : short(words[second.kind]);
  const tail = third === undefined || main.share <= 0.5 ? '' : ` and ${short(words[third.kind])}`;
  const next = main.share > 0.5 ? amount : words[second.kind];
  return `${lead} ${words[main.kind]}${joint} ${next}${tail}.`;
};

export const describeTerrain = (spans: readonly TerrainSpan[]): string =>
  describe(sharesOf(spans), TERRAIN_WORDS, (word) => `a few short ${word} stretches`);

export const describeRoads = (spans: readonly RoadSpan[]): string =>
  describe(sharesOf(spans), ROAD_WORDS, (word) => `a few ${word}`);
